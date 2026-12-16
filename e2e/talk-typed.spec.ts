import { expect, test, type Page } from "@playwright/test";
import { micReady, tapMic } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 声の 会話の 行き止まりを なくす（N5 目線の 見直し 2026-12-15 の 1・2）。
 * - Gemini の キーが 無い: 同じ 会話を「書いて 答える」で 最後まで 進める（選択式に しない）。
 * - つながらない: エラーの 所から「書いて 答える」に 進める。
 * - 3回 うまく いかない: お手本と「書いて 答える」「つぎへ 進む」が 出る。
 * コンビニの レジ（konbini-register。言う 1つ ＋ 答える 2つ ＋ しめくくり）で ためす。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  line: unknown;
  verdict: unknown;
  choice: { options: string[] } | null;
  panel: { id: string; mode?: string } | null;
  tip: string | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
};
const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, arg?: string) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: string) => void> }).__quest[f!]?.(a),
    [fn, arg] as const,
  );

/** コンビニを レジの 会話の 画面まで 進める。 */
async function toRegister(page: Page, fake?: Record<string, unknown>) {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });
  await page.goto("/stage/konbini?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  // にせの 相手（キーが ある ことに なる）。会話の 画面が 出る 前に 置く
  if (fake)
    await page.evaluate((f) => {
      (window as unknown as { __fakeLive: unknown }).__fakeLive = f;
    }, fake);
  const deadline = Date.now() + 8 * 60 * 1000;
  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.panel?.id === "talk") {
      await expect(page.getByTestId("talk-panel")).toBeVisible();
      return;
    }
    if (p.wordPreview) await page.getByTestId("word-preview-go").click();
    else if (p.wordCheck) await quest(page, "closeWords");
    else if (p.tip) await page.getByTestId("tip-close").click();
    else if (p.choice) {
      // 選択肢 0 は 不正解。判定が 出て いる 間は 進める
      if (p.verdict) await quest(page, "advance");
      else await page.getByTestId(`choice-${p.choice.options.length - 1}`).click();
    } else if (p.verdict || p.line) await quest(page, "advance");
    else if (p.waitingFor) await quest(page, "emit", p.waitingFor);
    await page.waitForTimeout(120);
  }
  throw new Error("レジの 会話まで 進めなかった");
}

async function typeAnswer(page: Page, text: string) {
  await page.getByTestId("talk-typed-input").fill(text);
  await page.getByTestId("talk-typed-check").click();
  await page.waitForTimeout(150);
}

test("キーが 無い とき、声の 会話を 書いて 最後まで 進める。3回 だめなら お手本と つぎへ が 出る", async ({
  page,
}) => {
  test.setTimeout(10 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await toRegister(page);

  // キーが 無い: 「書いて 答える」が 主の ボタン。声の ボタンも 残る
  await expect(page.getByTestId("talk-typed-start")).toBeVisible();
  await expect(page.getByTestId("talk-start")).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/talk-typed-0-idle.png` });
  await page.getByTestId("talk-typed-start").click();

  // 1つ目（言う 文）: お手本の 文が 出て いて、マイクは 出ない
  await expect(page.getByTestId("talk-typed-input")).toBeVisible();
  await expect(page.getByTestId("talk-mic")).toHaveCount(0);
  await expect(page.getByTestId("talk-line")).toContainText("フライドチキン");
  await page.screenshot({ path: `${SHOTS}/talk-typed-1-say.png` });

  // 2回 まちがえる: 直す ことが 出る。まだ「つぎへ 進む」は 出ない
  await typeAnswer(page, "こんにちは");
  await expect(page.getByTestId("talk-retry")).toContainText("フライドチキン");
  await typeAnswer(page, "おにぎり");
  await expect(page.getByTestId("talk-stuck")).toHaveCount(0);
  // 3回目: 結果と お手本と「つぎへ 進む」が 出る（書く 形なので「書いて 答える」は 出ない）
  await typeAnswer(page, "チキン");
  await expect(page.getByTestId("talk-stuck")).toBeVisible();
  await expect(page.getByTestId("talk-stuck")).toContainText("3");
  await expect(page.getByTestId("talk-stuck-model")).toContainText("フライドチキン");
  await expect(page.getByTestId("talk-stuck-write")).toHaveCount(0);
  await expect(page.getByTestId("talk-stuck-skip")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/talk-typed-2-stuck.png` });

  // お手本の とおりに 書くと 合格して、次の 質問（相手の 文）が 出る
  await typeAnswer(page, "フライドチキンも 1つ ください。");
  await expect(page.getByTestId("talk-partner")).toContainText("袋");
  await expect(page.getByTestId("talk-stuck")).toHaveCount(0);
  await expect(page.getByTestId("talk-typed-input")).toHaveValue("");
  await page.screenshot({ path: `${SHOTS}/talk-typed-3-answer.png` });
  await typeAnswer(page, "いいえ、大丈夫です。");
  await expect(page.getByTestId("talk-partner")).toContainText("支払");

  // 3つ目は 3回 まちがえて「つぎへ 進む」: しめくくりの 文が 出て、会話が おわる
  for (const x of ["はい", "ペイ", "えっと"]) await typeAnswer(page, x);
  await expect(page.getByTestId("talk-stuck")).toBeVisible();
  await expect(page.getByTestId("talk-stuck-model")).toContainText("現金");
  await page.getByTestId("talk-stuck-skip").click();
  await expect(page.getByTestId("talk-done")).toBeVisible();
  await expect(page.getByTestId("talk-partner")).toContainText("ありがとうございます");
  await page.screenshot({ path: `${SHOTS}/talk-typed-4-done.png` });
  await page.getByTestId("talk-next").click();
  await expect(page.getByTestId("talk-panel")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("声で 3回 伝わらない ときと、つながらない ときに、書いて 答える 道が 出る", async ({
  page,
}) => {
  test.setTimeout(10 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await toRegister(page, { answers: [], fail: "network" });

  // つながらない: エラーの 所に「書いて 答える」が 出る（「ステージを 出る」だけに しない）
  await expect(page.getByTestId("talk-typed-start")).toHaveCount(0);
  await page.getByTestId("talk-start").click();
  await expect(page.getByTestId("talk-error")).toBeVisible();
  await expect(page.getByTestId("talk-error-write")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/talk-typed-5-error.png` });

  // もう 一度 つなぐ → 声で 3回 伝わらない（聞きとった 文に 大事な ことばが 無い）
  await page.evaluate(() => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = {
      answers: ["こんにちは", "えっと", "あの"],
      reply: "はい",
    };
  });
  await page.getByTestId("talk-reconnect").click();
  const mic = page.getByTestId("talk-mic");
  for (let i = 0; i < 40; i += 1) {
    if (await page.getByTestId("talk-stuck").isVisible()) break;
    if (await micReady(mic)) {
      await tapMic(mic);
      await page.waitForTimeout(300);
      await tapMic(mic);
    }
    await page.waitForTimeout(900);
  }
  await expect(page.getByTestId("talk-stuck")).toBeVisible();
  await expect(page.getByTestId("talk-stuck")).toContainText("いません");
  await expect(page.getByTestId("talk-stuck-model")).toContainText("フライドチキン");
  await expect(page.getByTestId("talk-stuck-skip")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/talk-typed-6-voice-stuck.png` });

  // 「書いて 答える」: 同じ 所から、書く 形で 続く
  await page.getByTestId("talk-stuck-write").click();
  await expect(page.getByTestId("talk-typed-input")).toBeVisible();
  await expect(page.getByTestId("talk-mic")).toHaveCount(0);
  await expect(page.getByTestId("talk-line")).toContainText("フライドチキン");
  await typeAnswer(page, "フライドチキンも1つください");
  await typeAnswer(page, "はい、お願いします");
  await typeAnswer(page, "現金でお願いします");
  await expect(page.getByTestId("talk-done")).toBeVisible();
  await page.getByTestId("talk-next").click();
  await expect(page.getByTestId("talk-panel")).toHaveCount(0);
  expect(errors).toEqual([]);
});
