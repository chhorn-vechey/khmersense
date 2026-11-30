"""Sentiment analysis for Khmer, English and mixed comments."""
from __future__ import annotations

import re
import threading
from dataclasses import dataclass

LABELS = ("negative", "neutral", "positive")
_KHMER = re.compile(r"[ក-៿᧠-᧿]")
_LATIN = re.compile(r"[A-Za-z]")
_URL = re.compile(r"https?://\S+")
_SPACES = re.compile(r"\s+")


def clean(text: str, limit: int = 2000) -> str:
    """Normalise whitespace; keep emojis and punctuation (they carry sentiment)."""
    return _SPACES.sub(" ", str(text or "")).strip()[:limit]


def detect_language(text: str) -> str:
    """'km', 'en', 'mixed' or 'other' from the share of Khmer vs Latin letters."""
    km, la = len(_KHMER.findall(text)), len(_LATIN.findall(text))
    if km + la == 0:
        return "other"
    share = km / (km + la)
    if share >= 0.8:
        return "km"
    if share <= 0.2:
        return "en"
    return "mixed"


@dataclass
class Prediction:
    label: str
    confidence: float
    scores: dict[str, float]


class HFAnalyzer:
    """Hugging Face sequence-classification model, loaded once on first use."""

    def __init__(self, model_name: str, batch_size: int = 32, tokenizer_fallback: str = "FacebookAI/xlm-roberta-base"):
        self.model_name = model_name
        self.tokenizer_fallback = tokenizer_fallback
        self.batch_size = batch_size
        self._lock = threading.Lock()
        self._model = None
        self._tokenizer = None
        self._labels: list[str] = list(LABELS)

    @property
    def loaded(self) -> bool:
        return self._model is not None

    def _load(self) -> None:
        with self._lock:
            if self._model is not None:
                return
            import torch  # noqa: F401  (imported lazily: slow)
            from transformers import AutoModelForSequenceClassification, AutoTokenizer

            try:
                self._tokenizer = AutoTokenizer.from_pretrained(self.model_name)
            except (ValueError, OSError):
                # Older XLM-R checkpoints ship only a SentencePiece file; the base model's
                # tokenizer.json has the identical vocabulary.
                self._tokenizer = AutoTokenizer.from_pretrained(self.tokenizer_fallback)
            model = AutoModelForSequenceClassification.from_pretrained(self.model_name)
            model.eval()
            id2label = model.config.id2label
            names = [str(id2label[i]).lower() for i in range(len(id2label))]
            # Some models only name labels LABEL_0..2 (negative, neutral, positive order).
            self._labels = names if set(names) == set(LABELS) else list(LABELS)
            self._model = model

    def load(self) -> None:
        self._load()

    def to(self, device: str) -> "HFAnalyzer":
        """Move the model to a device (e.g. 'cuda' on a GPU Space)."""
        self._load()
        self._model.to(device)
        return self

    def predict(self, texts: list[str]) -> list[Prediction]:
        import torch

        self._load()
        device = next(self._model.parameters()).device
        out: list[Prediction] = []
        for i in range(0, len(texts), self.batch_size):
            batch = texts[i : i + self.batch_size]
            enc = self._tokenizer(batch, padding=True, truncation=True, max_length=128, return_tensors="pt").to(device)
            with torch.no_grad():
                probs = torch.softmax(self._model(**enc).logits, dim=-1).tolist()
            for row in probs:
                scores = {self._labels[j]: round(p, 4) for j, p in enumerate(row)}
                label = max(scores, key=scores.get)
                out.append(Prediction(label, scores[label], scores))
        return out


class KeywordAnalyzer:
    """Small rule-based fallback for tests and offline demos. Not the real model."""

    POS = ("love", "great", "good", "nice", "awesome", "amazing", "thank", "best", "beautiful", "funny",
           "ល្អ", "ស្រលាញ់", "អរគុណ", "ពូកែ", "សប្បាយ", "ឡូយ", "❤", "😍", "👍", "🥰")
    NEG = ("bad", "hate", "worst", "boring", "fake", "terrible", "poor", "angry", "slow", "waste",
           "អាក្រក់", "ខឹង", "មិនល្អ", "ធុញ", "ក្លែងក្លាយ", "យឺត", "😡", "👎", "😠")
    loaded = True
    model_name = "keyword-baseline"

    def predict(self, texts: list[str]) -> list[Prediction]:
        out = []
        for t in texts:
            low = t.lower()
            p = sum(w in low for w in self.POS)
            n = sum(w in low for w in self.NEG)
            label = "positive" if p > n else "negative" if n > p else "neutral"
            conf = 0.5 + min(abs(p - n), 3) * 0.15 if label != "neutral" else 0.6
            rest = round((1 - conf) / 2, 4)
            scores = {k: (round(conf, 4) if k == label else rest) for k in LABELS}
            out.append(Prediction(label, round(conf, 4), scores))
        return out


_analyzer = None


def get_analyzer():
    global _analyzer
    if _analyzer is None:
        from . import config

        _analyzer = KeywordAnalyzer() if config.SENTIMENT_BACKEND == "keyword" else HFAnalyzer(config.MODEL_NAME)
    return _analyzer
