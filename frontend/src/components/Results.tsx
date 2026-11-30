import { useMemo, useState } from "react";
import { Download, ExternalLink, FileSpreadsheet, Heart, MessageSquareText, RotateCcw, Search, ThumbsUp, TriangleAlert } from "lucide-react";
import { downloadCsv } from "../api";
import type { Item, Label, Lang, Report, Result } from "../types";
import { isKhmer, LANG_NAME, ORDER, SENTIMENT, SentimentBadge } from "./sentiment";

const fmt = new Intl.NumberFormat("en-US");

export function Results({ result, onReset }: { result: Result; onReset: () => void }) {
  const { report, source } = result;
  return (
    <section aria-label="Analysis results" className="space-y-5">
      <SourceHeader result={result} onReset={onReset} />
      <Kpis report={report} />
      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Overall sentiment" className="lg:col-span-2"><Distribution report={report} /></Card>
        <Card title="Languages"><Languages report={report} /></Card>
      </div>
      {report.trend.length > 1 && <Card title="Sentiment over time" note="Comments per day"><Trend data={report.trend} /></Card>}
      <div className="grid gap-5 lg:grid-cols-2">
        <Highlights
          title="Needs attention" subtitle={source.type === "youtube" ? "Most-liked negative comments — reply to these first" : "Strongest negative comments"}
          Icon={TriangleAlert} items={report.needs_attention} empty="No negative comments. 🎉"
        />
        <Highlights
          title="What people love" subtitle={source.type === "youtube" ? "Most-liked positive comments" : "Strongest positive comments"}
          Icon={Heart} items={report.top_positive} empty="No positive comments yet."
        />
      </div>
      <CommentTable items={report.items} filename={fileName(result)} />
    </section>
  );
}

function fileName(r: Result) {
  const base = r.source.type === "youtube" ? `youtube-${r.source.video.id}` : r.source.type === "file" ? r.source.filename.replace(/\.[^.]+$/, "") : "comments";
  return `khmersense-${base}.csv`;
}

function Card({ title, note, className = "", children }: { title: string; note?: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={`rise rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 ${className}`}>
      <div className="mb-5 flex items-baseline justify-between gap-3">
        <h3 className="text-[15px] font-semibold">{title}</h3>
        {note ? <span className="text-xs text-[var(--muted)]">{note}</span> : null}
      </div>
      {children}
    </div>
  );
}

function SourceHeader({ result, onReset }: { result: Result; onReset: () => void }) {
  const { source, report } = result;
  return (
    <div className="rise flex flex-col gap-4 rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:flex-row sm:items-center sm:p-5">
      {source.type === "youtube" ? (
        <a href={source.video.url} target="_blank" rel="noreferrer" className="group flex min-w-0 flex-1 items-center gap-4">
          {source.video.thumbnail ? <img src={source.video.thumbnail} alt="" className="aspect-video w-32 shrink-0 rounded-xl object-cover" /> : null}
          <div className="min-w-0">
            <p className="line-clamp-2 font-semibold leading-snug group-hover:underline">{source.video.title}</p>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-[var(--muted)]">
              {source.video.channel}
              {source.video.comment_count != null ? <> · {fmt.format(source.video.comment_count)} comments on YouTube</> : null}
              <ExternalLink aria-hidden className="size-3.5" />
            </p>
          </div>
        </a>
      ) : (
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[var(--surface-2)]">
            {source.type === "file" ? <FileSpreadsheet aria-hidden className="size-5" /> : <MessageSquareText aria-hidden className="size-5" />}
          </div>
          <div className="min-w-0">
            <p className="truncate font-semibold">{source.type === "file" ? source.filename : "Pasted comments"}</p>
            <p className="mt-0.5 text-sm text-[var(--muted)]">{source.type === "file" ? `Column “${source.column}” · ` : ""}{fmt.format(report.total)} comments analysed</p>
          </div>
        </div>
      )}
      <button onClick={onReset} className="inline-flex items-center justify-center gap-2 rounded-xl border border-[var(--line-strong)] px-4 py-2.5 text-sm font-medium hover:bg-[var(--surface-2)]">
        <RotateCcw aria-hidden className="size-4" /> New analysis
      </button>
    </div>
  );
}

function verdict(score: number) {
  if (score >= 40) return "Audience loves it";
  if (score >= 10) return "Mostly positive";
  if (score > -10) return "Mixed feelings";
  if (score > -40) return "Mostly negative";
  return "Audience is unhappy";
}

function Kpis({ report }: { report: Report }) {
  const tiles: { label: string; value: string; sub: string; dot?: Label }[] = [
    { label: "Comments analysed", value: fmt.format(report.total), sub: `${report.languages.km + report.languages.mixed} in Khmer` },
    { label: "Net sentiment", value: `${report.net_score > 0 ? "+" : ""}${report.net_score}`, sub: verdict(report.net_score) },
    { label: "Positive", value: `${report.percent.positive}%`, sub: `${fmt.format(report.counts.positive)} comments`, dot: "positive" },
    { label: "Negative", value: `${report.percent.negative}%`, sub: `${fmt.format(report.counts.negative)} comments`, dot: "negative" },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((t, i) => (
        <div key={t.label} className="rise rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5" style={{ animationDelay: `${i * 50}ms` }}>
          <p className="flex items-center gap-2 text-sm text-[var(--muted)]">
            {t.dot ? <span aria-hidden className="size-2.5 rounded-full" style={{ background: SENTIMENT[t.dot].color }} /> : null}
            {t.label}
          </p>
          <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl">{t.value}</p>
          <p className="mt-1 text-sm text-[var(--ink-2)]">{t.sub}</p>
        </div>
      ))}
    </div>
  );
}

function Distribution({ report }: { report: Report }) {
  const [hover, setHover] = useState<Label | null>(null);
  return (
    <div>
      <div className="flex h-12 gap-[2px] overflow-hidden rounded-xl" role="img"
        aria-label={ORDER.map((l) => `${SENTIMENT[l].name} ${report.percent[l]}%`).join(", ")}>
        {ORDER.filter((l) => report.counts[l] > 0).map((l) => (
          <div key={l} onMouseEnter={() => setHover(l)} onMouseLeave={() => setHover(null)}
            className="relative h-full transition-[opacity,flex-grow] duration-500 first:rounded-l-xl last:rounded-r-xl"
            style={{ flexGrow: report.counts[l], flexBasis: 0, background: SENTIMENT[l].color, opacity: hover && hover !== l ? 0.45 : 1 }}>
            {hover === l && (
              <div className="pointer-events-none absolute -top-2 left-1/2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-[var(--ink)] px-2.5 py-1.5 text-xs text-[var(--bg)] shadow-lg">
                {SENTIMENT[l].name}: {fmt.format(report.counts[l])} ({report.percent[l]}%)
              </div>
            )}
          </div>
        ))}
      </div>
      <ul className="mt-5 grid gap-3 sm:grid-cols-3">
        {ORDER.map((l) => {
          const s = SENTIMENT[l];
          return (
            <li key={l} className="flex items-center gap-3 rounded-2xl bg-[var(--surface-2)] p-3" onMouseEnter={() => setHover(l)} onMouseLeave={() => setHover(null)}>
              <s.Icon aria-hidden className="size-6 shrink-0" style={{ color: s.color }} strokeWidth={2} />
              <div>
                <p className="text-sm font-medium">{s.name} <span lang="km" className="text-xs font-normal text-[var(--muted)]">{s.km}</span></p>
                <p className="text-sm tabular-nums text-[var(--ink-2)]">{report.percent[l]}% · {fmt.format(report.counts[l])}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Languages({ report }: { report: Report }) {
  const entries = (Object.keys(report.languages) as Lang[]).filter((k) => report.languages[k] > 0);
  const max = Math.max(1, ...entries.map((k) => report.languages[k]));
  return (
    <ul className="space-y-4">
      {entries.map((k) => (
        <li key={k}>
          <div className="mb-1.5 flex justify-between text-sm">
            <span>{LANG_NAME[k]}</span>
            <span className="tabular-nums text-[var(--muted)]">{fmt.format(report.languages[k])} · {Math.round((report.languages[k] / report.total) * 100)}%</span>
          </div>
          <div className="h-2.5 rounded-full bg-[var(--surface-2)]">
            <div className="h-full rounded-full bg-[var(--ink-2)] transition-[width] duration-700" style={{ width: `${(report.languages[k] / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Trend({ data }: { data: Report["trend"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = data.slice(-60);
  const max = Math.max(1, ...shown.map((d) => d.positive + d.neutral + d.negative));
  const label = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return (
    <div>
      <div className="relative flex h-48 items-end gap-[2px] border-b border-[var(--line-strong)]">
        {shown.map((d, i) => {
          const total = d.positive + d.neutral + d.negative;
          return (
            <div key={d.date} className="group relative flex h-full flex-1 flex-col justify-end" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <div className="flex flex-col-reverse gap-[2px] overflow-hidden rounded-t-[4px]" style={{ height: `${(total / max) * 100}%`, opacity: hover !== null && hover !== i ? 0.45 : 1 }}>
                {ORDER.slice().reverse().map((l) => d[l] > 0 && (
                  <div key={l} style={{ flexGrow: d[l], flexBasis: 0, background: SENTIMENT[l].color }} />
                ))}
              </div>
              {hover === i && (
                <div className={`pointer-events-none absolute bottom-full z-10 mb-2 w-max rounded-lg bg-[var(--ink)] px-3 py-2 text-xs text-[var(--bg)] shadow-lg ${i > shown.length / 2 ? "right-0" : "left-0"}`}>
                  <p className="font-semibold">{label(d.date)} · {total} comments</p>
                  {ORDER.map((l) => <p key={l}>{SENTIMENT[l].name}: {d[l]}</p>)}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between text-xs text-[var(--muted)]">
        <span>{label(shown[0].date)}</span><span>{label(shown[shown.length - 1].date)}</span>
      </div>
      <Legend />
    </div>
  );
}

function Legend() {
  return (
    <ul className="mt-4 flex flex-wrap gap-4 text-sm text-[var(--ink-2)]">
      {ORDER.map((l) => (
        <li key={l} className="flex items-center gap-2"><span aria-hidden className="size-2.5 rounded-full" style={{ background: SENTIMENT[l].color }} />{SENTIMENT[l].name}</li>
      ))}
    </ul>
  );
}

function Highlights({ title, subtitle, Icon, items, empty }: { title: string; subtitle: string; Icon: typeof Heart; items: Item[]; empty: string }) {
  return (
    <div className="rise rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6">
      <div className="flex items-center gap-2.5">
        <Icon aria-hidden className="size-5" />
        <h3 className="text-[15px] font-semibold">{title}</h3>
      </div>
      <p className="mt-1 text-sm text-[var(--muted)]">{subtitle}</p>
      {items.length ? (
        <ul className="mt-4 divide-y divide-[var(--line)]">
          {items.map((it) => <CommentRow key={it.id} item={it} compact />)}
        </ul>
      ) : <p className="mt-6 text-sm text-[var(--ink-2)]">{empty}</p>}
    </div>
  );
}

function CommentRow({ item, compact = false }: { item: Item; compact?: boolean }) {
  return (
    <li className="flex gap-3 py-3.5">
      <div className="min-w-0 flex-1">
        <p lang={isKhmer(item.language) ? "km" : "en"} className={`whitespace-pre-line break-words text-[15px] leading-relaxed ${compact ? "line-clamp-3" : ""}`}>{item.text}</p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-[var(--muted)]">
          <SentimentBadge label={item.label} />
          <span className="inline-flex items-center gap-1.5" title="How sure the model is">
            <span className="h-1.5 w-12 rounded-full bg-[var(--surface-2)]"><span className="block h-full rounded-full bg-[var(--ink-2)]" style={{ width: `${item.confidence * 100}%` }} /></span>
            {Math.round(item.confidence * 100)}% sure
          </span>
          <span>{LANG_NAME[item.language]}</span>
          {item.likes != null ? <span className="inline-flex items-center gap-1"><ThumbsUp aria-hidden className="size-3" />{fmt.format(item.likes)}</span> : null}
        </div>
      </div>
    </li>
  );
}

function CommentTable({ items, filename }: { items: Item[]; filename: string }) {
  const [filter, setFilter] = useState<Label | "all">("all");
  const [lang, setLang] = useState<Lang | "all">("all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"likes" | "confidence" | "original">(items.some((i) => i.likes != null) ? "likes" : "original");
  const [shown, setShown] = useState(20);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const r = items.filter((i) => (filter === "all" || i.label === filter) && (lang === "all" || i.language === lang) && (!needle || i.text.toLowerCase().includes(needle)));
    if (sort === "likes") r.sort((a, b) => (b.likes ?? 0) - (a.likes ?? 0));
    if (sort === "confidence") r.sort((a, b) => b.confidence - a.confidence);
    return r;
  }, [items, filter, lang, q, sort]);

  const count = (l: Label | "all") => (l === "all" ? items.length : items.filter((i) => i.label === l).length);

  return (
    <div className="rise rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <h3 className="text-[15px] font-semibold">All comments</h3>
        <button onClick={() => downloadCsv(rows, filename)} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--ink)] px-4 py-2.5 text-sm font-semibold text-[var(--bg)] hover:opacity-90">
          <Download aria-hidden className="size-4" /> Download CSV
        </button>
      </div>

      <div className="mt-4 flex flex-col gap-3 xl:flex-row xl:items-center">
        <div role="radiogroup" aria-label="Filter by sentiment" className="flex flex-wrap gap-1.5">
          {(["all", ...ORDER] as const).map((l) => (
            <button key={l} role="radio" aria-checked={filter === l} onClick={() => { setFilter(l); setShown(20); }}
              className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-sm font-medium transition ${filter === l ? "bg-[var(--ink)] text-[var(--bg)]" : "bg-[var(--surface-2)] text-[var(--ink-2)] hover:text-[var(--ink)]"}`}>
              {l !== "all" ? <span aria-hidden className="size-2 rounded-full" style={{ background: SENTIMENT[l].color }} /> : null}
              {l === "all" ? "All" : SENTIMENT[l].name}
              <span className="tabular-nums opacity-70">{count(l)}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-1 flex-col gap-2 sm:flex-row xl:justify-end">
          <div className="relative sm:w-64">
            <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--muted)]" />
            <input value={q} onChange={(e) => { setQ(e.target.value); setShown(20); }} placeholder="Search comments" aria-label="Search comments"
              className="h-10 w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] pl-9 pr-3 text-sm outline-none focus:border-[var(--focus)]" />
          </div>
          <select value={lang} onChange={(e) => setLang(e.target.value as Lang | "all")} aria-label="Language" className="h-10 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 text-sm">
            <option value="all">All languages</option>
            {(Object.keys(LANG_NAME) as Lang[]).map((k) => <option key={k} value={k}>{LANG_NAME[k]}</option>)}
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort" className="h-10 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 text-sm">
            {items.some((i) => i.likes != null) ? <option value="likes">Most liked</option> : null}
            <option value="confidence">Most certain</option>
            <option value="original">Original order</option>
          </select>
        </div>
      </div>

      {rows.length ? (
        <ul className="mt-2 divide-y divide-[var(--line)]">
          {rows.slice(0, shown).map((it) => <CommentRow key={it.id} item={it} />)}
        </ul>
      ) : <p className="py-10 text-center text-sm text-[var(--muted)]">No comments match these filters.</p>}

      {rows.length > shown && (
        <div className="mt-3 flex justify-center">
          <button onClick={() => setShown((n) => n + 40)} className="rounded-xl border border-[var(--line-strong)] px-5 py-2.5 text-sm font-medium hover:bg-[var(--surface-2)]">
            Show more · {fmt.format(rows.length - shown)} left
          </button>
        </div>
      )}
    </div>
  );
}
