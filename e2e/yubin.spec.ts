import { expect, test, type Page } from "@playwright/test";
import { passTimeCardIfShown, passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 日本の 生活「不在票と 再配達」（docs/design/08_ランチと飲み会.md §5-7）を 最初から 最後まで 通す。
 * 夜 7時20分に 帰る → 郵便受け（1回目は となりの 部屋で 不正解）→ 不在票を 取る → 読む（選ぶ 問題は 1回目に まちがえる）→
 * スマホで 再配達（1回目は 番号の けた不足・ちがう 日・18時〜20時 で ✕ → 直して 申し込む）→
 * 次の 夜、インターホンに 声で 答える → 玄関で「サインで いいですか」（キーが 無い 人の「書いて 伝える」。1回目は 足りない）→
 * サイン（1回目は 点だけで 小さい）→ 封筒を 開ける → 郵便局の 場面に 入る（その 先は e2e/yubin-uketori.spec.ts）。
 * 「日本の なぜ？」2つと ことばの 印も 押す。町の 建物からの 入口は e2e/town3d.spec.ts で 見る。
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

/** サインの 白い 所に 線を 書く（points は 0〜1 の 割合）。 */
async function draw(page: Page, points: [number, number][]) {
  const box = (await page.getByTestId("sign-pad").boundingBox())!;
  const at = ([x, y]: [number, number]) => [box.x + x * box.width, box.y + y * box.height] as const;
  await page.mouse.move(...at(points[0]!));
  await page.mouse.down();
  for (const p of points.slice(1)) await page.mouse.move(...at(p), { steps: 3 });
  await page.mouse.up();
}

test("不在票と 再配達の ステージを 最初から 最後まで 通す", async ({ page }) => {
  // 日本の 3D 素材に 置きかえた 場面は、CI の 遅い 機械で 前の 2倍 ほど かかる（2026-12-12。確かめる 中身は 同じ）
  test.setTimeout(21 * 60 * 1000);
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

  await page.goto("/stage/yubin?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  // インターホンは 声の 会話（キーが ある 人）。テストでは 声の 会話の 代わりを 置く（玄関の 会話の 前に 消す）
  await page.evaluate(() => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = {
      answers: ["はい いま いきます"],
      reply: "はい",
    };
  });

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const wrongChoice = new Set<string>();
  let pendingWrong: string | null = null;
  const verdicts: string[] = [];
  let choices = 0;
  const deadline = Date.now() + 20 * 60 * 1000;

  while (Date.now() < deadline) {
    if (await passTimeCardIfShown(page)) continue;
    const p = await play(page);
    // 5つ目の 場面（本人限定受取）から 修了証までは e2e/yubin-uketori.spec.ts
    if (p.sectionId === "s05-honnin") {
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${SHOTS}/yubin-to-s05.png` });
      expect(panels).toEqual(["redeliver:", "talk:yubin-intercom", "talk:yubin-genkan", "sign:"]);
      expect(tips).toEqual(["fuzaihyo", "okihai"]);
      expect(choices).toBe(3);
      expect(p.todos.map((x) => [x.id, x.done])).toEqual([["yubin", true]]);
      for (const mark of [
        "word-spot",
        "why-box",
        "why-jikantai",
        "write",
        "talk",
        "rd-ng",
        "sign-short",
      ])
        expect(seen.has(mark), mark).toBe(true);
      expect(verdicts.filter((v) => v.startsWith("不正解")).length).toBeGreaterThanOrEqual(4);
      expect(errors).toEqual([]);
      return;
    }
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/yubin-preview-${p.sectionId}.png` });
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
      if (p.panel.id === "redeliver") {
        // 左に 3D の 不在票、右に スマホ（画面を 暗くしない）
        await expect(page.getByTestId("redeliver")).toBeVisible();
        await page.waitForTimeout(1200);
        await page.screenshot({ path: `${SHOTS}/yubin-rd-0.png` });
        // 1回目: けたが 足りない・あさって・18時〜20時
        await page.getByTestId("rd-number").fill("4108-2763-551");
        await page.getByTestId("rd-date-1").click();
        await page.getByTestId("rd-slot-18").click();
        await page.getByTestId("rd-check").click();
        for (const f of ["number", "date", "slot"])
          await expect(page.getByTestId(`rd-mark-${f}`)).toHaveText("✕");
        await expect(page.getByTestId("rd-ng")).toBeVisible();
        seen.add("rd-ng");
        await page.screenshot({ path: `${SHOTS}/yubin-rd-1-ng.png` });
        // 2回目: 番号は 全角で 打っても よい
        await page.getByTestId("rd-number").fill("４１０８２７６３５５１９");
        await page.getByTestId("rd-date-0").click();
        await page.getByTestId("rd-slot-19").click();
        await page.getByTestId("rd-check").click();
        await expect(page.getByTestId("rd-confirm")).toBeVisible();
        await expect(page.getByTestId("rd-confirm")).toContainText("4108-2763-5519");
        await page.screenshot({ path: `${SHOTS}/yubin-rd-2-confirm.png` });
        await page.getByTestId("rd-send").click();
        await expect(page.getByTestId("rd-done")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/yubin-rd-3-done.png` });
        await page.getByTestId("rd-close").click();
        await page.waitForTimeout(300);
        continue;
      }
      if (p.panel.id === "sign") {
        await expect(page.getByTestId("sign")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/yubin-sign-0.png` });
        // 1回目: 点を 打った だけ → もう 少し 大きく
        await draw(page, [
          [0.3, 0.5],
          [0.31, 0.5],
        ]);
        await page.getByTestId("sign-ok-btn").click();
        await expect(page.getByTestId("sign-msg")).toBeVisible();
        seen.add("sign-short");
        await page.getByTestId("sign-clear").click();
        // 2回目: 名前くらいの 線
        const wave: [number, number][] = Array.from({ length: 24 }, (_, i) => [
          0.12 + i * 0.03,
          0.5 + Math.sin(i * 1.3) * 0.25,
        ]);
        await draw(page, wave);
        await draw(page, [
          [0.55, 0.3],
          [0.6, 0.75],
          [0.7, 0.35],
          [0.78, 0.7],
        ]);
        await page.getByTestId("sign-ok-btn").click();
        await expect(page.getByTestId("sign-ok")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/yubin-sign-1-ok.png` });
        await page.getByTestId("sign-go").click();
        await page.waitForTimeout(300);
        continue;
      }
      if (p.panel.id !== "talk") throw new Error(`知らない 画面: ${key}`);
      // 玄関の 会話は、キーが 無い 人の「書いて 伝える」（選択式に しない）
      if (p.panel.mode === "yubin-genkan") {
        seen.add("write");
        await expect(page.getByTestId("talk-write")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/yubin-write-0.png` });
        await page.getByTestId("talk-write-input").fill("サイン");
        await page.getByTestId("talk-write-check").click();
        await expect(page.getByTestId("talk-write-retry")).toBeVisible();
        await page.getByTestId("talk-write-input").fill("サインで いいですか");
        await page.getByTestId("talk-write-check").click();
        await expect(page.getByTestId("talk-write-ok")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/yubin-write-1-ok.png` });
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
      await page.screenshot({ path: `${SHOTS}/yubin-talk-${p.panel.mode}-done.png` });
      await page.getByTestId("talk-next").click();
      await page.waitForTimeout(300);
      await page.evaluate(() => {
        delete (window as unknown as { __fakeLive?: unknown }).__fakeLive;
      });
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/yubin-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        choices += 1;
        await page.waitForTimeout(2000);
        await page.screenshot({ path: `${SHOTS}/yubin-choice-${choices}.png` });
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
      if (p.verdict && verdicts.at(-1) !== p.verdict.text) verdicts.push(p.verdict.text);
      const text = p.line?.text ?? "";
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/yubin-stage-${p.sectionId}.png` });
      }
      for (const [mark, name] of [
        ["緑の 紙？", "posuto"],
        ["「不在票」です", "slip"],
        ["受け取りましょう", "slip-left"],
        ["申し込みが できました", "phone"],
        ["インターホンだ", "home"],
        ["配達の 人が 見えます", "monitor"],
        ["ありがとう ございました！", "genkan"],
        ["^キャッシュカードだ！", "card"],
      ] as const)
        if (
          (mark.startsWith("^") ? text.startsWith(mark.slice(1)) : text.includes(mark)) &&
          !seen.has(name)
        ) {
          seen.add(name);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/yubin-fx-${name}.png` });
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
        await page.screenshot({ path: `${SHOTS}/yubin-wait-${w.replace(":", "-")}.png` });
      }
      // なぜ？（宅配ボックス）と、不在票の ことばの 印
      if (w === "click:slip" && !seen.has("why-box")) {
        seen.add("why-box");
        await quest(page, "emit", "click:why-kakitome-box");
        await expect(page.getByTestId("why")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/yubin-why-box.png` });
        await page.getByTestId("why-close").click();
        expect((await play(page)).waitingFor).toBe(w);
      }
      if (w === "click:entrance" && !seen.has("why-jikantai")) {
        seen.add("why-jikantai");
        await quest(page, "emit", "click:why-jikantai");
        await expect(page.getByTestId("why")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/yubin-why-jikantai.png` });
        await page.getByTestId("why-close").click();
        const spots = (await targets(page)).filter((k) => k.startsWith("word-"));
        for (const id of ["word-fuzaihyo", "word-kakitome", "word-kigen", "word-saihaitatsu"])
          expect(spots).toContain(id);
        seen.add("word-spot");
        await quest(page, "emit", "click:word-kakitome");
        await expect(page.getByTestId("word-card")).toHaveAttribute("data-word", "kakitome");
        await page.screenshot({ path: `${SHOTS}/yubin-word-spot.png` });
        await page.getByTestId("word-card-know").click();
        await expect(page.getByTestId("word-card")).toHaveCount(0);
        expect((await play(page)).waitingFor).toBe(w);
      }
      // 郵便受けは 1回目に となりの 部屋を 押す
      if (w === "click:posuto-203" && pendingWrong !== w) {
        pendingWrong = w;
        await quest(page, "emit", "click:posuto-202");
        await page.waitForTimeout(400);
        expect((await play(page)).verdict?.ok).toBe(false);
        await page.screenshot({ path: `${SHOTS}/yubin-wrong-posuto.png` });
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
