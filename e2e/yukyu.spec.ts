import { expect, test, type Page } from "@playwright/test";
import { passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 2日目以降の「有給休暇」（docs/design/12_1日目の流れ.md §6 の 11）を 最初から 最後まで 通す。
 * 家族が 11月に 来る → パソコンの 画面で 今の 有給（0日）を 見る → かべの 画面 →
 * 休む 日を 3日の 中から 2日 選ぶ（1回目は リリースの 日で 不正解・3段の ヒント）→
 * 10月の 話 → ヘンディさんに 相談（声か 書く）→ 申請 → 承認の 知らせ → お礼 → 修了証。
 * 声あり（Gemini の キーが ある 人。声の 会話の 代わりを 置く）と、声なし（キーが 無い 人は 書いて 伝える）の 2つ。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  line: { text: string } | null;
  verdict: { ok: boolean; text: string } | null;
  choice: { prompt: string; options: string[] } | null;
  panel: { id: string; mode?: string } | null;
  tip: string | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
  hintLevel: number;
};

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, arg?: string) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: string) => void> }).__quest[f!]?.(a),
    [fn, arg] as const,
  );
const targets = (page: Page) =>
  page.evaluate(() =>
    Object.keys(
      (window as unknown as { __quest: { layout: () => { targets: object } } }).__quest.layout()
        .targets,
    ),
  );

/** 3段の ヒント（1 ことば → 2 見る 所が 光る → 3 答えに 近い）。光る 所の 数を 確かめる。 */
async function ladder(page: Page, name: string, word: string, glow: number, near: string) {
  const box = page.getByTestId("hint-ladder");
  const btn = page.getByTestId("hint-ladder-btn");
  await expect(box).toHaveAttribute("data-level", "0");
  await expect(box).toHaveAttribute("data-nudge", "1");
  await btn.click();
  await expect(box).toHaveAttribute("data-level", "1");
  await page.getByTestId(`hint-word-${word}`).click();
  await expect(page.getByTestId("word-card")).toHaveAttribute("data-word", word);
  await page.screenshot({ path: `${SHOTS}/yukyu-${name}-hint-1.png` });
  await page.getByTestId("word-card-know").click();
  await expect(box).toHaveAttribute("data-ready", "1");
  await btn.click();
  await expect(box).toHaveAttribute("data-level", "2");
  await expect(page.locator('[data-hint-on="1"]')).toHaveCount(glow);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/yukyu-${name}-hint-2.png` });
  await expect(box).toHaveAttribute("data-ready", "1");
  await btn.click();
  await expect(box).toHaveAttribute("data-level", "3");
  await expect(page.getByTestId("hint-step-3")).toContainText(near);
  expect((await play(page)).hintLevel).toBe(3);
  await page.screenshot({ path: `${SHOTS}/yukyu-${name}-hint-3.png` });
}

async function yotei(page: Page) {
  await expect(page.getByTestId("yukyu-week")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/yukyu-yotei-0.png` });
  // 光る 所は 理由の ある 予定（リリースの 準備・リリース）の 2つ
  await ladder(page, "yotei", "yukyu", 2, "チームの");
  await page.getByTestId("yukyu-day-3").click();
  await expect(page.getByTestId("kintai-fb")).toHaveAttribute("data-ok", "0");
  await expect(page.getByTestId("kintai-fb")).toContainText("リリース");
  await page.screenshot({ path: `${SHOTS}/yukyu-yotei-1-wrong.png` });
  // 休める 3日の 中から、月曜日と 木曜日を 選ぶ
  await page.getByTestId("yukyu-day-1").click();
  await expect(page.getByTestId("yukyu-day-1")).toHaveAttribute("data-on", "1");
  await expect(page.getByTestId("yukyu-count")).toHaveAttribute("data-n", "1");
  await page.getByTestId("yukyu-day-4").click();
  await expect(page.getByTestId("yukyu-done")).toBeVisible();
  await expect(page.getByTestId("hint-ladder")).toHaveCount(0);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/yukyu-yotei-2-ok.png` });
  await page.getByTestId("kintai-done").click();
}

async function shonin(page: Page) {
  await expect(page.getByTestId("yukyu-shonin")).toBeVisible();
  await expect(page.getByTestId("yukyu-balance")).toHaveAttribute("data-days", "8");
  await page.waitForTimeout(500);
  await expect(page.getByTestId("yukyu-shonin")).toContainText("11");
  await page.screenshot({ path: `${SHOTS}/yukyu-shonin.png` });
  await page.getByTestId("kintai-done").click();
}

async function setup(page: Page, voice: boolean, from?: string) {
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
  await page.goto(`/stage/yukyu?fast=1${from ? `&from=${from}` : ""}`);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  if (voice)
    await page.evaluate(() => {
      (window as unknown as { __fakeLive: unknown }).__fakeLive = {
        answers: [
          "来月、有給休暇を 取りたいです",
          "月曜日と 木曜日の 2日です",
          "前の 日に 引きつぎを します",
        ],
        reply: "いいですね。",
      };
    });
}

/** 台本を 最後まで 進める。返り値は 通った 画面・豆知識・見た 印。 */
async function runStage(page: Page, voice: boolean, tag: string) {
  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-12。確かめる 中身は 同じ）
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadlineAt = Date.now() + 21 * 60 * 1000;
  while (Date.now() < deadlineAt) {
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/yukyu-${tag}-preview-${p.sectionId}.png` });
      }
      await passWordPreview(page);
      await page.waitForTimeout(200);
      continue;
    }
    if (p.wordCheck) {
      await quest(page, "closeWords");
      await page.waitForTimeout(200);
      continue;
    }
    if (p.panel) {
      const key = `${p.panel.id}:${p.panel.mode ?? ""}`;
      if (panels.at(-1) !== key) panels.push(key);
      await page.waitForTimeout(500);
      if (p.panel.id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/yukyu-${tag}-zz-certificate.png` });
        return { panels, tips, seen };
      }
      if (p.panel.id === "kintai") {
        await expect(page.getByTestId("kintai")).toHaveAttribute("data-mode", p.panel.mode ?? "");
        if (p.panel.mode === "yotei") await yotei(page);
        else if (p.panel.mode === "shonin") await shonin(page);
        await page.waitForTimeout(300);
        continue;
      }
      if (p.panel.id !== "talk") throw new Error(`知らない 画面: ${key}`);
      if (!voice) {
        // キーが 無い 人は「書いて 伝える」（選択式に しない）。1回目は 引きつぎが 無い
        seen.add("write");
        await expect(page.getByTestId("talk-write")).toBeVisible();
        await page.getByTestId("talk-write-input").fill("木曜日と 金曜日、休みたいです。");
        await page.getByTestId("talk-write-check").click();
        await expect(page.getByTestId("talk-write-retry")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/yukyu-write-0-retry.png` });
        await page
          .getByTestId("talk-write-input")
          .fill("来月の 木曜日と 金曜日、有給休暇を 取りたいです。前の 日に 引きつぎを します。");
        await page.getByTestId("talk-write-check").click();
        await expect(page.getByTestId("talk-write-ok")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/yukyu-write-1-ok.png` });
        await page.getByTestId("talk-write-next").click();
        await page.waitForTimeout(300);
        continue;
      }
      seen.add("talk");
      await page.getByTestId("talk-start").click();
      for (let i = 0; i < 40; i += 1) {
        await page.waitForTimeout(500);
        if (await page.getByTestId("talk-next").isVisible()) break;
        const mic = page.getByTestId("talk-mic");
        const ready =
          (await mic.isVisible()) && (await mic.isEnabled({ timeout: 1000 }).catch(() => false));
        if (ready) {
          await mic.click();
          await page.waitForTimeout(300);
          await mic.click();
          await page.waitForTimeout(900);
        }
      }
      await page.screenshot({ path: `${SHOTS}/yukyu-talk-done.png` });
      await page.getByTestId("talk-next").click();
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/yukyu-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) throw new Error(`台本の 選ぶ 所は 無い はず: ${p.choice.prompt}`);
    if (p.verdict || p.line) {
      const text = p.line?.text ?? "";
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/yukyu-${tag}-stage-${p.sectionId}.png` });
      }
      for (const [mark, name] of [
        ["0日です", "laptop0"],
        ["この 週に", "wall"],
        ["いい 日を", "wall-picked"],
        ["10日 あります", "laptop10"],
        ["京都を", "thanks"],
      ] as const)
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/yukyu-${tag}-fx-${name}.png` });
        }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (!seen.has(`wait-${w}`)) {
        seen.add(`wait-${w}`);
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${SHOTS}/yukyu-${tag}-wait-${w.replace(":", "-")}.png` });
      }
      // かべの 画面の ことばの 印・なぜ？（引きつぎ・私用）。台本は 進まない
      if (w === "click:yukyu-cal" && !seen.has("word-spot")) {
        seen.add("word-spot");
        expect(await targets(page)).toContain("word-yukyu");
        await quest(page, "emit", "click:word-yukyu");
        await expect(page.getByTestId("word-card")).toHaveAttribute("data-word", "yukyu");
        await page.getByTestId("word-card-know").click();
        await expect(page.getByTestId("word-card")).toHaveCount(0);
        for (const why of ["yukyu-hikitsugi", "yukyu-riyu"]) {
          await quest(page, "emit", `click:why-${why}`);
          await expect(page.getByTestId("why")).toBeVisible();
          await page.waitForTimeout(400);
          await page.screenshot({ path: `${SHOTS}/yukyu-why-${why}.png` });
          await page.getByTestId("why-close").click();
          await expect(page.getByTestId("why")).toHaveCount(0);
          seen.add(`why-${why}`);
        }
        expect((await play(page)).waitingFor).toBe(w);
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
}

test("有給休暇の ステージを 最初から 最後まで 通す（声あり）", async ({ page }) => {
  test.setTimeout(22 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, true);
  const r = await runStage(page, true, "voice");
  expect(r.panels).toEqual(["kintai:yotei", "talk:yukyu-sodan", "kintai:shonin", "certificate:"]);
  expect(r.tips).toEqual(["yukyu-kenri"]);
  for (const mark of [
    "talk",
    "word-spot",
    "why-yukyu-hikitsugi",
    "why-yukyu-riyu",
    "wall",
    "thanks",
  ])
    expect(r.seen.has(mark), mark).toBe(true);
  expect(errors).toEqual([]);
});

test("有給休暇: キーが 無い 人は 相談を 書いて 伝える（声なし・半年後から）", async ({ page }) => {
  // 有給の 画面の 通しは CI で 5分を こえる ことが ある（2026-12-13。確かめる 中身は 同じ）
  test.setTimeout(22 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, false, "s03-sodan");
  const r = await runStage(page, false, "write");
  expect(r.panels).toEqual(["talk:yukyu-sodan", "kintai:shonin", "certificate:"]);
  expect(r.seen.has("write")).toBe(true);
  expect(r.seen.has("talk")).toBe(false);
  expect(errors).toEqual([]);
});
