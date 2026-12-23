import { expect, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { passWordPreview } from "./helpers";
import { playLines } from "./lines-common";
import { clickTarget } from "./weekend-common";

/**
 * 生活の ステージ（国際郵便・台風・出張・年末調整。docs/design/25_生活のステージ2.md §4）を 通す 共通の 手順。
 * 台本と content/kurashi.json を 読んで、どの 問いも 1回 まちがえてから 正しく 答える。
 * voice = 声で 話す 人（にせの 声）。無ければ、キーの 無い 人の「書いて 答える」道を 通る。
 */
const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });
const json = (f: string) => JSON.parse(readFileSync(`content/${f}`, "utf8"));

interface Step {
  id: string;
  kind: string;
  answer?: number;
  options?: unknown[];
  cards?: { id: string; to: string[] }[];
  columns?: { id: string }[];
  model?: string;
  fields?: { id: string; model: string }[];
  targets?: { row: string }[];
  doc?: string;
  rows?: number[];
  taken?: string[];
  col?: string;
}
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
  todos: { id: string; done: boolean }[];
};
type Quest = { play: () => Play } & Record<string, (x?: string) => unknown>;

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: Quest }).__quest.play());
const quest = (page: Page, fn: string, arg?: string) =>
  page.evaluate(([f, a]) => void (window as unknown as { __quest: Quest }).__quest[f!]?.(a), [
    fn,
    arg,
  ] as const);

export interface KurashiRun {
  id: string;
  from?: string;
  /** ここまで（この 場面が 終わったら やめる）。無ければ 修了証まで。 */
  until?: string;
  voice?: { answers: string[]; reply?: string };
  /** 書いて 答える 時の 1回目（足りない）と、そのあと 質問ごとの 答え。 */
  write?: Record<string, [bad: string, ...goods: string[]]>;
  /** 3回 まちがえて 見本で 進む 手順（「work:step」）。 */
  rescue?: string[];
  /** 押して みる「なぜ？」（待って いる 合図 → なぜ？の id）。 */
  whys?: Record<string, string[]>;
  /** 合図を 送らずに マウスで 押す 物 → 印から 物の まん中までの ずれ。 */
  real?: Record<string, [number, number, number]>;
  /** ほかの 画面（NMChat など）。 */
  panel?: (page: Page, id: string, mode: string) => Promise<boolean>;
}
export interface KurashiResult {
  panels: string[];
  tips: string[];
  verdicts: string[];
  waits: string[];
  todos: [string, boolean][];
}

async function kurashiStep(page: Page, work: string, step: Step, run: KurashiRun) {
  const root = page.locator(`[data-testid=kurashi][data-mode="${work}"][data-step="${step.id}"]`);
  await expect(root).toBeVisible();
  await page.waitForTimeout(350);
  const shot = (n: string) =>
    page.screenshot({ path: `${SHOTS}/${run.id}-k-${work}-${step.id}-${n}.png` });
  const id = (s: string) => page.getByTestId(s);
  const verdict = async (ok: boolean) =>
    expect(id("marine-verdict").last()).toHaveAttribute("data-ok", String(ok));
  const rescue = run.rescue?.includes(`${work}:${step.id}`);
  const times = rescue ? 3 : 1;
  await shot("0");
  if (step.kind === "quiz") {
    const n = step.options!.length;
    for (let i = 0; i < times; i += 1) await id(`marine-option-${(step.answer! + 1) % n}`).click();
    await verdict(false);
    if (rescue) await expect(id("marine-model")).toBeVisible();
    await id(`marine-option-${step.answer}`).click();
    await verdict(true);
  } else if (step.kind === "sort") {
    const put = async (card: string, col: string) => {
      await id(`marine-card-${card}`).click();
      await id(`marine-col-${col}`).click({ position: { x: 20, y: 12 } });
    };
    for (const [i, c] of step.cards!.entries())
      await put(c.id, i === 1 ? step.columns!.find((k) => !c.to.includes(k.id))!.id : c.to[0]!);
    await id("marine-check").click();
    await verdict(false);
    await shot("1-ng");
    await put(step.cards![1]!.id, step.cards![1]!.to[0]!);
    await id("marine-check").click();
    await verdict(true);
  } else if (step.kind === "write") {
    for (let i = 0; i < times; i += 1) {
      await id("marine-input").fill(i % 2 ? "あい" : "あ");
      await id("marine-check").click();
      await verdict(false);
    }
    if (rescue) await expect(id("marine-rescue")).toBeVisible();
    await shot("1-ng");
    await id("marine-input").fill(step.model!);
    await id("marine-check").click();
    await verdict(true);
  } else if (step.kind === "number") {
    await id("marine-input").fill("1");
    await id("marine-check").click();
    await verdict(false);
    await id("marine-input").fill(String(step.answer));
    await id("marine-check").click();
    await verdict(true);
  } else if (step.kind === "form") {
    for (let i = 0; i < times; i += 1) await id("marine-check").click();
    await verdict(false);
    await shot("1-ng");
    if (rescue) {
      await expect(id("marine-model").first()).toBeVisible();
      await id("marine-rescue").click();
      return;
    }
    for (const f of step.fields!) await id(`kurashi-in-${f.id}`).fill(f.model);
    await id("marine-check").click();
    await verdict(true);
  } else if (step.kind === "pick") {
    const doc = (json("kurashi.json").docs as { id: string; rows: { id: string }[] }[]).find(
      (d) => d.id === step.doc,
    )!;
    for (const [i, x] of step.targets!.entries()) {
      await id(`kurashi-row-${doc.rows.find((r) => r.id !== x.row)!.id}`).click();
      await verdict(false);
      await id(`kurashi-row-${x.row}`).click();
      await verdict(true);
      if (i + 1 < step.targets!.length) await id("marine-next").click();
    }
  } else if (step.kind === "seat") {
    const row = step.rows!.find((r) =>
      ["A", "C", step.col!].every((c) => !step.taken!.includes(`${r}${c}`)),
    )!;
    for (const c of ["C", step.col === "A" ? "E" : "A"]) {
      await id(`kurashi-seat-${row}${c}`).click();
      await verdict(false);
    }
    await id(`kurashi-seat-${row}${step.col}`).click();
    await verdict(true);
  }
  await page.waitForTimeout(150);
  await shot("9-ok");
  await id("marine-next").click();
}

async function talk(page: Page, mode: string, run: KurashiRun) {
  const id = (s: string) => page.getByTestId(s);
  if (run.voice) {
    await id("talk-start").click();
    for (let i = 0; i < 40; i += 1) {
      await page.waitForTimeout(500);
      if (await id("talk-next").isVisible()) break;
      const mic = id("talk-mic");
      if ((await mic.isVisible()) && (await mic.isEnabled({ timeout: 1000 }).catch(() => false))) {
        await mic.click();
        await page.waitForTimeout(300);
        await mic.click();
        await page.waitForTimeout(900);
      }
    }
    await page.screenshot({ path: `${SHOTS}/${run.id}-talk-${mode}.png` });
    await id("talk-next").click();
    return;
  }
  // 声と 書くの 両方を えらべる 会話で「書いて 答える」を 押す。はじめの 質問は 1回 まちがえる
  const [bad, ...goods] = run.write![mode]!;
  const answer = async (text: string) => {
    await id("talk-typed-input").fill(text);
    await id("talk-typed-check").click();
  };
  await id("talk-typed-start").click();
  await expect(id("talk-typed-input")).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: `${SHOTS}/${run.id}-write-${mode}-0.png` });
  await answer(bad!);
  await expect(id("talk-retry").first()).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/${run.id}-write-${mode}-1-ng.png` });
  for (const [i, good] of goods.entries()) {
    const before = await id("talk-partner").innerText();
    await answer(good);
    if (i + 1 < goods.length)
      await expect.poll(() => id("talk-partner").innerText(), { timeout: 20_000 }).not.toBe(before);
  }
  await expect(id("talk-done")).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: `${SHOTS}/${run.id}-write-${mode}-2.png` });
  await id("talk-next").click();
}

export async function runKurashi(page: Page, run: KurashiRun): Promise<KurashiResult> {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1280, height: 800 });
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
  await page.goto(`/stage/${run.id}?fast=1${run.from ? `&from=${run.from}` : ""}`);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  const stage = json(`stages/${run.id}.json`) as {
    sections: { id: string; beats: Record<string, unknown>[] }[];
  };
  const choices = stage.sections
    .flatMap((s) => s.beats)
    .filter((b) => b.t === "choice") as unknown as {
    prompt: string;
    options: { correct?: boolean }[];
  }[];
  const works = json("kurashi.json").works as { id: string; steps: Step[] }[];
  const r: KurashiResult = { panels: [], tips: [], verdicts: [], waits: [], todos: [] };
  const seen = new Set<string>();
  const once = (k: string) => !seen.has(k) && Boolean(seen.add(k));
  const end = Date.now() + 20 * 60 * 1000;
  let shots = 0;
  while (Date.now() < end) {
    const p = await play(page);
    if (run.until && seen.has(`sec-${run.until}`) && p.sectionId && p.sectionId !== run.until)
      break;
    if (p.wordPreview) {
      if (once(`pre-${p.sectionId}`)) {
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/${run.id}-words-${p.sectionId}.png` });
      }
      await passWordPreview(page);
      await page.waitForTimeout(150);
      continue;
    }
    if (p.wordCheck) {
      await quest(page, "closeWords");
      await page.waitForTimeout(150);
      continue;
    }
    if (p.panel) {
      const mode = p.panel.mode ?? "";
      r.panels.push(mode ? `${p.panel.id}:${mode}` : p.panel.id);
      await page.waitForTimeout(300);
      if (p.panel.id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/${run.id}-zz-certificate.png` });
        r.todos = p.todos.map((x) => [x.id, x.done]);
        break;
      }
      if (p.panel.id === "kurashi")
        for (const step of works.find((w) => w.id === mode)!.steps)
          await kurashiStep(page, mode, step, run);
      else if (p.panel.id === "listening-lines") {
        await playLines(page, mode, {
          shots: `${SHOTS}/${run.id}-kiku`,
          partial: [1],
          wrongPicture: [2],
          wrongAction: [2],
        });
        if (run.voice)
          await page.evaluate((v) => {
            (window as unknown as { __fakeLive: unknown }).__fakeLive = v;
          }, run.voice);
      } else if (p.panel.id === "talk") {
        if (run.voice)
          await page.evaluate((v) => {
            (window as unknown as { __fakeLive: unknown }).__fakeLive ??= v;
          }, run.voice);
        await talk(page, mode, run);
      } else if (!(await run.panel?.(page, p.panel.id, mode)))
        throw new Error(`知らない 画面: ${p.panel.id}:${mode}`);
      await page.waitForTimeout(250);
      continue;
    }
    if (p.tip) {
      r.tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/${run.id}-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      await page.waitForTimeout(150);
      continue;
    }
    if (p.choice) {
      const c = choices.find((x) => x.prompt === p.choice!.prompt)!;
      const right = c.options.findIndex((o) => o.correct);
      if (once(`choice-${c.prompt}`)) {
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${SHOTS}/${run.id}-choice-${(shots += 1)}.png` });
        if (right >= 0) {
          await page.getByTestId(`choice-${(right + 1) % c.options.length}`).click();
          await page.waitForTimeout(300);
          continue;
        }
      }
      await page.getByTestId(`choice-${Math.max(0, right)}`).click();
      await page.waitForTimeout(250);
      continue;
    }
    // 日付と 時間の 札（台本の time-card）
    const card = page.getByTestId("time-card-next");
    if (await card.isVisible()) {
      await expect(card).toBeEnabled({ timeout: 15_000 });
      await page.screenshot({ path: `${SHOTS}/${run.id}-${p.sectionId}-card.png` });
      await card.click();
      await expect(card).toBeHidden();
      continue;
    }
    if (p.verdict || p.line) {
      if (p.verdict && r.verdicts.at(-1) !== p.verdict.text) r.verdicts.push(p.verdict.text);
      const first = once(`sec-${p.sectionId}`);
      const { focus } = (await play(page)) as unknown as { focus: string | null };
      if (first || once(`focus-${p.sectionId}-${focus}`)) {
        await page.waitForTimeout(first ? 1500 : 900);
        await page.screenshot({
          path: `${SHOTS}/${run.id}-${p.sectionId}-${first ? "start" : (focus ?? "free")}.png`,
        });
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (once(`wait-${p.sectionId}-${w}`)) {
        r.waits.push(w);
        await page.waitForTimeout(900);
        await page.screenshot({
          path: `${SHOTS}/${run.id}-${p.sectionId}-wait-${w.replace(/[:]/g, "-")}.png`,
        });
        for (const y of run.whys?.[`${p.sectionId}/${w}`] ?? run.whys?.[w] ?? []) {
          await quest(page, "emit", `click:why-${y}`);
          await expect(page.getByTestId("why")).toBeVisible();
          await page.screenshot({ path: `${SHOTS}/${run.id}-why-${y}.png` });
          await page.getByTestId("why-close").click();
          await page.waitForTimeout(150);
        }
        // 目当ての ちがう 物を 1回 押す（台本の else）
        const beat = stage.sections
          .find((s) => s.id === p.sectionId)!
          .beats.find((b) => b.t === "wait" && b.event === w) as { else?: object } | undefined;
        const wrong = Object.keys(beat?.else ?? {})[0];
        if (wrong) {
          await quest(page, "emit", wrong);
          await page.waitForTimeout(300);
          continue;
        }
      }
      const at = run.real?.[w];
      if (at) {
        await clickTarget(page, w.replace("click:", ""), at);
        // 歩いて 着くまで 待つ
        await expect
          .poll(async () => (await play(page)).waitingFor, { timeout: 60_000 })
          .not.toBe(w);
      } else if (w.startsWith("click:")) await quest(page, "emit", w);
      // おじぎなどは 画面の 下の ボタンを 押す
      if (w.startsWith("emote:")) {
        await page.getByTestId(w.replace(":", "-")).click();
        // 動きが おわって 次へ 進むまで 待つ（動いて いる 間は ボタンが 押せない）
        await expect
          .poll(async () => (await play(page)).waitingFor, { timeout: 30_000 })
          .not.toBe(w);
      }
      await page.waitForTimeout(120);
      continue;
    }
    await page.waitForTimeout(100);
  }
  expect(errors).toEqual([]);
  return r;
}
