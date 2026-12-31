import { expect, test, type Page } from "@playwright/test";
import { passTimeCardIfShown, passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 日本の 生活「不在票と 再配達」（docs/design/08_ランチと飲み会.md §5-7）を 最初から 最後まで 通す。
 * 夜 7時20分に 帰る → 郵便受け（1回目は となりの 部屋で 不正解）→ 不在票を 取る → 緑の 紙は 何かを 予想する →
 * だれが 送ったか（1回目は まちがえる）→ スマホで 再配達（1回目は 会社に いる 時間で ✕ → 土曜日の 夜に 直して 申し込む）→
 * 受け取る 日の 夜、インターホンに 出る → 玄関で「サインで いいですか」（キーが 無い 人の「書いて 伝える」。1回目は 足りない）→
 * サイン（1回目は 点だけで 小さい）→ 封筒を 開ける → 置き配の 場面に 入る（その 先は e2e/yubin-uketori.spec.ts）。
 * GitHub の 遅い 機械で 17.2分 かかり、20分の 制限に 近づいた（2026-12-31）ので、再配達を 申し込む 前（s03-saihaitatsu）で 2つに 分けた。
 * えらんだ 日が 受け取る 夜の カレンダーに 出る 所は、後半の 1本の 中で 通して 見る。確かめる 中身は 分ける 前と 同じ。
 * 「日本の なぜ？」と ことばの 印も 押す。町の 建物からの 入口は e2e/town3d.spec.ts で 見る。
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

/** 2つに 分ける 所（スマホで 再配達を 申し込む 場面）。 */
const HALF = "s03-saihaitatsu";

/** from から 始めて（無ければ 最初から）、stopAt の 場面に 入った 所で 止める。 */
async function walkYubin(page: Page, stopAt: string, from?: string) {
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

  await page.goto(`/stage/yubin?fast=1${from ? `&from=${from}` : ""}`);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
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
    if (p.sectionId === stopAt) {
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${SHOTS}/yubin-to-${stopAt.slice(0, 3)}.png` });
      return { panels, tips, choices, todos: p.todos, seen, verdicts };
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
        // 番号は QRコードで 入って いる
        await expect(page.getByTestId("rd-number")).toContainText("4108-2763-5519");
        // 1回目: 仕事の 日の 18時〜20時（まだ 会社）
        await page.getByTestId("rd-date-1").click();
        await page.getByTestId("rd-slot-18").click();
        await page.getByTestId("rd-check").click();
        await expect(page.getByTestId("rd-mark-date")).toHaveText("○");
        await expect(page.getByTestId("rd-mark-slot")).toHaveText("✕");
        await expect(page.getByTestId("rd-ng")).toBeVisible();
        seen.add("rd-ng");
        await page.screenshot({ path: `${SHOTS}/yubin-rd-1-ng.png` });
        // 2回目: 時間は そのまま、日を 土曜日に かえる（どちらを 直しても よい）
        await page.getByTestId("rd-date-3").click();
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
      throw new Error(`知らない 画面: ${key}`);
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
        // 1つ目は 予想（どれを えらんでも 進む）。2つ目は 不在票を 読む 問題
        const v = (await play(page)).verdict;
        if (choices === 1) expect(v).toBeNull();
        else expect(v?.ok).toBe(false);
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
        ["もう 一度 来て", "slip-left"],
        ["夜も 来て くれる", "phone"],
        ["インターホンだ", "home"],
        ["こんばんは。郵便局", "monitor"],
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
      // 受け取る 夜の カレンダーは、自分で えらんだ 日（5月22日 土曜日）
      if (w === "click:intercom")
        await expect
          .poll(() =>
            page.evaluate(
              () =>
                (
                  window as unknown as { __quest: { probes: () => Record<string, string> } }
                ).__quest.probes().calendar,
            ),
          )
          .toBe("5-22");
      // なぜ？と、不在票の ことばの 印
      if (w === "click:entrance" && !seen.has("why-jikantai")) {
        seen.add("why-jikantai");
        await quest(page, "emit", "click:why-jikantai");
        await expect(page.getByTestId("why")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/yubin-why-jikantai.png` });
        await page.getByTestId("why-close").click();
        const spots = (await targets(page)).filter((k) => k.startsWith("word-"));
        for (const id of ["word-fuzaihyo", "word-kakitome", "word-saihaitatsu"])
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
}

test("不在票と 再配達 前半: 郵便受けから 不在票を 読むまで", async ({ page }) => {
  test.setTimeout(21 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const r = await walkYubin(page, HALF);
  expect(r.panels).toEqual([]);
  expect(r.tips).toEqual([]);
  expect(r.choices).toBe(2);
  // となりの 郵便受けと、だれが 送ったか
  expect(r.verdicts.filter((v) => v.startsWith("不正解")).length).toBeGreaterThanOrEqual(2);
  expect(errors).toEqual([]);
});

test("不在票と 再配達 後半: 申し込みから 受け取って 置き配の 場面に 入るまで", async ({ page }) => {
  test.setTimeout(21 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // 置き配から 修了証までは e2e/yubin-uketori.spec.ts
  const r = await walkYubin(page, "s06-okihai", HALF);
  expect(r.panels).toEqual(["redeliver:", "talk:yubin-genkan", "sign:"]);
  expect(r.tips).toEqual([]);
  expect(r.choices).toBe(0);
  expect(r.todos.map((x) => [x.id, x.done])).toEqual([["yubin", true]]);
  for (const mark of ["word-spot", "why-jikantai", "write", "rd-ng", "sign-short"])
    expect(r.seen.has(mark), mark).toBe(true);
  expect(errors).toEqual([]);
});
