import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * ライブラリの ゲーム「ウォーターフォール クエスト」（docs/design/11_ネクストメイクライブラリ.md § ゲーム: ウォーターフォール クエスト）。
 * だれと 遊ぶか → 場面1の 会話 → 外れを 1つ（体力が 減る・解説が 出る）→ 当たり 2つで 場面2へ →
 * 端末の セーブを 最後の 場面に 書きかえて（セーブの 近道）つづきから → 最後の 場面を 片づけて 終わりの 画面。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

const SAVE_KEY = "nexmax-it-quest:library-quest";

/** 4択が 出るまで 章の 札と 会話を 進める。 */
async function toChoices(page: Page) {
  const option = page.locator('[data-quest="option"]').first();
  for (let i = 0; i < 40 && !(await option.isVisible()); i += 1) {
    await page.locator('[data-quest="next"]').first().click();
  }
  await expect(option).toBeVisible();
}

/** その 質の 札を 押して、解説を 確かめる。 */
async function pick(page: Page, type: "critical" | "hit" | "miss") {
  await page.locator(`[data-quest="option"][data-option-type="${type}"]`).first().click();
  await expect(page.locator(`[data-quest="explain"][data-option-type="${type}"]`)).toBeVisible();
}

/** 解説を 閉じる。 */
async function next(page: Page) {
  await page.locator('[data-quest="explain"] [data-quest="next"]').click();
}

/** 画面に 出て いる 字の うち、<ruby> の 外に ある 漢字（ふりがなの 付け忘れ）。 */
async function bareKanji(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const root = document.querySelector('[data-quest="shell"]');
    if (!root) return [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const out = new Set<string>();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!el || el.closest("ruby,style,option,select")) continue;
      if (el.closest('[aria-hidden="true"]')) continue;
      for (const ch of n.textContent ?? "") if (/[㐀-鿿々]/.test(ch)) out.add(ch);
    }
    return [...out];
  });
}

test("ウォーターフォール クエストを 場面2まで 遊び、セーブの 近道で 終わりの 画面まで 行く", async ({
  page,
}) => {
  test.setTimeout(3 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
    localStorage.removeItem("nexmax-it-quest:library-quest");
  });

  // ── だれと 遊ぶか ──
  await page.goto("/library/game/waterfall-quest");
  await expect(page.getByTestId("library-quest")).toBeVisible({ timeout: 60_000 });
  await page.locator('[data-quest="slot"]').first().selectOption("nexmax-ISTJ");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${SHOTS}/library-quest-1-setup.png` });
  expect(await bareKanji(page)).toEqual([]);
  await page.locator('[data-quest="start"]').click();

  // ── 場面1: 章の 札 → 会話 → 4択 ──
  await expect(page.locator('[data-quest="play"]')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/library-quest-2-card.png` });
  await toChoices(page);
  await expect(page.locator('[data-quest="phase-no"]')).toContainText("1/30");
  await page.screenshot({ path: `${SHOTS}/library-quest-3-choose.png` });
  expect(await bareKanji(page)).toEqual([]);

  // 外れ: 1人目の 体力が 減り、解説が 出る（進める ボタンは 解説の 中だけ）
  const hp = page.locator('[data-quest="hp"]').first();
  await expect(hp).toHaveText("HP 100");
  await pick(page, "miss");
  await expect(hp).not.toHaveText("HP 100");
  await expect(page.locator('[data-quest="option"]')).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/library-quest-4-miss.png` });
  expect(await bareKanji(page)).toEqual([]);
  await next(page);

  // 当たり（いちばん 良い 手 → 良い 手）で 場面クリア
  await pick(page, "critical");
  await page.screenshot({ path: `${SHOTS}/library-quest-5-critical.png` });
  await next(page);
  await pick(page, "hit");
  await next(page);
  await toChoices(page);
  await expect(page.locator('[data-quest="phase-no"]')).toContainText("2/30");

  // しらべる（工程の 図）
  await page.locator('[data-quest="process"]').click();
  await expect(page.locator('[data-quest="modal"]')).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/library-quest-6-process.png` });
  expect(await bareKanji(page)).toEqual([]);
  await page.locator('[data-quest="modal"] .qx-x').click();

  // せまい 画面でも 4択まで 見える
  await page.setViewportSize({ width: 820, height: 720 });
  await page.screenshot({ path: `${SHOTS}/library-quest-7-narrow.png`, fullPage: true });
  await page.setViewportSize({ width: 390, height: 800 });
  await page.screenshot({ path: `${SHOTS}/library-quest-7-phone.png` });
  await page.setViewportSize({ width: 1280, height: 720 });

  // ── セーブの 近道: 端末の セーブを 最後の 場面に 書きかえて 開き直す ──
  await page.evaluate((key) => {
    const file = JSON.parse(localStorage.getItem(key) ?? "{}");
    for (const slot of Object.keys(file.saves)) {
      Object.assign(file.saves[slot], {
        phaseIndex: 29,
        clearedPhases: 29,
        chosen: [],
        foundCritical: false,
        foundHit: false,
      });
    }
    localStorage.setItem(key, JSON.stringify(file));
  }, SAVE_KEY);
  await page.reload();
  await page.locator('[data-quest="slot"]').first().selectOption("nexmax-ISTJ");
  await page.locator('[data-quest="start"]').click();
  await expect(page.getByText("CONTINUE")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/library-quest-8-continue.png` });
  await page.locator('[data-quest="resume"]').click();
  await toChoices(page);
  await expect(page.locator('[data-quest="phase-no"]')).toContainText("30/30");
  await pick(page, "critical");
  await next(page);
  await pick(page, "hit");
  await next(page);

  // ── 終わりの 画面 ──
  await expect(page.locator('[data-quest="result"]')).toBeVisible();
  await expect(page.getByText("PROJECT CLEAR!")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/library-quest-9-clear.png` });
  expect(await bareKanji(page)).toEqual([]);

  // ライブラリに もどる
  await page.getByTestId("library-quest-back").click();
  await expect(page).toHaveURL(/\/library$/);

  expect(errors).toEqual([]);
});
