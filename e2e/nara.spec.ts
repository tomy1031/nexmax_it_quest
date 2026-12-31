import { expect, test } from "@playwright/test";
import { STAGE_TEST_TIMEOUT } from "./helpers";
import { expected, runWeekend, type WeekendOptions } from "./weekend-common";

/**
 * 週末の 奈良（docs/design/13_週ごとの並び.md §15）を 最初から 最後まで 通す。
 * 特急券を 選ぶ → 注意の 看板 → 案内の 人の 話を 聞く → 鹿の おじぎの 理由を 予想して せんべいを あげる → 大仏の 高さを 予想して 板で 見る → 月曜日に ヘンディさんへ 話す。
 */
const base: Omit<WeekendOptions, "voice"> = {
  id: "nara",
  answers: [
    "あしたです",
    "奈良へ 行きました",
    "鹿が おじぎを しました",
    "せんべいが ほしいからです",
  ],
  write: ["おはよう ございます。", "奈良へ 行きました。鹿が おじぎを しました。"],
  real: {
    "click:annai": [-0.6, -0.9, 0],
    "click:ken-tokkyu": [0, 0.42, 0],
    "click:gyo-1": [-0.82, 0, 0.37],
    "click:shika-1": [0, -0.95, 0],
    "click:shika-2": [0, -0.95, 0],
    "click:shika-3": [0, -0.95, 0],
    "click:fukuro": [0, -0.5, 0],
    "click:pay-800": [0, -0.3, 0],
    "click:su-daibutsu": [-0.82, 0, -0.37],
    "click:photo": [0, -1.17, 0],
  },
};

for (const voice of [false, true])
  test(`週末の 奈良を 最初から 最後まで 通す（${voice ? "声で 話す" : "書いて 伝える"}）`, async ({
    page,
  }) => {
    test.setTimeout(STAGE_TEST_TIMEOUT);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const r = await runWeekend(page, { ...base, voice });
    const exp = expected("nara");
    expect(r.panels).toEqual(exp.panels);
    expect(r.tips).toEqual(exp.tips);
    expect(r.waits).toEqual(exp.waits);
    expect(r.ng).toBe(exp.ng);
    const saved = await page.evaluate(() => localStorage.getItem("nexmax-it-quest:game") ?? "");
    expect(JSON.parse(saved).state.stages.nara.cleared).toBe(true);
    expect(errors).toEqual([]);
  });
