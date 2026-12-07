import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * ことばの 助け（docs/design/04_ことばと読む補助.md §3・§4）。
 * セリフの 中の 点線の ことばを 押す → カードが 出る（セリフは 進まない）→「もっと ヒント」で 1段ずつ
 * → とじる → メニューの ことばノートに 入って いる。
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

test("ことばを 押すと 助けが 1段ずつ 出て、ことばノートに 入る", async ({ page }) => {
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
  await expect(page.getByTestId("word-rung-1")).toBeVisible();
  await expect(page.getByTestId("word-rung-2")).toHaveCount(0);
  // セリフは 進んで いない・案内は 消えた
  expect((await play(page)).line?.text).toBe(lineBefore);
  await expect(page.getByTestId("word-help")).toHaveCount(0);

  for (const n of [2, 3, 4]) {
    await page.getByTestId("word-card-more").click();
    await expect(page.getByTestId(`word-rung-${n}`)).toBeVisible();
    if (n < 4) await expect(page.getByTestId(`word-rung-${n + 1}`)).toHaveCount(0);
  }
  await expect(page.getByTestId("word-card-more")).toHaveCount(0);
  await expect(page.getByTestId("word-card-last")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/words-card.png` });

  await page.getByTestId("word-card-close").click();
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
  await expect(page.getByTestId("wordbook-card").getByTestId("word-rung-4")).toBeVisible();

  const saved = await page.evaluate(
    (id) => JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state.words[id!],
    wordId,
  );
  expect(saved).toMatchObject({ level: 4, taps: 1 });

  expect(errors).toEqual([]);
});
