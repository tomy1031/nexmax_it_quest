import { expect, test, type Page } from "@playwright/test";
import { passListening, passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 日本の 生活「銀行で 口座を 作る」（docs/design/08_ランチと飲み会.md §5-3）を 最初から 最後まで 通す。
 * 番号札の 機械の ボタンを 読む → 番号札を 取る → 申込書を 自分で 書く（1回目は ひらがなの フリガナ・短い 電話番号・
 * ちがう 勤務先・空の 目的で 出す）→ いすで 待つ → 呼び出しの 画面を 読む → 窓口で 声で 話す（印鑑か サインか）→
 * 暗証番号を 決める（1回目は 1234）→ キャッシュカードは どこに 届くか → 通帳を 読む → 銀行を 出る → 修了証。
 * 選ぶ 問題は、1回目に わざと まちがえる。「日本の なぜ？」（印鑑・カードの 郵便）と ことばの 印も 押す。
 * 町の 建物（ステージ選択）からの 入口は e2e/town3d.spec.ts で 見る。ここでは /stage/ginko から 始める。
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
  "ginko-ask": ["口座を作りたいです", "はい、どうぞ", "ありません。サインでもいいですか"],
};

test("銀行で 口座を 作る ステージを 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(17 * 60 * 1000);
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

  await page.goto("/stage/ginko?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  // 窓口の 声の 会話は キーが ある ときだけ 出る（optional）。テストでは はじめから 声の 会話の 代わりを 置く
  await page.evaluate((a) => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: a, reply: "はい" };
  }, ANSWERS["ginko-ask"]!);

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const wrongChoice = new Set<string>();
  let choices = 0;
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-12。確かめる 中身は 同じ）
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 16 * 60 * 1000;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/ginko-preview-${p.sectionId}.png` });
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
        await page.screenshot({ path: `${SHOTS}/ginko-zz-certificate.png` });
        expect(panels).toEqual(["form:koza", "talk:ginko-ask", "pin:", "certificate:"]);
        expect(tips).toEqual(["ginko", "ansho", "furikomi"]);
        expect(choices).toBe(4);
        expect(p.todos.map((x) => [x.id, x.done])).toEqual([["koza", true]]);
        expect(seen.has("book-spot")).toBe(true);
        expect(seen.has("why-inkan")).toBe(true);
        expect(seen.has("why-mail")).toBe(true);
        expect(seen.has("pin")).toBe(true);
        expect(errors).toEqual([]);
        return;
      }
      // 申込書（自分で 書く）。1回目は フリガナを ひらがなで、電話番号を 短く、勤務先を ちがう 名前で、目的を 空で 出す
      if (p.panel.id === "form") {
        await expect(page.getByTestId("yform")).toHaveAttribute("data-mode", "koza");
        await page.screenshot({ path: `${SHOTS}/ginko-form-0.png` });
        await page.getByTestId("yform-name").fill("SOK PISETH");
        await page.getByTestId("yform-kana").fill("そく ぴせっと");
        await page
          .getByTestId("yform-address")
          .fill("大阪市 ひまわり区 さくら町 2丁目 5-8 コーポ さくら 203");
        await page.getByTestId("yform-tel").fill("1234");
        await page.getByTestId("yform-work").fill("会社");
        await page.getByTestId("yform-check").click();
        await expect(page.getByTestId("yform-fix-kana")).toContainText("カタカナ");
        await expect(page.getByTestId("yform-fix-tel")).toBeVisible();
        await expect(page.getByTestId("yform-fix-work")).toBeVisible();
        await expect(page.getByTestId("yform-fix-purpose")).toBeVisible();
        await expect(page.getByTestId("yform-mark-name")).toHaveText("○");
        await expect(page.getByTestId("yform-mark-address")).toHaveText("○");
        await expect(page.getByTestId("yform-done")).toHaveCount(0);
        await page.screenshot({ path: `${SHOTS}/ginko-form-1-miss.png` });
        await page.getByTestId("yform-kana").fill("ソク ピセット");
        await page.getByTestId("yform-tel").fill("090-0000-1234");
        await page.getByTestId("yform-work").fill("株式会社 ネクストメイク");
        await page.getByTestId("yform-purpose").fill("給与の 受け取り");
        await page.getByTestId("yform-check").click();
        await expect(page.getByTestId("yform-done")).toBeVisible();
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/ginko-form-2-ok.png` });
        await page.getByTestId("yform-done").click();
        await page.waitForTimeout(300);
        continue;
      }
      // 暗証番号（自分で 決める）。1回目は 続いた 数字（1234）→ ✕。そのあと 7395 を 2回
      if (p.panel.id === "pin") {
        seen.add("pin");
        await expect(page.getByTestId("pin")).toHaveAttribute("data-step", "1");
        await expect(page.getByTestId("pin")).toContainText("れないで ください");
        const type = async (code: string) => {
          for (const c of code) await page.getByTestId(`pin-key-${c}`).click();
          await page.getByTestId("pin-key-enter").click();
        };
        await type("1234");
        await expect(page.getByTestId("pin-msg")).toContainText("だめです");
        await page.screenshot({ path: `${SHOTS}/ginko-pin-1-miss.png` });
        await type("7395");
        await expect(page.getByTestId("pin")).toHaveAttribute("data-step", "2");
        await type("7395");
        await expect(page.getByTestId("pin-ok")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/ginko-pin-2-ok.png` });
        await expect(page.getByTestId("pin-go")).toContainText("「できました」と");
        await page.getByTestId("pin-go").click();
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
      await page.screenshot({ path: `${SHOTS}/ginko-talk-${mode}-done.png` });
      await page.getByTestId("talk-next").click();
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/ginko-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      // 通帳を 読む 問題の ときは、通帳に ことばの 印（通帳）が ある
      if (key.includes("知らせ") && !seen.has("book-spot")) {
        seen.add("book-spot");
        expect(await targets(page)).toContain("word-tsucho");
      }
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        choices += 1;
        // カメラが 札の アップに なるのを 待つ
        await page.waitForTimeout(3500);
        await page.screenshot({ path: `${SHOTS}/ginko-choice-${choices}.png` });
        // 1回目は わざと まちがえる（選択肢 0 は どの 問題でも 不正解。正解は いちばん 下）
        await page.getByTestId("choice-0").click();
        await page.waitForTimeout(500);
        expect((await play(page)).verdict).toBeTruthy();
        await page.screenshot({ path: `${SHOTS}/ginko-choice-${choices}-wrong.png` });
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
        await page.screenshot({ path: `${SHOTS}/ginko-stage-${p.sectionId}.png` });
      }
      // 場面の 見どころ（番号札・記入例・呼び出し・窓口・カードの 裏）を 写真に 残す
      for (const [mark, name] of [
        ["23番です", "ticket"],
        ["ローマ字です", "desk"],
        ["少しずつ", "calling"],
        ["窓口へ どうぞ", "call-23"],
        ["お預かり", "clerk"],
        ["見ないで", "pinpad"],
        ["もう 一度 来ました", "mail"],
        ["通帳を 読みましょう", "book-up"],
      ] as const)
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/ginko-fx-${name}.png` });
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
        await page.screenshot({ path: `${SHOTS}/ginko-wait-${w.replace(":", "-")}.png` });
      }
      // 3D の 中の ことばの 印（口座開設の 札）を 押す → ことばの カードが 出る。台本は 進まない
      if (w === "click:hakken" && !seen.has("word-spot")) {
        seen.add("word-spot");
        const spots = (await targets(page)).filter((k) => k.startsWith("word-"));
        for (const id of ["word-koza", "word-furikomi", "word-bangofuda", "word-inkan"])
          expect(spots).toContain(id);
        await quest(page, "emit", "click:word-koza");
        await expect(page.getByTestId("word-card")).toHaveAttribute("data-word", "koza");
        await page.screenshot({ path: `${SHOTS}/ginko-word-spot.png` });
        await page.getByTestId("word-card-know").click();
        await expect(page.getByTestId("word-card")).toHaveCount(0);
        expect((await play(page)).waitingFor).toBe(w);
        continue;
      }
      // 日本の なぜ？: 窓口の 印鑑・封筒の 印を 押すと カードが 出る。台本は 進まない
      for (const [when, why, mark] of [
        ["click:pinpad", "why-inkan", "why-inkan"],
        ["click:door-out", "why-card-mail", "why-mail"],
      ] as const)
        if (w === when && !seen.has(mark)) {
          seen.add(mark);
          await quest(page, "emit", `click:${why}`);
          await expect(page.getByTestId("why")).toBeVisible();
          await page.waitForTimeout(400);
          await page.screenshot({ path: `${SHOTS}/ginko-${mark}.png` });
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
});
