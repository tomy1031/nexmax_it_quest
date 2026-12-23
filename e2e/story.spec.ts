import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * オープニングの ストーリー（docs/design/18_オープニングのストーリー.md）。
 * タイトル → ストーリー → ムービー（とばす）→ 絵 8枚を 1枚ずつ 進める → 今日 する こと → タイトルに もどる。
 * 先生の リモコン（→／←）でも 進む・もどる こと、ムービーを もう一度 流して 最後の「ようこそ」まで 見られる ことも 確かめる。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

async function setup(page: Page) {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: {
          profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false },
          stages: {},
          words: {},
          whys: [],
          inventory: [],
          icocaBalance: 0,
          memo: "",
          tipsSeen: [],
          reportText: "",
        },
        version: 5,
      }),
    );
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { sound: false, furigana: true, quality: "low", textScale: 1 },
        version: 1,
      }),
    );
  });
  await page.goto("/");
}

test("ストーリー: ムービーを とばして 絵 8枚を 進める", async ({ page }) => {
  await setup(page);
  // タイトルの「ストーリー」から 開く
  await page.getByRole("button", { name: /ストーリー/ }).click();
  const screen = page.getByTestId("story-screen");
  await expect(screen).toHaveAttribute("data-page", "movie");
  await expect(page.getByTestId("story-movie")).toBeVisible();
  // 動画が 流れて いて、設定の「音」が 切なので、音を 出す ボタンが ある
  const video = page.getByTestId("story-movie-video");
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 20_000 })
    .toBeGreaterThan(0.3);
  expect(await video.evaluate((v: HTMLVideoElement) => v.muted)).toBe(true);
  await page.getByTestId("story-movie-sound").click();
  await expect(page.getByTestId("story-movie-sound")).toHaveCount(0);
  expect(await video.evaluate((v: HTMLVideoElement) => v.muted)).toBe(false);
  // 字幕は 動画の 時間に 合わせて 替わる（ふりがな つき）
  const caption = page.getByTestId("story-movie-caption");
  for (const [at, text] of [
    [37, "ネクストシティ"],
    [59.5, "聞"],
  ] as const) {
    await video.evaluate((v: HTMLVideoElement, sec) => {
      v.currentTime = sec;
    }, at);
    await expect(caption).toContainText(text);
    await expect(caption.locator("rt").first()).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/story-01-movie-${Math.floor(at)}.png` });
  }

  // とばす → 1枚目
  await page.getByTestId("story-movie-skip").click();
  await expect(page.getByTestId("story-movie")).toHaveCount(0);
  await expect(screen).toHaveAttribute("data-page", "1");
  await expect(page.getByTestId("story-text")).toContainText("ネクストシティ");
  await expect(page.getByTestId("story-count")).toHaveText("1 / 8");
  await expect(page.getByTestId("story-back")).toHaveCount(0);

  // 1枚ずつ 進める（本物の 絵が 無い 間は 仮の 絵が 出る）
  for (let n = 1; n <= 8; n += 1) {
    await expect(screen).toHaveAttribute("data-page", String(n));
    await expect(page.getByTestId("story-count")).toHaveText(`${n} / 8`);
    const img = page.getByTestId("story-picture").locator("img").last();
    await expect(img).toBeVisible();
    await expect
      .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0))
      .toBe(true);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${SHOTS}/story-p${n}.png` });
    await page.getByTestId("story-next").click();
  }

  // 8枚の あと: 今日 する こと
  await expect(screen).toHaveAttribute("data-page", "today");
  await expect(page.getByTestId("story-text")).toContainText("1日");
  await page.screenshot({ path: `${SHOTS}/story-today.png` });

  // 先生の リモコン: ← で もどる・→ で 進む
  await page.keyboard.press("ArrowLeft");
  await expect(screen).toHaveAttribute("data-page", "8");
  await page.keyboard.press("ArrowLeft");
  await expect(screen).toHaveAttribute("data-page", "7");
  await page.keyboard.press("ArrowRight");
  await expect(screen).toHaveAttribute("data-page", "8");
  await page.getByTestId("story-back").click();
  await expect(screen).toHaveAttribute("data-page", "7");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(screen).toHaveAttribute("data-page", "today");

  // タイトルに もどる
  await page.getByTestId("story-next").click();
  await expect(page).toHaveURL(/\/$/);
});

test("ストーリー: ムービーを 最後まで 見ると「ようこそ」と 世界の 名前が 出る", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/story");
  await page.getByTestId("story-movie-skip").click();
  await page.getByTestId("story-next").click();
  // 学生が あとで 見直す: 上の「ムービー」で もう一度
  await page.getByTestId("story-replay").click();
  await expect(page.getByTestId("story-movie")).toBeVisible();
  // 90秒 待たずに、おわりの 少し 前から 見る
  const video = page.getByTestId("story-movie-video");
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.duration), { timeout: 20_000 })
    .toBeGreaterThan(80);
  await video.evaluate((v: HTMLVideoElement) => {
    v.currentTime = v.duration - 2;
  });
  await expect(page.getByTestId("story-movie")).toHaveAttribute("data-ended", "true", {
    timeout: 20_000,
  });
  await expect(page.getByTestId("story-movie-welcome")).toBeVisible();
  const world = page.getByTestId("story-movie-world");
  await expect(world).toHaveAttribute("alt", /ネクストシティ/);
  await expect
    .poll(() => world.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0))
    .toBe(true);
  await expect(page.getByTestId("story-movie-skip")).toHaveCount(0);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/story-02-welcome.png` });
  await page.getByTestId("story-movie-next").click();
  await expect(page.getByTestId("story-screen")).toHaveAttribute("data-page", "2");
});
