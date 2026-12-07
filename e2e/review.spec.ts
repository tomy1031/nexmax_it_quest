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
          stages: {},
          inventory: [],
          icocaBalance: 0,
          memo: "",
          tipsSeen: [],
          reportText: "",
        },
        version: 3,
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
  await page.getByTestId("stage1-chapters").click();
  await expect(page.getByTestId("chapter-1")).toBeVisible();

  const scenes = page.locator('[data-testid^="scene-"]');
  expect(await scenes.count()).toBeGreaterThan(1);
  await page.screenshot({ path: "e2e-screens/review-list.png" });

  await page.getByTestId("scene-s02-nmchat").click();
  await expect(page).toHaveURL(/from=s02-nmchat/);

  expect(errors).toEqual([]);
});
