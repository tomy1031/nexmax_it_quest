import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * 食べ物ずかん（docs/design/08_ランチと飲み会.md §2）。
 * たのんだ 料理は 絵と 説明が 出る。まだの 料理は「？」の まま（押せない）。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

test("メニューの 食べ物ずかんに、たのんだ 料理だけ 説明が 出る", async ({ page }) => {
  test.setTimeout(3 * 60 * 1000);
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
    g.state.foods = ["karaage", "natto"];
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });

  await page.goto("/stage/stage1?fast=1&from=s13-awaza");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  await page.getByTestId("hud-menu").click();
  await page.getByTestId("menu-foods").click();
  await expect(page.getByTestId("food-book")).toBeVisible();
  await expect(page.getByTestId("food-book-count")).toHaveText("2 / 19");

  // まだの 料理は「？」の まま で、押せない
  const umeboshi = page.getByTestId("food-book-umeboshi");
  await expect(umeboshi).toHaveAttribute("data-got", "false");
  await expect(umeboshi).toBeDisabled();
  await expect(umeboshi.getByTestId("food-hidden")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/foods-01-book.png` });

  // たのんだ「？」の 料理は、説明と 英語が 出る
  const natto = page.getByTestId("food-book-natto");
  await expect(natto).toHaveAttribute("data-got", "true");
  await natto.click();
  const card = page.getByTestId("food-book-card");
  await expect(card.getByTestId("food-easy")).toBeVisible();
  await expect(card.getByTestId("food-en")).toHaveText("natto (fermented soybeans) set meal");
  await page.screenshot({ path: `${SHOTS}/foods-02-card.png` });

  // おどろく 料理は「もっと 調べる」で、食べ物の ページを 自分で 読んで 調べられる
  await card.getByTestId("food-research-open").click();
  await expect(page.getByTestId("research-ask")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/foods-03-research.png` });
  await page.getByTestId("research-block-neba").click();
  await expect(page.getByTestId("research-verdict")).toHaveAttribute("data-ok", "false");
  await page.getByTestId("research-block-made").click();
  await expect(page.getByTestId("research-memo-q-made")).toBeVisible();
  await page.getByTestId("research-page-how").click();
  await page.getByTestId("research-block-when").click();
  await expect(page.getByTestId("research-memo-q-when")).toBeVisible();
  await page.getByTestId("research-page-more").click();
  await page.getByTestId("research-block-mito").click();
  await expect(page.getByTestId("research-done")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/foods-04-research-done.png` });
  await page.getByTestId("research-close").click();
  await expect(page.getByTestId("food-researched")).toBeVisible();

  await page.getByTestId("food-book-back").click();
  await expect(page.getByTestId("food-book")).toBeVisible();
  // ふつうの 料理（からあげ定食）には「調べる」は 出ない
  await page.getByTestId("food-book-karaage").click();
  await expect(page.getByTestId("food-research-open")).toHaveCount(0);
  await page.getByTestId("food-book-back").click();
  expect(errors).toEqual([]);
});
