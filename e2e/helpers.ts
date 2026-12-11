import type { Locator } from "@playwright/test";
import { readFileSync } from "node:fs";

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
