import { expect, test } from "@playwright/test";
import { STAGE_TEST_TIMEOUT } from "./helpers";
import { expected, runWeekend, type WeekendOptions } from "./weekend-common";

/**
 * 週末の 神戸（docs/design/13_週ごとの並び.md §16）を 最初から 最後まで 通す。
 * 駅の 名前の 表 → 北野の 丘で 予想してから 理由を さがす → 案内の 人の 話を 聞く → 南京町で 入れ物を 買った 店に もどす →
 * 震災の 記録を 静かに 読む → 月曜日に ヘンディさんへ 話す。
 */
const base: Omit<WeekendOptions, "voice"> = {
  id: "kobe",
  answers: [
    "あしたです",
    "神戸へ 行きました",
    "震災の 記録を 読みました",
    "丘から 海が 見えるからです",
  ],
  write: ["おはよう ございます。", "神戸へ 行きました。丘から 海が 見えました。"],
  real: {
    "click:hyo": [0, -1.2, 0],
    "click:iri-hankyu": [0, -0.6, 0],
    "click:fuda-ie": [0, -0.9, 0],
    "click:miharashi": [0, -0.8, 0],
    "click:photo": [0, -1.17, 0],
    "click:mise-minato": [0, -0.5, 0],
    "click:hako-minato": [0, -0.7, 0],
    "click:ita-1": [0, -1, 0],
    "click:umi": [0, -0.7, 0],
  },
};

for (const voice of [false, true])
  test(`週末の 神戸を 最初から 最後まで 通す（${voice ? "声で 話す" : "書いて 伝える"}）`, async ({
    page,
  }) => {
    test.setTimeout(STAGE_TEST_TIMEOUT);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const r = await runWeekend(page, { ...base, voice });
    const exp = expected("kobe");
    expect(r.panels).toEqual(exp.panels);
    expect(r.tips).toEqual(exp.tips);
    expect(r.waits).toEqual(exp.waits);
    expect(r.ng).toBe(exp.ng);
    const saved = await page.evaluate(() => localStorage.getItem("nexmax-it-quest:game") ?? "");
    expect(JSON.parse(saved).state.stages.kobe.cleared).toBe(true);
    expect(errors).toEqual([]);
  });
