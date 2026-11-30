import { useEffect, useState } from "react";
import type { Label } from "../types";
import { Dot, SENTIMENT } from "./sentiment";

const EXAMPLES: { text: string; km: boolean; label: Label; confidence: number; note: string }[] = [
  { text: "វីដេអូនេះល្អណាស់ អរគុណបង", km: true, label: "positive", confidence: 0.99, note: "Khmer" },
  { text: "sound មិនច្បាស់ទេ bad", km: true, label: "negative", confidence: 0.88, note: "Mixed Khmer / English" },
  { text: "ពេលណាចេញភាគបន្ទាប់?", km: true, label: "neutral", confidence: 0.95, note: "Khmer question" },
  { text: "The audio is out of sync for the whole video", km: false, label: "negative", confidence: 0.8, note: "English" },
];

/** Real outputs of the fine-tuned model, shown before the first run. */
export function Examples() {
  return (
    <section aria-label="Example output" className="py-12">
      <div className="mb-5 flex items-baseline justify-between">
        <h2 className="eyebrow">Example output</h2>
        <span className="text-[13px] text-[var(--muted)]">Each comment gets a label and a confidence score</span>
      </div>
      <ul className="grid gap-px overflow-hidden rounded-[4px] border border-[var(--line)] bg-[var(--line)] sm:grid-cols-2 xl:grid-cols-4">
        {EXAMPLES.map((e) => (
          <li key={e.text} className="flex flex-col justify-between gap-6 bg-[var(--bg)] p-5">
            <p lang={e.km ? "km" : "en"} className="text-[16px] leading-relaxed">{e.text}</p>
            <div>
              <div className="flex items-center justify-between text-[13px]">
                <span className="flex items-center gap-2"><Dot label={e.label} />{SENTIMENT[e.label].name}</span>
                <span className="font-mono text-[12px] tabular-nums text-[var(--muted)]">{Math.round(e.confidence * 100)}%</span>
              </div>
              <div className="mt-2 h-[3px] bg-[var(--line)]">
                <div className="h-full" style={{ width: `${e.confidence * 100}%`, background: SENTIMENT[e.label].color }} />
              </div>
              <p className="mt-3 text-[12px] text-[var(--muted)]">{e.note}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface Score { accuracy: number; macro_f1: number; n: number }
interface ModelCard {
  name: string;
  base_model: string;
  method: string;
  train_size: number;
  before: Record<string, Score>;
  after: Record<string, Score>;
}

const ROWS: [string, string][] = [
  ["All test comments", "gold_all"],
  ["Khmer", "gold_km"],
  ["Mixed Khmer / English", "gold_mixed"],
  ["English", "gold_en"],
  ["Slang, jokes, sarcasm", "gold_tricky"],
];

/** Before/after fine-tuning results, served by /api/model once a fine-tuned model is deployed. */
export function Evaluation() {
  const [card, setCard] = useState<ModelCard | null>(null);
  useEffect(() => {
    fetch("/api/model").then((r) => (r.ok ? r.json() : null)).then((c) => setCard(c?.before ? c : null)).catch(() => setCard(null));
  }, []);
  if (!card) return null;
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <section id="evaluation" className="border-t border-[var(--line)] py-12">
      <div className="grid gap-10 md:grid-cols-[1fr_1.6fr] md:gap-16 xl:gap-24">
        <div>
          <p className="eyebrow">Evaluation</p>
          <h2 className="mt-3 text-[24px] font-medium leading-tight tracking-[-0.015em]">Fine-tuned for Khmer comments</h2>
          <p className="mt-3 max-w-sm text-[14px] leading-relaxed text-[var(--ink-2)]">
            {card.method}, trained on {card.train_size.toLocaleString()} labelled comments in Khmer and English.
            Accuracy is measured on held-out comments the model never saw during training.
          </p>
          <p className="mt-3 font-mono text-[12px] text-[var(--muted)]">{card.name}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[14px]">
            <thead>
              <tr className="border-b border-[var(--line-strong)] text-left">
                <th className="eyebrow py-2 pr-4 font-normal">Test set</th>
                <th className="eyebrow hidden w-14 py-2 pr-4 text-right font-normal sm:table-cell">n</th>
                <th className="eyebrow w-16 py-2 pr-3 text-right font-normal sm:w-24 sm:pr-4">Before</th>
                <th className="eyebrow w-24 py-2 text-right font-normal sm:w-28">After</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.filter(([, k]) => card.after[k]).map(([name, k]) => {
                const b = card.before[k].accuracy, a = card.after[k].accuracy;
                return (
                  <tr key={k} className="border-b border-[var(--line)]">
                    <td className="py-3 pr-4">{name}</td>
                    <td className="hidden py-3 pr-4 text-right font-mono text-[13px] tabular-nums text-[var(--muted)] sm:table-cell">{card.after[k].n}</td>
                    <td className="py-3 pr-3 text-right font-mono text-[13px] tabular-nums text-[var(--muted)] sm:pr-4">{pct(b)}</td>
                    <td className="whitespace-nowrap py-3 text-right font-mono text-[13px] tabular-nums">
                      {pct(a)}
                      <span className={`ml-2 ${a >= b ? "text-[var(--pos)]" : "text-[var(--neg)]"}`}>{a >= b ? "+" : "−"}{Math.abs(Math.round((a - b) * 100))}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-3 text-[12px] text-[var(--muted)]">Accuracy. The difference is in percentage points.</p>
        </div>
      </div>
    </section>
  );
}
