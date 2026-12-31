import { expect, test } from "@playwright/test";
import { play, runKurashi, type KurashiRun } from "./kurashi-common";

/**
 * はじめての 週末の 花見（docs/design/13_週ごとの並び.md §17）。
 * 先輩の 話を 聞く → 持ち物を チャットに 書く → 看板 → シートの 場所 → 桜の 下 → カンボジアの 話 → ごみを 持って 帰る。
 * 1本目と 2本目は キーの 無い 人（書いて 答える）で、シートの 場所まで → 桜の 下から 修了証まで。公園の 物は 合図を 送らずに マウスで 押す。
 * GitHub の 遅い 機械では 1本で 20分 ちかく かかる（2026-12-30）ので、最初から 最後までを 2つに 分けた。確かめる 中身は 分ける 前と 同じ。
 * 3本目は 声で、桜の 下で 話す 場面だけ。
 * 1つの 場面だけ 見る とき: HANAMI_FROM=s03-sakura npx playwright test e2e/hanami.spec.ts
 */
const only = process.env.HANAMI_FROM;
const write: KurashiRun["write"] = {
  "hanami-hanashi": [
    "hello",
    "花が とても きれいです。",
    "家族と お寺へ 行きます。",
    "夏の お祭りへ 行きたいです。",
  ],
};
const real: KurashiRun["real"] = {
  "click:kanban": [0, -1.1, 0],
  "click:gyo-2": [-0.7, 0, 0],
  "click:basho-3": [0, -0.65, 0],
  "click:shiito": [0, -0.65, 0],
  "click:hana-3": [0, 0.3, 0],
  "click:gomi-1": [0, -0.45, 0],
  "click:gomi-2": [0, -0.45, 0],
  "click:gomi-3": [0, -0.45, 0],
};

test("花見 前半: 先輩の 話から シートの 場所まで（書いて 答える）", async ({ page }) => {
  const r = await runKurashi(page, {
    id: "hanami",
    from: only,
    until: only ?? "s02-basho",
    write,
    real,
  });
  if (only) return;
  // 場所が 決まって、次の 場面に 入った
  expect((await play(page)).sectionId).toBe("s03-sakura");
  expect(r.panels).toEqual(["kurashi:hanami-buntan"]);
  expect(r.tips).toEqual(["hanami-mankai", "sakura-ne"]);
  expect(r.waits).toEqual(["click:hendy", "click:kanban", "click:gyo-2", "click:basho-3"]);
});

test("花見 後半: 桜の 下から 修了証まで（書いて 答える）", async ({ page }) => {
  test.skip(Boolean(only), "1つの 場面だけ 見る とき");
  const r = await runKurashi(page, { id: "hanami", from: "s03-sakura", write, real });
  expect(r.panels).toEqual(["talk:hanami-hanashi", "certificate"]);
  expect(r.tips).toEqual(["sakura-akai", "sakura-clone"]);
  expect(r.waits).toEqual([
    "click:shiito",
    "click:hana-3",
    "click:gomi-1",
    "click:gomi-2",
    "click:gomi-3",
    "click:shiito",
    "emote:bow",
  ]);
  const saved = await page.evaluate(() => localStorage.getItem("nexmax-it-quest:game") ?? "");
  expect(JSON.parse(saved).state.stages.hanami.cleared).toBe(true);
});

test("桜の 下で 声で 話す", async ({ page }) => {
  test.skip(Boolean(only), "1つの 場面だけ 見る とき");
  const r = await runKurashi(page, {
    id: "hanami",
    from: "s04-hanashi",
    until: "s04-hanashi",
    voice: {
      answers: ["花が とても きれいです", "家族と お寺へ 行きます", "お祭りへ 行きたいです"],
      reply: "いいですね",
    },
  });
  expect(r.panels).toContain("talk:hanami-hanashi");
});
