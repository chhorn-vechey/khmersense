"""KhmerSense API: Khmer & English comment sentiment from YouTube links, pasted text or files."""
from __future__ import annotations

import io

import httpx
import pandas as pd
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from . import config, youtube
from .report import analyse
from .sentiment import get_analyzer

app = FastAPI(title="KhmerSense", version="0.1.0")


class TextsIn(BaseModel):
    texts: list[str] = Field(..., min_length=1)


class YouTubeIn(BaseModel):
    url: str
    limit: int = Field(500, ge=10, le=10000)
    order: str = Field("relevance", pattern="^(relevance|time)$")


async def _run(comments: list[dict]) -> dict:
    if not comments:
        raise HTTPException(422, "No comments to analyse.")
    comments = comments[: config.MAX_COMMENTS]
    try:
        return await run_in_threadpool(analyse, comments, get_analyzer(), config.MAX_TEXT_CHARS)
    except OSError as exc:  # model download / load failure
        raise HTTPException(503, f"The sentiment model couldn't be loaded: {exc}") from exc


@app.get("/api/health")
def health():
    a = get_analyzer()
    return {"status": "ok", "model": a.model_name, "model_loaded": a.loaded,
            "youtube_enabled": bool(config.YOUTUBE_API_KEY), "max_comments": config.MAX_COMMENTS,
            "facebook_enabled": False}


@app.post("/api/analyze")
async def analyze_texts(body: TextsIn):
    return {"source": {"type": "text"}, "report": await _run([{"text": t} for t in body.texts])}


@app.post("/api/youtube")
async def analyze_youtube(body: YouTubeIn):
    if not config.YOUTUBE_API_KEY:
        raise HTTPException(503, "YouTube isn't set up yet: add YOUTUBE_API_KEY to backend/.env.")
    try:
        vid = youtube.extract_video_id(body.url)
        limit = min(body.limit, config.MAX_COMMENTS)
        async with httpx.AsyncClient(timeout=20) as client:
            video = await youtube.fetch_video(vid, config.YOUTUBE_API_KEY, client)
            comments = await youtube.fetch_comments(vid, config.YOUTUBE_API_KEY, limit, client, body.order)
    except youtube.YouTubeError as exc:
        raise HTTPException(exc.status, str(exc)) from exc
    except httpx.HTTPError as exc:
        raise HTTPException(502, "Couldn't reach YouTube. Check your internet connection.") from exc
    if not comments:
        raise HTTPException(422, "This video has no comments yet.")
    return {"source": {"type": "youtube", "video": video}, "report": await _run(comments)}


TEXT_COLUMNS = ("comment", "comments", "text", "message", "content", "body", "មតិ")


@app.post("/api/upload")
async def analyze_file(file: UploadFile = File(...)):
    raw = await file.read()
    if len(raw) > 5 * 1024 * 1024:
        raise HTTPException(413, "File is larger than 5 MB.")
    name = (file.filename or "").lower()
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
    texts = [str(t) for t in df[col].dropna().tolist() if str(t).strip()]
    return {"source": {"type": "file", "filename": file.filename, "column": str(col)},
            "report": await _run([{"text": t} for t in texts])}


# Serve the built frontend (npm run build) from the same server.
if config.FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=config.FRONTEND_DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        f = config.FRONTEND_DIST / path
        return FileResponse(f if path and f.is_file() else config.FRONTEND_DIST / "index.html")
