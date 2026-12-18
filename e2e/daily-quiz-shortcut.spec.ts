import { expect, test, type Page } from "@playwright/test";

const gameKey = "nexmax-it-quest:game";
const settingsKey = "nexmax-it-quest:settings";

async function seed(page: Page, state: "locked" | "retry" | "done") {
  await page.evaluate(
    ({ gameKey, settingsKey, state }) => {
      const localDate = (daysAgo: number) => {
        const now = new Date();
        now.setDate(now.getDate() - daysAgo);
        const pad = (n: number) => String(n).padStart(2, "0");
        return [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())].join("-");
      };
      const word = { seen: 1, know: true, ok: true, at: new Date().toISOString() };
      localStorage.setItem(
        gameKey,
        JSON.stringify({
          state: {
            profile: { name: "テスト", nickname: "テスト", hasPhoto: false },
            words: state === "locked" ? {} : { teishoku: word, kippu: word, aisatsu: word },
            daily: state === "done" ? { last: localDate(0), streak: 4 } : undefined,
            retry: state === "retry" ? { from: localDate(1), ids: ["kippu"] } : undefined,
            weekly: state !== "locked" ? { since: localDate(8) } : undefined,
          },
          version: 6,
        }),
      );
      localStorage.setItem(
        settingsKey,
        JSON.stringify({
          state: { sound: false, furigana: true, quality: "low", textScale: 1 },
          version: 1,
        }),
      );
    },
    { gameKey, settingsKey, state },
  );
}

for (const viewport of [
  { width: 1024, height: 650 },
  { width: 1280, height: 720 },
]) {
  test(
    "日次クイズの 開く 条件と 続けた 回数を 両方の 選択画面に 出す (" + viewport.width + ")",
    async ({ page }, testInfo) => {
      await page.setViewportSize(viewport);
      await page.goto("/");
      for (const route of [
        { screen: "osaka-planet-screen", url: "/stages", label: "globe" },
        { screen: "stage-select-screen", url: "/stages?area=join", label: "area" },
      ]) {
        const button = page.getByTestId("daily-quiz-open");
        const status = page.getByTestId("daily-quiz-status");
        const weekly = page.getByTestId("weekly-quiz-open");
        for (const state of ["locked", "done", "retry"] as const) {
          await seed(page, state);
          await page.goto(route.url);
          // CI が 重いと、ログインの 確かめと 地球儀の 読み込みで 5秒を こえる
          await expect(page.getByTestId(route.screen)).toBeVisible({ timeout: 30_000 });
          await expect(button).toBeVisible();
          if (state === "retry") {
            await expect(status).toHaveCount(0);
            await expect(button).toBeEnabled();
            await expect(button).toContainText("まちがえた");
            await expect(weekly).toBeVisible();
            await expect(weekly.locator('[title*="3問"]')).toHaveText("3");
            await button.focus();
            await expect(button).toBeFocused();
            await page.keyboard.press("Enter");
            await expect(page.getByTestId("word-quiz")).toHaveAttribute("data-mode", "daily");
            continue;
          }

          await expect(status).toBeVisible();
          await expect(status.locator("ruby").first()).toBeVisible();
          if (state === "locked") {
            await expect(button).toBeDisabled();
            await expect(button).toHaveAccessibleDescription(/3こ/);
            await expect(status).toContainText("3こ");
            await expect(weekly).toHaveCount(0);
          } else {
            await expect(button).toBeEnabled();
            await expect(button).toHaveAttribute("data-done", "1");
            await expect(button).toHaveAccessibleDescription(/4\s*回/);
            await expect(status).toContainText("4回");
            await expect(weekly).toBeVisible();
          }

          const bounds = await status.boundingBox();
          expect(bounds).not.toBeNull();
          expect(bounds!.x).toBeGreaterThanOrEqual(0);
          expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width);
          expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.height);
          await expect(status).toBeInViewport({ ratio: 1 });
          await page.screenshot({ path: testInfo.outputPath(route.label + "-" + state + ".png") });
        }
      }
    },
  );
}
