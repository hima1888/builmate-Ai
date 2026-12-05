"""The only module that talks to the Claude API."""

import logging
from collections.abc import AsyncIterator
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any, TypeVar

import anthropic
from anthropic import AsyncAnthropic
from pydantic import BaseModel

from app.core.config import get_settings

logger = logging.getLogger(__name__)

PROMPTS_DIR = Path(__file__).parent / "prompts"
FALLBACK_BETA = "server-side-fallback-2026-07-01"
REFUSAL_NOTE = "\n\n_I can't help with that request. Try rephrasing or asking something else._"
TRUNCATED_NOTE = "\n\n_(Reply cut off at the length limit. Ask me to continue.)_"

T = TypeVar("T", bound=BaseModel)


@lru_cache
def load_prompt(name: str) -> str:
    return (PROMPTS_DIR / f"{name}.md").read_text(encoding="utf-8")


@lru_cache
def get_client() -> AsyncAnthropic:
    settings = get_settings()
    # With no key set, the SDK falls back to other credential sources (e.g. `ant auth login`).
    # The SDK retries connection errors, 429s and 5xx with backoff; the timeout bounds a stalled
    # connection (streams reset it on every chunk).
    return AsyncAnthropic(
        api_key=settings.anthropic_api_key or None,
        max_retries=settings.claude_max_retries,
        timeout=anthropic.Timeout(settings.claude_timeout_seconds, connect=15.0),
    )


class ClaudeError(Exception):
    """A user-safe error raised while generating a reply."""


@dataclass
class Usage:
    """Filled in after a call finishes."""

    model: str = ""
    input_tokens: int = 0
    output_tokens: int = 0
    cache_read_tokens: int = 0

    def add(self, model: str, usage: Any) -> None:
        self.model = model
        self.input_tokens += (getattr(usage, "input_tokens", 0) or 0) + (
            getattr(usage, "cache_creation_input_tokens", 0) or 0
        )
        self.output_tokens += getattr(usage, "output_tokens", 0) or 0
        self.cache_read_tokens += getattr(usage, "cache_read_input_tokens", 0) or 0


def system_blocks(dynamic: str) -> list[dict[str, Any]]:
    """The fixed mentor prompt (cached), then the per-request instructions."""
    blocks: list[dict[str, Any]] = [
        {
            "type": "text",
            "text": load_prompt("mentor_system"),
            "cache_control": {"type": "ephemeral"},
        }
    ]
    if dynamic.strip():
        blocks.append({"type": "text", "text": dynamic})
    return blocks


def _to_claude_error(e: Exception) -> ClaudeError:
    if isinstance(e, anthropic.AuthenticationError):
        logger.error("Claude authentication failed: %s", e)
        return ClaudeError("The AI service is not configured correctly (check ANTHROPIC_API_KEY).")
    if isinstance(e, anthropic.RateLimitError):
        logger.warning("Claude rate limited: %s", e)
        return ClaudeError("BuildMate is busy right now. Please try again in a moment.")
    if isinstance(e, anthropic.APITimeoutError):
        logger.error("Claude timed out: %s", e)
        return ClaudeError("The AI service took too long to respond. Please try again.")
    if isinstance(e, anthropic.APIConnectionError):
        logger.error("Claude connection error: %s", e)
        return ClaudeError("Could not reach the AI service. Please try again.")
    if isinstance(e, anthropic.BadRequestError):
        logger.error("Claude rejected the request: %s", e)
        return ClaudeError(
            "The AI service couldn't process this request (it may be too long, or an "
            "attachment may be unsupported)."
        )
    if isinstance(e, anthropic.APIStatusError):
        logger.error("Claude API error %s: %s", e.status_code, e)
        return ClaudeError("The AI service returned an error. Please try again.")
    logger.exception("Unexpected Claude error")
    return ClaudeError("Something went wrong while generating the reply.")


async def stream_reply(
    messages: list[dict[str, Any]], *, system: str = "", usage: Usage | None = None
) -> AsyncIterator[str]:
    """Stream the assistant's reply text.

    `messages` alternate user/assistant and end with a user turn. `content` may be a string or a
    list of content blocks (text, image).
    """
    settings = get_settings()
    client = get_client()

    try:
        async with client.beta.messages.stream(
            model=settings.claude_model,
            max_tokens=settings.claude_max_tokens,
            system=system_blocks(system),  # type: ignore[arg-type]
            messages=messages,  # type: ignore[arg-type]
            output_config={"effort": settings.claude_effort},
            # If a safety classifier declines, the API retries on a suitable fallback model.
            betas=[FALLBACK_BETA],
            fallbacks="default",
        ) as stream:
            async for text in stream.text_stream:
                yield text
            final = await stream.get_final_message()
            if usage is not None:
                usage.add(final.model, final.usage)
            if final.stop_reason == "refusal":
                yield REFUSAL_NOTE
            elif final.stop_reason == "max_tokens":
                yield TRUNCATED_NOTE
    except anthropic.AnthropicError as e:
        raise _to_claude_error(e) from e


async def generate_structured(
    prompt: str, output_type: type[T], *, system: str = "", usage: Usage | None = None
) -> T:
    """One request whose answer is validated against `output_type` (a Pydantic model)."""
    settings = get_settings()
    client = get_client()
    try:
        response = await client.messages.parse(
            model=settings.claude_model,
            max_tokens=settings.claude_max_tokens,
            system=system_blocks(system),  # type: ignore[arg-type]
            messages=[{"role": "user", "content": prompt}],
            output_format=output_type,
            output_config={"effort": settings.claude_effort},
        )
    except anthropic.AnthropicError as e:
        raise _to_claude_error(e) from e

    if usage is not None:
        usage.add(response.model, response.usage)
    if response.stop_reason == "refusal":
        raise ClaudeError("The AI declined this request. Try a different topic or wording.")
    if response.stop_reason == "max_tokens":
        raise ClaudeError("The result was too long. Try asking for fewer items.")
    parsed = response.parsed_output
    if parsed is None:
        raise ClaudeError("The AI returned an unexpected format. Please try again.")
    return parsed
