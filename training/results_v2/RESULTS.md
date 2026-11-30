# KhmerSense fine-tuning results

Base: `cardiffnlp/twitter-xlm-roberta-base-sentiment` · LoRA (r=16) · 3 epochs · 2736 training examples

| Test set | n | Accuracy before | Accuracy after | Macro-F1 before | Macro-F1 after |
|---|---|---|---|---|---|
| Gold test - all | 102 | 81% | 88% | 0.82 | 0.88 |
| Gold - Khmer | 61 | 84% | 90% | 0.84 | 0.90 |
| Gold - mixed Khmer/English | 15 | 93% | 87% | 0.94 | 0.87 |
| Gold - English | 26 | 69% | 85% | 0.70 | 0.82 |
| Gold - slang, jokes, sarcasm | 13 | 38% | 77% | 0.19 | 0.43 |
| Slang test (YouTube hype words) | 38 | 71% | 89% | 0.67 | 0.91 |
| Validation - Khmer (translated) | 324 | 45% | 64% | 0.40 | 0.63 |
| Validation - English (human) | 324 | 71% | 71% | 0.71 | 0.71 |
