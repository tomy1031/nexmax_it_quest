import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * SES「はじめての 日」の 前半（docs/design/13_はじめての日.md 場面1〜3）を 最初から 通す。
 * ビルの 前（時計 8:45・ビジネスカジュアルの 奥田さん）→ 1階の 受付（奥田さんの 見本 → 声の 会話 → 入館証が 首に かかる）→
 * ゲート（奥田さんの 見本 → 自分で タッチ → 知らない 人を 入れない（1回目は わざと まちがえて 赤く 閉じる）→ 声で 断る）→
 * エレベーター（1回目は わざと 低層階 → 高層階）→ 16 から 30 へ → 修了証（場面4から 先は まだ 無い）。
 * 1本目は 声の 会話（__fakeLive の にせの 相手）。2本目は キーが 無い 人の 道（書いて 伝える）。
 * 見せる 物 V1〜V6 の 写真を 残す。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  scene: string | null;
  line: { text: string } | null;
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
const quest = (page: Page, fn: string, arg?: string) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: string) => void> }).__quest[f!]?.(a),
    [fn, arg] as const,
  );

const ANSWERS: Record<string, string[]> = {
  "nyukan-uketsuke": [
    "おはようございます。ネクストメイクのソクです。",
    "システムの木村さんと約束があります。",
  ],
  "gate-kotowaru": ["すみません。受付で聞いてください。"],
};
const WRITE: Record<string, { miss: string; ok: string }> = {
  "nyukan-uketsuke": {
    miss: "ソクです。",
    ok: "ネクストメイクの ソクです。木村さんと 約束が あります。",
  },
  "gate-kotowaru": { miss: "だめです。", ok: "すみません。受付で 聞いて ください。" },
};
const RIGHT: Record<string, string> = {
  "どう しますか。": "『受付で 聞いて ください』と 言う",
};

async function setup(page: Page, voice: boolean) {
  await page.addInitScript(() => {
    window.__fakeProgress = { rows: [] } as never;
  });
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    g.state.stages = { skillsheet: { cleared: true, clearedAt: "2026-05-20T12:00:00.000Z" } };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });
  await page.goto("/stage/hajimete?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  if (voice)
    await page.evaluate(() => {
      (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: [], reply: "はい" };
    });
}

async function runStage(page: Page, voice: boolean) {
  const tag = voice ? "hajimete" : "hajimete-write";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, voice);

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const verdicts: string[] = [];
  const wrongChoice = new Set<string>();
  const deadline = Date.now() + 14 * 60 * 1000;

  const shot = async (name: string, wait = 1500) => {
    if (seen.has(name)) return;
    seen.add(name);
    await page.waitForTimeout(wait);
    await page.screenshot({ path: `${SHOTS}/${tag}-${name}.png` });
  };

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      await shot(`preview-${p.sectionId}`, 300);
      await page.getByTestId("word-preview-go").click();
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
        await page.screenshot({ path: `${SHOTS}/${tag}-zz-certificate.png` });
        expect(panels).toEqual(["talk:nyukan-uketsuke", "talk:gate-kotowaru", "certificate:"]);
        expect(tips).toEqual(["hitori-zutsu"]);
        expect(verdicts).toEqual([
          "ng:不正解。ゲートは 1人ずつ 通ります。",
          "ok:正解。知らない 人を 入れません。",
          "ng:不正解。看板を 見ましょう。30階は『高層階』です。",
          "ok:正解。30階は『高層階』です。",
        ]);
        // 入館証は 持ち物に 残る（このあとの ステージで 使う）
        const game = await page.evaluate(() =>
          JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}"),
        );
        expect(game.state.inventory).toContain("nyukansho");
        expect(game.state.stages.hajimete.cleared).toBe(true);
        // 先生の 画面へ: 選んだ 答え・3D の 物を 押した 判定・書いた 文
        const sent = (await page.evaluate(() => window.__fakeProgress?.answers ?? [])) as {
          item_id: string;
          answer: string;
          result: string;
        }[];
        expect(sent.filter((r) => r.item_id.startsWith("choice:")).map((r) => r.result)).toEqual([
          "ng",
          "ok",
        ]);
        expect(sent.filter((r) => r.item_id.startsWith("task:")).map((r) => r.result)).toEqual([
          "ng",
          "ok",
        ]);
        if (!voice) {
          const w = sent.filter((r) => r.item_id.startsWith("talkwrite:"));
          expect(w.map((r) => `${r.item_id}:${r.result}`)).toEqual([
            "talkwrite:nyukan-uketsuke:text:ng",
            "talkwrite:nyukan-uketsuke:text:ok",
            "talkwrite:gate-kotowaru:text:ng",
            "talkwrite:gate-kotowaru:text:ok",
          ]);
        }
        expect(errors).toEqual([]);
        return;
      }
      if (p.panel.id !== "talk") throw new Error(`知らない 画面: ${key}`);
      const mode = p.panel.mode ?? "";
      if (!voice) {
        // キーが 無い 人: 書いて 伝える。1回目は 足りない 文 → 直す
        await expect(page.getByTestId("talk-write")).toBeVisible();
        await page.getByTestId("talk-write-input").fill(WRITE[mode]!.miss);
        await page.getByTestId("talk-write-check").click();
        await expect(page.getByTestId("talk-write-retry")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/${tag}-talk-${mode}-retry.png` });
        await page.getByTestId("talk-write-input").fill(WRITE[mode]!.ok);
        await page.getByTestId("talk-write-check").click();
        await expect(page.getByTestId("talk-write-ok")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/${tag}-talk-${mode}-ok.png` });
        await page.getByTestId("talk-write-next").click();
        await page.waitForTimeout(300);
        continue;
      }
      await page.evaluate((a) => {
        (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: a, reply: "はい" };
      }, ANSWERS[mode] ?? []);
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
      await page.screenshot({ path: `${SHOTS}/${tag}-talk-${mode}-done.png` });
      await page.getByTestId("talk-next").click();
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await shot(`tip-${p.tip}`, 250);
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const prompt = p.choice.prompt;
      const right = p.choice.options.indexOf(RIGHT[prompt] ?? "");
      expect(right).toBeGreaterThanOrEqual(0);
      if (!wrongChoice.has(prompt)) {
        wrongChoice.add(prompt);
        await shot("choice-gate", 3000);
        await page.getByTestId(`choice-${right === 0 ? 1 : 0}`).click();
      } else {
        await page.getByTestId(`choice-${right}`).click();
      }
      await page.waitForTimeout(300);
      continue;
    }
    if (p.verdict) {
      const v = `${p.verdict.ok ? "ok" : "ng"}:${p.verdict.text}`;
      if (verdicts.at(-1) !== v) verdicts.push(v);
      // V5: 2人で 通ろうと して 赤く 閉じた ゲート
      if (v.includes("1人ずつ")) await shot("v5-gate-red", 500);
      await quest(page, "advance");
      await page.waitForTimeout(150);
      continue;
    }
    if (p.line) {
      const text = p.line.text;
      if (text.includes("%")) await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (!seen.has(`sec-${p.sectionId}`)) await shot(`sec-${p.sectionId}`);
      for (const [mark, name] of [
        ["8時45分", "v1-clock"],
        ["15分 前", "v1-okuda"],
        ["名前を 言います", "v2-reception"],
        ["首に かけて", "v3-pass-out"],
        ["ビルに 入る ための", "v3-pass-on"],
        ["タッチします", "v4-gate"],
        ["カードを 忘れました", "v4-stranger"],
        ["エレベーターは 2つ", "v6-signs"],
      ] as const)
        if (text.includes(mark)) await shot(name, name === "v3-pass-on" ? 2500 : 1500);
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      await shot(`wait-${w.replace(":", "-")}`, 3000);
      if (w === "click:elevator-high" && !seen.has("low-first")) {
        // 1回目は わざと 低層階の エレベーターを 押す
        seen.add("low-first");
        await quest(page, "emit", "click:elevator-low");
      } else {
        await quest(page, "emit", w);
        if (w === "click:elevator-high") await shot("v6-elevator-up", 1200);
      }
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
}

test("SES はじめての 日（ロビー）を 声の 会話で 通す", async ({ page }) => {
  test.setTimeout(16 * 60 * 1000);
  await runStage(page, true);
});

test("SES はじめての 日（ロビー）を キーが 無い 人の 道（書いて 伝える）で 通す", async ({
  page,
}) => {
  test.setTimeout(16 * 60 * 1000);
  await runStage(page, false);
});
