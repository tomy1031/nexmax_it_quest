import { expect, test, type Page } from "@playwright/test";

// --no-zygote を 付けて いた とき、CI で Google を やめた あとの 移動で ページが 止まり、22分 たって
// 時間切れに なった（2026-12-16・17 に 2回。URL も 空の まま）。原因の 見こみと して、ほかの テストと
// 同じ ブラウザの 起動に もどし、止まっても 1分で 分かる ように する。
test.use({
  storageState: { cookies: [], origins: [] },
});

async function prepareProfile(page: Page) {
  await page.addInitScript(() => {
    const key = "nexmax-it-quest:game";
    if (localStorage.getItem(key)) return;
    localStorage.setItem(
      key,
      JSON.stringify({
        state: { profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false } },
        version: 7,
      }),
    );
  });
}

test("a first-time student returns to the original stage and section after the two required fields", async ({
  page,
}) => {
  const target = "/stage/stage1?from=s14-reception";
  await page.goto(target);
  await expect(page).toHaveURL("/");
  await expect(page.getByTestId("world")).toHaveCount(0);
  // ログイン前の 人には、先生に 届く こと・ライブラリが ある ことを 見せない（tomy さん 2026-12-24）
  await expect(page.getByTestId("title-login")).toBeEnabled();
  await expect(page.getByTestId("title-login-notice")).toHaveCount(0);
  await expect(page.getByTestId("title-library")).toHaveCount(0);
  await page.screenshot({ path: "e2e-screens/title-before-login.png" });
  await page.getByTestId("title-login").click();
  await expect(page).toHaveURL("/settings?setup=1");
  await expect(page.getByTestId("settings-first-profile")).toBeVisible();
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  const next = page.getByTestId("settings-profile-done");
  await expect(next).toBeDisabled();
  await page.getByTestId("settings-name").fill("Sok");
  await page.getByTestId("settings-nickname").fill("ソク");
  await expect(next).toBeDisabled();
  await page.getByTestId("settings-name").fill("ソク ピセット");
  await expect(next).toBeEnabled();
  await next.click();
  await expect(page).toHaveURL(target);
});

test("canceling Google retains the word test on the next successful login", async ({ page }) => {
  await prepareProfile(page);
  await page.route(
    "**/_test-supabase/auth/v1/authorize?*",
    async (route) => {
      const to = new URL(new URL(route.request().url()).searchParams.get("redirect_to")!);
      to.hash = "error=access_denied";
      // 302 で「#」つきの 先へ 送ると、CI で ページが 止まる ことが あった（URL も 空の まま 22分）。
      // 小さな ページから 移る 形に して、ブラウザの 移動と 同じ 結果に する。
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: `<script>location.replace(${JSON.stringify(to.href)})</script>`,
      });
    },
    { times: 1 },
  );
  await page.goto("/words/w1/test");
  await page.getByTestId("title-login").click();
  await expect(page).toHaveURL("/?login=cancelled", { timeout: 60_000 });
  await expect(page.getByTestId("title-login-notice")).toContainText("やめました");
  await page.getByTestId("title-login").click();
  await expect(page).toHaveURL("/words/w1/test");
});

test("a temporary connection problem does not lose the learning link", async ({
  page,
  context,
  baseURL,
}) => {
  await prepareProfile(page);
  await context.addCookies([{ name: "fixture-auth-offline", value: "1", url: baseURL! }]);
  await page.goto("/words/w1/test");
  await expect(page.getByTestId("title-login-refresh")).toBeVisible();
  await context.clearCookies({ name: "fixture-auth-offline" });
  await page.getByTestId("title-login-refresh").click();
  await page.getByTestId("title-login").click();
  await expect(page).toHaveURL("/words/w1/test");
});

test("the whole library asks for login and returns to the requested book or game", async ({
  page,
}) => {
  await prepareProfile(page);
  await page.addInitScript(() =>
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { quality: "low", qualityChosen: true, sound: false },
        version: 1,
      }),
    ),
  );
  // 本だな・まんが・読みものも、ログインの 前は タイトルに もどる（tomy さん 2026-12-24）
  for (const path of [
    "/library",
    "/library/shelf",
    "/library/article/asakai_lecture",
    "/library/manga/hajimari_manga",
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL("/");
    await expect(page.getByTestId("title-login")).toBeVisible();
  }
  // ログインすると、開こうと した まんがに もどる
  await page.getByTestId("title-login").click();
  await expect(page).toHaveURL("/library/manga/hajimari_manga");
  await expect(page.getByTestId("title-login")).toHaveCount(0);
  // ゲームも 同じ（ログインを 切って、もう一度）
  await page.evaluate(() => localStorage.removeItem("sb-localhost-auth-token"));
  await page.goto("/library/game/kuuki-yomi");
  await expect(page).toHaveURL("/");
  await expect(page.getByTestId("kuuki-frame")).toHaveCount(0);
  await page.getByTestId("title-login").click();
  await expect(page).toHaveURL("/library/game/kuuki-yomi");
  await expect(page.getByTestId("kuuki-frame")).toBeVisible();
});

test("a teacher link waits for their verified role, without asking for the student profile", async ({
  page,
  context,
  baseURL,
}) => {
  await context.addCookies([{ name: "fixture-instructor", value: "1", url: baseURL! }]);
  let allowRole!: () => void;
  let roleRequested!: () => void;
  const wait = new Promise<void>((resolve) => {
    allowRole = resolve;
  });
  const requested = new Promise<void>((resolve) => {
    roleRequested = resolve;
  });
  await page.route("**/_test-supabase/rest/v1/profiles?select=is_admin*", async (route) => {
    roleRequested();
    await wait;
    await route.continue();
  });
  await page.goto("/admin/jiko");
  await page.getByTestId("admin-to-login").click();
  await page.getByTestId("title-login").click();
  await requested;
  await expect(page).toHaveURL(/\/settings(?:\?code=playwright-fixture)?$/);
  await expect(page.getByTestId("jiko-roster")).toHaveCount(0);
  await expect(page.getByTestId("settings-first-profile")).toHaveCount(0);
  allowRole();
  await expect(page).toHaveURL("/admin/jiko");
  await expect(page.getByTestId("jiko-roster")).toBeVisible();
});

test("a signed-in student cannot resume a teacher-only link", async ({ page }) => {
  await prepareProfile(page);
  await page.goto("/admin/jiko");
  await page.getByTestId("admin-to-login").click();
  await page.getByTestId("title-login").click();
  await expect(page).toHaveURL("/?login=teacher-denied");
  await expect(page.getByTestId("jiko-roster")).toHaveCount(0);
  await expect(page.getByTestId("title-locked")).toBeVisible();
});
