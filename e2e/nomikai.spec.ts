import { expect, test, type Page } from "@playwright/test";
import {
  STAGE_TEST_TIMEOUT,
  STAGE_TIME,
  enterPlanetArea,
  micReady,
  passListening,
  passWordPreview,
  tapMic,
} from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 日本の 生活「はじめての 飲み会」（docs/design/08_ランチと飲み会.md §3）を 最初から 最後まで 通す。
 * 席を 選ぶ（おくの 席＝上座を 押すと、だれの 席かを 聞いて また 選ぶ）→ 飲み物を 声で 注文 → 自分なら どう するか（乾杯の 前・取りばし・最後の 1つ・二次会）を 選ぶ →
 * 食べながら 話す → お礼を 言って 帰る → 修了証。選ぶ 所は、どれを 選んでも 進む（○✕は 出ない。まわりの 人が 反応する）。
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
  vars: Record<string, string>;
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
  // 1回目は 飲み物の 名前が 無い（もう一度に なる）
  "nomikai-drink": ["お願いします", "ウーロン茶をお願いします"],
  "nomikai-kanpai": ["乾杯", "お疲れさまです"],
  // 1つめの 質問は ?q=1 で「休みは 何を しますか」に 決める（ふだんは 3つから でたらめ）
  "nomikai-chat": ["サッカーをします", "アモックがおいしいです", "ヘンディさんは何が好きですか"],
  "nomikai-last": ["最後の1つ、どうですか", "では、いただきます"],
  "nomikai-okane": ["お金は、いくら払いますか"],
  "nomikai-kotowaru": ["すみません、今日は帰ります"],
  "nomikai-leave": ["今日はありがとうございました", "お先に失礼します"],
};

/** 自分なら どう するか（選ぶ 番号）。最後の 1つは 声で 聞く 道、二次会は 行く 道を 通る。 */
const PICK: Record<string, number> = {
  "自分の 飲み物が 来ました。どう しますか。": 0,
  "からあげを 自分の 皿に 取ります。どう しますか。": 0,
  "最後の 1つです。どう しますか。": 1,
  "二次会に さそわれました。どう 答えますか。": 1,
};

test("はじめての 飲み会を 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(STAGE_TEST_TIMEOUT);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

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

  // 町の 生活。たのまれた 仕事（勤怠）を 終える 前は 開かない。開発の ?unlock=1 で 開く
  await page.goto("/stages");
  await enterPlanetArea(page, "town1");
  await page.getByTestId("stage-tab-nomikai").click();
  await expect(page.getByTestId("stage-card-nomikai")).toHaveAttribute("data-locked", "true");
  await expect(page.getByTestId("nomikai-start")).toBeDisabled();
  await page.goto("/stages?unlock=1");
  await enterPlanetArea(page, "town1");
  await page.getByTestId("stage-tab-nomikai").click();
  await expect(page.getByTestId("nomikai-start")).toBeEnabled();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/nomikai-00-stages.png` });

  await page.goto("/stage/nomikai?fast=1&q=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  let seatWrong = 0;
  let drinkRetry = false;
  const choices: string[] = [];
  let askedHoliday = false;
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + STAGE_TIME;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/nomikai-preview-${p.sectionId}.png` });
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
        await page.screenshot({ path: `${SHOTS}/nomikai-zz-certificate.png` });
        expect(panels).toEqual([
          "talk:nomikai-drink",
          "talk:nomikai-kanpai",
          "talk:nomikai-chat",
          "talk:nomikai-last",
          "talk:nomikai-okane",
          "talk:nomikai-kotowaru",
          "talk:nomikai-leave",
          "certificate:",
        ]);
        expect(tips).toEqual([
          "kamiza",
          "toriaezu",
          "kanpai",
          "toribashi",
          "enryo-no-katamari",
          "warikan",
          "nijikai",
          "yokujitsu-orei",
        ]);
        expect(askedHoliday).toBe(true);
        // 大皿の 3つの 料理が 食べ物ずかんに 入った（ずかんから「調べる」が できる）
        const foods = await page.evaluate(
          () => JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state.foods,
        );
        expect(foods).toEqual(expect.arrayContaining(["izakaya-karaage", "edamame", "yakitori"]));
        // 席は 2回（おく・まん中）押してから 決めた。選ぶ 所は 4つ
        expect(seatWrong).toBe(2);
        expect(choices).toEqual(Object.keys(PICK));
        expect(drinkRetry).toBe(true);
        expect(errors).toEqual([]);
        return;
      }
      if (p.panel.id !== "talk") throw new Error(`知らない 画面: ${key}`);
      const mode = p.panel.mode ?? "";
      await page.evaluate((a) => {
        (window as unknown as { __fakeLive: unknown }).__fakeLive = {
          answers: a,
          reply: "いいですね",
        };
      }, ANSWERS[mode] ?? []);
      await page.getByTestId("talk-start").click();
      for (let i = 0; i < 30; i += 1) {
        await page.waitForTimeout(500);
        // 重い ときに 見のがさないよう、毎回 「やり直し」の 表示を 確かめる
        if (mode === "nomikai-drink" && (await page.getByTestId("talk-retry").isVisible()))
          drinkRetry = true;
        if (
          mode === "nomikai-chat" &&
          !askedHoliday &&
          (await page.getByTestId("talk-partner").textContent())?.includes("しますか")
        ) {
          askedHoliday = true;
          await page.screenshot({ path: `${SHOTS}/nomikai-talk-chat-question.png` });
        }
        if (await page.getByTestId("talk-next").isVisible()) break;
        const mic = page.getByTestId("talk-mic");
        if (await micReady(mic)) {
          await tapMic(mic);
          await page.waitForTimeout(300);
          await tapMic(mic);
          await page.waitForTimeout(900);
          if (mode === "nomikai-drink" && (await page.getByTestId("talk-retry").isVisible()))
            drinkRetry = true;
        }
      }
      await page.screenshot({ path: `${SHOTS}/nomikai-talk-${mode}-done.png` });
      await page.getByTestId("talk-next").click();
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/nomikai-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      // どれを 選んでも 進む。○✕は 出ない（同じ 問いは 1回だけ）
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      expect(choices, key).not.toContain(key);
      choices.push(key);
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${SHOTS}/nomikai-choice-${choices.length}.png` });
      await page.getByTestId(`choice-${PICK[key]}`).click();
      await page.waitForTimeout(500);
      expect((await play(page)).verdict).toBeNull();
      await page.screenshot({ path: `${SHOTS}/nomikai-choice-${choices.length}-after.png` });
      continue;
    }
    if (p.verdict || p.line) {
      const text = p.line?.text ?? "";
      if (text.includes("%")) await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/nomikai-stage-${p.sectionId}.png` });
      }
      // 場面の 見どころ（部長が 来る・乾杯・料理・最後の 1つ）を 写真に 残す
      for (const [mark, name] of [
        ["部長が 来ました", "boss"],
        ["乾杯の あとで", "kanpai"],
        ["みんなで 食べます", "food"],
        ["あと 1つ", "last-one"],
      ] as const)
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/nomikai-fx-${name}.png` });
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
        await page.screenshot({ path: `${SHOTS}/nomikai-wait-${w.replace(":", "-")}.png` });
      }
      // 看板の 字を 押す（3D の 中の ことばの 印）→ ことばの カードが 出て、ことばノートに 入る。台本は 進まない
      if (!seen.has("word-spot")) {
        seen.add("word-spot");
        const spots = await page.evaluate(() =>
          Object.keys(
            (
              window as unknown as { __quest: { layout: () => { targets: object } } }
            ).__quest.layout().targets,
          ).filter((k) => k.startsWith("word-")),
        );
        expect(spots.sort()).toEqual([
          "word-edamame",
          "word-izakaya",
          "word-karaage",
          "word-reji",
          "word-yakitori",
        ]);
        await quest(page, "emit", "click:word-yakitori");
        await expect(page.getByTestId("word-card")).toHaveAttribute("data-word", "yakitori");
        await page.screenshot({ path: `${SHOTS}/nomikai-word-spot.png` });
        await page.getByTestId("word-card-know").click();
        await expect(page.getByTestId("word-card")).toHaveCount(0);
        const after = await play(page);
        expect(after.waitingFor).toBe(w);
        const saved = await page.evaluate(
          () => JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state.words,
        );
        expect(saved.yakitori).toBeTruthy();
        continue;
      }
      if (w === "click:seat-door" && seatWrong < 2) {
        // 1回目は おくの 席（上座）、2回目は まん中の 席を 押す → だれの 席かを 聞いて、また 選べる
        await quest(page, "emit", seatWrong === 0 ? "click:seat-back" : "click:seat-mid");
        seatWrong += 1;
        await page.waitForTimeout(500);
        const after = await play(page);
        expect(after.verdict).toBeNull();
        expect(after.line?.text).toContain(seatWrong === 1 ? "部長が" : "あとで 来る 人");
        await page.screenshot({ path: `${SHOTS}/nomikai-seat-wrong-${seatWrong}.png` });
        continue;
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(200);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
});
