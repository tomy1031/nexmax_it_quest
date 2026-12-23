import type { Locator, Page } from "@playwright/test";
import { readFileSync } from "node:fs";

/**
 * 押す・写真を とる などの 1回の 待ち時間（page.setDefaultTimeout に 渡す）。テストごとに 決めない。
 * 20秒に して いた 見積もりの テストが、CI の 遅い 機械で 写真 1枚に 間に合わず 落ちた（2026-12-23）。
 */
export const STEP_TIMEOUT = 60_000;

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
