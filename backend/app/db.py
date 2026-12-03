import asyncpg
from .config import settings

pool: asyncpg.Pool | None = None


async def init_pool() -> None:
    global pool
    # statement_cache_size=0 is required for Supabase's transaction pooler (pgbouncer)
    pool = await asyncpg.create_pool(
        settings.database_url, min_size=1, max_size=5, statement_cache_size=0, ssl="require"
    )


async def close_pool() -> None:
    if pool:
        await pool.close()


def db() -> asyncpg.Pool:
    assert pool is not None, "database pool not ready"
    return pool
