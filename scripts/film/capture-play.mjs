/* global window, document */
/**
 * プレイ映像を 1コマずつ 撮る。開発サーバー（playwright_fixture_server）を 立てて から:
 *   node scripts/film/capture-play.mjs <出力フォルダ> [--probe] <クリップ名>...
 * アプリの 時計を 止めて 1/24秒ずつ 進めるので、遅い 機械でも なめらかに 撮れる。--probe は 3枚だけ（構図の 確認）。
 */
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { fixtureStorageState } from "../playwright_auth_fixture.mjs";
import { PLAY_CLIPS } from "./play-clips.mjs";

const FPS = 24;
const PORT = Number(process.env.PORT ?? 5174);
const [out, ...rest] = process.argv.slice(2);
const probe = rest.includes("--probe");
const names = rest.filter((a) => a !== "--probe");
const stageIds = [
  ...readFileSync("src/app/stage-order.ts", "utf8").matchAll(/\bsave:\s*"([^"]+)"/g),
].map((m) => m[1]);

const CSS = `
main > p, main > div.contents * { visibility: hidden !important; }
main > div.contents [data-testid=dialogue], main > div.contents [data-testid=dialogue] * { visibility: visible !important; }
[data-testid=dialogue] { max-width: 760px !important; }
[data-testid=dialogue] button { display: none !important; }
[data-testid=dialogue-next] { display: none !important; }
div:has(> [data-testid=dialogue]) { top: 14px !important; bottom: auto !important; }
[data-testid=dialogue] * { text-decoration: none !important; border-bottom-color: transparent !important; }
.film-bare main > div.contents [data-testid=dialogue], .film-bare main > div.contents [data-testid=dialogue] * { visibility: hidden !important; }
`;

const browser = await chromium.launch({
  args: [
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--ignore-gpu-blocklist",
  ],
});

async function capture(name) {
  const clip = PLAY_CLIPS[name];
  const began = Date.now();
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: probe ? 1 : 1.25,
    storageState: fixtureStorageState(PORT),
  });
  const page = await context.newPage();
  page.setDefaultTimeout(120_000);
  // 時計は はじめから 差しかえて おく（あとから 差しかえると 時間が とんで、カメラも とぶ）
  await page.clock.install();
  // 主人公の 見た目は src/app/movie/film-cast.ts の もの
  await page.goto(`http://localhost:${PORT}/factory?shot=none`);
  await page.evaluate(
    async ([ids, who, outfit]) => {
      const { HEROES } = await import("/src/app/movie/film-cast.ts");
      const at = "2027-04-01T09:00:00.000Z";
      const avatar = {
        ...HEROES[who].now,
        outfit,
        suit: "#26314f",
        shirt: "#ffffff",
        tie: who === "f" ? "#e8573f" : "#1f86b8",
      };
      localStorage.setItem(
        "nexmax-it-quest:game",
        JSON.stringify({
          state: {
            profile: { name: "ソク", nickname: who === "f" ? "リナ" : "ダラ", hasPhoto: false },
            stages: Object.fromEntries(ids.map((i) => [i, { cleared: true, clearedAt: at }])),
            avatar,
          },
          version: 6,
        }),
      );
      localStorage.setItem(
        "nexmax-it-quest:settings",
        JSON.stringify({
          state: { sound: false, furigana: true, quality: "normal", qualityChosen: true },
          version: 1,
        }),
      );
    },
    [stageIds, clip.who, clip.outfit ?? "suit"],
  );
  await page.goto(`http://localhost:${PORT}/stage/${clip.stage}?from=${clip.from}&fast=1`);
  await page.waitForFunction(() => window.__quest?.play().scene);
  await page.addStyleTag({ content: CSS });
  await page.waitForFunction(() => !document.body.innerText.includes("VR LINK"));

  // 台本を 目あての セリフまで 進める
  const until = clip.until;
  const limit = Date.now() + 100_000;
  for (;;) {
    const s = await page.evaluate((want) => {
      const q = window.__quest;
      const p = q.play();
      if (want === "" ? p.scene && !p.wordPreview : p.line?.text?.includes(want)) return "ok";
      if (want.startsWith("wait:") && p.waitingFor === want.slice(5)) return "ok";
      if (p.wordPreview || p.wordCheck) q.closeWords();
      else if (p.line) q.advance();
      else if (p.tip) q.closeTip();
      else if (p.choice)
        q.choose(Math.max(0, p.choice.options?.findIndex?.((o) => o.correct) ?? 0));
      else if (p.panel) q.closePanel({ correct: true, stars: 3 });
      else if (p.waitingFor)
        q.emit(
          want === "前の 方に" && p.waitingFor === "click:seat-front"
            ? "click:seat-back"
            : p.waitingFor,
        );
      // 日付の 札・夢の 絵なども 同じ「つぎへ」で 進む
      else q.advance();
      return JSON.stringify([p.line?.text, p.panel?.id, p.waitingFor, !!p.choice]);
    }, until);
    if (s === "ok") break;
    if (Date.now() > limit) throw new Error(`${name}: ${until} まで 進めない ${s}`);
    await page.waitForTimeout(350);
  }
  if (clip.bare) await page.evaluate(() => document.body.classList.add("film-bare"));
  await page.waitForTimeout((probe ? 2500 : 3500) + (clip.settle ?? 0));
  if (clip.mask)
    await page.evaluate(() => {
      const el = document.querySelector("[data-testid=dialogue] .text-2xl");
      if (el) el.textContent = "？？？ ？？ ？？？？";
    });

  mkdirSync(`${out}/${name}`, { recursive: true });
  const cdp = await context.newCDPSession(page);
  const frames = Math.round(clip.secs * FPS);
  // ここから 時計を 止めて 1コマずつ
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 6000);
  for (let i = 0; i < 3; i += 1) await page.clock.fastForward(1000 / FPS);
  const emoteAt = clip.emote ? 10 : -1;
  for (let i = 0; i < frames; i += 1) {
    if (i === emoteAt)
      await page.evaluate((kind) => {
        window.__quest.player.emote = { kind, until: performance.now() + 2600 };
      }, clip.emote);
    await page.clock.fastForward(1000 / FPS);
    if (probe && i !== 2 && i !== Math.floor(frames / 2) && i !== frames - 1) continue;
    await page.evaluate(
      (ms) => {
        for (const a of document.getAnimations()) {
          a.pause();
          a.currentTime = 1000 + ms;
        }
      },
      (i * 1000) / FPS,
    );
    const { data } = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 95 });
    const { writeFileSync } = await import("node:fs");
    writeFileSync(`${out}/${name}/${String(i).padStart(4, "0")}.jpg`, Buffer.from(data, "base64"));
  }
  console.log(name, frames, `${Math.round((Date.now() - began) / 1000)}s`);
  await context.close();
}

for (const name of names) {
  try {
    await capture(name);
  } catch (e) {
    console.log("NG", String(e).slice(0, 300));
  }
}
await browser.close();
