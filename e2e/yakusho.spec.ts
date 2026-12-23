import { expect, test, type Page } from "@playwright/test";
import { passTimeCardIfShown, passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 日本の 生活「区役所で 住所の 届け出」（docs/design/08_ランチと飲み会.md §5-2）を 最初から 最後まで 通す。
 * 案内板を 読む → 番号札を 取る → 申請書を 自分で 書く（1回目は ひらがなの フリガナと 逆の 順の 住所で 出す）→
 * いすで 待つ → 呼び出しの 画面を 読む → 窓口で 声で 話す → 在留カードの 裏を 読む →
 * 声で 住民票の 写しを たのむ → 住民票の 日付を 読む → 区役所を 出る → 修了証。
 * 選ぶ 問題は、1回目に わざと まちがえる。
 * 町の 建物（ステージ選択）からの 入口は e2e/town3d.spec.ts で 見る。ここでは /stage/yakusho から 始める。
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
  focus: string | null;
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

/** 声の 会話の 答え（__fakeLive が 聞きとった ことに する 文。順番に 使う）。 */
const ANSWERS: Record<string, string[]> = {
  "yakusho-ask": ["転入届を出したいです", "はい、あります"],
  "yakusho-juminhyo": ["住民票の写しを1まいお願いします"],
};

test("区役所で 住所の 届け出を 最初から 最後まで 通す", async ({ page }) => {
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

  await page.goto("/stage/yakusho?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const wrongChoice = new Set<string>();
  let choices = 0;
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-12。確かめる 中身は 同じ）
  const deadline = Date.now() + 14 * 60 * 1000;

  while (Date.now() < deadline) {
    if (await passTimeCardIfShown(page)) continue;
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/yakusho-preview-${p.sectionId}.png` });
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
        await page.screenshot({ path: `${SHOTS}/yakusho-zz-certificate.png` });
        expect(panels).toEqual([
          "form:tennyu",
          "talk:yakusho-ask",
          "talk:yakusho-juminhyo",
          "certificate:",
        ]);
        expect(tips).toEqual(["kuyakusho", "zairyu-card", "my-number", "juminhyo"]);
        expect(choices).toBe(4);
        expect(p.todos.map((x) => [x.id, x.done])).toEqual([
          ["tennyu", true],
          ["juminhyo", true],
        ]);
        expect(seen.has("paper-spot")).toBe(true);
        expect(seen.has("why")).toBe(true);
        expect(seen.has("card-spot")).toBe(true);
        expect(errors).toEqual([]);
        return;
      }
      // 申請書（自分で 書く）。1回目は フリガナを ひらがなで、住所を 小さい 所から 書いて 出す
      if (p.panel.id === "form") {
        await expect(page.getByTestId("yform")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/yakusho-form-0.png` });
        await page.getByTestId("yform-name").fill("SOK PISETH");
        await page.getByTestId("yform-kana").fill("そく ぴせっと");
        await page.getByTestId("yform-country").fill("カンボジア");
        await page
          .getByTestId("yform-address")
          .fill("203 コーポ さくら 2丁目 5-8 さくら町 ひまわり区 大阪市");
        await page.getByTestId("yform-check").click();
        await expect(page.getByTestId("yform-fix-kana")).toContainText("カタカナ");
        await expect(page.getByTestId("yform-fix-address")).toContainText("順番");
        await expect(page.getByTestId("yform-mark-name")).toHaveText("○");
        await expect(page.getByTestId("yform-done")).toHaveCount(0);
        await page.screenshot({ path: `${SHOTS}/yakusho-form-1-miss.png` });
        await page.getByTestId("yform-kana").fill("ソク ピセット");
        await page
          .getByTestId("yform-address")
          .fill("大阪市 ひまわり区 さくら町 2丁目 5-8 コーポ さくら 203");
        await page.getByTestId("yform-check").click();
        await expect(page.getByTestId("yform-done")).toBeVisible();
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/yakusho-form-2-ok.png` });
        await page.getByTestId("yform-done").click();
        await page.waitForTimeout(300);
        continue;
      }
      if (p.panel.id !== "talk") throw new Error(`知らない 画面: ${key}`);
      const mode = p.panel.mode ?? "";
      await page.evaluate((a) => {
        (window as unknown as { __fakeLive: unknown }).__fakeLive = {
          answers: a,
          reply: "はい",
        };
      }, ANSWERS[mode] ?? []);
      await page.getByTestId("talk-start").click();
      for (let i = 0; i < 30; i += 1) {
        await page.waitForTimeout(500);
        if (await page.getByTestId("talk-next").isVisible()) break;
        const mic = page.getByTestId("talk-mic");
        // 会話が おわる 時に マイクが 消える ことが あるので、待ちすぎない（消えたら 次の 回で 「つぎへ」を 見る）
        const ready =
          (await mic.isVisible()) && (await mic.isEnabled({ timeout: 1000 }).catch(() => false));
        if (ready) {
          await mic.click();
          await page.waitForTimeout(300);
          await mic.click();
          await page.waitForTimeout(900);
        }
      }
      await page.screenshot({ path: `${SHOTS}/yakusho-talk-${mode}-done.png` });
      await page.getByTestId("talk-next").click();
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/yakusho-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      // カードの 裏を 読む 問題の ときは、カードに ことばの 印（在留カード）が ある
      if (key.includes("裏") && !seen.has("card-spot")) {
        seen.add("card-spot");
        expect(await targets(page)).toContain("word-zairyu-card");
      }
      // 住民票の 日付を 読む 問題の ときは、紙に ことばの 印（住民票）が ある
      if (key.includes("日付") && !seen.has("paper-spot")) {
        seen.add("paper-spot");
        expect(await targets(page)).toContain("word-juminhyo");
      }
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        choices += 1;
        // カメラが 札の アップに なるのを 待つ
        await page.waitForTimeout(3500);
        await page.screenshot({ path: `${SHOTS}/yakusho-choice-${choices}.png` });
        // 1回目は わざと まちがえる（選択肢 0 は どの 問題でも 不正解。正解は いちばん 下）
        await page.getByTestId("choice-0").click();
        await page.waitForTimeout(500);
        expect((await play(page)).verdict).toBeTruthy();
        await page.screenshot({ path: `${SHOTS}/yakusho-choice-${choices}-wrong.png` });
      } else {
        await page.getByTestId(`choice-${p.choice.options.length - 1}`).click();
        await page.waitForTimeout(300);
      }
      continue;
    }
    if (p.verdict || p.line) {
      const text = p.line?.text ?? "";
      if (text.includes("%")) await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/yakusho-stage-${p.sectionId}.png` });
      }
      // 場面の 見どころ（番号札・記入例・呼び出し・窓口・カードの 裏）を 写真に 残す
      for (const [mark, name] of [
        ["15番です", "ticket"],
        ["ローマ字です", "desk"],
        ["少しずつ", "calling"],
        ["窓口へ どうぞ", "call-15"],
        ["お預かり", "clerk"],
        ["裏に、新しい", "card"],
        ["写しです", "juminhyo"],
        ["裏を 読みましょう", "card-up"],
        ["住民票を 読みましょう", "paper-up"],
      ] as const)
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/yakusho-fx-${name}.png` });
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
        await page.screenshot({ path: `${SHOTS}/yakusho-wait-${w.replace(":", "-")}.png` });
      }
      // 3D の 中の ことばの 印（番号札の 札）を 押す → ことばの カードが 出る。台本は 進まない
      if (w === "click:hakken" && !seen.has("word-spot")) {
        seen.add("word-spot");
        const spots = (await targets(page)).filter((k) => k.startsWith("word-"));
        expect(spots.sort()).toEqual(["word-bangofuda", "word-kuyakusho", "word-madoguchi"]);
        await quest(page, "emit", "click:word-bangofuda");
        await expect(page.getByTestId("word-card")).toHaveAttribute("data-word", "bangofuda");
        await page.screenshot({ path: `${SHOTS}/yakusho-word-spot.png` });
        await page.getByTestId("word-card-know").click();
        await expect(page.getByTestId("word-card")).toHaveCount(0);
        expect((await play(page)).waitingFor).toBe(w);
        continue;
      }
      // 日本の なぜ？: 番号札の 機械の 印を 押すと カードが 出る。台本は 進まない
      if (w === "click:hakken" && !seen.has("why")) {
        seen.add("why");
        await quest(page, "emit", "click:why-bangofuda");
        await expect(page.getByTestId("why")).toBeVisible();
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${SHOTS}/yakusho-why-card.png` });
        await page.getByTestId("why-close").click();
        await expect(page.getByTestId("why")).toHaveCount(0);
        expect((await play(page)).waitingFor).toBe(w);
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
