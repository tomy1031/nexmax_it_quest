import { expect, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { micReady, openStage, passListening, passWordPreview, tapMic } from "./helpers";

/**
 * 生活の ステージ2（docs/design/25_生活のステージ2.md。部屋・経費・健康診断）を 最初から 最後まで 通す 手順。
 * どの 問いも 1回 まちがえて、はっきり「不正解」と 出る ことと、次に 進める ことを 見る。
 * 紙の 画面（seikatsu）の 答えは content/seikatsu/*.json から 読む。
 */

export const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  line: { who: string; text: string } | null;
  verdict: { ok: boolean; text: string } | null;
  choice: { prompt: string; options: string[] } | null;
  panel: { id: string; mode?: string } | null;
  tip: string | null;
  waitingFor: string | null;
  timeCard: { time: string } | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
};
type Step = {
  id: string;
  kind: "quiz" | "tap" | "number" | "form";
  answers?: string[];
  ngBy?: Record<string, string>;
  answer?: number;
  near?: { value: number; fix: string }[];
};
type Fields = Record<string, string>;
type StageJson = {
  sections: { beats: { t: string; prompt?: string; options?: { correct?: boolean }[] }[] }[];
};

export const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
export const quest = (page: Page, fn: string, ...args: string[]) =>
  page.evaluate(
    ([f, ...a]) =>
      (window as unknown as { __quest: Record<string, (...x: string[]) => void> }).__quest[f!]?.(
        ...a,
      ),
    [fn, ...args],
  );
const targets = (page: Page) =>
  page.evaluate(() =>
    Object.keys(
      (window as unknown as { __quest: { layout: () => { targets: object } } }).__quest.layout()
        .targets,
    ),
  );
const json = <T>(path: string) => JSON.parse(readFileSync(path, "utf8")) as T;

/** 日付と 時間の 札を 閉じる。 */
export async function passTimeCard(page: Page): Promise<void> {
  await page.getByTestId("time-card-next").click();
  await expect.poll(async () => (await play(page)).timeCard).toBeNull();
}

/** 名前と 設定を 入れて、ステージを 開く。 */
export async function startStage(page: Page, url: string): Promise<void> {
  await page.setViewportSize({ width: 1280, height: 800 });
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
  await openStage(page, url);
}

/** 不正解の あと、次に する ことが 書いて ある ことを 見る。 */
async function expectNg(page: Page) {
  const fb = page.getByTestId("seikatsu-fb");
  await expect(fb).toHaveAttribute("data-ok", "0");
  await expect(fb).toContainText("不正解");
}

/** 紙の 画面を、どの 手順も 1回 まちがえてから 正しく 答えて 閉じる。 */
export async function playSeikatsu(
  page: Page,
  mode: string,
  forms: Record<string, { ng: Fields[]; ok: Fields | "skip" }>,
  shot: (name: string) => Promise<unknown>,
): Promise<void> {
  const [file, id] = mode.split(":");
  const panel = json<{ panels: { id: string; steps: Step[] }[] }>(
    `content/seikatsu/${file}.json`,
  ).panels.find((p) => p.id === id)!;
  await expect(page.getByTestId("seikatsu")).toHaveAttribute("data-mode", mode);
  await page.waitForTimeout(500);
  for (const [i, s] of panel.steps.entries()) {
    await expect(page.getByTestId("seikatsu-q")).toHaveAttribute("data-q", s.id);
    await shot(`${id}-${s.id}`);
    if (s.kind === "quiz") {
      const opts = page.locator('[data-testid^="seikatsu-opt-"]');
      await opts.and(page.locator(":not([data-correct])")).first().click();
      await expectNg(page);
      await opts.and(page.locator('[data-correct="1"]')).click();
    } else if (s.kind === "tap") {
      const spots = await page
        .locator('[data-testid^="seikatsu-tap-"]')
        .evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")!.slice(13)));
      const wrong = Object.keys(s.ngBy ?? {})[0] ?? spots.find((x) => !s.answers!.includes(x))!;
      await page.getByTestId(`seikatsu-tap-${wrong}`).click();
      await expectNg(page);
      await shot(`${id}-${s.id}-ng`);
      for (const a of s.answers!) await page.getByTestId(`seikatsu-tap-${a}`).click();
    } else if (s.kind === "number") {
      await page.getByTestId("seikatsu-number").fill(String(s.near?.[0]?.value ?? s.answer! + 1));
      await page.getByTestId("seikatsu-number-check").click();
      await expectNg(page);
      await shot(`${id}-${s.id}-ng`);
      // 全角の 数字でも よい
      await page
        .getByTestId("seikatsu-number")
        .fill(String(s.answer).replace(/\d/g, (d) => "０１２３４５６７８９"[Number(d)]!));
      await page.getByTestId("seikatsu-number-check").click();
    } else {
      const f = forms[s.id]!;
      const fill = async (v: Fields) => {
        for (const [k, x] of Object.entries(v))
          await page.getByTestId(`seikatsu-input-${k}`).fill(x);
      };
      for (const [n, v] of f.ng.entries()) {
        await fill(v);
        await page.getByTestId("seikatsu-send").click();
        await expect(page.getByTestId("seikatsu-verdict")).toHaveAttribute("data-ok", "false");
        await shot(`${id}-${s.id}-ng${n}`);
      }
      if (f.ok === "skip") {
        await expect(page.getByTestId("seikatsu-stuck")).toBeVisible();
        await page.getByTestId("seikatsu-skip").click();
      } else {
        await fill(f.ok);
        await page.getByTestId("seikatsu-send").click();
      }
    }
    await expect(page.getByTestId("seikatsu-fb")).toHaveAttribute("data-ok", "1");
    await shot(`${id}-${s.id}-ok`);
    await page
      .getByTestId(i === panel.steps.length - 1 ? "seikatsu-done" : "seikatsu-next")
      .click();
  }
  await expect(page.getByTestId("seikatsu")).toHaveCount(0);
}

/** 伝える 画面で 書く（1回目は 足りない）。 */
export async function writeTell(
  page: Page,
  tell: { ng: Fields; ok: Fields },
  shot: (name: string) => Promise<unknown>,
): Promise<void> {
  await expect(page.getByTestId("tsutaeru-pick")).toBeVisible();
  await shot("tell-0");
  await page.getByTestId("tsutaeru-way-write").click();
  const fill = async (v: Fields) => {
    for (const [k, x] of Object.entries(v)) await page.getByTestId(`tsutaeru-input-${k}`).fill(x);
  };
  await fill(tell.ng);
  await page.getByTestId("tsutaeru-send").click();
  await expect(page.getByTestId("tsutaeru-verdict")).toHaveAttribute("data-ok", "false");
  await shot("tell-1-ng");
  await fill(tell.ok);
  await page.getByTestId("tsutaeru-send").click();
  await expect(page.getByTestId("tsutaeru")).toHaveAttribute("data-passed", "true");
  await expect(page.getByTestId("tsutaeru-reply")).toBeVisible();
  await shot("tell-2-ok");
  await page.getByTestId("tsutaeru-next").click();
}

/** ステージを 通して、出た 画面・豆知識・選ぶ 問題の 数を 返す（修了証まで）。 */
export async function runLife(
  page: Page,
  o: {
    id: string;
    tell?: { ng: Fields; ok: Fields };
    forms?: Record<string, { ng: Fields[]; ok: Fields | "skip" }>;
    /** その 出来事を 待って いる 間に 押す「なぜ？」と ことばの 印。 */
    extra?: Record<string, string[]>;
    /** その 出来事の 前に 押す まちがい（else の 台本が「不正解」と 言う）。 */
    wrong?: Record<string, string>;
    /** 写真を とる セリフ（ふくまれる 字 → 写真の 名前）。 */
    lines?: Record<string, string>;
    /** 待って いる 出来事を 自分で 通す（通した なら true。順番が 決まって いない 3D の 作業 など）。 */
    act?: (w: string) => Promise<boolean>;
    /** ほかの 画面（通した なら true）。 */
    panel?: (id: string, mode: string) => Promise<boolean>;
  },
): Promise<{ panels: string[]; tips: string[]; choices: number; verdicts: string[] }> {
  const stage = json<StageJson>(`content/stages/${o.id}.json`);
  const correctOf = (prompt: string) =>
    stage.sections
      .flatMap((s) => s.beats)
      .find((b) => b.t === "choice" && b.prompt === prompt)!
      .options!.findIndex((x) => x.correct);
  /** どれを 選んでも 進む 問い（好み・予想）。まちがいは 無い。 */
  const free = (prompt: string) =>
    stage.sections
      .flatMap((s) => s.beats)
      .find((b) => b.t === "choice" && b.prompt === prompt)!
      .options!.every((x) => x.correct);
  const shot = (name: string) => page.screenshot({ path: `${SHOTS}/${o.id}-${name}.png` });
  const seen = new Set<string>();
  const once = (k: string) => !seen.has(k) && Boolean(seen.add(k));
  const panels: string[] = [];
  const tips: string[] = [];
  const verdicts: string[] = [];
  const wrongChoice = new Set<string>();
  const deadline = Date.now() + 30 * 60 * 1000;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.timeCard) {
      if (once(`card-${p.sectionId}`)) {
        await page.waitForTimeout(600);
        await shot(`card-${p.sectionId}`);
      }
      await passTimeCard(page);
      continue;
    }
    if (p.wordPreview) {
      if (once(`preview-${p.sectionId}`)) await shot(`preview-${p.sectionId}`);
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
      const { id, mode = "" } = p.panel;
      panels.push(mode ? `${id}:${mode}` : id);
      await page.waitForTimeout(500);
      if (id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await shot("zz-certificate");
        return { panels, tips, choices: wrongChoice.size, verdicts };
      }
      if (await o.panel?.(id, mode)) {
        // 呼んだ 側で 通した
      } else if (id === "seikatsu") await playSeikatsu(page, mode, o.forms ?? {}, shot);
      else if (id === "listening-lines") await passListening(page, mode);
      else if (id === "tsutaeru") await writeTell(page, o.tell!, shot);
      else throw new Error(`知らない 画面: ${id}`);
      await expect.poll(async () => (await play(page)).panel).toBeNull();
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await shot(`tip-${p.tip}`);
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      const right = correctOf(key);
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        await page.waitForTimeout(1200);
        await shot(`choice-${wrongChoice.size}`);
        await page.getByTestId(`choice-${right === 0 ? 1 : 0}`).click();
        await page.waitForTimeout(500);
        if (free(key)) continue;
        expect((await play(page)).verdict?.ok).toBe(false);
      } else {
        await page.getByTestId(`choice-${right}`).click();
        await page.waitForTimeout(300);
      }
      continue;
    }
    if (p.verdict || p.line) {
      if (p.verdict && verdicts.at(-1) !== p.verdict.text) verdicts.push(p.verdict.text);
      if (once(`sec-${p.sectionId}`)) {
        await page.waitForTimeout(1500);
        await shot(`stage-${p.sectionId}`);
      }
      for (const [mark, name] of Object.entries(o.lines ?? {}))
        if (p.line?.text.includes(mark) && once(`line-${name}`)) {
          await page.waitForTimeout(1500);
          await shot(`line-${name}`);
        }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (once(`wait-${w}`)) {
        await page.waitForTimeout(1200);
        await shot(`wait-${w.replace(/[^a-z0-9-]/g, "-")}`);
        if (w.startsWith("click:"))
          expect(await targets(page), w).toContain(w.replace("click:", ""));
        for (const x of o.extra?.[w] ?? []) {
          expect(await targets(page)).toContain(x);
          await quest(page, "emit", `click:${x}`);
          if (x.startsWith("why-")) {
            await expect(page.getByTestId("why")).toBeVisible();
            await page.waitForTimeout(300);
            await shot(x);
            await page.getByTestId("why-close").click();
            await expect(page.getByTestId("why")).toHaveCount(0);
          } else {
            await expect(page.getByTestId("word-card")).toBeVisible();
            await page.getByTestId("word-card-know").click();
            await expect(page.getByTestId("word-card")).toHaveCount(0);
          }
          expect((await play(page)).waitingFor).toBe(w);
        }
        const miss = o.wrong?.[w];
        if (miss) {
          await quest(page, "emit", miss);
          await expect.poll(async () => (await play(page)).verdict?.ok).toBe(false);
          await shot(`wrong-${w.replace(/[^a-z0-9-]/g, "-")}`);
          continue;
        }
      }
      if (await o.act?.(w)) continue;
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
}

/** 声の 道（にせの 相手）で 伝える 画面を 通す。1回目は 足りない。 */
export async function voiceTell(
  page: Page,
  id: string,
  said: { ng: string; ok: string },
): Promise<void> {
  await expect
    .poll(
      async () => {
        const now = await play(page);
        if (now.timeCard) await passTimeCard(page);
        else if (now.wordPreview) await passWordPreview(page);
        const p = await play(page);
        return Boolean(p.line || p.waitingFor);
      },
      { timeout: 120_000 },
    )
    .toBe(true);
  await page.evaluate(
    (a) => {
      (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: a };
    },
    [said.ng, said.ok],
  );
  await quest(page, "openPanel", "tsutaeru", id);
  await page.getByTestId("tsutaeru-way-voice").click();
  const mic = page.getByTestId("tsutaeru-mic");
  const say = async () => {
    await expect(mic).toBeEnabled();
    await expect(mic).toHaveAttribute("data-phase", "listen");
    await mic.click();
    await expect(mic).toHaveAttribute("data-phase", "talking");
    await mic.click();
  };
  await say();
  await expect(page.getByTestId("tsutaeru-verdict")).toHaveAttribute("data-ok", "false");
  await page.screenshot({ path: `${SHOTS}/voice-${id}-ng.png` });
  await say();
  await expect(page.getByTestId("tsutaeru")).toHaveAttribute("data-passed", "true");
  await expect(page.getByTestId("tsutaeru-reply")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/voice-${id}-ok.png` });
  await page.getByTestId("tsutaeru-next").click();
  await expect.poll(async () => (await play(page)).panel).toBeNull();
}

/** 3回 伝わらない → 見本を 見て 進める。 */
export async function stuckTell(page: Page, id: string, ng: Fields): Promise<void> {
  await quest(page, "openPanel", "tsutaeru", id);
  await page.getByTestId("tsutaeru-way-write").click();
  for (let i = 0; i < 3; i += 1) {
    for (const [k, x] of Object.entries(ng))
      await page.getByTestId(`tsutaeru-input-${k}`).fill(x + "。".repeat(i));
    await page.getByTestId("tsutaeru-send").click();
    await expect(page.getByTestId("tsutaeru-verdict")).toHaveAttribute("data-ok", "false");
  }
  await expect(page.getByTestId("tsutaeru-stuck")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/stuck-${id}.png` });
  await page.getByTestId("tsutaeru-skip").click();
  await page.getByTestId("tsutaeru-next").click();
  await expect.poll(async () => (await play(page)).panel).toBeNull();
}

/** 会話の 画面を、書いて 伝える 道で 通す（キーが 無い 人）。1回目は 足りない。 */
export async function writeTalk(
  page: Page,
  said: { ng: string; ok: string },
  shot: (name: string) => Promise<unknown>,
): Promise<void> {
  await expect(page.getByTestId("talk-write")).toBeVisible();
  await shot("0");
  await page.getByTestId("talk-write-input").fill(said.ng);
  await page.getByTestId("talk-write-check").click();
  await expect(page.getByTestId("talk-write-retry")).toBeVisible();
  await shot("1-ng");
  await page.getByTestId("talk-write-input").fill(said.ok);
  await page.getByTestId("talk-write-check").click();
  await expect(page.getByTestId("talk-write-ok")).toBeVisible();
  await shot("2-ok");
  await page.getByTestId("talk-write-next").click();
}

/** 会話の 画面を 声の 道（にせの 相手）で 通す。1回目は 足りない。 */
export async function voiceTalk(
  page: Page,
  id: string,
  said: { ng: string; ok: string },
): Promise<void> {
  await expect
    .poll(
      async () => {
        const now = await play(page);
        if (now.timeCard) await passTimeCard(page);
        else if (now.wordPreview) await passWordPreview(page);
        const p = await play(page);
        return Boolean(p.line || p.waitingFor);
      },
      { timeout: 120_000 },
    )
    .toBe(true);
  await page.evaluate(
    (a) => {
      (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: a, reply: "はい" };
    },
    [said.ng, said.ok],
  );
  await quest(page, "openPanel", "talk", id);
  await page.getByTestId("talk-start").click();
  let shots = 0;
  for (let i = 0; i < 40; i += 1) {
    await page.waitForTimeout(400);
    if (await page.getByTestId("talk-next").isVisible()) break;
    const mic = page.getByTestId("talk-mic");
    if (!(await micReady(mic))) continue;
    if (shots < 2) await page.screenshot({ path: `${SHOTS}/voice-${id}-${shots}.png` });
    shots += 1;
    await tapMic(mic);
    await page.waitForTimeout(300);
    await tapMic(mic);
    await page.waitForTimeout(700);
  }
  await expect(page.getByTestId("talk-next")).toBeVisible();
  // 1回目は 足りないので、2回 話して いる
  expect(shots).toBeGreaterThanOrEqual(2);
  await page.screenshot({ path: `${SHOTS}/voice-${id}-ok.png` });
  await page.getByTestId("talk-next").click();
  await expect.poll(async () => (await play(page)).panel).toBeNull();
}

/** ドルの レートの サービスは、テストでは 本物へ つながず、にせの 答えを 返す（src/lib/rate.ts）。 */
export async function fakeRate(page: Page, answer: object | "down"): Promise<{ count: number }> {
  const seen = { count: 0 };
  await page.route("https://api.frankfurter.dev/**", async (route) => {
    seen.count += 1;
    if (answer === "down") await route.abort();
    else
      await route.fulfill({
        json: answer,
        headers: { "access-control-allow-origin": "*" },
      });
  });
  return seen;
}
export const RATE_OK = { amount: 1, base: "USD", date: "2026-12-22", rates: { JPY: 161.68 } };
