import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * ことばの 助け（docs/design/04_ことばと読む補助.md §3・§4）。
 * セリフの 中の 点線の ことばを 押す → カードが 出る（セリフは 進まない・絵と 意味が 全部 出る）
 * →「知らない」を 押す → メニューの ことばノートに 入って いる。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  line: { text: string } | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
};

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string) =>
  page.evaluate(
    (f) => (window as unknown as { __quest: Record<string, () => void> }).__quest[f]?.(),
    fn,
  );

test("ことばを 押すと 絵と 意味が 出て、ことばノートに 入る", async ({ page }) => {
  test.setTimeout(3 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    g.state.words = {};
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });

  await page.goto("/stage/stage1?fast=1&from=s13-awaza");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  // 押せる ことばの ある セリフまで 進める（予告・チェックが 出たら 閉じる）
  const glossWord = page.getByTestId("dialogue").getByTestId("gloss-word").first();
  for (let i = 0; i < 80; i += 1) {
    const p = await play(page);
    if (p.wordPreview || p.wordCheck) await quest(page, "closeWords");
    else if (p.line && (await glossWord.isVisible())) break;
    else if (p.line) await quest(page, "advance");
    await page.waitForTimeout(250);
  }
  await expect(glossWord).toBeVisible();
  const wordId = await glossWord.getAttribute("data-word");
  expect(wordId).toBeTruthy();
  const lineBefore = (await play(page)).line?.text;

  // はじめての ときは 案内が 出る
  await expect(page.getByTestId("word-help")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/words-help.png` });

  await glossWord.click();
  const card = page.getByTestId("word-card");
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute("data-word", wordId!);
  // 1回 押すだけで、読み方・やさしい 日本語・英語が 全部 出る
  await expect(page.getByTestId("word-reading")).toBeVisible();
  await expect(page.getByTestId("word-easy")).toBeVisible();
  await expect(page.getByTestId("word-en")).toBeVisible();
  // セリフは 進んで いない・案内は 消えた
  expect((await play(page)).line?.text).toBe(lineBefore);
  await expect(page.getByTestId("word-help")).toHaveCount(0);

  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/words-card.png` });

  // 「知らない」を 押すと、印が 付いて 閉じる
  await page.getByTestId("word-card-dontknow").click();
  await expect(card).toHaveCount(0);
  expect((await play(page)).line?.text).toBe(lineBefore);

  // ことばノート
  await page.getByTestId("hud-menu").click();
  await page.getByTestId("menu-words").click();
  await expect(page.getByTestId("wordbook")).toBeVisible();
  const row = page.getByTestId(`wordbook-row-${wordId}`);
  await expect(row).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/words-book.png` });
  await row.click();
  await expect(page.getByTestId("wordbook-card")).toBeVisible();
  await expect(page.getByTestId("wordbook-card").getByTestId("word-en")).toBeVisible();

  const saved = await page.evaluate(
    (id) => JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state.words[id!],
    wordId,
  );
  expect(saved).toMatchObject({ level: 4, taps: 1, know: false });

  expect(errors).toEqual([]);
});

test("ことばノートから ことば テストを して、正解に ★が 付く", async ({ page }) => {
  test.setTimeout(3 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { sound: false, furigana: true, quality: "low", wordHelpSeen: true },
        version: 1,
      }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    const at = new Date().toISOString();
    g.state.words = {
      teikiken: { level: 4, taps: 1, know: false, at },
      kaisatsu: { level: 1, taps: 1, at },
      shingo: { level: 1, taps: 1, know: true, at },
      renraku: { level: 1, taps: 1, at },
    };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });

  await page.goto("/stage/stage1?fast=1&from=s13-awaza");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  for (let i = 0; i < 20; i += 1) {
    const p = await play(page);
    if (p.wordPreview || p.wordCheck) await quest(page, "closeWords");
    else break;
    await page.waitForTimeout(250);
  }

  await page.getByTestId("hud-menu").click();
  await page.getByTestId("menu-words").click();
  // 「知らない」の 切りかえ
  await page.getByTestId("wordbook-filter-unknown").click();
  await expect(page.getByTestId("wordbook-row-teikiken")).toBeVisible();
  await expect(page.getByTestId("wordbook-row-kaisatsu")).toHaveCount(0);

  await page.getByTestId("wordbook-quiz").click();
  const quiz = page.getByTestId("word-quiz");
  // 1問目は わざと まちがえ、のこりは 正解する
  for (let n = 0; n < 4; n += 1) {
    await expect(quiz).toBeVisible();
    await expect(page.getByTestId("word-quiz-count")).toHaveText(`${n + 1} / 4`);
    const answer = (await quiz.getAttribute("data-answer"))!;
    if (n === 0) {
      const ids = await quiz
        .locator(`[data-testid^="word-quiz-option-"]`)
        .evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")!));
      await page.getByTestId(ids.find((id) => id !== `word-quiz-option-${answer}`)!).click();
      await expect(page.getByTestId("word-quiz-verdict")).toHaveAttribute("data-ok", "false");
      await page.screenshot({ path: `${SHOTS}/words-quiz.png` });
    } else {
      await page.getByTestId(`word-quiz-option-${answer}`).click();
      await expect(page.getByTestId("word-quiz-verdict")).toHaveAttribute("data-ok", "true");
    }
    await page.getByTestId("word-quiz-next").click();
  }
  await expect(page.getByTestId("word-quiz-result")).toBeVisible();
  await expect(page.getByTestId("word-quiz-missed").locator("li")).toHaveCount(1);
  await page.screenshot({ path: `${SHOTS}/words-quiz-result.png` });

  const stars = await page.evaluate(() => {
    const words = JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state.words;
    return Object.values(words as Record<string, { ok?: boolean }>).filter((w) => w.ok).length;
  });
  expect(stars).toBe(3);

  await page.getByTestId("word-quiz-close").click();
  await expect(page.getByTestId("wordbook-quiz")).toBeVisible();
  expect(errors).toEqual([]);
});

test("今日の ことば 5問: ステージ選択から 開いて、終えると つづけた 日数が 出る", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { sound: false, furigana: true, quality: "low", wordHelpSeen: true },
        version: 1,
      }),
    );
    if (localStorage.getItem("nexmax-it-quest:game")) return;
    const at = new Date().toISOString();
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const p = (n: number) => String(n).padStart(2, "0");
    const yesterday = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
    const words = Object.fromEntries(
      ["teikiken", "kaisatsu", "shingo", "renraku", "norikae", "kaigi"].map((id) => [
        id,
        { level: 1, taps: 1, at },
      ]),
    );
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: {
          profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false },
          words,
          daily: { last: yesterday, streak: 2 },
        },
        version: 5,
      }),
    );
  });

  await page.goto("/stages");
  const open = page.getByTestId("daily-quiz-open");
  await expect(open).toBeEnabled();
  await expect(open).toHaveAttribute("data-done", "0");
  await page.screenshot({ path: `${SHOTS}/daily-card.png` });
  await open.click();
  const quiz = page.getByTestId("word-quiz");
  for (let n = 0; n < 5; n += 1) {
    await expect(page.getByTestId("word-quiz-count")).toHaveText(`${n + 1} / 5`);
    const answer = (await quiz.getAttribute("data-answer"))!;
    await page.getByTestId(`word-quiz-option-${answer}`).click();
    await page.getByTestId("word-quiz-next").click();
  }
  await expect(page.getByTestId("word-quiz-result")).toBeVisible();
  await expect(page.getByTestId("daily-streak")).toContainText("3");
  await expect(page.getByTestId("word-quiz-again")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/daily-result.png` });
  await page.getByTestId("word-quiz-close").click();
  await expect(open).toHaveAttribute("data-done", "1");
  expect(errors).toEqual([]);
});
