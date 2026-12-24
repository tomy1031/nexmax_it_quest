import { expect, test } from "@playwright/test";

test.use({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  reducedMotion: "reduce",
});

test("スマホの縦画面では、案内・模型・エリア一覧が重ならず、軽量画質でエリアに入れる", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: { profile: { name: "テスト", nickname: "テスト", hasPhoto: false } },
        version: 7,
      }),
    );
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { sound: false, furigana: true, quality: "low", qualityChosen: true },
        version: 1,
      }),
    );
  });
  await page.goto("/stages");
  const planet = page.getByTestId("osaka-planet-canvas");
  await expect(planet.locator("canvas")).toBeVisible();
  const areas = page.getByTestId(/^area-tab-/);
  await expect(areas).toHaveCount(14);
  await expect(page.getByTestId("daily-quiz-status")).toBeVisible();
  const [controls, world, dock] = await Promise.all([
    page.locator(".osaka-drag").boundingBox(),
    planet.boundingBox(),
    page.locator(".osaka-footer").boundingBox(),
  ]);
  expect(controls).not.toBeNull();
  expect(world).not.toBeNull();
  expect(dock).not.toBeNull();
  expect(world!.width).toBeGreaterThan(320);
  expect(world!.height).toBeGreaterThan(240);
  expect(world!.y).toBeGreaterThanOrEqual(controls!.y + controls!.height - 1);
  expect(world!.y + world!.height).toBeLessThanOrEqual(dock!.y + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.getByTestId("area-tab-join").tap();
  await page.getByTestId("area-tab-join").tap();
  await expect(page.getByTestId("stage-select-screen")).toBeVisible({ timeout: 18000 });
  expect(errors).toEqual([]);
});
