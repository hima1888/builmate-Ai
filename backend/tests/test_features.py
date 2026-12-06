"""Tests for projects, files, chat modes, regenerate/edit, quizzes, roadmaps, settings, limits."""

import base64
import io
import json
import uuid
from typing import Any

import pytest

from app.services import generation
from app.services.ai import ai_client
from app.services.generation import (
    GeneratedQuestion,
    GeneratedQuiz,
    GeneratedRoadmap,
    GeneratedWeek,
)
from tests.conftest import USER_A, USER_B

PNG_1PX = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII="
)


def sse_events(body: str) -> list[tuple[str, Any]]:
    events = []
    for block in body.replace("\r\n", "\n").strip().split("\n\n"):
        name, data = "message", ""
        for line in block.split("\n"):
            if line.startswith("event:"):
                name = line[6:].strip()
            elif line.startswith("data:"):
                data += line[5:].strip()
        events.append((name, json.loads(data) if data else None))
    return events


def make_pdf(text: str) -> bytes:
    """A minimal one-page PDF with extractable text."""
    stream = f"BT /F1 12 Tf 72 720 Td ({text}) Tj ET".encode()
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R "
        b"/Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out = io.BytesIO()
    out.write(b"%PDF-1.4\n")
    offsets = []
    for i, obj in enumerate(objects, start=1):
        offsets.append(out.tell())
        out.write(f"{i} 0 obj\n".encode() + obj + b"\nendobj\n")
    xref = out.tell()
    out.write(f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode())
    for off in offsets:
        out.write(f"{off:010d} 00000 n \n".encode())
    out.write(
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF".encode()
    )
    return out.getvalue()


def make_docx(text: str) -> bytes:
    import docx

    d = docx.Document()
    d.add_paragraph(text)
    buf = io.BytesIO()
    d.save(buf)
    return buf.getvalue()


def upload(c, name: str, data: bytes, **form: str):  # type: ignore[no-untyped-def]
    return c.post("/api/v1/files", files={"file": (name, data)}, data=form)


def chat(c, **body: Any) -> list[tuple[str, Any]]:  # type: ignore[no-untyped-def]
    res = c.post("/api/v1/chat/stream", json=body)
    assert res.status_code == 200, res.text
    return sse_events(res.text)


# ---------------------------------------------------------------- modes & personalisation


def test_mode_and_profile_shape_the_system_prompt(as_user, fake_ai) -> None:  # type: ignore[no-untyped-def]
    c = as_user(USER_A)
    assert c.put("/api/v1/me/profile", json={"display_name": "Asha", "skills": "Python"}).is_success
    assert c.put("/api/v1/me/settings", json={"explanation_level": "advanced"}).is_success

    events = chat(c, message="fix my loop", mode="debug")
    assert events[0][1]["mode"] == "debug"
    system = fake_ai.systems[-1]
    assert "CODE DEBUGGING ASSISTANT" in system
    assert "Asha" in system and "Python" in system and "advanced level" in system

    conv_id = events[0][1]["conversation_id"]
    assert c.get(f"/api/v1/conversations/{conv_id}").json()["mode"] == "debug"


def test_me_creates_profile_and_settings(as_user) -> None:  # type: ignore[no-untyped-def]
    me = as_user(USER_A).get("/api/v1/me").json()
    assert me["email"] == "a@example.com"
    assert me["profile"]["display_name"] == "a"
    assert me["settings"]["theme"] == "dark"


def test_invalid_mode_rejected(as_user) -> None:  # type: ignore[no-untyped-def]
    res = as_user(USER_A).post("/api/v1/chat/stream", json={"message": "hi", "mode": "hack"})
    assert res.status_code == 422


# ---------------------------------------------------------------- regenerate / edit / search


def test_regenerate_replaces_last_reply(as_user, fake_ai) -> None:  # type: ignore[no-untyped-def]
    c = as_user(USER_A)
    conv_id = chat(c, message="Q1")[0][1]["conversation_id"]
    fake_ai.reply = ["Second try"]
    events = chat(c, conversation_id=conv_id, regenerate=True)
    assert len(events[0][1]["removed_message_ids"]) == 1
    msgs = c.get(f"/api/v1/conversations/{conv_id}").json()["messages"]
    assert [(m["role"], m["content"]) for m in msgs] == [
        ("user", "Q1"),
        ("assistant", "Second try"),
    ]
    # The AI saw only the user turn, not the discarded reply.
    assert fake_ai.calls[-1] == [{"role": "user", "content": "Q1"}]


def test_edit_message_truncates_and_resends(as_user, fake_ai) -> None:  # type: ignore[no-untyped-def]
    c = as_user(USER_A)
    conv_id = chat(c, message="first")[0][1]["conversation_id"]
    chat(c, conversation_id=conv_id, message="second")
    msgs = c.get(f"/api/v1/conversations/{conv_id}").json()["messages"]
    second_id = msgs[2]["id"]

    chat(c, conversation_id=conv_id, message="second (edited)", edit_message_id=second_id)
    msgs = c.get(f"/api/v1/conversations/{conv_id}").json()["messages"]
    assert [m["content"] for m in msgs] == [
        "first",
        "Hello, student!",
        "second (edited)",
        "Hello, student!",
    ]


def test_cannot_edit_assistant_or_other_users_message(as_user, fake_ai) -> None:  # type: ignore[no-untyped-def]
    a = as_user(USER_A)
    conv_id = chat(a, message="first")[0][1]["conversation_id"]
    reply_id = a.get(f"/api/v1/conversations/{conv_id}").json()["messages"][1]["id"]
    res = a.post(
        "/api/v1/chat/stream",
        json={"conversation_id": conv_id, "message": "x", "edit_message_id": reply_id},
    )
    assert res.status_code == 400
    b = as_user(USER_B)
    res = b.post("/api/v1/chat/stream", json={"conversation_id": conv_id, "regenerate": True})
    assert res.status_code == 404


def test_search_conversations_by_title_and_content(as_user, fake_ai) -> None:  # type: ignore[no-untyped-def]
    c = as_user(USER_A)
    chat(c, message="Binary search trees")
    conv2 = chat(c, message="Help with React")[0][1]["conversation_id"]
    chat(c, conversation_id=conv2, message="what about useEffect cleanup?")

    titles = [x["title"] for x in c.get("/api/v1/conversations", params={"q": "binary"}).json()]
    assert titles == ["Binary search trees"]
    by_content = c.get("/api/v1/conversations", params={"q": "useEffect"}).json()
    assert [x["id"] for x in by_content] == [conv2]
    # Wildcards are literal.
    assert c.get("/api/v1/conversations", params={"q": "%"}).json() == []
    # Other users' chats never match.
    assert as_user(USER_B).get("/api/v1/conversations", params={"q": "React"}).json() == []


# ---------------------------------------------------------------- projects


def test_project_crud_and_isolation(as_user, fake_ai) -> None:  # type: ignore[no-untyped-def]
    a = as_user(USER_A)
    res = a.post(
        "/api/v1/projects",
        json={"title": "Smart Attendance", "tech_stack": "Python, OpenCV", "status": "planning"},
    )
    assert res.status_code == 201
    pid = res.json()["id"]

    events = chat(a, message="Plan my sprint", project_id=pid, mode="ideas")
    conv_id = events[0][1]["conversation_id"]
    assert "Smart Attendance" in fake_ai.systems[-1]
    assert a.get(f"/api/v1/conversations?project_id={pid}").json()[0]["id"] == conv_id
    assert a.get(f"/api/v1/projects/{pid}").json()["conversation_count"] == 1

    patched = a.patch(f"/api/v1/projects/{pid}", json={"status": "building", "notes": "N"})
    assert patched.json()["status"] == "building"
    assert a.patch(f"/api/v1/projects/{pid}", json={"status": "bogus"}).status_code == 422

    b = as_user(USER_B)
    assert b.get(f"/api/v1/projects/{pid}").status_code == 404
    assert b.patch(f"/api/v1/projects/{pid}", json={"title": "x"}).status_code == 404
    assert b.delete(f"/api/v1/projects/{pid}").status_code == 404
    assert b.get("/api/v1/projects").json() == []
    res = b.post("/api/v1/chat/stream", json={"message": "hi", "project_id": pid})
    assert res.status_code == 400

    a = as_user(USER_A)
    assert a.delete(f"/api/v1/projects/{pid}").status_code == 204
    # The chat survives, unlinked.
    assert a.get(f"/api/v1/conversations/{conv_id}").json()["project_id"] is None


# ---------------------------------------------------------------- files


@pytest.mark.parametrize(
    ("name", "data", "expected_text"),
    [
        ("notes.txt", b"Photosynthesis converts light energy.", "Photosynthesis"),
        ("lecture.pdf", make_pdf("Newton second law F equals ma"), "Newton"),
        ("report.docx", make_docx("Abstract: smart irrigation system"), "smart irrigation"),
        ("main.py", b"def add(a, b):\n    return a - b\n", "return a - b"),
    ],
)
def test_upload_document_and_ask_about_it(
    as_user, fake_ai, storage, name, data, expected_text
) -> None:  # type: ignore[no-untyped-def]
    c = as_user(USER_A)
    res = upload(c, name, data)
    assert res.status_code == 201, res.text
    f = res.json()
    assert f["kind"] == "document" and f["has_text"] is True
    assert any(k.startswith(f"{USER_A.id}/") for k in storage.objects)

    chat(c, message="Summarise this", mode="documents", attachment_ids=[f["id"]])
    content = fake_ai.calls[-1][0]["content"]
    assert isinstance(content, list)
    assert expected_text in content[0]["text"] and name in content[0]["text"]
    assert content[-1] == {"type": "text", "text": "Summarise this"}


def test_image_attachment_sent_as_image_block(as_user, fake_ai) -> None:  # type: ignore[no-untyped-def]
    c = as_user(USER_A)
    f = upload(c, "diagram.png", PNG_1PX).json()
    assert f["kind"] == "image"
    events = chat(c, message="What is this?", attachment_ids=[f["id"]])
    block = fake_ai.calls[-1][0]["content"][0]
    assert block["type"] == "image"
    assert block["source"]["media_type"] == "image/png"
    assert base64.b64decode(block["source"]["data"]) == PNG_1PX

    # Later turns keep a placeholder instead of resending the image.
    conv_id = events[0][1]["conversation_id"]
    chat(c, conversation_id=conv_id, message="And now?")
    first_turn = fake_ai.calls[-1][0]["content"]
    assert first_turn[0] == {"type": "text", "text": "[Earlier image: diagram.png]"}

    # Message shows its attachment in the history.
    msgs = c.get(f"/api/v1/conversations/{conv_id}").json()["messages"]
    assert msgs[0]["attachments"] == [{"id": f["id"], "filename": "diagram.png", "kind": "image"}]


@pytest.mark.parametrize(
    ("name", "data", "status"),
    [
        ("virus.exe", b"MZ....", 422),
        ("fake.pdf", b"not a pdf at all", 422),
        ("fake.png", b"GIF89a....", 422),
        ("old.doc", b"\xd0\xcf\x11\xe0", 422),
        ("empty.txt", b"", 422),
        ("binary.txt", b"\x00\x01\x02\x03", 422),
    ],
)
def test_bad_uploads_rejected(as_user, name, data, status) -> None:  # type: ignore[no-untyped-def]
    assert upload(as_user(USER_A), name, data).status_code == status


def test_upload_size_limit(as_user, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "max_upload_mb", 1)
    res = upload(as_user(USER_A), "big.txt", b"a" * (1024 * 1024 + 10))
    assert res.status_code == 422 and "1 MB" in res.json()["detail"]


def test_filename_is_sanitised(as_user, storage) -> None:  # type: ignore[no-untyped-def]
    f = upload(as_user(USER_A), "../../etc/pa<ss>wd.txt", b"hello").json()
    assert f["filename"] == "pa_ss_wd.txt"
    assert all(".." not in k for k in storage.objects)


def test_files_are_private(as_user, fake_ai, storage) -> None:  # type: ignore[no-untyped-def]
    a = as_user(USER_A)
    fid = upload(a, "secret.txt", b"A's notes").json()["id"]
    assert a.get(f"/api/v1/files/{fid}/content").content == b"A's notes"

    b = as_user(USER_B)
    assert b.get("/api/v1/files").json() == []
    assert b.get(f"/api/v1/files/{fid}").status_code == 404
    assert b.get(f"/api/v1/files/{fid}/content").status_code == 404
    assert b.delete(f"/api/v1/files/{fid}").status_code == 404
    res = b.post("/api/v1/chat/stream", json={"message": "read it", "attachment_ids": [fid]})
    assert res.status_code == 400

    a = as_user(USER_A)
    assert a.delete(f"/api/v1/files/{fid}").status_code == 204
    assert storage.objects == {}


# ---------------------------------------------------------------- quizzes


@pytest.fixture
def fake_structured(monkeypatch):  # type: ignore[no-untyped-def]
    prompts: list[str] = []

    async def fake(prompt, output_type, *, system="", usage=None):  # type: ignore[no-untyped-def]
        prompts.append(prompt)
        if usage is not None:
            usage.model, usage.input_tokens, usage.output_tokens = "fake-model", 100, 50
        if output_type is GeneratedQuiz:
            return GeneratedQuiz(
                title="Python basics",
                questions=[
                    GeneratedQuestion(
                        question=f"Q{i}?",
                        options=["a", "b", "c", "d"],
                        correct_index=i % 4,
                        explanation=f"Because {i}",
                    )
                    for i in range(3)
                ]
                + [
                    GeneratedQuestion(
                        question="bad", options=["x"], correct_index=5, explanation=""
                    )
                ],
            )
        return GeneratedRoadmap(
            title="Become a web developer",
            summary="Front end first.",
            weeks=[
                GeneratedWeek(
                    week=9,
                    focus=f"Focus {i}",
                    topics=["t"],
                    tasks=["do"],
                    resources=["MDN"],
                    milestone="m",
                )  # fmt: skip
                for i in range(3)
            ],
        )

    monkeypatch.setattr(ai_client, "generate_structured", fake)
    return prompts


def test_quiz_generate_submit_and_score(as_user, fake_structured) -> None:  # type: ignore[no-untyped-def]
    c = as_user(USER_A)
    res = c.post("/api/v1/quizzes", json={"topic": "Python lists", "num_questions": 3})
    assert res.status_code == 201, res.text
    quiz = res.json()
    assert quiz["total"] == 3  # the invalid question was dropped
    # Answers are hidden before submission.
    assert all(q["correct_index"] is None and q["explanation"] is None for q in quiz["questions"])
    assert "correct" not in json.dumps(c.get(f"/api/v1/quizzes/{quiz['id']}").json()).replace(
        "correct_index", ""
    )

    bad = c.post(f"/api/v1/quizzes/{quiz['id']}/submit", json={"answers": [0]})
    assert bad.status_code == 422
    result = c.post(f"/api/v1/quizzes/{quiz['id']}/submit", json={"answers": [0, 3, None]}).json()
    assert result["score"] == 1
    assert [q["correct_index"] for q in result["questions"]] == [0, 1, 2]
    assert result["questions"][1]["explanation"] == "Because 1"
    again = c.post(f"/api/v1/quizzes/{quiz['id']}/submit", json={"answers": [0, 1, 2]})
    assert again.status_code == 409

    b = as_user(USER_B)
    assert b.get(f"/api/v1/quizzes/{quiz['id']}").status_code == 404
    assert b.get("/api/v1/quizzes").json() == []

    dash = as_user(USER_A).get("/api/v1/me/dashboard").json()
    assert dash["quizzes_taken"] == 1 and dash["average_quiz_score"] == pytest.approx(33.3)
    usage = as_user(USER_A).get("/api/v1/me/usage").json()
    assert usage["by_feature"] == {"quiz": 1} and usage["total_output_tokens"] == 50


def test_quiz_from_uploaded_document(as_user, fake_structured) -> None:  # type: ignore[no-untyped-def]
    c = as_user(USER_A)
    fid = upload(c, "ch1.txt", b"Mitochondria are the powerhouse of the cell.").json()["id"]
    res = c.post("/api/v1/quizzes", json={"topic": "Cells", "file_id": fid, "num_questions": 3})
    assert res.status_code == 201
    assert "Mitochondria" in fake_structured[-1]
    other = as_user(USER_B).post("/api/v1/quizzes", json={"topic": "Cells", "file_id": fid})
    assert other.status_code == 404


def test_quiz_generation_error_is_reported(as_user, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    async def failing(*_a, **_k):  # type: ignore[no-untyped-def]
        raise ai_client.AIError("BuildMate is busy right now.")

    monkeypatch.setattr(generation, "generate_quiz", failing)
    res = as_user(USER_A).post("/api/v1/quizzes", json={"topic": "x" * 5})
    assert res.status_code == 502 and res.json()["detail"] == "BuildMate is busy right now."


# ---------------------------------------------------------------- roadmaps


def test_roadmap_generate_and_progress(as_user, fake_structured) -> None:  # type: ignore[no-untyped-def]
    c = as_user(USER_A)
    res = c.post(
        "/api/v1/roadmaps",
        json={"goal": "Learn full-stack web dev", "hours_per_week": 8, "duration_weeks": 2},
    )
    assert res.status_code == 201, res.text
    rm = res.json()
    # Trimmed to the requested duration and renumbered.
    assert [w["week"] for w in rm["weeks"]] == [1, 2]
    assert all(w["done"] is False for w in rm["weeks"])

    updated = c.patch(f"/api/v1/roadmaps/{rm['id']}/weeks/2", json={"done": True}).json()
    assert [w["done"] for w in updated["weeks"]] == [False, True]
    assert c.patch(f"/api/v1/roadmaps/{rm['id']}/weeks/9", json={"done": True}).status_code == 404
    assert c.get("/api/v1/me/dashboard").json()["roadmap_progress"] == 50.0

    b = as_user(USER_B)
    assert b.patch(f"/api/v1/roadmaps/{rm['id']}/weeks/1", json={"done": True}).status_code == 404
    assert b.delete(f"/api/v1/roadmaps/{rm['id']}").status_code == 404
    assert as_user(USER_A).delete(f"/api/v1/roadmaps/{rm['id']}").status_code == 204


def test_roadmap_input_validation(as_user) -> None:  # type: ignore[no-untyped-def]
    c = as_user(USER_A)
    assert c.post("/api/v1/roadmaps", json={"goal": "x"}).status_code == 422
    assert c.post("/api/v1/roadmaps", json={"goal": "web", "hours_per_week": 0}).status_code == 422


# ---------------------------------------------------------------- usage & limits


def test_chat_usage_recorded(as_user, fake_ai) -> None:  # type: ignore[no-untyped-def]
    c = as_user(USER_A)
    chat(c, message="hi", mode="code")
    usage = c.get("/api/v1/me/usage").json()
    assert usage["total_requests"] == 1 and usage["by_feature"] == {"code": 1}
    assert usage["daily"][-1]["requests"] == 1
    assert as_user(USER_B).get("/api/v1/me/usage").json()["total_requests"] == 0


def test_rate_limit(as_user, fake_ai, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "rate_limit_chat_per_minute", 2)
    a = as_user(USER_A)
    assert a.post("/api/v1/chat/stream", json={"message": "1"}).status_code == 200
    assert a.post("/api/v1/chat/stream", json={"message": "2"}).status_code == 200
    res = a.post("/api/v1/chat/stream", json={"message": "3"})
    assert res.status_code == 429 and "Retry-After" in res.headers
    # Limits are per user.
    assert as_user(USER_B).post("/api/v1/chat/stream", json={"message": "1"}).status_code == 200


def test_empty_message_rejected(as_user) -> None:  # type: ignore[no-untyped-def]
    c = as_user(USER_A)
    assert c.post("/api/v1/chat/stream", json={"message": "   "}).status_code == 422
    assert c.post("/api/v1/chat/stream", json={"regenerate": True}).status_code == 422


def test_conversation_move_to_project(as_user, fake_ai) -> None:  # type: ignore[no-untyped-def]
    a = as_user(USER_A)
    conv_id = chat(a, message="hi")[0][1]["conversation_id"]
    pid = a.post("/api/v1/projects", json={"title": "P"}).json()["id"]
    assert a.patch(f"/api/v1/conversations/{conv_id}", json={"project_id": pid}).status_code == 204
    assert a.get(f"/api/v1/conversations/{conv_id}").json()["project_id"] == pid
    bogus = str(uuid.uuid4())
    assert (
        a.patch(f"/api/v1/conversations/{conv_id}", json={"project_id": bogus}).status_code == 404
    )
    ok = a.patch(f"/api/v1/conversations/{conv_id}", json={"clear_project": True})
    assert ok.status_code == 204
    assert a.get(f"/api/v1/conversations/{conv_id}").json()["project_id"] is None


def test_timestamps_carry_utc_offset(as_user, fake_ai) -> None:  # type: ignore[no-untyped-def]
    # SQLite (like some drivers) returns naive datetimes; the API must still say they're UTC,
    # or browsers would read them as local time.
    c = as_user(USER_A)
    project = c.post("/api/v1/projects", json={"title": "Clock"}).json()
    for value in (project["created_at"], project["updated_at"]):
        assert value.endswith("Z") or value.endswith("+00:00"), value
    chat(c, message="hi")
    convo = c.get("/api/v1/conversations").json()[0]
    assert convo["updated_at"].endswith(("Z", "+00:00"))


def test_messages_convert_to_gemini_contents() -> None:
    import base64

    from app.services.ai.ai_client import to_contents

    png = b"fake-png-bytes"
    contents = to_contents(
        [
            {
                "role": "user",
                "content": [
                    {
                        "type": "image",
                        "source": {
                            "type": "base64",
                            "media_type": "image/png",
                            "data": base64.b64encode(png).decode(),
                        },
                    },
                    {"type": "text", "text": "What is this?"},
                ],
            },
            {"role": "assistant", "content": "A diagram."},
            {"role": "user", "content": "Explain more"},
        ]
    )
    assert [c.role for c in contents] == ["user", "model", "user"]
    assert contents[0].parts[0].inline_data.data == png
    assert contents[0].parts[0].inline_data.mime_type == "image/png"
    assert contents[0].parts[1].text == "What is this?"
    assert contents[1].parts[0].text == "A diagram."


def test_missing_gemini_key_gives_clear_error(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    import asyncio

    from app.core.config import get_settings
    from app.services.ai import ai_client

    monkeypatch.setattr(get_settings(), "gemini_api_key", "")
    ai_client.get_client.cache_clear()

    async def run() -> None:
        async for _ in ai_client.stream_reply([{"role": "user", "content": "hi"}]):
            pass

    with pytest.raises(ai_client.AIError, match="GEMINI_API_KEY"):
        asyncio.run(run())
    ai_client.get_client.cache_clear()
