import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { micReady, passAi, passAiTell, passListening, passWordPreview, tapMic } from "./helpers";

/**
 * 第2週の ケース「はじめての チケット」（docs/design/20_はじめてのチケット.md）を 最初から 最後まで 通す。
 * 朝礼（1回目は 週末の 話 → 今日 する 仕事を 言う）→ チケット #31 を 読んで 3つを 書く（1回目は 欄を まちがえる・3段の ヒント）→
 * 確かめずに 始める（ちがう 画面を 直す）→ ヘンディさんに 確かめる → チケットに 書く（1回目は 足りない）→
 * 画面と 正しい 結果を くらべる・電卓で 試す → 別の バグ（1回目は 自分で 直す・2回目は 何も しない → すぐ 言う）→
 * 見た ことと 考えた ことを 分ける・書く（1回目は 考えが まざる）→ いらない 行を 消す → レビュー（1回目は 何も 言わない）→ 修了証。
 * 声の 会話は、キーが ある 人 = にせの 声 / キーが 無い 人 = 書いて 伝える の 両方を 見る。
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
  hintLevel?: number;
};

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, arg?: string) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: string) => void> }).__quest[f!]?.(a),
    [fn, arg] as const,
  );

/** 選ぶ 問題（問いの 一部 → 正解の 文の 一部）。正解の 前に、ほかの 答えを 全部 1回ずつ 押す。 */
const RIGHT: [string, string][] = [
  ["朝礼で", "分かりやすく 言う"],
  ["次に、何を", "確かめる"],
  ["チケットに ない", "すぐ ヘンディさん"],
  ["レビューの 返事", "直します"],
];

async function setup(page: Page) {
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
}

async function shot(page: Page, name: string) {
  await page.waitForTimeout(350);
  await page.screenshot({ path: `${SHOTS}/ticket-${name}.png` });
}

const fb = (page: Page) => page.getByTestId("tkt-fb");
const next = (page: Page) => page.getByTestId("tkt-next").click();

/** チケットから 3つを 書く（1回目: 何を と いつまで を 入れちがえる → 3段の ヒント → 合格）。 */
async function yomu(page: Page) {
  await expect(page.getByTestId("tkt-issue")).toContainText("合計");
  await expect(page.getByTestId("tkt-check")).toBeDisabled();
  await shot(page, "yomu-0");
  // 言葉の 助け（点線の 言葉を 押すと 意味が 出る）
  await page.getByTestId("tkt-issue-body").locator('[data-word="gokei"]').first().click();
  await expect(page.getByTestId("word-card")).toBeVisible();
  await shot(page, "yomu-1-word");
  await quest(page, "closeWord");
  await expect(page.getByTestId("word-card")).toHaveCount(0);
  await page.getByTestId("tkt-input-nani").fill("金曜日");
  await page.getByTestId("tkt-input-doko").fill("注文の 画面です。");
  await page.getByTestId("tkt-input-itsu").fill("合計");
  await page.getByTestId("tkt-check").click();
  await expect(fb(page)).toHaveAttribute("data-ok", "0");
  await expect(fb(page)).toContainText("不合格");
  await expect(page.getByTestId("tkt-mark-nani")).toHaveText("✕");
  await expect(page.getByTestId("tkt-mark-doko")).toHaveText("✓");
  await expect(page.getByTestId("tkt-mark-itsu")).toHaveText("✕");
  await shot(page, "yomu-2-wrong");
  // 3段の ヒント（1 ことば → 2 チケットの 文が 光る → 3 文の 形）
  const ladder = page.getByTestId("hint-ladder");
  const btn = page.getByTestId("hint-ladder-btn");
  await btn.click();
  await expect(ladder).toHaveAttribute("data-level", "1");
  await expect(page.getByTestId("hint-word-gokei")).toBeVisible();
  await expect(ladder).toHaveAttribute("data-ready", "1");
  await btn.click();
  await expect(page.locator('[data-hint-on="1"]')).toHaveCount(1);
  await expect(ladder).toHaveAttribute("data-ready", "1");
  await btn.click();
  await expect(page.getByTestId("hint-step-3")).toContainText("までに");
  await shot(page, "yomu-3-hint");
  await page.getByTestId("tkt-input-nani").fill("合計の 金額を 直します。");
  await page.getByTestId("tkt-input-itsu").fill("金曜日まで です。");
  await page.getByTestId("tkt-check").click();
  await expect(fb(page)).toHaveAttribute("data-ok", "1");
  await expect(page.getByTestId("tkt-ready")).toBeVisible();
  await shot(page, "yomu-4-ok");
  await next(page);
}

/** 画面と 正しい 結果を くらべる（1回目: 消費税の 行）→ 電卓（正しい 計算 → 足し算 → 2回 かける）。 */
async function genin(page: Page) {
  await shot(page, "genin-0");
  await page.getByTestId("tkt-spot-zei").click();
  await expect(fb(page)).toHaveAttribute("data-ok", "0");
  await shot(page, "genin-1-row-wrong");
  await page.getByTestId("tkt-spot-gokei").click();
  await expect(page.getByTestId("tkt-calc")).toBeVisible();
  await expect(page.getByTestId("tkt-ask")).toContainText("電卓");
  await shot(page, "genin-2-calc");
  const display = page.getByTestId("tkt-calc-display");
  await page.getByTestId("tkt-calc-once").click();
  await expect(display).toHaveAttribute("data-value", "1100", { timeout: 30000 });
  await expect(fb(page).last()).toContainText("1,100円");
  await expect(page.getByTestId("tkt-next")).toHaveCount(0);
  await shot(page, "genin-3-calc-wrong");
  await page.getByTestId("tkt-calc-plus").click();
  await expect(display).toHaveAttribute("data-value", "1200", { timeout: 30000 });
  await page.getByTestId("tkt-calc-twice").click();
  await expect(display).toHaveAttribute("data-value", "1210", { timeout: 30000 });
  await expect(fb(page).last()).toContainText("2回");
  await shot(page, "genin-4-ok");
  await next(page);
}

/** 別の バグ（1回目: 合計の 行 → ✕。次に ボタン）。 */
async function betsu(page: Page) {
  await shot(page, "betsu-0");
  await page.getByTestId("tkt-spot-gokei").click();
  await expect(fb(page)).toHaveAttribute("data-ok", "0");
  await page.getByTestId("tkt-spot-order").click();
  await expect(page.getByTestId("tkt-betsu-found")).toContainText("するる");
  await expect(page.getByTestId("tkt-betsu-note")).toContainText("#31");
  await shot(page, "betsu-1-found");
  await next(page);
}

async function kekka(page: Page, id: string) {
  await expect(page.getByTestId(`tkt-kekka-${id}`)).toBeVisible();
  await expect(page.getByTestId("tkt-kekka-result")).toContainText("✕");
  await shot(page, `kekka-${id}`);
  await next(page);
}

/** 札を 分ける（1回目: 「思います」の 札を 見た ことに 入れる）。 */
async function wakeru(page: Page) {
  await shot(page, "wakeru-0");
  for (const kind of ["mita", "mita", "mita", "kangaeta"])
    await page.getByTestId(`tkt-box-${kind}`).click();
  await page.getByTestId("tkt-check").click();
  await expect(fb(page)).toHaveAttribute("data-ok", "0");
  await expect(page.getByTestId("tkt-placed-c2")).toHaveAttribute("data-ok", "0");
  await shot(page, "wakeru-1-wrong");
  await page.getByTestId("tkt-placed-c2").click();
  await page.getByTestId("tkt-box-kangaeta").click();
  await page.getByTestId("tkt-check").click();
  await expect(fb(page)).toHaveAttribute("data-ok", "1");
  await shot(page, "wakeru-2-ok");
  await next(page);
}

/** 伝える 文を 書く（1回目: 見た ことに「思います」が まざる・考えた ことに 原因が 無い）。 */
async function tsutaeru(page: Page) {
  await shot(page, "tsutaeru-0");
  await page
    .getByTestId("tkt-input-mita")
    .fill("合計が 1,210円です。正しくは 1,100円だと 思います。");
  await page.getByTestId("tkt-input-kangaeta").fill("バグだと 思います。");
  await page.getByTestId("tkt-check").click();
  await expect(fb(page)).toHaveAttribute("data-ok", "0");
  await expect(page.getByTestId("tkt-mark-mita")).toHaveText("✕");
  await expect(page.getByTestId("tkt-mark-kangaeta")).toHaveText("✕");
  await shot(page, "tsutaeru-1-wrong");
  await page
    .getByTestId("tkt-input-mita")
    .fill("合計が 1,210円に なります。正しくは 1,100円です。");
  await page.getByTestId("tkt-input-kangaeta").fill("消費税を 2回 計算して いると 思います。");
  await page.getByTestId("tkt-check").click();
  await expect(fb(page)).toHaveAttribute("data-ok", "1");
  await expect(page.getByTestId("tkt-reply")).toBeVisible();
  await shot(page, "tsutaeru-2-ok");
  await next(page);
}

/** いらない 行を 消す（1回目: return の 行）。テストが 赤から 緑へ、画面の 合計が 1,100円に。 */
async function naosu(page: Page) {
  await expect(page.getByTestId("tkt-test")).toHaveAttribute("data-pass", "0");
  await shot(page, "naosu-0");
  await page.getByTestId("tkt-line-16").click();
  await expect(fb(page)).toHaveAttribute("data-ok", "0");
  await shot(page, "naosu-1-wrong");
  await page.getByTestId("tkt-line-15").click();
  await expect(page.getByTestId("tkt-test")).toHaveAttribute("data-pass", "1");
  await expect(page.getByTestId("tkt-shop-gokei")).toContainText("1,100");
  await expect(page.getByTestId("tkt-line-15")).toHaveAttribute("data-sign", "-");
  await shot(page, "naosu-2-ok");
  await next(page);
}

/** レビューの コメント 2つを 読む（押すと 行が 光る。2つ 読むまで 進めない）。 */
async function review(page: Page) {
  await expect(page.getByTestId("tkt-review")).toContainText("Changes requested");
  await shot(page, "review-0");
  await page.getByTestId("tkt-comment-teisu").click();
  await expect(page.getByTestId("tkt-next")).toHaveCount(0);
  await shot(page, "review-1-line");
  await page.getByTestId("tkt-comment-test").click();
  await shot(page, "review-2-done");
  await next(page);
}

/** チケットに 書いて 残す（1回目は 足りない）。 */
async function tickets(page: Page) {
  await shot(page, "issue-0");
  await page.getByTestId("ticket-row-31").click();
  await page.getByTestId("ticket-input").fill("分かりました。");
  await page.getByTestId("ticket-send").click();
  await expect(page.getByTestId("ticket-miss")).toBeVisible();
  await shot(page, "issue-1-miss");
  await page.getByTestId("ticket-input").fill("画面は「注文の 確認」です。金曜日まで です。");
  await page.getByTestId("ticket-send").click();
  await expect(page.getByTestId("ticket-done")).toBeVisible();
  await shot(page, "issue-2-ok");
  await page.getByTestId("ticket-done").click();
  // ヘンディさんの コメントが 付いた 知らせが、メニューの NMChat に 出る（見たら 消える）
  await page.getByTestId("hud-menu").click();
  await expect(page.getByTestId("menu-nmchat-badge")).toBeVisible();
  await page.getByTestId("menu-nmchat").click();
  await expect(page.getByTestId("nmchat-issue-notice")).toContainText("コメント");
  await shot(page, "issue-3-notice");
  await page.getByTestId("nmchat-issue-notice-read").click();
  await expect(page.getByTestId("nmchat-issue-notice")).toHaveCount(0);
  await page.getByTestId("nmchat-close").click();
  await page.getByTestId("menu-close").click();
}

/**
 * 声の 会話（キーが ある 人 = にせの 声）。マイクは「押して 話す → もう一度 押して 終わる」。
 * 重い 機械では 押した 1回が 効かない ことが あるので、話して いる 状態（ボタンが 点めつ）を 見てから 終わりを 押す。
 */
async function talkVoice(page: Page, mode: string) {
  await expect(page.getByTestId("talk-start")).toBeVisible();
  await page.getByTestId("talk-start").click();
  const mic = page.getByTestId("talk-mic");
  const talking = async () =>
    ((await mic.getAttribute("class", { timeout: 1000 }).catch(() => "")) ?? "").includes(
      "animate-pulse",
    );
  for (let i = 0; i < 40; i += 1) {
    await page.waitForTimeout(500);
    if (await page.getByTestId("talk-next").isVisible()) break;
    if (!(await micReady(mic))) continue;
    if (!(await talking())) {
      await tapMic(mic);
      await expect
        .poll(talking, { timeout: 4000 })
        .toBe(true)
        .catch(() => undefined);
      if (!(await talking())) continue;
    }
    await page.waitForTimeout(200);
    await tapMic(mic);
    await page.waitForTimeout(900);
    await shot(page, `talk-${mode}-${i}`);
  }
  await expect(page.getByTestId("talk-next")).toBeVisible();
  await shot(page, `talk-${mode}-done`);
  await page.getByTestId("talk-next").click();
}

/** 書いて 伝える（キーが 無い 人。1回目は 足りない 文）。 */
const WRITE: Record<string, [string, string]> = {
  "ticket-chorei": ["チケットです", "今日は 注文の 画面の バグを 直します。"],
  "ticket-kakunin": ["合計を 直します。", "合計の 金額を 直します。金曜日まで で いいですか。"],
  "ticket-betsu": ["すみません", "ボタンの 字の まちがいを 見つけました。"],
  "ticket-rei": ["はい", "ありがとう ございます。直します。"],
};
async function talkWrite(page: Page, mode: string) {
  const [miss, ok] = WRITE[mode]!;
  await expect(page.getByTestId("talk-write")).toBeVisible();
  await page.getByTestId("talk-write-input").fill(miss);
  await page.getByTestId("talk-write-check").click();
  await expect(page.getByTestId("talk-write-retry")).toBeVisible();
  await shot(page, `write-${mode}-miss`);
  await page.getByTestId("talk-write-input").fill(ok);
  await page.getByTestId("talk-write-check").click();
  await expect(page.getByTestId("talk-write-ok")).toBeVisible();
  await shot(page, `write-${mode}-ok`);
  await page.getByTestId("talk-write-next").click();
}

async function run(page: Page, voice: boolean, from?: string) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page);
  await page.goto(`/stage/ticket?fast=1${from ? `&from=${from}` : ""}`);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  if (voice)
    await page.evaluate(() => {
      (window as unknown as { __fakeLive: unknown }).__fakeLive = {
        // 朝礼は 1回目に 足りない 答え（もう一度 言う）
        answers: [
          "チケットです",
          "今日は 注文の 画面の バグを 直します",
          "合計の 金額を 直します 金曜日まで で いいですか",
          "ボタンの 字の まちがいを 見つけました",
          "ありがとう ございます 直します",
        ],
        reply: "はい",
      };
    });

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const tried = new Map<string, number>();
  const verdicts: string[] = [];
  const deadline = Date.now() + 25 * 60 * 1000;
  const prefix = voice ? "voice" : "write";

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await shot(page, `${prefix}-preview-${p.sectionId}`);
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
      await page.waitForTimeout(400);
      if (p.panel.id === "ai") {
        await passAi(page, p.panel.mode!, `${SHOTS}/ticket-${prefix}`);
        continue;
      }
      if (key.startsWith("tsutaeru:ai-")) {
        await passAiTell(page, p.panel.mode!, `${SHOTS}/ticket-${prefix}`);
        continue;
      }
      if (p.panel.id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await shot(page, `${prefix}-zz-certificate`);
        expect(errors).toEqual([]);
        return { panels, tips, verdicts, seen };
      }
      if (p.panel.id === "ticket") {
        const m = p.panel.mode ?? "";
        await expect(page.getByTestId("tkt")).toHaveAttribute("data-mode", m);
        if (m === "yomu") await yomu(page);
        else if (m === "genin") await genin(page);
        else if (m === "betsu") await betsu(page);
        else if (m === "wakeru") await wakeru(page);
        else if (m === "tsutaeru") await tsutaeru(page);
        else if (m === "naosu") await naosu(page);
        else if (m === "review") await review(page);
        else if (m.startsWith("kekka-")) await kekka(page, m.slice(6));
        else throw new Error(`知らない チケットの 画面: ${m}`);
        continue;
      }
      if (p.panel.id === "tickets") {
        await tickets(page);
        continue;
      }
      if (p.panel.id === "talk") {
        if (voice) await talkVoice(page, p.panel.mode ?? "");
        else await talkWrite(page, p.panel.mode ?? "");
        continue;
      }
      throw new Error(`知らない 画面: ${key}`);
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await shot(page, `tip-${p.tip}`);
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      const right = RIGHT.find(([q]) => key.includes(q))?.[1];
      if (!right) throw new Error(`知らない 問い: ${key}`);
      const k = p.choice.options.findIndex((o) => o.includes(right));
      expect(k).toBeGreaterThanOrEqual(0);
      // まちがいの 選択肢を 1つずつ 全部 押してから、正解を 押す
      const wrong = p.choice.options.map((_, i) => i).filter((i) => i !== k);
      const n = tried.get(key) ?? 0;
      tried.set(key, n + 1);
      if (n < wrong.length) {
        if (n === 0) await shot(page, `${prefix}-choice-${tried.size}`);
        await page.getByTestId(`choice-${wrong[n]}`).click();
      } else {
        await page.getByTestId(`choice-${k}`).click();
      }
      await page.waitForTimeout(300);
      continue;
    }
    if (p.verdict || p.line) {
      if (p.verdict && verdicts.at(-1) !== p.verdict.text) {
        verdicts.push(p.verdict.text);
        if (!p.verdict.ok) await shot(page, `${prefix}-verdict-${verdicts.length}`);
      }
      if (p.line?.text.includes("%"))
        await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1200);
        await shot(page, `${prefix}-stage-${p.sectionId}`);
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (!seen.has(`wait-${w}-${p.sectionId}`)) {
        seen.add(`wait-${w}-${p.sectionId}`);
        await page.waitForTimeout(900);
        await shot(page, `${prefix}-wait-${p.sectionId}-${w.replace(":", "-")}`);
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
}

test("はじめての チケットを 最初から 最後まで 通す（キーが ある 人: 声で 言う）", async ({
  page,
}) => {
  test.setTimeout(26 * 60 * 1000);
  const r = await run(page, true);
  expect(r.panels).toEqual([
    "talk:ticket-chorei",
    "ticket:yomu",
    "ticket:kekka-machigai",
    "talk:ticket-kakunin",
    "tickets:ticket",
    "ticket:genin",
    "ticket:betsu",
    "ticket:kekka-jibun",
    "ticket:kekka-nanimo",
    "talk:ticket-betsu",
    "ticket:wakeru",
    "ticket:tsutaeru",
    "ticket:naosu",
    "ticket:review",
    "talk:ticket-rei",
    "ai:ticket-naosu",
    "tsutaeru:ai-ticket",
    "certificate:",
  ]);
  expect(r.tips).toEqual(["chorei", "ticket-tashikameru", "ticket-sugu", "shiteki"]);
  // まちがいの 選択肢は 6つ（朝礼 1・確かめる 1・別の バグ 2・レビュー 2）。どれも はっきりした 判定が 出る
  const ng = r.verdicts.filter((v) => v.startsWith("不正解") || v.startsWith("長いです"));
  expect(ng.length).toBe(6);
  expect([...r.seen].filter((s) => s.startsWith("sec-")).length).toBe(7);
});

test("キーが 無い 人は、書いて 伝える（確かめる 場面から 最後まで）", async ({ page }) => {
  test.setTimeout(20 * 60 * 1000);
  const r = await run(page, false, "t03-tashikameru");
  expect(r.panels.filter((p) => p.startsWith("talk:"))).toEqual([
    "talk:ticket-kakunin",
    "talk:ticket-betsu",
    "talk:ticket-rei",
  ]);
  expect(r.panels.at(-1)).toBe("certificate:");
});

test("キーが 無い 人の 朝礼（1文を 書く）", async ({ page }) => {
  test.setTimeout(10 * 60 * 1000);
  await setup(page);
  await page.goto("/stage/ticket?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  const deadline = Date.now() + 8 * 60 * 1000;
  let longTried = false;
  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) await passWordPreview(page);
    else if (p.panel?.id === "listening-lines") await passListening(page, p.panel.mode!);
    else if (p.panel?.id === "talk") {
      await talkWrite(page, "ticket-chorei");
      return;
    } else if (p.tip) await page.getByTestId("tip-close").click();
    else if (p.choice) {
      await page.getByTestId(`choice-${longTried ? 1 : 0}`).click();
      longTried = true;
    } else if (p.verdict || p.line) await quest(page, "advance");
    else if (p.waitingFor) await quest(page, "emit", p.waitingFor);
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
});
