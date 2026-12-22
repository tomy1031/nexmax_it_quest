import { expect, test, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * どの 画面の 文でも ことばを 押せる（docs/design/04_ことばと読む補助.md §16）。
 * 代表の 画面（メール・資料・チケット・選ぶ 問題・ライブラリの 読みもの・まんが）で、
 * 押す → カードが 出る → 閉じる → つづきが できる、を 見る。付けない 所には 無い ことも 見る。
 */
const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  scene: string | null;
  panel: { id: string } | null;
  line: { text: string } | null;
  verdict: { text: string } | null;
  choice: { prompt: string } | null;
  tip: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
};
const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, ...args: string[]) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (...x: string[]) => void> }).__quest[
        f as string
      ]!(...(a as string[])),
    [fn, args] as const,
  );

async function seed(page: Page) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { sound: false, furigana: true, quality: "low", textScale: 1 },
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
        version: 7,
      }),
    );
  });
}

async function openPanel(page: Page, stage: string, from: string, id: string, mode: string) {
  await page.goto(`/stage/${stage}?fast=1&from=${from}`);
  await page.waitForFunction(
    () =>
      Boolean(
        (window as unknown as { __quest?: { play: () => Play } }).__quest?.play().scene ?? null,
      ),
    null,
    { timeout: 90_000 },
  );
  // 場面の はじめの 予告が 出て いたら 閉じる
  await page.waitForTimeout(500);
  if ((await play(page)).wordPreview) await quest(page, "closeWords");
  await quest(page, "openPanel", id, mode);
  await expect.poll(async () => (await play(page)).panel?.id).toBe(id);
}

/** 箱の 中の 押せる ことばを 1つ 押して、カードを 見て 閉じる。 */
async function pressWord(page: Page, box: Locator, shot?: string) {
  const word = box.getByTestId("gloss-word").first();
  await expect(word).toBeVisible();
  const id = (await word.getAttribute("data-word"))!;
  await word.click();
  const card = page.getByTestId("word-card");
  await expect(card).toBeVisible();
  await expect(card).toHaveAttribute("data-word", id);
  await expect(card.getByTestId("word-easy")).toBeVisible();
  await expect(card.getByTestId("word-en")).toBeVisible();
  // いちばん 上に ある（カードの まん中を 押すと カードに 当たる）
  expect(
    await card.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }),
  ).toBe(true);
  if (shot) await page.screenshot({ path: `${SHOTS}/${shot}.png` });
  await page.getByTestId("word-card-close").click();
  await expect(card).toHaveCount(0);
  return id;
}

/** 押せる 物の 中に、押せる ことばが 入って いない。 */
const nested = (page: Page) =>
  page.evaluate(
    () =>
      Array.from(document.querySelectorAll("[data-testid='gloss-word']")).filter((x) =>
        x.parentElement!.closest("button, a, [role='button'], [role='option'], [role='radio']"),
      ).length,
  );

test("メール: ことばを 押しても 打った 文は 残り、キーは 下の 画面に とどかない", async ({
  page,
}) => {
  await seed(page);
  await openPanel(page, "mail", "s03-kaku", "mail", "aoba-nittei");
  const mail = page.getByTestId("mail");
  await expect(mail).toBeVisible();
  const input = mail.locator("[data-testid^='mail-input-']").first();
  await input.fill("はじめまして");
  await pressWord(page, mail, "gloss-mail");
  await expect(input).toHaveValue("はじめまして");
  // キーボード: Enter で 開く → カードの 中の ことばで 入れかわる → Esc で カードだけ 閉じる
  const word = mail.getByTestId("gloss-word").first();
  await word.focus();
  await page.keyboard.press("Enter");
  const card = page.getByTestId("word-card");
  await expect(card).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(card).toHaveCount(0);
  await expect(mail).toBeVisible();
  await expect(word).toBeFocused();
  await expect(input).toHaveValue("はじめまして");
  expect(await nested(page)).toBe(0);
});

test("資料と チケット: ことばを 押して、閉じて、つづきが できる", async ({ page }) => {
  await seed(page);
  await openPanel(page, "shiyosho", "s02-yomu", "shiryo", "pick,find:3-2,count:3-2");
  await pressWord(page, page.getByTestId("shiryo"), "gloss-shiryo");
  expect((await play(page)).panel?.id).toBe("shiryo");
  expect(await nested(page)).toBe(0);

  await openPanel(page, "ticket", "t02-yomu", "ticket", "yomu");
  const ticket = page.getByTestId("ticket");
  await pressWord(page, ticket, "gloss-ticket");
  expect((await play(page)).panel?.id).toBe("ticket");
  expect(await nested(page)).toBe(0);
});

test("選ぶ 問題: 箱の 中の ことばは 札で 見られて、答えには ならない", async ({ page }) => {
  await seed(page);
  await page.goto("/stage/mail?fast=1&from=s02-katachi");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  const chips = page.getByTestId("choice").getByTestId("gloss-chips");
  for (let i = 0; i < 160; i += 1) {
    const p = await play(page);
    if (p.choice && (await chips.isVisible())) break;
    if (p.wordPreview || p.wordCheck) await quest(page, "closeWords");
    else if (p.panel) await quest(page, "emit", `panel:${p.panel.id}:done`);
    else if (p.choice) await page.getByTestId("choice-option").first().click();
    else if (p.line || p.verdict || p.tip) await quest(page, "advance");
    await page.waitForTimeout(200);
  }
  await expect(chips).toBeVisible();
  const before = (await play(page)).choice!.prompt;
  const list = chips.locator("[data-testid^='gloss-chip-']");
  expect(await list.count()).toBeLessThanOrEqual(5);
  await page.screenshot({ path: `${SHOTS}/gloss-choice.png` });
  await list.first().click();
  await expect(page.getByTestId("word-card")).toBeVisible();
  await page.getByTestId("word-card-close").click();
  expect((await play(page)).choice?.prompt).toBe(before);
  expect((await play(page)).verdict).toBeNull();
  expect(await nested(page)).toBe(0);
});

test("ライブラリ: 読みものと まんがで 押せる。カードを 閉じても 先へ 進まない", async ({
  page,
}) => {
  await seed(page);
  await page.goto("/library/article/renraku_lecture");
  const article = page.getByTestId("article-view");
  await pressWord(page, article, "gloss-article");
  await expect(article).toBeVisible();
  expect(await nested(page)).toBe(0);

  await page.goto("/library/manga/kuuki_manga");
  const manga = page.getByTestId("manga-stage");
  await page.getByTestId("manga-camera").click();
  const word = manga.getByTestId("gloss-word").first();
  for (let i = 0; i < 60 && !(await word.isVisible()); i += 1) {
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(150);
  }
  const at = async () =>
    `${await manga.getAttribute("data-index")}:${await manga.getAttribute("data-beat")}`;
  // オートを 止めてから 見る（動いた 分を まちがえない）
  if ((await manga.getAttribute("data-playing")) === "1") await page.keyboard.press("Space");
  const before = await at();
  await word.click();
  await expect(page.getByTestId("word-card")).toBeVisible();
  // カードが 開いて いる 間は、→ でも めくれない
  await page.keyboard.press("ArrowRight");
  expect(await at()).toBe(before);
  await page.screenshot({ path: `${SHOTS}/gloss-manga.png` });
  await page.getByTestId("word-card-close").click();
  expect(await at()).toBe(before);
  await page.keyboard.press("ArrowRight");
  await expect.poll(at).not.toBe(before);
});

test("付けない 所: タイトル・設定・単語 テスト・先生の 画面には 出ない", async ({ page }) => {
  await seed(page);
  for (const path of ["/", "/settings", "/words/w1/test", "/admin"]) {
    await page.goto(path);
    await expect(page.locator("main").first()).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(page.getByTestId("gloss-word")).toHaveCount(0);
    await expect(page.getByTestId("gloss-chips")).toHaveCount(0);
  }
  // 同じ 単語 セットでも、覚える 画面では 出る（ことばの データが 届いて いる ことを 確かめる）
  await page.goto("/stages");
  await expect(page.locator("[data-gloss]").first()).toBeAttached();
});
