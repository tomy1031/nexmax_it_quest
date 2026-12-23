import { expect, test } from "@playwright/test";
import { playSeikatsu, quest, runLife, SHOTS, startStage } from "./life-common";

/** 経費の 精算（docs/design/25_生活のステージ2.md。content/stages/keihi.json）を 通す。 */

const SHINSEI = {
  iki: "Aobaの 店",
  kukan: "阿波座から 大阪港まで",
  kingaku: "４８０円",
  nan: "採用ページの デザインを 見せて、話す ため",
};

test("経費の 精算を 最初から 最後まで（キーが 無い 人の 道・1回ずつ まちがえる）", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await startStage(page, "/stage/keihi?fast=1");
  const r = await runLife(page, {
    id: "keihi",
    forms: {
      kaku: {
        ng: [{ iki: "Aobaの 店", kukan: "阿波座", kingaku: "240円", nan: "仕事の ため" }],
        ok: SHINSEI,
      },
      naosu: {
        ng: [{ hi: "4月23日", hitokoto: "お願いします" }],
        ok: { hi: "4月22日", hitokoto: "すみません、日を 直しました。お願いします。" },
      },
    },
    extra: {
      "click:rireki": ["why-ryoshusho-densha", "word-rireki"],
      "click:modori": ["why-ryoshusho-7nen"],
    },
    lines: {
      "ゆっくり 説明": "risa",
      "22日の 2つ": "slip",
      戻しますね: "modoshi",
      "日付も 金額も": "ok",
    },
  });
  expect(r.panels).toEqual([
    "listening-lines:keihi-dashikata",
    "seikatsu:keihi:rireki",
    "seikatsu:keihi:shinsei",
    "seikatsu:keihi:modori",
    "certificate",
  ]);
  expect(r.tips).toEqual(["keihi", "ryoshusho-kaisha", "ic-rireki"]);
  expect(r.choices).toBe(1);
  expect(errors).toEqual([]);
});

test("申請書: 3回 書けない 人は、見本を 見て 進める", async ({ page }) => {
  await startStage(page, "/stage/keihi?fast=1&from=k03-kaku");
  await expect
    .poll(() => page.evaluate(() => Boolean((window as unknown as { __quest?: unknown }).__quest)))
    .toBe(true);
  await page.waitForTimeout(3000);
  await quest(page, "openPanel", "seikatsu", "keihi:shinsei");
  const ng = (n: number) => ({ iki: "店", kukan: "駅", kingaku: String(n), nan: "仕事" });
  await playSeikatsu(
    page,
    "keihi:shinsei",
    { kaku: { ng: [ng(1), ng(2), ng(3)], ok: "skip" } },
    (n) => page.screenshot({ path: `${SHOTS}/keihi-stuck-${n}.png` }),
  );
});
