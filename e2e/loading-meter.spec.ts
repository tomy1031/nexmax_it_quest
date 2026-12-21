import { expect, test, type Page } from "@playwright/test";
import { enterPlanetArea, passWordPreview } from "./helpers";

test.describe.configure({ timeout: 120_000 });

async function profile(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: { profile: { name: "ソク ピセット", nickname: "ソク" } },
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
    sessionStorage.setItem("nexmax-it-quest:planet-help", "seen");
  });
}

// 時間に頼らず、実際のリクエストを保留して、応答の前・後を別々に確かめる。
async function hold(page: Page, pattern: string) {
  let release!: (abort: boolean) => void;
  const pending = new Promise<boolean>((resolve) => {
    release = resolve;
  });
  let begin!: () => void;
  const requested = new Promise<void>((resolve) => {
    begin = resolve;
  });
  await page.route(pattern, async (route) => {
    begin();
    if (await pending) await route.abort();
    else await route.continue();
  });
  return { requested, resume: () => release(false), fail: () => release(true) };
}

async function meter(page: Page) {
  const bar = page.getByTestId("loading-meter").filter({ visible: true }).first();
  await expect(bar).toBeVisible({ timeout: 20_000 });
  const rect = await bar.boundingBox();
  expect(rect!.width).toBeGreaterThan(50);
  expect(rect!.height).toBeGreaterThan(4);
  expect(rect!.x).toBeGreaterThanOrEqual(0);
  expect(rect!.x + rect!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  await expect(bar).toHaveAccessibleName("よみこんで います");
}

async function ready(page: Page) {
  await expect(page.getByTestId("loading-meter")).toHaveCount(0, { timeout: 60_000 });
}

test("起動・本人確認・ステージ選択の読み込みから地球儀の初回描画まで表示する", async ({ page }) => {
  await profile(page);
  const script = await hold(page, "**/src/main.tsx*");
  const visor = await hold(page, "**/img/ui/vr-visor-frame.webp");
  const auth = await hold(page, "**/_test-supabase/auth/v1/user*");
  const select = await hold(page, "**/src/app/StageSelect.tsx*");
  await page.goto("/stages", { waitUntil: "commit" });
  await Promise.all([script.requested, visor.requested]);
  // ゴーグルの絵がまだ届いていなくても、起動のメーターが見える。
  await meter(page);
  const visorResponse = page.waitForResponse("**/img/ui/vr-visor-frame.webp");
  visor.resume();
  expect((await visorResponse).ok()).toBe(true);
  script.resume();
  await auth.requested;
  await expect(page.getByTestId("loading-cover")).toBeVisible();
  await meter(page);
  await expect(page.getByTestId("next-stage-shortcut")).toHaveCount(0);
  auth.resume();
  await select.requested;
  await meter(page);
  await expect(page.getByTestId("loading-visor").filter({ visible: true })).toHaveCSS(
    "background-image",
    /vr-visor-frame\.webp/,
  );
  await expect(page.getByTestId("loading-meter").filter({ visible: true })).not.toHaveAttribute(
    "aria-valuenow",
  );
  // 3D の準備は、通信終了後と、同じ画面へ戻ったときにも発生する。
  await page.evaluate(() => {
    const observer = new MutationObserver(() => {
      const screen = document.querySelector('[data-testid="osaka-planet-screen"]');
      if (screen?.querySelector('[data-testid="loading-cover"] [role="progressbar"]')) {
        performance.mark("planet-pending");
        observer.disconnect();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
  if (process.env.LOADING_SHOTS) await page.screenshot({ path: "e2e-screens/loading-desktop.png" });
  select.resume();
  await expect(page.getByTestId("next-stage-shortcut")).toBeVisible({ timeout: 45_000 });
  await ready(page);
  expect(await page.evaluate(() => performance.getEntriesByName("planet-pending").length)).toBe(1);
  const area = await hold(page, "**/img/ui/bg-area-onboarding.webp");
  await enterPlanetArea(page, "join");
  await area.requested;
  await meter(page);
  area.fail();
  await ready(page);
  await page.getByTestId("back-to-areas").click();
  await expect(page.getByTestId("osaka-planet-screen")).toBeVisible();
  await ready(page);
});

test("縦画面でタイトルからステージ選択を経て仕事を開き、操作前にメーターが消える", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await profile(page);
  await page.goto("/");
  await page.getByTestId("title-start").click();
  await expect(page.getByTestId("next-stage-shortcut")).toBeVisible({ timeout: 45_000 });
  await ready(page);
  const stage = await hold(page, "**/src/app/StageScreen.tsx*");
  await page.getByTestId("next-stage-shortcut").click();
  await stage.requested;
  await meter(page);
  await expect(page.getByTestId("loading-visor").filter({ visible: true })).toHaveCSS(
    "background-image",
    /vr-visor-frame\.webp/,
  );
  await expect(page.locator(".loading-fill").first()).toHaveCSS("animation-name", "none");
  if (process.env.LOADING_SHOTS) await page.screenshot({ path: "e2e-screens/loading-mobile.png" });
  stage.resume();
  await expect(page.getByTestId("world")).toBeVisible({ timeout: 45_000 });
  await ready(page);
  // ステージ1 の 最初（前の 日の 夜）は、日付と 時間の 札の あとに 言葉の 予告が 出る
  await page.getByTestId("time-card-next").click({ timeout: 45_000 });
  await expect(page.getByTestId("word-preview-go")).toBeVisible({ timeout: 45_000 });
  await passWordPreview(page);
  await expect(page.getByTestId("word-preview")).toHaveCount(0);
});

test("先生が止めた場面ではメーターが「今日はここまで」をふさがない", async ({ page }) => {
  await profile(page);
  await page.addInitScript(() => {
    window.__fakeProgress = { rows: [], openUntil: { stage1: "s00-yoru" } };
  });
  await page.goto("/stage/stage1?from=s04-crossing");
  await expect(page.getByTestId("lock")).toBeVisible({ timeout: 45_000 });
  await ready(page);
  await page.getByTestId("lock-quit").click();
  await expect(page).toHaveURL(/\/stages$/);
});

for (const route of ["koe", "jiko"]) {
  test(`先生用の ${route} は権限確認中にメーターを示し、学生には許可しない`, async ({ page }) => {
    await profile(page);
    const roles = await hold(page, "**/_test-supabase/rest/v1/profiles?select=is_admin*");
    await page.goto(`/admin/${route}`, { waitUntil: "commit" });
    await roles.requested;
    await expect(page.getByTestId(`${route}-time`).getByTestId("loading-meter")).toBeVisible({
      timeout: 20_000,
    });
    await meter(page);
    await expect(page.getByTestId("admin-denied")).toHaveCount(0);
    roles.resume();
    await expect(page.getByTestId("admin-denied")).toBeVisible({ timeout: 20_000 });
    await ready(page);
  });
}

const OFFICE_MODEL = "**/models/jp/office/steel-desk.glb";
const OFFICE_START = "/stage/stage2?from=s01-tester-start";

function stagesProgress(page: Page) {
  return page.evaluate(() => {
    const game = localStorage.getItem("nexmax-it-quest:game");
    return game ? JSON.parse(game).state.stages : null;
  });
}

test("3Dの素材が二度読み込めなくても、同じ場面からやり直せる", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 620 });
  await profile(page);
  let requests = 0;
  await page.route(OFFICE_MODEL, async (route) => {
    if (++requests <= 2) await route.abort("failed");
    else await route.continue();
  });
  await page.goto(OFFICE_START);
  const error = page.getByTestId("scene-load-error");
  const retry = page.getByTestId("scene-load-retry");
  await expect(error).toBeVisible({ timeout: 45_000 });
  await expect(error).not.toContainText(/\.glb|https?:/);
  await expect(retry).toBeFocused();
  await ready(page);
  const progress = await stagesProgress(page);
  const url = page.url();
  await retry.press("Enter");
  await expect.poll(() => requests).toBe(2);
  await expect(error).toBeVisible({ timeout: 45_000 });
  await expect(retry).toBeFocused();
  await expect(page.getByTestId("scene-load-exit")).toBeVisible();
  await ready(page);
  if (process.env.LOADING_SHOTS)
    await page.screenshot({ path: "e2e-screens/loading-recovery.png" });
  const modelResponse = page.waitForResponse(OFFICE_MODEL);
  await retry.click();
  expect((await modelResponse).ok()).toBe(true);
  await expect(page.getByTestId("world")).toBeVisible({ timeout: 45_000 });
  await expect(error).toHaveCount(0);
  await ready(page);
  expect(requests).toBe(3);
  expect(page.url()).toBe(url);
  expect(await stagesProgress(page)).toEqual(progress);
});

test("3Dの素材を読み込めないときは、記録を残してステージを選び直せる", async ({ page }) => {
  await profile(page);
  await page.route(OFFICE_MODEL, (route) => route.abort("failed"));
  await page.goto(OFFICE_START);
  await expect(page.getByTestId("scene-load-error")).toBeVisible({ timeout: 45_000 });
  const progress = await stagesProgress(page);
  await page.getByTestId("scene-load-exit").click();
  await expect(page).toHaveURL(/\/stages$/);
  await expect(page.getByTestId("osaka-planet-screen")).toBeVisible({ timeout: 45_000 });
  await ready(page);
  expect(await stagesProgress(page)).toEqual(progress);
});
