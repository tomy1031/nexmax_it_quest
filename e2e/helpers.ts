import { expect, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

/**
 * 押す・写真を とる などの 1回の 待ち時間（page.setDefaultTimeout に 渡す）。テストごとに 決めない。
 * 20秒に して いた 見積もりの テストが、CI の 遅い 機械で 写真 1枚に 間に合わず 落ちた（2026-12-23）。
 */
export const STEP_TIMEOUT = 60_000;

/**
 * ステージを 最初から 最後まで 通す テストの、進める 時間。テストごとに ぎりぎりの 数を 決めない。
 * GitHub の 機械は 日に よって 1.25倍ほど 遅い。16分で 通る 見積もりの テストが、19分で 切れて 2回 落ちた（2026-12-24）。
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
  lines: { works: { action?: unknown }[] };
}

/** 聞く 練習の 教材（content/listenings/<id>.json）。 */
export const listeningData = (id: string): ListeningData =>
  JSON.parse(
    readFileSync(new URL(`../content/listenings/${id}.json`, import.meta.url), "utf8"),
  ) as ListeningData;

/**
 * 1文ずつ 聞いて 打つ 練習（panel「listening-lines」。docs/design/16_社長の話.md §11）を 最初から 最後まで 通す。
 * 声は にせ（window.__fakeLive）。どの 文も 打って 100％に してから、正しい 絵（と 行動）を 選んで 閉じる。
 * shots を 渡すと、はじめ・打つ 画面・絵・行動・まとめの 写真を 撮る。wrong の 文では、絵を 1回 まちがえる。
 */
export async function passListening(
  page: Page,
  id: string,
  o: { shots?: string; wrong?: number } = {},
): Promise<void> {
  const data = listeningData(id);
  const last = data.script.length - 1;
  const shot = async (name: string) => {
    if (!o.shots) return;
    await page.waitForTimeout(700);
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
  for (let i = 0; i <= last; i += 1) {
    await page.getByTestId("lines-stage-hear").waitFor();
    // 打つ 前は 絵へ 進めない（選ぶだけで 進める 練習に しない）
    if (await page.getByTestId("lines-to-picture").isEnabled())
      throw new Error(`${id} の ${i + 1}文目: 打つ 前に 絵へ 進める`);
    if (i === 0) await shot("listen-1-hear");
    await page.getByTestId("lines-input").fill(data.script[i]!.text);
    await page.getByTestId("lines-submit").click();
    await page
      .locator('[data-testid=lines-percent][data-value="100"]')
      .waitFor({ timeout: 10_000 });
    await page.getByTestId("lines-to-picture").click();
    await page.getByTestId("lines-stage-picture").waitFor();
    await shot(`listen-2-picture-${i}`);
    if (o.wrong === i) {
      await page.locator("[data-testid^=lines-picture-]:not([data-correct])").first().click();
      await page.getByTestId("lines-answer-text").waitFor();
      await shot("listen-2-picture-ng");
    } else await page.locator("[data-testid^=lines-picture-][data-correct]").click();
    await page.getByTestId("lines-next").click();
    if (data.lines.works[i]!.action) {
      await page.getByTestId("lines-stage-action").waitFor();
      await shot("listen-3-action");
      await page.locator("button[data-testid^=lines-action-][data-correct]").click();
      await page.getByTestId("lines-next").click();
    }
    await page.getByTestId("lines-done").waitFor();
    if (i === 1) await shot("listen-4-done");
    await page.getByTestId("lines-next-line").click();
  }
  await page.getByTestId("lines-finish").waitFor();
  await shot("listen-5-finish");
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
