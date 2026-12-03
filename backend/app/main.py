import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from . import db
from .config import settings
from .routes import router


async def janitor() -> None:
    """Deletes expired connections and stale locations so nothing lingers."""
    while True:
        try:
            await db.db().execute("delete from connections where expires_at < now()")
            await db.db().execute(
                "update presence set visible=false, geog=null where updated_at < now() - interval '30 minutes'"
            )
        except Exception:
            pass
        await asyncio.sleep(600)


@asynccontextmanager
async def lifespan(_: FastAPI):
    await db.init_pool()
    task = asyncio.create_task(janitor())
    yield
    task.cancel()
    await db.close_pool()


app = FastAPI(title="Swapp API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(router)


@app.get("/health")
async def health():
    return {"ok": True}
