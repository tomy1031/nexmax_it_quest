import { expect, test } from "@playwright/test";
import { playSeikatsu, quest, runLife, SHOTS, startStage } from "./life-common";

/** 経費の 精算（docs/design/25_生活のステージ2.md。content/stages/keihi.json）を 通す。 */

const SHINSEI = {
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
        ng: [{ nan: "仕事の ため" }],
        ok: SHINSEI,
      },
    },
    extra: {
      "click:rireki": ["word-rireki"],
    },
    lines: {
      "仕事で 乗った 電車だけ": "risa",
      "23日の 2つ": "slip",
      "よく 分かります": "ok",
    },
  });
  expect(r.panels).toEqual(["seikatsu:keihi:rireki", "seikatsu:keihi:shinsei", "certificate"]);
  expect(r.tips).toEqual(["keihi"]);
  expect(r.choices).toBe(0);
  expect(errors).toEqual([]);
});

test("申請書: 3回 書けない 人は、見本を 見て 進める", async ({ page }) => {
  await startStage(page, "/stage/keihi?fast=1&from=k03-kaku");
  await expect
    .poll(() => page.evaluate(() => Boolean((window as unknown as { __quest?: unknown }).__quest)))
    .toBe(true);
  await page.waitForTimeout(3000);
  await quest(page, "openPanel", "seikatsu", "keihi:shinsei");
  const ng = (n: number) => ({ nan: `仕事${n}` });
  await playSeikatsu(
    page,
    "keihi:shinsei",
    { kaku: { ng: [ng(1), ng(2), ng(3)], ok: "skip" } },
    (n) => page.screenshot({ path: `${SHOTS}/keihi-stuck-${n}.png` }),
  );
});
