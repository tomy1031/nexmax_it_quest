import { expect, test } from "@playwright/test";
import { runKurashi, type KurashiRun } from "./kurashi-common";

/**
 * 会社の 忘年会（docs/design/13_週ごとの並び.md §21）。
 * 幹事の 案内を 聞いて 打つ → 返事と あいさつを 書く → 鍋 → みんなの 前で 話す → 漢字の 数字の ビンゴ → 大阪締め。
 * 1本目は キーの 無い 人（書いて 答える）で 最初から 修了証まで。3D の 物は 合図を 送らずに マウスで 押す。
 * 2本目は 声で 話す 場面だけ。1つの 場面だけ 見る とき: BONENKAI_FROM=<場面> npx playwright test e2e/bonenkai.spec.ts
 */
const only = process.env.BONENKAI_FROM;
const write: KurashiRun["write"] = {
  "bonenkai-speech": [
    "hello",
    "日本語で 話せるように なりました。",
    "先輩に 言いたいです。",
    "もっと 日本語を 話したいです。",
  ],
};
const real: KurashiRun["real"] = {
  "click:gu-1": [0.02, -0.25, 0],
  "click:hashi-niku": [0, -0.17, 0],
  "click:gu-3": [0.02, -0.25, 0],
};

test("会社の 忘年会を 最初から 最後まで 通す（書いて 答える）", async ({ page }) => {
  const r = await runKurashi(page, { id: "bonenkai", from: only, until: only, write, real });
  if (only) return;
  expect(r.panels).toEqual([
    "listening-lines:bonenkai-annai",
    "kurashi:bonenkai-henji",
    "kurashi:bonenkai-aisatsu",
    "talk:bonenkai-speech",
    "certificate",
  ]);
  expect(r.tips).toEqual(["bonenkai-imi", "nabe-shime", "osakajime"]);
  expect([...new Set(r.waits)]).toEqual([
    "click:hendy",
    "click:gu-1",
    "click:hashi-niku",
    "click:gu-3",
    "click:bingo-7",
    "click:bingo-17",
    "click:bingo-47",
    "click:bingo-60",
    "click:bingo-70",
    "emote:clap",
    "emote:bow",
  ]);
  const saved = await page.evaluate(() => localStorage.getItem("nexmax-it-quest:game") ?? "");
  expect(JSON.parse(saved).state.stages.bonenkai.cleared).toBe(true);
});

test("みんなの 前で 声で 話す", async ({ page }) => {
  test.skip(Boolean(only), "1つの 場面だけ 見る とき");
  const r = await runKurashi(page, {
    id: "bonenkai",
    from: "s03-aisatsu",
    until: "s03-aisatsu",
    voice: {
      answers: [
        "日本語で 話せるように なりました",
        "先輩に 言いたいです",
        "もっと 日本語を 話したいです",
      ],
      reply: "いいですね",
    },
  });
  expect(r.panels).toContain("talk:bonenkai-speech");
});
