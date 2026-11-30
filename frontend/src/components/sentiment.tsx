import type { Label, Lang } from "../types";

export const SENTIMENT: Record<Label, { name: string; km: string; color: string }> = {
  positive: { name: "Positive", km: "វិជ្ជមាន", color: "var(--pos)" },
  neutral: { name: "Neutral", km: "អព្យាក្រឹត", color: "var(--neu)" },
  negative: { name: "Negative", km: "អវិជ្ជមាន", color: "var(--neg)" },
};
export const ORDER: Label[] = ["positive", "neutral", "negative"];

export const LANG_NAME: Record<Lang, string> = { km: "Khmer", en: "English", mixed: "Mixed", other: "Other" };

export function Dot({ label, className = "" }: { label: Label; className?: string }) {
  return <span aria-hidden className={`inline-block size-2 shrink-0 rounded-full ${className}`} style={{ background: SENTIMENT[label].color }} />;
}

export function SentimentTag({ label }: { label: Label }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-[var(--ink-2)]">
      <Dot label={label} />
      {SENTIMENT[label].name}
    </span>
  );
}

export const isKhmer = (lang: Lang) => lang === "km" || lang === "mixed";
