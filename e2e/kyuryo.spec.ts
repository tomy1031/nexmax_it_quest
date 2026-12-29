import { expect, test, type Page } from "@playwright/test";
import { passTimeCardIfShown, passWordPreview } from "./helpers";
import { mkdirSync, readFileSync } from "node:fs";

/**
 * 日本の 生活「はじめての 給料明細」（docs/design/08_ランチと飲み会.md §5-8）を 最初から 最後まで 通す。
 * 会社の 席 → スマホの 銀行の 知らせ → 選ぶ 問題（1回目は まちがえる）→ 机の 給与明細 → 読む 問い 4つ（どれも 1回 まちがえる）→
 * 手取りを 自分で 計算（1回目は 総支給額）→ 山田さんの 明細の まちがい（1回目は ちがう 行）→ だれに 言うか（1回目は まちがえる）→
 * 予算の つまみ（1回 手取りを こえて「足りません」）→ 予算を 1文で 書く（1回目は 金額が 無い）→ 修了証。
 * 「日本の なぜ？」3つと ことばの 印も 押す。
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
  hintLevel: number;
};

type StageJson = {
  sections: { beats: { t: string; prompt?: string; options?: { correct?: boolean }[] }[] }[];
};
const stage = JSON.parse(
  readFileSync(new URL("../content/stages/kyuryo.json", import.meta.url), "utf8"),
) as StageJson;
/** 選ぶ 問題の 正解の 番号（台本から）。 */
const correctOf = (prompt: string) =>
  stage.sections
    .flatMap((s) => s.beats)
    .find((b) => b.t === "choice" && b.prompt === prompt)!
    .options!.findIndex((o) => o.correct);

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

async function readQuiz(page: Page) {
  const panel = page.getByTestId("meisai");
  await expect(panel).toHaveAttribute("data-mode", "read");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/kyuryo-read-0.png` });
  // 問いの 数は 教材から 読む
  const total = (JSON.parse(readFileSync("content/kyuryo.json", "utf8")) as { quiz: unknown[] })
    .quiz.length;
  for (let n = 0; n < total; n += 1) {
    const q = await page.getByTestId("meisai-q").getAttribute("data-q");
    const opts = page.locator('[data-testid^="meisai-opt-"]');
    const count = await opts.count();
    let wrong = -1;
    let right = -1;
    for (let i = 0; i < count; i += 1) {
      if ((await opts.nth(i).getAttribute("data-correct")) === "1") right = i;
      else if (wrong < 0) wrong = i;
    }
    await page.getByTestId(`meisai-opt-${wrong}`).click();
    await expect(page.getByTestId("meisai-fb")).toHaveAttribute("data-ok", "0");
    await expect(page.getByTestId("meisai-fb")).toContainText("不正解");
    await page.screenshot({ path: `${SHOTS}/kyuryo-read-${q}-wrong.png` });
    await page.getByTestId(`meisai-opt-${right}`).click();
    await expect(page.getByTestId("meisai-fb")).toHaveAttribute("data-ok", "1");
    if (n < total - 1) await page.getByTestId("meisai-next").click();
  }
  await page.screenshot({ path: `${SHOTS}/kyuryo-read-done.png` });
  await page.getByTestId("meisai-done").click();
}

/**
 * 3段の ヒント（docs/design/12_1日目の流れ.md §3）。止まると 💡 が ゆれる → 1 ことば（カードが 開く）→
 * 2 総支給額と 控除合計の 行が 光る → 3 式。先生の 画面の 💡（hintLevel）は 3。
 */
async function hintLadder(page: Page) {
  const ladder = page.getByTestId("hint-ladder");
  const btn = page.getByTestId("hint-ladder-btn");
  await expect(ladder).toHaveAttribute("data-level", "0");
  // ?fast=1 では 25秒 → 0.25秒
  await expect(ladder).toHaveAttribute("data-nudge", "1");
  await expect(page.getByTestId("hint-ladder-nudge")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/kyuryo-hint-0-nudge.png` });
  await btn.click();
  await expect(ladder).toHaveAttribute("data-level", "1");
  await expect(page.getByTestId("hint-step-1")).toBeVisible();
  await expect(page.getByTestId("hint-step-2")).toHaveCount(0);
  await expect(page.locator("[data-hint-on]")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/kyuryo-hint-1-words.png` });
  // 1段目: ことばの カード（今の カードの 部品）
  await page.getByTestId("hint-word-soshikyu").click();
  await expect(page.getByTestId("word-card")).toHaveAttribute("data-word", "soshikyu");
  await page.screenshot({ path: `${SHOTS}/kyuryo-hint-1-card.png` });
  await page.getByTestId("word-card-know").click();
  await expect(page.getByTestId("word-card")).toHaveCount(0);
  // 2段目: 見る 所（総支給額と 控除合計の 2行）が 光る
  await expect(ladder).toHaveAttribute("data-ready", "1");
  await btn.click();
  await expect(ladder).toHaveAttribute("data-level", "2");
  await expect(page.getByTestId("hint-step-2")).toContainText("見");
  await expect(page.locator('[data-hint-on="1"]')).toHaveCount(2);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/kyuryo-hint-2-look.png` });
  // 3段目: 答えに 近い（式。数は 出さない）
  await expect(ladder).toHaveAttribute("data-ready", "1");
  await btn.click();
  await expect(ladder).toHaveAttribute("data-level", "3");
  await expect(page.getByTestId("hint-step-3")).toContainText("差引支給額");
  await expect(page.getByTestId("hint-step-3")).not.toContainText("205");
  await expect(btn).toBeDisabled();
  expect((await play(page)).hintLevel).toBe(3);
  await page.screenshot({ path: `${SHOTS}/kyuryo-hint-3-near.png` });
}

async function keisan(page: Page) {
  await expect(page.getByTestId("slip-tedori")).toHaveText("？円");
  await page.screenshot({ path: `${SHOTS}/kyuryo-keisan-0.png` });
  await hintLadder(page);
  await page.getByTestId("meisai-keisan-input").fill("243,230");
  await page.getByTestId("meisai-keisan-check").click();
  await expect(page.getByTestId("meisai-fb")).toHaveAttribute("data-ok", "0");
  await expect(page.getByTestId("meisai-fb")).toContainText("総支給額");
  await page.screenshot({ path: `${SHOTS}/kyuryo-keisan-1-wrong.png` });
  await page.getByTestId("meisai-keisan-input").fill("２０５８９４");
  await page.getByTestId("meisai-keisan-check").click();
  await expect(page.getByTestId("meisai-fb")).toHaveAttribute("data-ok", "1");
  await expect(page.getByTestId("slip-tedori")).toHaveText("205,894円");
  // 正解の あとは 💡 も 光も 消える
  await expect(page.getByTestId("hint-ladder")).toHaveCount(0);
  await expect(page.locator("[data-hint-on]")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/kyuryo-keisan-2-ok.png` });
  await page.getByTestId("meisai-done").click();
}

async function machigai(page: Page) {
  await expect(page.getByTestId("meisai-memo")).toContainText("10");
  await page.screenshot({ path: `${SHOTS}/kyuryo-machigai-0.png` });
  await page.getByTestId("slip-row-kihon").click();
  await expect(page.getByTestId("meisai-fb")).toHaveAttribute("data-ok", "0");
  await page.screenshot({ path: `${SHOTS}/kyuryo-machigai-1-wrong.png` });
  await page.getByTestId("slip-row-zangyo-h").click();
  await expect(page.getByTestId("meisai-fb")).toHaveAttribute("data-ok", "1");
  await page.screenshot({ path: `${SHOTS}/kyuryo-machigai-2-ok.png` });
  await page.getByTestId("meisai-done").click();
}

/** ヘンディさんの「何に 使いますか」に、自分の ことばで 答える（キーが 無いので 書いて 答える）。 */
async function tsukaimichi(page: Page) {
  const answer = async (text: string) => {
    await page.getByTestId("talk-typed-input").fill(text);
    await page.getByTestId("talk-typed-check").click();
  };
  await page.getByTestId("talk-typed-start").click();
  await answer("はい。");
  await expect(page.getByTestId("talk-retry")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/kyuryo-talk-1-retry.png` });
  await answer("国の 家族に 送りたいです。");
  await expect(page.getByTestId("talk-panel")).toContainText("どうして");
  await page.waitForTimeout(600);
  await answer("お礼を したいからです。");
  await expect(page.getByTestId("talk-done")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/kyuryo-talk-2-done.png` });
  await page.getByTestId("talk-next").click();
}

async function kakei(page: Page) {
  await expect(page.getByTestId("meisai-left")).toHaveAttribute("data-over", "0");
  await page.screenshot({ path: `${SHOTS}/kyuryo-kakei-0.png` });
  // 手取りを こえると「足りません」
  await page.getByTestId("meisai-slider-shiokuri").fill("150000");
  await expect(page.getByTestId("meisai-left")).toHaveAttribute("data-over", "1");
  await expect(page.getByTestId("meisai-left")).toContainText("37,106");
  await page.screenshot({ path: `${SHOTS}/kyuryo-kakei-1-over.png` });
  await page.getByTestId("meisai-slider-shiokuri").fill("30000");
  await page.getByTestId("meisai-slider-chokin").fill("20000");
  await expect(page.getByTestId("meisai-left")).toHaveAttribute("data-over", "0");
  // 1文で 書く（選択式に しない）。1回目は 金額が 無い
  await page.getByTestId("meisai-yosan-input").fill("家族に お金を 送ります。");
  await page.getByTestId("meisai-yosan-send").click();
  await expect(page.getByTestId("meisai-yosan-miss")).toContainText("金額");
  await page.getByTestId("meisai-hint").click();
  await page.screenshot({ path: `${SHOTS}/kyuryo-kakei-2-miss.png` });
  await page.getByTestId("meisai-yosan-input").fill("今月は 国の 家族に 3万円 送ります。");
  await page.getByTestId("meisai-yosan-send").click();
  await expect(page.getByTestId("meisai-yosan-ok")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/kyuryo-kakei-3-ok.png` });
  await page.getByTestId("meisai-done").click();
}

test("はじめての 給料明細の ステージを 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(33 * 60 * 1000);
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

  await page.goto("/stage/kyuryo?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const wrongChoice = new Set<string>();
  const verdicts: string[] = [];
  let choices = 0;
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-12。確かめる 中身は 同じ）
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 32 * 60 * 1000;

  while (Date.now() < deadline) {
    if (await passTimeCardIfShown(page)) continue;
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/kyuryo-preview-${p.sectionId}.png` });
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
        await page.screenshot({ path: `${SHOTS}/kyuryo-zz-certificate.png` });
        expect(panels).toEqual([
          "meisai:read",
          "meisai:keisan",
          "meisai:machigai",
          "talk:kyuryo-tsukaimichi",
          "meisai:kakei",
          "certificate:",
        ]);
        expect(tips).toEqual(["kyuryobi", "kojo", "nenkin"]);
        expect(choices).toBe(2);
        for (const mark of ["word-spot", "why-kyuryo-koza", "why-hikareru", "why-juminzei"])
          expect(seen.has(mark), mark).toBe(true);
        expect(verdicts).toContain("正解。総務部の 人か 上司に、すぐ 言います。");
        expect(errors).toEqual([]);
        return;
      }
      if (p.panel.id === "talk") {
        await tsukaimichi(page);
        await page.waitForTimeout(300);
        continue;
      }
      if (p.panel.id !== "meisai") throw new Error(`知らない 画面: ${p.panel.id}`);
      await expect(page.getByTestId("meisai")).toHaveAttribute("data-mode", p.panel.mode ?? "");
      if (p.panel.mode === "read") await readQuiz(page);
      else if (p.panel.mode === "keisan") await keisan(page);
      else if (p.panel.mode === "machigai") await machigai(page);
      else if (p.panel.mode === "kakei") await kakei(page);
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/kyuryo-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        choices += 1;
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/kyuryo-choice-${choices}.png` });
        await page.getByTestId("choice-0").click();
        await page.waitForTimeout(500);
        // 「思いますか」は 予想の 問い。どれを 選んでも 判定は 出ないで、話が 進む
        if (key.endsWith("思いますか。")) {
          expect((await play(page)).verdict).toBeFalsy();
          continue;
        }
        expect((await play(page)).verdict?.ok).toBe(false);
        await page.screenshot({ path: `${SHOTS}/kyuryo-choice-${choices}-wrong.png` });
      } else {
        await page.getByTestId(`choice-${correctOf(key)}`).click();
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
        await page.screenshot({ path: `${SHOTS}/kyuryo-stage-${p.sectionId}.png` });
      }
      for (const [mark, name] of [
        ["銀行の アプリ", "phone"],
        ["3つに 分かれて", "slip"],
        ["給料日ですよ", "hendy"],
      ] as const)
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/kyuryo-fx-${name}.png` });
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
        await page.screenshot({ path: `${SHOTS}/kyuryo-wait-${w.replace(":", "-")}.png` });
      }
      // 給与明細の ことばの 印 → ことばの カード。台本は 進まない
      if (w === "click:meisai" && !seen.has("word-spot")) {
        seen.add("word-spot");
        expect(await targets(page)).toContain("word-meisai");
        await quest(page, "emit", "click:word-meisai");
        await expect(page.getByTestId("word-card")).toHaveAttribute("data-word", "meisai");
        await page.screenshot({ path: `${SHOTS}/kyuryo-word-spot.png` });
        await page.getByTestId("word-card-know").click();
        await expect(page.getByTestId("word-card")).toHaveCount(0);
        expect((await play(page)).waitingFor).toBe(w);
        continue;
      }
      // 日本の なぜ？（口座・引かれる・住民税）。台本は 進まない
      for (const [when, why] of [
        ["click:phone", "kyuryo-koza"],
        ["click:meisai", "hikareru"],
        ["click:meisai", "juminzei"],
      ] as const)
        if (w === when && !seen.has(`why-${why}`)) {
          seen.add(`why-${why}`);
          await quest(page, "emit", `click:why-${why}`);
          await expect(page.getByTestId("why")).toBeVisible();
          await page.waitForTimeout(400);
          await page.screenshot({ path: `${SHOTS}/kyuryo-why-${why}.png` });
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
