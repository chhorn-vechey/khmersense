# KhmerSense fine-tuning results

Base: `cardiffnlp/twitter-xlm-roberta-base-sentiment` · LoRA (r=16) · 3 epochs · 2400 training examples

| Test set | n | Accuracy before | Accuracy after | Macro-F1 before | Macro-F1 after |
|---|---|---|---|---|---|
| Gold test - all | 102 | 81% | 91% | 0.82 | 0.92 |
| Gold - Khmer | 61 | 84% | 95% | 0.84 | 0.95 |
| Gold - mixed Khmer/English | 15 | 93% | 100% | 0.94 | 1.00 |
| Gold - English | 26 | 69% | 77% | 0.70 | 0.76 |
| Gold - slang, jokes, sarcasm | 13 | 38% | 54% | 0.19 | 0.35 |
| Validation - Khmer (translated) | 324 | 45% | 60% | 0.40 | 0.60 |
| Validation - English (human) | 324 | 71% | 72% | 0.71 | 0.72 |
