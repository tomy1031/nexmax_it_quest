import { expect, test, type Page } from "@playwright/test";
import { STAGE_TEST_TIMEOUT, STAGE_TIME, passWordPreview } from "./helpers";
import { mkdirSync, readFileSync } from "node:fs";

/**
 * 日本の 生活「ごみの 曜日と 分別」（docs/design/08_ランチと飲み会.md §5-4）を 最初から 最後まで 通す。
 * 掲示板の ごみの 表を 読む → スマホで 今日の 曜日 → 今日 出せる 袋を 選ぶ（1回目は プラスチックの 袋で 不正解）→
 * 管理人さんに 声で あいさつ → 中が 見える 袋 → 分別の 台で 4つを かごに 入れる（どれも 1回目は ちがう かご。残りは 自動で 入る）→
 * 電池は かごに 入れず、管理人さんに 聞く（ここは キーが 無い 人の「書いて 伝える」。1回目は 足りない 文）→
 * 袋を 出す → 夜に 出すと どう なるかを 予想する（どれでも 進む）→ カラスと 田中さんの 例 → ネット → 門を 出る → 修了証。
 * 「日本の なぜ？」2つと ことばの 印も 押す。
 * 町の 建物（ステージ選択）からの 入口は e2e/town3d.spec.ts で 見る。ここでは /stage/gomi から 始める。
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

/** まちがえると 不正解に なる 所の 数（台本から 数える。袋・かご4つ・電池）。 */
const TRAPS = (
  JSON.parse(readFileSync("content/stages/gomi.json", "utf8")) as {
    sections: { beats: { t: string; else?: object }[] }[];
  }
).sections
  .flatMap((s) => s.beats)
  .filter((b) => b.t === "wait" && b.else).length;

const BINS = ["futsu", "pura", "shigen", "koshi"];

test("ごみの 曜日と 分別の ステージを 最初から 最後まで 通す", async ({ page }) => {
  // 日本の 3D 素材に 置きかえた 場面は、CI の 遅い 機械で 前の 2倍 ほど かかる（2026-12-12。確かめる 中身は 同じ）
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

  await page.goto("/stage/gomi?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  // 朝の あいさつは 声の 会話（キーが ある 人）。テストでは 声の 会話の 代わりを 置く
  await page.evaluate(() => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = {
      answers: ["おはようございます"],
      reply: "はい",
    };
  });

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const predicted: string[] = [];
  /** いま まちがえた 待ち（次は 正しく 押す）。 */
  let pendingWrong: string | null = null;
  const verdicts: string[] = [];
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + STAGE_TIME;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/gomi-preview-${p.sectionId}.png` });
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
        await page.screenshot({ path: `${SHOTS}/gomi-zz-certificate.png` });
        expect(panels).toEqual(["talk:gomi-aisatsu", "talk:gomi-denchi", "certificate:"]);
        expect(tips).toEqual(["gomi"]);
        expect(predicted).toEqual(["夜に 出すと、どう なると 思いますか。"]);
        expect(p.todos.map((x) => [x.id, x.done])).toEqual([["gomi", true]]);
        for (const mark of ["word-spot", "why-cap", "why-asa", "write", "talk"])
          expect(seen.has(mark), mark).toBe(true);
        // 3D の 中で わざと まちがえた ところは、どれも「不正解」と 理由が 出た
        expect(TRAPS).toBeGreaterThanOrEqual(6);
        expect(verdicts.filter((v) => v.startsWith("不正解")).length).toBe(TRAPS);
        expect(errors).toEqual([]);
        return;
      }
      if (p.panel.id !== "talk") throw new Error(`知らない 画面: ${key}`);
      // 電池の 質問は、キーが 無い 人の「書いて 伝える」（選択式に しない）
      if (p.panel.mode === "gomi-denchi") {
        seen.add("write");
        await expect(page.getByTestId("talk-write")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/gomi-write-0.png` });
        await page.getByTestId("talk-write-input").fill("電池です");
        await page.getByTestId("talk-write-check").click();
        await expect(page.getByTestId("talk-write-retry")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/gomi-write-1-miss.png` });
        await page.getByTestId("talk-write-hint").click();
        await page.getByTestId("talk-write-input").fill("電池は どこに 出しますか");
        await page.getByTestId("talk-write-check").click();
        await expect(page.getByTestId("talk-write-ok")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/gomi-write-2-ok.png` });
        await page.getByTestId("talk-write-next").click();
        await page.waitForTimeout(300);
        continue;
      }
      seen.add("talk");
      await page.getByTestId("talk-start").click();
      for (let i = 0; i < 30; i += 1) {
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
      await page.screenshot({ path: `${SHOTS}/gomi-talk-${p.panel.mode}-done.png` });
      await page.getByTestId("talk-next").click();
      await page.waitForTimeout(300);
      // この あとは キーが 無い 人と 同じ（電池の 質問で「書いて 伝える」を 見る）
      await page.evaluate(() => {
        delete (window as unknown as { __fakeLive?: unknown }).__fakeLive;
      });
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/gomi-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      // 予想は どれを 選んでも 進む。○✕は 出ない（同じ 問いは 1回だけ）
      expect(predicted, key).not.toContain(key);
      predicted.push(key);
      await page.waitForTimeout(3000);
      await page.screenshot({ path: `${SHOTS}/gomi-choice-${predicted.length}.png` });
      await page.getByTestId("choice-0").click();
      await page.waitForTimeout(500);
      expect((await play(page)).verdict).toBeNull();
      await page.screenshot({ path: `${SHOTS}/gomi-choice-${predicted.length}-after.png` });
      continue;
    }
    if (p.verdict || p.line) {
      if (p.verdict && verdicts.at(-1) !== p.verdict.text) verdicts.push(p.verdict.text);
      const text = p.line?.text ?? "";
      if (text.includes("%")) await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/gomi-stage-${p.sectionId}.png` });
      }
      // 場面の 見どころを 写真に 残す
      for (const [mark, name] of [
        ["下の 行は", "board-low"],
        ["中が 見えます", "bags"],
        ["見えますよ", "bag-close"],
        ["電池も", "dai"],
        ["かごは 4つ", "kago"],
        ["ボトル！", "split"],
        ["あっ、カラス", "crow"],
        ["いって らっしゃい", "bye"],
      ] as const)
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/gomi-fx-${name}.png` });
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
        await page.screenshot({ path: `${SHOTS}/gomi-wait-${w.replace(":", "-")}.png` });
      }
      // 3D の 中の ことばの 印（掲示板の「ごみの 曜日」）を 押す → ことばの カードが 出る。台本は 進まない
      if (w === "click:keijiban" && !seen.has("word-spot")) {
        seen.add("word-spot");
        const spots = (await targets(page)).filter((k) => k.startsWith("word-"));
        for (const id of ["word-yobi", "word-gomi", "word-shigen", "word-bunbetsu"])
          expect(spots).toContain(id);
        await quest(page, "emit", "click:word-yobi");
        await expect(page.getByTestId("word-card")).toHaveAttribute("data-word", "yobi");
        await page.screenshot({ path: `${SHOTS}/gomi-word-spot.png` });
        await page.getByTestId("word-card-know").click();
        await expect(page.getByTestId("word-card")).toHaveCount(0);
        expect((await play(page)).waitingFor).toBe(w);
        continue;
      }
      // 日本の なぜ？（キャップの かご・ネット）。台本は 進まない
      for (const [when, why, mark] of [
        ["click:item-bento", "why-cap", "why-cap"],
        ["click:gate", "why-asa", "why-asa"],
      ] as const)
        if (w === when && !seen.has(mark)) {
          seen.add(mark);
          await quest(page, "emit", `click:${why}`);
          await expect(page.getByTestId("why")).toBeVisible();
          await page.waitForTimeout(400);
          await page.screenshot({ path: `${SHOTS}/gomi-${mark}.png` });
          await page.getByTestId("why-close").click();
          await expect(page.getByTestId("why")).toHaveCount(0);
          expect((await play(page)).waitingFor).toBe(w);
        }
      // 1回目は わざと まちがえる（袋は プラスチック・かごは ちがう かご・電池は かごに 入れて みる）
      const wrong =
        w === "click:bag-futsu"
          ? "click:bag-pura"
          : w.startsWith("click:bin-") && p.sectionId === "s03-bunbetsu"
            ? `click:bin-${BINS.find((b) => `click:bin-${b}` !== w)}`
            : w === "click:kanrinin" && p.sectionId === "s03-bunbetsu"
              ? "click:bin-shigen"
              : null;
      if (wrong && pendingWrong !== w) {
        pendingWrong = w;
        await quest(page, "emit", wrong);
        await page.waitForTimeout(400);
        const v = (await play(page)).verdict;
        expect(v?.ok, `${w} → ${wrong}`).toBe(false);
        if (!seen.has(`wrong-${w}`)) {
          seen.add(`wrong-${w}`);
          await page.screenshot({ path: `${SHOTS}/gomi-wrong-${w.replace(":", "-")}.png` });
        }
        continue;
      }
      pendingWrong = null;
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
});
