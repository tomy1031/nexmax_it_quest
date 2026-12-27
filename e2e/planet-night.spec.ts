import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

// 全部の ステージを クリア済みに する（ステージが 増えても 直さずに 済むよう、並びから 作る）。
// stage-order.ts は JSON を 読みこむので、ここでは 文字として 読んで、並びの 行の save: "..." を 全部 拾う。
const order = readFileSync(new URL("../src/app/stage-order.ts", import.meta.url), "utf8");
const savedStages = [...order.matchAll(/\bsave:\s*"([^"]+)"/g)].map((m) => m[1]);
// はじめから 隠して いる ステージ（DEFAULT_HIDDEN）は 地図に 出ないので、数に 入れない
const hidden = [
  ...(order.match(/DEFAULT_HIDDEN[^=]*=\s*\[([^\]]*)\]/)?.[1] ?? "").matchAll(/"([^"]+)"/g),
].map((m) => m[1]);
const shown = savedStages.filter((id) => !hidden.includes(id));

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
  await expect(page.getByTestId("select-progress")).toContainText(
    `${shown.length} / ${shown.length}`,
  );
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
  // 京都は 町の 生活2の エリア（1回目でエリア選択、2回目で中に入る）
  const kyoto = page.getByTestId("area-tab-town2");
  await kyoto.focus();
  await expect(kyoto).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("osaka-planet-screen")).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("stage-select-screen")).toHaveAttribute("data-night", "true");
  await page.getByTestId("stage-tab-kyoto").click();
  await expect(page.getByTestId("stage-card-kyoto")).toBeVisible();
  expect(errors).toEqual([]);
});
