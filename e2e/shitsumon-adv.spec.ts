import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { enterPlanetArea, openStage, passWordPreview } from "./helpers";

/**
 * 仕事「チャットで 質問（上級）」（docs/design/09_チケットと朝礼.md §12-8）を 最初から 最後まで 通す。
 * npm run api → EADDRINUSE（ポート 3000 が 使われて いる）→ 使用中の ポートを 調べる →
 * 見本なしで 質問を 1つの メッセージに 書く → ヘンディさんが いちばん 弱い 所を 聞き返す → 答える →
 * 先輩と 確認して ポートの 空きを 見る（コマンドは 全部 自分で 打つ。§12-9）→ 動いた → 何で 直ったかを 書いて お礼 → 修了証。
 * 書く 問題・コマンドは、どれも 1回目に わざと まちがえる。Gemini の キーは 無い（決まりで 判定する）。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });
const TAG = "shitsumon-adv";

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
/** コマンドを 自分で 打って Enter（選ぶ ボタンは 無い）。 */
async function type(page: Page, c: string) {
  await expect(page.getByTestId("shitsumon-type-run")).toBeVisible();
  await page.waitForTimeout(300);
  await page.getByTestId("shitsumon-type").fill(c);
  await expect(page.getByTestId("shitsumon-type-run")).toBeEnabled({ timeout: 10_000 });
  await page.getByTestId("shitsumon-type").press("Enter");
}

async function pick(page: Page, wrong: string, right: string) {
  await type(page, wrong);
  await expect(page.getByTestId("shitsumon-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("shitsumon-hint")).toContainText("不正解");
  await type(page, right);
  await expect(page.getByTestId("shitsumon-verdict")).toHaveAttribute("data-ok", "true");
}

/** ターミナルの step。rounds は [まちがい, 正しい] の 組（setup は 2組: 起動元 → 空き）。 */
async function terminal(page: Page, name: string, rounds: [string, string][]) {
  await expect(panelRoot(page)).toBeVisible();
  await expect(page.getByTestId("shitsumon-cmd-0")).toHaveCount(0);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/${TAG}-${name}-1.png` });
  for (const [i, [wrong, right]] of rounds.entries()) {
    await pick(page, wrong, right);
    if (i < rounds.length - 1) {
      await expect(panelRoot(page)).toHaveAttribute("data-phase", "choose");
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${SHOTS}/${TAG}-${name}-2-round.png` });
    }
  }
  if (rounds.length) await expect(panelRoot(page)).toHaveAttribute("data-phase", "rerun");
  await type(page, "npm run api");
  await expect(panelRoot(page)).toHaveAttribute("data-phase", "done", { timeout: 10_000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/${TAG}-${name}-3-done.png` });
  await page.getByTestId("shitsumon-next").click();
}

async function ask(page: Page) {
  await expect(panelRoot(page)).toBeVisible();
  await expect(page.getByTestId("shitsumon-terminal")).toContainText("EADDRINUSE");
  // 見本（山田さんの 例）も 5つの 欄も 無い。書く 所は 1つ
  await expect(page.getByTestId("shitsumon-draft")).toHaveCount(0);
  await expect(page.getByTestId("shitsumon-input-shitai")).toHaveCount(0);
  await expect(page.getByTestId("shitsumon-compose")).toHaveAttribute("data-target", "question");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/${TAG}-ask-1-write.png` });
  // 1回目: 「動きません。」だけ
  await page.getByTestId("shitsumon-input-free").fill("動きません。");
  await page.getByTestId("shitsumon-send").click();
  await expect(page.getByTestId("shitsumon-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("shitsumon-verdict")).toContainText("不合格");
  await expect(page.getByTestId("shitsumon-source")).toHaveAttribute("data-source", "rule");
  await expect(page.getByTestId("shitsumon-fix")).toBeVisible();
  // 「動きません。」だけの 人には、ヘンディさんが 画面の 文を 聞く
  await expect(page.getByTestId("shitsumon-back")).toContainText("ありますか");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/${TAG}-ask-2-fail.png` });
  // 2回目: 時間・したい こと・エラー（コピーして 貼る）・お願い。試した ことは 書かない
  await page
    .getByTestId("shitsumon-input-free")
    .fill(
      "ヘンディさん、今 お時間 よろしいですか。\n注文の APIを 起動したいですが、次の エラーが 出ました。",
    );
  await page.getByTestId("shitsumon-copy").last().click();
  await page.getByTestId("shitsumon-paste-free").click();
  await expect(page.getByTestId("shitsumon-input-free")).toHaveValue(/EADDRINUSE/);
  const cur = await page.getByTestId("shitsumon-input-free").inputValue();
  await page.getByTestId("shitsumon-input-free").fill(`${cur}直し方を 教えて いただけますか。`);
  await page.getByTestId("shitsumon-send").click();
  await expect(page.getByTestId("shitsumon-verdict")).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("shitsumon-sent")).toContainText("EADDRINUSE");
  // いちばん 弱い 所（試した こと）を 聞き返す
  await expect(page.getByTestId("shitsumon-follow")).toContainText(/試.*しましたか？/);
  await expect(page.getByTestId("shitsumon-compose")).toHaveAttribute("data-target", "follow");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/${TAG}-ask-3-follow.png` });
  // 聞き返しに 1回目は 答えに なって いない
  await page.getByTestId("shitsumon-input-follow").fill("まだ 何も 分かりません。");
  await page.getByTestId("shitsumon-send").click();
  await expect(page.getByTestId("shitsumon-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("shitsumon-fix")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/${TAG}-ask-4-follow-fail.png` });
  await page.getByTestId("shitsumon-input-follow").fill("lsof で 3000番を 調べました。");
  await page.getByTestId("shitsumon-send").click();
  await expect(page.getByTestId("shitsumon-verdict")).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("shitsumon-follow-answer")).toContainText("lsof");
  await expect(page.getByTestId("shitsumon-reply")).toContainText("PID");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/${TAG}-ask-5-pass.png` });
  await page.getByTestId("shitsumon-next").click();
}

async function thanks(page: Page) {
  await expect(panelRoot(page)).toBeVisible();
  await expect(page.getByTestId("shitsumon-terminal")).toContainText("listening");
  await page.getByTestId("shitsumon-input-orei").fill("解決しました。ありがとう ございました。");
  await page.getByTestId("shitsumon-send").click();
  await expect(page.getByTestId("shitsumon-verdict")).toHaveAttribute("data-ok", "false");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/${TAG}-thanks-1-fail.png` });
  await page
    .getByTestId("shitsumon-input-orei")
    .fill("先輩と 確認して、前の APIを 止めたら 解決しました。ありがとう ございました！");
  await page.getByTestId("shitsumon-send").click();
  await expect(page.getByTestId("shitsumon-verdict")).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("shitsumon-thanks-reply")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/${TAG}-thanks-2-pass.png` });
  await page.getByTestId("shitsumon-next").click();
}

async function profile(page: Page) {
  await page.goto("/");
  // 先に 読んで いる 部品（StageScreen）の 途中で 次の ページへ 行くと、読みこみの エラーに なる
  await page.waitForLoadState("networkidle");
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
}

test("チャットで 質問（上級）を 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(11 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await profile(page);
  await openStage(page, "/stage/shitsumon-adv?fast=1");

  const seen = new Set<string>();
  const panels: string[] = [];
  const waits: string[] = [];
  // オフィスを 日本の 3D 素材に 置きかえて、CI の 遅い 機械で 時間が のびた（2026-12-13。確かめる 中身は 同じ）
  const deadline = Date.now() + 10 * 60 * 1000;

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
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
          await page.screenshot({ path: `${SHOTS}/${TAG}-zz-certificate.png` });
          expect(panels).toEqual([
            "shitsumon:aoba-port:run",
            "shitsumon:aoba-port:fix",
            "shitsumon:aoba-port:ask",
            "shitsumon:aoba-port:setup",
            "shitsumon:aoba-port:thanks",
            "certificate:",
          ]);
          expect(waits).toEqual(["click:my-desk"]);
          expect(errors).toEqual([]);
          // ステージを 選ぶ 画面の「上級に 挑戦する」に ✓
          await page.goto("/stages?unlock=1");
          await enterPlanetArea(page, "request");
          await page.getByTestId("stage-tab-shitsumon").click();
          await expect(page.getByTestId("shitsumon-adv-start")).toBeEnabled();
          await expect(page.getByTestId("shitsumon-adv-start")).toContainText("✓");
          await page.getByTestId("shitsumon-adv-start").scrollIntoViewIfNeeded();
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${SHOTS}/${TAG}-select.png` });
          return;
        case "shitsumon:aoba-port:run":
          await terminal(page, "run", []);
          break;
        case "shitsumon:aoba-port:fix":
          await terminal(page, "fix", [["ps -p 3000", "lsof -nP -i :3000"]]);
          break;
        case "shitsumon:aoba-port:ask":
          await ask(page);
          break;
        case "shitsumon:aoba-port:setup":
          await terminal(page, "setup", [
            ["ps -p 3000", "ps -p 48213 -o user,command"],
            ["ps -p 48213", "lsof -nP -i :3000"],
          ]);
          break;
        case "shitsumon:aoba-port:thanks":
          await thanks(page);
          break;
        default:
          throw new Error(`知らない 画面: ${key}`);
      }
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) throw new Error(`選ぶ 問題は ない はず: ${p.choice.prompt}`);
    if (p.verdict || p.line) {
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/${TAG}-stage-${p.sectionId}.png` });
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
        await page.screenshot({ path: `${SHOTS}/${TAG}-wait-${w.replace(":", "-")}.png` });
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
});

test("コマンドを 自分で 打つ: 知らない コマンド・ヒント・3回 だめなら 見本", async ({ page }) => {
  test.setTimeout(4 * 60 * 1000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await profile(page);
  const open = async (stage: string, mode: string) => {
    await openStage(page, `/stage/${stage}?fast=1`);
    await page.evaluate(
      (m) =>
        (
          window as unknown as { __quest: { openPanel: (p: string, m: string) => void } }
        ).__quest.openPanel("shitsumon", m),
      mode,
    );
    await expect(panelRoot(page)).toBeVisible();
  };
  await open("shitsumon-adv", "aoba-port:fix");
  const term = page.getByTestId("shitsumon-terminal");
  await type(page, "port 3000");
  await expect(term).toContainText("zsh: command not found: port");
  await page.getByTestId("shitsumon-tip").click();
  await expect(page.getByTestId("shitsumon-tip-0")).toContainText("lsof");
  await page.screenshot({ path: `${SHOTS}/${TAG}-type-1-unknown.png` });
  // 見る だけの コマンドは まちがいに 数えない
  await type(page, "pwd");
  await expect(page.getByTestId("shitsumon-verdict")).toHaveAttribute("data-ok", "null");
  await type(page, "kill 3000");
  await expect(page.getByTestId("shitsumon-verdict")).toContainText("先輩");
  await expect(page.getByTestId("shitsumon-type-stuck")).toHaveCount(0);
  await type(page, "lsof -i :5173");
  await expect(page.getByTestId("shitsumon-type-stuck")).toContainText("lsof -nP -i :3000");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/${TAG}-type-2-stuck.png` });
  await page.getByTestId("shitsumon-type-skip").click();
  await expect(panelRoot(page)).toHaveAttribute("data-phase", "rerun");
  await expect(term).toContainText("LISTEN");
  // ↑ で 前に 打った コマンドが もどる
  await page.waitForTimeout(400);
  await page.getByTestId("shitsumon-type").press("ArrowUp");
  await expect(page.getByTestId("shitsumon-type")).toHaveValue("lsof -i :5173");
  await type(page, "npm run api");
  await expect(panelRoot(page)).toHaveAttribute("data-phase", "done", { timeout: 10_000 });

  // 初級は はじめは ボタン。「自分で 打つ」に かえられる
  await open("shitsumon", "aoba-dev:fix");
  await expect(page.getByTestId("shitsumon-cmd-0")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/${TAG}-type-3-basic.png` });
  await page.getByTestId("shitsumon-type-toggle").click();
  await expect(page.getByTestId("shitsumon-cmd-0")).toHaveCount(0);
  await type(page, "npm i");
  await expect(page.getByTestId("shitsumon-verdict")).toHaveAttribute("data-ok", "true");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/${TAG}-type-4-basic.png` });
});
