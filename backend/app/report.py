"""Turns raw comments into an analysed report the UI can render."""
from __future__ import annotations

from collections import Counter, defaultdict

from .sentiment import LABELS, clean, detect_language

# Highlights ("needs attention", "what people love") only use comments the model is sure about.
HIGHLIGHT_MIN_CONFIDENCE = 0.7
# Below this, the UI marks a comment as "low confidence".
LOW_CONFIDENCE = 0.6


def analyse(comments: list[dict], analyzer, max_chars: int = 2000, on_progress=None, chunk: int = 100) -> dict:
    """Classify comments in chunks so callers can report progress (done, total)."""
    rows = []
    for c in comments:
        text = clean(c.get("text", ""), max_chars)
        if text:
            rows.append({**c, "text": text})
    texts = [r["text"] for r in rows]
    preds = []
    for i in range(0, len(texts), max(1, chunk)):
        preds.extend(analyzer.predict(texts[i : i + chunk]))
        if on_progress:
            on_progress(len(preds), len(texts))

    items = []
    for i, (r, p) in enumerate(zip(rows, preds)):
        items.append({
            "id": i,
            "text": r["text"],
            "language": detect_language(r["text"]),
            "label": p.label,
            "confidence": p.confidence,
            "scores": p.scores,
            "likes": r.get("likes"),
            "published_at": r.get("published_at"),
        })

    total = len(items)
    counts = Counter(it["label"] for it in items)
    langs = Counter(it["language"] for it in items)

    # daily trend (only when dates exist)
    by_day: dict[str, Counter] = defaultdict(Counter)
    for it in items:
        if it["published_at"]:
            by_day[it["published_at"][:10]][it["label"]] += 1
    trend = [{"date": d, **{k: by_day[d].get(k, 0) for k in LABELS}} for d in sorted(by_day)]

    def top(label: str, n: int = 5):
        """Most-liked comments of a label, only where the model is confident (fewer false alarms)."""
        pool = [it for it in items if it["label"] == label and it["confidence"] >= HIGHLIGHT_MIN_CONFIDENCE]
        pool.sort(key=lambda it: ((it["likes"] or 0), it["confidence"]), reverse=True)
        return pool[:n]

    low_confidence = sum(1 for it in items if it["confidence"] < LOW_CONFIDENCE)

    score = round(((counts["positive"] - counts["negative"]) / total) * 100) if total else 0
    return {
        "total": total,
        "counts": {k: counts.get(k, 0) for k in LABELS},
        "percent": {k: round(counts.get(k, 0) / total * 100, 1) if total else 0.0 for k in LABELS},
        "net_score": score,  # -100 (all negative) .. +100 (all positive)
        "languages": {k: langs.get(k, 0) for k in ("km", "en", "mixed", "other")},
        "trend": trend,
        "needs_attention": top("negative"),
        "top_positive": top("positive"),
        "low_confidence": low_confidence,
        "thresholds": {"highlight": HIGHLIGHT_MIN_CONFIDENCE, "low": LOW_CONFIDENCE},
        "items": items,
    }
