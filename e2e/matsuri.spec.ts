import { expect, test } from "@playwright/test";
import { runKurashi, type KurashiRun } from "./kurashi-common";

/**
 * 夏祭り（docs/design/13_週ごとの並び.md §19）。
 * 先輩の 話を 聞いて 打つ → 浴衣を 選ぶ → 屋台の 札で 1,000円の 買い物 → ヨーヨー → 盆踊り → 花火の 遠さ → 祭りの 話。
 * 1本目は キーの 無い 人（書いて 答える）で 最初から 修了証まで。3D の 物は 合図を 送らずに マウスで 押す。
 * 2本目は 声で 話す 場面だけ。1つの 場面だけ 見る とき: MATSURI_FROM=<場面> npx playwright test e2e/matsuri.spec.ts
 */
const only = process.env.MATSURI_FROM;
const write: KurashiRun["write"] = {
  "matsuri-hanashi": [
    "hello",
    "花火が 楽しかったです。",
    "水の 祭りが あります。",
    "船を 見ます。",
  ],
};
const real: KurashiRun["real"] = {
  "click:mise-2": [0, -0.85, 0],
  "click:yoyo-2": [0.1, -0.34, 0],
  "click:muki-2": [0, -0.5, 0],
};

test("夏祭りを 最初から 最後まで 通す（書いて 答える）", async ({ page }) => {
  const r = await runKurashi(page, { id: "matsuri", from: only, until: only, write, real });
  if (only) return;
  expect(r.panels).toEqual([
    "listening-lines:matsuri-sasoi",
    "kurashi:matsuri-yotei",
    "kurashi:matsuri-hanabi",
    "talk:matsuri-hanashi",
    "certificate",
  ]);
  expect(r.tips).toEqual([
    "yukata-eri",
    "matsuri-hajimari",
    "yoyo-kami",
    "bonodori-odoru",
    "hanabi-iro",
  ]);
  expect([...new Set(r.waits)]).toEqual([
    "click:hendy",
    "click:mise-2",
    "click:yoyo-2",
    "click:muki-2",
    "emote:raise",
    "emote:clap",
  ]);
  const saved = await page.evaluate(() => localStorage.getItem("nexmax-it-quest:game") ?? "");
  expect(JSON.parse(saved).state.stages.matsuri.cleared).toBe(true);
});

test("川の そばで 声で 話す", async ({ page }) => {
  test.skip(Boolean(only), "1つの 場面だけ 見る とき");
  const r = await runKurashi(page, {
    id: "matsuri",
    from: "s06-hanashi",
    until: "s06-hanashi",
    voice: {
      answers: ["花火が 楽しかったです", "水の 祭りが あります", "船を 見ます"],
      reply: "いいですね",
    },
  });
  expect(r.panels).toContain("talk:matsuri-hanashi");
});
