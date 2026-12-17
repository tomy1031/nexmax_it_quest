import { expect, test } from "@playwright/test";

test("メニューの文法ノートで課・例文・比較用法を選べる", async ({ page }) => {
  test.setTimeout(180_000);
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
        state: { sound: false, furigana: true, quality: "low", wordHelpSeen: true },
        version: 1,
      }),
    );
  });
  await page.goto("/stage/stage1?fast=1&from=s13-awaza");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  await page.evaluate(() => {
    const q = (
      window as unknown as {
        __quest: { play(): { wordPreview: unknown; wordCheck: unknown }; closeWords(): void };
      }
    ).__quest;
    if (q.play().wordPreview || q.play().wordCheck) q.closeWords();
  });
  await page.getByTestId("hud-menu").click();
  await page.getByTestId("menu-words").click();
  await page.getByTestId("wordbook-tab-grammar").click();
  const book = page.getByTestId("grammar-book");
  const cards = book.locator("[data-match]");
  const exact = book.locator('[data-match="exact"]');
  const select = book.getByTestId("grammar-lesson");
  await expect(cards).toHaveCount(81);
  await expect(exact).toHaveCount(72);
  await expect(book.locator("ruby rt").first()).toBeAttached();
  await book.getByTestId("grammar-level-N3").click();
  await expect(cards).toHaveCount(2);
  await select.selectOption("first");
  await expect(cards).toHaveCount(36);
  await select.selectOption("second");
  await expect(cards).toHaveCount(36);
  await select.selectOption("26");
  await expect(exact).toHaveCount(2);
  await expect(book.getByTestId("grammar-card-te-itadakemasuka")).toHaveAttribute(
    "data-match",
    "related",
  );
  await expect(book.getByTestId("grammar-card-add-te-itadakemasenka")).toHaveAttribute(
    "data-lesson",
    "26",
  );
  await select.selectOption("48");
  await expect(exact).toHaveCount(0);
  await expect(cards).toHaveCount(1);
  await expect(cards).toHaveAttribute("data-match", "related");
  await select.selectOption("other");
  await expect(cards).toHaveCount(9);
  await expect(book.locator("[data-lesson]")).toHaveCount(0);
  await book.getByTestId("grammar-reset").click();
  await book.getByTestId("grammar-search").fill("〜そうです");
  await expect(book.getByTestId("grammar-card-souda-yousu")).toHaveAttribute("data-lesson", "43");
  await expect(book.getByTestId("grammar-card-add-hearsay")).toHaveAttribute("data-lesson", "47");
  await book.getByTestId("grammar-search").fill("zzzzzzzzz");
  await expect(cards).toHaveCount(0);
  await book.getByTestId("grammar-reset").click();
  await expect(cards).toHaveCount(81);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await book.getByTestId("grammar-toggle").click();
    await expect(book.getByTestId("grammar-level-N3")).toBeVisible();
    await select.selectOption(width === 390 ? "41" : "30");
    await expect(book.getByTestId("grammar-toggle")).toHaveAttribute("aria-expanded", "false");
    await expect(exact).toHaveCount(2);
    await expect
      .poll(() => book.evaluate((el) => el.scrollWidth - el.clientWidth))
      .toBeLessThanOrEqual(1);
  }
  await page.getByTestId("wordbook-tab-words").click();
  await expect(page.getByTestId("wordbook")).toBeVisible();
  await expect(book).not.toBeAttached();
});
