import { describe, expect, it } from "vitest";
import { isKatakanaName } from "@/lib/store";
import { delayReportCheck } from "@/lib/report-check";
import { reportOk } from "@/ui/hud/ReportPanel";

/** 書く練習の判定は学生に有利に（漢字・かな・ローマ字のどれでも通す）。 */
describe("ヘンディさんへの連絡", () => {
  it.each([
    "阿波座駅に 着きました。",
    "あわざえきに つきました",
    "いま つきました！",
    "Arrived at Awaza",
  ])("%s は通る", (t) => {
    expect(reportOk(t)).toBe(true);
  });
  it.each(["", "はい", "おはようございます"])("%s は通らない", (t) => {
    expect(reportOk(t)).toBe(false);
  });
});

/** 雨の 朝の 連絡（おくれる こと＋何分）。 */
describe("電車が おくれる 連絡", () => {
  it.each([
    "電車が おくれて います。15分 ほど おくれます。",
    "でんしゃが おくれています。15ふん おくれます",
    "電車が遅れています。20分遅れます。",
    "The train is late. 15 min",
    "十五分 おくれます",
  ])("%s は通る", (t) => {
    expect(delayReportCheck(t)).toBe("ok");
  });
  it.each([
    ["おはようございます。", "late"],
    ["15分です", "late"],
    ["電車が おくれて います。", "minutes"],
    ["すこし おくれます", "minutes"],
  ] as const)("%s は %s が 足りない", (t, want) => {
    expect(delayReportCheck(t)).toBe(want);
  });
});

describe("名前はカタカナ", () => {
  it.each(["ソク ピセット", "ソピア", "ピア・ソク"])("%s は通る", (n) =>
    expect(isKatakanaName(n)).toBe(true),
  );
  it.each(["", "sok", "そく", "ソク1"])("%s は通らない", (n) =>
    expect(isKatakanaName(n)).toBe(false),
  );
});

import { expressionOf } from "@/three/expression";

describe("セリフの文から表情を決める", () => {
  it.each([
    ["あっ、点滅して いる！", "surprised"],
    ["あれ？ ずっと 赤の ままだ。", "surprised"],
    ["うーん…… 何の 音？", "thinking"],
    ["7時だ。今日は 大事な 日！", "happy"],
    ["地下の 駅だ。", "normal"],
    ["おいしい！ 最後の 1つは、特別です。", "tasty"],
    ["困った……。かさが ない。", "troubled"],
    ["ごほっ…… のどが 痛い……", "tired"],
  ])("%s → %s", (text, want) => {
    expect(expressionOf(text)).toBe(want);
  });
});
