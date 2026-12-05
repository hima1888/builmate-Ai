from functools import lru_cache
from typing import Annotated, Literal

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings, loaded from environment variables / .env."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "BuildMate AI"
    app_env: Literal["development", "staging", "production"] = "development"
    api_v1_prefix: str = "/api/v1"
    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:5173"]

    # Claude
    anthropic_api_key: str = ""
    claude_model: str = "claude-opus-5-5"
    claude_max_tokens: int = 16000
    claude_effort: Literal["low", "medium", "high"] = "medium"
    claude_max_retries: int = 3
    claude_timeout_seconds: float = 120.0

    # Supabase Postgres, e.g. postgresql+asyncpg://postgres.<ref>:<password>@<host>:6543/postgres
    database_url: str = ""

    # Supabase Auth
    supabase_url: str = ""  # https://<project-ref>.supabase.co
    # Publishable (sb_publishable_...) or legacy anon key. Only needed for legacy HS256 projects.
    supabase_publishable_key: str = ""
    supabase_storage_bucket: str = "uploads"

    # Uploads
    max_upload_mb: int = 10

    # Per-user request limits (requests per minute)
    rate_limit_chat_per_minute: int = 20
    rate_limit_generate_per_minute: int = 6
    rate_limit_upload_per_minute: int = 20

    @property
    def supabase_auth_url(self) -> str:
        return f"{self.supabase_url.rstrip('/')}/auth/v1"

    @field_validator("cors_origins", mode="before")
    @classmethod
    def split_origins(cls, v: object) -> object:
        if isinstance(v, str) and not v.startswith("["):
            return [o.strip() for o in v.split(",") if o.strip()]
        return v


@lru_cache
def get_settings() -> Settings:
    return Settings()
