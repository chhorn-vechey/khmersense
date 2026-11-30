import { chromium } from "file:///D:/Me/resume-builder/node_modules/playwright-core/index.mjs";
const out = process.argv[2] || "C:/Users/User/AppData/Local/Temp/claude/77edc2dc5300b907/a8a41df8-a3a7-472f-8d3e-db42b78a8f4e/scratchpad/ks";
const b = await chromium.launch({ executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" });
for (const theme of ["light", "dark"]) {
  const p = await b.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: theme });
  await p.goto("http://127.0.0.1:8000/");
  await p.waitForTimeout(800);
  await p.screenshot({ path: `${out}-home-${theme}.png` });
  await p.getByRole("tab", { name: /Paste comments/ }).click();
  await p.getByRole("button", { name: /Try sample/ }).click();
  await p.getByRole("button", { name: /^Analyse/ }).click();
  await p.getByText("All comments").waitFor({ timeout: 120000 });
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${out}-results-${theme}.png`, fullPage: true });
  await p.close();
}
const m = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
await m.goto("http://127.0.0.1:8000/"); await m.waitForTimeout(600);
await m.screenshot({ path: `${out}-mobile.png`, fullPage: true });
await b.close();
console.log("shots done");
