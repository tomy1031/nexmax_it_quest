import { expect, test } from "@playwright/test";
import { runLife, SHOTS, startStage, stuckTell, voiceTell } from "./life-common";

/**
 * 日本の 生活「部屋を 借りる」（docs/design/25_生活のステージ2.md）。
 * 1. キーが 無い 道: 不動産屋で 条件を 書く → 間取り図 3つから 気に なる 部屋（B）を 選んで 理由を 書く → 部屋で
 *    日当たり・コンセント・となりの 音を 見つける → 部屋を 決めて、その 部屋の はじめに 払う お金を 足す → 修了証。
 * 2. 声の 道（にせの 相手）と、3回 伝わらない ときに 見本を 見て 進める 道。
 */
test("部屋を 借りる ステージを 最初から 最後まで 通す（キーが 無い 人）", async ({ page }) => {
  test.setTimeout(33 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await startStage(page, "/stage/heya?fast=1");
  let asked = 0;
  const r = await runLife(page, {
    id: "heya",
    tell: {
      ng: {
        basho: "駅に 近い 部屋が いいです。",
        yachin: "安い 部屋が いいです。",
        hoshii: "静かな 部屋が いいです。",
      },
      ok: { yachin: "家賃は 5万円までです。" },
    },
    extra: {
      "click:fudosan-staff": ["word-fudosanya"],
      "click:heya-door": ["word-daidokoro", "why-heya-oto", "why-genkan"],
    },
    lines: {
      "3つの 部屋の 間取り図": "staff",
      "1K？ 1LDK？": "plans",
      "電気が なくても": "window",
      "ここに 1つ": "outlet",
      "テレビの 音": "wall",
      "夜は 静かだと": "room-staff",
      "いろいろな お金が": "okane",
      "いちばん 高いです": "riyuu-henji",
      "そうじを して": "souji",
    },
    // どうして その 部屋ですか（1回目は 日本語に なって いない 文 → もう 一度 聞かれる）
    panel: async (id, mode) => {
      if (id !== "hanasu") return false;
      expect(mode).toBe("heyariyuu");
      await expect(page.getByTestId("hanasu-ask")).toContainText("部屋");
      await page.screenshot({ path: `${SHOTS}/heya-hanasu-${asked}.png` });
      await page.getByTestId("hanasu-input").fill(["abc", "家賃が 安いからです。"][asked]!);
      asked += 1;
      await page.getByTestId("hanasu-send").click();
      await page.waitForTimeout(300);
      return true;
    },
  });
  expect(asked).toBe(2);
  expect(r.panels).toEqual([
    "tsutaeru:heya-joken",
    "seikatsu:heya:madori",
    "hanasu:heyariyuu",
    "hanasu:heyariyuu",
    "seikatsu:heya:okane-b",
    "certificate",
  ]);
  expect(r.tips).toEqual(["madori", "shikikin", "reikin"]);
  // 気に なる 部屋・音・決める 部屋・いくら 要るか・もう 一度 聞く 言葉（どれも 正しい 答えは 無い）
  expect(r.choices).toBe(5);
  expect(errors).toEqual([]);
});

test("部屋の 条件を 声で 言う・3回 伝わらない ときは 見本を 見て 進める", async ({ page }) => {
  await startStage(page, "/stage/heya?fast=1");
  await voiceTell(page, "heya-joken", {
    ng: "駅に近い部屋がいいです。",
    ok: "駅に近い部屋がいいです。家賃は6万円までです。明るい部屋がいいです。",
  });
  await stuckTell(page, "heya-joken", { basho: "はい", yachin: "はい", hoshii: "はい" });
});
