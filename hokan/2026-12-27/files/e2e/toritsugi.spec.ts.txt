import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { micReady, passWordPreview } from "./helpers";

/**
 * 2日目の 朝「電話の 取り次ぎ」（docs/design/12_1日目の流れ.md §1-10-1）を 最初から 最後まで 通す。
 * ヘンディさんに 昨日の お礼（声か 書く）→ ヘンディさんは コンビニへ → 田中さんの 電話の 出方（選ぶ）→ 電話に 出る（名乗り）→
 * 「少々 お待ち ください」→ 保留 → ヘンディさんの 席を 見る → 田中さんの 言い方（選ぶ）→ 電話に もどる →
 * 「席を 外して おります」「折り返し お電話 いたしましょうか」→ 用件を 聞きとる（選ぶ）→ メモ（だれから・用件）→
 * もどった ヘンディさんに 伝える → 折り返しの 電話 → 修了証。
 * 選ぶ 問題・書く 問題は、どれも 1回目に わざと まちがえる。
 * 声あり（キーが ある 人。声の 会話の 代わりを 置く）と、声なし（キーが 無い 人は 書いて 伝える）の 2つ。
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
  readFileSync(new URL("../content/stages/toritsugi.json", import.meta.url), "utf8"),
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

/** 声の 会話の 代わり（1回目は 足りない 言い方 → 2回目で 合格）。 */
const FAKE: Record<string, { answers: string[]; reply: string }> = {
  "morning-thanks": {
    answers: ["ありがとう", "この前は ありがとう ございました"],
    reply: "いいえ。今日も いっしょに がんばりましょう。",
  },
  "toritsugi-nanori": {
    answers: ["もしもし", "お電話 ありがとう ございます。ネクストメイクの ソクです"],
    reply: "Aobaの 山本です。",
  },
  "toritsugi-shosho": {
    answers: ["はい", "ヘンディですね。少々 お待ち ください"],
    reply: "はい。",
  },
  "toritsugi-seki": {
    answers: [
      "ヘンディさんは いません",
      "申し訳 ございません。ヘンディは ただいま 席を 外して おります",
      "折り返し お電話 いたしましょうか",
    ],
    reply: "はい、お願いします。",
  },
  "toritsugi-tsutaeru": {
    answers: [
      "Aobaの 山本社長から お電話が ありました",
      "ホームページの 地図の 件です。折り返しを お願いします",
    ],
    reply: "ありがとう ございます。",
  },
};

/** 書いて 伝える（キーが 無い 人）。1回目は 足りない → 2回目で 伝わる。 */
const WRITE: Record<string, [string, string]> = {
  "morning-thanks": ["ありがとう。", "この前は ありがとう ございました。"],
  "toritsugi-nanori": [
    "もしもし、ソクです。",
    "お電話 ありがとう ございます。ネクストメイクの ソクです。",
  ],
  "toritsugi-shosho": ["はい。", "少々 お待ち ください。"],
  "toritsugi-seki": [
    "ヘンディは いません。",
    "申し訳 ございません。ヘンディは ただいま 席を 外して おります。折り返し お電話 いたしましょうか。",
  ],
  "toritsugi-tsutaeru": [
    "電話が ありました。",
    "Aobaの 山本社長から お電話が ありました。ホームページの 地図の 件です。",
  ],
};

async function memo(page: Page, tag: string) {
  const fill = async (v: Record<string, string>) => {
    for (const [id, text] of Object.entries(v))
      await page.getByTestId(`dengon-input-${id}`).fill(text);
  };
  await expect(page.getByTestId("dengon")).toBeVisible();
  // 欄は 2つだけ（だれから・用件）。左に 電話で 聞いた ことと、田中さんの だめな メモ
  await expect(page.locator('[data-testid^="dengon-input-"]')).toHaveCount(2);
  await expect(page.getByTestId("dengon-call")).toContainText("ホームページ");
  await expect(page.getByTestId("dengon-draft")).toContainText("田中");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/toritsugi-${tag}-memo-1-write.png` });
  await fill({ dare: "だれかから 電話。", ken: "ホームページの 地図" });
  await page.getByTestId("dengon-check").click();
  await expect(page.getByTestId("dengon-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("dengon-verdict")).toContainText("不合格");
  await expect(page.getByTestId("dengon-item-dare")).toHaveAttribute("data-status", "missing");
  await expect(page.getByTestId("dengon-item-ken")).toHaveAttribute("data-status", "ok");
  await page.screenshot({ path: `${SHOTS}/toritsugi-${tag}-memo-2-fail.png` });
  await fill({ dare: "Aobaの 山本社長" });
  await page.getByTestId("dengon-check").click();
  await expect(page.getByTestId("dengon-verdict")).toHaveAttribute("data-ok", "true");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/toritsugi-${tag}-memo-3-pass.png` });
  await page.getByTestId("dengon-next").click();
}

async function talkVoice(page: Page, mode: string) {
  await page.evaluate((f) => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = f;
  }, FAKE[mode]!);
  await page.getByTestId("talk-start").click();
  for (let i = 0; i < 50; i += 1) {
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
  // 山本社長は 会話の 中で 名乗る（すぐ あとの 同じ セリフは 出さない）
  if (mode === "toritsugi-nanori")
    await expect(page.getByTestId("talk-partner")).toContainText(/Aobaの\s*山/);
  await page.screenshot({ path: `${SHOTS}/toritsugi-voice-talk-${mode}.png` });
  await page.getByTestId("talk-next").click();
}

async function talkWrite(page: Page, mode: string) {
  const [bad, good] = WRITE[mode]!;
  await expect(page.getByTestId("talk-write")).toBeVisible();
  await page.getByTestId("talk-write-input").fill(bad);
  await page.getByTestId("talk-write-check").click();
  await expect(page.getByTestId("talk-write-retry")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/toritsugi-write-${mode}-0-retry.png` });
  await page.getByTestId("talk-write-input").fill(good);
  await page.getByTestId("talk-write-check").click();
  await expect(page.getByTestId("talk-write-ok")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/toritsugi-write-${mode}-1-ok.png` });
  await page.getByTestId("talk-write-next").click();
}

/** 3段の ヒント（1 ことば → 2 見る 所の 矢印 → 3 答えに 近い）。目当ての 吹き出しで 出る（?fast=1 で 早い）。 */
async function waitLadder(page: Page) {
  await expect.poll(async () => (await play(page)).hintLevel, { timeout: 15000 }).toBe(3);
}

async function setup(page: Page, voice: boolean) {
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
  await page.goto("/stage/toritsugi?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  if (voice)
    await page.evaluate(() => {
      (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: [] };
    });
}

async function runStage(page: Page, voice: boolean) {
  const tag = voice ? "voice" : "write";
  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const waits: string[] = [];
  const verdicts: { ok: boolean; text: string }[] = [];
  const wrongChoice = new Set<string>();
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-12。確かめる 中身は 同じ）
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 21 * 60 * 1000;
  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/toritsugi-${tag}-preview-${p.sectionId}.png` });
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
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${SHOTS}/toritsugi-${tag}-zz-certificate.png` });
        return { panels, tips, waits, verdicts, seen };
      }
      if (p.panel.id === "dengon") await memo(page, tag);
      else if (p.panel.id === "talk") {
        if (voice) await talkVoice(page, p.panel.mode!);
        else await talkWrite(page, p.panel.mode!);
      } else throw new Error(`知らない 画面: ${key}`);
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/toritsugi-${tag}-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${SHOTS}/toritsugi-${tag}-choice-${wrongChoice.size}.png` });
        const wrong = correctOf(key) === 0 ? 1 : 0;
        await page.getByTestId(`choice-${wrong}`).click();
        await page.waitForTimeout(500);
        expect((await play(page)).verdict?.ok).toBe(false);
        await expect(page.getByText("不正解").first()).toBeVisible();
        await page.screenshot({
          path: `${SHOTS}/toritsugi-${tag}-choice-${wrongChoice.size}-wrong.png`,
        });
      } else {
        await page.getByTestId(`choice-${correctOf(key)}`).click();
        await page.waitForTimeout(300);
      }
      continue;
    }
    if (p.verdict || p.line) {
      if (p.verdict && verdicts.at(-1)?.text !== p.verdict.text) verdicts.push(p.verdict);
      const text = p.line?.text ?? "";
      if (text.includes("%")) await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/toritsugi-${tag}-stage-${p.sectionId}.png` });
      }
      // 電話（ことばの 札）・保留中・空いた 席・もどった ヘンディさん・折り返しの 電話を 写真に 残す
      for (const [mark, name] of [
        ["いつも お世話に なって おります", "phone"],
        ["保留中です", "hold"],
        ["まだ もどって", "empty-seat"],
        ["もどりました", "back"],
        ["ネクストメイクの ヘンディです", "hendy-call"],
      ] as const)
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/toritsugi-${tag}-fx-${name}.png` });
        }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      const n = waits.filter((x) => x === w).length;
      const key = `${w}#${n}`;
      if (!seen.has(`wait-${key}`)) {
        seen.add(`wait-${key}`);
        waits.push(w);
        // はじめの 目当てだけ、3段の ヒントが 自動で 出るのを 待つ
        if (waits.length === 1) {
          await waitLadder(page);
          await page.screenshot({ path: `${SHOTS}/toritsugi-${tag}-ladder.png` });
        }
        await page.waitForTimeout(1200);
        await page.screenshot({
          path: `${SHOTS}/toritsugi-${tag}-wait-${waits.length}-${w.replace(":", "-")}.png`,
        });
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
}

const PANELS = [
  "talk:morning-thanks",
  "talk:toritsugi-nanori",
  "talk:toritsugi-shosho",
  "talk:toritsugi-seki",
  "dengon:toritsugi-yamamoto",
  "talk:toritsugi-tsutaeru",
  "certificate:",
];
const WAITS = [
  "click:hendy",
  "click:phone",
  "click:phone",
  "click:hendy-desk",
  "click:phone",
  "click:my-desk",
  "click:hendy",
];

test("電話の 取り次ぎを 最初から 最後まで 通す（声あり）", async ({ page }) => {
  test.setTimeout(22 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, true);
  const r = await runStage(page, true);
  expect(r.panels).toEqual(PANELS);
  expect(r.tips).toEqual(["toritsugi-seki"]);
  expect(r.waits).toEqual(WAITS);
  expect(r.verdicts.filter((v) => !v.ok)).toHaveLength(3);
  for (const mark of ["phone", "hold", "empty-seat", "back", "hendy-call"])
    expect(r.seen.has(mark), mark).toBe(true);
  // クリアが 保存される
  const saved = await page.evaluate(() => localStorage.getItem("nexmax-it-quest:game") ?? "");
  expect(JSON.parse(saved).state.stages.toritsugi.cleared).toBe(true);
  expect(errors).toEqual([]);
});

test("電話の 取り次ぎ: キーが 無い 人は 書いて 伝える（声なし）", async ({ page }) => {
  test.setTimeout(22 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, false);
  const r = await runStage(page, false);
  expect(r.panels).toEqual(PANELS);
  expect(r.waits).toEqual(WAITS);
  expect(errors).toEqual([]);
});
