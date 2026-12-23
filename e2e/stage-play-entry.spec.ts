import { expect as baseExpect, test, type Page } from "@playwright/test";

// CI が 重いと、地球儀の 最初の 描画（読み込みの 画面が 消える まで）に 30秒を こえる ことが ある
// （ほかの 組の 3D の テストと 同時に 動く ため。2026-12-17 の CI で 2回）
const expect = baseExpect.configure({ timeout: 120_000 });

type Seed = {
  stages?: Record<string, { section?: string; cleared?: boolean; done?: string[] }>;
  openUntil?: Record<string, string>;
};

test.use({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });

// スクリーンショットの撮影は手動。CIはレンダラーの写真機能でなく導線を検証する。
async function capture(page: Page, name: string) {
  if (process.env.STAGE_ENTRY_SCREENSHOTS === "1") {
    await page.screenshot({ path: `e2e-screens/stage-entry-${name}-mobile.png` });
  }
}

async function setup(page: Page, { stages = {}, openUntil = {} }: Seed = {}) {
  await page.addInitScript(
    ({ stages, openUntil }) => {
      window.__fakeProgress = { rows: [], openUntil };
      sessionStorage.setItem("nexmax-it-quest:planet-help", "seen");
      if (sessionStorage.getItem("stage-play-entry-test")) return;
      sessionStorage.setItem("stage-play-entry-test", "1");
      localStorage.setItem(
        "nexmax-it-quest:game",
        JSON.stringify({
          version: 7,
          state: { profile: { name: "ソク ピセット", nickname: "ソク" }, stages },
        }),
      );
      localStorage.setItem(
        "nexmax-it-quest:settings",
        JSON.stringify({
          version: 1,
          state: { quality: "low", qualityChosen: true, sound: false, furigana: true },
        }),
      );
    },
    { stages, openUntil },
  );
}

const progress = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("nexmax-it-quest:game")!).state.stages);

test("はじめては 地図の 仕事から 直接 開く", async ({ page }) => {
  await setup(page);
  await page.goto("/stages");
  const start = page.getByTestId("next-stage-shortcut");
  await expect(start).toBeVisible();
  await expect(start).toHaveAttribute("data-stage", "stage1");
  await expect(start).toContainText("はじめる");
  expect((await start.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await start.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/stage\/stage1$/);
});

test("続きに 場面名が あり、復習は 別の ボタン", async ({ page }) => {
  await setup(page, { stages: { stage1: { section: "s04-crossing", done: ["s01-wake"] } } });
  await page.goto("/stages");
  const resume = page.getByTestId("next-stage-shortcut");
  await expect(resume).toHaveAttribute("data-section", "s04-crossing");
  await expect(page.getByTestId("next-stage-section")).toContainText("ボタン");
  await expect(page.getByTestId("next-stage-review")).toBeVisible();
  await capture(page, "map");
  await page.getByTestId("next-stage-review").click();
  await expect(page.getByTestId("scene-list")).toBeVisible();
  await page.goto("/stages");
  await resume.click();
  await expect(page).toHaveURL(/\/stage\/stage1\?from=s04-crossing$/);
});

test("はじめからの 取り消しは 保存を 変えず、確かめた ときだけ はじめから", async ({ page }) => {
  await setup(page, { stages: { stage1: { section: "s04-crossing", done: ["s01-wake"] } } });
  await page.goto("/stages?area=join");
  const restart = page.getByTestId("stage1-restart");
  const before = await progress(page);
  const resume = page.getByTestId("stage1-continue");
  await expect(resume).toHaveAttribute("data-resume-section", "s04-crossing");
  await expect(resume).toContainText("ボタン");
  await resume.scrollIntoViewIfNeeded();
  await capture(page, "detail");
  await restart.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId("stage1-restart-cancel")).toBeFocused();
  await capture(page, "restart");
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(restart).toBeFocused();
  expect(await progress(page)).toEqual(before);
  await restart.click();
  await page.getByTestId("stage1-restart-confirm").click();
  await expect(page).toHaveURL(/\/stage\/stage1$/);
  expect((await progress(page)).stage1.done).toEqual(before.stage1.done);
});

test("先生が 止めた 場面は 地図の 仕事に 出さない", async ({ page }) => {
  await setup(page, {
    stages: { stage1: { section: "s04-crossing" } },
    openUntil: { stage1: "s02-nmchat" },
  });
  await page.goto("/stages");
  await expect(page.getByTestId("osaka-planet-screen")).toBeVisible();
  await expect(page.getByTestId("next-stage-shortcut")).toHaveCount(0);
  await expect(page.getByTestId("area-tab-join")).toBeVisible();
});

test("上級も 保存した 場面から 続けられる", async ({ page }) => {
  await setup(page, {
    // 上級は 基本（ランチ）を クリアしてから 開く（2026-12-21 の 決定）
    stages: {
      stage1: { cleared: true },
      lunch: { cleared: true },
      "lunch-adv": { section: "s02-order" },
    },
  });
  await page.goto("/stages?area=join");
  await page.getByTestId("select-day-clock-step-lunch").click();
  const advanced = page.getByTestId("lunch-adv-start");
  await expect(advanced).toContainText("つづきから");
  await expect(advanced).toHaveAttribute("data-resume-section", "s02-order");
  await advanced.click();
  await expect(page).toHaveURL(/\/stage\/lunch-adv\?from=s02-order$/);
});
