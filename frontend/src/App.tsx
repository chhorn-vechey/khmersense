import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { InputPanel, type Submit } from "./components/InputPanel";
import { Results } from "./components/Results";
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
    setStage(s.kind === "youtube" ? "Fetching comments from YouTube" : "Reading comments");
    const t = setTimeout(() => setStage(firstRun ? "Loading the model (first run only)" : "Classifying comments"), 1200);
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
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-[var(--line)]">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between px-5 sm:px-8 lg:px-12">
          <a href="/" className="text-[15px] font-semibold tracking-tight">KhmerSense</a>
          <nav className="flex items-center gap-5 text-[13px] text-[var(--muted)]">
            <a href="#method" className="hover:text-[var(--ink)]">Method</a>
            <span className="hidden items-center gap-2 sm:flex">
              <span aria-hidden className={`size-1.5 rounded-full ${health ? "bg-[var(--ink-2)]" : "bg-[var(--neg)]"}`} />
              {health ? "Server online" : "Server offline"}
            </span>
            <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="hover:text-[var(--ink)]">
              {theme === "dark" ? "Light" : "Dark"}
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-5 sm:px-8 lg:px-12">
        <section className="grid gap-10 border-b border-[var(--line)] py-12 md:grid-cols-[1fr_1.6fr] md:gap-16 xl:gap-24 md:py-16">
          <div>
            <h1 className="text-[28px] font-medium leading-[1.2] tracking-[-0.015em] sm:text-[32px]">
              Sentiment analysis for Khmer and English comments.
            </h1>
            <p className="mt-4 max-w-sm leading-relaxed text-[var(--ink-2)]">
              Classify audience comments as positive, neutral or negative, see which complaints get the most likes, and export the results.
            </p>
            <p lang="km" className="mt-3 text-[14px] text-[var(--muted)]">វិភាគមតិយោបល់ជាភាសាខ្មែរ និងអង់គ្លេស</p>
          </div>
          <div>
            <InputPanel health={health} busy={busy} onSubmit={run} />
          </div>
        </section>

        <div ref={resultsRef} className="scroll-mt-4" aria-live="polite">
          {busy && (
            <div className="py-16">
              <div className="progress" />
              <p className="mt-3 font-mono text-[12px] text-[var(--muted)]">{stage}…</p>
            </div>
          )}
          {error && !busy && (
            <p role="alert" className="my-10 border-l-2 border-[var(--neg)] pl-3 text-[14px] text-[var(--ink)]">{error}</p>
          )}
          {!busy && result && <Results result={result} onReset={() => { setResult(null); window.scrollTo({ top: 0, behavior: "smooth" }); }} />}
        </div>

        <section id="method" className="grid gap-8 border-t border-[var(--line)] py-12 text-[14px] leading-relaxed text-[var(--ink-2)] md:grid-cols-3">
          <div>
            <p className="eyebrow">Model</p>
            <p className="mt-2">XLM-RoBERTa, a multilingual transformer, classifies each comment into three classes. Runs on PyTorch via Hugging Face.</p>
          </div>
          <div>
            <p className="eyebrow">Sources</p>
            <p className="mt-2">Public YouTube comments through the official YouTube Data API, pasted text, or CSV/Excel exports.</p>
          </div>
          <div>
            <p className="eyebrow">Privacy</p>
            <p className="mt-2">Only comment text, like counts and dates are processed. No names or profiles are collected, and nothing is stored.</p>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--line)]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap justify-between gap-2 px-5 py-5 sm:px-8 lg:px-12 text-[13px] text-[var(--muted)]">
          <span>KhmerSense</span>
          <span>Built by Chhorn Vechey</span>
        </div>
      </footer>
    </div>
  );
}
