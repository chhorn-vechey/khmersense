"""Fetch public YouTube comments through the official YouTube Data API v3.

Only comment text, like count and date are kept - never author names or channel IDs.
"""
from __future__ import annotations

import re
from urllib.parse import parse_qs, urlparse

import httpx

API = "https://www.googleapis.com/youtube/v3"
_ID = re.compile(r"^[A-Za-z0-9_-]{11}$")


class YouTubeError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


def extract_video_id(url: str) -> str:
    """Accepts watch?v=, youtu.be/, /shorts/, /live/, /embed/ links or a bare 11-char ID."""
    url = (url or "").strip()
    if _ID.match(url):
        return url
    if not url.startswith(("http://", "https://")):
        url = "https://" + url
    u = urlparse(url)
    host = (u.hostname or "").lower().removeprefix("www.").removeprefix("m.")
    if host == "youtu.be":
        candidate = u.path.strip("/").split("/")[0]
    elif host in ("youtube.com", "music.youtube.com", "youtube-nocookie.com"):
        if u.path == "/watch":
            candidate = parse_qs(u.query).get("v", [""])[0]
        else:
            parts = [p for p in u.path.split("/") if p]
            candidate = parts[1] if len(parts) >= 2 and parts[0] in ("shorts", "live", "embed", "v") else ""
    else:
        raise YouTubeError("That doesn't look like a YouTube link.")
    if not _ID.match(candidate or ""):
        raise YouTubeError("Couldn't find a video ID in that YouTube link.")
    return candidate


def _api_error(resp: httpx.Response) -> YouTubeError:
    try:
        err = resp.json().get("error", {})
        reason = (err.get("errors") or [{}])[0].get("reason", "")
    except ValueError:
        reason = ""
    messages = {
        "commentsDisabled": ("Comments are turned off for this video.", 422),
        "videoNotFound": ("Video not found. Is it public?", 404),
        "quotaExceeded": ("Today's free YouTube API quota is used up. Try again tomorrow.", 429),
        "keyInvalid": ("The YouTube API key is invalid. Check backend/.env.", 500),
        "forbidden": ("YouTube refused access to this video's comments.", 403),
    }
    msg, status = messages.get(reason, (f"YouTube API error ({resp.status_code}).", 502))
    return YouTubeError(msg, status)


async def fetch_video(video_id: str, api_key: str, client: httpx.AsyncClient) -> dict:
    r = await client.get(f"{API}/videos", params={"part": "snippet,statistics", "id": video_id, "key": api_key})
    if r.status_code != 200:
        raise _api_error(r)
    items = r.json().get("items", [])
    if not items:
        raise YouTubeError("Video not found. Is it public?", 404)
    sn, st = items[0]["snippet"], items[0].get("statistics", {})
    thumbs = sn.get("thumbnails", {})
    thumb = (thumbs.get("medium") or thumbs.get("high") or thumbs.get("default") or {}).get("url")
    return {
        "id": video_id,
        "title": sn.get("title", ""),
        "channel": sn.get("channelTitle", ""),
        "published_at": sn.get("publishedAt"),
        "thumbnail": thumb,
        "comment_count": int(st["commentCount"]) if "commentCount" in st else None,
        "url": f"https://www.youtube.com/watch?v={video_id}",
    }


async def fetch_comments(video_id: str, api_key: str, limit: int, client: httpx.AsyncClient, order: str = "relevance",
                         on_page=None) -> list[dict]:
    """Top-level comments, newest pages first, up to `limit`. Costs 1 quota unit per 100 comments."""
    comments: list[dict] = []
    token = None
    while len(comments) < limit:
        params = {"part": "snippet", "videoId": video_id, "maxResults": 100, "textFormat": "plainText",
                  "order": order, "key": api_key}
        if token:
            params["pageToken"] = token
        r = await client.get(f"{API}/commentThreads", params=params)
        if r.status_code != 200:
            raise _api_error(r)
        data = r.json()
        for item in data.get("items", []):
            s = item["snippet"]["topLevelComment"]["snippet"]
            comments.append({"text": s.get("textOriginal") or s.get("textDisplay", ""),
                             "likes": int(s.get("likeCount", 0)), "published_at": s.get("publishedAt")})
        if on_page:
            on_page(min(len(comments), limit))
        token = data.get("nextPageToken")
        if not token:
            break
    return comments[:limit]
