import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { passListening, openStage, passWordPreview } from "./helpers";

/**
 * 仕事「チャットで 質問：エラーを 先輩に 聞く」（docs/design/09_チケットと朝礼.md §12）を 最初から 最後まで 通す。
 * npm run dev → 1つ目の エラー → 原因を 選ぶ → 自分で 直す（コマンドを 選ぶ）→ 2つ目の エラー →
 * 山田さんの「動きません。」を 見る（選ぶ）→ 質問を 書く（5つの 部分。エラーの 文は コピーして 貼る）→
 * ヘンディさんの 返事の とおりに 直す → 動いた → お礼を 書く → 修了証。
 * 選ぶ 問題・書く 問題・コマンドは、どれも 1回目に わざと まちがえる。Gemini の キーは 無い（決まりで 判定する）。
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

const panelRoot = (page: Page) => page.getByTestId("shitsumon");
const cmd = (page: Page, c: string) =>
  page.locator(`[data-testid^="shitsumon-cmd-"][data-cmd="${c}"]`);

/** ターミナルの step（run・fix・setup）。wrong を 先に 押して から right を 押す。 */
async function terminal(page: Page, name: string, wrong: string | null, right: string | null) {
  await expect(panelRoot(page)).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/shitsumon-${name}-1.png` });
  if (wrong) {
    await cmd(page, wrong).click();
    await expect(page.getByTestId("shitsumon-verdict")).toHaveAttribute("data-ok", "false");
    await expect(page.getByTestId("shitsumon-hint")).toContainText("不正解");
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/shitsumon-${name}-2-wrong.png` });
  }
  if (right) {
    await expect(cmd(page, right)).toBeEnabled();
    await cmd(page, right).click();
    await expect(page.getByTestId("shitsumon-verdict")).toHaveAttribute("data-ok", "true");
    await expect(panelRoot(page)).toHaveAttribute("data-phase", "rerun");
  }
  // npm run dev（もう 一度）
  await expect(cmd(page, "npm run dev")).toBeEnabled({ timeout: 10_000 });
  await cmd(page, "npm run dev").click();
  await expect(panelRoot(page)).toHaveAttribute("data-phase", "done", { timeout: 10_000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/shitsumon-${name}-3-done.png` });
  await page.getByTestId("shitsumon-next").click();
}

async function ask(page: Page) {
  await expect(panelRoot(page)).toBeVisible();
  // 左に 2つ目の エラーと 山田さんの よく ない 例
  await expect(page.getByTestId("shitsumon-terminal")).toContainText(
    "Vite requires Node.js version",
  );
  await expect(page.getByTestId("shitsumon-draft")).toContainText("ません");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/shitsumon-ask-1-write.png` });
  // 1回目: 山田さんと 同じ「動きません。」だけ
  await page.getByTestId("shitsumon-input-shitai").fill("動きません。");
  await page.getByTestId("shitsumon-send").click();
  await expect(page.getByTestId("shitsumon-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("shitsumon-verdict")).toContainText("不合格");
  await expect(page.getByTestId("shitsumon-item-shitai")).toHaveAttribute("data-status", "missing");
  await expect(page.getByTestId("shitsumon-fix")).toContainText("時間");
  // エラーの 文が 無い 人には、ヘンディさんが それを 1つ 聞く
  await expect(page.getByTestId("shitsumon-back")).toContainText("エラー");
  await expect(page.getByTestId("shitsumon-source")).toHaveAttribute("data-source", "rule");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/shitsumon-ask-2-fail.png` });
  // 2回目: エラーを 自分の ことばで 書く・お願いが です・ます で ない
  await page.getByTestId("shitsumon-input-jikan").fill("ヘンディさん、今 お時間 よろしいですか。");
  await page.getByTestId("shitsumon-input-shitai").fill("Aobaの 開発サーバーを 起動したいです。");
  await page.getByTestId("shitsumon-input-tameshita").fill("npm install を 試しました。");
  await page.getByTestId("shitsumon-input-error").fill("Nodeが 古いと 出ました。");
  await page.getByTestId("shitsumon-input-onegai").fill("教えて");
  await page.getByTestId("shitsumon-send").click();
  await expect(page.getByTestId("shitsumon-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("shitsumon-item-error")).toHaveAttribute("data-status", "missing");
  // エラーを 自分の ことばで 書いた 人には、画面の 文を 聞く
  await expect(page.getByTestId("shitsumon-back")).toContainText("ありますか");
  await expect(page.getByTestId("shitsumon-item-onegai")).toHaveAttribute("data-status", "missing");
  await expect(page.getByTestId("shitsumon-fix")).toContainText("エラーを コピー");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/shitsumon-ask-3-fail.png` });
  // 3回目: エラーの 文を コピーして 貼る・お願いを ていねいに
  await page.getByTestId("shitsumon-input-error").fill("次の エラーが 出ました。");
  await page.getByTestId("shitsumon-copy").last().click();
  await page.getByTestId("shitsumon-paste-error").click();
  await expect(page.getByTestId("shitsumon-input-error")).toHaveValue(/Vite requires Node\.js/);
  await page.getByTestId("shitsumon-input-onegai").fill("直し方を 教えて いただけますか。");
  await page.getByTestId("shitsumon-send").click();
  await expect(page.getByTestId("shitsumon-verdict")).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("shitsumon-sent")).toContainText("Vite requires Node.js");
  await expect(page.getByTestId("shitsumon-back")).toHaveCount(0);
  await expect(page.getByTestId("shitsumon-reply")).toContainText("nvm install 20");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/shitsumon-ask-4-pass.png` });
  await page.getByTestId("shitsumon-next").click();
}

async function thanks(page: Page) {
  await expect(panelRoot(page)).toBeVisible();
  // 前の 質問と ヘンディさんの 返事が 上に 残って いる
  await expect(page.getByTestId("shitsumon-sent")).toBeVisible();
  await expect(page.getByTestId("shitsumon-terminal")).toContainText("ready in");
  await page.getByTestId("shitsumon-input-orei").fill("解決しました。ありがとう ございました。");
  await page.getByTestId("shitsumon-send").click();
  await expect(page.getByTestId("shitsumon-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("shitsumon-fix")).toContainText("したかも");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/shitsumon-thanks-1-fail.png` });
  await page
    .getByTestId("shitsumon-input-orei")
    .fill("nvm install 20 で 解決しました。ありがとう ございました！");
  await page.getByTestId("shitsumon-send").click();
  await expect(page.getByTestId("shitsumon-verdict")).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("shitsumon-thanks-reply")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/shitsumon-thanks-2-pass.png` });
  await page.getByTestId("shitsumon-next").click();
}

test("チャットで 先輩に 質問する ステージを 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(16 * 60 * 1000);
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

  await openStage(page, "/stage/shitsumon?fast=1");

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const waits: string[] = [];
  const wrongChoice = new Set<string>();
  let choices = 0;
  // オフィスを 日本の 3D 素材に 置きかえて、CI の 遅い 機械で 時間が のびた（2026-12-13。確かめる 中身は 同じ）
  const deadline = Date.now() + 15 * 60 * 1000;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.panel?.id === "listening-lines") {
      await passListening(page, p.panel.mode!);
      continue;
    }
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/shitsumon-preview-${p.sectionId}.png` });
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
      switch (key) {
        case "certificate:":
          await expect(page.getByTestId("certificate")).toBeVisible();
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${SHOTS}/shitsumon-zz-certificate.png` });
          expect(panels).toEqual([
            "shitsumon:aoba-dev:run",
            "shitsumon:aoba-dev:fix",
            "shitsumon:aoba-dev:ask",
            "shitsumon:aoba-dev:setup",
            "shitsumon:aoba-dev:thanks",
            "certificate:",
          ]);
          expect(tips).toEqual(["shitsumon-kata"]);
          expect(waits).toEqual(["click:my-desk"]);
          expect(choices).toBe(2);
          expect(errors).toEqual([]);
          return;
        case "shitsumon:aoba-dev:run":
          await terminal(page, "run", null, null);
          break;
        case "shitsumon:aoba-dev:fix":
          await terminal(page, "fix", "npm run build", "npm install");
          break;
        case "shitsumon:aoba-dev:ask":
          await ask(page);
          break;
        case "shitsumon:aoba-dev:setup":
          await terminal(page, "setup", "npm install 20", "nvm install 20");
          break;
        case "shitsumon:aoba-dev:thanks":
          await thanks(page);
          break;
        default:
          throw new Error(`知らない 画面: ${key}`);
      }
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}/shitsumon-tip-${p.tip}.png` });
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
        await page.screenshot({ path: `${SHOTS}/shitsumon-choice-${choices}.png` });
        await page.getByTestId("choice-0").click();
        await page.waitForTimeout(500);
        expect((await play(page)).verdict).toBeTruthy();
        await expect(page.getByText("不正解").first()).toBeVisible();
      } else {
        await page.getByTestId(`choice-${p.choice.options.length - 1}`).click();
        await page.waitForTimeout(300);
      }
      continue;
    }
    if (p.verdict || p.line) {
      const text = p.line?.text ?? "";
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/shitsumon-stage-${p.sectionId}.png` });
      }
      // 3D の 画面（1つ目の エラー・2つ目の エラー・動いた）と、いそがしい ヘンディさんを 写真に 残す
      for (const [mark, name] of [
        ["エラーが 出ました", "error1"],
        ["また エラーです", "error2"],
        ["仕事中です", "hendy-busy"],
        ["動きました！", "ready"],
        ["解決して、よかった", "hendy-thanks"],
      ] as const) {
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/shitsumon-fx-${name}.png` });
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
        await page.screenshot({ path: `${SHOTS}/shitsumon-wait-${w.replace(":", "-")}.png` });
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
});
