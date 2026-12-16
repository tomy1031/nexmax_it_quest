import { expect, test, type Page } from "@playwright/test";
import { kanaToRomaji } from "./kana-romaji";
import { openGate } from "./wtest-gate";

/**
 * 単語 セットと 単語 テスト（docs/design/04_ことばと読む補助.md §12）。
 * ステージ選択の「単語 セット」→ 20語の 一覧 → 英語を かくす → 第2週 → 単語 テスト 1 → 点と ○× の 一覧。
 * 単語 テストは academy と 同じ 形: 1語ごとに 読みを ローマ字で 打つ（アプリが ひらがなに する）→ 意味を 4つから 選ぶ。
 */

const gameKey = "nexmax-it-quest:game";
const settingsKey = "nexmax-it-quest:settings";

async function seed(page: Page) {
  await page.addInitScript(
    ({ gameKey, settingsKey }) => {
      if (sessionStorage.getItem("word-fixture-seeded")) return;
      sessionStorage.setItem("word-fixture-seeded", "1");
      for (const key of Object.keys(localStorage))
        if (key.startsWith("nexmax-it-quest:")) localStorage.removeItem(key);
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

/** 読みを 打つ（ローマ字。PC では アプリが ひらがなに する）。 */
async function typeReading(page: Page, kana: string) {
  await expect(page.getByTestId("wtest-input")).toBeFocused();
  await page.keyboard.type(kanaToRomaji(kana));
  await expect(page.getByTestId("wtest-input")).toHaveValue(kana);
  await page.keyboard.press("Enter");
}

/** 意味を 選ぶ（right なら 正しい もの、ちがえば ほかの もの）。 */
async function chooseMeaning(page: Page, right: boolean) {
  const q = page.getByTestId("wtest-q");
  const word = await q.getAttribute("data-word");
  const ids = await q
    .locator('[data-testid^="wtest-option-"]')
    .evaluateAll((els) => els.map((e) => e.getAttribute("data-testid") ?? ""));
  expect(ids).toHaveLength(4);
  const target = right ? `wtest-option-${word}` : ids.find((id) => id !== `wtest-option-${word}`)!;
  await q.getByTestId(target).click();
  await expect(page.getByTestId("wtest-verdict")).toHaveAttribute("data-ok", String(right));
}

/** 1語に 答える（読みは 正しく 打つ。意味は meanRight しだい）。 */
async function answerWord(page: Page, meanRight: boolean) {
  const q = page.getByTestId("wtest-q");
  await expect(q).toHaveAttribute("data-phase", "reading");
  await typeReading(page, (await q.getAttribute("data-reading"))!);
  await expect(page.getByTestId("wtest-read-result")).toHaveAttribute("data-ok", "true");
  await chooseMeaning(page, meanRight);
  await page.getByTestId("wtest-next").click();
}

test("単語 セットの 一覧を 開いて、単語 テストを 受けると 点が 出る", async ({ page }) => {
  await seed(page);
  await page.goto("/");
  await page.goto("/stages?area=join");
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

  // 単語 テスト 1: 5語 × 読み → 意味。読みは 全部 当て、意味を 全部 外す → 50点「もう一度 覚えましょう」
  await page.getByTestId("wset-test-open").click();
  // 先生が 開いた 時だけ（番号を 入れる）。ちがう 番号では 始まらない
  await page.screenshot({ path: "e2e-screens/word-sets-02b-gate.png" });
  await openGate(page, "w1", true);
  await expect(page.getByTestId("wtest")).toBeVisible();
  for (let i = 0; i < 5; i++) {
    const q = page.getByTestId("wtest-q");
    await expect(page.getByTestId("wtest-count")).toContainText(`${i * 2 + 1} / 10`);
    await expect(q).toHaveAttribute("data-phase", "reading");
    // 読みの 段は ふりがなを 出さない
    await expect(page.getByTestId("wtest-word").locator("ruby")).toHaveCount(0);
    if (i === 0) {
      await page.screenshot({ path: "e2e-screens/word-sets-03-read.png" });
      // 外すと 欄が 空に なり、何度でも 打ち直せる（まだ 不正解には ならない）
      await page.keyboard.type("aaaa");
      await page.keyboard.press("Enter");
      await expect(page.getByTestId("wtest-read-help")).toHaveAttribute("data-miss", "1");
      await expect(page.getByTestId("wtest-input")).toHaveValue("");
      await expect(q).toHaveAttribute("data-phase", "reading");
      await typeReading(page, (await q.getAttribute("data-reading"))!);
      await expect(page.getByTestId("wtest-read-result")).toHaveAttribute("data-ok", "true");
      // 意味の 段では ふりがなが 付く
      await expect(page.getByTestId("wtest-word").locator("ruby").first()).toBeVisible();
      await expect(page.getByTestId("wtest-count")).toContainText("2 / 10");
      await page.screenshot({ path: "e2e-screens/word-sets-04-mean.png" });
      await chooseMeaning(page, false);
      await page.getByTestId("wtest-next").click();
      continue;
    }
    await answerWord(page, false);
  }
  const result = page.getByTestId("wtest-result");
  await expect(result.locator("[data-score]")).toHaveAttribute("data-score", "50");
  await expect(result.locator("[data-score]")).toHaveAttribute("data-retry", "1");
  await expect(result.locator("[data-score]")).toHaveAttribute("data-read", "5");
  await expect(result.locator("[data-score]")).toHaveAttribute("data-mean", "0");
  await expect(page.getByTestId("wtest-pass")).toContainText("❌");
  await expect(page.getByTestId("wtest-score")).toContainText("50");
  await expect(page.getByTestId("wtest-message")).toContainText("10");
  await expect(page.getByTestId("wtest-message")).toContainText("覚");
  await expect(page.getByTestId("wtest-check").locator("li")).toHaveCount(5);
  await expect(page.getByTestId("wtest-check").locator('li[data-mean-ok="false"]')).toHaveCount(5);
  await expect(page.getByTestId("wtest-check").locator('li[data-read-ok="true"]')).toHaveCount(5);
  await page.screenshot({ path: "e2e-screens/word-sets-05-result-retry.png", fullPage: true });

  // 意味を 外した ことばは ことばノートに 入る
  const words = await page.evaluate(
    (k) => JSON.parse(localStorage.getItem(k) ?? "{}").state.words as Record<string, unknown>,
    gameKey,
  );
  expect(Object.keys(words)).toHaveLength(5);

  // もう 一度 → 全部 正解 → 100点（はなまる）
  await page.getByTestId("wtest-again").click();
  for (let i = 0; i < 5; i++) await answerWord(page, true);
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

test("単語 テスト: 読みも 意味も 時間ぎれに なると、両方 不正解で 次へ 進む", async ({ page }) => {
  await page.clock.install();
  await seed(page);
  await page.goto("/");
  await page.goto("/words/w1/test");
  await openGate(page, "w1");
  const q = page.getByTestId("wtest-q");
  await expect(q).toHaveAttribute("data-phase", "reading");
  const reading = (await q.getAttribute("data-reading"))!;
  // 読みの 持ち時間（25秒）が すぎる → 正しい 読みを 出して 意味の 段へ
  await page.clock.runFor(26_000);
  await expect(q).toHaveAttribute("data-phase", "meaning");
  await expect(page.getByTestId("wtest-read-result")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("wtest-read-result")).toContainText(reading);
  // 意味の 持ち時間（18秒）が すぎる → 時間ぎれ
  await page.clock.runFor(19_000);
  await expect(q).toHaveAttribute("data-phase", "explain");
  await expect(page.getByTestId("wtest-verdict")).toHaveAttribute("data-ok", "false");
  await page.screenshot({ path: "e2e-screens/word-sets-08-timeup.png" });
  await page.getByTestId("wtest-next").click();
  await expect(page.getByTestId("wtest-count")).toContainText("3 / 10");
});
