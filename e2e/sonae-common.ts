import { expect, type Page } from "@playwright/test";
import { play, quest, SHOTS } from "./life-common";

/**
 * 家での そなえ（地震の ステージの s05-ie。docs/design/08_ランチと飲み会.md §5-6）の 3D の 作業。
 * 順番が 決まって いない 作業（3つ さがす・マットを 入れる・水を 数える）は、物を 1つずつ 押して 通す。
 * どの 作業も 1回 まちがえて「不正解」と 出る ことを 見る。
 */

/** 物を 押して、台本が 次の 待ちに 入る まで 待つ（出た「正解・不正解」は 閉じる）。 */
async function tap(page: Page, id: string, ok?: boolean): Promise<void> {
  const w = (await play(page)).waitingFor;
  await quest(page, "emit", `click:${id}`);
  if (ok !== undefined) {
    await expect.poll(async () => (await play(page)).verdict?.ok ?? null, { message: id }).toBe(ok);
    await quest(page, "advance");
  }
  if (ok !== true || w === "sonae-found") await page.waitForTimeout(150);
}
const backTo = (page: Page, w: string) =>
  expect.poll(async () => (await play(page)).waitingFor).toBe(w);

/** 待って いる 作業を する。した なら true。 */
export async function doSonae(page: Page, w: string, tag = "sonae"): Promise<boolean> {
  const shot = (n: string) => page.screenshot({ path: `${SHOTS}/${tag}-${n}.png` });
  if (w === "sonae-found") {
    await tap(page, "sofa", false);
    await backTo(page, w);
    await tap(page, "renji", true);
    await backTo(page, w);
    // 同じ 物を 2回 押しても 数は ふえない
    await tap(page, "renji", true);
    await backTo(page, w);
    await tap(page, "closet", true);
    await backTo(page, w);
    await shot("found-2");
    await tap(page, "tv", true);
  } else if (w === "sonae-mat") {
    await tap(page, "tv");
    await backTo(page, w);
    await tap(page, "renji");
  } else if (w === "sonae-mizu-ok") {
    for (let i = 0; i < 4; i += 1) {
      await tap(page, "mizu");
      await backTo(page, w);
    }
    // 4本 = 8リットル。1リットル 足りない
    await tap(page, "hako");
    await expect.poll(async () => (await play(page)).verdict?.ok).toBe(false);
    await shot("mizu-ng");
    await quest(page, "advance");
    await backTo(page, w);
    await tap(page, "mizu");
    await backTo(page, w);
    await tap(page, "hako");
  } else {
    // 先に まちがいを 押す 待ち（まちがい → 正しい 物）
    const wrong: Record<string, string> = {
      "click:bou": "mat",
      "click:closet": "tv",
      "click:bed": "door",
      "click:light": "door",
      "click:slipper": "door",
    };
    const miss = wrong[w];
    if (!miss) return false;
    await tap(page, miss, false);
    await backTo(page, w);
    await quest(page, "emit", w);
  }
  await expect.poll(async () => (await play(page)).waitingFor).not.toBe(w);
  return true;
}

export const SONAE_TELL = {
  ng: { nani: "水を そなえます。", doko: "つくえの 下に 置きます。", itsu: "します。" },
  ok: {
    nani: "ペットボトルの 水を そなえます。",
    doko: "つくえの 下に 置きます。",
    itsu: "給料日に 買います。",
  },
};
