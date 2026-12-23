import { expect, test } from "@playwright/test";

/** タイトルの「クレジット」から、OtoLogic（CC BY 4.0）の 表示が 見られる（tomy さん 2026-12-22）。 */
test("タイトルの クレジットを 開いて 閉じる", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("title-credits").click();
  const dialog = page.getByTestId("credits-dialog");
  await expect(dialog.getByRole("link", { name: "OtoLogic" })).toHaveAttribute(
    "href",
    "https://otologic.jp",
  );
  await expect(dialog).toContainText("CC BY 4.0");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});
