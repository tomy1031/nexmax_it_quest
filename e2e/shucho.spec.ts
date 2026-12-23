import { expect, test } from "@playwright/test";
import { runKurashi } from "./kurashi-common";

/**
 * 日本の 生活「東京へ 出張」（docs/design/25_生活のステージ2.md §4）。
 * 1本目は キーの 無い 人（書いて 答える）で 最初から 修了証まで。2本目は 東京駅の あいさつを 声で。
 */
test("東京へ 出張を 最初から 最後まで 通す（書いて 答える）", async ({ page }) => {
  const r = await runKurashi(page, {
    id: "shucho",
    write: {
      "shucho-aisatsu": [
        "こんにちは",
        "はじめまして。ネクストメイクの ソクです。",
        "富士山が 見えました。",
      ],
      "shucho-miyage": ["はい", "東京の おみやげです。どうぞ。"],
    },
    whys: { "click:kaisatsu": ["shucho-nimai"], "click:door-12": ["shucho-fuji"] },
  });
  expect(r.panels).toEqual([
    "kurashi:shucho-densha",
    "kurashi:shucho-kippu",
    "listening-lines:shucho-hoso",
    "talk:shucho-aisatsu",
    "talk:shucho-miyage",
    "certificate",
  ]);
  expect(r.tips).toEqual(["shucho-nana", "shucho-kobukuro"]);
  expect(r.waits).toEqual([
    "click:kami",
    "click:kaisatsu",
    "click:kippu",
    "click:noriba",
    "click:door-12",
    "click:seat-5E",
    "click:deck",
  ]);
  expect(r.verdicts.some((v) => v.startsWith("不正解。となりの 人は"))).toBe(true);
  expect(r.todos).toEqual([["shucho", true]]);
});

test("東京駅で お客さまに 声で あいさつする", async ({ page }) => {
  const r = await runKurashi(page, {
    id: "shucho",
    from: "s04-tokyo",
    until: "s04-tokyo",
    voice: {
      answers: ["はじめまして。ネクストメイクの ソクです", "富士山が 見えました"],
      reply: "よかったです",
    },
  });
  expect(r.panels).toContain("talk:shucho-aisatsu");
});
