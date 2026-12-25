/* global window */
/**
 * 動く 絵の 層（src/app/movie/graphics/graphics-<組>.ts）を 1コマずつ 書き出す。開発サーバーを 立てて から:
 *   node scripts/film/render-graphics.mjs <出力フォルダ> <組 1|2|3> [はじめの 秒] [おわりの 秒] [--scale 0.5] [--samples 3]
 * 出力: <出力>/graphics-<組>/over/00012.webp（透けた 絵）・light/00012.jpg（黒地の 光）。番号は 動画の 頭からの コマ。
 * 何も 無い コマは 書かない（前に 書いた 物が あれば 消す）。秒を 書かなければ、その 組の 全部。
 */
import { chromium } from "@playwright/test";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { FPS } from "./timeline.mjs";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    scale: { type: "string", default: "1" },
    samples: { type: "string", default: "1" },
    port: { type: "string", default: process.env.PORT ?? "5174" },
  },
});
const [out, group, from, to] = positionals;
const id = `graphics-${group}`;
const scale = Number(values.scale);
const samples = Number(values.samples);
const origin = `http://localhost:${values.port}`;
const began = Date.now();

const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
// アプリ 全体を 開かずに、動く 絵の 層だけを 読む（速い。ほかの 人が 直して いる 3Dの 部品に 止められない）。
await page.route(`${origin}/factory?*`, (r) =>
  r.fulfill({
    contentType: "text/html",
    body: `<!doctype html><script type="module">
      import { openGraphics } from "/src/app/movie/graphics/boot.ts";
      openGraphics(new URLSearchParams(location.search).get("film")).then(
        (f) => (window.__film = f),
        (e) => (window.__failed = String(e)),
      );
    </script>`,
  }),
);
// 書き出しの 途中で ファイルが 変わっても、ページを 読み直させない
await page.routeWebSocket(/.*/, () => {});
const stop = async (text) => {
  console.error([text, ...new Set(errors)].join("\n"));
  await browser.close();
  process.exit(1);
};
await page.goto(`${origin}/factory?film=${id}`);
await page
  .waitForFunction(() => window.__film || window.__failed, null, { timeout: 40_000 })
  .catch(() => stop("動く 絵が 開かない"));
const failed = await page.evaluate(() => window.__failed);
if (failed) {
  // 書きまちがいなら、行を しめす
  spawnSync("npx", ["eslint", "--quiet", "src/app/movie/graphics"], { stdio: "inherit" });
  await stop(failed);
}

const range = await page.evaluate(() => window.__film.range);
const a = Math.round(Number(from ?? range[0]) * FPS);
const b = Math.round(Number(to ?? range[1]) * FPS);
const dir = `${out}/${id}`;
for (const kind of ["over", "light"]) mkdirSync(`${dir}/${kind}`, { recursive: true });
const save = (kind, ext, i, url) => {
  const file = `${dir}/${kind}/${String(i).padStart(5, "0")}.${ext}`;
  if (url) writeFileSync(file, Buffer.from(url.slice(url.indexOf(",") + 1), "base64"));
  else if (existsSync(file)) rmSync(file);
};
let drawn = 0;
for (let i = a; i < b; i += 1) {
  const frame = await page
    .evaluate(([t, o]) => window.__film(t, o), [i / FPS, { scale, samples }])
    .catch((e) => stop(`${(i / FPS).toFixed(2)}秒: ${e.message}`));
  save("over", "webp", i, frame?.over);
  save("light", "jpg", i, frame?.light);
  if (frame) drawn += 1;
}
await browser.close();
if (errors.length) console.error([...new Set(errors)].join("\n"));
console.log(
  `${id} ${a / FPS}〜${b / FPS}秒 ${drawn}コマ ${((Date.now() - began) / 1000).toFixed(1)}s`,
);
