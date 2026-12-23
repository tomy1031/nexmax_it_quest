import { expect, test } from "@playwright/test";
import { runKurashi, type KurashiRun } from "./kurashi-common";

/**
 * はじめての 初詣（docs/design/13_週ごとの並び.md §21）。
 * 新年の あいさつ → 神社の 放送を 聞いて 打つ → 列・古い お守り → お参り → おみくじ → 絵馬に 書く → ぜんざいと お正月の 話。
 * 1本目は キーの 無い 人（書いて 答える）で 最初から 修了証まで。3D の 物は 合図を 送らずに マウスで 押す。
 * 2本目は 声で 話す 場面だけ。1つの 場面だけ 見る とき: HATSUMODE_FROM=<場面> npx playwright test e2e/hatsumode.spec.ts
 */
const only = process.env.HATSUMODE_FROM;
const write: KurashiRun["write"] = {
  "hatsumode-hanashi": [
    "hello",
    "4月です。",
    "家族に 会います。",
    "日本語の 勉強を がんばりたいです。",
  ],
};
const real: KurashiRun["real"] = {
  "click:retsu-migi": [0, -0.85, 0],
  "click:hiki-6": [0.05, 0.05, 0],
  "click:musubu": [0, -0.3, 0],
  "click:emakake": [0, 0, 0],
  "click:furui-hako": [0, -0.6, 0],
};

test("はじめての 初詣を 最初から 最後まで 通す（書いて 答える）", async ({ page }) => {
  const r = await runKurashi(page, { id: "hatsumode", from: only, until: only, write, real });
  if (only) return;
  expect(r.panels).toEqual([
    "listening-lines:hatsumode-hoso",
    "kurashi:hatsumode-ema",
    "talk:hatsumode-hanashi",
    "certificate",
  ]);
  expect(r.tips).toEqual([
    "hatsumode-densha",
    "omairi-4kai",
    "omikuji-junban",
    "ema-uma",
    "zoni-maru",
  ]);
  expect([...new Set(r.waits)]).toEqual([
    "emote:bow",
    "click:furui-hako",
    "click:retsu-migi",
    "emote:clap",
    "click:kuji-bako",
    "click:hiki-6",
    "click:mikuji-2",
    "click:musubu",
    "click:emakake",
  ]);
  const saved = await page.evaluate(() => localStorage.getItem("nexmax-it-quest:game") ?? "");
  expect(JSON.parse(saved).state.stages.hatsumode.cleared).toBe(true);
});

test("ぜんざいを 食べながら 声で 話す", async ({ page }) => {
  test.skip(Boolean(only), "1つの 場面だけ 見る とき");
  const r = await runKurashi(page, {
    id: "hatsumode",
    from: "s06-zenzai",
    until: "s06-zenzai",
    voice: {
      answers: ["4月です", "家族に 会います", "日本語の 勉強を がんばりたいです"],
      reply: "いいですね",
    },
  });
  expect(r.panels).toContain("talk:hatsumode-hanashi");
});
