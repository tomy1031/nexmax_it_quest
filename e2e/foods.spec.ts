import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { FOOD_TOTAL } from "./helpers";

/**
 * 食べ物ずかん（docs/design/08_ランチと飲み会.md §2）。
 * たのんだ 料理は 絵と 説明が 出る。まだの 料理は「？」の まま（押せない）。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

test("メニューの 食べ物ずかんに、たのんだ 料理だけ 説明が 出る", async ({ page }) => {
  test.setTimeout(5 * 60 * 1000);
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
    g.state.foods = ["karaage", "natto", "edamame", "izakaya-karaage", "onigiri", "uni-don"];
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });

  await page.goto("/stage/stage1?fast=1&from=s13-awaza");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  await page.getByTestId("hud-menu").click();
  await page.getByTestId("menu-foods").click();
  await expect(page.getByTestId("food-book")).toBeVisible();
  await expect(page.getByTestId("food-book-count")).toHaveText(`6 / ${FOOD_TOTAL}`);

  // まだの 料理は「？」の まま で、押せない
  const umeboshi = page.getByTestId("food-book-umeboshi");
  await expect(umeboshi).toHaveAttribute("data-got", "false");
  await expect(umeboshi).toBeDisabled();
  await expect(umeboshi.getByTestId("food-hidden")).toBeVisible();
  // おどろき度の ★は、まだの 料理にも 出る（「★3つは 何だろう」）。★が 無い 料理には 出ない
  await expect(page.getByTestId("food-book-odoroki-umeboshi")).toBeVisible();
  await expect(page.getByTestId("food-book-odoroki-tamago-kake")).toBeVisible();
  await expect(page.getByTestId("food-book-odoroki-karaage")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/foods-01-book.png` });

  // たのんだ「？」の 料理は、説明と 英語が 出る
  const natto = page.getByTestId("food-book-natto");
  await expect(natto).toHaveAttribute("data-got", "true");
  await natto.click();
  const card = page.getByTestId("food-book-card");
  await expect(card.getByTestId("food-easy")).toBeVisible();
  await expect(card.getByTestId("food-en")).toHaveText("natto (fermented soybeans) set meal");
  // おどろき度（★3）と「カンボジアでは？」の 問いかけ
  await expect(card.getByTestId("food-odoroki-stars")).toHaveAttribute("aria-label", "3/3");
  await expect(card.getByTestId("food-cambodia")).toContainText("カンボジア");
  await page.screenshot({ path: `${SHOTS}/foods-02-card.png` });

  // おどろく 料理は「もっと 調べる」で、食べ物の ページを 自分で 読んで 調べられる
  await card.getByTestId("food-research-open").click();
  await expect(page.getByTestId("research-ask")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/foods-03-research.png` });
  await page.getByTestId("research-block-neba").click();
  await expect(page.locator('[data-testid="research-verdict"][data-ok="true"]')).toHaveCount(0, {
    timeout: 8000,
  });
  await expect(page.getByTestId("research-verdict")).toHaveAttribute("data-ok", "false");
  await page.getByTestId("research-block-made").click();
  await expect(page.locator('[data-testid="research-verdict"][data-ok="true"]')).toHaveCount(0, {
    timeout: 8000,
  });
  await expect(page.getByTestId("research-memo-q-made")).toBeVisible();
  await page.getByTestId("research-page-how").click();
  await page.getByTestId("research-block-when").click();
  await expect(page.locator('[data-testid="research-verdict"][data-ok="true"]')).toHaveCount(0, {
    timeout: 8000,
  });
  await expect(page.getByTestId("research-memo-q-when")).toBeVisible();
  await page.getByTestId("research-page-more").click();
  await page.getByTestId("research-block-mito").click();
  await expect(page.locator('[data-testid="research-verdict"][data-ok="true"]')).toHaveCount(0, {
    timeout: 8000,
  });
  await expect(page.getByTestId("research-done")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/foods-04-research-done.png` });
  await page.getByTestId("research-close").click();
  await expect(page.getByTestId("food-researched")).toBeVisible();

  await page.getByTestId("food-book-back").click();
  await expect(page.getByTestId("food-book")).toBeVisible();
  // 「調べる」の サイトが 無い 料理には 出ない（とんかつ定食は まだ 食べて いないので、データで 確かめる）
  await expect(page.getByTestId("food-book-tonkatsu")).toBeDisabled();

  // 居酒屋の 料理（えだまめ）も 調べられる。3つの「？」（何で できて いるか・どんな 味か・いつ 食べるか）
  await page.getByTestId("food-book-edamame").click();
  await expect(page.getByTestId("food-book-card")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/foods-05-edamame.png` });
  await page.getByTestId("food-research-open").click();
  await expect(page.getByTestId("research-ask")).toBeVisible();
  await page.getByTestId("research-block-made").click();
  await expect(page.locator('[data-testid="research-verdict"][data-ok="true"]')).toHaveCount(0, {
    timeout: 8000,
  });
  await expect(page.getByTestId("research-memo-q-made")).toBeVisible();
  await page.getByTestId("research-page-how").click();
  await page.getByTestId("research-block-taste").click();
  await expect(page.locator('[data-testid="research-verdict"][data-ok="true"]')).toHaveCount(0, {
    timeout: 8000,
  });
  await expect(page.getByTestId("research-memo-q-taste")).toBeVisible();
  await page.getByTestId("research-page-more").click();
  await page.getByTestId("research-block-izakaya").click();
  await expect(page.locator('[data-testid="research-verdict"][data-ok="true"]')).toHaveCount(0, {
    timeout: 8000,
  });
  await expect(page.getByTestId("research-done")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/foods-06-edamame-done.png` });
  await page.getByTestId("research-close").click();
  await expect(page.getByTestId("food-researched")).toBeVisible();
  await page.getByTestId("food-book-back").click();

  // 居酒屋の からあげを 調べると、からあげ定食も 調べた ことに なる（同じ サイト）
  await page.getByTestId("food-book-izakaya-karaage").click();
  await page.getByTestId("food-research-open").click();
  await page.getByTestId("research-block-made").click();
  await expect(page.locator('[data-testid="research-verdict"][data-ok="true"]')).toHaveCount(0, {
    timeout: 8000,
  });
  await page.getByTestId("research-block-taste").click();
  await expect(page.locator('[data-testid="research-verdict"][data-ok="true"]')).toHaveCount(0, {
    timeout: 8000,
  });
  await page.getByTestId("research-page-how").click();
  await page.getByTestId("research-block-bento").click();
  await expect(page.locator('[data-testid="research-verdict"][data-ok="true"]')).toHaveCount(0, {
    timeout: 8000,
  });
  await expect(page.getByTestId("research-done")).toBeVisible();
  await page.getByTestId("research-close").click();
  await page.getByTestId("food-book-back").click();
  await page.getByTestId("food-book-karaage").click();
  await expect(page.getByTestId("food-researched")).toBeVisible();
  await page.getByTestId("food-book-back").click();

  // 思って いなかった 料理（うに丼）も、ずかんで おどろき度を 見て、調べられる
  await page.getByTestId("food-book-uni-don").click();
  await expect(page.getByTestId("food-odoroki-stars")).toHaveAttribute("aria-label", "3/3");
  await expect(page.getByTestId("food-cambodia")).toContainText("生");
  await page.screenshot({ path: `${SHOTS}/foods-08-uni.png` });
  await page.getByTestId("food-research-open").click();
  await page.getByTestId("research-block-made").click();
  await expect(page.locator('[data-testid="research-verdict"][data-ok="true"]')).toHaveCount(0, {
    timeout: 8000,
  });
  await page.getByTestId("research-page-how").click();
  await page.getByTestId("research-block-taste").click();
  await expect(page.locator('[data-testid="research-verdict"][data-ok="true"]')).toHaveCount(0, {
    timeout: 8000,
  });
  await page.getByTestId("research-page-more").click();
  await page.getByTestId("research-block-price").click();
  await expect(page.locator('[data-testid="research-verdict"][data-ok="true"]')).toHaveCount(0, {
    timeout: 8000,
  });
  await expect(page.getByTestId("research-done")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/foods-09-uni-done.png` });
  await page.getByTestId("research-close").click();
  await expect(page.getByTestId("food-researched")).toBeVisible();
  await page.getByTestId("food-book-back").click();

  // コンビニの おにぎりにも「調べる」が ある
  await page.getByTestId("food-book-onigiri").click();
  await expect(page.getByTestId("food-research-open")).toBeVisible();
  await page.getByTestId("food-research-open").click();
  await expect(page.getByTestId("research-ask")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/foods-07-onigiri.png` });
  expect(errors).toEqual([]);
});
