import time
import httpx
from fastapi import Header, HTTPException
from .config import settings

http = httpx.AsyncClient(timeout=10)
_cache: dict[str, tuple[str, float]] = {}


async def current_user(authorization: str | None = Header(default=None)) -> str:
    """Validate the Supabase access token by asking Supabase Auth (works with any signing key type)."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "Sign in to continue")
    token = authorization.split(" ", 1)[1]
    hit = _cache.get(token)
    if hit and hit[1] > time.time():
        return hit[0]
    r = await http.get(
        f"{settings.supabase_url}/auth/v1/user",
        headers={"apikey": settings.supabase_anon_key, "Authorization": f"Bearer {token}"},
    )
    if r.status_code != 200:
        raise HTTPException(401, "Your session expired. Sign in again")
    uid = r.json()["id"]
    if len(_cache) > 2000:
        _cache.clear()
    _cache[token] = (uid, time.time() + 60)
    return uid


_hits: dict[tuple[str, str], list[float]] = {}


def limit(user: str, key: str, n: int, per: int = 60) -> None:
    """Tiny in-memory rate limiter (per instance). Swap for Redis if you scale out."""
    now = time.time()
    h = [t for t in _hits.get((user, key), []) if now - t < per]
    if len(h) >= n:
        raise HTTPException(429, "Slow down a little and try again soon")
    h.append(now)
    _hits[(user, key)] = h
