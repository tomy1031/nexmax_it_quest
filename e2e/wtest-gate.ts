import { expect, type Page } from "@playwright/test";
import { localDay, testCode } from "../src/lib/test-code";

/**
 * テストの 前に、先生が 言う 4けたの 番号を 入れる（docs/design/04_ことばと読む補助.md §13）。
 * miss なら はじめに ちがう 番号を 入れて、注意が 出る ことも 確かめる。
 */
export async function openGate(page: Page, testId: string, miss = false) {
  await expect(page.getByTestId("wtest-gate")).toBeVisible();
  const code = testCode(testId, localDay(new Date()));
  if (miss) {
    await page.getByTestId("wtest-gate-input").fill(code === "1234" ? "4321" : "1234");
    await page.getByTestId("wtest-gate-go").click();
    await expect(page.getByTestId("wtest-gate-miss")).toBeVisible();
    await expect(page.getByTestId("wtest-gate")).toBeVisible();
  }
  await page.getByTestId("wtest-gate-input").fill(code);
  await page.getByTestId("wtest-gate-go").click();
}
