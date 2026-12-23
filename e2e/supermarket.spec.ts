import { expect, test, type Page } from "@playwright/test";
import { enterPlanetArea, passListening, passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 日本の 生活「日曜日の スーパー」（docs/design/08_ランチと飲み会.md §5）を 最初から 最後まで 通す。
 * かごを 取る → 肉と ヨーグルトの 値段の 札を 読む → 店員さんに 卵の 場所を 声で 聞く →
 * 夕方の 半額の シールを 読む → レジの 札を 読んで 選ぶ → ポイントカードと 袋を 声で 答える →
 * サッカー台で 袋に 入れる → 店を 出る → 修了証。選ぶ 問題は、1回目に わざと まちがえる。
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
  "super-ask": ["卵はどこですか"],
  "super-register": ["いいえ、ありません", "いいえ、大丈夫です"],
};

test("日曜日の スーパーを 最初から 最後まで 通す", async ({ page }) => {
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

  // 町の 生活の スーパー。SES の 面接を 終える 前は 開かない
  await page.goto("/stages");
  await enterPlanetArea(page, "town2");
  // エリアに 入る ズームの あとに 出る。CI の 遅い 機械では 5秒を こえる ことが ある
  await expect(page.getByTestId("stage-tab-supermarket")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("stage-tab-supermarket").click();
  await expect(page.getByTestId("stage-card-supermarket")).toHaveAttribute("data-locked", "true");
  await expect(page.getByTestId("supermarket-start")).toBeDisabled();
  await page.goto("/stages?unlock=1");
  await enterPlanetArea(page, "town2");
  await page.getByTestId("stage-tab-supermarket").click();
  await expect(page.getByTestId("supermarket-start")).toBeEnabled();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/supermarket-00-stages.png` });

  await page.goto("/stage/supermarket?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const wrongChoice = new Set<string>();
  let choices = 0;
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-12。確かめる 中身は 同じ）
  const deadline = Date.now() + 16 * 60 * 1000;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/supermarket-preview-${p.sectionId}.png` });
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
        await page.screenshot({ path: `${SHOTS}/supermarket-zz-certificate.png` });
        expect(panels).toEqual(["talk:super-ask", "talk:super-register", "certificate:"]);
        expect(tips).toEqual(["supermarket", "zeikomi", "waribiki", "self-regi", "point-card"]);
        expect(choices).toBe(4);
        // 買う 物の リスト（とり肉・ヨーグルト・卵）が 全部 すんだ
        expect(p.todos.map((x) => [x.id, x.done])).toEqual([
          ["buy-meat", true],
          ["buy-yogurt", true],
          ["buy-eggs", true],
        ]);
        expect(seen.has("why")).toBe(true);
        expect(errors).toEqual([]);
        return;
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
        if ((await mic.isVisible()) && (await mic.isEnabled())) {
          await mic.click();
          await page.waitForTimeout(300);
          await mic.click();
          await page.waitForTimeout(900);
        }
      }
      await page.screenshot({ path: `${SHOTS}/supermarket-talk-${mode}-done.png` });
      await page.getByTestId("talk-next").click();
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/supermarket-tip-${p.tip}.png` });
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
        // 自分が 売り場まで 歩き おわり、カメラが 札の アップに なるのを 待つ
        await page.waitForTimeout(3500);
        await page.screenshot({ path: `${SHOTS}/supermarket-choice-${choices}.png` });
        await page.getByTestId("choice-0").click();
        await page.waitForTimeout(500);
        expect((await play(page)).verdict).toBeTruthy();
        await page.screenshot({ path: `${SHOTS}/supermarket-choice-${choices}-wrong.png` });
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
        await page.screenshot({ path: `${SHOTS}/supermarket-stage-${p.sectionId}.png` });
      }
      // 場面の 見どころ（かご・札の アップ・シール・レジの 画面・袋）を 写真に 残す
      for (const [mark, name] of [
        ["最後に レジで", "basket"],
        ["この パックは", "meat"],
        ["「2こで 300円」", "yogurt"],
        ["10こで 248円", "eggs"],
        ["もう 夕方", "evening"],
        ["シールが はって", "deli"],
        ["レジの 上の 札", "signs"],
        ["1,415円です", "total"],
        ["重い 物は", "pack"],
      ] as const)
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/supermarket-fx-${name}.png` });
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
        await page.screenshot({ path: `${SHOTS}/supermarket-wait-${w.replace(":", "-")}.png` });
      }
      // 値段の 札の 字を 押す（3D の 中の ことばの 印）→ ことばの カードが 出る。台本は 進まない
      if (w === "click:kago" && !seen.has("word-spot")) {
        seen.add("word-spot");
        const spots = (await targets(page)).filter((k) => k.startsWith("word-"));
        expect(spots.sort()).toEqual([
          "word-self-regi",
          "word-supermarket",
          "word-tamago",
          "word-zeikomi",
        ]);
        await quest(page, "emit", "click:word-zeikomi");
        await expect(page.getByTestId("word-card")).toHaveAttribute("data-word", "zeikomi");
        await page.screenshot({ path: `${SHOTS}/supermarket-word-spot.png` });
        await page.getByTestId("word-card-know").click();
        await expect(page.getByTestId("word-card")).toHaveCount(0);
        expect((await play(page)).waitingFor).toBe(w);
        continue;
      }
      // 夕方に なると、お弁当の 半額の シールに 言葉の 印と「なぜ？」が 出る
      if (w === "click:deli" && !seen.has("evening-spots")) {
        seen.add("evening-spots");
        const all = await targets(page);
        expect(all).toContain("word-hangaku");
        expect(all).toContain("why-hangaku-sticker");
        continue;
      }
      // 日本の なぜ？: サッカー台の 印を 押すと カードが 出る。台本は 進まない
      if (w === "click:sacker" && !seen.has("why")) {
        seen.add("why");
        await quest(page, "emit", "click:why-sacker-dai");
        await expect(page.getByTestId("why")).toContainText("袋");
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${SHOTS}/supermarket-why-card.png` });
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
