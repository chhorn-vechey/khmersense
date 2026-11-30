"""Step 2 - fine-tune XLM-RoBERTa for Khmer + English sentiment with LoRA, in plain PyTorch.

Base model : cardiffnlp/twitter-xlm-roberta-base-sentiment (negative / neutral / positive)
Method     : LoRA adapters (PEFT) on the attention query/value layers + trainable classifier head.
             A hand-written PyTorch training loop (forward -> loss -> backward -> step).
Data       : data/train.csv, data/val.csv  (English human labels + NLLB Khmer translations)
Test       : data/gold_test.csv            (hand-written YouTube-style comments: km / en / mixed)
Outputs    : results/metrics.json, results/RESULTS.md, results/confusion_*.png,
             model/ (merged model, ready for the app), adapter/ (LoRA weights only)
"""
import json
import random
import re
import time
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from peft import LoraConfig, get_peft_model
from sklearn.metrics import accuracy_score, confusion_matrix, f1_score
from torch.utils.data import DataLoader
from transformers import AutoModelForSequenceClassification, AutoTokenizer, get_linear_schedule_with_warmup

HERE = Path(__file__).parent
DATA, RESULTS = HERE / "data", HERE / "results"
RESULTS.mkdir(exist_ok=True)
BASE = "cardiffnlp/twitter-xlm-roberta-base-sentiment"
TOKENIZER_FALLBACK = "FacebookAI/xlm-roberta-base"
LABELS = ["negative", "neutral", "positive"]
L2I = {l: i for i, l in enumerate(LABELS)}
SEED, EPOCHS, BATCH, LR, MAX_LEN = 42, 3, 16, 2e-4, 96

KHMER_GAP = re.compile(r"(?<=[ក-៿])\s+(?=[ក-៿])")


def normalise(text: str) -> str:
    """NLLB puts spaces between Khmer words; real Khmer comments don't. Remove them."""
    return KHMER_GAP.sub("", str(text)).strip()


def seed_everything(seed: int):
    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)


def load_tokenizer():
    try:
        return AutoTokenizer.from_pretrained(BASE)
    except (ValueError, OSError):
        return AutoTokenizer.from_pretrained(TOKENIZER_FALLBACK)


def load_split(name: str) -> pd.DataFrame:
    df = pd.read_csv(DATA / f"{name}.csv")
    df["text"] = df["text"].map(normalise)
    return df[df["text"].str.len() > 1].reset_index(drop=True)


@torch.no_grad()
def predict(model, tok, texts: list[str], batch: int = 32) -> np.ndarray:
    model.eval()
    out = []
    for i in range(0, len(texts), batch):
        enc = tok(texts[i : i + batch], padding=True, truncation=True, max_length=MAX_LEN, return_tensors="pt")
        out.append(model(**enc).logits.argmax(-1).numpy())
    return np.concatenate(out)


def score(y_true, y_pred) -> dict:
    return {"accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
            "macro_f1": round(float(f1_score(y_true, y_pred, average="macro")), 4), "n": int(len(y_true))}


SLANG_OVERSAMPLE = 2  # balanced slang + casual set, repeated twice


def evaluate(model, tok, gold: pd.DataFrame, val: pd.DataFrame, slang: pd.DataFrame | None = None) -> dict:
    res = {}
    if slang is not None:
        res["slang_test"] = score(slang["label"].map(L2I).to_numpy(), predict(model, tok, slang["text"].tolist()))
    y = gold["label"].map(L2I).to_numpy()
    p = predict(model, tok, gold["text"].tolist())
    res["gold_all"] = score(y, p)
    for lang in ("km", "mixed", "en"):
        m = (gold["lang"] == lang).to_numpy()
        res[f"gold_{lang}"] = score(y[m], p[m])
    m = gold["kind"].isin(["joke", "sarcasm", "slang"]).to_numpy()
    res["gold_tricky"] = score(y[m], p[m])
    for lang in ("km", "en"):
        v = val[val["lang"] == lang]
        res[f"val_{lang}"] = score(v["label"].map(L2I).to_numpy(), predict(model, tok, v["text"].tolist()))
    res["_gold_pred"] = p.tolist()
    return res


def plot_confusion(y_true, y_pred, title: str, path: Path):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    cm = confusion_matrix(y_true, y_pred, labels=[0, 1, 2])
    fig, ax = plt.subplots(figsize=(4.2, 3.8), dpi=150)
    ax.imshow(cm, cmap="Blues")
    ax.set_xticks(range(3), LABELS)
    ax.set_yticks(range(3), LABELS)
    ax.set_xlabel("Predicted")
    ax.set_ylabel("True")
    ax.set_title(title, fontsize=10)
    for i in range(3):
        for j in range(3):
            ax.text(j, i, cm[i, j], ha="center", va="center", color="white" if cm[i, j] > cm.max() / 2 else "black")
    fig.tight_layout()
    fig.savefig(path)
    plt.close(fig)


def main():
    seed_everything(SEED)
    torch.set_num_threads(max(1, torch.get_num_threads()))
    tok = load_tokenizer()
    train, val = load_split("train"), load_split("val")
    slang_train = pd.read_csv(DATA / "slang_train.csv")
    train = pd.concat([train] + [slang_train] * SLANG_OVERSAMPLE, ignore_index=True)
    gold = pd.read_csv(DATA / "gold_test.csv")
    slang = pd.read_csv(DATA / "slang_test.csv")
    assert not set(slang["text"]) & set(slang_train["text"]) and not set(gold["text"]) & set(slang_train["text"]), "test leak"
    print(f"train {len(train)} | val {len(val)} | gold test {len(gold)}", flush=True)

    # ---- baseline: the pretrained model before any fine-tuning ----
    base = AutoModelForSequenceClassification.from_pretrained(BASE)
    t0 = time.time()
    before = evaluate(base, tok, gold, val, slang)
    print("BEFORE", {k: v for k, v in before.items() if not k.startswith("_")}, f"{time.time() - t0:.0f}s", flush=True)

    # ---- LoRA: freeze the base model, train small adapter matrices + the classifier head ----
    model = get_peft_model(base, LoraConfig(task_type="SEQ_CLS", r=16, lora_alpha=32, lora_dropout=0.1,
                                            target_modules=["query", "value"]))
    model.print_trainable_parameters()

    texts, labels = train["text"].tolist(), train["label"].map(L2I).tolist()

    def collate(idx):
        enc = tok([texts[i] for i in idx], padding=True, truncation=True, max_length=MAX_LEN, return_tensors="pt")
        enc["labels"] = torch.tensor([labels[i] for i in idx])
        return enc

    loader = DataLoader(list(range(len(texts))), batch_size=BATCH, shuffle=True, collate_fn=collate)
    optim = torch.optim.AdamW([p for p in model.parameters() if p.requires_grad], lr=LR, weight_decay=0.01)
    steps = EPOCHS * len(loader)
    sched = get_linear_schedule_with_warmup(optim, int(0.06 * steps), steps)

    history, best_f1, best_state = [], -1.0, None
    val_y = val["label"].map(L2I).to_numpy()
    for epoch in range(1, EPOCHS + 1):
        model.train()
        t0, running = time.time(), 0.0
        for step, batch in enumerate(loader, 1):
            optim.zero_grad()
            loss = model(**batch).loss          # forward + cross-entropy loss
            loss.backward()                     # gradients
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            optim.step()                        # update LoRA + head weights
            sched.step()
            running += loss.item()
            if step % 25 == 0:
                print(f"epoch {epoch} step {step}/{len(loader)} loss {running / step:.4f} {time.time() - t0:.0f}s", flush=True)
        val_f1 = f1_score(val_y, predict(model, tok, val["text"].tolist()), average="macro")
        history.append({"epoch": epoch, "train_loss": round(running / len(loader), 4), "val_macro_f1": round(float(val_f1), 4)})
        print("EPOCH", history[-1], flush=True)
        if val_f1 > best_f1:
            best_f1 = val_f1
            best_state = {k: v.detach().clone() for k, v in model.state_dict().items() if "lora" in k or "classifier" in k}

    model.load_state_dict(best_state, strict=False)
    model.save_pretrained(HERE / "adapter")
    merged = model.merge_and_unload()
    after = evaluate(merged, tok, gold, val, slang)
    print("AFTER", {k: v for k, v in after.items() if not k.startswith("_")}, flush=True)

    merged.config.id2label = dict(enumerate(LABELS))
    merged.config.label2id = L2I
    merged.save_pretrained(HERE / "model", safe_serialization=True)
    tok.save_pretrained(HERE / "model")

    # ---- report ----
    y = gold["label"].map(L2I).to_numpy()
    plot_confusion(y, np.array(before["_gold_pred"]), "Before fine-tuning", RESULTS / "confusion_before.png")
    plot_confusion(y, np.array(after["_gold_pred"]), "After fine-tuning", RESULTS / "confusion_after.png")
    gold_out = gold.assign(before=[LABELS[i] for i in before["_gold_pred"]], after=[LABELS[i] for i in after["_gold_pred"]])
    gold_out.to_csv(RESULTS / "gold_predictions.csv", index=False, encoding="utf-8")
    metrics = {"base_model": BASE, "method": "LoRA r=16 alpha=32 on query/value + classifier head",
               "epochs": EPOCHS, "batch_size": BATCH, "lr": LR, "train_size": len(train), "val_size": len(val),
               "history": history,
               "before": {k: v for k, v in before.items() if not k.startswith("_")},
               "after": {k: v for k, v in after.items() if not k.startswith("_")}}
    (RESULTS / "metrics.json").write_text(json.dumps(metrics, indent=2), encoding="utf-8")

    rows = [("Gold test - all", "gold_all"), ("Gold - Khmer", "gold_km"), ("Gold - mixed Khmer/English", "gold_mixed"),
            ("Gold - English", "gold_en"), ("Gold - slang, jokes, sarcasm", "gold_tricky"),
            ("Slang test (YouTube hype words)", "slang_test"),
            ("Validation - Khmer (translated)", "val_km"), ("Validation - English (human)", "val_en")]
    md = ["# KhmerSense fine-tuning results", "",
          f"Base: `{BASE}` · LoRA (r=16) · {EPOCHS} epochs · {len(train)} training examples", "",
          "| Test set | n | Accuracy before | Accuracy after | Macro-F1 before | Macro-F1 after |", "|---|---|---|---|---|---|"]
    for name, k in rows:
        b, a = metrics["before"][k], metrics["after"][k]
        md.append(f"| {name} | {a['n']} | {b['accuracy']:.0%} | {a['accuracy']:.0%} | {b['macro_f1']:.2f} | {a['macro_f1']:.2f} |")
    (RESULTS / "RESULTS.md").write_text("\n".join(md) + "\n", encoding="utf-8")
    print("\n".join(md), flush=True)


if __name__ == "__main__":
    main()
