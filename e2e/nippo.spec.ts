import { expect, test, type Page } from "@playwright/test";
import { micReady, passWordPreview, tapMic } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 仕事「夕方の 日報：お先に 失礼します」（docs/design/09_チケットと朝礼.md §9）を 最初から 最後まで 通す。
 * 17:30 の 時計 → カンバンで 今日の チケット → 日報を 書く（3つの 欄）→
 * かばん → 退勤の 機械に 社員証を かざす → あいさつを 選ぶ → 声で 言う（作り物の 声）→ 修了証。
 * 選ぶ 問題・書く 問題は、どれも 1回目に わざと まちがえる。Gemini の キーは 無い（決まりで 判定する）。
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
};

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, arg?: string) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: string) => void> }).__quest[f!]?.(a),
    [fn, arg] as const,
  );

async function nippo(page: Page) {
  const fill = async (v: Record<string, string>) => {
    for (const [id, text] of Object.entries(v))
      await page.getByTestId(`wrap-three-input-${id}`).fill(text);
  };
  await expect(page.getByTestId("wrap-report")).toBeVisible();
  // 1文の 報告は 無い（はじめから 3つの 欄）。メモに 今日の チケットが 出る
  await expect(page.getByTestId("wrap-choose-one")).toHaveCount(0);
  await expect(page.getByTestId("wrap-memo")).toContainText("#41");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/nippo-report-1-write.png` });
  // 1回目: 「がんばりました」だけ → 今日 やった ことが ✕
  await fill({
    result: "今日は がんばりました。",
    reason: "明日は #43の APIを 動かします。",
    next: "特に ありません。",
  });
  await page.getByTestId("wrap-send").click();
  await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("wrap-verdict")).toContainText("不合格");
  await expect(page.getByTestId("wrap-item-result")).toHaveAttribute("data-status", "missing");
  await expect(page.getByTestId("wrap-item-result")).toContainText("Done");
  await expect(page.getByTestId("wrap-item-reason")).toHaveAttribute("data-status", "ok");
  await expect(page.getByTestId("wrap-source")).toHaveAttribute("data-source", "rule");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/nippo-report-2-fail.png` });
  // 2回目: チケットの 番号を 入れる。困って いる ことも 書く
  await fill({
    result: "今日は #41の 開発の 環境を 作りました。",
    next: "注文の 画面の 漢字が 読めません。",
  });
  await page.getByTestId("wrap-send").click();
  await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "true");
  // 書いた ことに 合わせて、ヘンディさんが 1つ 聞き返す（答えなくても つぎへ 進める）
  await expect(page.getByTestId("wrap-reply")).toContainText("ですか");
  await expect(page.getByTestId("wrap-reply")).not.toContainText("いつでも");
  await expect(page.getByTestId("wrap-next")).toBeEnabled();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/nippo-report-3-pass.png` });
  await page.getByTestId("wrap-answer-input").fill("注文の ボタンの 上の 漢字です。");
  await page.getByTestId("wrap-answer-send").click();
  await expect(page.getByTestId("wrap-answer-reply")).toContainText("ました");
  await expect(page.getByTestId("wrap-answer-reply")).toBeInViewport({ ratio: 0.9 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/nippo-report-4-answer.png` });
  await page.getByTestId("wrap-next").click();
}

test("夕方の 日報を 最初から 最後まで 通す", async ({ page }) => {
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

  await page.goto("/stage/nippo?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  // 声の あいさつ（キーが ある 人だけに 出る）は、作り物の 声で 通す
  await page.evaluate(() => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: [] };
  });

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const waits: string[] = [];
  const wrongChoice = new Set<string>();
  let choices = 0;
  // オフィスを 日本の 3D 素材に 置きかえて、CI の 遅い 機械で 時間が のびた（2026-12-13。確かめる 中身は 同じ）
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 11 * 60 * 1000;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/nippo-preview-${p.sectionId}.png` });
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
      switch (p.panel.id) {
        case "certificate":
          await expect(page.getByTestId("certificate")).toBeVisible();
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${SHOTS}/nippo-zz-certificate.png` });
          expect(panels).toEqual([
            "wrap-report:nippo-yugata",
            "talk:nippo-osakini",
            "certificate:",
          ]);
          expect(tips).toEqual(["osakini"]);
          expect(waits).toEqual([
            "click:clock",
            "click:kanban",
            "click:my-desk",
            "click:my-bag",
            "click:time-recorder",
          ]);
          expect(choices).toBe(1);
          expect(errors).toEqual([]);
          return;
        case "wrap-report":
          await nippo(page);
          break;
        case "talk": {
          // 声で あいさつする（作り物の 声の 認識。1回目は 足りない → 2回目で 合格）
          await page.evaluate(() => {
            (window as unknown as { __fakeLive: unknown }).__fakeLive = {
              answers: ["さようなら", "お先に失礼します"],
              reply: "お疲れさまでした",
            };
          });
          await page.getByTestId("talk-start").click();
          for (let i = 0; i < 40; i += 1) {
            await page.waitForTimeout(500);
            if (await page.getByTestId("talk-next").isVisible()) break;
            const mic = page.getByTestId("talk-mic");
            if (await micReady(mic)) {
              await tapMic(mic);
              await page.waitForTimeout(300);
              await tapMic(mic);
              await page.waitForTimeout(900);
            }
          }
          await page.screenshot({ path: `${SHOTS}/nippo-talk-done.png` });
          await page.getByTestId("talk-next").click();
          break;
        }
        default:
          throw new Error(`知らない 画面: ${key}`);
      }
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/nippo-tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        choices += 1;
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${SHOTS}/nippo-choice-${choices}.png` });
        await page.getByTestId("choice-0").click();
        await page.waitForTimeout(500);
        expect((await play(page)).verdict).toBeTruthy();
        await expect(page.getByText("不正解").first()).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/nippo-choice-${choices}-wrong.png` });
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
        await page.screenshot({ path: `${SHOTS}/nippo-stage-${p.sectionId}.png` });
      }
      // 時計の アップ（17:30）・カンバンの アップ（★の 付せん）・帰る ときの あいさつを 写真に 残す
      for (const [mark, name] of [
        ["17時30分です", "clock"],
        ["チケットです", "kanban"],
        ["記録に 残りました", "recorder"],
        ["お疲れさまでした！", "goodbye"],
      ] as const) {
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/nippo-fx-${name}.png` });
        }
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (!seen.has(`wait-${w}`)) {
        seen.add(`wait-${w}`);
        waits.push(w);
        await page.waitForTimeout(1200);
        await page.screenshot({ path: `${SHOTS}/nippo-wait-${w.replace(":", "-")}.png` });
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
});
