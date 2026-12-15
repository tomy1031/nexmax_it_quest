import { expect, test, type Page } from "@playwright/test";

/**
 * 単語 セットと 単語 テスト（docs/design/04_ことばと読む補助.md §12）。
 * ステージ選択の「単語 セット」→ 20語の 一覧 → 英語を かくす → 第2週 → 単語 テスト 1（10問）→ 点と ○× の 一覧。
 */

const gameKey = "nexmax-it-quest:game";
const settingsKey = "nexmax-it-quest:settings";

async function seed(page: Page) {
  await page.evaluate(
    ({ gameKey, settingsKey }) => {
      localStorage.clear();
      localStorage.setItem(
        gameKey,
        JSON.stringify({
          state: { profile: { name: "テスト", nickname: "テスト", hasPhoto: false }, words: {} },
          version: 6,
        }),
      );
      localStorage.setItem(
        settingsKey,
        JSON.stringify({
          state: { sound: false, furigana: true, quality: "low", textScale: 1 },
          version: 1,
        }),
      );
    },
    { gameKey, settingsKey },
  );
}

/** 今の 問題に 答える（right なら 正しい もの、ちがえば ほかの もの）。 */
async function answer(page: Page, right: boolean) {
  const q = page.getByTestId("wtest-q");
  const correct = await q.getAttribute("data-answer");
  const ids = await q
    .locator('[data-testid^="wtest-option-"]')
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-testid") ?? ""));
  const target = right
    ? `wtest-option-${correct}`
    : ids.find((id) => id !== `wtest-option-${correct}`)!;
  await q.getByTestId(target).click();
  await expect(page.getByTestId("wtest-verdict")).toHaveAttribute("data-ok", String(right));
  await page.getByTestId("wtest-next").click();
}

test("単語 セットの 一覧を 開いて、単語 テストを 受けると 点が 出る", async ({ page }) => {
  await page.goto("/");
  await seed(page);
  await page.goto("/stages?area=day1");
  await expect(page.getByTestId("stage-select-screen")).toBeVisible();

  // ステージ選択の 札から 開く
  await page.getByTestId("wset-open").click();
  const list = page.getByTestId("wset-list");
  await expect(list).toHaveAttribute("data-set", "w1");
  await expect(page.getByTestId("wset-words").locator("li")).toHaveCount(20);
  await expect(page.getByTestId("wset-word-jikoshokai")).toContainText("self-introduction");
  // 漢字の ことばは ふりがな付き（読み方の データから）
  await expect(page.getByTestId("wset-word-shain").locator("ruby rt").first()).toHaveText(
    "しゃいん",
  );
  await page.screenshot({ path: "e2e-screens/word-sets-01-list.png" });

  // 英語を かくす → 「？」を 押すと その ことばだけ 出る
  await page.getByTestId("wset-hide-en").click();
  await expect(page.getByTestId("wset-en-kaisha")).toHaveCount(0);
  await page.getByTestId("wset-reveal-kaisha").click();
  await expect(page.getByTestId("wset-en-kaisha")).toHaveText("company");
  await expect(page.getByTestId("wset-en-shain")).toHaveCount(0);
  await page.screenshot({ path: "e2e-screens/word-sets-02-hide-en.png" });

  // 第2週
  await page.getByTestId("wset-tab-w2").click();
  await expect(list).toHaveAttribute("data-set", "w2");
  await expect(page.getByTestId("wset-words").locator("li")).toHaveCount(20);
  await expect(page.getByTestId("wset-word-ticket")).toBeVisible();
  await expect(page.getByTestId("wset-word-tashikameru")).toBeVisible();
  await page.getByTestId("wset-tab-w1").click();
  await expect(list).toHaveAttribute("data-set", "w1");

  // 単語 テスト 1: 読み方 5問 → 意味 5問。半分 まちがえる → 50点「もう一度 覚えましょう」
  await page.getByTestId("wset-test-open").click();
  await expect(page.getByTestId("wtest")).toBeVisible();
  for (let i = 0; i < 10; i++) {
    const q = page.getByTestId("wtest-q");
    await expect(page.getByTestId("wtest-count")).toContainText(`${i + 1} / 10`);
    await expect(q).toHaveAttribute("data-type", i < 5 ? "read" : "mean");
    if (i === 0) {
      // 読み方の 問題は、答えるまで ふりがなを 出さない
      await expect(page.getByTestId("wtest-word").locator("ruby")).toHaveCount(0);
      await page.screenshot({ path: "e2e-screens/word-sets-03-read.png" });
    }
    if (i === 5) await page.screenshot({ path: "e2e-screens/word-sets-04-mean.png" });
    await answer(page, i % 2 === 0);
  }
  const result = page.getByTestId("wtest-result");
  await expect(result.locator("[data-score]")).toHaveAttribute("data-score", "50");
  await expect(result.locator("[data-score]")).toHaveAttribute("data-retry", "1");
  await expect(page.getByTestId("wtest-score")).toContainText("50");
  await expect(page.getByTestId("wtest-message")).toContainText("覚");
  await expect(page.getByTestId("wtest-check").locator("li")).toHaveCount(10);
  await expect(page.getByTestId("wtest-check").locator('li[data-ok="false"]')).toHaveCount(5);
  await page.screenshot({ path: "e2e-screens/word-sets-05-result-retry.png", fullPage: true });

  // 正解した ことばは ことばノートに ★、まちがえた ことばも ことばノートに 入る
  const words = await page.evaluate(
    (k) => JSON.parse(localStorage.getItem(k) ?? "{}").state.words as Record<string, unknown>,
    gameKey,
  );
  expect(Object.keys(words)).toHaveLength(10);

  // もう 一度 → 全部 正解 → 100点（はなまる）
  await page.getByTestId("wtest-again").click();
  for (let i = 0; i < 10; i++) await answer(page, true);
  await expect(result.locator("[data-score]")).toHaveAttribute("data-score", "100");
  await expect(result.locator("[data-score]")).toHaveAttribute("data-retry", "0");
  await page.screenshot({ path: "e2e-screens/word-sets-06-result-100.png" });

  // 一覧に もどると、前の 点が 出る
  await page.getByTestId("wtest-to-list").click();
  await expect(page.getByTestId("wset-last")).toContainText("100");

  // 印刷の 見た目（ボタンが 消え、題と 名前の 欄と ✓の 四角が 出る。2列）
  await page.setViewportSize({ width: 794, height: 1123 });
  await page.emulateMedia({ media: "print" });
  await expect(page.getByTestId("wset-test-open")).toBeHidden();
  await page.screenshot({ path: "e2e-screens/word-sets-07-print.png", fullPage: true });
  await page.pdf({ path: "e2e-screens/word-sets-07-print.pdf", format: "A4" });
});
