"""Step 1 - build Khmer training data by machine-translating human-labelled English sentiment data.

Source: mteb/tweet_sentiment_multilingual (english) - human labels 0=negative 1=neutral 2=positive.
Translator: facebook/nllb-200-distilled-600M (eng_Latn -> khm_Khmr), runs on CPU.
Output: data/train.csv, data/val.csv with columns text,label,lang,source
"""
import re
import sys
import time
from pathlib import Path

import pandas as pd
import torch
from datasets import load_dataset
from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

OUT = Path(__file__).parent / "data"
OUT.mkdir(exist_ok=True)
LABELS = {"0": "negative", "1": "neutral", "2": "positive"}
URL = re.compile(r"https?://\S+|http\S*")
MENTION = re.compile(r"@\w+")
ESCAPED = re.compile(r"\\u([0-9a-fA-F]{4})")


def tidy(t: str) -> str:
    t = ESCAPED.sub(lambda m: chr(int(m.group(1), 16)), t)  # dataset stores some chars as literal ’
    t = URL.sub("", MENTION.sub("@user", t))
    return re.sub(r"\s+", " ", t).strip()


def main(limit: int | None = None):
    ds = load_dataset("mteb/tweet_sentiment_multilingual", "english")
    tok = AutoTokenizer.from_pretrained("facebook/nllb-200-distilled-600M", src_lang="eng_Latn")
    mt = AutoModelForSeq2SeqLM.from_pretrained("facebook/nllb-200-distilled-600M").eval()
    km_id = tok.convert_tokens_to_ids("khm_Khmr")

    for split, name in (("train", "train"), ("validation", "val")):
        rows = [{"text": tidy(r["text"]), "label": LABELS[r["label"]]} for r in ds[split]]
        rows = [r for r in rows if len(r["text"]) > 3]
        if name == "train":  # balanced subset: 400 per class (CPU translation is slow)
            per = (limit or 1200) // 3
            rows = [r for lab in LABELS.values() for r in [x for x in rows if x["label"] == lab][:per]]
        elif limit:
            rows = rows[:limit]
        out, t0 = [], time.time()
        for i in range(0, len(rows), 16):
            batch = rows[i : i + 16]
            enc = tok([r["text"] for r in batch], return_tensors="pt", padding=True, truncation=True, max_length=96)
            with torch.no_grad():
                gen = mt.generate(**enc, forced_bos_token_id=km_id, max_new_tokens=96, num_beams=1)
            for r, km in zip(batch, tok.batch_decode(gen, skip_special_tokens=True)):
                out.append({"text": r["text"], "label": r["label"], "lang": "en", "source": "tweets-human"})
                out.append({"text": km.strip(), "label": r["label"], "lang": "km", "source": "tweets-nllb-km"})
            done = min(i + 16, len(rows))
            if done % 160 == 0 or done == len(rows):
                print(f"{name}: {done}/{len(rows)}  {time.time() - t0:.0f}s", flush=True)
        pd.DataFrame(out).to_csv(OUT / f"{name}.csv", index=False, encoding="utf-8")
        print("wrote", OUT / f"{name}.csv", len(out), flush=True)


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else None)
