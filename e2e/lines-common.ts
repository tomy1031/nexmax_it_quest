import { expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

/**
 * 1文ずつ 聞く 練習（panel listening-lines。docs/design/16_社長の話.md の 形）を 進める 手順。受託の 森本さんの 話・留守番電話で 使う。
 * 全部の 文で、聞こえた 言葉を キーボードで 入れてから 絵を 選ぶ。声は にせ（window.__fakeLive）。
 */
type Work = { action?: unknown };
interface Listening {
  script: { text: string }[];
  lines: { works: Work[] };
}
const read = (id: string) =>
  JSON.parse(readFileSync(`content/listenings/${id}.json`, "utf8")) as Listening;

export interface LinesOptions {
  /** 写真の 置き場所と 名前の 頭。 */
  shots: string;
  /** この 文は 50％を こえる ところまで だけ 書く。 */
  partial?: number[];
  wrongPicture?: number[];
  wrongAction?: number[];
}

export async function playLines(page: Page, id: string, o: LinesOptions): Promise<void> {
  const { script, lines } = read(id);
  await page.evaluate(() => {
    (window as unknown as { __fakeLive?: unknown }).__fakeLive = { answers: [] };
  });
  await expect(page.getByTestId("lines-intro")).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${o.shots}-01-intro.png` });
  await page.getByTestId("lines-start").click();
  const send = async (text: string) => {
    await page.getByTestId("lines-input").fill(text);
    await page.getByTestId("lines-submit").click();
    await page.waitForTimeout(120);
  };
  for (const [i, { text }] of script.entries()) {
    await expect(page.getByTestId("lines-stage-hear")).toBeVisible();
    await expect(page.getByTestId(`lines-dot-${i}`)).toHaveAttribute("aria-current", "step");
    // 書かないと 絵は 選べない（選ぶだけでは 進めない）
    await expect(page.getByTestId("lines-to-picture")).toBeDisabled();
    if (i === 0) {
      await send("りんご");
      await expect(page.getByTestId("lines-to-picture")).toBeDisabled();
    }
    if (o.partial?.includes(i)) {
      for (const w of text.split(/[\s、。]+/u).filter(Boolean)) {
        if (await page.getByTestId("lines-to-picture").isEnabled()) break;
        await send(w);
      }
      await page.screenshot({ path: `${o.shots}-02-half-${i}.png` });
    } else {
      await send(text);
      await expect(page.getByTestId("lines-percent")).toHaveAttribute("data-value", "100");
      if (i === 0) await page.screenshot({ path: `${o.shots}-02-hear.png` });
    }
    await page.getByTestId("lines-to-picture").click();
    await expect(page.locator("[data-testid^=lines-picture-]")).toHaveCount(3);
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${o.shots}-03-picture-${i}.png` });
    const wrongPic = o.wrongPicture?.includes(i);
    await page
      .locator(
        `[data-testid^=lines-picture-]${wrongPic ? ":not([data-correct])" : "[data-correct]"}`,
      )
      .first()
      .click();
    await expect(page.getByTestId(wrongPic ? "work-ng" : "work-ok")).toBeVisible();
    await page.getByTestId("lines-next").click();
    if (lines.works[i]!.action) {
      await expect(page.getByTestId("lines-stage-action")).toBeVisible();
      const wrong = o.wrongAction?.includes(i);
      await page
        .locator(
          `button[data-testid^=lines-action-]${wrong ? ":not([data-correct])" : "[data-correct]"}`,
        )
        .first()
        .click();
      await expect(page.getByTestId(wrong ? "work-ng" : "work-ok")).toBeVisible();
      await page.screenshot({ path: `${o.shots}-04-action-${i}.png` });
      await page.getByTestId("lines-next").click();
    }
    await expect(page.getByTestId("lines-done")).toBeVisible();
    await page.getByTestId("lines-next-line").click();
  }
  await expect(page.getByTestId("lines-finish")).toBeVisible();
  await page.screenshot({ path: `${o.shots}-05-finish.png` });
  await page.getByTestId("lines-finish-close").click();
  await expect(page.getByTestId("lines-finish")).toHaveCount(0);
  // にせの 声を 残さない（あとの「伝える」が、キーの ない 人の 道を 通る ように）
  await page.evaluate(() => {
    delete (window as unknown as { __fakeLive?: unknown }).__fakeLive;
  });
}
