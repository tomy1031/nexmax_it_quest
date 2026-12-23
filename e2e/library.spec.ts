import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

/**
 * ネクストメイクライブラリ（docs/design/11_ネクストメイクライブラリ.md）。
 * タイトルから 開く（設定の 前でも 開ける）→ まんがを 最後まで めくる（読んだ の しるし）→ 読みものを 開く → もどる。
 * ステージ選択の 入口から 開いたら、もどると ステージ選択に 帰る。
 */
const SHOTS = "e2e-screens";
const INDEX = JSON.parse(
  readFileSync(new URL("../content/library/index.json", import.meta.url), "utf8"),
) as { manga: { id: string; panels: number }[]; articles: { id: string }[] };

async function seed(page: Page, ready: boolean) {
  await page.addInitScript((ready) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { sound: false, furigana: true, quality: "low", textScale: 1, geminiKey: "" },
        version: 1,
      }),
    );
    if (ready)
      localStorage.setItem(
        "nexmax-it-quest:game",
        JSON.stringify({
          state: {
            profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false },
            stages: {},
            words: {},
          },
          version: 5,
        }),
      );
  }, ready);
}

test("タイトルから ライブラリ → まんがを 最後まで → 読みもの → もどる", async ({ page }) => {
  await seed(page, false);
  await page.goto("/");
  // 設定が まだ でも 開ける
  await expect(page.getByTestId("title-locked")).toBeVisible();
  await page.getByTestId("title-library").click();
  await expect(page.getByTestId("library")).toBeVisible();
  await expect(page.getByTestId(`library-manga-${INDEX.manga[0]!.id}`)).toBeVisible();
  for (const a of INDEX.articles)
    await expect(page.getByTestId(`library-article-${a.id}`)).toHaveCount(1);
  await expect(page.getByTestId("library-game-kuuki-yomi")).toBeVisible();
  await expect(page.getByTestId("library-game-waterfall-quest")).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/library-01-shelf.png` });
  await page.screenshot({ path: `${SHOTS}/library-01b-shelf-full.png`, fullPage: false });
  await page.getByTestId("library").evaluate((el) => el.scrollTo({ top: 99999 }));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/library-02-shelf-bottom.png` });
  await page.getByTestId("library").evaluate((el) => el.scrollTo({ top: 0 }));

  // まんが（空気を 読む。ページの 絵）
  const manga = INDEX.manga.find((m) => m.id === "kuuki_manga") ?? INDEX.manga[0]!;
  await page.getByTestId(`library-manga-${manga.id}`).click();
  // はじめは アニメで 読む 見方。ここでは「ページ全体を 見る」に 切りかえて めくる（アニメは e2e/library-manga.spec.ts）
  await expect(page.getByTestId("manga-stage")).toBeVisible();
  await page.getByTestId("manga-mode-page").click();
  const reader = page.getByTestId("manga-reader");
  await expect(reader).toBeVisible();
  await expect(reader).toHaveAttribute("data-index", "0");
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/library-03-manga-first.png` });

  // キーで 1コマ、ボタンで 1コマ、矢印で もどる
  await page.keyboard.press("ArrowRight");
  await expect(reader).toHaveAttribute("data-index", "1");
  await page.getByTestId("manga-next").click();
  await expect(reader).toHaveAttribute("data-index", "2");
  await page.keyboard.press("ArrowLeft");
  await expect(reader).toHaveAttribute("data-index", "1");

  // 絵を 押すと 大きく なる
  await page.getByTestId("manga-image").click();
  await expect(page.getByTestId("library-zoom")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/library-04-manga-zoom.png` });
  await page.getByTestId("library-zoom-close").click();
  await expect(page.getByTestId("library-zoom")).toHaveCount(0);

  for (let i = 1; i < manga.panels - 1; i += 1) await page.getByTestId("manga-next").click();
  await expect(reader).toHaveAttribute("data-index", String(manga.panels - 1));
  await expect(page.getByTestId("manga-finish")).toBeVisible();
  await expect(page.getByTestId("manga-read-mark")).toBeVisible();
  await expect(page.getByTestId("manga-next")).toHaveCount(0);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/library-05-manga-finish.png` });

  await page.getByTestId("manga-finish-shelf").click();
  await expect(page.getByTestId(`library-read-manga-${manga.id}`)).toBeVisible();

  // 読みもの（連絡の しかた）
  const articleId =
    INDEX.articles.find((a) => a.id === "renraku_lecture")?.id ?? INDEX.articles[0]!.id;
  await page.getByTestId(`library-article-${articleId}`).click();
  const view = page.getByTestId("article-view");
  await expect(view).toHaveAttribute("data-article", articleId);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/library-06-article-top.png` });
  await view.evaluate((el) => el.scrollTo({ top: el.scrollHeight / 2 }));
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/library-07-article-middle.png` });
  await page.getByTestId("article-end").scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/library-08-article-end.png` });
  await page.getByTestId("article-back").click();
  await expect(page.getByTestId(`library-read-article-${articleId}`)).toBeVisible();

  // 記録は 端末に 残る（開き直しても しるしが ある）
  await page.reload();
  await expect(page.getByTestId(`library-read-manga-${manga.id}`)).toBeVisible();
  const saved = await page.evaluate(() => localStorage.getItem("nexmax-it-quest:library"));
  expect(saved).toContain(`manga:${manga.id}`);

  // もどる → タイトル
  await page.getByTestId("library-back").click();
  await expect(page.getByTestId("title-sub")).toBeVisible();
});

test("ステージ選択から 開くと、もどると ステージ選択に 帰る", async ({ page }) => {
  await seed(page, true);
  await page.goto("/stages");
  await page.getByTestId("select-library").click();
  await expect(page.getByTestId("library")).toBeVisible({ timeout: 15000 });
  await page.getByTestId("library-back").click();
  await expect(page).toHaveURL(/\/stages$/);
});

test("せまい 画面でも まんがと 読みものが 読める", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, false);
  await page.goto("/library");
  await expect(page.getByTestId("library")).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/library-09-narrow-shelf.png` });
  await page.goto("/library/manga/renraku_manga?view=page");
  await expect(page.getByTestId("manga-reader")).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/library-10-narrow-manga.png` });
  await page.goto("/library/article/soudan_lecture");
  await expect(page.getByTestId("article-view")).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/library-11-narrow-article.png` });
  // 無い 本は「見つかりません」
  await page.goto("/library/manga/nai");
  await expect(page.getByTestId("library-missing")).toBeVisible();
});

test("地球儀の 図書館の 建物の 札 → ライブラリ", async ({ page }) => {
  await seed(page, true);
  await page.goto("/stages");
  const pin = page.getByTestId("planet-library");
  await expect(pin).toBeVisible({ timeout: 90_000 });
  await expect(page.locator('[data-testid^="area-tab-"]')).toHaveCount(13);
  await page.screenshot({ path: `${SHOTS}/library-globe.png` });
  // 星は ゆれて いるので、場所を ねらわずに 押す
  await pin.dispatchEvent("click");
  await expect(page.getByTestId("library")).toBeVisible();
  await expect(page).toHaveURL(/\/library\?from=\/stages/);
});
