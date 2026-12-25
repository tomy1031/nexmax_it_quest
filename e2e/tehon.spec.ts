import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import {
  micReady,
  openStage,
  passListening,
  passWordPreview,
  STEP_TIMEOUT,
  tapMic,
} from "./helpers";
import { quiz, sort, write } from "./marine-common";
import { passNeon } from "./neon-common";

/**
 * 手本と、仕事の 物の 中に 入れた 物（docs/design/24_レクチャーの時間.md §12）を、はじめから 順に 通す。
 * 仕事の 地図（第5週）→ 会う 人の 紙と あいさつの 順番（第6週）→ エレベーターの 社長と 報告の 手本（第9週）→
 * 朝礼の 報告（第10週）→ 抹茶の 話（第10週）→ 守る こと（第18週）→ 自分の 文に 付く 名前（第4週）。
 * 所ごとに 2本: キーが ある 人（声）と、スマホの 幅（390×844）で キーが 無い 人（書く）。
 * ステージの 最初から 最後までの 道は skillsheet・hajimete・kisha・stage3-a・youken・horenso の spec で 通す。
 */
const SHOTS = process.env.SHOTS_TEHON ?? "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  line: { who: string; text: string } | null;
  verdict: { ok: boolean; text: string } | null;
  choice: { prompt: string; options: string[] } | null;
  panel: { id: string; mode?: string } | null;
  tip: string | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
};
const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, ...args: string[]) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (...x: string[]) => void> }).__quest[
        f as string
      ]?.(...(a as string[])),
    [fn, args] as const,
  );

/** 答え（さいごの 物で 進む。前の 物は 足りない 答え）。 */
const ANSWERS: Record<string, string[]> = {
  "ses-doushite": ["分かりました。", "どうして ほかの 会社へ 行きますか。"],
  "ses-dore": ["受託開発です。", "SESです。"],
  "harada-aisatsu": ["おはよう ございます。", "はじめまして。ネクストメイクの ソクです。"],
  "neon-aisatsu": ["ソクです。今日から よろしく お願いします。"],
  "kisha-ev": ["えっと、たくさん あります。"],
  morning: ["おはようございます。"],
};

async function start(page: Page, url: string, voice: boolean) {
  await page.goto("/");
  await page.evaluate((withKey) => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: {
          sound: false,
          furigana: true,
          quality: "low",
          ...(withKey ? { geminiKey: "test-key" } : {}),
        },
        version: 1,
      }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    g.state.inventory = ["nyukansho"];
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  }, voice);
  await openStage(page, url);
}

async function talk(page: Page, mode: string, voice: boolean, shot: (n: string) => Promise<void>) {
  const tries = ANSWERS[mode]!;
  if (voice) {
    await page.evaluate((a) => {
      (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: a, reply: "はい" };
    }, tries);
    await shot(`talk-${mode}-1`);
    await page.getByTestId("talk-start").click();
    let retried = false;
    for (let i = 0; i < 60; i += 1) {
      await page.waitForTimeout(400);
      retried ||= await page.getByTestId("talk-retry").isVisible();
      if (await page.getByTestId("talk-next").isVisible()) break;
      const mic = page.getByTestId("talk-mic");
      if (await micReady(mic)) {
        await tapMic(mic);
        await page.waitForTimeout(250);
        await tapMic(mic);
        await page.waitForTimeout(700);
      }
    }
    if (tries.length > 1) expect(retried, mode).toBe(true);
    await shot(`talk-${mode}-2`);
    await page.getByTestId("talk-next").click();
    await page.evaluate(() => {
      delete (window as unknown as { __fakeLive?: unknown }).__fakeLive;
    });
    return;
  }
  // キーが 無い 人: 書いて 伝える（talk-write）か、書いて 答える（talk-typed）
  const typed = page.getByTestId("talk-typed-start");
  await expect(typed.or(page.getByTestId("talk-write")).first()).toBeVisible();
  const kind = (await typed.isVisible()) ? "typed" : "write";
  if (kind === "typed") await typed.click();
  await expect(page.getByTestId(`talk-${kind}-input`)).toBeVisible();
  await shot(`talk-${mode}-1`);
  for (const [k, text] of tries.entries()) {
    await page.getByTestId(`talk-${kind}-input`).fill(text);
    await page.getByTestId(`talk-${kind}-check`).click();
    if (k < tries.length - 1)
      await expect(
        page.getByTestId(kind === "typed" ? "talk-retry" : "talk-write-retry"),
      ).toBeVisible();
  }
  const next = page.getByTestId(kind === "typed" ? "talk-next" : "talk-write-next");
  await expect(next).toBeVisible();
  await shot(`talk-${mode}-2`);
  await next.click();
}

/** until に 着くまで 進める。セリフ・押す 所・画面ごとに 写真を 撮る。 */
async function run(page: Page, name: string, voice: boolean, until: (p: Play) => boolean) {
  let n = 0;
  const shot = async (what: string) => {
    n += 1;
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${SHOTS}/${name}-${String(n).padStart(2, "0")}-${what}.png` });
  };
  let last = "";
  let kimura = false;
  const deadline = Date.now() + 9 * 60 * 1000;
  while (Date.now() < deadline) {
    const p = await play(page);
    if (until(p)) return;
    if (p.wordPreview) await passWordPreview(page);
    else if (p.wordCheck) await quest(page, "closeWords");
    else if (p.panel) {
      const { id, mode = "" } = p.panel;
      await page.waitForTimeout(400);
      if (id === "talk") await talk(page, mode, voice, shot);
      else if (id === "listening-lines")
        await passListening(page, mode, { shots: `${SHOTS}/${name}-${mode}` });
      else if (id === "neon") await passNeon(page, mode, shot);
      else if (id === "marine" && mode === "neon-hito")
        await quiz(page, mode, "saki", 0, `${SHOTS}/${name}-${mode}.png`);
      else if (id === "marine" && mode === "houkoku-junban")
        await sort(page, mode, "junban", { bug: "ketsuron" }, `${SHOTS}/${name}-${mode}`);
      else if (id === "marine" && mode === "goui") {
        await write(page, mode, "mokuteki", "写す 手間を なくして、1つの システムに する。");
        await sort(page, mode, "mamoru", { hayai: "kyuyo" }, `${SHOTS}/${name}-${mode}`);
        await quiz(page, mode, "kimari");
        await expect(page.getByTestId("marine-mamoru")).toBeVisible();
        await shot("yoken");
        await page.getByTestId("marine-next").click();
      } else if (id === "tickets") {
        await page.getByTestId("ticket-row-51").click();
        await page.getByTestId("ticket-input").fill("分かりました。すぐ 行きます。");
        await page.getByTestId("ticket-send").click();
        await page.getByTestId("ticket-done").click();
      } else if (id === "wrap-report" && mode === "kisha-day") {
        await page.getByTestId("wrap-choose-three").click();
        await shot("wrap");
        for (const [k, text] of [
          ["result", "ネオンモールの 仕事の 件です。計算が できました。"],
          ["reason", "テストを 20回 しました。"],
          ["next", "次は、画面を 作ります。"],
        ])
          await page.getByTestId(`wrap-three-input-${k}`).fill(text!);
        await page.getByTestId("wrap-send").click();
        await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "true");
        await shot("wrap-ok");
        await page.getByTestId("wrap-next").click();
      } else throw new Error(`知らない 画面: ${id}:${mode}`);
    } else if (p.tip) await page.getByTestId("tip-close").click();
    else if (p.choice) throw new Error(`知らない 問い: ${p.choice.prompt}`);
    else if (p.verdict) {
      if (p.verdict.text !== last) {
        last = p.verdict.text;
        await shot(`verdict-${p.verdict.ok ? "ok" : "ng"}`);
      }
      await quest(page, "advance");
    } else if (p.line) {
      if (p.line.text !== last) {
        last = p.line.text;
        await page.waitForTimeout(1200);
        await shot(`line-${p.line.who}`);
      }
      await quest(page, "advance");
    } else if (p.waitingFor) {
      if (p.waitingFor === "click:harada") {
        await page.waitForTimeout(1500);
        await shot("wait-futari");
        await quest(page, "emit", kimura ? "click:harada" : "click:kimura");
        kimura = true;
      } else await quest(page, "emit", p.waitingFor);
    }
    await page.waitForTimeout(200);
  }
  throw new Error(`時間切れ: ${name}`);
}

async function matcha(page: Page, name: string) {
  const shot = (n: string) => page.screenshot({ path: `${SHOTS}/${name}-matcha-${n}.png` });
  await quest(page, "openPanel", "research", "aoba");
  await expect(page.getByTestId("research")).toBeVisible();
  await page.getByTestId("research-page-matcha").click();
  await page.waitForTimeout(500);
  await expect(page.getByTestId("research-block-kona")).toBeVisible();
  await shot("1");
}

const at = (id: string) => (p: Play) => p.sectionId === id;
type Part = [title: string, go: (page: Page, tag: string, voice: boolean) => Promise<void>];
const PARTS: Part[] = [
  [
    "仕事の 地図",
    async (page, tag, voice) => {
      await start(page, "/stage/skillsheet?fast=1", voice);
      await run(page, `${tag}-2chizu`, voice, at("s02-ses"));
    },
  ],
  [
    "会う 人の 紙",
    async (page, tag, voice) => {
      await start(page, "/stage/hajimete?fast=1", voice);
      await run(page, `${tag}-3kami`, voice, (p) => p.waitingFor === "click:entrance");
    },
  ],
  [
    "先に あいさつする 人",
    async (page, tag, voice) => {
      await start(page, "/stage/hajimete?fast=1&from=s04-mado", voice);
      await run(page, `${tag}-3futari`, voice, at("s05-rule"));
    },
  ],
  [
    "エレベーターの 社長",
    async (page, tag, voice) => {
      await start(page, "/stage/kisha?fast=1", voice);
      await run(page, `${tag}-4ev`, voice, (p) => p.waitingFor === "click:hendy");
    },
  ],
  [
    "報告の 手本",
    async (page, tag, voice) => {
      await start(page, "/stage/kisha?fast=1&from=s02-hokoku", voice);
      await run(page, `${tag}-4tehon`, voice, (p) => p.panel?.mode === "kisha-komatta");
    },
  ],
  [
    "朝礼の 報告と 抹茶の 話",
    async (page, tag, voice) => {
      await start(page, "/stage/stage3?fast=1", voice);
      await run(page, `${tag}-5chorei`, voice, (p) => p.panel?.mode === "chorei-standup");
      await matcha(page, `${tag}-6`);
    },
  ],
  [
    "守る こと",
    async (page, tag, voice) => {
      await start(page, "/stage/youken?fast=1&from=s08-goui", voice);
      await run(page, `${tag}-7mamoru`, voice, (p) => p.panel?.id === "mail");
    },
  ],
];

for (const [title, go] of PARTS)
  for (const voice of [true, false])
    test(`${title}（${voice ? "キーが ある 人" : "スマホの 幅・キーが 無い 人"}）`, async ({
      page,
    }) => {
      test.setTimeout(10 * 60 * 1000);
      page.setDefaultTimeout(STEP_TIMEOUT);
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      if (!voice) await page.setViewportSize({ width: 390, height: 844 });
      await go(page, voice ? "pc" : "sp", voice);
      expect(errors).toEqual([]);
    });
