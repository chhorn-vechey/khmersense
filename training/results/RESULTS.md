# KhmerSense fine-tuning results

Base: `cardiffnlp/twitter-xlm-roberta-base-sentiment` · LoRA (r=16) · 3 epochs · 2708 training examples

| Test set | n | Accuracy before | Accuracy after | Macro-F1 before | Macro-F1 after |
|---|---|---|---|---|---|
| Gold test - all | 102 | 81% | 92% | 0.82 | 0.92 |
| Gold - Khmer | 61 | 84% | 93% | 0.84 | 0.94 |
| Gold - mixed Khmer/English | 15 | 93% | 100% | 0.94 | 1.00 |
| Gold - English | 26 | 69% | 85% | 0.70 | 0.83 |
| Gold - slang, jokes, sarcasm | 13 | 38% | 69% | 0.19 | 0.41 |
| Slang test (YouTube hype words) | 38 | 71% | 95% | 0.67 | 0.96 |
| Validation - Khmer (translated) | 324 | 45% | 61% | 0.40 | 0.61 |
| Validation - English (human) | 324 | 71% | 71% | 0.71 | 0.71 |
