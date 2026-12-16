import { newAuthFixturePage } from "./auth-fixture-page";
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { playShachoLines, SHACHO_TEXTS } from "./shacho-common";

/**
 * 入社式の 社長の 話（docs/design/16_社長の話.md）。
 * 1. 入社式の 会場から 台本どおりに 進み、① 50％を こえて ②絵 ③行動 へ 進む（絵と 行動を 1回ずつ まちがえる）。
 *    信頼の コップが「信頼 ゼロから」の 文で 出て、水が ふえる。そのあと ヘンディさんの 確かめ（声）へ つながる。
 *    書いた 文・％・絵・行動の 答えが 先生の 画面（学生の タブ）に 出る。
 * 2. 先生が 管理者の 画面で パスワードを 決める → 学生は 0％でも パスワードで 絵を 開ける（ちがう 言葉は 開かない）。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  line: { text: string; who: string } | null;
  tip: string | null;
  panel: { id: string; mode?: string } | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
  verdict: unknown;
};
type Q = Record<string, (x?: unknown) => unknown> & { play: () => Play };
type AnswerRow = {
  stage_id: string;
  section_id: string;
  kind: string;
  item_id: string;
  label: string;
  answer: string;
  result: string;
  try: number;
  judge: string;
};

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: Q }).__quest.play());
const quest = (page: Page, fn: string, arg?: unknown) =>
  page.evaluate(([f, a]) => (window as unknown as { __quest: Q }).__quest[f as string]?.(a), [
    fn,
    arg,
  ] as const);

async function setup(page: Page, listenUnlock = "") {
  await page.addInitScript((hash: string) => {
    (window as unknown as { __fakeProgress: unknown }).__fakeProgress = {
      rows: [],
      openUntil: {},
      listenUnlock: hash,
    };
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { sound: false, furigana: true, quality: "low", geminiKey: "" },
        version: 1,
      }),
    );
  }, listenUnlock);
  await page.goto("/");
  await page.evaluate(() => {
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });
}

async function openHall(page: Page) {
  await page.goto("/stages");
  await page.goto(`/stage/stage1?fast=1&from=s15-hall`);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
}

/** 台本を 進めて、社長の 話の 画面が 出るまで 待つ（ほかの 画面は 閉じる）。 */
async function untilShacho(page: Page, said: string[]) {
  const end = Date.now() + 120_000;
  while (Date.now() < end) {
    const p = await play(page);
    if (p.panel?.id === "listening-lines") {
      expect(p.panel.mode).toBe("shacho-speech");
      return;
    }
    if (p.wordPreview || p.wordCheck) {
      await quest(page, "closeWords");
      continue;
    }
    if (p.panel) {
      await quest(page, "closePanel");
      await page.waitForTimeout(200);
      continue;
    }
    if (p.line || p.tip) {
      if (p.line && said[said.length - 1] !== p.line.text) said.push(p.line.text);
      if (p.line?.who === "matsui") {
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${SHOTS}/shacho-00-matsui.png` });
      }
      if (p.tip) await page.getByTestId("tip-close").click();
      else await quest(page, "advance");
      await page.waitForTimeout(80);
      continue;
    }
    if (p.waitingFor) {
      await quest(page, "emit", p.waitingFor);
      await page.waitForTimeout(200);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("社長の 話の 画面が 出ない");
}

test("社長の 話: 50％を こえて 絵と 行動へ。コップに 水が 入り、先生の 画面に 答えが 出る", async ({
  page,
}) => {
  test.setTimeout(6 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page);
  await openHall(page);
  const said: string[] = [];
  await untilShacho(page, said);
  // ヘンディさんが 社長を 紹介し、社長が 名のる
  expect(said).toContain("はじめに、社長から お話が あります。");
  expect(said).toContain("おはようございます。社長の 松井です。");
  // コップは まだ 出ない（「信頼 ゼロから」の 文で 出る）
  await expect(page.getByTestId("trust-cup")).toHaveCount(0);

  await playShachoLines(page, {
    shots: `${SHOTS}/shacho`,
    partial: [2, 4],
    wrongPicture: [0],
    wrongAction: [5],
  });
  // 水が 入って いる（絵・行動・100％）
  const level = Number(await page.getByTestId("trust-cup").getAttribute("data-level"));
  expect(level).toBeGreaterThan(0);

  // そのあと ヘンディさんの 確かめ（声）へ つながる
  const end = Date.now() + 60_000;
  let talk = false;
  while (Date.now() < end && !talk) {
    const p = await play(page);
    if (p.panel?.id === "talk") {
      expect(p.panel.mode).toBe("shacho-check");
      talk = true;
      break;
    }
    if (p.line) await quest(page, "advance");
    await page.waitForTimeout(120);
  }
  expect(talk).toBe(true);
  await page.screenshot({ path: `${SHOTS}/shacho-09-after.png` });

  // 答えの 記録（10秒に 1回 まとめて 送られる）
  await page.waitForTimeout(11_000);
  const rows = (await page.evaluate(
    () => (window as unknown as { __fakeProgress: { answers?: unknown[] } }).__fakeProgress.answers,
  )) as AnswerRow[];
  const mine = rows.filter((r) => r.item_id.startsWith("listen:shacho-speech:"));
  // ① 書いた 文と ％（50％を こえた だけの 文は「おしい」）
  const hear0 = mine.find((r) => r.item_id === "listen:shacho-speech:line:2")!;
  expect(hear0.kind).toBe("listen");
  expect(hear0.result).toBe("part");
  expect(hear0.answer).toMatch(/^\d+% \| /);
  expect(hear0.label).toBe(SHACHO_TEXTS[2]);
  expect(mine.find((r) => r.item_id === "listen:shacho-speech:line:1")!.result).toBe("ok");
  // ② 絵（1文目は 不正解）③ 行動（6文目は 不正解）
  expect(mine.find((r) => r.item_id === "listen:shacho-speech:picture:0")!.result).toBe("ng");
  expect(mine.find((r) => r.item_id === "listen:shacho-speech:picture:1")!.result).toBe("ok");
  expect(mine.find((r) => r.item_id === "listen:shacho-speech:action:5")!.result).toBe("ng");
  expect(mine.find((r) => r.item_id === "listen:shacho-speech:action:2")!.result).toBe("ok");
  expect(mine.every((r) => r.stage_id === "stage1" && r.section_id === "s15-hall")).toBe(true);

  // 先生の 画面（にせの DB の クラスの 答えに 入れて 読む）
  const classAnswers = mine.map((r, i) => ({
    ...r,
    id: i + 1,
    profile_id: "00000000-0000-4000-8000-000000000001",
    display_name: "ソク",
    created_at: new Date(Date.now() - (mine.length - i) * 1000).toISOString(),
  }));
  await page.addInitScript((ans: unknown[]) => {
    document.cookie = "fixture-instructor=1; path=/";
    (window as unknown as { __fakeProgress: unknown }).__fakeProgress = {
      admin: true,
      rows: [],
      openUntil: {},
      classRows: [],
      classAnswers: ans,
    };
  }, classAnswers);
  await page.goto("/admin");
  await page.getByTestId("admin-tab-students").click();
  await page
    .getByTestId("admin-student-row")
    .filter({ hasText: "ソク" })
    .getByTestId("admin-student-open")
    .click();
  const detail = page.getByTestId("admin-student-answers");
  await expect(detail).toBeVisible();
  await expect(detail).toContainText("みなさん、入社");
  await expect(detail).toContainText("%");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/shacho-10-teacher.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test("社長の 話: 先生の パスワードで 絵を 開ける（ちがう 言葉では 開かない）", async ({ page }) => {
  test.setTimeout(4 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  // 先生が 管理者の 画面で パスワードを 決める
  await page.addInitScript(() => {
    const w = window as unknown as { __fakeProgress?: unknown };
    document.cookie = "fixture-instructor=1; path=/";
    w.__fakeProgress ??= { admin: true, rows: [], openUntil: {}, classRows: [], classAnswers: [] };
  });
  await page.goto("/admin");
  await page.getByTestId("admin-tab-settings").click();
  await expect(page.getByTestId("admin-unlock-status")).toHaveAttribute("data-has", "false");
  await page.getByTestId("admin-unlock-input").fill("サクラ");
  await page.getByTestId("admin-unlock-save").click();
  await expect(page.getByTestId("admin-unlock-message")).toBeVisible();
  await expect(page.getByTestId("admin-unlock-status")).toHaveAttribute("data-has", "true");
  await page.getByTestId("admin-unlock").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/shacho-11-admin-unlock.png` });
  const hash = (await page.evaluate(
    () =>
      (window as unknown as { __fakeProgress: { listenUnlock: string } }).__fakeProgress
        .listenUnlock,
  )) as string;
  // DB には 言葉 そのものを 置かない
  expect(hash).toMatch(/^[0-9a-f]{64}$/);

  // 学生（DB に 同じ しるしが ある）
  const page2 = await newAuthFixturePage(page);
  page2.on("pageerror", (e) => errors.push(e.message));
  await setup(page2, hash);
  await openHall(page2);
  await untilShacho(page2, []);
  await page2.evaluate(() => {
    (window as unknown as { __fakeLive?: unknown }).__fakeLive = { answers: [] };
  });
  await page2.getByTestId("lines-start").click();
  await expect(page2.getByTestId("lines-to-picture")).toBeDisabled();
  await page2.getByTestId("lines-key-open").click();
  await page2.getByTestId("lines-key-input").fill("もも");
  await page2.getByTestId("lines-key-submit").click();
  await expect(page2.getByTestId("lines-key-msg")).toBeVisible();
  await expect(page2.getByTestId("lines-to-picture")).toBeDisabled();
  await page2.screenshot({ path: `${SHOTS}/shacho-12-key-wrong.png` });
  // ひらがなでも 同じ（カタカナと ひらがなの ちがいは 見ない）
  await page2.getByTestId("lines-key-input").fill("さくら");
  await page2.getByTestId("lines-key-submit").click();
  await expect(page2.getByTestId("lines-to-picture")).toBeEnabled();
  await expect(page2.getByTestId("lines-key-open")).toHaveCount(0);
  await page2.screenshot({ path: `${SHOTS}/shacho-13-key-ok.png` });
  await page2.getByTestId("lines-to-picture").click();
  await expect(page2.getByTestId("lines-stage-picture")).toBeVisible();
  await page2.locator("[data-testid^=lines-picture-][data-correct]").click();
  await expect(page2.getByTestId("work-ok")).toBeVisible();
  expect(errors).toEqual([]);
});
