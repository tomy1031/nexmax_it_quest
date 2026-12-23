import { expect, test } from "@playwright/test";
import { runLife, startStage, stuckTell, voiceTell } from "./life-common";

/**
 * 日本の 生活「部屋を 借りる」（docs/design/25_生活のステージ2.md）。
 * 1. キーが 無い 道: 不動産屋で 条件を 書く → 間取り図 3つ → 部屋の 説明を 聞いて 打つ → 部屋で 日当たり・コンセント・
 *    となりの 音を 見つける → はじめに 払う お金を 足す → 修了証。
 * 2. 声の 道（にせの 相手）と、3回 伝わらない ときに 見本を 見て 進める 道。
 */
test("部屋を 借りる ステージを 最初から 最後まで 通す（キーが 無い 人）", async ({ page }) => {
  test.setTimeout(33 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await startStage(page, "/stage/heya?fast=1");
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
      "click:fudosan-staff": ["word-fudosanya", "why-heya-hoken"],
      "click:heya-door": ["word-daidokoro", "why-heya-oto", "why-genkan"],
    },
    lines: {
      "3つの 部屋の 間取り図": "staff",
      "1K？ 1LDK？": "plans",
      "電気が なくても": "window",
      "ここに 1つ": "outlet",
      "テレビの 音": "wall",
      "夜は 静かだと": "room-staff",
      家賃だけでは: "okane",
    },
  });
  expect(r.panels).toEqual([
    "tsutaeru:heya-joken",
    "seikatsu:heya:madori",
    "listening-lines:heya-setsumei",
    "seikatsu:heya:okane",
    "certificate",
  ]);
  expect(r.tips).toEqual(["heya-hon", "madori", "shikikin", "reikin", "heya-sodan"]);
  expect(r.choices).toBe(2);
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
