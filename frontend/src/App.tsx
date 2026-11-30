import { useEffect, useRef, useState } from "react";
import { Moon, ShieldCheck, Sun, TriangleAlert } from "lucide-react";
import { api } from "./api";
import { InputPanel, type Submit } from "./components/InputPanel";
import { Results } from "./components/Results";
import { ORDER, SENTIMENT } from "./components/sentiment";
import type { Health, Result } from "./types";

type Theme = "light" | "dark";
const initialTheme = (): Theme => {
  try {
    const saved = localStorage.getItem("ks-theme");
    if (saved === "light" || saved === "dark") return saved;
  } catch { /* storage blocked */ }
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
};

export default function App() {
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [health, setHealth] = useState<Health | null>(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("ks-theme", theme); } catch { /* ignore */ }
  }, [theme]);

  useEffect(() => { api.health().then(setHealth).catch(() => setHealth(null)); }, []);

  const run = async (s: Submit) => {
    setBusy(true); setError(null);
    const firstRun = health && !health.model_loaded;
    setStage(s.kind === "youtube" ? "Fetching comments from YouTube…" : "Reading comments…");
    const t = setTimeout(() => setStage(firstRun ? "Loading the AI model (first time only, ~20 s)…" : "Analysing sentiment…"), 1200);
    try {
      const r = s.kind === "youtube" ? await api.analyzeYouTube(s.url, s.limit, s.order)
        : s.kind === "paste" ? await api.analyzeTexts(s.texts)
        : await api.analyzeFile(s.file);
      setResult(r);
      setHealth((h) => (h ? { ...h, model_loaded: true } : h));
      requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      clearTimeout(t); setBusy(false); setStage("");
    }
  };

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <a href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
          <img src="/favicon.svg" alt="" className="size-8" />
          <span className="text-lg">KhmerSense</span>
        </a>
        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-full border border-[var(--line)] px-3 py-1 text-xs text-[var(--muted)] sm:inline-flex">
            <span aria-hidden className={`size-1.5 rounded-full ${health ? "bg-[var(--pos)]" : "bg-[var(--neg)]"}`} />
            {health ? (health.model_loaded ? "AI model ready" : "AI model loads on first run") : "Server offline"}
          </span>
          <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
            className="grid size-9 place-items-center rounded-xl border border-[var(--line)] hover:bg-[var(--surface)]">
            {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        <section className="mx-auto max-w-3xl pb-10 pt-8 text-center sm:pt-14">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1 text-xs font-medium text-[var(--ink-2)]">
            {ORDER.map((l) => <span key={l} aria-hidden className="size-2 rounded-full" style={{ background: SENTIMENT[l].color }} />)}
            Comment sentiment for Khmer & English
          </p>
          <h1 className="text-balance text-4xl font-semibold tracking-[-0.035em] sm:text-6xl">
            Know how your audience <span className="text-[var(--pos)]">feels</span>
          </h1>
          <p lang="km" className="mt-3 text-lg text-[var(--ink-2)]">ដឹងពីអារម្មណ៍របស់អ្នកទស្សនា ក្នុងរយៈពេលប៉ុន្មានវិនាទី</p>
          <p className="mx-auto mt-3 max-w-xl text-pretty text-[var(--muted)]">
            Paste a YouTube link, a list of comments or a spreadsheet. KhmerSense reads every comment — in Khmer, English or both — and shows what people love and what needs a reply.
          </p>
        </section>

        <div className="mx-auto max-w-4xl">
          <InputPanel health={health} busy={busy} onSubmit={run} />
          <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-[var(--muted)]">
            <ShieldCheck aria-hidden className="size-3.5" /> Only comment text is analysed — no names or profiles are collected or stored.
          </p>
        </div>

        <div ref={resultsRef} className="mx-auto mt-10 max-w-6xl scroll-mt-6" aria-live="polite">
          {error && (
            <div role="alert" className="rise mx-auto flex max-w-4xl gap-3 rounded-2xl border border-[color-mix(in_oklab,var(--neg)_40%,transparent)] bg-[var(--neg-soft)] p-4 text-sm">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0" style={{ color: "var(--neg)" }} />
              <span>{error}</span>
            </div>
          )}
          {busy && <Loading stage={stage} />}
          {!busy && result && <Results result={result} onReset={() => { setResult(null); window.scrollTo({ top: 0, behavior: "smooth" }); }} />}
        </div>
      </main>

      <footer className="border-t border-[var(--line)] py-8 text-center text-sm text-[var(--muted)]">
        KhmerSense · Multilingual XLM-RoBERTa sentiment model · Built by Chhorn Vechey
      </footer>
    </div>
  );
}

function Loading({ stage }: { stage: string }) {
  return (
    <div className="space-y-5" aria-busy="true">
      <p className="text-center text-sm font-medium text-[var(--ink-2)]">{stage}</p>
      <div className="skeleton h-24 rounded-3xl" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-32 rounded-3xl" />)}</div>
      <div className="skeleton h-56 rounded-3xl" />
    </div>
  );
}
