import { expect, test, type Page } from "@playwright/test";
import { passAi, passAiTell, passManga, passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 1日目の 午後「先輩の 依頼」（docs/design/12_1日目の流れ.md §5-3）を 最初から 最後まで 通す。
 * ヘンディさんの 依頼を 声で 聞く → 何を たのまれたか（選ぶ）→ 自分の 席で 下書きの メモに「？」を 置く（1回目は まちがえる・3段の ヒント）→
 * ヘンディさんに 3つ 質問する（キーが ある 人 = にせの 声 / キーが 無い 人 = 書いて 伝える）→ 札で メモを うめる（1回目は まちがえる）→
 * イシューで「よろしいですか」と 確認（1回目は 足りない）→ 田中さんの 話（選ぶ）→ AI に わたす（1回目は 依頼の 文だけ）→ 修了証。
 * 町の 建物（ステージ選択）からの 入口は e2e/town3d.spec.ts で 見る。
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
  hintLevel?: number;
};

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, arg?: string) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: string) => void> }).__quest[f!]?.(a),
    [fn, arg] as const,
  );

/** 選ぶ 問題の 正解（問いの 一部 → 正解の 文の 一部）。1回目は ほかの 答えを 押す。 */
const RIGHT: [string, string][] = [
  ["たのみましたか", "ボタンを 足す"],
  ["すれば よかった", "聞く"],
];

async function setup(page: Page) {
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
}

async function shot(page: Page, name: string) {
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${SHOTS}/irai-${name}.png` });
}

/** 依頼を 聞く（字は 聞いた あとに 出る）。 */
async function kiku(page: Page) {
  await expect(page.getByTestId("irai-request")).toHaveCount(0);
  await shot(page, "kiku-0");
  await page.getByTestId("irai-listen").click();
  await expect(page.getByTestId("irai-request")).toContainText("ボタン");
  await shot(page, "kiku-1-heard");
  await page.getByTestId("irai-next").click();
}

/** 足りない 所に「？」（1回目: 何を と いつまで → ✕。3段の ヒント → 正解）。 */
async function hatena(page: Page) {
  await shot(page, "hatena-0");
  await page.getByTestId("irai-field-nani").click();
  await page.getByTestId("irai-field-itsu").click();
  await page.getByTestId("irai-check").click();
  const fb = page.getByTestId("irai-fb");
  await expect(fb).toHaveAttribute("data-ok", "0");
  await expect(fb).toContainText("不正解");
  await expect(page.getByTestId("irai-mark-nani")).toHaveText("✕");
  await expect(page.getByTestId("irai-mark-doko")).toHaveText("✕");
  await expect(page.getByTestId("irai-mark-itsu")).toHaveText("✓");
  await shot(page, "hatena-1-wrong");
  // 3段の ヒント（1 ことば → 2 いつまでの 欄が 光る → 3 答えに 近い）
  const ladder = page.getByTestId("hint-ladder");
  const btn = page.getByTestId("hint-ladder-btn");
  await btn.click();
  await expect(ladder).toHaveAttribute("data-level", "1");
  await expect(page.getByTestId("hint-word-irai")).toBeVisible();
  await expect(ladder).toHaveAttribute("data-ready", "1");
  await btn.click();
  await expect(page.locator('[data-hint-on="1"]')).toHaveCount(1);
  await shot(page, "hatena-2-look");
  await expect(ladder).toHaveAttribute("data-ready", "1");
  await btn.click();
  await expect(page.getByTestId("hint-step-3")).toContainText("場所");
  await shot(page, "hatena-3-near");
  // 直す: 何を から はずし、どこに・OK に 置く
  await page.getByTestId("irai-field-nani").click();
  await page.getByTestId("irai-field-doko").click();
  await page.getByTestId("irai-field-ok").click();
  await page.getByTestId("irai-check").click();
  await expect(fb).toHaveAttribute("data-ok", "1");
  await expect(page.getByTestId("hint-ladder")).toHaveCount(0);
  await expect(page.locator("[data-hint-on]")).toHaveCount(0);
  await shot(page, "hatena-4-ok");
  expect((await play(page)).hintLevel).toBe(3);
  await page.getByTestId("irai-next").click();
}

/** 札で メモを うめる（1回目: どこに を まちがえる）。 */
async function memo(page: Page) {
  await shot(page, "memo-0");
  await page.getByTestId("irai-chip-doko-ng").click();
  await page.getByTestId("irai-chip-itsu-ok").click();
  await page.getByTestId("irai-chip-ok-ok").click();
  await page.getByTestId("irai-check").click();
  const fb = page.getByTestId("irai-fb");
  await expect(fb).toHaveAttribute("data-ok", "0");
  await expect(page.getByTestId("irai-mark-doko")).toHaveText("✕");
  await shot(page, "memo-1-wrong");
  await page.getByTestId("irai-field-doko").click();
  await page.getByTestId("irai-chip-doko-ok").click();
  await page.getByTestId("irai-check").click();
  await expect(fb).toHaveAttribute("data-ok", "1");
  await expect(page.getByTestId("irai-ready")).toBeVisible();
  await shot(page, "memo-2-ok");
  await page.getByTestId("irai-next").click();
}

/** イシューで 確認（1回目は 足りない）。 */
async function tickets(page: Page) {
  await shot(page, "ticket-0");
  await page.getByTestId("ticket-row-9").click();
  await page.getByTestId("ticket-input").fill("分かりました。");
  await page.getByTestId("ticket-send").click();
  await expect(page.getByTestId("ticket-miss")).toBeVisible();
  await shot(page, "ticket-1-miss");
  await page
    .getByTestId("ticket-input")
    .fill("一覧の 右上に、書く ボタンを 足します。あしたの 3時までです。これで よろしいですか。");
  await page.getByTestId("ticket-send").click();
  await expect(page.getByTestId("ticket-done")).toBeVisible();
  await shot(page, "ticket-2-ok");
  await page.getByTestId("ticket-done").click();
}

async function tanaka(page: Page) {
  await expect(page.getByTestId("irai-tanaka-log")).toContainText("田中");
  await shot(page, "tanaka");
  await page.getByTestId("irai-next").click();
}

/** AI に わたす（1回目は 依頼の 文だけ → ボタンが 下に できる）。 */
async function ai(page: Page) {
  await shot(page, "ai-0");
  await page.getByTestId("irai-ai-short").click();
  await expect(page.getByTestId("irai-ai-again")).toBeVisible();
  await expect(page.getByTestId("irai-portal-button-shita")).toBeVisible();
  await expect(page.getByTestId("irai-fb")).toHaveAttribute("data-ok", "0");
  await shot(page, "ai-1-short");
  await page.getByTestId("irai-ai-again").click();
  await expect(page.getByTestId("irai-ai-short")).toBeDisabled();
  await page.getByTestId("irai-ai-memo").click();
  const btn = page.getByTestId("irai-portal-button-migiue");
  await expect(btn).toBeEnabled();
  await shot(page, "ai-2-memo");
  await btn.click();
  await expect(page.getByTestId("irai-portal-form")).toBeVisible();
  await expect(page.getByTestId("irai-ai-done")).toBeVisible();
  await shot(page, "ai-3-done");
  await page.getByTestId("irai-next").click();
}

/** 質問の 会話（キーが ある 人 = にせの 声）。 */
async function talkVoice(page: Page, mode: string) {
  await expect(page.getByTestId("talk-start")).toBeVisible();
  await page.getByTestId("talk-start").click();
  // 質問する 練習: 札は「質問しよう」。聞き方の 型が はじめから 見える（ヒントの ボタンは 無い）
  await expect(page.getByTestId("talk-pattern")).toContainText("か。」");
  await expect(page.getByTestId("talk-panel")).toContainText("しよう");
  await expect(page.getByTestId("talk-hint")).toHaveCount(0);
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
      await shot(page, `talk-${mode}-${i}`);
    }
  }
  await expect(page.getByTestId("talk-next")).toBeVisible();
  await shot(page, `talk-${mode}-done`);
  await page.getByTestId("talk-next").click();
}

/** 質問を 書いて 伝える（キーが 無い 人。1回目は 足りない 文）。 */
const WRITE: Record<string, [string, string]> = {
  "irai-doko": ["ボタンを 足しますか", "ボタンは どこに 足しますか"],
  "irai-itsu": ["分かりました", "締め切りは いつまでですか"],
  "irai-ok": ["ボタンは 青ですか", "押すと、どう なりますか"],
};
async function talkWrite(page: Page, mode: string) {
  const [miss, ok] = WRITE[mode]!;
  await expect(page.getByTestId("talk-write")).toBeVisible();
  // 質問する 練習: 札は「質問しよう」。聞き方の 型（「〜は どこに 〜ますか。」など）が はじめから 見える
  await expect(page.getByTestId("talk-write")).toContainText("しよう");
  await expect(page.getByTestId("talk-write")).not.toContainText("えよう");
  await expect(page.getByTestId("talk-pattern")).toContainText("か。」");
  await page.getByTestId("talk-write-input").fill(miss);
  await page.getByTestId("talk-write-check").click();
  await expect(page.getByTestId("talk-write-retry")).toBeVisible();
  await shot(page, `write-${mode}-miss`);
  await page.getByTestId("talk-write-input").fill(ok);
  await page.getByTestId("talk-write-check").click();
  await expect(page.getByTestId("talk-write-ok")).toBeVisible();
  await shot(page, `write-${mode}-ok`);
  await page.getByTestId("talk-write-next").click();
}

async function run(page: Page, voice: boolean, from?: string) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page);
  await page.goto(`/stage/irai?fast=1${from ? `&from=${from}` : ""}`);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  if (voice)
    await page.evaluate(() => {
      (window as unknown as { __fakeLive: unknown }).__fakeLive = {
        // どこに は 1回目に 足りない 答え（もう一度 言う）
        answers: [
          "ボタンです",
          "ボタンは どこに 足しますか",
          "締め切りは いつまでですか",
          "押すと どう なりますか",
        ],
        reply: "はい",
      };
    });

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const wrongChoice = new Set<string>();
  const verdicts: string[] = [];
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 25 * 60 * 1000;
  const prefix = voice ? "voice" : "write";

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await shot(page, `${prefix}-preview-${p.sectionId}`);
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
      await page.waitForTimeout(400);
      if (p.panel.id === "ai") {
        await passAi(page, p.panel.mode!, `${SHOTS}/irai-${prefix}`);
        continue;
      }
      if (key.startsWith("tsutaeru:ai-")) {
        await passAiTell(page, p.panel.mode!, `${SHOTS}/irai-${prefix}`);
        continue;
      }
      if (p.panel.id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await shot(page, `${prefix}-zz-certificate`);
        expect(errors).toEqual([]);
        return { panels, tips, verdicts, seen };
      }
      if (p.panel.id === "manga") {
        await passManga(page, p.panel.mode!);
        continue;
      }
      if (p.panel.id === "irai") {
        const m = p.panel.mode;
        if (m === "kiku") await kiku(page);
        else if (m === "hatena") await hatena(page);
        else if (m === "memo") await memo(page);
        else if (m === "tanaka") await tanaka(page);
        else if (m === "ai") await ai(page);
        else throw new Error(`知らない 依頼の 画面: ${m}`);
        continue;
      }
      if (p.panel.id === "tickets") {
        await tickets(page);
        continue;
      }
      if (p.panel.id === "talk") {
        if (voice) await talkVoice(page, p.panel.mode ?? "");
        else await talkWrite(page, p.panel.mode ?? "");
        continue;
      }
      throw new Error(`知らない 画面: ${key}`);
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await shot(page, `tip-${p.tip}`);
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      const right = RIGHT.find(([q]) => key.includes(q))?.[1];
      if (!right) throw new Error(`知らない 問い: ${key}`);
      const k = p.choice.options.findIndex((o) => o.includes(right));
      expect(k).toBeGreaterThanOrEqual(0);
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        await shot(page, `${prefix}-choice-${wrongChoice.size}`);
        await page.getByTestId(`choice-${k === 0 ? 1 : 0}`).click();
        await page.waitForTimeout(400);
        expect((await play(page)).verdict?.ok).toBe(false);
        await shot(page, `${prefix}-choice-${wrongChoice.size}-wrong`);
      } else {
        await page.getByTestId(`choice-${k}`).click();
        await page.waitForTimeout(300);
      }
      continue;
    }
    if (p.verdict || p.line) {
      if (p.verdict && verdicts.at(-1) !== p.verdict.text) verdicts.push(p.verdict.text);
      if (p.line?.text.includes("%"))
        await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1200);
        await shot(page, `${prefix}-stage-${p.sectionId}`);
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (!seen.has(`wait-${w}-${p.sectionId}`)) {
        seen.add(`wait-${w}-${p.sectionId}`);
        await page.waitForTimeout(900);
        await shot(page, `${prefix}-wait-${p.sectionId}`);
      }
      // 日本の なぜ？（モニターの 横）。台本は 進まない
      if (w === "click:my-desk" && !seen.has("why")) {
        seen.add("why");
        await quest(page, "emit", "click:why-irai-mijikai");
        await expect(page.getByTestId("why")).toBeVisible();
        await shot(page, "why");
        await page.getByTestId("why-close").click();
        await expect(page.getByTestId("why")).toHaveCount(0);
        expect((await play(page)).waitingFor).toBe(w);
        continue;
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
}

test("先輩の 依頼を 最初から 最後まで 通す（キーが ある 人: 声で 質問）", async ({ page }) => {
  test.setTimeout(26 * 60 * 1000);
  const r = await run(page, true);
  expect(r.panels).toEqual([
    "irai:kiku",
    "irai:hatena",
    "talk:irai-doko",
    "talk:irai-itsu",
    "talk:irai-ok",
    "irai:memo",
    "tickets:irai",
    "irai:tanaka",
    "irai:ai",
    "tsutaeru:ai-irai",
    "manga:kuuki",
    "certificate:",
  ]);
  expect(r.tips).toEqual(["irai-kiku", "irai-kakunin"]);
  expect(r.seen.has("why")).toBe(true);
  expect(r.verdicts.filter((v) => v.startsWith("不正解")).length).toBe(2);
});

test("キーが 無い 人は、質問を 書いて 伝える（質問の 場面から）", async ({ page }) => {
  test.setTimeout(10 * 60 * 1000);
  const r = await run(page, false, "s03-shitsumon");
  expect(r.panels).toEqual([
    "talk:irai-doko",
    "talk:irai-itsu",
    "talk:irai-ok",
    "irai:memo",
    "tickets:irai",
    "irai:tanaka",
    "irai:ai",
    "tsutaeru:ai-irai",
    "manga:kuuki",
    "certificate:",
  ]);
});
