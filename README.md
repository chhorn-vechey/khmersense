---
title: KhmerSense
emoji: 💬
colorFrom: gray
colorTo: blue
sdk: docker
app_port: 7860
pinned: false
short_description: Sentiment analysis for Khmer and English comments
---

# KhmerSense — comment sentiment for Khmer & English

Paste a **YouTube link**, a list of comments, or a **CSV/Excel file**. KhmerSense reads every
comment — Khmer, English or mixed — and shows the overall mood, what people love, which
negative comments to answer first, and sentiment over time. Results download as CSV (Excel-safe Khmer).


## Features
- **YouTube link → comments automatically** via the official YouTube Data API v3 (any public video).
- **Paste** comments or **upload** CSV/XLSX (column `comment` or `text`, auto-detected).
- **Facebook Page** (planned): Meta Graph API, for Pages the user manages — Facebook doesn't allow reading other people's posts.
- Khmer / English / mixed language detection, confidence per comment, filters, search, sort, CSV export.
- Privacy: only comment text, likes and dates are used — **no names or profiles are collected or stored**.
- Light & dark mode, mobile-friendly, keyboard accessible.

## How it works
| Layer | Tech |
|---|---|
| Model | `cardiffnlp/twitter-xlm-roberta-base-sentiment` — multilingual XLM-RoBERTa (PyTorch, Hugging Face) |
| API | FastAPI, httpx, pandas |
| UI | React + TypeScript + Vite + Tailwind CSS |

Roadmap: fine-tune XLM-RoBERTa on labelled Khmer comments (PyTorch + Hugging Face, LoRA) and
compare against the baseline in `training/`.

## Run it
```bash
# backend (Python 3.11+)
cd backend
python -m venv .venv && .venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env        # then add YOUTUBE_API_KEY
uvicorn app.main:app --port 8000

# frontend (Node 20+)
cd frontend
npm install
npm run build                 # served by the backend at http://127.0.0.1:8000
# or: npm run dev  -> http://localhost:5173 (proxies /api to :8000)
```
The first analysis downloads/loads the model (~1 GB, once).

## Tests
```bash
cd backend && pytest -q
```

## Deploy (Hugging Face Spaces)
This repo is a Docker Space. In the Space **Settings → Variables and secrets**, add the secret
`YOUTUBE_API_KEY`. The model is downloaded at build time; the free CPU tier (16 GB RAM) is enough.
