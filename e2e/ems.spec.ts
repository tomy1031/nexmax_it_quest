import { expect, test } from "@playwright/test";
import { runKurashi } from "./kurashi-common";

/**
 * 日本の 生活「国際郵便」（docs/design/25_生活のステージ2.md §4）。
 * 1本目は キーの 無い 人（書いて 答える）で 最初から 修了証まで。2本目は 声で、郵便局の 窓口だけ。
 */
test("国際郵便を 最初から 最後まで 通す（書いて 答える）", async ({ page }) => {
  const r = await runKurashi(page, {
    id: "ems",
    write: { "ems-madoguchi": ["はこ", "Tシャツと ぬいぐるみです。", "船便で お願いします。"] },
    rescue: ["ems-card:card"],
    whys: { "click:door-out": ["ems-eigo", "ems-fune"] },
  });
  expect(r.panels).toEqual([
    "kurashi:ems-wakeru",
    "kurashi:ems-card",
    "kurashi:ems-naiyo",
    "listening-lines:ems-madoguchi",
    "kurashi:ems-nedan",
    "talk:ems-madoguchi",
    "kurashi:ems-oikake",
    "certificate",
  ]);
  expect(r.tips).toEqual(["ems-kikenbutsu", "ems-data"]);
  expect(r.waits).toEqual([
    "click:ems-box",
    "click:pc",
    "click:madoguchi-2",
    "click:door-out",
    "click:pc",
  ]);
  expect(r.verdicts.some((v) => v.startsWith("不正解。1番は"))).toBe(true);
  expect(r.todos).toEqual([["ems", true]]);
});

test("郵便局の 窓口を 声で 話す", async ({ page }) => {
  const r = await runKurashi(page, {
    id: "ems",
    from: "s03-madoguchi",
    until: "s03-madoguchi",
    voice: { answers: ["Tシャツと ぬいぐるみです", "EMSで お願いします"], reply: "はい" },
  });
  expect(r.panels).toContain("talk:ems-madoguchi");
});
