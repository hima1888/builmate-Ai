"""Verify Supabase Auth access tokens.

- Projects on asymmetric signing keys (ES256 / RS256, the Supabase default): verified locally
  against the project's public JWKS, which PyJWT caches.
- Projects still on the legacy HS256 shared secret: Supabase recommends not verifying locally,
  so the token is checked by calling GET /auth/v1/user. Results are cached briefly.
"""

import asyncio
import hashlib
import logging
import time
import uuid
from dataclasses import dataclass, field
from functools import lru_cache

import httpx
import jwt

from app.core.config import get_settings

logger = logging.getLogger(__name__)

ASYMMETRIC_ALGS = ["ES256", "RS256"]
AUDIENCE = "authenticated"
_REMOTE_CACHE_TTL = 60.0


class AuthError(Exception):
    """Token missing, invalid or expired."""


class AuthNotConfiguredError(Exception):
    """SUPABASE_URL is not set."""


@dataclass(frozen=True)
class AuthUser:
    id: uuid.UUID
    email: str | None
    # The raw access token, so the backend can call Supabase Storage as this user.
    token: str = field(default="", repr=False, compare=False)


@lru_cache
def _jwks_client() -> jwt.PyJWKClient:
    url = f"{get_settings().supabase_auth_url}/.well-known/jwks.json"
    return jwt.PyJWKClient(url, cache_keys=True, lifespan=600)


_remote_cache: dict[str, tuple[float, AuthUser]] = {}


def _user_from_claims(claims: dict) -> AuthUser:
    try:
        return AuthUser(id=uuid.UUID(claims["sub"]), email=claims.get("email"))
    except (KeyError, ValueError) as e:
        raise AuthError("Token has no valid user id.") from e


def _verify_local(token: str) -> AuthUser:
    settings = get_settings()
    try:
        signing_key = _jwks_client().get_signing_key_from_jwt(token)
        claims = jwt.decode(
            token,
            signing_key.key,
            algorithms=ASYMMETRIC_ALGS,
            audience=AUDIENCE,
            issuer=settings.supabase_auth_url,
            options={"require": ["exp", "sub", "aud", "iss"]},
        )
    except jwt.PyJWKClientError as e:
        logger.warning("JWKS lookup failed: %s", e)
        raise AuthError("Could not verify session.") from e
    except jwt.PyJWTError as e:
        raise AuthError("Invalid or expired session.") from e
    return _user_from_claims(claims)


async def _verify_remote(token: str) -> AuthUser:
    key = hashlib.sha256(token.encode()).hexdigest()
    now = time.monotonic()
    hit = _remote_cache.get(key)
    if hit and hit[0] > now:
        return hit[1]

    settings = get_settings()
    headers = {"Authorization": f"Bearer {token}"}
    if settings.supabase_publishable_key:
        headers["apikey"] = settings.supabase_publishable_key
    async with httpx.AsyncClient(timeout=10) as client:
        r = await client.get(f"{settings.supabase_auth_url}/user", headers=headers)
    if r.status_code != 200:
        raise AuthError("Invalid or expired session.")
    data = r.json()
    user = _user_from_claims({"sub": data.get("id"), "email": data.get("email")})

    # Never cache past the token's own expiry.
    exp = jwt.decode(token, options={"verify_signature": False}).get("exp", 0)
    ttl = min(_REMOTE_CACHE_TTL, max(0.0, exp - time.time()))
    if len(_remote_cache) > 5000:
        _remote_cache.clear()
    _remote_cache[key] = (now + ttl, user)
    return user


async def verify_access_token(token: str) -> AuthUser:
    if not get_settings().supabase_url:
        raise AuthNotConfiguredError
    try:
        alg = jwt.get_unverified_header(token).get("alg")
    except jwt.PyJWTError as e:
        raise AuthError("Malformed token.") from e

    if alg in ASYMMETRIC_ALGS:
        # PyJWKClient does blocking HTTP on a cache miss, so keep it off the event loop.
        return await asyncio.to_thread(_verify_local, token)
    if alg == "HS256":
        return await _verify_remote(token)
    raise AuthError("Unsupported token type.")
