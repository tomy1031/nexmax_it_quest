import { expect, test, type Page } from "@playwright/test";
import { passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 日本の 生活「帰りの 電車」（docs/design/08_ランチと飲み会.md §3-6）を 最初から 最後まで 通す。
 * 飲み会の 修了証の「帰りの 電車へ」→ 夜の 本町の ホームで 閉まる ドアへ 走る（待つ）→ 次は 最終 →
 * 最終の 電車に 乗る（反対の 電車は 不正解）→ 夜中に 電車が 走らない わけを 予想する →
 * 天王寺で ヘンディさんに 連絡を 書く → 修了証。選ぶ 所は どれを 選んでも 進む。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  timeCard: unknown;
  stageId: string;
  sectionId: string;
  sceneKey: number;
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
const playerState = (page: Page) =>
  page.evaluate(() => {
    const q = (
      window as unknown as {
        __quest: {
          layout: () => { showPlayer: boolean };
          player: { pos: { x: number; z: number } };
        };
      }
    ).__quest;
    return { showPlayer: q.layout().showPlayer, x: q.player.pos.x, z: q.player.pos.z };
  });

/** 3D の 中の ことばの 印を 押して、カードが 出て、ことばノートに 入るのを 確かめる。台本は 進まない。 */
async function pressWord(page: Page, word: string, waiting: string) {
  await quest(page, "emit", `click:word-${word}`);
  await expect(page.getByTestId("word-card")).toHaveAttribute("data-word", word);
  await page.screenshot({ path: `${SHOTS}/kaerimichi-word-${word}.png` });
  await page.getByTestId("word-card-know").click();
  await expect(page.getByTestId("word-card")).toHaveCount(0);
  expect((await play(page)).waitingFor).toBe(waiting);
  const saved = await page.evaluate(
    () => JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state.words,
  );
  expect(saved[word]).toBeTruthy();
}

test("帰りの 電車を 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(12 * 60 * 1000);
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

  // 飲み会の 修了証から「帰りの 電車へ」で 続けて 遊べる（ほかの ステージの 修了証には 出ない）
  await page.goto("/stage/nomikai?fast=1&from=s04-leave");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  // CI が 重い ときは ステージの 用意に 5秒を こえる
  await expect.poll(async () => (await play(page)).stageId, { timeout: 30_000 }).toBe("nomikai");
  await quest(page, "openPanel", "certificate");
  await expect(page.getByTestId("certificate")).toBeVisible();
  await expect(page.getByTestId("cert-next")).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/kaerimichi-00-from-nomikai.png` });
  await page.getByTestId("cert-next").click();
  await expect(page).toHaveURL(/\/stage\/kaerimichi$/);

  await page.goto("/stage/kaerimichi?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const sections: string[] = [];
  const prompts: string[] = [];
  let wrongLastTrain = false;
  let wrongLastTrainKey = 0;
  const deadline = Date.now() + 11 * 60 * 1000;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.sectionId && sections.at(-1) !== p.sectionId) sections.push(p.sectionId);
    if (p.timeCard) {
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${SHOTS}/kaerimichi-card.png` });
      await page.getByTestId("time-card-next").click();
      await expect.poll(async () => (await play(page)).timeCard).toBeNull();
      continue;
    }
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/kaerimichi-preview-${p.sectionId}.png` });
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
        // 文には ふりがなが 入るので、英語の ことばで 確かめる
        await expect(page.getByTestId("certificate")).toContainText("last train");
        // 帰りの 電車の あとに 続く ステージは 無い
        await expect(page.getByTestId("cert-next")).toHaveCount(0);
        await page.screenshot({ path: `${SHOTS}/kaerimichi-zz-certificate.png` });
        expect(panels).toEqual(["report:home", "certificate:"]);
        expect(tips).toEqual(["shuden"]);
        expect(prompts).toHaveLength(2);
        // 走っても、注意の 放送が 流れるだけ（○✕は 出さない）
        expect(seen.has("hashiru")).toBe(true);
        expect(wrongLastTrain).toBe(true);
        expect([...new Set(sections)]).toEqual([
          "k05-midosuji",
          "k05b-board",
          "k06-train-midosuji",
          "k07-tennoji",
        ]);
        // 朝の 連絡（ステージ1）の 文は 上書き しない
        const report = await page.evaluate(
          () => JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state.reportText,
        );
        expect(report ?? "").not.toContain("天王寺駅");
        expect(errors).toEqual([]);
        await page.getByTestId("cert-close").click();
        await expect(page).toHaveURL(/\/stages$/);
        return;
      }
      if (p.panel.id !== "report") throw new Error(`知らない 画面: ${key}`);
      // 着いた ことが 書けて いないと 送れない（書く 練習。選択式に しない）
      await page.getByTestId("report-input").fill("こんばんは");
      await page.getByTestId("report-send").click();
      await page.waitForTimeout(300);
      await expect(page.getByTestId("report-close")).toHaveCount(0);
      await page
        .getByTestId("report-input")
        .fill("天王寺駅に 着きました。今日は ありがとう ございました。");
      await page.getByTestId("report-send").click();
      // ヘンディさんの 返事は 帰りの 電車の 文（「ゆっくり 休んで」）
      await expect(page.getByTestId("report")).toContainText("ゆっくり");
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${SHOTS}/kaerimichi-report.png` });
      await page.getByTestId("report-close").click();
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/kaerimichi-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      // 1つ目は「走る」、2つ目（なぜ 夜中に 走らないか）は まん中の 予想を 選ぶ
      await expect(page.getByTestId("choice")).toBeVisible();
      prompts.push(p.choice.prompt);
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${SHOTS}/kaerimichi-choice-${prompts.length}.png` });
      await page.getByTestId(`choice-${prompts.length - 1}`).click();
      await page.waitForTimeout(400);
      expect((await play(page)).verdict).toBeFalsy();
      continue;
    }
    if (p.verdict || p.line) {
      const text = p.line?.text ?? "";
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1800);
        await page.screenshot({ path: `${SHOTS}/kaerimichi-stage-${p.sectionId}.png` });
      }
      if (text.includes("駆け込み乗車は")) seen.add("hashiru");
      // 夜の 電光掲示板（今の 時刻・行き先・最終）を 写真に 残す
      for (const [mark, name] of [
        ["と 書いて ある", "led-saishu"],
        ["閉まります", "doors-closing"],
        ["行って しまった", "gone"],
        ["調べて います", "yonaka"],
        ["家の 駅に 着いた", "tennoji"],
      ] as const)
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(2000);
          await page.screenshot({ path: `${SHOTS}/kaerimichi-fx-${name}.png` });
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
          path: `${SHOTS}/kaerimichi-wait-${p.sectionId}-${w.replace(":", "-")}.png`,
        });
        const tg = await targets(page);
        if (p.sectionId === "k05b-board") await pressWord(page, "saishu", w);
        if (p.sectionId === "k06-train-midosuji") {
          // 日本の なぜ？（座って 寝て いる 人）
          expect(tg).toContain("why-inemuri");
          await quest(page, "emit", "click:why-inemuri");
          await expect(page.getByTestId("why")).toContainText("寝");
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${SHOTS}/kaerimichi-why-inemuri.png` });
          await page.getByTestId("why-close").click();
          await expect(page.getByTestId("why")).toHaveCount(0);
          expect((await play(page)).waitingFor).toBe(w);
        }
      }
      // 終電で 1回だけ 反対の 電車に 乗る → 不正解 → ホームから やり直し（動けなくならないこと）
      if (p.sectionId === "k05b-board" && !wrongLastTrain) {
        wrongLastTrain = true;
        wrongLastTrainKey = p.sceneKey;
        await quest(page, "emit", "click:train-2");
        await page.waitForTimeout(700);
        continue;
      }
      if (p.sectionId === "k05b-board" && wrongLastTrain) {
        expect(p.sceneKey).toBeGreaterThan(wrongLastTrainKey);
        const ps = await playerState(page);
        expect(ps.showPlayer).toBe(true);
        expect(Math.abs(ps.x)).toBeLessThan(3.5);
        await expect
          .poll(() => targets(page))
          .toEqual(expect.arrayContaining(["train-1", "train-2"]));
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
});
