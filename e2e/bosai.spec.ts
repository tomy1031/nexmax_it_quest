import { expect, test, type Page } from "@playwright/test";
import { passListening, passTimeCardIfShown, passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 日本の 生活「地震と 台風の そなえ」（docs/design/08_ランチと飲み会.md §5-6）を 最初から 最後まで 通す。
 * 会社の 席で スマホが 鳴る → 机の 下に 入る（ゆれる）→ 外へ 出ると どう なるかの 予想 → ストーブ → 非常口の ドア →
 * エレベーターを 押して 不正解 → 階段 → 町の 案内板（津波の ときの 予想）→ 公園 →
 * 安否の 返事を 自分で 書く（1回目は 足りない 文）→ 家での そなえの 場面に 入る。「日本の なぜ？」と ことばの 印も 押す。
 * ゆれの 写真を 撮る ため、3D の 質は「ふつう」で 通す（「軽い」では ゆれない。tests/bosai.test.ts）。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  line: { text: string } | null;
  verdict: { ok: boolean; text: string } | null;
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

test("地震の そなえの ステージを 最初から 最後まで 通す", async ({ page }) => {
  // 日本の 3D 素材に 置きかえた 場面は、CI の 遅い 機械で 前の 2倍 ほど かかる（2026-12-12。確かめる 中身は 同じ）
  test.setTimeout(30 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "normal" }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });

  await page.goto("/stage/bosai?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const wrongChoice = new Set<string>();
  const verdicts: string[] = [];
  let elevatorTried = false;
  let choices = 0;
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 29 * 60 * 1000;

  while (Date.now() < deadline) {
    if (await passTimeCardIfShown(page)) continue;
    const p = await play(page);
    // 5つ目の 場面（家での そなえ）から 修了証までは e2e/sonae.spec.ts
    if (p.sectionId === "s05-ie") {
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${SHOTS}/bosai-to-s05.png` });
      expect(panels).toEqual(["anpi"]);
      expect(tips).toEqual(["shakeout", "kitaku"]);
      expect(choices).toBe(2);
      for (const mark of [
        "shake",
        "under",
        "word-spot",
        "why-eew",
        "why-elevator",
        "why-jishin-ooi",
        "anpi",
      ])
        expect(seen.has(mark), mark).toBe(true);
      expect(elevatorTried).toBe(true);
      expect(verdicts).toContain("不正解。地震の あとは、エレベーターを 使いません。");
      expect(verdicts).toContain("正解。階段で 下ります。");
      expect(errors).toEqual([]);
      return;
    }
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/bosai-preview-${p.sectionId}.png` });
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
      if (panels.at(-1) !== p.panel.id) panels.push(p.panel.id);
      await page.waitForTimeout(500);
      if (p.panel.id !== "anpi") throw new Error(`知らない 画面: ${p.panel.id}`);
      // 安否の 返事は 自分で 書く（選択式に しない）。1回目は いる 所が 無い 文
      seen.add("anpi");
      await expect(page.getByTestId("anpi")).toHaveAttribute("data-state", "write");
      await page.screenshot({ path: `${SHOTS}/bosai-anpi-0.png` });
      await page.getByTestId("anpi-input").fill("無事です。");
      await page.getByTestId("anpi-send").click();
      await expect(page.getByTestId("anpi-miss")).toBeVisible();
      await page.screenshot({ path: `${SHOTS}/bosai-anpi-1-miss.png` });
      for (const reply of [
        "けがはあります。公園にいます。",
        "大丈夫ではありません。公園にいます。",
      ]) {
        await page.getByTestId("anpi-input").fill(reply);
        await page.getByTestId("anpi-send").click();
        await expect(page.getByTestId("anpi")).toHaveAttribute("data-state", "write");
        await expect(page.getByTestId("anpi-miss")).toContainText("けがは ありません");
      }
      await page.getByTestId("anpi-hint").click();
      await expect(page.getByTestId("anpi-hint-text")).toBeVisible();
      await page.getByTestId("anpi-input").fill("無事です。いま ひかり公園に います。");
      await page.getByTestId("anpi-send").click();
      await expect(page.getByTestId("anpi")).toHaveAttribute("data-state", "sent");
      await expect(page.getByTestId("anpi-sent")).toContainText("公園");
      await expect(page.getByTestId("anpi-ok")).toBeVisible();
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${SHOTS}/bosai-anpi-2-sent.png` });
      await page.getByTestId("anpi-close").click();
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/bosai-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        choices += 1;
        await page.waitForTimeout(2500);
        await page.screenshot({ path: `${SHOTS}/bosai-choice-${choices}.png` });
        await page.getByTestId("choice-0").click();
        await page.waitForTimeout(500);
        // 予想を 聞く 形（どれを えらんでも、言葉が 返って 進む）
        const now = await play(page);
        expect(now.verdict).toBeNull();
        expect(now.line?.text).toBeTruthy();
        await page.screenshot({ path: `${SHOTS}/bosai-choice-${choices}-0.png` });
      } else {
        await page.getByTestId(`choice-${p.choice.options.length - 1}`).click();
        await page.waitForTimeout(300);
      }
      continue;
    }
    if (p.verdict || p.line) {
      if (p.verdict && verdicts.at(-1) !== p.verdict.text) verdicts.push(p.verdict.text);
      const text = p.line?.text ?? "";
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/bosai-stage-${p.sectionId}.png` });
      }
      // 場面の 見どころを 写真に 残す
      for (const [mark, name] of [
        ["スマホが 鳴って", "phone"],
        ["まず 低く", "shake"],
        ["ゆれが 止まるまで", "under"],
        ["ゆれが 止まった", "fallen"],
        ["みんなで 公園へ", "door"],
        ["緑の マーク", "annai"],
        ["すぐに にげる", "annai-basho"],
        ["しばらく 生活", "annai-jo"],
        ["波の マーク", "annai-tsunami"],
        ["会社の みんなが", "koen"],
        ["安否確認です", "anpi-phone"],
      ] as const)
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(name === "shake" ? 600 : 1500);
          await page.screenshot({ path: `${SHOTS}/bosai-fx-${name}.png` });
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
        await page.screenshot({ path: `${SHOTS}/bosai-wait-${w.replace(":", "-")}.png` });
      }
      // 案内板の ことばの 印 → ことばの カード。台本は 進まない
      if (w === "click:annai" && !seen.has("word-spot")) {
        seen.add("word-spot");
        const spots = (await targets(page)).filter((k) => k.startsWith("word-"));
        for (const id of ["word-hinan-basho", "word-hinanjo", "word-tsunami"])
          expect(spots).toContain(id);
        await quest(page, "emit", "click:word-hinanjo");
        await expect(page.getByTestId("word-card")).toHaveAttribute("data-word", "hinanjo");
        await page.screenshot({ path: `${SHOTS}/bosai-word-spot.png` });
        await page.getByTestId("word-card-know").click();
        await expect(page.getByTestId("word-card")).toHaveCount(0);
        expect((await play(page)).waitingFor).toBe(w);
        continue;
      }
      // 日本の なぜ？（緊急地震速報・エレベーター・地震が 多い）。台本は 進まない
      for (const [when, why] of [
        ["click:stove", "eew"],
        ["click:kaidan", "elevator"],
        ["click:phone", "jishin-ooi"],
      ] as const)
        if (w === when && !seen.has(`why-${why}`)) {
          seen.add(`why-${why}`);
          await quest(page, "emit", `click:why-${why}`);
          await expect(page.getByTestId("why")).toBeVisible();
          await page.waitForTimeout(400);
          await page.screenshot({ path: `${SHOTS}/bosai-why-${why}.png` });
          await page.getByTestId("why-close").click();
          await expect(page.getByTestId("why")).toHaveCount(0);
          expect((await play(page)).waitingFor).toBe(w);
        }
      // 1回目は エレベーターを 押して みる → 不正解
      if (w === "click:kaidan" && !elevatorTried) {
        elevatorTried = true;
        await quest(page, "emit", "click:elevator");
        await page.waitForTimeout(400);
        expect((await play(page)).verdict?.ok).toBe(false);
        await page.screenshot({ path: `${SHOTS}/bosai-wrong-elevator.png` });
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
