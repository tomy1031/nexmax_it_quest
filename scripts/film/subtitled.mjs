/**
 * 人に 見せる ための、字幕を 焼きこんだ 1本を 作る（アプリには 入れない。アプリでは 画面の 上に 字幕を 重ねる）。
 *   PORT=5174 node scripts/film/subtitled.mjs <動画.mp4> <作業の フォルダ> <出力.mp4>
 * 字幕は アプリの 画面を そのまま 写す（ふりがな・英語・見た目が 同じに なる）。
 */
/* global window, document */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fixtureStorageState } from "../playwright_auth_fixture.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const PORT = Number(process.env.PORT ?? 5174);
const [movie, dir, out] = process.argv.slice(2);
const { lines } = JSON.parse(readFileSync("content/movies/opening.json", "utf8"));
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch();
const page = await (
  await browser.newContext({
    viewport: { width: 1600, height: 900 },
    storageState: fixtureStorageState(PORT),
  })
).newPage();
await page.goto(`http://localhost:${PORT}/story`);
await page.waitForFunction(() => document.querySelector("video")?.readyState >= 2);
await page.addStyleTag({
  content: `html, body, body * { background-image: none !important; }
    html, body, body *:not([data-testid="story-movie-caption"], [data-testid="story-movie-caption"] *) { background-color: transparent !important; }
    video, button { visibility: hidden !important; }`,
});
for (const l of lines) {
  await page.evaluate((t) => {
    const v = document.querySelector("video");
    v.pause();
    v.currentTime = t;
  }, l.start + 0.3);
  await page.waitForFunction(
    (en) => document.querySelector('[data-testid="story-movie-caption"]')?.textContent.includes(en),
    l.en,
  );
  await page.evaluate(() => new Promise((r) => window.setTimeout(r, 300)));
  await page.screenshot({ path: `${dir}/${l.id}.png`, omitBackground: true });
}
await browser.close();
let chain = "[0:v]null[v0]";
lines.forEach((l, i) => {
  chain += `;[v${i}][${i + 1}:v]overlay=enable='between(t,${l.start},${l.end})'[v${i + 1}]`;
});
execFileSync("ffmpeg", [
  ...["-v", "error", "-y", "-i", movie],
  ...lines.flatMap((l) => ["-i", `${dir}/${l.id}.png`]),
  ...["-filter_complex", chain, "-map", `[v${lines.length}]`, "-map", "0:a"],
  ...["-c:v", "libx264", "-preset", "medium", "-crf", "26", "-pix_fmt", "yuv420p"],
  ...["-c:a", "copy", "-movflags", "+faststart", out],
]);
