import { expect, test, type Page } from "@playwright/test";
import { passListening, passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 日本の 生活「病院へ 行く」（docs/design/08_ランチと飲み会.md §5-5）を 最初から 最後まで 通す。
 * 体温計を 見る → ビルの 案内板を 読んで 科を 選ぶ（1回目は まちがえる）→ 受付で 顔を 見せる → 画面と 声で 呼ばれる →
 * 医者に 症状を 声で 話す → 聞きたい ことを 自分で 選んで 聞く → 会計（3割）→ 薬局の 話 → 修了証。
 * 「日本の なぜ？」（お大事に・薬局）と ことばの 印も 押す。
 * 2つめの テストは Gemini の キーが 無い 人: 診察の 答えを 声の 代わりに 書く（台本の ifVar "nolive"）。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  line: { text: string } | null;
  verdict: unknown;
  choice: { prompt: string; options: string[] } | null;
  panel: { id: string; mode?: string } | null;
  tip: string | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
  todos: { id: string; done: boolean }[];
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
const spoken = (page: Page) =>
  page.evaluate(() => (window as unknown as { __fakeSpeak: string[] }).__fakeSpeak.join("|"));

/** 声の 会話の 答え（__fakeLive が 聞きとった ことに する 文。順番に 使う）。 */
const ANSWERS: Record<string, string[]> = {
  "byoin-shinsatsu": ["のどが痛いです。熱もあります", "おとといの朝からです", "37.8度です"],
};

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

type Run = {
  seen: Set<string>;
  panels: string[];
  tips: string[];
  choices: number;
  calledBeforeRoom: boolean;
};

/** 台本を 最後（修了証）まで 進める。 */
async function runToEnd(page: Page, tag: string, live: boolean): Promise<Run> {
  const r: Run = { seen: new Set(), panels: [], tips: [], choices: 0, calledBeforeRoom: false };
  const wrongChoice = new Set<string>();
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-12。確かめる 中身は 同じ）
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 15 * 60 * 1000;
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
    // 1文ずつ 聞いて 打つ 練習（全部の 文を 打つ）
    if (p.panel?.id === "listening-lines") {
      await passListening(page, p.panel.mode!);
      await page.waitForTimeout(300);
      continue;
    }
    if (p.panel) {
      const key = `${p.panel.id}:${p.panel.mode ?? ""}`;
      if (r.panels.at(-1) !== key) r.panels.push(key);
      await page.waitForTimeout(500);
      if (p.panel.id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/${tag}-zz-certificate.png` });
        return r;
      }
      if (p.panel.id === "form" && p.panel.mode === "shinsatsu") {
        await expect(page.getByTestId("yform")).toHaveAttribute("data-mode", "shinsatsu");
        // 声の 会話と 同じ 3つの 質問に、自分の 文で 書く
        await page.getByTestId("yform-doushita").fill("のどが 痛いです。熱も あります。");
        await page.getByTestId("yform-itsu").fill("おとといからです。");
        await page.getByTestId("yform-nando").fill("38度");
        await page.getByTestId("yform-check").click();
        await expect(page.getByTestId("yform-mark-doushita")).toHaveText("○");
        await expect(page.getByTestId("yform-fix-nando")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/${tag}-shinsatsu-1-miss.png` });
        await page.getByTestId("yform-nando").fill("37.8度です");
        await page.getByTestId("yform-check").click();
        await expect(page.getByTestId("yform-done")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/${tag}-shinsatsu-2-ok.png` });
        await page.getByTestId("yform-done").click();
        await page.waitForTimeout(300);
        continue;
      }
      if (p.panel.id !== "talk") throw new Error(`知らない 画面: ${key}`);
      if (!live) throw new Error(`キーが 無いのに 声の 会話: ${key}`);
      const mode = p.panel.mode ?? "";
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
      if (r.tips.at(-1) !== p.tip) r.tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/${tag}-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        r.choices += 1;
        await page.waitForTimeout(3500);
        await page.screenshot({ path: `${SHOTS}/${tag}-choice-${r.choices}.png` });
        await page.getByTestId("choice-0").click();
        await page.waitForTimeout(500);
        // 何科かは まちがえると「不正解」。先生に 聞く ことは、どれを えらんでも 答えて もらえる
        if (key.includes("どこへ")) expect((await play(page)).verdict).toBeTruthy();
        else expect((await play(page)).line?.text).toContain("金曜日から");
        await page.screenshot({ path: `${SHOTS}/${tag}-choice-${r.choices}-0.png` });
      } else {
        await page.getByTestId(`choice-${p.choice.options.length - 1}`).click();
        await page.waitForTimeout(300);
      }
      continue;
    }
    if (p.verdict || p.line) {
      const text = p.line?.text ?? "";
      if (text.includes("%")) await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (p.sectionId && !r.seen.has(`sec-${p.sectionId}`)) {
        r.seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/${tag}-stage-${p.sectionId}.png` });
      }
      for (const [mark, name] of [
        ["まだ 熱が", "thermo"],
        ["4つ あります", "kanban"],
        ["顔で 分かる", "reader"],
        ["わたしの 名前", "call-me"],
        ["あーーん", "doctor"],
        ["3割", "kaikei"],
      ] as const)
        if (text.includes(mark) && !r.seen.has(name)) {
          r.seen.add(name);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/${tag}-fx-${name}.png` });
        }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      // 診察室に 入る 前に、名前が 声で 呼ばれて いる
      if (w === "click:shinsatsu-2" && (await spoken(page)).includes("ソクさん"))
        r.calledBeforeRoom = true;
      if (!r.seen.has(`wait-${w}`)) {
        r.seen.add(`wait-${w}`);
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${SHOTS}/${tag}-wait-${w.replace(":", "-")}.png` });
      }
      // ことばの 印（診察室の 札）を 押す → ことばの カードが 出る。台本は 進まない
      if (w === "click:shinsatsu-2" && !r.seen.has("word-spot")) {
        r.seen.add("word-spot");
        const spots = (await targets(page)).filter((k) => k.startsWith("word-"));
        for (const id of ["word-naika", "word-uketsuke", "word-kaikei", "word-shinsatsu"])
          expect(spots).toContain(id);
        await quest(page, "emit", "click:word-shinsatsu");
        await expect(page.getByTestId("word-card")).toHaveAttribute("data-word", "shinsatsu");
        await page.screenshot({ path: `${SHOTS}/${tag}-word-spot.png` });
        await page.getByTestId("word-card-know").click();
        await expect(page.getByTestId("word-card")).toHaveCount(0);
        expect((await play(page)).waitingFor).toBe(w);
      }
      // 日本の なぜ？: 問診票の 台・医者の 机・会計の トレー。台本は 進まない
      for (const [when, why] of [
        ["click:shinsatsu-out", "why-odaijini"],
        ["click:door-out", "why-yakkyoku"],
      ] as const)
        if (w === when && !r.seen.has(why) && (await targets(page)).includes(why)) {
          r.seen.add(why);
          await quest(page, "emit", `click:${why}`);
          await expect(page.getByTestId("why")).toBeVisible();
          await page.waitForTimeout(400);
          await page.screenshot({ path: `${SHOTS}/${tag}-${why}.png` });
          await page.getByTestId("why-close").click();
          await expect(page.getByTestId("why")).toHaveCount(0);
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

test("病院へ 行く ステージを 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(16 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page);
  await page.goto("/stage/byoin?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  // 声の 会話は キーが ある ときだけ 出る（optional）。テストでは はじめから 声の 会話の 代わりを 置く
  await page.evaluate((a) => {
    const w = window as unknown as { __fakeLive: unknown; __fakeSpeak: string[] };
    w.__fakeLive = { answers: a, reply: "はい" };
    w.__fakeSpeak = [];
  }, ANSWERS["byoin-shinsatsu"]!);

  const r = await runToEnd(page, "byoin", true);
  expect(r.panels).toEqual(["talk:byoin-shinsatsu", "certificate:"]);
  expect(r.tips).toEqual([]);
  expect(r.choices).toBe(2);
  expect(r.calledBeforeRoom).toBe(true);
  for (const s of ["word-spot", "why-odaijini", "why-yakkyoku"]) expect(r.seen.has(s)).toBe(true);
  expect((await play(page)).todos.map((x) => [x.id, x.done])).toEqual([["byoin", true]]);
  expect(errors).toEqual([]);
});

test("キーが 無い 人は、診察の 答えを 書いて 伝える", async ({ page }) => {
  test.setTimeout(6 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page);
  await page.goto("/stage/byoin?fast=1&from=s05-shinsatsu");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  await page.evaluate(() => {
    (window as unknown as { __fakeSpeak: string[] }).__fakeSpeak = [];
  });
  const r = await runToEnd(page, "byoin-nokey", false);
  expect(r.panels).toEqual(["form:shinsatsu", "certificate:"]);
  expect(errors).toEqual([]);
});
