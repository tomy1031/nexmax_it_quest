import { kanaToRomaji } from "./kana-romaji";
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

/**
 * 読みを 打って 決める。打った 字が 入力欄に 入った ことを 見てから Enter を 押す
 * （見ないで 押すと、字が 入らなかった ときに「意味の 段に 進まない」と だけ 出て、理由が 分からない）。
 */
export async function typeReading(page: Page, kana: string) {
  const input = page.getByTestId("wtest-input");
  await expect(input).toBeFocused();
  await input.pressSequentially(kanaToRomaji(kana));
  await expect(input).toHaveValue(kana);
  await input.press("Enter");
}
