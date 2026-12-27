import { expect, test, type Page } from "@playwright/test";
import { passWordPreview } from "./helpers";
import { mkdirSync, readFileSync } from "node:fs";

/**
 * 1日目の 夕方「勤怠と 退勤」（docs/design/12_1日目の流れ.md §5-4）を 最初から 最後まで 通す。
 * 17時30分の 時計 → 席の パソコン → 見本の 表（山田さん）を 読む 問い 2つ（どれも 1回 まちがえる・3段の ヒント）→
 * 今日の 出勤と 休けいを 入れる（1回目は 入社式の 時刻と ランチの 時刻で ✕・3段の ヒント）→ 書類を どう するか（1回 まちがえる）→
 * 書類を しまう → 画面を ロック → かばん → 退勤の 機械（1回目は 出勤の ボタン）→ 社員証 → 「お先に 失礼します」→ エレベーター → 修了証。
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

type StageJson = {
  sections: { beats: { t: string; prompt?: string; options?: { correct?: boolean }[] }[] }[];
};
const stage = JSON.parse(
  readFileSync(new URL("../content/stages/kintai.json", import.meta.url), "utf8"),
) as StageJson;
const correctOf = (prompt: string) =>
  stage.sections
    .flatMap((s) => s.beats)
    .find((b) => b.t === "choice" && b.prompt === prompt)!
    .options!.findIndex((o) => o.correct);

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
  await page.screenshot({ path: `${SHOTS}/kintai-${name}-hint-1.png` });
  await page.getByTestId("word-card-know").click();
  await expect(box).toHaveAttribute("data-ready", "1");
  await btn.click();
  await expect(box).toHaveAttribute("data-level", "2");
  await expect(page.locator('[data-hint-on="1"]')).toHaveCount(glow);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/kintai-${name}-hint-2.png` });
  await expect(box).toHaveAttribute("data-ready", "1");
  await btn.click();
  await expect(box).toHaveAttribute("data-level", "3");
  await expect(page.getByTestId("hint-step-3")).toContainText(near);
  expect((await play(page)).hintLevel).toBe(3);
  await page.screenshot({ path: `${SHOTS}/kintai-${name}-hint-3.png` });
}

async function yomu(page: Page) {
  await expect(page.getByTestId("kintai-missing")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/kintai-yomu-0.png` });
  await ladder(page, "yomu", "taikin", 2, "しるしは");
  for (let n = 0; n < 2; n += 1) {
    const q = await page.getByTestId("kintai-q").getAttribute("data-q");
    const opts = page.locator('[data-testid^="kintai-opt-"]');
    let wrong = -1;
    let right = -1;
    for (let i = 0; i < (await opts.count()); i += 1) {
      if ((await opts.nth(i).getAttribute("data-correct")) === "1") right = i;
      else if (wrong < 0) wrong = i;
    }
    await page.getByTestId(`kintai-opt-${wrong}`).click();
    await expect(page.getByTestId("kintai-fb")).toHaveAttribute("data-ok", "0");
    await expect(page.getByTestId("kintai-fb")).toContainText("不正解");
    await page.screenshot({ path: `${SHOTS}/kintai-yomu-${q}-wrong.png` });
    await page.getByTestId(`kintai-opt-${right}`).click();
    await expect(page.getByTestId("kintai-fb")).toHaveAttribute("data-ok", "1");
    if (n === 0) await page.getByTestId("kintai-next").click();
  }
  // 全部 正解したら 💡 は 消える
  await expect(page.getByTestId("hint-ladder")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/kintai-yomu-done.png` });
  await page.getByTestId("kintai-done").click();
}

async function nyuryoku(page: Page) {
  await expect(page.getByTestId("kintai-line")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/kintai-nyuryoku-0.png` });
  await ladder(page, "nyuryoku", "shukkin", 1, "けいは");
  // 1回目: 依頼の 時刻（もう 会社の 中）と、ランチの 時刻（長さで ない）
  await page.getByTestId("kintai-in").fill("14:00");
  await page.getByTestId("kintai-rest").fill("12:00");
  await page.getByTestId("kintai-check").click();
  await expect(page.getByTestId("kintai-mark-in")).toHaveText("✕");
  await expect(page.getByTestId("kintai-mark-rest")).toHaveText("✕");
  await expect(page.getByTestId("kintai-fix-in")).toContainText("前");
  await expect(page.getByTestId("kintai-fix-rest")).toContainText("では なく");
  await page.screenshot({ path: `${SHOTS}/kintai-nyuryoku-1-wrong.png` });
  await page.getByTestId("kintai-in").fill("８：３８");
  await page.getByTestId("kintai-rest").fill("1時間");
  await page.getByTestId("kintai-check").click();
  await expect(page.getByTestId("kintai-mark-in")).toHaveText("○");
  await expect(page.getByTestId("kintai-mark-rest")).toHaveText("○");
  await expect(page.getByTestId("kintai-stamp")).toBeVisible();
  await expect(page.getByTestId("hint-ladder")).toHaveCount(0);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/kintai-nyuryoku-2-ok.png` });
  await page.getByTestId("kintai-done").click();
}

async function dakoku(page: Page) {
  await expect(page.getByTestId("kintai-recorder")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/kintai-dakoku-0.png` });
  await expect(page.getByTestId("kintai-card")).toBeDisabled();
  await page.getByTestId("kintai-btn-in").click();
  await expect(page.getByTestId("kintai-fb")).toHaveAttribute("data-ok", "0");
  await expect(page.getByTestId("kintai-fb")).toContainText("不正解");
  await page.screenshot({ path: `${SHOTS}/kintai-dakoku-1-wrong.png` });
  await page.getByTestId("kintai-btn-out").click();
  await expect(page.getByTestId("kintai-card")).toBeEnabled();
  await page.screenshot({ path: `${SHOTS}/kintai-dakoku-2-card.png` });
  await page.getByTestId("kintai-card").click();
  await expect(page.getByTestId("kintai-worked")).toContainText("8:04");
  await expect(page.getByTestId("kintai-line-worked")).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/kintai-dakoku-3-done.png` });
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
  await page.goto(`/stage/kintai?fast=1${from ? `&from=${from}` : ""}`);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  // 声の 会話（キーが ある 人）。テストでは 声の 会話の 代わりを 置く
  if (voice)
    await page.evaluate(() => {
      (window as unknown as { __fakeLive: unknown }).__fakeLive = {
        answers: ["お先に 失礼します"],
        reply: "お疲れさまでした。また 明日。",
      };
    });
}

/** 台本を 最後まで 進める。返り値は 通った 画面・豆知識・見た 印。 */
async function runStage(page: Page, voice: boolean, tag: string) {
  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const wrongChoice = new Set<string>();
  const verdicts: string[] = [];
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-12。確かめる 中身は 同じ）
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 25 * 60 * 1000;
  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/kintai-${tag}-preview-${p.sectionId}.png` });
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
        await page.screenshot({ path: `${SHOTS}/kintai-${tag}-zz-certificate.png` });
        return { panels, tips, seen, verdicts };
      }
      if (p.panel.id === "kintai") {
        await expect(page.getByTestId("kintai")).toHaveAttribute("data-mode", p.panel.mode ?? "");
        if (p.panel.mode === "yomu") await yomu(page);
        else if (p.panel.mode === "nyuryoku") await nyuryoku(page);
        else if (p.panel.mode === "dakoku") await dakoku(page);
        await page.waitForTimeout(300);
        continue;
      }
      if (p.panel.id !== "talk") throw new Error(`知らない 画面: ${key}`);
      if (!voice) {
        // キーが 無い 人は「書いて 伝える」（選択式に しない）。1回目は あいさつが 足りない
        seen.add("write");
        await expect(page.getByTestId("talk-write")).toBeVisible();
        await page.getByTestId("talk-write-input").fill("さようなら");
        await page.getByTestId("talk-write-check").click();
        await expect(page.getByTestId("talk-write-retry")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/kintai-write-0-retry.png` });
        await page.getByTestId("talk-write-input").fill("お先に 失礼します。");
        await page.getByTestId("talk-write-check").click();
        await expect(page.getByTestId("talk-write-ok")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/kintai-write-1-ok.png` });
        await page.getByTestId("talk-write-next").click();
        await page.waitForTimeout(300);
        continue;
      }
      seen.add("talk");
      await page.getByTestId("talk-start").click();
      for (let i = 0; i < 30; i += 1) {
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
      await page.screenshot({ path: `${SHOTS}/kintai-talk-done.png` });
      await page.getByTestId("talk-next").click();
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/kintai-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        await page.waitForTimeout(1200);
        await page.screenshot({ path: `${SHOTS}/kintai-choice.png` });
        await page.getByTestId("choice-0").click();
        await page.waitForTimeout(500);
        expect((await play(page)).verdict?.ok).toBe(false);
        await page.screenshot({ path: `${SHOTS}/kintai-choice-wrong.png` });
      } else {
        await page.getByTestId(`choice-${correctOf(key)}`).click();
        await page.waitForTimeout(300);
      }
      continue;
    }
    if (p.verdict || p.line) {
      if (p.verdict && verdicts.at(-1) !== p.verdict.text) verdicts.push(p.verdict.text);
      const text = p.line?.text ?? "";
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/kintai-${tag}-stage-${p.sectionId}.png` });
      }
      for (const [mark, name] of [
        ["定時です", "clock"],
        ["ここまで", "hendy"],
        ["ロックされました", "lock"],
        ["外は 夕方", "dusk"],
        ["まだ 仕事を", "goodbye"],
      ] as const)
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/kintai-${tag}-fx-${name}.png` });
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
        await page.screenshot({ path: `${SHOTS}/kintai-${tag}-wait-${w.replace(":", "-")}.png` });
      }
      // 退勤の 機械の ことばの 印 → ことばの カード・なぜ？（ゲートの 時間）。台本は 進まない
      if (w === "click:time-recorder" && !seen.has("word-spot")) {
        seen.add("word-spot");
        expect(await targets(page)).toContain("word-taikin");
        await quest(page, "emit", "click:word-taikin");
        await expect(page.getByTestId("word-card")).toHaveAttribute("data-word", "taikin");
        await page.getByTestId("word-card-know").click();
        await expect(page.getByTestId("word-card")).toHaveCount(0);
        await quest(page, "emit", "click:why-kintai-gate");
        await expect(page.getByTestId("why")).toBeVisible();
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${SHOTS}/kintai-why-gate.png` });
        await page.getByTestId("why-close").click();
        await expect(page.getByTestId("why")).toHaveCount(0);
        seen.add("why-kintai-gate");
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

test("勤怠と 退勤の ステージを 最初から 最後まで 通す（声あり）", async ({ page }) => {
  test.setTimeout(26 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, true);
  const r = await runStage(page, true, "voice");
  expect(r.panels).toEqual([
    "kintai:yomu",
    "kintai:nyuryoku",
    "kintai:dakoku",
    "talk:kintai-osakini",
    "certificate:",
  ]);
  expect(r.tips).toEqual(["kintai-dakoku"]);
  for (const mark of ["talk", "word-spot", "why-kintai-gate", "lock", "dusk"])
    expect(r.seen.has(mark), mark).toBe(true);
  expect(r.verdicts.filter((v) => v.startsWith("不正解")).length).toBe(1);
  expect(r.verdicts).toContain("正解です。会社の 情報を 守ります。");
  expect(errors).toEqual([]);
});

test("勤怠と 退勤: キーが 無い 人は「お先に 失礼します」を 書いて 伝える（声なし）", async ({
  page,
}) => {
  test.setTimeout(5 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, false, "s04-taikin");
  const r = await runStage(page, false, "write");
  expect(r.panels).toEqual(["kintai:dakoku", "talk:kintai-osakini", "certificate:"]);
  expect(r.seen.has("write")).toBe(true);
  expect(r.seen.has("talk")).toBe(false);
  expect(errors).toEqual([]);
});
