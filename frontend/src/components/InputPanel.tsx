import { useRef, useState } from "react";
import { ArrowRight, ClipboardPaste, FileSpreadsheet, Info, Lock, Loader2, Sparkles, UploadCloud, X } from "lucide-react";
import { SAMPLE_COMMENTS } from "../api";
import type { Health } from "../types";

type Tab = "youtube" | "paste" | "file" | "facebook";
export type Submit =
  | { kind: "youtube"; url: string; limit: number; order: "relevance" | "time" }
  | { kind: "paste"; texts: string[] }
  | { kind: "file"; file: File };

type IconC = (p: { className?: string; "aria-hidden"?: boolean }) => React.ReactNode;
const TABS: { id: Tab; label: string; Icon: IconC }[] = [
  { id: "youtube", label: "YouTube link", Icon: Youtube },
  { id: "paste", label: "Paste comments", Icon: ClipboardPaste },
  { id: "file", label: "Upload file", Icon: FileSpreadsheet },
  { id: "facebook", label: "Facebook", Icon: FacebookIcon },
];

function Youtube(props: { className?: string; "aria-hidden"?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z" />
    </svg>
  );
}

function FacebookIcon(props: { className?: string; "aria-hidden"?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.78-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.44 2.89h-2.34v6.99A10 10 0 0 0 22 12z" />
    </svg>
  );
}

export function InputPanel({ health, busy, onSubmit }: { health: Health | null; busy: boolean; onSubmit: (s: Submit) => void }) {
  const [tab, setTab] = useState<Tab>("youtube");
  const [url, setUrl] = useState("");
  const [limit, setLimit] = useState(300);
  const [order, setOrder] = useState<"relevance" | "time">("relevance");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const ytReady = health?.youtube_enabled !== false;
  const canSubmit =
    !busy && ((tab === "youtube" && url.trim() && ytReady) || (tab === "paste" && lines.length > 0) || (tab === "file" && file));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    if (tab === "youtube") onSubmit({ kind: "youtube", url: url.trim(), limit, order });
    else if (tab === "paste") onSubmit({ kind: "paste", texts: lines });
    else if (tab === "file" && file) onSubmit({ kind: "file", file });
  };

  const pasteFromClipboard = async () => {
    try { setUrl((await navigator.clipboard.readText()).trim()); } catch { /* permission denied */ }
  };

  return (
    <form onSubmit={submit} className="rounded-3xl border border-[var(--line)] bg-[var(--surface)] p-2 shadow-[0_1px_2px_rgba(0,0,0,.04),0_12px_40px_-12px_rgba(0,0,0,.12)]">
      <div role="tablist" aria-label="Where are the comments?" className="grid grid-cols-2 gap-1 rounded-2xl bg-[var(--surface-2)] p-1 sm:grid-cols-4">
        {TABS.map(({ id, label, Icon }) => (
          <button
            key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
            className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition ${tab === id ? "bg-[var(--surface)] text-[var(--ink)] shadow-sm" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}
          >
            <Icon aria-hidden className="size-4" />
            {label}
            {id === "facebook" ? <span className="rounded-full bg-[var(--line)] px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-[var(--muted)]">Soon</span> : null}
          </button>
        ))}
      </div>

      <div className="p-4 sm:p-6">
        {tab === "youtube" && (
          <div className="space-y-4">
            <label htmlFor="yt" className="text-sm font-medium text-[var(--ink-2)]">Paste a YouTube video link — we'll fetch the public comments for you</label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Youtube aria-hidden className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-[var(--muted)]" />
                <input
                  id="yt" value={url} onChange={(e) => setUrl(e.target.value)} inputMode="url" autoComplete="off"
                  placeholder="https://www.youtube.com/watch?v=…"
                  className="h-13 w-full rounded-2xl border border-[var(--line-strong)] bg-[var(--surface)] pl-12 pr-24 text-[15px] outline-none transition placeholder:text-[var(--muted)] focus:border-[var(--focus)] focus:ring-4 focus:ring-[color-mix(in_oklab,var(--focus)_18%,transparent)]"
                />
                <button type="button" onClick={pasteFromClipboard} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--ink-2)] hover:bg-[var(--surface-2)]">
                  Paste
                </button>
              </div>
              <SubmitButton disabled={!canSubmit} busy={busy} />
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-[var(--ink-2)]">
              <label className="flex items-center gap-2">
                Comments
                <select value={limit} onChange={(e) => setLimit(Number(e.target.value))} className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 py-1">
                  {[100, 300, 500].filter((n) => n <= (health?.max_comments ?? 500)).map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <label className="flex items-center gap-2">
                Sort
                <select value={order} onChange={(e) => setOrder(e.target.value as "relevance" | "time")} className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-2 py-1">
                  <option value="relevance">Top comments</option>
                  <option value="time">Newest first</option>
                </select>
              </label>
            </div>
            {!ytReady && (
              <Note>
                YouTube isn't connected yet. Add a free <b>YouTube Data API key</b> to <code className="rounded bg-[var(--surface-2)] px-1">backend/.env</code> as <code className="rounded bg-[var(--surface-2)] px-1">YOUTUBE_API_KEY=…</code> and restart. Meanwhile, try <button type="button" className="font-medium underline" onClick={() => { setTab("paste"); setText(SAMPLE_COMMENTS.join("\n")); }}>sample comments</button>.
              </Note>
            )}
          </div>
        )}

        {tab === "paste" && (
          <div className="space-y-3">
            <div className="flex items-end justify-between gap-3">
              <label htmlFor="paste" className="text-sm font-medium text-[var(--ink-2)]">One comment per line — Khmer, English or both</label>
              <button type="button" onClick={() => setText(SAMPLE_COMMENTS.join("\n"))} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--ink-2)] hover:bg-[var(--surface-2)]">
                <Sparkles aria-hidden className="size-3.5" /> Try sample
              </button>
            </div>
            <textarea
              id="paste" value={text} onChange={(e) => setText(e.target.value)} rows={7} lang="km"
              placeholder={"វីដេអូនេះល្អណាស់\nGreat video, thank you!\n…"}
              className="w-full resize-y rounded-2xl border border-[var(--line-strong)] bg-[var(--surface)] p-4 text-[15px] outline-none transition placeholder:text-[var(--muted)] focus:border-[var(--focus)] focus:ring-4 focus:ring-[color-mix(in_oklab,var(--focus)_18%,transparent)]"
            />
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-[var(--muted)]">{lines.length} {lines.length === 1 ? "comment" : "comments"}</span>
              <SubmitButton disabled={!canSubmit} busy={busy} />
            </div>
          </div>
        )}

        {tab === "file" && (
          <div className="space-y-3">
            <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls,.txt" className="sr-only" id="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            <label
              htmlFor="file"
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); setFile(e.dataTransfer.files?.[0] ?? null); }}
              className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${drag ? "border-[var(--focus)] bg-[var(--pos-soft)]" : "border-[var(--line-strong)] hover:bg-[var(--surface-2)]"}`}
            >
              <UploadCloud aria-hidden className="size-8 text-[var(--muted)]" />
              <span className="font-medium">Drop a CSV or Excel file, or <span className="underline">browse</span></span>
              <span className="text-sm text-[var(--muted)]">We use the column named “comment” or “text” — up to 5 MB</span>
            </label>
            <div className="flex items-center justify-between gap-3">
              {file ? (
                <span className="inline-flex min-w-0 items-center gap-2 rounded-xl bg-[var(--surface-2)] px-3 py-1.5 text-sm">
                  <FileSpreadsheet aria-hidden className="size-4 shrink-0" />
                  <span className="truncate">{file.name}</span>
                  <button type="button" aria-label="Remove file" onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ""; }}>
                    <X className="size-4 text-[var(--muted)]" />
                  </button>
                </span>
              ) : <span className="text-sm text-[var(--muted)]">Tip: export comments from Meta Business Suite or any tool as CSV.</span>}
              <SubmitButton disabled={!canSubmit} busy={busy} />
            </div>
          </div>
        )}

        {tab === "facebook" && (
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#1877f2] text-white"><FacebookIcon className="size-6" aria-hidden /></div>
            <div className="flex-1">
              <p className="font-semibold">Connect your own Facebook Page</p>
              <p className="mt-1 text-sm leading-relaxed text-[var(--ink-2)]">
                Log in and choose a Page you manage to analyse comments on its posts through Meta's official Graph API.
                Facebook only allows this for Pages you manage — not other people's posts.
              </p>
            </div>
            <button type="button" disabled className="inline-flex items-center gap-2 rounded-xl border border-[var(--line)] px-4 py-2.5 text-sm font-medium text-[var(--muted)]">
              <Lock aria-hidden className="size-4" /> Coming soon
            </button>
          </div>
        )}
      </div>
    </form>
  );
}

function SubmitButton({ disabled, busy }: { disabled: boolean; busy: boolean }) {
  return (
    <button
      type="submit" disabled={disabled}
      className="inline-flex h-13 items-center justify-center gap-2 rounded-2xl bg-[var(--ink)] px-6 text-[15px] font-semibold text-[var(--bg)] transition hover:opacity-90 active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-35"
    >
      {busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : null}
      {busy ? "Analysing…" : "Analyse"}
      {busy ? null : <ArrowRight aria-hidden className="size-4" />}
    </button>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex gap-2.5 rounded-xl bg-[var(--surface-2)] p-3 text-sm leading-relaxed text-[var(--ink-2)]">
      <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
