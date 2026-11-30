"""Hugging Face Spaces entry point (Gradio SDK, free CPU tier).

The Space runs `python app.py` and expects a web server on port 7860. We serve KhmerSense's own
FastAPI app (API + prebuilt React UI in frontend/dist) directly with uvicorn.
"""
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "backend"))
os.environ.setdefault("SENTIMENT_BACKEND", "hf")

import uvicorn  # noqa: E402

from app.main import app  # noqa: E402

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "7860")))
