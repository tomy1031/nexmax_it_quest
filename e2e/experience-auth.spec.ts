import { expect, test, type Page } from "@playwright/test";
import { fixtureSession } from "../scripts/playwright_auth_fixture.mjs";

test.use({ storageState: { cookies: [], origins: [] } });

async function prepare(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: { profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false } },
        version: 7,
      }),
    );
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { quality: "low", qualityChosen: true, sound: false },
        version: 1,
      }),
    );
  });
}

test("ログイン前の直リンクは体験を開かず、案内や単語一覧は見られる", async ({ page }) => {
  await prepare(page);
  for (const path of [
    "/dive",
    "/stages",
    "/stage/stage1?fast=1",
    "/words/w1/test",
    // ライブラリは、本も ゲームも ログインした 人だけ（tomy さん 2026-12-24）
    "/library",
    "/library/shelf",
    "/library/article/asakai_lecture",
    "/library/game/waterfall-quest",
    "/library/game/kuuki-yomi",
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL("/");
    await expect(page.getByTestId("title-login")).toBeEnabled();
    await expect(page.getByTestId("world")).toHaveCount(0);
    await expect(page.getByTestId("library-world")).toHaveCount(0);
    await expect(page.locator('[data-quest="slot"]')).toHaveCount(0);
    await expect(page.getByTestId("kuuki-frame")).toHaveCount(0);
  }
  await page.goto("/words/w1");
  await expect(page).toHaveURL("/words/w1");
  await page.goto("/story");
  await expect(page.getByTestId("story-screen")).toBeVisible();
});

test("未確認の保存やサーバー停止時に、直リンクから体験を開かない", async ({ page, context }) => {
  await prepare(page);
  await page.addInitScript(
    (stored) => {
      localStorage.setItem("sb-localhost-auth-token", JSON.stringify(stored));
    },
    { ...fixtureSession, access_token: "not-a-real-session" },
  );
  await page.goto("/stage/stage1");
  await expect(page).toHaveURL("/");
  await expect(page.getByTestId("title-login")).toBeEnabled();
  await context.addCookies([
    {
      name: "fixture-auth-offline",
      value: "1",
      url: process.env.PLAYWRIGHT_TEST_BASE_URL ?? new URL(page.url()).origin,
    },
  ]);
  await page.goto("/words/w1/test");
  await expect(page).toHaveURL("/");
  await expect(page.getByTestId("title-login-refresh")).toBeVisible();
  await expect(page.getByTestId("world")).toHaveCount(0);
});

test("Googleの模擬応答で本人を確認し、ログアウトでテストの入口を再び閉じる", async ({ page }) => {
  await prepare(page);
  await page.goto("/");
  await page.getByTestId("title-login").click();
  await expect(page.getByTestId("title-start")).toBeEnabled();
  await page.goto("/words/w1/test");
  await expect(page).toHaveURL("/words/w1/test");
  await expect(page.locator("main")).toBeVisible();
  await page.goto("/settings");
  await page.getByTestId("settings-logout").click();
  await expect(page.getByTestId("settings-logout")).toHaveCount(0);
  await page.goto("/words/w1/test");
  await expect(page).toHaveURL("/");
  await expect(page.getByTestId("title-login")).toBeEnabled();
});
