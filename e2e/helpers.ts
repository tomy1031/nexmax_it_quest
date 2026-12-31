import { expect, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

/**
 * 押す・写真を とる などの 1回の 待ち時間（page.setDefaultTimeout に 渡す）。テストごとに 決めない。
 * 20秒に して いた 見積もりの テストが、CI の 遅い 機械で 写真 1枚に 間に合わず 落ちた（2026-12-23）。
 */
export const STEP_TIMEOUT = 60_000;

/**
 * 画面の はばを かえて、描き直しが 落ち着くまでの 待ち時間（toPass・poll に 渡す）。
 * 5秒・8秒に して いた 2本が、1.7倍 遅い 機械で 測り直す 前に 切れて 落ちた（2026-12-31）。
 */
export const SETTLE_TIMEOUT = 30_000;

/**
 * ステージを 最初から 最後まで 通す テストの、進める 時間。テストごとに ぎりぎりの 数を 決めない。
 * GitHub の 機械は 日に よって 1.25倍ほど 遅い。16分で 通る 見積もりの テストが、19分で 切れて 2回 落ちた（2026-12-24）。
 * もっと 遅い 日は 1.7倍ほど かかり、8分で 切れる 現地調査も 落ちた（2026-12-31）。これで 足りない 長い テストは、のばさずに 2つに 分ける。
 */
export const STAGE_TIME = 30 * 60 * 1000;
/** 上の テスト 全体の 持ち時間（進めた あとの 確かめの 分を 足す）。test.setTimeout に 渡す。 */
export const STAGE_TEST_TIMEOUT = STAGE_TIME + 2 * 60 * 1000;

/**
 * 声の 会話の マイクが 押せるか（見えて いて、押せる 状態）。
 * isVisible の すぐ あとに マイクが 消える（会話が おわる）と、isEnabled は テストの 持ち時間いっぱい 待って しまう。
 * 重い 機械で 9分 止まった ので、待つのは 少しだけに する（消えたら false）。
 */
export async function micReady(mic: Locator): Promise<boolean> {
  if (!(await mic.isVisible())) return false;
  return mic.isEnabled({ timeout: 1000 }).catch(() => false);
}

/**
 * マイクの ボタンを 押す。会話が 終わった しゅんかんに ボタンが 消える ことが あり、
 * ふつうの click() だと テストの 持ち時間が 切れるまで 待ち つづけて しまう
 * （2026-12-11 の CI で 飲み会の 上級が これで 26分 止まった）。少しだけ 待って、消えたら あきらめる。
 */
export async function tapMic(mic: Locator): Promise<void> {
  await mic.click({ timeout: 5000 }).catch(() => undefined);
}

/**
 * 食べ物ずかんの 全部の 数（content/foods.json の 料理の 数）。
 * 料理を 足す たびに テストの 数を 直さなくて よい ように、データから 数える。
 */
export const FOOD_TOTAL: number = (
  JSON.parse(readFileSync(new URL("../content/foods.json", import.meta.url), "utf8")) as {
    foods: unknown[];
  }
).foods.length;

/**
 * ステージを 開いて、台本（window.__quest）が できるまで 待つ。
 * CI が 重いと、ログインの 確かめが アプリの 決まりの 8秒を こえ、タイトルに「ログインの サーバーに
 * つながりません」が 出て 止まる ことが ある（2026-12-16 の CI で チャットの 質問が 2回 続けて これで 止まった）。
 * そのときは 学生と 同じく「もう一度 ためす」を 押して、もう一度 開く。
 */
export async function openStage(page: Page, url: string, tries = 3): Promise<void> {
  for (let i = 0; i < tries; i += 1) {
    await page.goto(url);
    const refresh = page.getByTestId("title-login-refresh");
    const opened = await Promise.race([
      page
        .waitForFunction(
          () => Boolean((window as unknown as { __quest?: unknown }).__quest),
          null,
          {
            timeout: 120_000,
          },
        )
        .then(() => true),
      refresh.waitFor({ state: "visible", timeout: 120_000 }).then(() => false),
    ]).catch(() => false);
    if (opened) return;
    if (await refresh.isVisible()) await refresh.click();
  }
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
}

/**
 * 「この 場面の ことば」画面（WordPreview）で、未回答の単語をすべて回答して「はじめる」を押す。
 * 2026-12-21 レビュー #6 で全語に「知ってる／知らない」を選ぶまで「はじめる」が押せなくなった。
 */
export async function passWordPreview(page: Page): Promise<void> {
  const go = page.getByTestId("word-preview-go");
  // CI では 3D の 読みこみ中に 画面が 20秒を こえて 止まる ことが あるので、長めに 待つ
  await go.waitFor({ state: "visible", timeout: 60_000 });
  if (!(await go.isEnabled().catch(() => false))) {
    const cards = page.locator('[data-testid^="word-preview-card-"]');
    const count = await cards.count();
    for (let i = 0; i < count; i += 1) {
      const card = cards.nth(i);
      const id = (await card.getAttribute("data-testid"))?.replace("word-preview-card-", "");
      if (id && (await page.getByTestId(`word-preview-status-${id}`).count()) > 0) continue;
      await card.click({ timeout: 60_000 });
      await page.getByTestId("word-card-know").click({ timeout: 60_000 });
      await page
        .getByTestId("word-card")
        .waitFor({ state: "detached", timeout: 5000 })
        .catch(() => {});
    }
  }
  await go.click({ timeout: 60_000 });
}

/**
 * 地球儀（エリア選択）からエリアへ入る。
 * 2026-12-21 レビュー #1 で 1回目のクリック＝エリア選択＆説明展開、2回目のクリック＝エリアに入る 2段階になった。
 */
export async function enterPlanetArea(page: Page, areaId: string): Promise<void> {
  const tab = page.getByTestId(`area-tab-${areaId}`);
  await tab.click();
  const inArea = await page
    .getByTestId("stage-select-screen")
    .isVisible()
    .catch(() => false);
  if (!inArea) {
    await tab.click();
  }
}

interface ListeningData {
  script: { text: string }[];
  lines: { questions: { line: number }[]; actions: unknown[] };
}

/** 聞く 練習の 教材（content/listenings/<id>.json）。 */
export const listeningData = (id: string): ListeningData =>
  JSON.parse(
    readFileSync(new URL(`../content/listenings/${id}.json`, import.meta.url), "utf8"),
  ) as ListeningData;

export interface ListeningOptions {
  /** 写真の 置き場所と 名前の 頭。 */
  shots?: string;
  /** 50％を こえた ところで 問題へ 進む（無ければ 100％まで 打つ）。 */
  half?: boolean;
  /** わざと まちがえる 問題・行動（0 から）。 */
  wrong?: number;
  wrongAction?: number;
}

/**
 * 全体を 聞いて うめる 練習（panel「listening-lines」。docs/design/16_社長の話.md §12）を 最初から 最後まで 通す。
 * 声は にせ（window.__fakeLive）。打つ 前は 問題へ 進めない ことも 見る（選ぶだけで 進める 練習に しない）。
 */
export async function passListening(
  page: Page,
  id: string,
  o: ListeningOptions = {},
): Promise<void> {
  const data = listeningData(id);
  const shot = async (name: string) => {
    if (!o.shots) return;
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${o.shots}-${name}.png` });
  };
  // 声の にせは この 練習の 間だけ（「キーが 無い 人」の テストの 道を 変えない ように、おわったら 外す）
  const added = await page.evaluate(() => {
    const w = window as unknown as { __fakeLive?: unknown };
    if (w.__fakeLive) return false;
    w.__fakeLive = { answers: [] };
    return true;
  });
  await page.getByTestId("lines-intro").waitFor();
  await shot("listen-0-intro");
  await page.getByTestId("lines-start").click();
  await page.getByTestId("lines-stage-hear").waitFor();
  const toQuestions = page.getByTestId("lines-to-questions");
  if (await toQuestions.isEnabled()) throw new Error(`${id}: 打つ 前に 問題へ 進める`);
  if ((await page.getByTestId("lines-line-0").count()) > 0)
    throw new Error(`${id}: 全体を 聞く 前に 文ごとに 聞ける`);
  const send = async (text: string) => {
    await page.getByTestId("lines-input").fill(text);
    await page.getByTestId("lines-submit").click();
    await page.waitForTimeout(80);
  };
  await send("ぬぬぬ");
  await page.locator('[data-testid=lines-result] [data-kind="miss"]').waitFor();
  await shot("listen-1-hear");
  for (const { text } of data.script) {
    if (o.half && (await toQuestions.isEnabled())) break;
    await send(text);
  }
  if (!o.half)
    await page
      .locator('[data-testid=lines-percent][data-value="100"]')
      .waitFor({ timeout: 10_000 });
  await page.getByTestId("lines-line-0").waitFor();
  await shot("listen-2-open");
  await toQuestions.click();
  for (let i = 0; i < data.lines.questions.length; i += 1) {
    await page.locator(`[data-testid=lines-stage-question][data-at="${i}"]`).waitFor();
    if (i === 0) await shot("listen-3-question");
    const right = o.wrong !== i;
    await page
      .locator(`[data-testid^=lines-picture-]${right ? "[data-correct]" : ":not([data-correct])"}`)
      .first()
      .click();
    await page.getByTestId(right ? "work-ok" : "work-ng").waitFor();
    // 答えの ある 文を 見せて、もう 一度 聞ける
    await page.getByTestId("lines-answer-text").waitFor();
    if (i === 0) await page.getByTestId("lines-hear-answer").click();
    await shot(`listen-4-answer-${i}`);
    await page.getByTestId("lines-next").click();
  }
  for (let i = 0; i < data.lines.actions.length; i += 1) {
    await page.locator(`[data-testid=lines-stage-action][data-at="${i}"]`).waitFor();
    const right = o.wrongAction !== i;
    await page
      .locator(
        `button[data-testid^=lines-action-]${right ? "[data-correct]" : ":not([data-correct])"}`,
      )
      .first()
      .click();
    await page.getByTestId(right ? "work-ok" : "work-ng").waitFor();
    await shot(`listen-5-action-${i}`);
    await page.getByTestId("lines-next").click();
  }
  await page.getByTestId("lines-finish").waitFor();
  await shot("listen-6-finish");
  if (added)
    await page.evaluate(() => {
      delete (window as unknown as { __fakeLive?: unknown }).__fakeLive;
    });
  await page.getByTestId("lines-finish-close").click();
  await page.getByTestId("lines-finish").waitFor({ state: "detached" });
}

interface KashiData {
  id: string;
  model: string;
  koma: { page: number };
  after?: unknown[];
}
/** 先輩が 貸して くれる まんが（content/manga-kashi.json）。 */
export const kashiData = (id: string): KashiData =>
  (
    JSON.parse(readFileSync(new URL("../content/manga-kashi.json", import.meta.url), "utf8")) as {
      items: KashiData[];
    }
  ).items.find((x) => x.id === id)!;

/** 貸して もらった まんがを、つぎの 画面に 変わるまで「つぎ」で 読む。 */
export async function readLent(page: Page, step: "read" | "after", shots?: string): Promise<void> {
  const kashi = page.locator(`[data-testid=manga-kashi][data-step=${step}]`);
  await page.getByTestId("manga-next").waitFor();
  // 本が 開く 動きの 間は 押さない
  await page.getByTestId("book-open").waitFor({ state: "detached" });
  if (step === "read") await page.getByTestId("manga-start").click();
  for (let i = 0; i < 80; i += 1) {
    if (shots) {
      await page.waitForTimeout(1300);
      await page.screenshot({ path: `${shots}-${step}-${String(i).padStart(2, "0")}.png` });
    }
    // さいごの 1回で まんがの 画面が 消える ので、消えたら あきらめる
    await page
      .getByTestId("manga-next")
      .click({ timeout: 5000 })
      .catch(() => undefined);
    await page.waitForTimeout(120);
    if ((await kashi.count()) === 0) return;
  }
  throw new Error("まんがが 終わらない");
}

/**
 * 先輩が 貸して くれる まんが（台本の panel "manga"。docs/design/24_レクチャーの時間.md §10）を 通す:
 * 読む → コマの 言葉を 書く（answer が 無ければ 見本の 文）→ くらべる → つづきを 読む。
 */
export async function passManga(
  page: Page,
  id: string,
  o: { answer?: string; shots?: string } = {},
): Promise<void> {
  const item = kashiData(id);
  const shot = async (name: string) => {
    if (!o.shots) return;
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${o.shots}-${name}.png` });
  };
  await page.locator(`[data-testid=manga-kashi][data-item=${id}]`).waitFor();
  await readLent(page, "read", o.shots);
  await page.getByTestId("koma-write").waitFor();
  await shot("write-0");
  // 書くまで 先へ 進めない（読むだけ・選ぶだけで 終わらせない）
  if (await page.getByTestId("koma-send").isEnabled()) throw new Error(`${id}: 書く 前に 送れる`);
  const answer = o.answer ?? item.model;
  await page.getByTestId("koma-input").fill(answer);
  await shot("write-1");
  await page.getByTestId("koma-send").click();
  await page.locator("[data-testid=koma-compare][data-own='1']").waitFor();
  await shot("compare");
  await page.getByTestId("koma-next").click();
  if (item.after?.length) await readLent(page, "after", o.shots);
  await page.getByTestId("manga-kashi").waitFor({ state: "detached" });
}

/** 日付と 時間の 札（台本の time-card）が 出て いたら 閉じる。閉じたら true。 */
export async function passTimeCardIfShown(page: Page): Promise<boolean> {
  const card = page.getByTestId("time-card-next");
  if (!(await card.isVisible())) return false;
  await expect(card).toBeEnabled({ timeout: 15_000 });
  await card.click();
  await expect(card).toBeHidden();
  return true;
}

interface AiData {
  id: string;
  hide?: { lines: { id?: string; secret?: boolean }[][] };
  ask: { fields: { id: string }[]; model: string[] };
  answer: {
    kurabe?: { lines: { no: number; wrong?: { model: string } }[] };
  };
}
const AI_DATA = (
  JSON.parse(readFileSync(new URL("../content/ai-shigoto.json", import.meta.url), "utf8")) as {
    tasks: AiData[];
  }
).tasks;

/**
 * 会社の AIと 働く 画面（台本の panel "ai"。docs/design/31_AIと働く.md）を 通す:
 * 消す → 頼む → まちがいの 行を 見つけて 直す。まちがえた ときに 進めない ことも 見る。
 */
export async function passAi(page: Page, id: string, shots?: string): Promise<void> {
  const task = AI_DATA.find((x) => x.id === id)!;
  const shot = async (name: string) => {
    if (!shots) return;
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${shots}-${name}.png` });
  };
  const panel = page.getByTestId("ai");
  await expect(panel).toHaveAttribute("data-mode", id);
  if (task.hide) {
    const parts = task.hide.lines.flat().filter((p) => p.id);
    await shot("ai-hide-0");
    await page.getByTestId(`ai-hide-${parts.find((p) => !p.secret)!.id}`).click();
    await expect(page.getByTestId("ai-note")).toHaveAttribute("data-ok", "0");
    for (const p of parts.filter((x) => x.secret)) {
      await expect(page.getByTestId("ai-next")).toHaveCount(0);
      await page.getByTestId(`ai-hide-${p.id}`).click();
      await expect(page.getByTestId(`ai-hide-${p.id}`)).toHaveAttribute("data-gone", "1");
    }
    await shot("ai-hide-1");
    await page.getByTestId("ai-next").click();
  }
  // 頼む: 足りない 文では 頼めない
  await expect(panel).toHaveAttribute("data-step", "ask");
  await page.getByTestId(`tsutaeru-input-${task.ask.fields[0]!.id}`).fill("お願いします。");
  await page.getByTestId("tsutaeru-send").click();
  await expect(page.getByTestId("tsutaeru-verdict")).toHaveAttribute("data-ok", "false");
  for (const [i, f] of task.ask.fields.entries())
    await page.getByTestId(`tsutaeru-input-${f.id}`).fill(task.ask.model[i]!);
  await shot("ai-ask");
  await page.getByTestId("tsutaeru-send").click();
  await expect(page.getByTestId("ai-say")).toBeVisible();
  await shot("ai-say");
  await page.getByTestId("ai-next").click();
  const lines = task.answer.kurabe?.lines;
  if (!lines) return;
  // 全部 見つけるまで 終われない。合って いる 行は 直せない
  await expect(panel).toHaveAttribute("data-step", "check");
  await shot("ai-check-0");
  await page.getByTestId("ai-all").click();
  await expect(page.getByTestId("ai-note")).toHaveAttribute("data-ok", "0");
  await page.getByTestId(`ai-line-${lines.find((l) => !l.wrong)!.no}`).click();
  await expect(page.getByTestId("ai-edit")).toHaveCount(0);
  for (const l of lines.filter((x) => x.wrong)) {
    await page.getByTestId(`ai-line-${l.no}`).click();
    await page.getByTestId("ai-edit-fix").click();
    await expect(page.getByTestId("ai-note")).toHaveAttribute("data-ok", "0");
    await shot(`ai-check-${l.no}`);
    await page.getByTestId("ai-edit-input").fill(l.wrong!.model);
    await page.getByTestId("ai-edit-fix").click();
    await expect(page.getByTestId(`ai-line-${l.no}`)).toHaveAttribute("data-fixed", "1");
  }
  await page.getByTestId("ai-all").click();
  await shot("ai-check-done");
  await page.getByTestId("ai-next").click();
}

interface TellData {
  id: string;
  tell: { model: string[]; fields: { id: string }[] };
}
const TELLS = (
  JSON.parse(readFileSync(new URL("../content/renraku.json", import.meta.url), "utf8")) as {
    tells: TellData[];
  }
).tells;

/** AIと した 仕事を 先輩に 話す（台本の panel "tsutaeru" の ai-*）。書いて 伝える。 */
export async function passAiTell(page: Page, id: string, shots?: string): Promise<void> {
  const { tell } = TELLS.find((x) => x.id === id)!;
  await page.getByTestId("tsutaeru-way-write").click();
  await page.getByTestId(`tsutaeru-input-${tell.fields[0]!.id}`).fill("できました。");
  await page.getByTestId("tsutaeru-send").click();
  await expect(page.getByTestId("tsutaeru-verdict")).toHaveAttribute("data-ok", "false");
  for (const [i, f] of tell.fields.entries())
    await page.getByTestId(`tsutaeru-input-${f.id}`).fill(tell.model[i]!);
  await page.getByTestId("tsutaeru-send").click();
  await expect(page.getByTestId("tsutaeru-reply")).toBeVisible();
  if (shots) await page.screenshot({ path: `${shots}-${id}.png` });
  await page.getByTestId("tsutaeru-next").click();
}
