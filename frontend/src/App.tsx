import { useEffect, useRef, useState } from "react";
import { api, type Progress } from "./api";
import { InputPanel, type Submit } from "./components/InputPanel";
import { Results } from "./components/Results";
import { Evaluation, Examples } from "./components/Showcase";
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
  const [progress, setProgress] = useState<Progress | null>(null);
  const [firstRun, setFirstRun] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("ks-theme", theme); } catch { /* ignore */ }
  }, [theme]);

  useEffect(() => { api.health().then(setHealth).catch(() => setHealth(null)); }, []);

  const run = async (s: Submit) => {
    setBusy(true); setError(null); setProgress(null);
    setFirstRun(!!health && !health.model_loaded);
    requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    try {
      const r = s.kind === "youtube" ? await api.analyzeYouTube(s.url, s.limit, s.order, setProgress)
        : s.kind === "paste" ? await api.analyzeTexts(s.texts, setProgress)
        : await api.analyzeFile(s.file, setProgress);
      setResult(r);
      setHealth((h) => (h ? { ...h, model_loaded: true } : h));
      requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false); setProgress(null);
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-[var(--line)]">
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between px-5 sm:px-8 lg:px-12">
          <a href="/" className="flex items-center gap-2.5 text-[15px] font-semibold tracking-tight">
            <svg aria-hidden viewBox="0 0 32 32" className="size-6"><rect width="32" height="32" rx="6" fill="var(--ink)" /><rect x="7" y="18" width="4" height="7" fill="var(--pos)" /><rect x="14" y="13" width="4" height="12" fill="var(--neu)" /><rect x="21" y="9" width="4" height="16" fill="var(--neg)" /></svg>
            KhmerSense
          </a>
          <nav className="flex items-center gap-5 text-[13px] text-[var(--muted)]">
            <a href="#evaluation" className="hover:text-[var(--ink)]">Evaluation</a>
            <a href="#method" className="hover:text-[var(--ink)]">Method</a>
            {health === null ? <span className="hidden text-[var(--neg)] sm:inline">Offline</span> : null}
            <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="hover:text-[var(--ink)]">
              {theme === "dark" ? "Light" : "Dark"}
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1440px] flex-1 px-5 sm:px-8 lg:px-12">
        <section className="grid gap-10 border-b border-[var(--line)] py-12 md:grid-cols-[1fr_1.6fr] md:gap-16 xl:gap-24 md:py-16">
          <div>
            <p className="eyebrow">Khmer · English · Mixed</p>
            <h1 className="mt-4 text-[30px] font-medium leading-[1.12] tracking-[-0.025em] sm:text-[40px] xl:text-[46px]">
              Sentiment analysis for Khmer and English comments.
            </h1>
            <p className="mt-4 max-w-sm leading-relaxed text-[var(--ink-2)]">
              Classify audience comments as positive, neutral or negative, see which complaints get the most likes, and export the results.
            </p>
            <p lang="km" className="mt-3 text-[14px] text-[var(--muted)]">វិភាគមតិយោបល់ជាភាសាខ្មែរ និងអង់គ្លេស</p>
            <dl className="mt-8 grid max-w-sm grid-cols-3 border-t border-[var(--line)] pt-4">
              {[["3", "sentiment classes"], ["5,000", "comments per run"], ["No", "sign-up needed"]].map(([v, k]) => (
                <div key={k}>
                  <dt className="sr-only">{k}</dt>
                  <dd className="text-[20px] font-medium tabular-nums">{v}</dd>
                  <dd className="text-[12px] text-[var(--muted)]">{k}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <InputPanel health={health} busy={busy} onSubmit={run} />
          </div>
        </section>

        <div ref={resultsRef} className="scroll-mt-4" aria-live="polite">
          {busy && <Loading progress={progress} firstRun={firstRun} />}
          {error && !busy && (
            <p role="alert" className="my-10 border-l-2 border-[var(--neg)] pl-3 text-[14px] text-[var(--ink)]">{error}</p>
          )}
          {!busy && result && <Results result={result} onReset={() => { setResult(null); window.scrollTo({ top: 0, behavior: "smooth" }); }} />}
          {!busy && !result && <Examples />}
        </div>

        <Evaluation />

        <section id="method" className="grid gap-8 border-t border-[var(--line)] py-12 text-[14px] leading-relaxed text-[var(--ink-2)] md:grid-cols-3">
          <div>
            <p className="eyebrow">Model</p>
            <p className="mt-2">XLM-RoBERTa, a multilingual transformer, fine-tuned for Khmer with LoRA in PyTorch. <a className="underline underline-offset-2" href="https://huggingface.co/vechey/khmersense-xlmr-sentiment" target="_blank" rel="noreferrer">Model card</a></p>
          </div>
          <div>
            <p className="eyebrow">Sources</p>
            <p className="mt-2">Public YouTube comments through the official YouTube Data API, pasted text, or CSV/Excel exports. Planned: Facebook Pages you manage, through Meta's Graph API.</p>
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

function Loading({ progress, firstRun }: { progress: Progress | null; firstRun: boolean }) {
  const pct = progress && progress.total ? Math.min(100, (progress.done / progress.total) * 100) : null;
  const label = !progress
    ? firstRun ? "Loading the model (first run only, up to a minute)" : "Starting"
    : progress.stage === "fetching" ? "Fetching comments from YouTube" : "Classifying comments";
  return (
    <div className="py-16" aria-busy="true">
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-[15px]">{label}…</p>
        {progress ? (
          <p className="font-mono text-[13px] tabular-nums text-[var(--muted)]">
            {progress.done.toLocaleString()} / {progress.total.toLocaleString()}
          </p>
        ) : null}
      </div>
      <div className="mt-3">
        {pct === null ? <div className="progress" /> : (
          <div className="h-[2px] bg-[var(--line)]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
            <div className="h-full bg-[var(--ink)] transition-[width] duration-300" style={{ width: `${pct}%` }} />
          </div>
        )}
      </div>
    </div>
  );
}
