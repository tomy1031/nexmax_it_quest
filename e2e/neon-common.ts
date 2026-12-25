import { expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

/**
 * SES ネオンモールの 仕事（docs/design/29_ネオンモールの仕事.md）の 画面を 通す 部品。
 * - passHanasu: 自分の ことばで 答える 欄（panel hanasu）。答えは 順番に 使う（足りない 答え → 伝わる 答え）。
 * - passNeon: ネオンモールの 画面（panel neon。mode ごと）。
 */

type Neon = {
  shashin: { spots: { id: string }[] };
  wakeru: { cards: { id: string; box: "ok" | "himitsu" }[] };
};
const NEON = JSON.parse(
  readFileSync(new URL("../content/neon.json", import.meta.url), "utf8"),
) as Neon;

type Shot = (name: string, wait?: number) => Promise<void>;

export async function passHanasu(
  page: Page,
  mode: string,
  left: Record<string, string[]>,
  shot: Shot,
) {
  const text = left[mode]?.shift();
  if (!text) throw new Error(`hanasu ${mode} の 答えが 足りない`);
  await expect(page.getByTestId("hanasu")).toBeVisible();
  await expect(page.getByTestId("hanasu-ask")).not.toContainText("%");
  await shot(`hanasu-${mode}`, 600);
  await page.getByTestId("hanasu-input").fill(text);
  await page.getByTestId("hanasu-send").click();
  await page.waitForTimeout(300);
}

/** 横に はみ出して いない。 */
async function noSideScroll(page: Page, testid: string) {
  const ok = await page.getByTestId(testid).evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
  expect.soft(ok, `${testid} が 横に はみ出して いる`).toBe(true);
}

export async function passNeon(page: Page, mode: string, shot: Shot) {
  const [id = "", slot = ""] = mode.split(":");
  const box = page.getByTestId(`neon-${id}`);
  await expect(box).toBeVisible();
  await noSideScroll(page, `neon-${id}`);
  await shot(`neon-${mode.replace(":", "-")}`, 800);
  if (id === "shashin") {
    for (const s of NEON.shashin.spots) await page.getByTestId(`neon-spot-${s.id}`).click();
    await expect(page.getByTestId("neon-shashin-done")).toBeVisible();
    await shot("neon-shashin-done", 300);
    await page.getByTestId("neon-done").click();
  } else if (id === "wakeru") {
    for (const [i, c] of NEON.wakeru.cards.entries()) {
      if (i === 0) {
        // 1回目は わざと まちがえる → 理由が 出る
        await page.getByTestId(`neon-wakeru-${c.box === "ok" ? "himitsu" : "ok"}`).click();
        await expect(page.getByTestId("neon-wakeru-why")).toBeVisible();
        await shot("neon-wakeru-why", 300);
      }
      await page.getByTestId(`neon-wakeru-${c.box}`).click();
    }
    await expect(page.getByTestId("neon-wakeru-done")).toBeVisible();
    await page.getByTestId("neon-done").click();
  } else if (id === "erabu") {
    await expect(page.getByTestId("neon-erabu-go")).toBeDisabled();
    for (const k of ["a", "d", "b"]) await page.getByTestId(`neon-mise-${k}`).click();
    await expect(page.getByTestId("neon-mise-d-no")).toHaveText("2");
    await shot("neon-erabu-3", 300);
    await page.getByTestId("neon-erabu-go").click();
  } else if (id === "toosu") {
    await page.getByTestId("neon-toosu-pass").click();
    await expect(page.getByTestId("neon-toosu-pt")).toContainText("ポイント");
    await shot(`neon-toosu-${slot}-pt`, 1200);
    await page.getByTestId("neon-done").click();
  } else if (id === "point") {
    // 日替わり定食 500円 → 2ポイント。1回目は ちがう 数
    await page.getByTestId("neon-point-input").fill("5");
    await page.getByTestId("neon-point-check").click();
    await expect(page.getByTestId("neon-point-ng")).toBeVisible();
    await page.getByTestId("neon-point-input").fill("2");
    await page.getByTestId("neon-point-check").click();
  } else if (id === "tokei") {
    // 1か所 さがして（1時）から、奥田さんに 言う
    await expect(page.getByTestId("neon-tokei-now")).toContainText("55");
    await page.getByTestId("neon-tokei-sagasu").click();
    await expect(page.getByTestId("neon-tokei-found")).toBeVisible();
    await shot("neon-tokei-sagashita", 700);
    await page.getByTestId("neon-tokei-iu").click();
  } else if (id === "tomatta") {
    await expect(page.getByTestId("neon-tomatta-min")).toHaveAttribute("data-min", "6");
    await page.getByTestId("neon-done").click();
  } else if (id === "ichipun") {
    await expect(page.getByTestId("neon-floor")).toHaveAttribute("data-floor", "7");
    for (const text of [
      "ポイントの 計算が できました。",
      "3週間で、12,000回 使われました。",
      "仕様書に 書いて いない ことを、木村さんに 聞きました。",
    ]) {
      await page.getByTestId("neon-ichipun-input").fill(text);
      await page.getByTestId("neon-ichipun-send").click();
      await page.waitForTimeout(200);
    }
    await expect(page.getByTestId("neon-ichipun-log").locator("li")).toHaveCount(3);
    await shot("neon-ichipun-3", 300);
    await page.getByTestId("neon-ichipun-end").click();
    await expect(page.getByTestId("neon-floor")).toHaveAttribute("data-floor", "1");
    await expect(page.getByTestId("neon-matsui")).toContainText("ありがとう");
    await page.getByTestId("neon-done").click();
  } else throw new Error(`知らない ネオンモールの 画面: ${mode}`);
  await page.waitForTimeout(300);
}
