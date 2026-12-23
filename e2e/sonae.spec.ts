import { expect, test } from "@playwright/test";
import { play, runLife, startStage, stuckTell, voiceTell } from "./life-common";
import { doSonae, SONAE_TELL } from "./sonae-common";

/**
 * 地震の ステージの 5場面目「家で そなえる」（docs/design/08_ランチと飲み会.md §5-6）。
 * 1本目は キーの 無い 人が 書いて 話す 道で 修了証まで。2本目は 声の 道と、3回 伝わらない ときの 見本。
 * 前の 4場面から 続けて 通すのは e2e/bosai.spec.ts。
 */
test("家で そなえる: 家具を 止めて、水を 数えて、夜の 停電で 使う", async ({ page }) => {
  test.setTimeout(20 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await startStage(page, "/stage/bosai?fast=1&from=s05-ie");
  await page.setViewportSize({ width: 1280, height: 720 });
  const r = await runLife(page, {
    id: "bosai",
    tell: SONAE_TELL,
    act: (w) => doSonae(page, w),
    lines: {
      "3つとも 倒れました": "taoreta",
      "2つ 使うと": "bou",
      "倒れません！": "tometa",
      "食べたら、また": "tabemono",
      停電です: "teiden",
      "割れた ガラス": "garasu",
      "倒れて いないから": "deguchi",
      "あなたの 本当": "asa",
    },
  });
  expect(r.panels).toEqual(["tsutaeru:sonae-ie", "certificate"]);
  expect(r.tips).toEqual(["sonae-kagu"]);
  expect(errors).toEqual([]);
});

test("自分の そなえ: 声で 言う・3回 伝わらない ときは 見本で 進める", async ({ page }) => {
  test.setTimeout(10 * 60 * 1000);
  await startStage(page, "/stage/bosai?fast=1&from=s05-ie");
  await page.setViewportSize({ width: 1280, height: 720 });
  await voiceTell(page, "sonae-ie", {
    ng: "みずを そなえます",
    ok: "みずを つくえの したに おきます きょう かいます",
  });
  await stuckTell(page, "sonae-ie", { nani: "はい", doko: "はい", itsu: "はい" });
  expect((await play(page)).panel).toBeNull();
});
