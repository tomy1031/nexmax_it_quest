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

test("点線の ことばの 案内は、予告の カードを 押した あとの はじめの セリフで 1回だけ 出る", async ({
  page,
}) => {
  test.setTimeout(3 * 60 * 1000);
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: { profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false } },
        version: 3,
      }),
    );
  });
  await page.goto("/stage/stage1?fast=1&from=s00-yoru");
  // 日付と 時間の 札
  await page.getByTestId("time-card-next").click({ timeout: 60_000 });
  // 学生と 同じ ように、予告の カードを 1まいずつ 押して 印を 付ける
  const preview = page.getByTestId("word-preview");
  await expect(preview).toBeVisible({ timeout: 60_000 });
  const cards = preview.locator('[data-testid^="word-preview-card-"]');
  for (let i = 0; i < (await cards.count()); i += 1) {
    await cards.nth(i).click();
    await page.getByTestId("word-card-know").click();
    await expect(page.getByTestId("word-card")).toHaveCount(0);
  }
  await page.getByTestId("word-preview-go").click();
  await expect(preview).toHaveCount(0);

  const help = page.getByTestId("word-help");
  const words = page.getByTestId("dialogue").getByTestId("gloss-word");
  await expect(words.first()).toBeVisible({ timeout: 20_000 });
  await expect(help).toBeVisible();
  // つぎの セリフからは 出ない
  let more = 0;
  for (let i = 0; i < 12 && more < 2; i += 1) {
    const before = (await play(page)).line?.text;
    await quest(page, "advance");
    await expect.poll(async () => (await play(page)).line?.text).not.toBe(before);
    await expect(help).toHaveCount(0);
    if ((await play(page)).line && (await words.count()) > 0) more += 1;
  }
  expect(more).toBe(2);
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
  // にせの DB（学生の 答えの 記録が ここに 足される）
  await page.addInitScript(() => {
    (window as unknown as { __fakeProgress: unknown }).__fakeProgress = { rows: [] } as never;
  });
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
    // 音を 消して いる ときは、聞く 問題は 読む 問題に 置きかわる（D2）
    await expect(quiz).not.toHaveAttribute("data-type", "listen");
    await expect(page.getByTestId("word-quiz-listen")).toHaveCount(0);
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
  // 答えの 記録: 5問が「word」で 1行ずつ、置き場は「words / daily」。重なって いない
  await page.waitForTimeout(11000);
  const answers = await page.evaluate(
    () =>
      (
        window as unknown as {
          __fakeProgress?: {
            answers?: {
              kind: string;
              item_id: string;
              stage_id: string;
              section_id: string;
              result: string;
              try: number;
            }[];
          };
        }
      ).__fakeProgress?.answers ?? [],
  );
  expect(answers.filter((a) => a.kind === "word")).toHaveLength(5);
  expect(answers.every((a) => a.stage_id === "words" && a.section_id === "daily")).toBe(true);
  expect(answers.every((a) => /^word:[a-z0-9-]+$/.test(a.item_id) && a.result === "ok")).toBe(true);
  expect(new Set(answers.map((a) => a.item_id)).size).toBe(5);
  expect(errors).toEqual([]);
});

/** 今日から n日 前の 日付（YYYY-MM-DD。テストと ブラウザは 同じ 機械なので 同じ 日）。 */
function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  const p = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

test("今日の 5問に 聞く 問題が 1〜2問。きのうの テストで まちがえた ことばが 先に 出る", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript((d1) => {
    // 声を 出さずに 確かめる（読む 文が この 配列に 入る）
    (window as unknown as { __fakeSpeak: string[] }).__fakeSpeak = [];
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { sound: true, furigana: true, quality: "low", wordHelpSeen: true },
        version: 1,
      }),
    );
    if (localStorage.getItem("nexmax-it-quest:game")) return;
    const at = new Date().toISOString();
    const words = Object.fromEntries(
      ["teikiken", "kaisatsu", "shingo", "renraku", "norikae", "kaigi", "teishoku", "seki"].map(
        (id) => [id, { level: 1, taps: 1, at }],
      ),
    );
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: {
          profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false },
          words,
          daily: { last: d1, streak: 1 },
          weekly: { since: d1, ok: 6, total: 8 },
          retry: { from: d1, ids: ["norikae", "seki"] },
        },
        version: 5,
      }),
    );
  }, daysAgo(1));

  await page.goto("/stages");
  const open = page.getByTestId("daily-quiz-open");
  // テストで まちがえた ことばが 先に 出る、と 札に 出る
  await expect(open).toContainText("先");
  await expect(page.getByTestId("weekly-quiz-open")).toHaveCount(0);
  await open.click();
  const quiz = page.getByTestId("word-quiz");
  const spoken = () =>
    page.evaluate(() => (window as unknown as { __fakeSpeak: string[] }).__fakeSpeak.length);
  const answers: string[] = [];
  let listens = 0;
  for (let n = 0; n < 5; n += 1) {
    await expect(page.getByTestId("word-quiz-count")).toHaveText(`${n + 1} / 5`);
    const answer = (await quiz.getAttribute("data-answer"))!;
    answers.push(answer);
    if ((await quiz.getAttribute("data-type")) === "listen") {
      listens += 1;
      // 出た ときに 1回 読む。「もう 一度 聞く」で もう 1回
      await expect.poll(spoken).toBeGreaterThan(0);
      const before = await spoken();
      await page.getByTestId("word-quiz-listen").click();
      await expect.poll(spoken).toBe(before + 1);
      // 聞く 問題では、答える 前に ことばの 字を 見せない
      await expect(page.getByTestId("word-quiz-heard")).toHaveCount(0);
      if (listens === 1) await page.screenshot({ path: `${SHOTS}/daily-listen.png` });
      await page.getByTestId(`word-quiz-option-${answer}`).click();
      await expect(page.getByTestId("word-quiz-heard")).toBeVisible();
      if (listens === 1) await page.screenshot({ path: `${SHOTS}/daily-listen-answered.png` });
    } else {
      await page.getByTestId(`word-quiz-option-${answer}`).click();
    }
    await page.getByTestId("word-quiz-next").click();
  }
  expect(listens).toBeGreaterThanOrEqual(1);
  expect(listens).toBeLessThanOrEqual(2);
  expect(answers.slice(0, 2)).toEqual(["norikae", "seki"]);
  await expect(page.getByTestId("word-quiz-result")).toBeVisible();
  await page.getByTestId("word-quiz-close").click();
  // 5問を 終えたので、先に 入れる ことばは 消えた
  const retry = await page.evaluate(
    () => JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state.retry,
  );
  expect(retry).toBeUndefined();
  expect(errors).toEqual([]);
});

test("今週の テスト: 7日 たつと 札が 出て、結果と まちがえた ことばが 出る", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(
    ([d1, d7]) => {
      localStorage.setItem(
        "nexmax-it-quest:settings",
        JSON.stringify({
          state: { sound: false, furigana: true, quality: "low", wordHelpSeen: true },
          version: 1,
        }),
      );
      if (localStorage.getItem("nexmax-it-quest:game")) return;
      const at = new Date().toISOString();
      const ids = [
        "teikiken",
        "kaisatsu",
        "shingo",
        "renraku",
        "norikae",
        "uketsuke",
        "seki",
        "teishoku",
        "izakaya",
        "bento",
      ];
      const words = Object.fromEntries(ids.map((id) => [id, { level: 1, taps: 1, at }]));
      // 全部 クリアして 修了証の ボタンが 出る カードでも、左下の 札が 画面に 入るか 見る
      const stages = Object.fromEntries(
        ["stage1", "stage2", "stage3", "lunch", "nomikai", "lunch2", "konbini"].map((id) => [
          id,
          { cleared: true, clearedAt: at },
        ]),
      );
      localStorage.setItem(
        "nexmax-it-quest:game",
        JSON.stringify({
          state: {
            profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false },
            words,
            stages,
            daily: { last: d1, streak: 3 },
            weekly: { since: d7 },
          },
          version: 5,
        }),
      );
    },
    [daysAgo(1), daysAgo(7)] as const,
  );

  await page.goto("/stages");
  const open = page.getByTestId("weekly-quiz-open");
  await expect(open).toBeVisible();
  await expect(open).toContainText("10");
  await page.waitForTimeout(1200);
  for (const id of ["daily-quiz-open", "weekly-quiz-open", "select-whys"]) {
    const box = await page.getByTestId(id).boundingBox();
    expect(box!.y + box!.height).toBeLessThanOrEqual(720);
  }
  await page.screenshot({ path: `${SHOTS}/weekly-card.png` });

  await open.click();
  const quiz = page.getByTestId("word-quiz");
  await expect(quiz).toHaveAttribute("data-mode", "weekly");
  const wrong: string[] = [];
  for (let n = 0; n < 10; n += 1) {
    await expect(page.getByTestId("word-quiz-count")).toHaveText(`${n + 1} / 10`);
    const answer = (await quiz.getAttribute("data-answer"))!;
    if (n === 2 || n === 5) {
      const opts = await quiz
        .locator(`[data-testid^="word-quiz-option-"]`)
        .evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")!));
      await page.getByTestId(opts.find((o) => o !== `word-quiz-option-${answer}`)!).click();
      await expect(page.getByTestId("word-quiz-verdict")).toHaveAttribute("data-ok", "false");
      wrong.push(answer);
    } else {
      await page.getByTestId(`word-quiz-option-${answer}`).click();
    }
    await page.getByTestId("word-quiz-next").click();
  }
  const result = page.getByTestId("word-quiz-result");
  await expect(result).toBeVisible();
  await expect(page.getByTestId("word-quiz-score")).toContainText("8 / 10");
  await expect(page.getByTestId("weekly-retry-note")).toBeVisible();
  await expect(page.getByTestId("word-quiz-missed").locator("li")).toHaveCount(2);
  await page.screenshot({ path: `${SHOTS}/weekly-result.png` });
  // まちがえた ことばを 押すと、ことばの カード
  await page.getByTestId(`word-quiz-missed-${wrong[0]}`).click();
  await expect(page.getByTestId("word-quiz-missed-card")).toHaveAttribute("data-word", wrong[0]!);
  await expect(page.getByTestId("word-quiz-missed-card").getByTestId("word-en")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/weekly-missed-card.png` });
  await page.getByTestId("word-quiz-missed-back").click();
  await expect(result).toBeVisible();
  await page.getByTestId("word-quiz-close").click();

  // 札は 消え、まちがえた ことばは 次の 日の 5問に 入る
  await expect(open).toHaveCount(0);
  const saved = await page.evaluate(
    () => JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state,
  );
  expect(saved.weekly).toMatchObject({ ok: 8, total: 10 });
  expect(saved.retry.ids).toEqual(wrong);
  expect(errors).toEqual([]);
});

test("ことばノートを 場所で 分けて 見られる", async ({ page }) => {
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
    const at = new Date().toISOString();
    const words: Record<string, object> = Object.fromEntries(
      ["kaisatsu", "norikae", "uketsuke", "teishoku", "osusume", "izakaya"].map((id) => [
        id,
        { level: 1, taps: 1, at },
      ]),
    );
    // 出会った 場所を 保存した ことば（レジは コンビニで 見つけた）
    words.reji = { level: 1, taps: 1, at, place: "konbini" };
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: { profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false }, words },
        version: 5,
      }),
    );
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
  await expect(page.getByTestId("wordbook-places")).toBeVisible();
  for (const p of ["station", "office", "shokudo", "izakaya", "konbini"])
    await expect(page.getByTestId(`wordbook-place-${p}`)).toBeVisible();
  await expect(page.getByTestId("wordbook-place-town")).toHaveCount(0);

  await page.getByTestId("wordbook-place-shokudo").click();
  await expect(page.getByTestId("wordbook-place-title")).toHaveAttribute("data-place", "shokudo");
  await expect(page.getByTestId("wordbook-place-title")).toContainText("つけた ことば");
  await expect(page.getByTestId("wordbook-row-teishoku")).toBeVisible();
  await expect(page.getByTestId("wordbook-row-osusume")).toBeVisible();
  await expect(page.getByTestId("wordbook-row-kaisatsu")).toHaveCount(0);
  await expect(page.getByTestId("wordbook-row-reji")).toHaveCount(0);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/words-book-place.png` });

  await page.getByTestId("wordbook-place-konbini").click();
  await expect(page.getByTestId("wordbook-row-reji")).toBeVisible();
  await page.getByTestId("wordbook-place-all").click();
  await expect(page.getByTestId("wordbook-place-title")).toHaveCount(0);
  await expect(page.getByTestId("wordbook-row-kaisatsu")).toBeVisible();
  expect(errors).toEqual([]);
});

/** 「分かった！」の 演出（docs/design/04_ことばと読む補助.md §11。07 の G6）の 準備: ★ 9こ ＋ ★が まだの 2こ。 */
async function seedNine(page: Page) {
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
    const day = 24 * 60 * 60 * 1000;
    const yesterday = new Date(Date.now() - day).toISOString();
    const old = new Date(Date.now() - 10 * day).toISOString();
    const star = (okAt?: string) => ({
      level: 1,
      taps: 1,
      at,
      ok: true,
      ...(okAt ? { okAt } : {}),
    });
    g.state.words = {
      // ★ 9こ（今週 3こ・10日 前 3こ・いつか 分からない 前の 保存 3こ）
      shingo: star(yesterday),
      oshibotan: star(yesterday),
      odanhodo: star(yesterday),
      rosenzu: star(old),
      norikae: star(old),
      kenbaiki: star(old),
      uketsuke: star(),
      kaijo: star(),
      ojigi: star(),
      // ★が まだ
      teikiken: { level: 4, taps: 1, know: false, at },
      kaisatsu: { level: 1, taps: 1, at },
    };
    g.state.cheered = [];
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
}

const savedGame = (page: Page) =>
  page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state as {
        words: Record<string, { ok?: boolean; okAt?: string }>;
        cheered?: string[];
      },
  );

type CheerLog = { id: string; motion: string | null; n: string | null }[];

/**
 * 演出の 要素が 出たのを ページの 中で 記録する（ソフトウェアの 描画では 画面が 数秒 止まる ことが あり、
 * 1.5秒で 消える 物を 外から 見のがす ため）。
 */
const logCheers = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __cheerLog: CheerLog };
    w.__cheerLog = [];
    new MutationObserver((records) => {
      for (const r of records)
        r.addedNodes.forEach((node) => {
          if (!(node instanceof HTMLElement)) return;
          const els = [node, ...Array.from(node.querySelectorAll<HTMLElement>("[data-testid]"))];
          for (const el of els) {
            const id = el.dataset.testid ?? "";
            if (id.startsWith("cheer-"))
              w.__cheerLog.push({ id, motion: el.dataset.motion ?? null, n: el.dataset.n ?? null });
          }
        });
    }).observe(document.body, { childList: true, subtree: true });
  });
const cheerLog = (page: Page) =>
  page.evaluate(() => (window as unknown as { __cheerLog: CheerLog }).__cheerLog.splice(0));
const cheersGone = (page: Page) =>
  expect(page.locator('[data-testid^="cheer-"]')).toHaveCount(0, { timeout: 20000 });

test("★が 付くと ★が 飛んで 消える。10こ めの カードは 1回だけ。今週 おぼえた ことば", async ({
  page,
}) => {
  test.setTimeout(4 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await seedNine(page);
  await logCheers(page);

  await page.getByTestId("hud-menu").click();
  await page.getByTestId("menu-words").click();
  // はじめは 今週 3こ（10日 前の ★と、いつか 分からない ★は 入らない）
  await expect(page.getByTestId("wordbook-week")).toHaveAttribute("data-n", "3");
  await expect(page.getByTestId("wordbook-week-shingo")).toBeVisible();
  await expect(page.getByTestId("wordbook-week-rosenzu")).toHaveCount(0);

  await page.getByTestId("wordbook-quiz").click();
  const quiz = page.getByTestId("word-quiz");
  let fresh = 0;
  for (let n = 0; n < 12; n += 1) {
    if (await page.getByTestId("word-quiz-result").isVisible()) break;
    await expect(quiz).toBeVisible();
    const answer = (await quiz.getAttribute("data-answer"))!;
    const wasStar = Boolean((await savedGame(page)).words[answer]?.ok);
    await page.getByTestId(`word-quiz-option-${answer}`).click();
    await expect(page.getByTestId("word-quiz-verdict")).toHaveAttribute("data-ok", "true");
    if (!wasStar) {
      fresh += 1;
      // 見えて いる うちに 写真（間に 合えば）
      if (fresh === 1) await page.screenshot({ path: `${SHOTS}/cheer-star.png` });
      // 区切りの カードは ★が 入ってから 出る。写真を 撮る
      if (fresh === 1) {
        await page
          .getByTestId("cheer-milestone")
          .waitFor({ timeout: 8000 })
          .then(() => page.screenshot({ path: `${SHOTS}/cheer-milestone.png` }))
          .catch(() => undefined);
      }
      // ★が 飛んで（動く 形）、少し たつと 消える
      await cheersGone(page);
      const log = await cheerLog(page);
      expect(log.filter((x) => x.id === "cheer-star")).toEqual([
        { id: "cheer-star", motion: "full", n: null },
      ]);
      // 10こ めで 区切りの カードが 1回。11こ めでは 出ない
      expect(log.filter((x) => x.id === "cheer-milestone")).toEqual(
        fresh === 1 ? [{ id: "cheer-milestone", motion: "full", n: "10" }] : [],
      );
    } else {
      // もう ★の ある ことばは、★が 飛ばない
      await page.waitForTimeout(300);
      expect(await cheerLog(page)).toEqual([]);
    }
    await page.getByTestId("word-quiz-next").click();
  }
  // ★が まだの ことば（seed の 2こ ＋ 場面の 予告で ノートに 入った ことば）
  expect(fresh).toBeGreaterThanOrEqual(2);
  const saved = await savedGame(page);
  expect(saved.cheered).toEqual(["star:10"]);
  expect(saved.words.teikiken?.okAt).toBeTruthy();

  // ことばノートに もどると、今週 おぼえた ことばが 増えて いる（前の 3こ ＋ 今 ★が 付いた ことば）
  await page.getByTestId("word-quiz-close").click();
  await expect(page.getByTestId("wordbook-week")).toHaveAttribute("data-n", String(3 + fresh));
  await expect(page.getByTestId("wordbook-week-teikiken")).toBeVisible();
  await expect(page.getByTestId("wordbook-week-kaisatsu")).toBeVisible();
  await page.getByTestId("wordbook-week").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/cheer-week.png` });
  // 押すと、その ことばの カード
  await page.getByTestId("wordbook-week-teikiken").click();
  await expect(page.getByTestId("wordbook-card")).toHaveAttribute("data-word", "teikiken");
  expect(errors).toEqual([]);
});

test("動きを 減らす 設定では、★は 飛ばずに 字だけ 出て 消える", async ({ page }) => {
  test.setTimeout(4 * 60 * 1000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await seedNine(page);
  await logCheers(page);
  await page.getByTestId("hud-menu").click();
  await page.getByTestId("menu-words").click();
  await page.getByTestId("wordbook-quiz").click();
  const quiz = page.getByTestId("word-quiz");
  let seen = false;
  for (let n = 0; n < 12 && !seen; n += 1) {
    await expect(quiz).toBeVisible();
    const answer = (await quiz.getAttribute("data-answer"))!;
    const wasStar = Boolean((await savedGame(page)).words[answer]?.ok);
    await page.getByTestId(`word-quiz-option-${answer}`).click();
    if (!wasStar) {
      seen = true;
      await page.screenshot({ path: `${SHOTS}/cheer-reduce.png` });
      await cheersGone(page);
      const log = await cheerLog(page);
      expect(log).toEqual(
        expect.arrayContaining([
          { id: "cheer-star", motion: "reduce", n: null },
          { id: "cheer-milestone", motion: "reduce", n: "10" },
        ]),
      );
    } else {
      await page.getByTestId("word-quiz-next").click();
    }
  }
  expect(seen).toBe(true);
});
