import { Frown, Meh, Smile } from "lucide-react";
import type { Label, Lang } from "../types";

export const SENTIMENT: Record<Label, { name: string; km: string; color: string; soft: string; Icon: typeof Smile }> = {
  positive: { name: "Positive", km: "វិជ្ជមាន", color: "var(--pos)", soft: "var(--pos-soft)", Icon: Smile },
  neutral: { name: "Neutral", km: "អព្យាក្រឹត", color: "var(--neu)", soft: "var(--neu-soft)", Icon: Meh },
  negative: { name: "Negative", km: "អវិជ្ជមាន", color: "var(--neg)", soft: "var(--neg-soft)", Icon: Frown },
};
export const ORDER: Label[] = ["positive", "neutral", "negative"];

export const LANG_NAME: Record<Lang, string> = { km: "Khmer", en: "English", mixed: "Mixed", other: "Emoji / other" };

export function SentimentBadge({ label, size = "sm" }: { label: Label; size?: "sm" | "md" }) {
  const s = SENTIMENT[label];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full font-medium text-[var(--ink)] ${size === "md" ? "px-3 py-1 text-sm" : "px-2.5 py-0.5 text-xs"}`}
      style={{ background: s.soft, boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${s.color} 35%, transparent)` }}
    >
      <s.Icon aria-hidden className="size-3.5" style={{ color: s.color }} strokeWidth={2.25} />
      {s.name}
    </span>
  );
}

export const isKhmer = (lang: Lang) => lang === "km" || lang === "mixed";
