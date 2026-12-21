import { expect, test, type Page } from "@playwright/test";
import { passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 日本の 生活「風邪を ひいた 朝」（薬局。docs/design/08_ランチと飲み会.md §5-1）を 最初から 最後まで 通す。
 * 目覚ましを 止める → NMChat で ヘンディさんに 休む 連絡を 書く（1回目は 足りない 文で 送る）→
 * ドラッグストアで 薬剤師さんに 声で 言う → 風邪薬の 箱を 取る → 箱の 飲み方を 読む →
 * 会計 → 店を 出る → 修了証。選ぶ 問題は、1回目に わざと まちがえる。
 * 町の 地図・ステージ選択の 入口は まとめ役が つなぐので、ここでは /stage/kusuri から 始める。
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
  "kusuri-ask": ["熱があります。のどが痛いです", "いいえ、飲んでいません"],
};

test("風邪を ひいた 朝（薬局）を 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(13 * 60 * 1000);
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

  await page.goto("/stage/kusuri?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const wrongChoice = new Set<string>();
  let choices = 0;
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 12 * 60 * 1000;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/kusuri-preview-${p.sectionId}.png` });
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
        await page.screenshot({ path: `${SHOTS}/kusuri-zz-certificate.png` });
        expect(panels).toEqual(["report:sick", "talk:kusuri-ask", "certificate:"]);
        expect(tips).toEqual(["yasumu-renraku", "drugstore", "yakuzaishi", "kusuri-hako"]);
        expect(choices).toBe(3);
        expect(p.todos.map((x) => [x.id, x.done])).toEqual([["buy-kusuri", true]]);
        expect(seen.has("why")).toBe(true);
        expect(seen.has("shokugo-spot")).toBe(true);
        expect(errors).toEqual([]);
        return;
      }
      // 休む 連絡（自分で 書く）。1回目は 理由と「休みます」の 無い 文で 送り、足りないと 出る ことを 確かめる
      if (p.panel.id === "report") {
        await expect(page.getByTestId("report")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/kusuri-report-0.png` });
        await page.getByTestId("report-input").fill("熱があります");
        await page.getByTestId("report-send").click();
        await expect(page.getByTestId("report-error")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/kusuri-report-1-miss.png` });
        await page.getByTestId("report-input").fill("すみません、熱があるので、今日は休みます。");
        await page.getByTestId("report-send").click();
        await expect(page.getByTestId("report-close")).toBeVisible();
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${SHOTS}/kusuri-report-2-sent.png` });
        await page.getByTestId("report-close").click();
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
        if ((await mic.isVisible()) && (await mic.isEnabled())) {
          await mic.click();
          await page.waitForTimeout(300);
          await mic.click();
          await page.waitForTimeout(900);
        }
      }
      await page.screenshot({ path: `${SHOTS}/kusuri-talk-${mode}-done.png` });
      await page.getByTestId("talk-next").click();
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/kusuri-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      // 1回目は わざと まちがえる（選択肢 0 は どの 問題でも 不正解。正解は いちばん 下）
      const key = p.choice.prompt;
      // カウンターの 箱の「食後」にも ことばの 印が ある
      if (!seen.has("shokugo-spot")) {
        seen.add("shokugo-spot");
        expect(await targets(page)).toContain("word-shokugo");
      }
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        choices += 1;
        // 自分が 売り場まで 歩き おわり、カメラが 札の アップに なるのを 待つ
        await page.waitForTimeout(3500);
        await page.screenshot({ path: `${SHOTS}/kusuri-choice-${choices}.png` });
        await page.getByTestId("choice-0").click();
        await page.waitForTimeout(500);
        expect((await play(page)).verdict).toBeTruthy();
        await page.screenshot({ path: `${SHOTS}/kusuri-choice-${choices}-wrong.png` });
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
        await page.screenshot({ path: `${SHOTS}/kusuri-stage-${p.sectionId}.png` });
      }
      // 場面の 見どころ（寝て いる 朝・カウンター・箱・金額）を 写真に 残す
      for (const [mark, name] of [
        ["頭が 痛い", "wake"],
        ["顔が 赤い", "up"],
        ["左の おくの", "pharmacist"],
        ["この 青い 箱", "take"],
        ["飲み方", "box"],
        ["1,280円です", "total"],
      ] as const)
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/kusuri-fx-${name}.png` });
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
        await page.screenshot({ path: `${SHOTS}/kusuri-wait-${w.replace(":", "-")}.png` });
      }
      // 3D の 中の ことばの 印（薬剤師の 札）を 押す → ことばの カードが 出る。台本は 進まない
      if (w === "click:pharmacist" && !seen.has("word-spot")) {
        seen.add("word-spot");
        const spots = (await targets(page)).filter((k) => k.startsWith("word-"));
        expect(spots.sort()).toEqual(["word-drugstore", "word-kazegusuri", "word-yakuzaishi"]);
        await quest(page, "emit", "click:word-yakuzaishi");
        await expect(page.getByTestId("word-card")).toHaveAttribute("data-word", "yakuzaishi");
        await page.screenshot({ path: `${SHOTS}/kusuri-word-spot.png` });
        await page.getByTestId("word-card-know").click();
        await expect(page.getByTestId("word-card")).toHaveCount(0);
        expect((await play(page)).waitingFor).toBe(w);
        continue;
      }
      // 日本の なぜ？: マスクの 台の 印を 押すと カードが 出る。台本は 進まない
      if (w === "click:pharmacist" && !seen.has("why")) {
        seen.add("why");
        await quest(page, "emit", "click:why-mask");
        await expect(page.getByTestId("why")).toContainText("マスク");
        await page.waitForTimeout(400);
        await page.screenshot({ path: `${SHOTS}/kusuri-why-card.png` });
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
