import { expect, test, type Page } from "@playwright/test";
import { micReady, tapMic } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 1日目の 最後「帰りに コンビニ」（docs/design/12_1日目の流れ.md §1-9）を 最初から 最後まで 通す。
 * ケースから 晩ご飯を 1つ 選ぶ → レジの 横の 温かい ケースを 見る → 前の 人への「温めますか」を 聞く →
 * フライドチキンを 声で たのみ、袋と はらい方を 声で 答える → どこで 食べるかを 選ぶ → 店を 出る → 修了証。
 * 選ぶ 問題は、1回目に わざと まちがえる。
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
  dayClock: string | null;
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
  "konbini-register": ["フライドチキンも1つください", "いいえ、大丈夫です", "現金でお願いします"],
};

test("1日目の 帰りの コンビニを 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(14 * 60 * 1000);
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

  // 1日目の 最後の 店。勤怠を クリアする 前は 開かない。開発の ?unlock=1 で 開く
  await page.goto("/stages");
  await page.getByTestId("area-tab-day1pm").click();
  await page.getByTestId("stage-tab-konbini").click();
  await expect(page.getByTestId("stage-card-konbini")).toHaveAttribute("data-locked", "true");
  await expect(page.getByTestId("konbini-start")).toBeDisabled();
  await page.goto("/stages?unlock=1");
  await page.getByTestId("area-tab-day1pm").click();
  await page.getByTestId("stage-tab-konbini").click();
  await expect(page.getByTestId("konbini-start")).toBeEnabled();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/konbini-00-stages.png` });

  await page.goto("/stage/konbini?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const wrongChoice = new Set<string>();
  let choices = 0;
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 13 * 60 * 1000; // 遅い 機械（CI）で 4分半 かかり、4分では 時間切れに なった

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/konbini-preview-${p.sectionId}.png` });
      }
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
        await page.screenshot({ path: `${SHOTS}/konbini-zz-certificate.png` });
        // 修了証の 上の 1日の 時計: コンビニに スタンプ。ほかは まだなので、次は ステージ1が 光る
        expect(seen.has("day-clock")).toBe(true);
        await expect(page.getByTestId("day-clock-cert")).toBeVisible();
        await expect(page.getByTestId("day-clock-cert-step-konbini")).toHaveAttribute(
          "data-mark",
          "done",
        );
        await expect(page.getByTestId("day-clock-cert-now")).toHaveAttribute(
          "data-stage",
          "stage1",
        );
        expect(panels).toEqual(["talk:konbini-register", "certificate:"]);
        expect(tips).toEqual([
          "konbini",
          "konbini-hot",
          "atatame",
          "rejibukuro",
          "arukitabe",
          "konbini-ninki",
        ]);
        expect(choices).toBe(2);
        // 選んだ 物（お弁当・550円）と、声で たのんだ フライドチキン（240円）の 合計が セリフに 入った
        expect(p.vars.itemid).toBe("bento");
        expect(p.vars.price).toBe("550");
        expect(p.vars.total).toBe("790");
        // 食べ物ずかんに フライドチキンが 入った（お弁当は 入らない）
        const foods = await page.evaluate(
          () => JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state.foods,
        );
        expect(foods).toContain("konbini-chicken");
        expect(errors).toEqual([]);
        return;
      }
      if (p.panel.id !== "talk") throw new Error(`知らない 画面: ${key}`);
      const mode = p.panel.mode ?? "";
      await page.evaluate((a) => {
        (window as unknown as { __fakeLive: unknown }).__fakeLive = {
          answers: a,
          reply: "かしこまりました",
        };
      }, ANSWERS[mode] ?? []);
      await page.getByTestId("talk-start").click();
      for (let i = 0; i < 30; i += 1) {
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
      await page.screenshot({ path: `${SHOTS}/konbini-talk-${mode}-done.png` });
      await page.getByTestId("talk-next").click();
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/konbini-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      // 1回目は わざと まちがえる（選択肢 0 は どの 問題でも 不正解）
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        choices += 1;
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${SHOTS}/konbini-choice-${choices}.png` });
        await page.getByTestId("choice-0").click();
        await page.waitForTimeout(500);
        expect((await play(page)).verdict).toBeTruthy();
        await page.screenshot({ path: `${SHOTS}/konbini-choice-${choices}-wrong.png` });
      } else {
        await page.getByTestId(`choice-${p.choice.options.length - 1}`).click();
        await page.waitForTimeout(300);
      }
      continue;
    }
    // 1日目の 最後: 1日の 時計が 全部 そろう（かるい 設定なので 動きは 無く、すぐ そろう。12 §7-2）
    if (p.dayClock) {
      expect(p.dayClock).toBe("complete");
      const big = page.getByTestId("day-clock-big");
      await expect(big).toHaveAttribute("data-complete", "1");
      await expect(big).toHaveAttribute("data-day", "day1");
      await expect(big).toHaveAttribute("data-done", "7");
      await expect(page.getByTestId("day-clock-big-stamp")).toHaveCount(7);
      await expect(page.getByTestId("day-clock-big-clear")).toContainText("クリア");
      await expect(page.getByTestId("day-clock-next")).toBeEnabled();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${SHOTS}/konbini-day-clock.png` });
      seen.add("day-clock");
      await page.getByTestId("day-clock-next").click();
      await page.waitForTimeout(200);
      continue;
    }
    if (p.verdict || p.line) {
      const text = p.line?.text ?? "";
      if (text.includes("%")) await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/konbini-stage-${p.sectionId}.png` });
      }
      // 場面の 見どころ（たな・レンジ・レジの 上の 物・袋）を 写真に 残す
      for (const [mark, name] of [
        ["値段が 書いて", "case"],
        ["温かい 物が あります", "hotcase"],
        ["お弁当を 温めます", "microwave"],
        ["1点ですね", "counter"],
        ["はい。お願いします。", "chicken"],
        ["ありがとうございました。", "bag"],
      ] as const)
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/konbini-fx-${name}.png` });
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
        await page.screenshot({ path: `${SHOTS}/konbini-wait-${w.replace(":", "-")}.png` });
      }
      // 札の 字を 押す（3D の 中の ことばの 印）→ ことばの カードが 出て、ことばノートに 入る。台本は 進まない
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
          "word-atatameru",
          "word-fukuro",
          "word-onigiri",
          "word-reji",
        ]);
        await quest(page, "emit", "click:word-onigiri");
        await expect(page.getByTestId("word-card")).toHaveAttribute("data-word", "onigiri");
        await page.screenshot({ path: `${SHOTS}/konbini-word-spot.png` });
        await page.getByTestId("word-card-know").click();
        await expect(page.getByTestId("word-card")).toHaveCount(0);
        expect((await play(page)).waitingFor).toBe(w);
        const saved = await page.evaluate(
          () => JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state.words,
        );
        expect(saved.onigiri).toBeTruthy();
        continue;
      }
      // たなの お弁当を 押す（場面が 名前と 値段を 入れて、選んだ 合図を 出す）
      await quest(page, "emit", w === "item:chosen" ? "click:item-bento" : w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
});
