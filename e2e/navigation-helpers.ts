import { expect, type Page } from "@playwright/test";

export async function searchCommute(page: Page, query = "あわざ") {
  await expect(page.getByTestId("nav-result")).toHaveCount(0);
  await page.getByTestId("nav-destination").fill(query);
  await page.getByTestId("nav-place").click();
  await page.getByTestId("nav-directions").click();
  await expect(page.getByTestId("nav-result")).toHaveCount(0);
  await page.getByTestId("nav-train").click();
  await expect(page.getByTestId("nav-result")).toBeVisible();
}
