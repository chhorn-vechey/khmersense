import os

os.environ["SENTIMENT_BACKEND"] = "keyword"
os.environ["YOUTUBE_API_KEY"] = "test-key"

import asyncio  # noqa: E402

import httpx  # noqa: E402
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app import config, youtube  # noqa: E402
from app.main import app  # noqa: E402
from app.sentiment import detect_language  # noqa: E402

config.YOUTUBE_API_KEY = "test-key"
client = TestClient(app)


@pytest.mark.parametrize("url", [
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtu.be/dQw4w9WgXcQ?si=abc",
    "youtube.com/shorts/dQw4w9WgXcQ",
    "https://m.youtube.com/watch?v=dQw4w9WgXcQ&t=10s",
    "https://www.youtube.com/live/dQw4w9WgXcQ",
    "dQw4w9WgXcQ",
])
def test_extract_video_id(url):
    assert youtube.extract_video_id(url) == "dQw4w9WgXcQ"


@pytest.mark.parametrize("url", ["https://facebook.com/x", "https://youtube.com/watch?v=short", ""])
def test_extract_video_id_rejects(url):
    with pytest.raises(youtube.YouTubeError):
        youtube.extract_video_id(url)


def test_detect_language():
    assert detect_language("ល្អណាស់") == "km"
    assert detect_language("so good") == "en"
    assert detect_language("video ល្អណាស់ good") == "mixed"
    assert detect_language("👍👍") == "other"


def test_analyze_texts_report_shape():
    r = client.post("/api/analyze", json={"texts": ["I love this", "ល្អណាស់", "worst video", "ok", "  "]})
    assert r.status_code == 200
    rep = r.json()["report"]
    assert rep["total"] == 4  # blank line dropped
    assert rep["counts"] == {"negative": 1, "neutral": 1, "positive": 2}
    assert rep["languages"]["km"] == 1
    assert rep["net_score"] == 25
    assert rep["needs_attention"][0]["text"] == "worst video"


def test_upload_csv_picks_comment_column():
    csv = "id,comment\n1,great video\n2,bad sound\n".encode()
    r = client.post("/api/upload", files={"file": ("c.csv", csv, "text/csv")})
    assert r.status_code == 200
    assert r.json()["source"]["column"] == "comment"
    assert r.json()["report"]["total"] == 2


def test_upload_rejects_other_types():
    r = client.post("/api/upload", files={"file": ("c.pdf", b"x", "application/pdf")})
    assert r.status_code == 415


def _mock_transport(pages, comments_status=200, reason=None):
    def handler(request: httpx.Request):
        if request.url.path.endswith("/videos"):
            return httpx.Response(200, json={"items": [{"snippet": {"title": "T", "channelTitle": "C", "thumbnails": {}},
                                                        "statistics": {"commentCount": "3"}}]})
        if comments_status != 200:
            return httpx.Response(comments_status, json={"error": {"errors": [{"reason": reason}]}})
        token = request.url.params.get("pageToken")
        return httpx.Response(200, json=pages[token])
    return httpx.MockTransport(handler)


def _c(text, likes=0):
    return {"snippet": {"topLevelComment": {"snippet": {"textOriginal": text, "likeCount": likes,
                                                         "publishedAt": "2026-11-28T10:00:00Z",
                                                         "authorDisplayName": "SECRET"}}}}


def test_fetch_comments_paginates_and_drops_author():
    pages = {None: {"items": [_c("a"), _c("b")], "nextPageToken": "p2"}, "p2": {"items": [_c("c", 5)]}}

    async def go():
        async with httpx.AsyncClient(transport=_mock_transport(pages)) as c:
            return await youtube.fetch_comments("dQw4w9WgXcQ", "k", 10, c)

    got = asyncio.run(go())
    assert [g["text"] for g in got] == ["a", "b", "c"]
    assert all("SECRET" not in str(g) for g in got)


def test_fetch_comments_disabled_message():
    async def go():
        async with httpx.AsyncClient(transport=_mock_transport({}, 403, "commentsDisabled")) as c:
            return await youtube.fetch_comments("dQw4w9WgXcQ", "k", 10, c)

    with pytest.raises(youtube.YouTubeError, match="turned off"):
        asyncio.run(go())


def test_youtube_endpoint_end_to_end(monkeypatch):
    pages = {None: {"items": [_c("love it", 9), _c("so boring")]}}
    real = httpx.AsyncClient
    monkeypatch.setattr(httpx, "AsyncClient", lambda **kw: real(transport=_mock_transport(pages)))
    r = client.post("/api/youtube", json={"url": "https://youtu.be/dQw4w9WgXcQ", "limit": 50})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["source"]["video"]["title"] == "T"
    assert body["report"]["counts"]["positive"] == 1
    assert body["report"]["counts"]["negative"] == 1


def test_youtube_bad_link():
    r = client.post("/api/youtube", json={"url": "https://facebook.com/post/1"})
    assert r.status_code == 400


def test_stream_reports_progress_then_result():
    texts = [f"great video {i}" for i in range(250)]
    with client.stream("POST", "/api/analyze?stream=true", json={"texts": texts}) as r:
        assert r.headers["content-type"].startswith("application/x-ndjson")
        msgs = [__import__("json").loads(line) for line in r.iter_lines() if line]
    progress = [m for m in msgs if m["type"] == "progress"]
    assert progress[0]["done"] == 0 and progress[-1]["done"] == 250
    assert msgs[-1]["type"] == "result" and msgs[-1]["report"]["total"] == 250


def test_stream_reports_errors_as_messages():
    with client.stream("POST", "/api/youtube?stream=true", json={"url": "https://facebook.com/x"}) as r:
        msgs = [__import__("json").loads(line) for line in r.iter_lines() if line]
    assert msgs[-1] == {"type": "error", "status": 400, "detail": "That doesn't look like a YouTube link."}


def test_highlights_skip_low_confidence():
    from app.report import analyse
    from app.sentiment import Prediction

    class Fake:
        def predict(self, texts):
            return [Prediction("negative", 0.55, {}), Prediction("negative", 0.9, {})][: len(texts)]

    rep = analyse([{"text": "unsure", "likes": 999}, {"text": "sure", "likes": 1}], Fake())
    assert [i["text"] for i in rep["needs_attention"]] == ["sure"]
    assert rep["low_confidence"] == 1
