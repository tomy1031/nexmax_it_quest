import { expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

/**
 * 1文ずつ 聞く 練習（docs/design/16_社長の話.md）を、どの 話でも 画面で 最後まで 進める 手順。
 * 入社式の 社長の 話は shacho-common.ts（くわしい 確かめ）。声は にせ（window.__fakeLive）。
 * どの 文も、打つ 前は 絵へ 進めない ことを 見る。1文目の 絵は わざと まちがえ、2文目は 50％を こえた ところで やめる。
 */
export async function playLines(
  page: Page,
  id: string,
  shot: (name: string) => Promise<unknown>,
): Promise<void> {
  const file = JSON.parse(readFileSync(`content/listenings/${id}.json`, "utf8")) as {
    script: { text: string }[];
    lines: { works: { action?: unknown }[] };
  };
  const send = async (text: string) => {
    await page.getByTestId("lines-input").fill(text);
    await page.getByTestId("lines-submit").click();
    await page.waitForTimeout(120);
  };
  await page.evaluate(() => {
    const w = window as unknown as { __fakeLive?: unknown };
    w.__fakeLive ??= { answers: [] };
  });
  await expect(page.getByTestId("lines-intro")).toBeVisible();
  await page.waitForTimeout(900);
  await shot("01-intro");
  await page.getByTestId("lines-start").click();
  for (const [i, { text }] of file.script.entries()) {
    await expect(page.getByTestId("lines-stage-hear")).toBeVisible();
    await expect(page.getByTestId(`lines-dot-${i}`)).toHaveAttribute("aria-current", "step");
    const toPicture = page.getByTestId("lines-to-picture");
    await expect(toPicture).toBeDisabled();
    if (i === 1) {
      for (const w of text.split(/[ 、。]+/u).filter(Boolean)) {
        if (await toPicture.isEnabled()) break;
        await send(w);
      }
      await shot("02-hear");
    } else {
      await send(text);
      await expect(page.getByTestId("lines-percent")).toHaveAttribute("data-value", "100");
    }
    await toPicture.click();
    await expect(page.getByTestId("lines-stage-picture")).toBeVisible();
    await expect(page.locator("[data-testid^=lines-picture-]")).toHaveCount(3);
    await page.waitForTimeout(250);
    await shot(`03-picture-${i}`);
    if (i === 0) {
      await page.locator("[data-testid^=lines-picture-]:not([data-correct])").first().click();
      await expect(page.getByTestId("work-ng")).toBeVisible();
    } else {
      await page.locator("[data-testid^=lines-picture-][data-correct]").click();
      await expect(page.getByTestId("work-ok")).toBeVisible();
    }
    await page.getByTestId("lines-next").click();
    if (file.lines.works[i]?.action) {
      await expect(page.getByTestId("lines-stage-action")).toBeVisible();
      await page.locator("button[data-testid^=lines-action-][data-correct]").click();
      await expect(page.getByTestId("work-ok")).toBeVisible();
      await shot(`04-action-${i}`);
      await page.getByTestId("lines-next").click();
    }
    await expect(page.getByTestId("lines-done")).toBeVisible();
    await page.getByTestId("lines-next-line").click();
  }
  await expect(page.getByTestId("lines-finish")).toBeVisible();
  await shot("05-finish");
  await page.getByTestId("lines-finish-close").click();
  await expect(page.getByTestId("lines-finish")).toHaveCount(0);
}
