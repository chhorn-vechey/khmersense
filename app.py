"""Hugging Face Spaces entry point (Gradio SDK on free ZeroGPU hardware).

The Space runs `python app.py` and expects a web server on port 7860. We serve KhmerSense's own
FastAPI app (API + prebuilt React UI in frontend/dist) with uvicorn. On ZeroGPU, the model is
placed on 'cuda' at startup and inference runs inside a @spaces.GPU function, which borrows a GPU
for a few seconds per request. Locally (no `spaces` package) everything runs on CPU.
"""
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "backend"))
os.environ.setdefault("SENTIMENT_BACKEND", "hf")

try:  # must be imported before torch on ZeroGPU
    import spaces
except ImportError:
    spaces = None

import uvicorn  # noqa: E402

from app import sentiment  # noqa: E402
from app.main import app  # noqa: E402

ON_ZERO_GPU = spaces is not None and os.getenv("SPACES_ZERO_GPU", "").lower() in ("1", "true")

if ON_ZERO_GPU and sentiment.get_analyzer().__class__.__name__ == "HFAnalyzer":
    analyzer = sentiment.get_analyzer()
    analyzer.to("cuda")  # ZeroGPU: real GPU only inside @spaces.GPU calls
    _predict_on_gpu_device = analyzer.predict

    @spaces.GPU(duration=60)
    def gpu_predict(texts):
        return _predict_on_gpu_device(texts)

    analyzer.predict = gpu_predict

    # ZeroGPU registers its startup hook and per-request context through Gradio's mount helper.
    import gradio as gr

    with gr.Blocks(title="KhmerSense API") as _status:
        gr.Markdown("KhmerSense is running. Open the main page at `/`.")
    app = gr.mount_gradio_app(app, _status, path="/gradio")

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "7860")))
