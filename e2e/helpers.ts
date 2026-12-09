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
 * 食べ物ずかんの 全部の 数（content/foods.json の 料理の 数）。
 * 料理を 足す たびに テストの 数を 直さなくて よい ように、データから 数える。
 */
export const FOOD_TOTAL: number = (
  JSON.parse(readFileSync(new URL("../content/foods.json", import.meta.url), "utf8")) as {
    foods: unknown[];
  }
).foods.length;
