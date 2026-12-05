import json

from fastapi.testclient import TestClient

from app.main import app
from tests.conftest import USER_A, USER_B, FakeClaude

client = TestClient(app)


def sse_events(text: str) -> list[tuple[str, dict]]:
    events = []
    for block in text.replace("\r\n", "\n").strip().split("\n\n"):
        name, data = "message", ""
        for line in block.split("\n"):
            if line.startswith("event:"):
                name = line[6:].strip()
            elif line.startswith("data:"):
                data += line[5:].strip()
        events.append((name, json.loads(data) if data else {}))
    return events


def test_health() -> None:
    r = client.get("/api/v1/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_endpoints_require_sign_in() -> None:
    assert client.get("/api/v1/conversations").status_code == 401
    assert client.post("/api/v1/chat/stream", json={"message": "hi"}).status_code == 401


def test_new_chat_is_saved_and_listed(as_user, fake_claude: FakeClaude) -> None:  # type: ignore[no-untyped-def]
    c = as_user(USER_A)
    r = c.post("/api/v1/chat/stream", json={"message": "Help me plan a robot project"})
    assert r.status_code == 200
    events = sse_events(r.text)
    assert events[0][0] == "meta" and events[0][1]["is_new"] is True
    assert [e[1]["text"] for e in events if e[0] == "delta"] == ["Hello", ", student!"]
    assert events[-1][0] == "done"
    conv_id = events[0][1]["conversation_id"]

    listed = c.get("/api/v1/conversations").json()
    assert [x["id"] for x in listed] == [conv_id]
    assert listed[0]["title"] == "Help me plan a robot project"

    detail = c.get(f"/api/v1/conversations/{conv_id}").json()
    assert [(m["role"], m["content"]) for m in detail["messages"]] == [
        ("user", "Help me plan a robot project"),
        ("assistant", "Hello, student!"),
    ]


def test_follow_up_sends_full_history(as_user, fake_claude: FakeClaude) -> None:  # type: ignore[no-untyped-def]
    c = as_user(USER_A)
    first = sse_events(c.post("/api/v1/chat/stream", json={"message": "First"}).text)
    conv_id = first[0][1]["conversation_id"]
    fake_claude.reply = ["Second answer"]
    c.post("/api/v1/chat/stream", json={"message": "Second", "conversation_id": conv_id})

    assert fake_claude.calls[-1] == [
        {"role": "user", "content": "First"},
        {"role": "assistant", "content": "Hello, student!"},
        {"role": "user", "content": "Second"},
    ]
    detail = c.get(f"/api/v1/conversations/{conv_id}").json()
    assert len(detail["messages"]) == 4


def test_users_cannot_see_each_others_chats(as_user, fake_claude: FakeClaude) -> None:  # type: ignore[no-untyped-def]
    c = as_user(USER_A)
    conv_id = sse_events(c.post("/api/v1/chat/stream", json={"message": "Mine"}).text)[0][1][
        "conversation_id"
    ]

    c = as_user(USER_B)
    assert c.get("/api/v1/conversations").json() == []
    assert c.get(f"/api/v1/conversations/{conv_id}").status_code == 404
    assert c.patch(f"/api/v1/conversations/{conv_id}", json={"title": "x"}).status_code == 404
    assert c.delete(f"/api/v1/conversations/{conv_id}").status_code == 404
    r = c.post("/api/v1/chat/stream", json={"message": "Hi", "conversation_id": conv_id})
    assert r.status_code == 404

    c = as_user(USER_A)
    assert c.get(f"/api/v1/conversations/{conv_id}").status_code == 200


def test_rename_and_delete(as_user, fake_claude: FakeClaude) -> None:  # type: ignore[no-untyped-def]
    c = as_user(USER_A)
    conv_id = sse_events(c.post("/api/v1/chat/stream", json={"message": "Hi"}).text)[0][1][
        "conversation_id"
    ]
    assert c.patch(f"/api/v1/conversations/{conv_id}", json={"title": "Robot"}).status_code == 204
    assert c.get(f"/api/v1/conversations/{conv_id}").json()["title"] == "Robot"
    assert c.delete(f"/api/v1/conversations/{conv_id}").status_code == 204
    assert c.get(f"/api/v1/conversations/{conv_id}").status_code == 404
    assert c.get("/api/v1/conversations").json() == []


def test_failed_reply_keeps_user_message(as_user, monkeypatch) -> None:  # type: ignore[no-untyped-def]
    from app.services import chat_service
    from app.services.ai.claude_client import ClaudeError

    async def failing(_messages, **_kwargs):  # type: ignore[no-untyped-def]
        raise ClaudeError("AI is down")
        yield  # pragma: no cover

    monkeypatch.setattr(chat_service, "stream_reply", failing)
    c = as_user(USER_A)
    events = sse_events(c.post("/api/v1/chat/stream", json={"message": "Hi"}).text)
    assert events[-1] == ("error", {"message": "AI is down"})
    conv_id = events[0][1]["conversation_id"]
    msgs = c.get(f"/api/v1/conversations/{conv_id}").json()["messages"]
    assert [m["role"] for m in msgs] == ["user"]
