import { expect, test } from "@playwright/test";
import { runKurashi } from "./kurashi-common";

/**
 * 日本の 生活「年末調整」（docs/design/25_生活のステージ2.md §4）。
 * 1本目は キーの 無い 人（書いて 質問する）で 最初から 修了証まで。2本目は りささんに 声で 質問する 場面だけ。
 */
test("年末調整を 最初から 最後まで 通す（書いて 答える）", async ({ page }) => {
  const r = await runKurashi(page, {
    id: "nenmatsu",
    write: { "nenmatsu-shitsumon": ["ありません", "お金は、いつ もどりますか。"] },
    whys: {
      "s01-oshirase/click:kami": ["nenmatsu-naze"],
      "s02-kazoku/click:kami": ["nenmatsu-yaku"],
    },
  });
  expect(r.panels).toEqual([
    "listening-lines:nenmatsu-setsumei",
    "kurashi:nenmatsu-oshirase",
    "kurashi:nenmatsu-kazoku",
    "kurashi:nenmatsu-meisai",
    "kurashi:nenmatsu-gensen",
    "talk:nenmatsu-shitsumon",
    "certificate",
  ]);
  expect(r.tips).toEqual(["nenmatsu-kiroku", "nenmatsu-juminzei"]);
  expect(r.waits).toEqual(["click:kami", "click:kami", "click:kami", "click:kami"]);
  expect(r.todos).toEqual([["nenmatsu", true]]);
});

test("家族の 紙が 書けない 人も 先へ 進める。りささんに 声で 質問する", async ({ page }) => {
  const kazoku = await runKurashi(page, {
    id: "nenmatsu",
    from: "s02-kazoku",
    until: "s02-kazoku",
    rescue: ["nenmatsu-kazoku:kaku"],
  });
  expect(kazoku.panels).toContain("kurashi:nenmatsu-kazoku");
  const r = await runKurashi(page, {
    id: "nenmatsu",
    from: "s04-gensen",
    voice: { answers: ["お金は いつ もどりますか"], reply: "12月の 給料です" },
  });
  expect(r.panels).toContain("talk:nenmatsu-shitsumon");
});
