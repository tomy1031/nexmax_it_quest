import { expect, test } from "@playwright/test";

test("3つの新しい絵が地球儀とエリア札に出て、京都の選択を妨げない", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: { profile: { name: "テスト", nickname: "テスト", hasPhoto: false } },
        version: 6,
      }),
    );
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
  });
  await page.goto("/stages");
  const art = ["weekend2", "week3", "later"].map((id) =>
    page
      .getByTestId("area-tab-" + id)
      .locator("img")
      .first(),
  );
  for (const [image, file] of art.map(
    (image, index) => [image, ["kyoto", "care", "later"][index]!] as const,
  )) {
    await expect(image).toHaveAttribute("src", new RegExp("area-" + file + "[.]svg$"));
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(96);
  }

  for (const viewport of [
    { width: 1280, height: 720 },
    { width: 1024, height: 650 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(page.getByTestId("osaka-planet-screen")).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("globe-" + viewport.width + ".png") });
    await page.getByTestId("area-tab-weekend2").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("stage-select-screen")).toBeVisible();
    await expect(page.getByTestId("current-area-banner").locator("img")).toHaveAttribute(
      "src",
      /area-kyoto[.]svg$/,
    );
    await expect(page.getByTestId("area-tab-weekend2")).toHaveAttribute("aria-pressed", "true");
    await page.screenshot({ path: testInfo.outputPath("kyoto-" + viewport.width + ".png") });
    await page.getByTestId("back-to-areas").click();
  }
});
