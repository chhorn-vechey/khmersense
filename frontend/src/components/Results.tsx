import { useMemo, useState } from "react";
import { downloadCsv } from "../api";
import type { Item, Label, Lang, Report, Result } from "../types";
import { Dot, isKhmer, LANG_NAME, ORDER, SENTIMENT, SentimentTag } from "./sentiment";

const fmt = new Intl.NumberFormat("en-US");

export function Results({ result, onReset }: { result: Result; onReset: () => void }) {
  const { report, source } = result;
  const hasLikes = report.items.some((i) => i.likes != null);
  return (
    <section aria-label="Results" className="py-10">
      <SourceLine result={result} onReset={onReset} />
      <Metrics report={report} />

      <div className="grid md:grid-cols-[2fr_1fr] md:gap-16">
        <Block title="Distribution"><Distribution report={report} /></Block>
        <Block title="Language"><Languages report={report} /></Block>
      </div>

      {report.trend.length > 1 ? <Block title="Comments per day"><Trend data={report.trend} /></Block> : null}

      <div className="grid md:grid-cols-2 md:gap-16">
        <Block title={hasLikes ? "Negative, most liked" : "Negative, most certain"} note="Reply to these first">
          <List items={report.needs_attention} empty="No negative comments the model is confident about." />
        </Block>
        <Block title={hasLikes ? "Positive, most liked" : "Positive, most certain"}>
          <List items={report.top_positive} empty="No positive comments the model is confident about." />
        </Block>
      </div>
      <p className="-mt-6 mb-10 text-[13px] text-[var(--muted)]">
        Highlights only include comments the model is at least {Math.round(report.thresholds.highlight * 100)}% sure about.
        {report.low_confidence > 0 ? ` ${fmt.format(report.low_confidence)} comments are marked “unsure” below — check those by hand.` : ""}
      </p>
      <div>
      </div>

      <Block title="All comments">
        <Table items={report.items} filename={fileName(result)} hasLikes={hasLikes} low={report.thresholds.low} />
      </Block>
      <span className="sr-only">{source.type}</span>
    </section>
  );
}

function fileName(r: Result) {
  const base = r.source.type === "youtube" ? `youtube-${r.source.video.id}` : r.source.type === "file" ? r.source.filename.replace(/\.[^.]+$/, "") : "comments";
  return `khmersense-${base}.csv`;
}

function Block({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <div className="border-t border-[var(--line)] pb-10 pt-5">
      <div className="mb-5 flex items-baseline justify-between gap-4">
        <h2 className="eyebrow">{title}</h2>
        {note ? <span className="text-[13px] text-[var(--muted)]">{note}</span> : null}
      </div>
      {children}
    </div>
  );
}

function SourceLine({ result, onReset }: { result: Result; onReset: () => void }) {
  const { source, report } = result;
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
      {source.type === "youtube" ? (
        <a href={source.video.url} target="_blank" rel="noreferrer" className="flex min-w-0 items-center gap-4">
          {source.video.thumbnail ? <img src={source.video.thumbnail} alt="" className="h-14 w-24 shrink-0 rounded-[3px] object-cover" /> : null}
          <span className="min-w-0">
            <span className="block truncate text-[16px] font-medium hover:underline">{source.video.title}</span>
            <span className="block text-[13px] text-[var(--muted)]">
              {source.video.channel}{source.video.comment_count != null ? ` · ${fmt.format(source.video.comment_count)} comments on YouTube, ${fmt.format(report.total)} analysed` : ""}
            </span>
          </span>
        </a>
      ) : (
        <div>
          <p className="text-[16px] font-medium">{source.type === "file" ? source.filename : "Pasted comments"}</p>
          <p className="text-[13px] text-[var(--muted)]">{source.type === "file" ? `Column “${source.column}” · ` : ""}{fmt.format(report.total)} analysed</p>
        </div>
      )}
      <button onClick={onReset} className="btn-ghost self-start sm:self-auto">New analysis</button>
    </div>
  );
}

function verdict(score: number) {
  if (score >= 40) return "Strongly positive";
  if (score >= 10) return "Mostly positive";
  if (score > -10) return "Mixed";
  if (score > -40) return "Mostly negative";
  return "Strongly negative";
}

function Metrics({ report }: { report: Report }) {
  const cells = [
    { k: "Comments", v: fmt.format(report.total), s: `${report.languages.km + report.languages.mixed} contain Khmer` },
    { k: "Net score", v: `${report.net_score > 0 ? "+" : ""}${report.net_score}`, s: `${verdict(report.net_score)} · range −100 to +100` },
    { k: "Positive", v: `${report.percent.positive}%`, s: `${fmt.format(report.counts.positive)} comments` },
    { k: "Negative", v: `${report.percent.negative}%`, s: `${fmt.format(report.counts.negative)} comments` },
  ];
  return (
    <dl className="mb-10 grid grid-cols-2 border-y border-[var(--line)] md:grid-cols-4">
      {cells.map((c, i) => (
        <div key={c.k} className={`py-5 pr-4 ${i % 2 ? "pl-4 border-l border-[var(--line)]" : ""} ${i === 2 ? "md:pl-4 md:border-l md:border-[var(--line)] border-t md:border-t-0" : ""} ${i === 3 ? "border-t md:border-t-0" : ""}`}>
          <dt className="eyebrow">{c.k}</dt>
          <dd className="mt-2 text-[32px] font-medium leading-none tracking-[-0.02em] tabular-nums">{c.v}</dd>
          <dd className="mt-2 text-[13px] text-[var(--muted)]">{c.s}</dd>
        </div>
      ))}
    </dl>
  );
}

function Distribution({ report }: { report: Report }) {
  const [hover, setHover] = useState<Label | null>(null);
  const present = ORDER.filter((l) => report.counts[l] > 0);
  return (
    <div>
      <div className="flex h-3 gap-[2px]" role="img" aria-label={ORDER.map((l) => `${SENTIMENT[l].name} ${report.percent[l]}%`).join(", ")}>
        {present.map((l) => (
          <div key={l} onMouseEnter={() => setHover(l)} onMouseLeave={() => setHover(null)}
            title={`${SENTIMENT[l].name}: ${report.counts[l]} (${report.percent[l]}%)`}
            className="h-full first:rounded-l-[2px] last:rounded-r-[2px]"
            style={{ flexGrow: report.counts[l], flexBasis: 0, background: SENTIMENT[l].color, opacity: hover && hover !== l ? 0.35 : 1 }} />
        ))}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-8 gap-y-2 text-[14px]">
        {ORDER.map((l) => (
          <li key={l} className="flex items-center gap-2" onMouseEnter={() => setHover(l)} onMouseLeave={() => setHover(null)}>
            <Dot label={l} />
            <span>{SENTIMENT[l].name}</span>
            <span className="font-mono text-[13px] tabular-nums text-[var(--muted)]">{report.percent[l]}% · {fmt.format(report.counts[l])}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Languages({ report }: { report: Report }) {
  const entries = (Object.keys(report.languages) as Lang[]).filter((k) => report.languages[k] > 0);
  return (
    <table className="w-full text-[14px]">
      <tbody>
        {entries.map((k) => (
          <tr key={k} className="border-b border-[var(--line)] last:border-0">
            <td className="py-2">{LANG_NAME[k]}</td>
            <td className="py-2 text-right font-mono text-[13px] tabular-nums text-[var(--muted)]">{fmt.format(report.languages[k])}</td>
            <td className="w-16 py-2 text-right font-mono text-[13px] tabular-nums">{Math.round((report.languages[k] / report.total) * 100)}%</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Trend({ data }: { data: Report["trend"] }) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = data.slice(-60);
  const max = Math.max(1, ...shown.map((d) => d.positive + d.neutral + d.negative));
  const label = (d: string) => new Date(d + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const h = hover !== null ? shown[hover] : null;
  return (
    <div>
      <p className="mb-3 h-5 font-mono text-[12px] text-[var(--muted)]">
        {h ? `${label(h.date)} — ${ORDER.map((l) => `${SENTIMENT[l].name.toLowerCase()} ${h[l]}`).join(", ")}` : `Peak ${max} comments in a day`}
      </p>
      <div className="flex h-36 items-end gap-[2px] border-b border-[var(--line-strong)]">
        {shown.map((d, i) => {
          const total = d.positive + d.neutral + d.negative;
          return (
            <div key={d.date} className="flex h-full flex-1 flex-col justify-end" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <div className="flex flex-col-reverse gap-[2px] overflow-hidden rounded-t-[2px]" style={{ height: `${(total / max) * 100}%`, opacity: hover !== null && hover !== i ? 0.35 : 1 }}>
                {ORDER.slice().reverse().map((l) => d[l] > 0 && <div key={l} style={{ flexGrow: d[l], flexBasis: 0, background: SENTIMENT[l].color }} />)}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex justify-between font-mono text-[12px] text-[var(--muted)]">
        <span>{label(shown[0].date)}</span><span>{label(shown[shown.length - 1].date)}</span>
      </div>
    </div>
  );
}

function List({ items, empty }: { items: Item[]; empty: string }) {
  if (!items.length) return <p className="text-[14px] text-[var(--muted)]">{empty}</p>;
  return (
    <ol className="space-y-4">
      {items.map((it) => (
        <li key={it.id} className="border-l-2 pl-3" style={{ borderColor: SENTIMENT[it.label].color }}>
          <p lang={isKhmer(it.language) ? "km" : "en"} className="line-clamp-3 break-words text-[15px] leading-relaxed">{it.text}</p>
          <p className="mt-1 font-mono text-[12px] text-[var(--muted)]">
            {it.likes != null ? `${fmt.format(it.likes)} likes · ` : ""}{Math.round(it.confidence * 100)}% confidence
          </p>
        </li>
      ))}
    </ol>
  );
}

function Table({ items, filename, hasLikes, low }: { items: Item[]; filename: string; hasLikes: boolean; low: number }) {
  const [filter, setFilter] = useState<Label | "all">("all");
  const [lang, setLang] = useState<Lang | "all">("all");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"likes" | "confidence" | "original">(hasLikes ? "likes" : "original");
  const [unsureOnly, setUnsureOnly] = useState(false);
  const [shown, setShown] = useState(25);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const r = items.filter((i) => (filter === "all" || i.label === filter) && (lang === "all" || i.language === lang) && (!needle || i.text.toLowerCase().includes(needle)) && (!unsureOnly || i.confidence < low));
    if (sort === "likes") r.sort((a, b) => (b.likes ?? 0) - (a.likes ?? 0));
    if (sort === "confidence") r.sort((a, b) => b.confidence - a.confidence);
    return r;
  }, [items, filter, lang, q, sort, unsureOnly, low]);
  const count = (l: Label | "all") => (l === "all" ? items.length : items.filter((i) => i.label === l).length);

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div role="radiogroup" aria-label="Filter by sentiment" className="flex flex-wrap gap-x-5 gap-y-2 text-[14px]">
          {(["all", ...ORDER] as const).map((l) => (
            <button key={l} role="radio" aria-checked={filter === l} onClick={() => { setFilter(l); setShown(25); }}
              className={`flex items-center gap-2 border-b pb-1 ${filter === l ? "border-[var(--ink)] text-[var(--ink)]" : "border-transparent text-[var(--muted)] hover:text-[var(--ink)]"}`}>
              {l !== "all" ? <Dot label={l} /> : null}
              {l === "all" ? "All" : SENTIMENT[l].name}
              <span className="font-mono text-[12px] tabular-nums">{count(l)}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input value={q} onChange={(e) => { setQ(e.target.value); setShown(25); }} placeholder="Search" aria-label="Search comments" className="field h-9 px-3 text-[14px] sm:w-52" />
          <select value={lang} onChange={(e) => setLang(e.target.value as Lang | "all")} aria-label="Language" className="field h-9 px-2 text-[14px] sm:w-auto">
            <option value="all">All languages</option>
            {(Object.keys(LANG_NAME) as Lang[]).map((k) => <option key={k} value={k}>{LANG_NAME[k]}</option>)}
          </select>
          <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} aria-label="Sort" className="field h-9 px-2 text-[14px] sm:w-auto">
            {hasLikes ? <option value="likes">Most liked</option> : null}
            <option value="confidence">Confidence</option>
            <option value="original">Original order</option>
          </select>
          <label className="flex h-9 items-center gap-2 whitespace-nowrap text-[14px] text-[var(--ink-2)]">
            <input type="checkbox" checked={unsureOnly} onChange={(e) => { setUnsureOnly(e.target.checked); setShown(25); }} className="size-4 accent-[var(--ink)]" />
            Unsure only
          </label>
          <button onClick={() => downloadCsv(rows, filename)} className="btn h-9 text-[14px]">Export CSV</button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-[14px]">
          <thead>
            <tr className="border-b border-[var(--line-strong)] text-left">
              <th className="eyebrow py-2 pr-4 font-normal">Comment</th>
              <th className="eyebrow w-28 py-2 pr-4 font-normal">Sentiment</th>
              <th className="eyebrow w-24 py-2 pr-4 text-right font-normal">Confidence</th>
              <th className="eyebrow w-20 py-2 pr-4 font-normal">Language</th>
              {hasLikes ? <th className="eyebrow w-16 py-2 text-right font-normal">Likes</th> : null}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((it) => (
              <tr key={it.id} className="border-b border-[var(--line)] align-top hover:bg-[var(--sunk)]">
                <td lang={isKhmer(it.language) ? "km" : "en"} className="break-words py-3 pr-4 leading-relaxed">{it.text}</td>
                <td className="py-3 pr-4">
                  <SentimentTag label={it.label} />
                  {it.confidence < low ? <span className="mt-1 block text-[12px] italic text-[var(--muted)]">unsure</span> : null}
                </td>
                <td className="py-3 pr-4 text-right font-mono text-[13px] tabular-nums text-[var(--ink-2)]">{Math.round(it.confidence * 100)}%</td>
                <td className="py-3 pr-4 text-[13px] text-[var(--ink-2)]">{LANG_NAME[it.language]}</td>
                {hasLikes ? <td className="py-3 text-right font-mono text-[13px] tabular-nums text-[var(--ink-2)]">{it.likes != null ? fmt.format(it.likes) : "—"}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p className="py-8 text-[14px] text-[var(--muted)]">No comments match.</p>}
      {rows.length > shown && (
        <button onClick={() => setShown((n) => n + 50)} className="btn-ghost mt-5">Show {Math.min(50, rows.length - shown)} more of {fmt.format(rows.length - shown)}</button>
      )}
    </div>
  );
}
