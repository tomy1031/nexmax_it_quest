import { expect, test, type Page } from "@playwright/test";
import type { SavedStages } from "../src/app/stage-order";

test.describe.configure({ timeout: 65_000 });

const done = { cleared: true, clearedAt: "2027-04-01T09:00:00.000Z" };

async function openCertificate(
  page: Page,
  stageId: string,
  stages: SavedStages,
  openUntil: Record<string, string> = {},
) {
  await page.addInitScript(
    ({ stages, openUntil }) => {
      localStorage.setItem(
        "nexmax-it-quest:settings",
        JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
      );
      localStorage.setItem(
        "nexmax-it-quest:game",
        JSON.stringify({
          state: { profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false }, stages },
          version: 7,
        }),
      );
      Object.assign(window, { __fakeProgress: { admin: false, openUntil } });
    },
    { stages, openUntil },
  );
  await page.goto(`/stage/${stageId}?fast=1`);
  await page.waitForFunction(() => "__quest" in window, undefined, { timeout: 30_000 });
  // 台本の既存通しテストとは分け、実際のステージ内の修了証の導線だけを検証する。
  await page.evaluate(
    async ({ stageId, stages, url }) => {
      const { usePlay } = await import(/* @vite-ignore */ url + "/src/stages/play-store.ts");
      const { useGame } = await import(/* @vite-ignore */ url + "/src/lib/store.ts");
      useGame.setState({ stages });
      usePlay.setState({ stageId, panel: { id: "certificate" } });
    },
    { stageId, stages, url: new URL(page.url()).origin },
  );
  await expect(page.getByTestId("certificate")).toBeVisible({ timeout: 30_000 });
}

test("修了証から次の仕事を開始、途中の仕事は保存場所から再開", async ({ page }) => {
  await openCertificate(page, "stage1", { stage1: done, stage2: { section: "s02-bug-work" } });
  const next = page.getByTestId("cert-next");
  await expect(next).toContainText("つづきから");
  await next.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/stage\/stage2\?from=s02-bug-work$/);
});

test("先生が後から場面を止めたら、修了証からは地図に戻る", async ({ page }) => {
  await openCertificate(page, "stage1", { stage1: done, stage2: { section: "s02-bug-work" } });
  const next = page.getByTestId("cert-next");
  await expect(next).toBeVisible();
  await page.evaluate(() => {
    (
      window as unknown as { __fakeProgress: { openUntil: Record<string, string> } }
    ).__fakeProgress.openUntil = {
      stage2: "s01-tester-start",
    };
  });
  await next.click();
  await expect(page).toHaveURL(/\/stages$/);
});

test("飲み会の後は従来どおり帰りの電車", async ({ page }) => {
  await openCertificate(page, "nomikai", { nomikai: done });
  await page.getByTestId("cert-next").click();
  await expect(page).toHaveURL(/\/stage\/kaerimichi$/);
});
