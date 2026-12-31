import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { micReady, passListening, passWordPreview } from "./helpers";

/**
 * 週末の 京都（伏見稲荷大社。docs/design/13_週ごとの並び.md §6-1）を 最初から 最後まで 通す。
 * 京都駅で 停車駅の 表と 掲示板を 読んで 電車を 選ぶ（わざと 新快速・普通を 先に 押す）→ 奈良線の のりば（わざと JR京都線を 先に）→
 * 稲荷駅の 前の 大きい 鳥居で おじぎ → 手水舎（札を 見ながら ひしゃくで 2回）→ 本殿で お参りを する か 見る かを 選ぶ（ここでは する。お賽銭・鈴・おじぎ 2回・手を 2回・願いごと・おじぎ）→
 * 千本鳥居で 田中さん（架空の 人）が 道の まん中で 止まる → はしで 写真（わざと まん中を 先に）→ おみやげ → 月曜日に ヘンディさんへ 週末の 話 → 修了証。
 * 声あり（キーが ある 人。声の 会話の 代わりを 置く）と、声なし（書いて 伝える）の 2つ。
 * GitHub の 遅い 機械では 1本に 20分 こえて 時間切れに なった（2026-12-30）ので、それぞれを 本殿の 前（s04-omairi）で 2つに 分けた。
 * 前半は 次の 場面に 入った 所まで、後半は その 場面から 修了証まで。確かめる 中身は 分ける 前と 同じ。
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
  focus?: string | null;
};

type StageJson = {
  sections: { beats: { t: string; prompt?: string; options?: { correct?: boolean }[] }[] }[];
};
const stage = JSON.parse(
  readFileSync(new URL("../content/stages/kyoto.json", import.meta.url), "utf8"),
) as StageJson;
const correctOf = (prompt: string) =>
  stage.sections
    .flatMap((s) => s.beats)
    .find((b) => b.t === "choice" && b.prompt === prompt)!
    .options!.findIndex((o) => o.correct);
/** どれを 選んでも 進む 問い（お参りを する・見る）。 */
const free = (prompt: string) =>
  stage.sections
    .flatMap((s) => s.beats)
    .find((b) => b.t === "choice" && b.prompt === prompt)!
    .options!.every((o) => o.correct);

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const targets = (page: Page) =>
  page.evaluate(() =>
    Object.keys(
      (
        window as unknown as { __quest: { layout: () => { targets: Record<string, unknown> } } }
      ).__quest.layout().targets,
    ),
  );
const quest = (page: Page, fn: string, arg?: string) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: string) => void> }).__quest[f!]?.(a),
    [fn, arg] as const,
  );

/** わざと 先に 押す まちがい（待って いる 出来事 → まちがいの 出来事）。 */
const WRONG: Record<string, string[]> = {
  "click:train-2": ["click:train-1", "click:train-3"],
  "click:stairs-nara": ["click:stairs-kyoto"],
  "click:photo-side": ["click:photo-mid"],
};

/** 声の 会話の 代わり（1回目は 足りない 言い方 → 2回目で 合格）。 */
const FAKE: Record<string, { answers: string[]; reply: string }> = {
  "kyoto-negai": {
    answers: ["日本語が 上手に なりたい", "日本語が 上手に なりますように"],
    reply: "すてきな 願いですね。",
  },
  "kyoto-shumatsu": {
    answers: ["あしたです", "京都の 伏見稲荷大社へ 行きました", "鳥居が きれいでした"],
    reply: "伏見稲荷、いいですね！",
  },
};

/** 書いて 伝える（キーが 無い 人）。1回目は 足りない → 2回目で 伝わる。 */
const WRITE: Record<string, [string, string]> = {
  "kyoto-negai": ["日本語が 上手に なりたいです。", "日本語が 上手に なりますように。"],
  "kyoto-shumatsu": ["あしたです。", "京都の 伏見稲荷大社へ 行きました。鳥居が きれいでした。"],
};

async function talkVoice(page: Page, mode: string) {
  await page.evaluate((f) => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = f;
  }, FAKE[mode]!);
  await page.getByTestId("talk-start").click();
  for (let i = 0; i < 60; i += 1) {
    await page.waitForTimeout(500);
    if (await page.getByTestId("talk-next").isVisible()) break;
    const mic = page.getByTestId("talk-mic");
    if (await micReady(mic)) {
      await mic.click();
      await page.waitForTimeout(300);
      await mic.click();
      await page.waitForTimeout(900);
    }
  }
  await page.screenshot({ path: `${SHOTS}/kyoto-voice-talk-${mode}.png` });
  await page.getByTestId("talk-next").click();
}

async function talkWrite(page: Page, mode: string) {
  const [bad, good] = WRITE[mode]!;
  await expect(page.getByTestId("talk-write")).toBeVisible();
  await page.getByTestId("talk-write-input").fill(bad);
  await page.getByTestId("talk-write-check").click();
  await expect(page.getByTestId("talk-write-retry")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/kyoto-write-${mode}-0-retry.png` });
  await page.getByTestId("talk-write-input").fill(good);
  await page.getByTestId("talk-write-check").click();
  await expect(page.getByTestId("talk-write-ok")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/kyoto-write-${mode}-1-ok.png` });
  await page.getByTestId("talk-write-next").click();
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
  await page.goto(`/stage/kyoto?fast=1${from ? `&from=${from}` : ""}`);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  if (voice)
    await page.evaluate(() => {
      (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: [] };
    });
}

/** その 場面で 押せる 物（3D の Interactable）が 置かれて いるか。 */
const NEED_TARGETS: Record<string, string[]> = {
  "click:hyo": ["hyo", "train-1", "train-2", "train-3", "stairs-kyoto", "stairs-nara"],
  "click:torii-big": ["torii-big", "chozuya", "hishaku", "honden", "saisen", "suzu", "senbon"],
  "click:photo-side": ["photo-mid", "photo-side", "omiyage"],
  "click:hendy": ["hendy"],
};

/** 修了証まで 進む。stopAt を わたすと、その 場面に 入った 所で 止める。 */
async function runStage(page: Page, voice: boolean, stopAt?: string) {
  const tag = voice ? "voice" : "write";
  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const waits: string[] = [];
  const verdicts: string[] = [];
  const wrongChoice = new Set<string>();
  const wrongDone = new Set<string>();
  // CI の 遅い 機械では 8分 近く かかる（2026-12-12。確かめる 中身は 同じ）
  const deadline = Date.now() + 20 * 60 * 1000; // CI が 重い ときの 分も 見こむ（16分で 切れた。2026-12-18）
  while (Date.now() < deadline) {
    const p = await play(page);
    if (stopAt && p.sectionId === stopAt) return { panels, tips, waits, verdicts };
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/kyoto-${tag}-preview-${p.sectionId}.png` });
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
    // 1文ずつ 聞いて 打つ 練習（全部の 文を 打つ）
    if (p.panel?.id === "listening-lines") {
      await passListening(page, p.panel.mode!);
      await page.waitForTimeout(300);
      continue;
    }
    if (p.panel) {
      const key = `${p.panel.id}:${p.panel.mode ?? ""}`;
      if (panels.at(-1) !== key) panels.push(key);
      await page.waitForTimeout(500);
      if (p.panel.id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${SHOTS}/kyoto-${tag}-zz-certificate.png` });
        return { panels, tips, waits, verdicts };
      }
      if (p.panel.id === "talk") {
        if (voice) await talkVoice(page, p.panel.mode!);
        else await talkWrite(page, p.panel.mode!);
      } else throw new Error(`知らない 画面: ${key}`);
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      if (!voice) await page.screenshot({ path: `${SHOTS}/kyoto-${tag}-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${SHOTS}/kyoto-${tag}-choice-${wrongChoice.size}.png` });
        const wrong = correctOf(key) === 0 ? 1 : 0;
        await page.getByTestId(`choice-${wrong}`).click();
        await page.waitForTimeout(500);
        if (free(key)) continue;
        expect((await play(page)).verdict?.ok).toBe(false);
        await expect(page.getByText("不正解").first()).toBeVisible();
      } else {
        await page.getByTestId(`choice-${correctOf(key)}`).click();
        await page.waitForTimeout(300);
      }
      continue;
    }
    if (p.verdict || p.line) {
      if (p.verdict && verdicts.at(-1) !== p.verdict.text) {
        verdicts.push(p.verdict.text);
        if (!voice) {
          await page.waitForTimeout(700);
          await page.screenshot({ path: `${SHOTS}/kyoto-${tag}-verdict-${verdicts.length}.png` });
        }
      }
      const text = p.line?.text ?? "";
      if (text.includes("%")) await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/kyoto-${tag}-stage-${p.sectionId}.png` });
      }
      // 見せ場（掲示板と 表・鳥居・手水の 札・本殿・田中さん・写真・おみやげ・月曜日）を 写真に 残す
      for (const [mark, name] of [
        ["● の 駅に", "hyo"],
        ["掲示板で、乗る", "board"],
        ["ガイドさんの 案内", "torii"],
        ["手順が、札に", "chozu-sign"],
        ["きれいに なりました", "chozu-done"],
        ["まず、お賽銭", "honden"],
        ["あの 人は 田中さん", "tanaka"],
        ["赤い 鳥居が ずっと", "photo"],
        ["いらっしゃいませ", "shop"],
        ["週末の 話を、先輩に", "monday"],
      ] as const)
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1600);
          await page.screenshot({ path: `${SHOTS}/kyoto-${tag}-fx-${name}.png` });
        }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      const need = NEED_TARGETS[w];
      if (need && !seen.has(`need-${w}`)) {
        seen.add(`need-${w}`);
        await expect.poll(async () => targets(page)).toEqual(expect.arrayContaining(need));
      }
      const n = waits.filter((x) => x === w).length;
      const key = `${w}#${n}`;
      if (!seen.has(`wait-${key}`)) {
        seen.add(`wait-${key}`);
        waits.push(w);
        // 表を 見つける 目当ては 自動、電車を 選ぶ 目当ては 3段目だけ 手で 開く。
        if (w === "click:hyo" || w === "click:train-2") {
          // 同じ 目当てに もどった 2回目は、1回目に 開いた 3段目が 出た まま（学生が 開いた 段は 残す）
          if (w === "click:train-2" && n === 0) {
            const near = page.getByTestId("objective-near-toggle");
            await expect(near).toBeVisible({ timeout: 15000 });
            await expect(page.getByTestId("hint-step-3")).toHaveCount(0);
            await near.click();
          }
          await expect.poll(async () => (await play(page)).hintLevel, { timeout: 15000 }).toBe(3);
          await page.waitForTimeout(500);
          await page.screenshot({
            path: `${SHOTS}/kyoto-${tag}-ladder-${w.replace(":", "-")}.png`,
          });
        }
        await page.waitForTimeout(1200);
        await page.screenshot({
          path: `${SHOTS}/kyoto-${tag}-wait-${waits.length}-${w.replace(":", "-")}.png`,
        });
      }
      const wrong = (WRONG[w] ?? []).find((x) => !wrongDone.has(x));
      if (wrong) {
        wrongDone.add(wrong);
        await quest(page, "emit", wrong);
        await page.waitForTimeout(300);
        continue;
      }
      if (w.startsWith("emote:")) {
        // 画面の 下の ボタンを 押す（自分が おじぎ・手を たたく）
        const btn = page.getByTestId(w.replace(":", "-"));
        await expect(btn).toBeVisible();
        if (!seen.has(`btn-${w}`)) {
          seen.add(`btn-${w}`);
          await page.screenshot({ path: `${SHOTS}/kyoto-${tag}-${w.replace(":", "-")}.png` });
        }
        await btn.click();
        await page.waitForTimeout(1600);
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

/** 2つに 分ける 所（本殿で お参りを する 場面）。 */
const HALF = "s04-omairi";

// まちがえた あとは、同じ 目当てを もう一度 待つ（電車 2回・のりば 1回・写真 1回 まちがえる）
const FIRST = {
  panels: [] as string[],
  tips: ["fushimi-inari", "torii-rei", "temizu"],
  waits: [
    "click:hyo",
    "click:train-2",
    "click:train-2",
    "click:train-2",
    "click:stairs-nara",
    "click:stairs-nara",
    "click:torii-big",
    "emote:bow",
    "click:chozuya",
    "click:hishaku",
    "click:hishaku",
  ],
};
const SECOND = {
  panels: ["talk:kyoto-negai", "talk:kyoto-shumatsu", "certificate:"],
  tips: ["sanpai", "shashin-manner", "omiyage"],
  waits: [
    "click:honden",
    "click:saisen",
    "click:suzu",
    "emote:bow",
    "emote:bow",
    "emote:clap",
    "emote:clap",
    "emote:bow",
    "click:senbon",
    "click:photo-side",
    "click:photo-side",
    "click:omiyage",
    "click:hendy",
  ],
};

for (const voice of [false, true]) {
  const who = voice ? "声の 会話（キーが ある 人）" : "声なし・書いて 伝える";

  test(`週末の 京都 前半: 京都駅から 手水舎まで（${who}）`, async ({ page }) => {
    test.setTimeout(21 * 60 * 1000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await setup(page, voice);
    const r = await runStage(page, voice, HALF);
    expect(r.panels).toEqual(FIRST.panels);
    expect(r.tips).toEqual(FIRST.tips);
    expect(r.waits).toEqual(FIRST.waits);
    // まちがい: 掲示板 2つ ＋ のりば 1つ
    expect(r.verdicts.filter((v) => v.startsWith("不正解")).length).toBe(3);
    expect(r.verdicts.filter((v) => v.startsWith("正解")).length).toBe(1);
    expect(errors).toEqual([]);
  });

  test(`週末の 京都 後半: 本殿から 修了証まで（${who}）`, async ({ page }) => {
    test.setTimeout(21 * 60 * 1000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await setup(page, voice, HALF);
    const r = await runStage(page, voice);
    expect(r.panels).toEqual(SECOND.panels);
    expect(r.tips).toEqual(SECOND.tips);
    expect(r.waits).toEqual(SECOND.waits);
    // まちがい: 写真 1つ（お参りを する・見る は、どちらも まちがいに しない）
    expect(r.verdicts.filter((v) => v.startsWith("不正解")).length).toBe(1);
    expect(r.verdicts.filter((v) => v.startsWith("正解")).length).toBe(1);
    // クリアが 保存される
    const saved = await page.evaluate(() => localStorage.getItem("nexmax-it-quest:game") ?? "");
    expect(JSON.parse(saved).state.stages.kyoto.cleared).toBe(true);
    expect(errors).toEqual([]);
  });
}
