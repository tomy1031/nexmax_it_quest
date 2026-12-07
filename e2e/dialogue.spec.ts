import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/** セリフの「もう いちど」「聞く」と、豆知識の英語の 切りかえ（docs/design/04_ことばと読む補助.md §6・§7）。 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Q = {
  play: () => { line: { text: string } | null; tip: string | null; log: unknown[] };
  advance: () => void;
  closeWords: () => void;
};
const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: Q }).__quest.play());
const advance = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: Q }).__quest.advance());

/** 予告・ことば チェックが 出て いたら 閉じる。 */
async function dismissWords(page: Page) {
  await page.evaluate(() => {
    const q = (window as unknown as { __quest: Q }).__quest;
    const p = q.play() as unknown as { wordPreview?: unknown; wordCheck?: unknown };
    if (p.wordPreview || p.wordCheck) q.closeWords();
  });
}

async function open(page: Page, from: string) {
  await page.addInitScript(() => {
    (window as unknown as { __fakeSpeak: string[] }).__fakeSpeak = [];
  });
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "normal" }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });
  await page.goto("/stages");
  await page.goto(`/stage/stage1?fast=1&from=${from}`);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
}

async function waitLine(page: Page) {
  const end = Date.now() + 60_000;
  while (Date.now() < end) {
    await dismissWords(page);
    if ((await play(page)).line) return;
    await page.waitForTimeout(200);
  }
  throw new Error("セリフが 出ない");
}

test("セリフを 読み直せて、声で 聞ける", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page, "s13-awaza");
  await waitLine(page);

  const a = (await play(page)).line!.text;
  const logLen = (await play(page)).log.length;
  const box = page.getByTestId("dialogue");
  await expect(page.getByTestId("dialogue-back")).toHaveCount(logLen > 1 ? 1 : 0);

  // 次の セリフ B へ（本物の「つぎへ」）
  await page.getByTestId("dialogue-next").click();
  await expect.poll(async () => (await play(page)).line?.text).not.toBe(a);
  const b = (await play(page)).line!.text;
  await expect(page.getByTestId("dialogue-back")).toBeVisible();
  await expect(page.getByTestId("dialogue-back-badge")).toHaveCount(0);

  await page.getByTestId("dialogue-back").click();
  await expect(page.getByTestId("dialogue-back-badge")).toBeVisible();
  await expect(box).toContainText(a.replace(/\s+/g, "").slice(0, 2));
  expect((await play(page)).line!.text).toBe(b);
  await page.screenshot({ path: `${SHOTS}/dialogue-back.png` });

  // 前の セリフを 聞く
  await page.getByTestId("dialogue-speak").click();
  const spoken = await page.evaluate(
    () => (window as unknown as { __fakeSpeak: string[] }).__fakeSpeak,
  );
  expect(spoken).toHaveLength(1);
  expect(spoken[0]).not.toMatch(/\s/);

  // つぎへ: 台本は 進まず、今の セリフに 戻る
  await page.getByTestId("dialogue-next").click();
  await expect(page.getByTestId("dialogue-back-badge")).toHaveCount(0);
  expect((await play(page)).line!.text).toBe(b);

  expect(errors).toEqual([]);
});

test("豆知識の英語は 押した ときだけ 出る", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page, "s09-train");
  const end = Date.now() + 60_000;
  while (Date.now() < end && !(await play(page)).tip) {
    await dismissWords(page);
    if ((await play(page)).line) await advance(page);
    await page.waitForTimeout(200);
  }
  await expect(page.getByTestId("tip")).toBeVisible();
  await expect(page.getByTestId("tip-en")).toHaveCount(0);
  await page.getByTestId("tip-english").click();
  await expect(page.getByTestId("tip-en")).toBeVisible();
  await expect(page.getByTestId("tip-en")).toHaveAttribute("lang", "en");
  await page.screenshot({ path: `${SHOTS}/tip-english.png` });
  await page.getByTestId("tip-english").click();
  await expect(page.getByTestId("tip-en")).toHaveCount(0);
  await page.getByTestId("tip-close").click();
  await expect(page.getByTestId("tip")).toHaveCount(0);
  expect(errors).toEqual([]);
});
