"""Token verification, using a locally generated ES256 key in place of Supabase's JWKS."""

import time
import uuid

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec

from app.core import security
from app.core.config import get_settings
from app.core.security import AuthError, verify_access_token
from app.services.chat_service import build_history

PROJECT_URL = "https://testproject.supabase.co"
ISSUER = f"{PROJECT_URL}/auth/v1"
USER_ID = "33333333-3333-3333-3333-333333333333"
KEY = ec.generate_private_key(ec.SECP256R1())


class FakeJWKS:
    def get_signing_key_from_jwt(self, token: str):  # type: ignore[no-untyped-def]
        return jwt.PyJWK.from_dict(
            {**jwt.algorithms.ECAlgorithm.to_jwk(KEY.public_key(), as_dict=True), "alg": "ES256"}
        )


@pytest.fixture(autouse=True)
def supabase_settings(monkeypatch):  # type: ignore[no-untyped-def]
    monkeypatch.setattr(get_settings(), "supabase_url", PROJECT_URL)
    monkeypatch.setattr(security, "_jwks_client", lambda: FakeJWKS())


def make_token(**overrides) -> str:  # type: ignore[no-untyped-def]
    claims = {
        "sub": USER_ID,
        "email": "student@example.com",
        "aud": "authenticated",
        "iss": ISSUER,
        "role": "authenticated",
        "exp": int(time.time()) + 3600,
        **overrides,
    }
    return jwt.encode(claims, KEY, algorithm="ES256", headers={"kid": "test"})


async def test_valid_token() -> None:
    user = await verify_access_token(make_token())
    assert user.id == uuid.UUID(USER_ID)
    assert user.email == "student@example.com"


@pytest.mark.parametrize(
    "overrides",
    [
        {"exp": int(time.time()) - 10},
        {"aud": "anon"},
        {"iss": "https://evil.supabase.co/auth/v1"},
        {"sub": "not-a-uuid"},
    ],
)
async def test_rejected_tokens(overrides) -> None:  # type: ignore[no-untyped-def]
    with pytest.raises(AuthError):
        await verify_access_token(make_token(**overrides))


async def test_token_signed_by_other_key_is_rejected() -> None:
    other = ec.generate_private_key(ec.SECP256R1())
    token = jwt.encode(
        {"sub": USER_ID, "aud": "authenticated", "iss": ISSUER, "exp": int(time.time()) + 60},
        other,
        algorithm="ES256",
    )
    with pytest.raises(AuthError):
        await verify_access_token(token)


async def test_hs256_tokens_are_checked_with_supabase(monkeypatch) -> None:  # type: ignore[no-untyped-def]
    seen = []

    async def fake_remote(token: str):  # type: ignore[no-untyped-def]
        seen.append(token)
        return security.AuthUser(id=uuid.UUID(USER_ID), email=None)

    monkeypatch.setattr(security, "_verify_remote", fake_remote)
    token = jwt.encode({"sub": USER_ID}, "legacy-secret-long-enough-for-hs256!", algorithm="HS256")
    user = await verify_access_token(token)
    assert user.id == uuid.UUID(USER_ID) and seen == [token]


async def test_unsigned_tokens_are_rejected() -> None:
    token = jwt.encode({"sub": USER_ID}, None, algorithm="none")
    with pytest.raises(AuthError):
        await verify_access_token(token)


def test_build_history_merges_and_starts_with_user() -> None:
    class M:
        def __init__(self, role: str, content: str) -> None:
            self.role, self.content = role, content

    msgs = [M("assistant", "orphan"), M("user", "a"), M("user", "b"), M("assistant", "c")]
    assert build_history(msgs) == [  # type: ignore[arg-type]
        {"role": "user", "content": "a\n\nb"},
        {"role": "assistant", "content": "c"},
    ]
