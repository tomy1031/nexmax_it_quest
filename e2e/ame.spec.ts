import { expect, test, type Page } from "@playwright/test";
import { passListening, passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 日本の 生活「雨の 朝：電車が おくれる」（docs/design/01_ステージ1.md の「雨の 朝」）を 最初から 最後まで 通す。
 * 家で 傘を 持つ → 雨の 道 → 天王寺の ホームの 遅延（電光掲示板を 読む）→ ヘンディさんに おくれる 連絡を 書く →
 * 阿波座の 改札で 遅延証明書（スマホ）→ 会社で 見せる → 修了証。
 * 選ぶ 問題は 1回目に わざと まちがえる。書く 連絡は 1回目に 不合格の 文を 送る。反対の 電車にも 1回 乗ろうと する。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  stageId: string;
  sectionId: string;
  line: { text: string } | null;
  verdict: unknown;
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
      (window as unknown as { __quest: Record<string, (...x: string[]) => void> }).__quest[f!]?.(
        ...(a as string[]),
      ),
    [fn, args] as const,
  );
const targets = (page: Page) =>
  page.evaluate(() =>
    Object.keys(
      (window as unknown as { __quest: { layout: () => { targets: object } } }).__quest.layout()
        .targets,
    ),
  );

/** 3D の 中の ことばの 印を 押して、カードが 出て、ことばノートに 入るのを 確かめる。台本は 進まない。 */
async function pressWord(page: Page, word: string, waiting: string) {
  await quest(page, "emit", `click:word-${word}`);
  await expect(page.getByTestId("word-card")).toHaveAttribute("data-word", word);
  await page.screenshot({ path: `${SHOTS}/ame-word-${word}.png` });
  await page.getByTestId("word-card-know").click();
  await expect(page.getByTestId("word-card")).toHaveCount(0);
  expect((await play(page)).waitingFor).toBe(waiting);
}

test("雨の 朝を 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(15 * 60 * 1000);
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

  await page.goto("/stage/ame?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const sections: string[] = [];
  const wrongChoice = new Set<string>();
  let choices = 0;
  let wrongTrain = false;
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 14 * 60 * 1000;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.sectionId && sections.at(-1) !== p.sectionId) sections.push(p.sectionId);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/ame-preview-${p.sectionId}.png` });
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
        await expect(page.getByTestId("certificate")).toContainText("delay certificate");
        await page.screenshot({ path: `${SHOTS}/ame-zz-certificate.png` });
        expect(panels).toEqual(["report:delay", "certificate:"]);
        expect(tips).toEqual(["okureru-renraku", "chien-shomeisho"]);
        expect(choices).toBe(3);
        expect(wrongTrain).toBe(true);
        expect([...new Set(sections)]).toEqual([
          "a01-kasa",
          "a02-street",
          "a03-delay",
          "a04-awaza",
          "a05-office",
        ]);
        // 朝の 連絡（ステージ1）の 文は 上書き しない
        const report = await page.evaluate(
          () => JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state.reportText,
        );
        expect(report ?? "").not.toContain("おくれ");
        expect(errors).toEqual([]);
        await page.getByTestId("cert-close").click();
        await expect(page).toHaveURL(/\/stages$/);
        return;
      }
      if (p.panel.id !== "report") throw new Error(`知らない 画面: ${key}`);
      // 形（れい）は、ヒントを 押すまで 出ない
      await expect(page.getByTestId("report-example")).toHaveCount(0);
      await page.screenshot({ path: `${SHOTS}/ame-report-0.png` });
      // 1回目: おくれる ことが 書いて いない → 不合格（送れない）
      await page.getByTestId("report-input").fill("おはようございます。");
      await page.getByTestId("report-send").click();
      await expect(page.getByTestId("report-error")).toBeVisible();
      await expect(page.getByTestId("report-close")).toHaveCount(0);
      // 2回目: 何分 おくれるかが 無い → 不合格
      await page.getByTestId("report-input").fill("電車が おくれて います。");
      await page.getByTestId("report-send").click();
      await expect(page.getByTestId("report-error")).toBeVisible();
      await expect(page.getByTestId("report-close")).toHaveCount(0);
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${SHOTS}/ame-report-1-ng.png` });
      // ヒントを 押すと 形が 出る
      await page.getByTestId("report-hint").click();
      await expect(page.getByTestId("report-example")).toBeVisible();
      // N5 の 学生が 先に 使う「おそい」でも 通る。「おくれます」と 言う ことも 教える
      await page.getByTestId("report-input").fill("電車が おそいです。15分 ほど おそく 着きます。");
      await page.getByTestId("report-send").click();
      await expect(page.getByTestId("report")).toContainText("ありがとう");
      await expect(page.getByTestId("report-osoi-note")).toContainText("おくれます");
      await expect(page.getByTestId("report")).toContainText("ください");
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${SHOTS}/ame-report-2-ok.png` });
      await page.getByTestId("report-close").click();
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/ame-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      // 1回目は わざと まちがえる（選択肢 0 は どの 問題でも 不正解。正解は いちばん 下）
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        choices += 1;
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${SHOTS}/ame-choice-${choices}.png` });
        await page.getByTestId("choice-0").click();
        await page.waitForTimeout(500);
        expect((await play(page)).verdict).toBeTruthy();
      } else {
        await page.getByTestId(`choice-${p.choice.options.length - 1}`).click();
        await page.waitForTimeout(300);
      }
      continue;
    }
    if (p.verdict || p.line) {
      const text = p.line?.text ?? "";
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1800);
        await page.screenshot({ path: `${SHOTS}/ame-stage-${p.sectionId}.png` });
      }
      for (const [mark, name] of [
        ["外が 暗い", "window"],
        ["青い 傘", "genkan"],
        ["さして 歩いて", "street"],
        ["字が 出て いる", "led-delay"],
        ["スマホで 見られる", "cert-phone"],
        ["大変でしたね", "hendy"],
      ] as const)
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(2000);
          await page.screenshot({ path: `${SHOTS}/ame-fx-${name}.png` });
        }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      const key = `wait-${p.sectionId}-${w}`;
      if (!seen.has(key)) {
        seen.add(key);
        await page.waitForTimeout(1200);
        await page.screenshot({
          path: `${SHOTS}/ame-wait-${p.sectionId}-${w.replace(":", "-")}.png`,
        });
        const tg = await targets(page);
        if (w === "click:umbrella") expect(tg).toContain("umbrella");
        if (p.sectionId === "a03-delay" && w === "click:train-2") {
          // 電光掲示板の 下の 遅延の 字の 印
          expect(tg).toEqual(expect.arrayContaining(["word-chien", "train-1", "train-2"]));
          await pressWord(page, "chien", w);
        }
        if (w === "click:chien-poster") expect(tg).toContain("chien-poster");
        if (w === "click:gate") {
          // 遅延証明書を 見た あと: ポスターの 題の ことばと、スマホの 画面の なぜ？
          expect(tg).toEqual(expect.arrayContaining(["word-chien-shomeisho", "why-chien-web"]));
          await pressWord(page, "chien-shomeisho", w);
          await quest(page, "emit", "click:why-chien-web");
          // 問いが 先に 出て、押すと 答えが 出る
          await page.getByTestId("why-answer").click();
          await expect(page.getByTestId("why")).toContainText("ホームページ");
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${SHOTS}/ame-why-chien-web.png` });
          await page.getByTestId("why-close").click();
          await expect(page.getByTestId("why")).toHaveCount(0);
          expect((await play(page)).waitingFor).toBe(w);
        }
      }
      // 天王寺で 1回だけ 反対の 電車に 乗ろうと する → 不正解 → そのまま 待つ
      if (p.sectionId === "a03-delay" && w === "click:train-2" && !wrongTrain) {
        wrongTrain = true;
        await quest(page, "emit", "click:train-1");
        await page.waitForTimeout(400);
        continue;
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
});
