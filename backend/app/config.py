"""Settings, read from environment variables (and backend/.env if present)."""
import os
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")

# Free key from Google Cloud Console -> "YouTube Data API v3". Never commit it.
YOUTUBE_API_KEY = os.getenv("YOUTUBE_API_KEY", "").strip()

# "hf" = real Hugging Face model; "keyword" = tiny rule-based model for tests / offline demo.
SENTIMENT_BACKEND = os.getenv("SENTIMENT_BACKEND", "hf").strip().lower()
# Multilingual XLM-RoBERTa sentiment model (negative / neutral / positive).
# Fine-tuned for Khmer with LoRA (see training/); base: cardiffnlp/twitter-xlm-roberta-base-sentiment.
MODEL_NAME = os.getenv("MODEL_NAME", "vechey/khmersense-xlmr-sentiment").strip()

MAX_COMMENTS = int(os.getenv("MAX_COMMENTS", "5000"))
MAX_TEXT_CHARS = 2000
# Comments classified per step; each step reports progress. Larger on GPU (fewer GPU calls).
PROGRESS_CHUNK = int(os.getenv("PROGRESS_CHUNK", "100"))
FRONTEND_DIST = BACKEND_DIR.parent / "frontend" / "dist"
