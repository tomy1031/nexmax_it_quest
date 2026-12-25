import { expect, test, type Page } from "@playwright/test";
import { passAi, passAiTell, passListening, passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";

/**
 * 仕事「情報セキュリティの 研修」（1日目の 午後。docs/design/12_1日目の流れ.md §5-2）を 最初から 最後まで 通す。
 * 画面ロック（1回目は 文字だけ）→ 紙を 引き出しへ → 受信箱で 怪しい 所を 押す（1回目は 本物と する・怪しく ない 所を 押す）→
 * NMChat で 報告を 書く（1回目は 足りない）→ パスワード（1回目は yamada0415）→ 2段階認証（1回目は ちがう コード）→
 * 落ちて いる USB → 山田さんの 話 → 約束の 1文（1回目は 2文）→ 修了証。選ぶ 問題は 全部 1回 まちがえる。
 * 受信箱では 3段の ヒント（言葉 → 差出人の 行が 光る → 答えに 近い）を 全部 出す。
 * 1つ目の テストは Gemini の キーが 無い（決まりで 判定する）。2つ目は キーを 入れて、AI の 判定（作り物の 返事）で
 * 報告と 約束を 通す（決まりで ✕の 欄は AI が「よい」と 言っても ✕の まま）。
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

/** 選ぶ 問題の 正しい 答え（問題の 文の はじめ → 何番目か）。 */
const CORRECT: [string, number][] = [
  ["席を 立つ とき", 1],
  ["怪しい メールを 見つけたら", 1],
  ["「yamada0415」", 1],
  ["落ちて いた USB", 2],
  ["お客さまの データを", 2],
  ["山田さんの いちばん", 1],
];

async function lock(page: Page) {
  await expect(page.getByTestId("sec-lock")).toHaveAttribute("data-done", "false");
  await expect(page.getByTestId("sec-lock-screen")).toHaveAttribute("data-locked", "false");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/security-lock-1.png` });
  // 1回目: L だけ 押す → 不正解
  await page.getByTestId("sec-key-L").click();
  await expect(page.getByTestId("sec-lock-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("sec-lock-verdict")).toContainText("不正解");
  await expect(page.getByTestId("sec-lock-next")).toBeDisabled();
  // Mac に 切り替えて 見る → Windows に もどして ⊞ ＋ L
  await page.getByTestId("sec-os-mac").click();
  await expect(page.getByTestId("sec-lock")).toHaveAttribute("data-os", "mac");
  await page.getByTestId("sec-os-win").click();
  await page.getByTestId("sec-key-win").click();
  await page.getByTestId("sec-key-L").click();
  await expect(page.getByTestId("sec-lock-verdict")).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("sec-lock-screen")).toHaveAttribute("data-locked", "true");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/security-lock-2-locked.png` });
  await page.getByTestId("sec-lock-next").click();
}

async function inbox(page: Page) {
  const verdict = page.getByTestId("sec-mail-verdict");
  await expect(page.getByTestId("sec-inbox")).toHaveAttribute("data-done", "false");
  await page.getByTestId("sec-mail-item-fake-portal").click();
  await expect(page.getByTestId("sec-fake-meter")).toHaveAttribute("data-found", "0");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/security-inbox-1.png` });
  // 3段の ヒント: 1 言葉 → 2 差出人の 行が 光る → 3 答えに 近い（10秒は ?fast=1 で 0.1秒）
  const ladder = page.getByTestId("hint-ladder");
  for (const n of [1, 2, 3]) {
    await expect(ladder).toHaveAttribute("data-ready", "1");
    await page.getByTestId("hint-ladder-btn").click();
    await expect(ladder).toHaveAttribute("data-level", String(n));
    if (n === 2)
      await expect(page.locator('[data-hint-target="sec-from"]')).toHaveAttribute(
        "data-hint-on",
        "1",
      );
  }
  await expect(page.getByTestId("hint-step-3")).toContainText("ゆっくり");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/security-inbox-1-hint.png` });
  // リンクに マウスを のせると 本当の 行き先が 出る。押すと「押しません」
  await page.getByTestId("sec-link").hover();
  await expect(page.getByTestId("sec-status")).toContainText("nm-portal-login.example.net");
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/security-inbox-2-hover.png` });
  await page.getByTestId("sec-link").click();
  await expect(verdict).toHaveAttribute("data-ok", "false");
  // 1回目: 怪しい メールを「本物」と する → 不正解
  await page.getByTestId("sec-safe").click();
  await expect(verdict).toHaveAttribute("data-ok", "false");
  await expect(verdict).toContainText("不正解");
  // 怪しい → 怪しく ない 所（あいさつ）を 押す → 不正解
  await page.getByTestId("sec-fake").click();
  await expect(page.getByTestId("sec-mark-left")).toContainText("3");
  await page.getByTestId("sec-part-body-0").click();
  await expect(verdict).toHaveAttribute("data-ok", "false");
  await expect(verdict).toContainText("不正解");
  await page.getByTestId("sec-part-from").click();
  // 見つけた 所に 虫めがねが ぴかっ
  await expect(page.getByTestId("sec-pika")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/security-inbox-2-pika.png` });
  await page.getByTestId("sec-part-subject").click();
  await expect(page.getByTestId("sec-found-from")).toHaveAttribute("data-found", "true");
  await expect(page.getByTestId("sec-found-urgent")).toHaveAttribute("data-found", "true");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/security-inbox-3-spot.png` });
  await page.getByTestId("sec-part-link").click();
  await expect(page.getByTestId("sec-mail-item-fake-portal")).toHaveAttribute(
    "data-verdict",
    "fake",
  );
  await expect(page.getByTestId("sec-fake-meter")).toHaveAttribute("data-found", "1");
  // 本物の メールを「怪しい」と する → 不正解。そのあと 本物に
  await page.getByTestId("sec-mail-item-hendy").click();
  await page.getByTestId("sec-fake").click();
  await expect(verdict).toHaveAttribute("data-ok", "false");
  await page.getByTestId("sec-safe").click();
  await expect(verdict).toHaveAttribute("data-ok", "true");
  // もう 1つの 怪しい メール（a0ba・zip）
  await page.getByTestId("sec-mail-item-fake-aoba").click();
  await page.getByTestId("sec-fake").click();
  for (const part of ["from", "body-2", "attach"])
    await page.getByTestId(`sec-part-${part}`).click();
  await expect(page.getByTestId("sec-found-attach")).toHaveAttribute("data-found", "true");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/security-inbox-4-aoba.png` });
  for (const id of ["aoba", "soumu"]) {
    await page.getByTestId(`sec-mail-item-${id}`).click();
    await page.getByTestId("sec-safe").click();
  }
  await expect(page.getByTestId("sec-inbox")).toHaveAttribute("data-done", "true");
  await expect(page.getByTestId("sec-fake-meter")).toHaveAttribute("data-found", "2");
  // 全部 分けたら 💡 は 消える
  await expect(page.getByTestId("hint-ladder")).toHaveCount(0);
  await expect(page.getByTestId("sec-inbox-count")).toContainText("5 ／ 5");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/security-inbox-5-done.png` });
  await page.getByTestId("sec-inbox-next").click();
}

/**
 * 怪しい メールを 見つけたら、まず ヘンディさんに 報告する（声でも 書いても よい。ここでは 書く）。
 * その あとで、NMChat で チームに 知らせる（report）。tomy さん 2026-12-15。
 */
async function tellHendy(page: Page) {
  await expect(page.getByTestId("talk-panel")).toBeVisible();
  // 書いて 答える 道が いつも ある（キーが ある 人には、声の ボタンも ならぶ）
  await expect(page.getByTestId("talk-typed-start")).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/security-tell-hendy-0.png` });
  await page.getByTestId("talk-typed-start").click();
  await expect(page.getByTestId("talk-line")).toContainText("メール");
  await page.getByTestId("talk-typed-input").fill("ヘンディさん、怪しい メールが 来ました。");
  await page.getByTestId("talk-typed-check").click();
  // ヘンディさんが「リンクは 押しましたか。」と 聞く
  await expect(page.getByTestId("talk-partner")).toContainText("リンクは");
  await page.getByTestId("talk-typed-input").fill("はい");
  await page.getByTestId("talk-typed-check").click();
  await expect(page.getByTestId("talk-retry")).toBeVisible();
  await page.getByTestId("talk-typed-input").fill("いいえ、押して いません。");
  await page.getByTestId("talk-typed-check").click();
  await expect(page.getByTestId("talk-done")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/security-tell-hendy-1.png` });
  await page.getByTestId("talk-next").click();
}

async function report(page: Page, ai: boolean) {
  const fill = async (v: Record<string, string>) => {
    for (const [id, text] of Object.entries(v))
      await page.getByTestId(`sec-input-${id}`).fill(text);
  };
  await expect(page.getByTestId("sec-report")).toHaveAttribute("data-phase", "write");
  // チームの チャンネルに 書く（ヘンディさんへの ダイレクト メッセージでは ない）
  await expect(page.getByTestId("sec-report-channel")).toContainText("general");
  await expect(page.getByTestId("sec-paste-sashidashi")).toBeDisabled();
  // 1回目: アドレスを 書きまちがえ（本物の nextmake）、した ことが 無い
  await fill({
    yobikake: "みなさん、お疲れさまです。",
    nani: "怪しい メールが 来ました。",
    sashidashi: "portal@nextmake.example",
    shita: "",
  });
  await page.getByTestId("sec-report-send").click();
  await expect(page.getByTestId("sec-report")).toHaveAttribute("data-phase", "checked");
  await expect(page.getByTestId("sec-report-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("sec-report-verdict")).toContainText("不合格");
  await expect(page.getByTestId("sec-item-sashidashi")).toHaveAttribute("data-status", "missing");
  await expect(page.getByTestId("sec-item-shita")).toHaveAttribute("data-status", "missing");
  await expect(page.getByTestId("sec-report-source")).toHaveAttribute(
    "data-source",
    ai ? "ai" : "rule",
  );
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/security-report-1-fail.png` });
  // 2回目: コピー → 貼りつけ、した ことを 書く
  await page.getByTestId("sec-copy").click();
  await fill({ sashidashi: "差出人は" });
  await page.getByTestId("sec-paste-sashidashi").click();
  await expect(page.getByTestId("sec-input-sashidashi")).toHaveValue(
    "差出人は portal@nextnake.example",
  );
  await fill({ shita: "リンクは 押して いません。" });
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/security-report-2-write.png` });
  await page.getByTestId("sec-report-send").click();
  await expect(page.getByTestId("sec-report")).toHaveAttribute("data-phase", "passed");
  await expect(page.getByTestId("sec-report-sent")).toContainText("nextnake");
  if (ai) await expect(page.getByTestId("sec-report-source")).toHaveAttribute("data-source", "ai");
  // 返事は 1.1秒 あとに 出る。CI の 遅い 機械でも 待てる ように 長めに 待つ
  await expect(page.getByTestId("sec-report-reply")).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/security-report-3-pass.png` });
  await page.getByTestId("sec-report-next").click();
}

async function password(page: Page) {
  const verdict = page.getByTestId("sec-pw-verdict");
  await expect(page.getByTestId("sec-pw")).toBeVisible();
  // 1回目: 山田さんと 同じ 作り方
  await page.getByTestId("sec-pw-input").fill("yamada0415");
  await expect(page.getByTestId("sec-pw-meter")).toHaveAttribute("data-level", "0");
  await page.getByTestId("sec-pw-show").click();
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/security-password-1-weak.png` });
  await page.getByTestId("sec-pw-submit").click();
  await expect(verdict).toHaveAttribute("data-ok", "false");
  await expect(verdict).toContainText("不合格");
  // 2回目: 強い（とても 強い）。確かめの 入力と、使い回さない チェック
  const pw = "Kumo7-Sora2#Mizu";
  await page.getByTestId("sec-pw-input").fill(pw);
  await expect(page.getByTestId("sec-pw-meter")).toHaveAttribute("data-level", "3");
  await page.getByTestId("sec-pw-again").fill(pw);
  await page.getByTestId("sec-pw-unique").check();
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/security-password-2-strong.png` });
  await page.getByTestId("sec-pw-submit").click();
  await expect(verdict).toHaveAttribute("data-ok", "true");
  // パスワードは 画面に 残さない・保存しない
  await expect(page.getByTestId("sec-pw-input")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(pw);
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  expect(stored).not.toContain(pw);
  await page.getByTestId("sec-pw-next").click();
}

async function code(page: Page) {
  await expect(page.getByTestId("sec-code")).toBeVisible();
  const value = (await page.getByTestId("sec-code-value").textContent())!.replace(/\D/g, "");
  expect(value).toMatch(/^\d{6}$/);
  const wrong = value.endsWith("0") ? `${value.slice(0, 5)}1` : `${value.slice(0, 5)}0`;
  await page.getByTestId("sec-code-input").fill(wrong);
  await page.getByTestId("sec-code-submit").click();
  await expect(page.getByTestId("sec-code-verdict")).toHaveAttribute("data-ok", "false");
  await page.getByTestId("sec-code-input").fill(value);
  await page.getByTestId("sec-code-submit").click();
  await expect(page.getByTestId("sec-code-verdict")).toHaveAttribute("data-ok", "true");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/security-code.png` });
  await page.getByTestId("sec-code-next").click();
}

async function yamada(page: Page) {
  await expect(page.getByTestId("sec-yamada")).toBeVisible();
  await expect(page.getByTestId("sec-yamada-log")).toContainText("5");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/security-yamada.png` });
  await page.getByTestId("sec-yamada-next").click();
}

async function promise(page: Page) {
  await expect(page.getByTestId("sec-promise")).toBeVisible();
  // 1回目: 2文
  await page.getByTestId("sec-input-yakusoku").fill("ロックします。パスワードも 強く します。");
  await page.getByTestId("sec-promise-send").click();
  await expect(page.getByTestId("sec-promise-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("sec-promise-fix")).toContainText("1");
  // 2回目: 今日の ことが 入って いない
  await page.getByTestId("sec-input-yakusoku").fill("がんばります。");
  await page.getByTestId("sec-promise-send").click();
  await expect(page.getByTestId("sec-promise-verdict")).toHaveAttribute("data-ok", "false");
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${SHOTS}/security-promise-1-fail.png` });
  await page.getByTestId("sec-input-yakusoku").fill("席を 立つ ときは、画面を ロックします。");
  await page.getByTestId("sec-promise-send").click();
  await expect(page.getByTestId("sec-promise-verdict")).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("sec-promise-reply")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/security-promise-2-pass.png` });
  await page.getByTestId("sec-promise-next").click();
}

type Run = {
  /** Gemini の キーを 入れる（AI の 返事は 作り物）。 */
  ai: boolean;
  /** 始める 場面（?from=）。 */
  from?: string;
  panels: string[];
  tips: string[];
  waits: string[];
  choices: number;
  /** 写真の 名前の 前に 付ける 字。 */
  tag: string;
};

/** Gemini Decision の 作り物: 聞かれた 欄を 全部「clear（よい）」と 答える。 */
async function fakeGemini(page: Page) {
  const asked: string[] = [];
  await page.route("https://generativelanguage.googleapis.com/v1beta/decisions", async (route) => {
    const body = route.request().postDataJSON() as { questions?: Record<string, unknown> };
    const ids = Object.keys(body.questions ?? {});
    asked.push(...ids);
    const answers = Object.fromEntries(
      ids.map((id) => [
        id,
        { type: "choice", choice: "clear", probabilities: { clear: 1 }, confidence: 0.9 },
      ]),
    );
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ answers }),
    });
  });
  return asked;
}

async function runStage(page: Page, run: Run) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  const key = run.ai ? "test-key-0000" : "";
  await page.evaluate((key) => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { sound: false, furigana: true, quality: "low", geminiKey: key },
        version: 1,
      }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  }, key);

  await page.goto(`/stage/security?fast=1${run.from ? `&from=${run.from}` : ""}`);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const waits: string[] = [];
  const wrongChoice = new Set<string>();
  let choices = 0;
  let whys = 0;
  // CI の 遅い 機械で かかる 時間の 2倍 ほどに する（2026-12-13。オフィスなどが 日本の 3D 素材に なって のびた。確かめる 中身は 同じ）
  const deadline = Date.now() + 23 * 60 * 1000;

  while (Date.now() < deadline) {
    // ポスターの「なぜ？」の カード（カフェ・Wi-Fi）が 開いて いたら、写真を とって とじる
    if (await page.getByTestId("why").isVisible()) {
      whys += 1;
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${SHOTS}/security-${run.tag}why-${whys}.png` });
      await page.getByTestId("why-close").click();
      await page.waitForTimeout(200);
      continue;
    }
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/security-${run.tag}preview-${p.sectionId}.png` });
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
      const key = `${p.panel.id}:${p.panel.mode ?? ""}`;
      if (panels.at(-1) !== key) panels.push(key);
      await page.waitForTimeout(500);
      if (p.panel.id === "ai") {
        await passAi(page, p.panel.mode!, `${SHOTS}/security`);
        continue;
      }
      if (key.startsWith("tsutaeru:ai-")) {
        await passAiTell(page, p.panel.mode!, `${SHOTS}/security`);
        continue;
      }
      switch (key) {
        case "certificate:": {
          await expect(page.getByTestId("certificate")).toBeVisible();
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${SHOTS}/security-${run.tag}zz-certificate.png` });
          expect(panels).toEqual(run.panels);
          expect(tips).toEqual(run.tips);
          expect(waits).toEqual(run.waits);
          expect(choices).toBe(run.choices);
          // ポスターの「なぜ？」は 押さなくても 進める
          expect(whys).toBe(0);
          // パスワードは どこにも 残らない
          const saved = await page.evaluate(() => JSON.stringify({ ...localStorage }));
          expect(saved).not.toContain("Kumo7-Sora2");
          expect(errors).toEqual([]);
          return;
        }
        case "security:lock":
          await lock(page);
          break;
        case "security:inbox":
          await inbox(page);
          break;
        case "talk:sec-hokoku":
          await tellHendy(page);
          break;
        case "security:report":
          await report(page, run.ai);
          break;
        case "security:password":
          await password(page);
          break;
        case "security:code":
          await code(page);
          break;
        case "security:yamada":
          await yamada(page);
          break;
        case "security:promise":
          await promise(page);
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
      await page.screenshot({ path: `${SHOTS}/security-${run.tag}tip-${p.tip}.png` });
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      const right = CORRECT.find(([head]) => key.startsWith(head));
      expect(right, key).toBeTruthy();
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        choices += 1;
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${SHOTS}/security-${run.tag}choice-${choices}.png` });
        // 正しい 答えが 0番目の 問題は 無い（0番目が いつも まちがい）
        expect(right![1]).not.toBe(0);
        await page.getByTestId("choice-0").click();
        await page.waitForTimeout(500);
        expect((await play(page)).verdict).toBeTruthy();
        await expect(page.getByText("不正解").first()).toBeVisible();
      } else {
        await page.getByTestId(`choice-${right![1]}`).click();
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
        await page.screenshot({ path: `${SHOTS}/security-${run.tag}stage-${p.sectionId}.png` });
      }
      // 3D の 場面（札・ロックの 画面・引き出し・山田さんの 画面・付せん・USB・ポスター）を 写真に 残す
      for (const [mark, name] of [
        ["約束は、ポスターにも", "poster"],
        ["机の 上の 札を", "sign"],
        ["ロックしました！", "locked"],
        ["机に 紙が", "paper"],
        ["机は 空っぽ", "drawer"],
        ["ロックして いません", "yamada-screen"],
        ["山田さんの パスワード", "sticky"],
        ["6けたの コード", "phone"],
        ["USB メモリです", "usb"],
        ["「なぜ？」も 押せます", "why-poster"],
      ] as const) {
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${SHOTS}/security-${run.tag}fx-${name}.png` });
        }
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (!seen.has(`wait-${w}-${p.sectionId}`)) {
        seen.add(`wait-${w}-${p.sectionId}`);
        waits.push(w);
        await page.waitForTimeout(1200);
        await page.screenshot({
          path: `${SHOTS}/security-${run.tag}wait-${p.sectionId}-${w.replace(":", "-")}.png`,
        });
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
}

const ALL_PANELS = [
  "security:lock",
  "security:inbox",
  // まず ヘンディさんに 報告 → その あと NMChat で チームに 知らせる
  "talk:sec-hokoku",
  "security:report",
  "security:password",
  "security:code",
  "ai:security-kesu",
  "security:yamada",
  "security:promise",
  "certificate:",
];

test("情報セキュリティの 研修を 最初から 最後まで 通す（キー なし）", async ({ page }) => {
  test.setTimeout(24 * 60 * 1000);
  await runStage(page, {
    ai: false,
    tag: "",
    panels: ALL_PANELS,
    tips: ["ayashii-mail", "password-tsuyoi", "kaisha-no-dougu"],
    // 4章: 席を 立つ（ヘンディさん・席・紙・引き出し）→ メール（席）→ パスワード（付せん・席）→ すぐ 報告（USB）
    waits: [
      "click:hendy",
      "click:my-desk",
      "click:sec-paper",
      "click:sec-drawer",
      "click:my-desk",
      "click:sec-sticky",
      "click:my-desk",
      "click:sec-usb",
    ],
    choices: CORRECT.length,
  });
});

test("キーを 入れると 報告と 約束を AI も 見る（2章から）", async ({ page }) => {
  test.setTimeout(24 * 60 * 1000);
  const asked = await fakeGemini(page);
  await runStage(page, {
    ai: true,
    from: "s02-mail",
    tag: "ai-",
    panels: ALL_PANELS.slice(1),
    tips: ["ayashii-mail", "password-tsuyoi", "kaisha-no-dougu"],
    waits: ["click:my-desk", "click:sec-sticky", "click:my-desk", "click:sec-usb"],
    choices: CORRECT.length - 1,
  });
  // 報告の 欄と 約束の 欄を AI に 聞いた
  expect(asked).toContain("yakusoku");
  expect(asked.length).toBeGreaterThan(2);
});
