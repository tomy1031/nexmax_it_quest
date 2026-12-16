import { expect, test } from "@playwright/test";

const savedStages = [
  "stage1",
  "stage2",
  "stage3",
  "lunch",
  "nomikai",
  "lunch2",
  "konbini",
  "supermarket",
  "kaerimichi",
  "kusuri",
  "byoin",
  "ame",
  "shogai",
  "nippo",
  "yakusho",
  "ginko",
  "gomi",
  "kyoto",
  "yubin",
  "bosai",
  "kyuryo",
  "kintai",
  "toritsugi",
  "yukyu",
  "irai",
  "security",
  "review",
  "denwa",
  "shitsumon",
  "mail",
  "aoba-seiri",
  "sekkei",
  "test",
  "skillsheet",
  "youken",
];

test("全クリア後の夜の地球儀が軽量・動きを減らす設定で描画され、キー操作で京都へ開ける", async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1024, height: 650 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript((ids) => {
    const game = "nexmax-it-quest:game";
    const settings = "nexmax-it-quest:settings";
    if (!localStorage.getItem(game)) {
      const at = "2027-04-01T09:00:00.000Z";
      localStorage.setItem(
        game,
        JSON.stringify({
          state: {
            profile: { name: "テスト", nickname: "テスト", hasPhoto: false },
            stages: Object.fromEntries(ids.map((id) => [id, { cleared: true, clearedAt: at }])),
          },
          version: 6,
        }),
      );
    }
    if (!localStorage.getItem(settings))
      localStorage.setItem(
        settings,
        JSON.stringify({
          state: { sound: false, furigana: true, quality: "low", qualityChosen: true },
          version: 1,
        }),
      );
  }, savedStages);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/stages");
  await expect(page.getByTestId("osaka-planet-screen")).toHaveAttribute("data-night", "true");
  await expect(page.getByTestId("select-progress")).toContainText("35 / 35");
  const canvas = page.getByTestId("osaka-planet-canvas").locator("canvas");
  await expect(canvas).toBeVisible({ timeout: 60000 });
  // 安定した角度で、同じ模型を昼と夜に確認しやすくする。
  const spin = () =>
    page.evaluate(() => {
      const w = window as unknown as { __planet?: { spin: (y: number, x: number) => void } };
      if (!w.__planet) return false;
      w.__planet.spin(-2.84, 0.2);
      return true;
    });
  await expect.poll(spin, { timeout: 60000 }).toBe(true);
  // 裏側の 正面は SES ネオンモール。入社の 日は 地球の 向こうで 押せない
  await expect(page.getByTestId("planet-area-ses")).toBeEnabled();
  await expect(page.getByTestId("planet-area-join")).toBeDisabled();
  await page.screenshot({ path: testInfo.outputPath("globe-night-low.png") });
  // 京都は 町の 生活2の エリア
  const kyoto = page.getByTestId("area-tab-town2");
  await kyoto.focus();
  await expect(kyoto).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("stage-select-screen")).toHaveAttribute("data-night", "true");
  await page.getByTestId("stage-tab-kyoto").click();
  await expect(page.getByTestId("stage-card-kyoto")).toBeVisible();
  expect(errors).toEqual([]);
});
