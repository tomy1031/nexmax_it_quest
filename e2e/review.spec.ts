import { expect, test } from "@playwright/test";

test("ステージ選択で「場面を えらぶ（復習）」を押すと、章ごとの場面の一覧が出て、場面から始まる", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: {
          profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false },
          // 終えた 場面（✓）と、覚えた ことば（★）が 一覧に 出る
          stages: { stage1: { done: ["s01-wake", "s02-nmchat"] } },
          words: {
            nyushashiki: { level: 1, taps: 1, ok: true, at: "2026-04-01T00:00:00.000Z" },
            oshirase: { level: 2, taps: 1, ok: true, at: "2026-04-01T00:00:00.000Z" },
          },
          wrapReports: {},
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
        state: {
          sound: false,
          furigana: true,
          quality: "normal",
          textScale: 1,
          geminiKey: "",
          geminiOk: false,
        },
        version: 1,
      }),
    );
  });

  await page.goto("/stages");
  // はじめは 大阪の 球体マップ。エリア1 に 入ると ステージ1の カードが 出る
  await page.getByTestId("area-tab-onboarding").click();
  await expect(page.getByTestId("stage-select-screen")).toBeVisible({ timeout: 15000 });
  await page.getByTestId("stage1-chapters").click();
  await expect(page.getByTestId("chapter-1")).toBeVisible();

  const scenes = page.locator('[data-testid^="scene-"]');
  expect(await scenes.count()).toBeGreaterThan(1);
  // 終えた 場面には 印が 付き、まだの 場面には 付かない
  await expect(page.getByTestId("scene-s02-nmchat")).toHaveAttribute("data-done", "true");
  await expect(page.getByTestId("scene-s04-crossing")).not.toHaveAttribute("data-done", "true");
  // その 場面の ことば 3つの うち、2つに ★
  await expect(page.getByTestId("scene-s02-nmchat")).toContainText("★2/3");
  await page.screenshot({ path: "e2e-screens/review-list.png" });

  await page.getByTestId("scene-s02-nmchat").click();
  await expect(page).toHaveURL(/from=s02-nmchat/);

  expect(errors).toEqual([]);
});
