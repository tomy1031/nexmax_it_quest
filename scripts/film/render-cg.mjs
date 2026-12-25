/* global window */
/**
 * CGの 場面を 1コマずつ 書き出す。開発サーバーを 立てて から（3つまで 同時に 動かせる）:
 *   PORT=5174 node scripts/film/render-cg.mjs <出力フォルダ> <場面>...
 */
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { fixtureStorageState } from "../playwright_auth_fixture.mjs";
import { FPS, TIMELINE } from "./timeline.mjs";

const PORT = Number(process.env.PORT ?? 5174);
const [out, ...shots] = process.argv.slice(2);
const browser = await chromium.launch({
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
  ],
});
for (const shot of shots) {
  const seg = TIMELINE.find((s) => s.cg?.includes(shot));
  const began = Date.now();
  const page = await (
    await browser.newContext({
      viewport: { width: seg.cg.length === 2 ? 640 : 1280, height: 720 },
      deviceScaleFactor: 1.25,
      storageState: fixtureStorageState(PORT),
    })
  ).newPage();
  page.setDefaultTimeout(120_000);
  await page.goto(`http://localhost:${PORT}/factory?film=${shot}`);
  await page.waitForFunction(() => window.__film);
  // 重ねる 回数は 5回から（カメラが 速い 所は film-lens.ts が ふやす）。0 は 時間を 進める だけ
  const draw = (t, samples = 5) => page.evaluate(([a, b]) => window.__film(a, b), [t, samples]);
  // 3Dの 部品と 絵と 字が そろうまで 待ち、はじめの 動きを なじませる
  for (let i = 0; i < 10; i += 1) {
    await draw(-2, 1);
    await page.waitForTimeout(400);
  }
  for (let t = -1.5; t < 0; t += 1 / 12) await draw(t, 0);
  mkdirSync(`${out}/${shot}`, { recursive: true });
  // 次の 場面と 重なる 分も 書き出す
  const frames = Math.round((seg.secs + 0.5) * FPS);
  for (let i = 0; i < frames; i += 1) {
    const url = await draw(i / FPS);
    writeFileSync(
      `${out}/${shot}/${String(i).padStart(4, "0")}.jpg`,
      Buffer.from(url.split(",")[1], "base64"),
    );
  }
  console.log(shot, frames, `${Math.round((Date.now() - began) / 1000)}s`);
  await page.context().close();
}
await browser.close();
