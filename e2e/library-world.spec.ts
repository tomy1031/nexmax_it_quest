import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * 3D の ネクストメイク ライブラリ（docs/design/11_ネクストメイクライブラリ.md §9「ゲームの中のゲーム」）。
 * 図書館を 歩く → ゲーム機を 押す → 前まで 歩いて カメラが 寄り、ゲーム機の わくの 中で ゲームが 動く → やめる。
 * 本を 押すと 引き出して まんがへ。ログインして いない ときは、図書館ごと 開かない。
 */
const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

async function seed(page: Page, login?: "in" | "out") {
  await page.addInitScript((login) => {
    if (login === "out") localStorage.removeItem("sb-localhost-auth-token");
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { sound: false, furigana: true, quality: "normal", textScale: 1, geminiKey: "" },
        version: 1,
      }),
    );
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
  }, login);
}

type Pos = { x: number; y: number } | null;

async function ready(page: Page) {
  await expect(page.getByTestId("library-world")).toBeVisible();
  await expect(page.getByTestId("loading-cover")).toHaveCount(0, { timeout: 90_000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1500);
}

/** 3D の 物を 本当に クリックする（画面の 位置は 開発の 道具 __library で 出す）。 */
async function click3d(page: Page, fn: string, id: string) {
  const pos = await page.evaluate(
    ([fn, id]) => {
      const lib = (window as unknown as Record<string, Record<string, (id: string) => Pos>>)
        .__library;
      return lib?.[fn!]?.(id!) ?? null;
    },
    [fn, id] as const,
  );
  expect(pos).not.toBeNull();
  await page.mouse.click(pos!.x, pos!.y);
}

test("図書館を 歩き、ゲーム機の 中で ゲームを 遊んで やめる・本を 開く", async ({ page }) => {
  test.setTimeout(6 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await seed(page);
  await page.goto("/library?from=/stages");
  await ready(page);
  await page.screenshot({ path: `${SHOTS}/library-world-1-room.png` });

  // ── 空気読みの ゲーム機 ──
  await click3d(page, "cabinet", "kuuki-yomi");
  await expect(page).toHaveURL(/\/library\/game\/kuuki-yomi$/, { timeout: 45_000 });
  const cabinet = page.getByTestId("game-cabinet");
  await expect(cabinet).toHaveAttribute("data-phase", "open");
  await expect(page.getByTestId("kuuki-loading")).toBeHidden({ timeout: 30_000 });
  await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe("IFRAME");
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/library-world-2-kuuki.png` });
  // ゲームの 絵（canvas）が わくの 中に ぜんぶ 入る
  const screen = await page.locator(".gc-game").boundingBox();
  expect(screen!.height).toBeGreaterThan(520);
  // Esc（遊んで いない ときは すぐ やめる。iframe の 中の Esc も 届く）
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/library$/);
  await expect(cabinet).toHaveCount(0);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/library-world-3-back.png` });

  // ── ウォーターフォール クエストの ゲーム機（4択まで わくの 中に 入る）──
  await click3d(page, "cabinet", "waterfall-quest");
  await expect(page).toHaveURL(/\/library\/game\/waterfall-quest$/, { timeout: 45_000 });
  await expect(cabinet).toHaveAttribute("data-phase", "open");
  await page.locator('[data-quest="slot"]').first().selectOption("nexmax-ISTJ");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${SHOTS}/library-world-4-quest-setup.png` });
  await page.locator('[data-quest="start"]').click();
  const option = page.locator('[data-quest="option"]').first();
  for (let i = 0; i < 40 && !(await option.isVisible()); i += 1)
    await page.locator('[data-quest="next"]').first().click();
  await expect(page.locator('[data-quest="option"]')).toHaveCount(4);
  const box = (await page.locator(".gc-game").boundingBox())!;
  for (const o of await page.locator('[data-quest="option"]').all()) {
    const b = (await o.boundingBox())!;
    expect(b.y + b.height).toBeLessThanOrEqual(box.y + box.height + 1);
  }
  await page.screenshot({ path: `${SHOTS}/library-world-5-quest-choose.png` });
  // 遊んで いる とちゅうの Esc は たしかめる
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("cabinet-confirm")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/library-world-6-confirm.png` });
  await page.getByTestId("cabinet-confirm-stay").click();
  await expect(page.getByTestId("cabinet-confirm")).toHaveCount(0);
  await page.getByTestId("library-quest-back").click();
  await expect(page).toHaveURL(/\/library$/);
  // ゲーム機の 札が クエストの 記録を 読む（場面 1）
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/library-world-7-record.png` });

  // ── 本を 押すと 引き出して まんがへ（入口から。まんがの たなが 見える 所に 立つ）──
  await page.goto("/library");
  await ready(page);
  await click3d(page, "book", "hajimari_manga");
  await expect(page).toHaveURL(/\/library\/manga\/hajimari_manga$/, { timeout: 45_000 });
  // まんがは アニメで 読む 見方で 開き、引き出した 本が そのまま 開く（§10）
  await expect(page.getByTestId("manga-stage")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("book-open")).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(450);
  await page.screenshot({ path: "e2e-screens/library-world-book-open.png" });

  // ── 出口（入口が ステージ選択なら ステージ選択へ）──
  await page.goto("/library");
  await ready(page);
  await page.getByTestId("library-world-exit").click();
  await expect(page).toHaveURL(/\/stages$/);
  expect(errors).toEqual([]);
});

test("ログインして いない ときは 図書館も ゲームも 開かず、タイトルへ もどる（ファイルを 直に 開いても）", async ({
  page,
}) => {
  await seed(page, "out");
  for (const path of [
    "/library",
    "/library/game/waterfall-quest",
    // ゲームの ファイルは、自分で /library へ もどし、そこから タイトルへ
    "/tools/kuuki-yomi/index.html",
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/^https?:\/\/[^/]+\/$/, { timeout: 30_000 });
    await expect(page.getByTestId("title-login")).toBeVisible();
    await expect(page.getByTestId("library-world")).toHaveCount(0);
  }
});

test("せまい 画面では わくを 細く して ゲームを 大きく 出す", async ({ page }) => {
  test.setTimeout(3 * 60 * 1000);
  await page.setViewportSize({ width: 700, height: 600 });
  await seed(page, "in");
  await page.goto("/library/game/waterfall-quest");
  await ready(page);
  await expect(page.getByTestId("game-cabinet")).toHaveAttribute("data-phase", "open");
  await expect(page.locator('[data-quest="slot"]').first()).toBeVisible();
  const box = (await page.locator(".gc-game").boundingBox())!;
  expect(box.width).toBeGreaterThan(660);
  await page.screenshot({ path: `${SHOTS}/library-world-9-narrow.png` });
});
