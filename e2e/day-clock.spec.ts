import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * 1日の 時計（docs/design/12_1日目の流れ.md §7-2）を ステージ選択で 確かめる。
 * - 1日目の エリア（1・2）の 上に 出る。ほかの エリアでは 出ない
 * - クリアした 所に スタンプ（done）、次の 所が 1つだけ 光る（now）
 * - ステップを 押すと 短い 題が 出て、その ステージが 選ばれる
 * 台本の 中の 大きい 時計（今日の 流れ・全部 そろう）と 修了証の 上の 時計は、stage1-jugyo・konbini の e2e で 見る。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

async function setup(page: Page, quality: "normal" | "low") {
  await page.goto("/");
  await page.evaluate((quality) => {
    const at = "2027-04-01T09:00:00.000Z";
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: {
          profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false },
          stages: {
            stage1: { cleared: true, clearedAt: at },
            lunch: { cleared: true, clearedAt: at },
          },
          words: {},
          whys: [],
          inventory: [],
          icocaBalance: 0,
          memo: "",
          tipsSeen: [],
          reportText: "",
        },
        version: 5,
      }),
    );
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { sound: false, furigana: true, quality, textScale: 1 },
        version: 1,
      }),
    );
  }, quality);
  // ステージ選択は 大阪の 星から 始まる。時計は エリアの 画面に 出るので、エリアの 画面を 直接 開く
  // （はじめに 開く エリアは、始めて いる いちばん 後ろの エリア＝1日目）
  await page.goto("/stages?view=area");
  await page.waitForFunction(() => Boolean((window as unknown as { __town?: unknown }).__town));
}

for (const quality of ["normal", "low"] as const) {
  test(`ステージ選択の 1日の 時計（${quality}）`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await setup(page, quality);

    // はじめは エリア1（次は セキュリティ）。時計が 出て、2つ スタンプ・セキュリティが 光る
    const clock = page.getByTestId("select-day-clock");
    await expect(clock).toBeVisible();
    await expect(clock).toHaveAttribute("data-day", "day1");
    await expect(page.getByTestId("select-day-clock-count")).toHaveText("2/7");
    await expect(page.getByTestId("select-day-clock-step-stage1")).toHaveAttribute(
      "data-mark",
      "done",
    );
    await expect(page.getByTestId("select-day-clock-step-lunch")).toHaveAttribute(
      "data-mark",
      "done",
    );
    await expect(page.getByTestId("select-day-clock-now")).toHaveCount(1);
    await expect(page.getByTestId("select-day-clock-now")).toHaveAttribute(
      "data-stage",
      "security",
    );
    await expect(page.getByTestId("select-day-clock-step-konbini")).toHaveAttribute(
      "data-mark",
      "later",
    );
    await expect(page.getByTestId("select-day-clock-stamp")).toHaveCount(2);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${SHOTS}/day-clock-select-${quality}.png` });

    // 押すと 題が 出て、その ステージ（勤怠。エリア2）が 選ばれる。時計は 同じ 日なので 出た まま
    await page.getByTestId("select-day-clock-step-kintai").click();
    await expect(page.getByTestId("select-day-clock-tip")).toContainText("勤怠");
    await expect(page.getByTestId("stage-card-kintai")).toBeVisible();
    await expect(page.getByTestId("area-tab-day1pm")).toHaveAttribute("aria-pressed", "true");
    await expect(clock).toBeVisible();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${SHOTS}/day-clock-select-pick-${quality}.png` });

    // 1日目で ない エリアでは 出ない
    await page.getByTestId("area-tab-week1").click();
    await expect(clock).toHaveCount(0);
    await page.getByTestId("area-tab-day1").click();
    await expect(clock).toBeVisible();

    expect(errors).toEqual([]);
  });
}
