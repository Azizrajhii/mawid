"""FastAPI entry point: the API, plus the built React app on every other path when it exists."""
import logging
import time
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app import config
from app.api.routes import router, webhooks
from app.db import SessionLocal
from app.seed import ensure_ready, reset_demo

logging.basicConfig(level=logging.INFO, format="%(asctime)s level=%(levelname)s logger=%(name)s %(message)s")
for name in ("httpx", "httpx2", "google_genai"):  # their request lines would put ids in the logs
    logging.getLogger(name).setLevel(logging.WARNING)
logging.getLogger("uvicorn.access").disabled = True  # replaced by access_log below, without query strings
log = logging.getLogger("mawid")


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    ensure_ready()
    if config.DEMO_MODE and not config.SERVERLESS:  # serverless cold starts happen all day: only the nightly job resets there
        with SessionLocal() as db:
            reset_demo(db)
    log.info("ready llm=%s database=%s", config.LLM_PROVIDER, config.DATABASE_URL.split(":")[0])
    yield


app = FastAPI(title="Mawid", description="AI booking agent for a fictional dental clinic", lifespan=lifespan, docs_url="/api/docs", openapi_url="/api/openapi.json")
app.include_router(router)
app.include_router(webhooks)
if config.ALLOWED_ORIGINS:  # same origin by default: no CORS at all
    app.add_middleware(CORSMiddleware, allow_origins=config.ALLOWED_ORIGINS, allow_methods=["GET", "POST"], allow_headers=["Content-Type", "X-Session-Id"])


@app.middleware("http")
async def headers_and_log(request: Request, call_next: Callable[[Request], Awaitable[Response]]) -> Response:
    t0 = time.perf_counter()
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    route = request.scope.get("route")
    if route and request.url.path.startswith(("/api", "/webhooks")):  # the route template, so appointment ids stay out
        log.info("http method=%s route=%s status=%d ms=%d", request.method, route.path, response.status_code, (time.perf_counter() - t0) * 1000)
    return response


DIST = config.ROOT_DIR / "frontend" / "dist"
if DIST.exists() and not config.SERVERLESS:
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str) -> FileResponse:
        file = (DIST / path).resolve()
        return FileResponse(file if path and file.is_file() and file.is_relative_to(DIST.resolve()) else DIST / "index.html")
