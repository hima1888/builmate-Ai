"""The only module that talks to the AI model (Google Gemini, via the google-genai SDK).

The rest of the backend builds conversations in one neutral shape: a list of
`{"role": "user" | "assistant", "content": str | list[block]}` where a block is
`{"type": "text", "text": ...}` or
`{"type": "image", "source": {"type": "base64", "media_type": ..., "data": ...}}`.
This module turns that into Gemini's format, so swapping providers only touches this file.
"""

import base64
import logging
from collections.abc import AsyncIterator
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any, TypeVar

import httpx
from google import genai
from google.genai import errors, types
from pydantic import BaseModel, ValidationError

from app.core.config import get_settings

logger = logging.getLogger(__name__)

PROMPTS_DIR = Path(__file__).parent / "prompts"
REFUSAL_NOTE = "\n\n_I can't help with that request. Try rephrasing or asking something else._"
TRUNCATED_NOTE = "\n\n_(Reply cut off at the length limit. Ask me to continue.)_"

# Finish reasons that mean the model stopped because of a safety or policy filter.
BLOCKED_REASONS = {
    types.FinishReason.SAFETY,
    types.FinishReason.RECITATION,
    types.FinishReason.BLOCKLIST,
    types.FinishReason.PROHIBITED_CONTENT,
    types.FinishReason.SPII,
    types.FinishReason.IMAGE_SAFETY,
    types.FinishReason.IMAGE_PROHIBITED_CONTENT,
}

T = TypeVar("T", bound=BaseModel)


@lru_cache
def load_prompt(name: str) -> str:
    return (PROMPTS_DIR / f"{name}.md").read_text(encoding="utf-8")


@lru_cache
def get_client() -> genai.Client:
    settings = get_settings()
    if not settings.gemini_api_key:
        raise AIError("The AI service is not configured yet (GEMINI_API_KEY is missing).")
    # The SDK retries 408/429/5xx with backoff; the timeout bounds a stalled connection.
    return genai.Client(
        api_key=settings.gemini_api_key,
        http_options=types.HttpOptions(
            timeout=int(settings.ai_timeout_seconds * 1000),
            retry_options=types.HttpRetryOptions(attempts=settings.ai_max_retries + 1),
        ),
    )


class AIError(Exception):
    """A user-safe error raised while generating a reply."""


@dataclass
class Usage:
    """Filled in after a call finishes."""

    model: str = ""
    input_tokens: int = 0
    output_tokens: int = 0
    cache_read_tokens: int = 0

    def add(self, model: str, meta: types.GenerateContentResponseUsageMetadata | None) -> None:
        self.model = model
        if meta is None:
            return
        self.input_tokens += meta.prompt_token_count or 0
        self.output_tokens += (meta.candidates_token_count or 0) + (meta.thoughts_token_count or 0)
        self.cache_read_tokens += meta.cached_content_token_count or 0


def system_instruction(dynamic: str) -> str:
    """The fixed mentor prompt, then the per-request instructions."""
    parts = [load_prompt("mentor_system")]
    if dynamic.strip():
        parts.append(dynamic)
    return "\n\n".join(parts)


def _to_part(block: dict[str, Any]) -> types.Part | None:
    if block.get("type") == "text":
        text = block.get("text") or ""
        return types.Part.from_text(text=text) if text else None
    if block.get("type") == "image":
        src = block.get("source") or {}
        if src.get("type") == "base64":
            return types.Part.from_bytes(
                data=base64.b64decode(src["data"]), mime_type=src["media_type"]
            )
    logger.warning("Skipping unsupported content block %r", block.get("type"))
    return None


def to_contents(messages: list[dict[str, Any]]) -> list[types.Content]:
    """Convert the neutral message list into Gemini `Content`s."""
    contents: list[types.Content] = []
    for m in messages:
        role = "model" if m["role"] == "assistant" else "user"
        raw = m["content"]
        blocks = [{"type": "text", "text": raw}] if isinstance(raw, str) else raw
        parts = [p for p in (_to_part(b) for b in blocks) if p is not None]
        if parts:
            contents.append(types.Content(role=role, parts=parts))
    return contents


def _to_ai_error(e: Exception) -> AIError:
    if isinstance(e, AIError):
        return e
    if isinstance(e, errors.APIError):
        code = e.code or 0
        if code in (401, 403) or (code == 400 and "API key" in str(e)):
            logger.error("Gemini authentication failed: %s", e)
            return AIError("The AI service is not configured correctly (check GEMINI_API_KEY).")
        if code == 429:
            logger.warning("Gemini rate limited: %s", e)
            return AIError(
                "BuildMate has reached the AI service's free usage limit for now. "
                "Please try again in a minute."
            )
        if code == 400:
            logger.error("Gemini rejected the request: %s", e)
            return AIError(
                "The AI service couldn't process this request (it may be too long, or an "
                "attachment may be unsupported)."
            )
        if code == 404:
            logger.error("Gemini model not found: %s", e)
            return AIError("The AI model is not available (check GEMINI_MODEL).")
        logger.error("Gemini API error %s: %s", code, e)
        return AIError("The AI service returned an error. Please try again.")
    if isinstance(e, httpx.TimeoutException):
        logger.error("Gemini timed out: %s", e)
        return AIError("The AI service took too long to respond. Please try again.")
    if isinstance(e, httpx.HTTPError):
        logger.error("Gemini connection error: %s", e)
        return AIError("Could not reach the AI service. Please try again.")
    logger.exception("Unexpected AI error")
    return AIError("Something went wrong while generating the reply.")


def _blocked(response: types.GenerateContentResponse) -> bool:
    fb = response.prompt_feedback
    if fb is not None and fb.block_reason is not None:
        return True
    cand = response.candidates[0] if response.candidates else None
    return cand is not None and cand.finish_reason in BLOCKED_REASONS


def _truncated(response: types.GenerateContentResponse) -> bool:
    cand = response.candidates[0] if response.candidates else None
    return cand is not None and cand.finish_reason == types.FinishReason.MAX_TOKENS


def _chunk_text(response: types.GenerateContentResponse) -> str:
    cand = response.candidates[0] if response.candidates else None
    if cand is None or cand.content is None or not cand.content.parts:
        return ""
    # Skip thought summaries; only the answer text goes to the user.
    return "".join(p.text for p in cand.content.parts if p.text and not p.thought)


async def stream_reply(
    messages: list[dict[str, Any]], *, system: str = "", usage: Usage | None = None
) -> AsyncIterator[str]:
    """Stream the assistant's reply text.

    `messages` alternate user/assistant and end with a user turn. `content` may be a string or a
    list of content blocks (text, image).
    """
    settings = get_settings()
    last: types.GenerateContentResponse | None = None
    try:
        client = get_client()
        stream = await client.aio.models.generate_content_stream(
            model=settings.gemini_model,
            contents=to_contents(messages),  # type: ignore[arg-type]
            config=types.GenerateContentConfig(
                system_instruction=system_instruction(system),
                max_output_tokens=settings.ai_max_output_tokens,
            ),
        )
        async for chunk in stream:
            last = chunk
            text = _chunk_text(chunk)
            if text:
                yield text
    except (errors.APIError, httpx.HTTPError, AIError) as e:
        raise _to_ai_error(e) from e

    if last is None:
        raise AIError("The AI service returned an empty reply. Please try again.")
    if usage is not None:
        usage.add(last.model_version or settings.gemini_model, last.usage_metadata)
    if _blocked(last):
        yield REFUSAL_NOTE
    elif _truncated(last):
        yield TRUNCATED_NOTE


async def generate_structured(
    prompt: str, output_type: type[T], *, system: str = "", usage: Usage | None = None
) -> T:
    """One request whose answer is validated against `output_type` (a Pydantic model)."""
    settings = get_settings()
    try:
        client = get_client()
        response = await client.aio.models.generate_content(
            model=settings.gemini_model,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction(system),
                max_output_tokens=settings.ai_max_output_tokens,
                response_mime_type="application/json",
                response_schema=output_type,
            ),
        )
    except (errors.APIError, httpx.HTTPError, AIError) as e:
        raise _to_ai_error(e) from e

    if usage is not None:
        usage.add(response.model_version or settings.gemini_model, response.usage_metadata)
    if _blocked(response):
        raise AIError("The AI declined this request. Try a different topic or wording.")
    if _truncated(response):
        raise AIError("The result was too long. Try asking for fewer items.")
    parsed = response.parsed
    if isinstance(parsed, output_type):
        return parsed
    # Fall back to validating the raw JSON text ourselves.
    try:
        return output_type.model_validate_json(response.text or "")
    except (ValidationError, ValueError) as e:
        logger.error("Gemini returned output that doesn't match %s: %s", output_type.__name__, e)
        raise AIError("The AI returned an unexpected format. Please try again.") from e
