import type { Health, Item, Result } from "./types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, init);
  } catch {
    throw new Error("Can't reach the KhmerSense server. Is the backend running?");
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof body.detail === "string" ? body.detail : `Something went wrong (${res.status}).`);
  return body as T;
}

const json = (data: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(data),
});

export interface Progress { stage: "fetching" | "analysing"; done: number; total: number }

/** POST with ?stream=true: reads newline-delimited JSON progress messages, resolves with the result. */
async function streamed(path: string, init: RequestInit, onProgress: (p: Progress) => void): Promise<Result> {
  let res: Response;
  try {
    res = await fetch(`${path}?stream=true`, init);
  } catch {
    throw new Error("Can't reach the KhmerSense server. Is the backend running?");
  }
  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => ({}));
    throw new Error(typeof body.detail === "string" ? body.detail : `Something went wrong (${res.status}).`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (value) buffer += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!line) continue;
      const msg = JSON.parse(line);
      if (msg.type === "progress") onProgress(msg as Progress);
      else if (msg.type === "error") throw new Error(msg.detail || "Something went wrong.");
      else if (msg.type === "result") return { source: msg.source, report: msg.report };
    }
    if (done) throw new Error("The connection closed before the analysis finished. Please try again.");
  }
}

export const api = {
  health: () => request<Health>("/api/health"),
  analyzeTexts: (texts: string[], onProgress: (p: Progress) => void) => streamed("/api/analyze", json({ texts }), onProgress),
  analyzeYouTube: (url: string, limit: number, order: "relevance" | "time", onProgress: (p: Progress) => void) =>
    streamed("/api/youtube", json({ url, limit, order }), onProgress),
  analyzeFile: (file: File, onProgress: (p: Progress) => void) => {
    const fd = new FormData();
    fd.append("file", file);
    return streamed("/api/upload", { method: "POST", body: fd }, onProgress);
  },
};

/** CSV with a UTF-8 BOM so Excel shows Khmer correctly. */
export function downloadCsv(items: Item[], name: string) {
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["comment", "sentiment", "confidence", "language", "likes", "date"];
  const rows = items.map((i) => [i.text, i.label, i.confidence, i.language, i.likes ?? "", i.published_at ?? ""].map(esc).join(","));
  const blob = new Blob(["﻿" + [head.join(","), ...rows].join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: name });
  a.click();
  URL.revokeObjectURL(a.href);
}

export const SAMPLE_COMMENTS = [
  "វីដេអូនេះល្អណាស់ អរគុណបងៗ",
  "This video is so helpful, thank you!",
  "សំឡេងតិចពេក ស្តាប់មិនសូវឮទេ",
  "video ល្អណាស់ bro 👍",
  "Waste of time, the title is clickbait",
  "ពេលណាចេញភាគបន្ទាប់?",
  "Love the editing and the music 😍",
  "មិនល្អទេ ធុញណាស់",
  "ok",
  "បងពូកែណាស់ ចង់រៀនបន្ថែមទៀត",
  "The sound quality is bad in the second half",
  "Where was this filmed?",
];
