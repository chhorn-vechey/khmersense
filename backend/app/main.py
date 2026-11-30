"""KhmerSense API: Khmer & English comment sentiment from YouTube links, pasted text or files.

Every analysis endpoint returns one JSON object, or - with `?stream=true` - newline-delimited JSON:
progress messages ({"type": "progress", "stage", "done", "total"}) followed by the result
({"type": "result", "source", "report"}) or an error ({"type": "error", "status", "detail"}).
"""
from __future__ import annotations

import asyncio
import logging
import io
import json
from typing import Awaitable, Callable

import httpx
import pandas as pd
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from . import config, youtube
from .report import analyse
from .sentiment import get_analyzer

app = FastAPI(title="KhmerSense", version="0.2.0")

Emit = Callable[[dict], None]


class TextsIn(BaseModel):
    texts: list[str] = Field(..., min_length=1)


class YouTubeIn(BaseModel):
    url: str
    limit: int = Field(500, ge=10, le=10000)
    order: str = Field("relevance", pattern="^(relevance|time)$")


def _noop(_msg: dict) -> None:
    return None


async def _run(comments: list[dict], emit: Emit = _noop) -> dict:
    if not comments:
        raise HTTPException(422, "No comments to analyse.")
    comments = comments[: config.MAX_COMMENTS]
    total = len(comments)
    emit({"type": "progress", "stage": "analysing", "done": 0, "total": total})

    def progress(done: int, all_: int) -> None:
        emit({"type": "progress", "stage": "analysing", "done": done, "total": all_})

    try:
        return await run_in_threadpool(analyse, comments, get_analyzer(), config.MAX_TEXT_CHARS, progress, config.PROGRESS_CHUNK)
    except OSError as exc:  # model download / load failure
        raise HTTPException(503, f"The sentiment model couldn't be loaded: {exc}") from exc


async def _respond(work: Callable[[Emit], Awaitable[dict]], stream: bool):
    """Run `work` once; return its result as JSON, or stream progress + result as NDJSON."""
    if not stream:
        return await work(_noop)

    loop = asyncio.get_running_loop()
    queue: asyncio.Queue = asyncio.Queue()

    def emit(msg: dict | None) -> None:  # safe from worker threads
        loop.call_soon_threadsafe(queue.put_nowait, msg)

    async def runner():
        try:
            emit({"type": "result", **(await work(emit))})
        except HTTPException as exc:
            emit({"type": "error", "status": exc.status_code, "detail": exc.detail})
        except Exception as exc:  # noqa: BLE001 - never leak internals to the client
            logging.getLogger("khmersense").exception("analysis failed")
            # ZeroGPU errors (e.g. quota) are meant for users; anything else stays generic.
            gpu = type(exc).__module__.startswith("spaces") or "GPU" in type(exc).__name__
            emit({"type": "error", "status": 500, "detail": str(exc) if gpu else "Something went wrong while analysing."})
        finally:
            emit(None)

    task = asyncio.create_task(runner())

    async def lines():
        while (msg := await queue.get()) is not None:
            yield json.dumps(msg, ensure_ascii=False) + "\n"
        await task

    return StreamingResponse(lines(), media_type="application/x-ndjson", headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})


@app.get("/api/health")
def health():
    a = get_analyzer()
    return {"status": "ok", "model": a.model_name, "model_loaded": a.loaded,
            "youtube_enabled": bool(config.YOUTUBE_API_KEY), "max_comments": config.MAX_COMMENTS,
            "facebook_enabled": False}


MODEL_CARD = config.BACKEND_DIR / "app" / "model_card.json"


@app.get("/api/model")
def model_card():
    """Evaluation of the deployed model (written by training/finetune.py), if available."""
    if not MODEL_CARD.exists():
        raise HTTPException(404, "No model card.")
    return json.loads(MODEL_CARD.read_text(encoding="utf-8"))


@app.post("/api/analyze")
async def analyze_texts(body: TextsIn, stream: bool = False):
    async def work(emit: Emit) -> dict:
        return {"source": {"type": "text"}, "report": await _run([{"text": t} for t in body.texts], emit)}

    return await _respond(work, stream)


@app.post("/api/youtube")
async def analyze_youtube(body: YouTubeIn, stream: bool = False):
    async def work(emit: Emit) -> dict:
        if not config.YOUTUBE_API_KEY:
            raise HTTPException(503, "YouTube isn't set up yet: add YOUTUBE_API_KEY to backend/.env.")
        try:
            vid = youtube.extract_video_id(body.url)
            limit = min(body.limit, config.MAX_COMMENTS)
            async with httpx.AsyncClient(timeout=20) as client:
                video = await youtube.fetch_video(vid, config.YOUTUBE_API_KEY, client)
                expected = min(limit, video["comment_count"] or limit)
                emit({"type": "progress", "stage": "fetching", "done": 0, "total": expected})
                comments = await youtube.fetch_comments(
                    vid, config.YOUTUBE_API_KEY, limit, client, body.order,
                    on_page=lambda n: emit({"type": "progress", "stage": "fetching", "done": n, "total": expected}),
                )
        except youtube.YouTubeError as exc:
            raise HTTPException(exc.status, str(exc)) from exc
        except httpx.HTTPError as exc:
            raise HTTPException(502, "Couldn't reach YouTube. Check your internet connection.") from exc
        if not comments:
            raise HTTPException(422, "This video has no comments yet.")
        return {"source": {"type": "youtube", "video": video}, "report": await _run(comments, emit)}

    return await _respond(work, stream)


TEXT_COLUMNS = ("comment", "comments", "text", "message", "content", "body", "មតិ")


def _read_table(raw: bytes, name: str) -> tuple[list[str], str]:
    try:
        if name.endswith((".xlsx", ".xls")):
            df = pd.read_excel(io.BytesIO(raw))
        elif name.endswith((".csv", ".txt")):
            df = pd.read_csv(io.BytesIO(raw), encoding="utf-8-sig", sep=None, engine="python")
        else:
            raise HTTPException(415, "Upload a .csv or .xlsx file.")
    except HTTPException:
        raise
    except Exception as exc:  # pandas raises many types
        raise HTTPException(422, f"Couldn't read that file: {exc}") from exc

    cols = {str(c).strip().lower(): c for c in df.columns}
    col = next((cols[c] for c in TEXT_COLUMNS if c in cols), None)
    if col is None:
        text_cols = [c for c in df.columns if df[c].dtype == object]
        if not text_cols:
            raise HTTPException(422, "No text column found. Name it 'comment' or 'text'.")
        col = max(text_cols, key=lambda c: df[c].astype(str).str.len().mean())
    return [str(t) for t in df[col].dropna().tolist() if str(t).strip()], str(col)


@app.post("/api/upload")
async def analyze_file(file: UploadFile = File(...), stream: bool = False):
    raw = await file.read()
    if len(raw) > 5 * 1024 * 1024:
        raise HTTPException(413, "File is larger than 5 MB.")
    filename = file.filename or ""

    async def work(emit: Emit) -> dict:
        texts, col = _read_table(raw, filename.lower())
        return {"source": {"type": "file", "filename": filename, "column": col},
                "report": await _run([{"text": t} for t in texts], emit)}

    return await _respond(work, stream)


# Serve the built frontend (npm run build) from the same server.
if config.FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=config.FRONTEND_DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        f = config.FRONTEND_DIST / path
        return FileResponse(f if path and f.is_file() else config.FRONTEND_DIST / "index.html")
