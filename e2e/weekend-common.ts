import { expect, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { STAGE_TIME, micReady, openStage, passListening, passWordPreview, tapMic } from "./helpers";

/**
 * 週末の 奈良・神戸（docs/design/13_週ごとの並び.md §15・§16）を 最初から 最後まで 通す 手順。
 * 台本は content/stages/<id>.json から 読む。まちがいは わざと 1回ずつ する。
 * real に ある 物は、合図を 送らずに 3D の 中の 印を マウスで 押す。
 */
export const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

interface Beat {
  t: string;
  prompt?: string;
  options?: { correct?: boolean }[];
  event?: string;
  else?: Record<string, unknown>;
  id?: string;
  mode?: string;
}
interface StageJson {
  sections: { id: string; beats: Beat[] }[];
}
interface Play {
  sectionId: string;
  line: { text: string } | null;
  verdict: { ok: boolean; text: string } | null;
  choice: { prompt: string } | null;
  panel: { id: string; mode?: string } | null;
  tip: string | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
  focus?: string | null;
}
type Quest = {
  play: () => Play;
  layout: () => { targets: Record<string, [number, number, number]> };
  project: (x: number, y: number, z: number) => { x: number; y: number; z: number } | null;
} & Record<string, (x?: string) => void>;
type Win = { __quest: Quest; __fakeLive?: unknown };

export interface WeekendOptions {
  id: "nara" | "kobe";
  voice: boolean;
  /** 月曜日に 話す 答え（声）。1つ目は 答えに ならない 言い方。 */
  answers: string[];
  /** 書いて 伝える（キーが 無い 人）。1つ目は 答えに ならない 言い方。 */
  write: [string, string];
  /** マウスで 押す 物 → 印から 物の まん中までの ずれ（印は 物の 上や 横に 出て いて、印は 押せない）。 */
  real: Record<string, [number, number, number]>;
}
export interface WeekendResult {
  panels: string[];
  tips: string[];
  waits: string[];
  ng: number;
}

/** 台本の とおりの 順番（まちがいを 1回ずつ した あと、同じ 目当てを もう 一度 待つ）。 */
export function expected(id: string) {
  const { sections } = JSON.parse(readFileSync(`content/stages/${id}.json`, "utf8")) as StageJson;
  const beats = sections.flatMap((s) => s.beats);
  const correct = new Map(
    beats
      .filter((b) => b.t === "choice")
      .map((b) => [b.prompt!, b.options!.findIndex((o) => o.correct)]),
  );
  /** どれを 選んでも 進む 問い（好み・予想）。まちがいは 無い。 */
  const free = new Set(
    beats
      .filter((b) => b.t === "choice" && b.options!.every((x) => x.correct))
      .map((b) => b.prompt!),
  );
  const wrong = new Map<string, string[]>();
  let ng = correct.size - free.size;
  const waits: string[] = [];
  for (const b of beats) {
    if (b.t !== "wait") continue;
    waits.push(b.event!);
    const w = Object.keys(b.else ?? {});
    if (w.length) wrong.set(b.event!, w);
    ng += w.length;
  }
  return {
    correct,
    free,
    wrong,
    ng,
    waits,
    tips: beats.filter((b) => b.t === "tip").map((b) => b.id!),
    panels: beats.filter((b) => b.t === "panel").map((b) => `${b.id}:${b.mode ?? ""}`),
  };
}

const play = (page: Page) => page.evaluate(() => (window as unknown as Win).__quest.play());
const quest = (page: Page, fn: string, arg?: string) =>
  page.evaluate(([f, a]) => (window as unknown as Win).__quest[f!]?.(a), [fn, arg] as const);

/** 3D の 中の 物を マウスで 押す（カメラが 止まるまで 待つ）。 */
export async function clickTarget(page: Page, id: string, d: [number, number, number]) {
  const at = () =>
    page.evaluate(
      ([k, [x, y, z]]) => {
        const q = (window as unknown as Win).__quest;
        const m = q.layout().targets[k];
        return m ? q.project(m[0] + x, m[1] + y, m[2] + z) : null;
      },
      [id, d] as const,
    );
  // カメラが 止まるまで 待つ。遅い 機械では 250ミリ秒の 間に 絵が 1枚も 進まない ことが あり、
  // 時間だけで 見ると 動いて いる 途中を「止まった」と まちがえる。だから 絵が 8枚 進む 間も 待つ。
  const frames = () =>
    page.evaluate(
      () =>
        new Promise<void>((done) => {
          let n = 8;
          const tick = () => (--n > 0 ? requestAnimationFrame(tick) : done());
          requestAnimationFrame(tick);
        }),
    );
  let last = await at();
  for (let i = 0; i < 40; i += 1) {
    await page.waitForTimeout(250);
    await frames();
    const now = await at();
    if (last && now && Math.hypot(now.x - last.x, now.y - last.y) < 0.6) break;
    last = now;
  }
  expect(last, `${id} の 印が 画面に ある`).not.toBeNull();
  await page.mouse.move(last!.x, last!.y);
  await page.mouse.click(last!.x, last!.y);
}

async function talk(page: Page, o: WeekendOptions) {
  const tag = `${SHOTS}/${o.id}-${o.voice ? "voice" : "write"}`;
  if (!o.voice) {
    await expect(page.getByTestId("talk-write")).toBeVisible();
    await page.getByTestId("talk-write-input").fill(o.write[0]);
    await page.getByTestId("talk-write-check").click();
    await expect(page.getByTestId("talk-write-retry")).toBeVisible();
    await page.screenshot({ path: `${tag}-talk-retry.png` });
    await page.getByTestId("talk-write-input").fill(o.write[1]);
    await page.getByTestId("talk-write-check").click();
    await expect(page.getByTestId("talk-write-ok")).toBeVisible();
    await page.screenshot({ path: `${tag}-talk-ok.png` });
    await page.getByTestId("talk-write-next").click();
    return;
  }
  await page.evaluate((answers) => {
    (window as unknown as Win).__fakeLive = { answers, reply: "いいですね！" };
  }, o.answers);
  await page.getByTestId("talk-start").click();
  for (let i = 0; i < 90; i += 1) {
    await page.waitForTimeout(500);
    if (await page.getByTestId("talk-next").isVisible()) break;
    const mic = page.getByTestId("talk-mic");
    if (await micReady(mic)) {
      await tapMic(mic);
      await page.waitForTimeout(300);
      await tapMic(mic);
      await page.waitForTimeout(900);
    }
  }
  await page.screenshot({ path: `${tag}-talk.png` });
  await page.getByTestId("talk-next").click();
}

export async function runWeekend(page: Page, o: WeekendOptions): Promise<WeekendResult> {
  const exp = expected(o.id);
  const tag = `${SHOTS}/${o.id}-${o.voice ? "voice" : "write"}`;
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
  await openStage(page, `/stage/${o.id}?fast=1`);
  const setVoice = () =>
    page.evaluate(() => {
      (window as unknown as Win).__fakeLive = { answers: [] };
    });
  if (o.voice) await setVoice();

  const seen = new Set<string>();
  const done = new Set<string>();
  const r: WeekendResult = { panels: [], tips: [], waits: [], ng: 0 };
  let lastVerdict = "";
  const deadline = Date.now() + STAGE_TIME;
  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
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
      r.panels.push(`${p.panel.id}:${p.panel.mode ?? ""}`);
      if (p.panel.id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${tag}-certificate.png` });
        return r;
      }
      if (p.panel.id === "listening-lines") {
        await passListening(page, p.panel.mode!);
        if (o.voice) await setVoice();
      } else if (p.panel.id === "talk") await talk(page, o);
      else throw new Error(`知らない 画面: ${p.panel.id}`);
      await page.waitForTimeout(400);
      continue;
    }
    if (p.tip) {
      r.tips.push(p.tip);
      await page.waitForTimeout(250);
      if (!o.voice) await page.screenshot({ path: `${tag}-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      await expect.poll(async () => (await play(page)).tip).not.toBe(p.tip);
      continue;
    }
    if (p.verdict && p.verdict.text !== lastVerdict) {
      lastVerdict = p.verdict.text;
      expect(p.verdict.text.startsWith(p.verdict.ok ? "正解" : "不正解")).toBe(true);
      if (!p.verdict.ok) r.ng += 1;
    }
    if (p.choice) {
      const right = exp.correct.get(p.choice.prompt)!;
      const first = !done.has(p.choice.prompt);
      done.add(p.choice.prompt);
      if (first) {
        await page.waitForTimeout(800);
        await page.screenshot({ path: `${tag}-choice-${done.size}.png` });
      }
      await page.getByTestId(`choice-${first ? (right === 0 ? 1 : 0) : right}`).click();
      await page.waitForTimeout(400);
      continue;
    }
    // 場面が 変わった とき・アップに なった ときを 写真に 残す（人が 目で 見る ため）
    const view = `${p.sectionId}-${p.focus ?? "walk"}`;
    if (!o.voice && (p.line || p.waitingFor) && !seen.has(view)) {
      seen.add(view);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${tag}-3d-${view}.png` });
    }
    if (p.verdict || p.line) {
      const text = p.line?.text ?? "";
      if (text.includes("%")) await expect(page.getByTestId("dialogue")).not.toContainText("%");
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      const wrong = exp.wrong.get(w)?.find((x) => !done.has(`${w}>${x}`));
      if (wrong) {
        done.add(`${w}>${wrong}`);
        lastVerdict = "";
        await quest(page, "emit", wrong);
        await page.waitForTimeout(300);
        continue;
      }
      r.waits.push(w);
      if (w.startsWith("emote:")) {
        await page.getByTestId(w.replace(":", "-")).click({ timeout: 30_000 });
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${tag}-emote.png` });
        // 動きが 終わってから 合図が 出る（待たないと、消えた ボタンを もう 一度 押しに 行く）
        await expect
          .poll(async () => (await play(page)).waitingFor, { timeout: 30_000 })
          .not.toBe(w);
      } else if (!o.voice && o.real[w]) {
        await page.screenshot({ path: `${tag}-real-${w.replace(":", "-")}.png` });
        await clickTarget(page, w.replace("click:", ""), o.real[w]);
        // 歩いて 着くまで 待つ
        await expect
          .poll(async () => (await play(page)).waitingFor, { timeout: 60_000 })
          .not.toBe(w);
      } else await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
}
