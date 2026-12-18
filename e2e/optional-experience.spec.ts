import { expect, test, type Page } from "@playwright/test";

async function profile(page: Page) {
  await page.addInitScript(() => {
    if (!localStorage.getItem("nexmax-it-quest:game"))
      localStorage.setItem(
        "nexmax-it-quest:game",
        JSON.stringify({
          version: 7,
          state: { profile: { name: "テスト", nickname: "テスト", hasPhoto: false } },
        }),
      );
    if (!localStorage.getItem("nexmax-it-quest:settings"))
      localStorage.setItem(
        "nexmax-it-quest:settings",
        JSON.stringify({ version: 1, state: { sound: false, quality: "low" } }),
      );
  });
}

const progress = (page: Page, stage: string) =>
  page.evaluate(
    (id) => JSON.parse(localStorage.getItem("nexmax-it-quest:game")!).state.stages?.[id],
    stage,
  );

test("ランチは残り、ステージを出てもクリアにならず再訪できる", async ({ page }) => {
  await profile(page);
  await page.goto("/stage/lunch?fast=1");
  await expect.poll(async () => (await progress(page, "lunch"))?.section).toBeTruthy();
  const before = await progress(page, "lunch");
  await page.getByTestId("hud-menu").click();
  await page.getByTestId("skip-stage-experience").click();
  await expect(page).toHaveURL(/\/stages$/);
  const after = await progress(page, "lunch");
  expect(after.section).toBe(before.section);
  expect(after.cleared).toBeFalsy();
  await page.goto(`/stage/lunch?fast=1&from=${after.section}`);
  await expect(page.getByTestId("hud-menu")).toBeVisible();
  await expect.poll(async () => (await progress(page, "lunch"))?.section).toBe(after.section);
});

test("雨の道だけを体験内で飛ばし、連絡の場面から再開できる", async ({ page }) => {
  await profile(page);
  await page.goto("/stage/ame?fast=1");
  await expect.poll(async () => (await progress(page, "ame"))?.section).toBe("a01-kasa");
  await page.getByTestId("hud-menu").click();
  await page.getByTestId("skip-stage-experience").click();
  await expect(page).toHaveURL(/from=a03-delay/, { timeout: 30_000 });
  await expect.poll(async () => (await progress(page, "ame"))?.section).toBe("a03-delay");
  const after = await progress(page, "ame");
  expect(after.skippedExperiences).toEqual(["a01-kasa", "a02-street"]);
  expect(after.done ?? []).not.toContain("a01-kasa");
  expect(after.cleared).toBeFalsy();
  await page.reload();
  await expect.poll(async () => (await progress(page, "ame"))?.section).toBe("a03-delay");
  await page.getByTestId("hud-menu").click();
  await expect(page.getByTestId("skip-stage-experience")).toHaveCount(0);
});

test("講師が閉じている連絡の場面には体験スキップでも入れない", async ({ page }) => {
  await profile(page);
  await page.addInitScript(() => {
    Object.assign(window, { __fakeProgress: { rows: [], openUntil: { ame: "a01-kasa" } } });
  });
  await page.goto("/stage/ame?fast=1");
  await expect.poll(async () => (await progress(page, "ame"))?.section).toBe("a01-kasa");
  await page.getByTestId("hud-menu").click();
  await page.getByTestId("skip-stage-experience").click();
  await expect(page.getByTestId("menu").getByRole("status")).toContainText(/進.*めません/);
  await expect(page).not.toHaveURL(/from=a03-delay/);
  expect((await progress(page, "ame")).skippedExperiences).toBeUndefined();
});
