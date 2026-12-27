import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * ステージの 並びと 表示（docs/design/05_先生の画面.md §15）。にせの DB（window.__fakeProgress）で 確かめる。
 * 1. 管理者の 画面の「ステージの 並び」で 順番を 変え、ほかの エリアへ 動かし、表示・非表示を 変えて 保存する。
 * 2. 学生の 地図は、その 並びで 出る。隠した ステージは 出ず、住所を 直接 開いても 入れない。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Win = Window & {
  __fakeProgress: { openUntil: Record<string, string> };
  __town: { allSpots: () => { id: string; areaId: string }[] };
};

async function open(page: Page, openUntil: Record<string, string>, instructor: boolean) {
  await page.addInitScript(
    ({ openUntil, instructor }) => {
      if (instructor) document.cookie = "fixture-instructor=1; path=/";
      (window as unknown as { __fakeProgress: unknown }).__fakeProgress = {
        rows: [],
        openUntil,
        classRows: [],
      };
    },
    { openUntil, instructor },
  );
}

test("管理者の 画面で 並べ替えと 表示・非表示を 決めて 保存できる", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page, { stage1: "s08-platform", "area-request": "open" }, true);
  await page.goto("/admin");
  await page.getByTestId("admin-tab-layout").click();
  // 給料明細は はじめから 非表示
  await expect(page.getByTestId("admin-layout-row-kyuryo")).toHaveAttribute("data-hidden", "true");
  await page.getByTestId("admin-layout-row-kyuryo").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/stage-layout-hidden.png` });
  await page.getByTestId("admin-layout-show-kyuryo").click();
  await expect(page.getByTestId("admin-layout-row-kyuryo")).toHaveAttribute("data-hidden", "false");
  await page.getByTestId("admin-layout-show-gomi").click();
  await page.getByTestId("admin-layout-up-ame").click();
  await page
    .getByTestId("admin-layout-to-kobe")
    .selectOption("town3")
    .catch(() => undefined);
  await page.getByTestId("admin-layout-save").click();
  await expect(page.getByTestId("admin-layout-message")).toHaveText(/保存/);
  const saved = await page.evaluate(() => (window as unknown as Win).__fakeProgress.openUntil);
  expect(saved["hidden-stages"]).toBe("gomi");
  expect(saved["order-request"]!.startsWith("ame.irai.")).toBe(true);
  // 前から ある 設定は そのまま
  expect(saved).toMatchObject({ stage1: "s08-platform", "area-request": "open" });
  await page.getByTestId("admin-layout-area-request").scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/stage-layout-admin.png` });

  // 元に もどすと、給料明細だけが 非表示の 並びに なる
  await page.getByTestId("admin-layout-reset").click();
  await expect(page.getByTestId("admin-layout-row-kyuryo")).toHaveAttribute("data-hidden", "true");
  await expect(page.getByTestId("admin-layout-row-gomi")).toHaveAttribute("data-hidden", "false");
  expect(errors).toEqual([]);
});

test("学生の 地図は 先生の 決めた 並びに なる。隠した ステージには 入れない", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page, { "hidden-stages": "gomi", "order-request": "ame.irai.shitsumon" }, false);
  await page.goto("/stages?view=area");
  await expect(page.getByTestId("stage-path-map")).toBeVisible();
  const spots = await page.evaluate(() => (window as unknown as Win).__town.allSpots());
  const ids = spots.map((s) => s.id);
  expect(ids).not.toContain("gomi");
  expect(ids).toContain("kyuryo");
  expect(
    spots
      .filter((s) => s.areaId === "request")
      .map((s) => s.id)
      .slice(0, 2),
  ).toEqual(["ame", "irai"]);
  await page.goto("/stage/gomi");
  await page.waitForURL(/\/stages/);
  expect(errors).toEqual([]);
});

test("設定が 無い ときは、給料明細は 学生の 地図に 出ない", async ({ page }) => {
  await open(page, {}, false);
  await page.goto("/stages?view=area");
  await expect(page.getByTestId("stage-path-map")).toBeVisible();
  const spots = await page.evaluate(() => (window as unknown as Win).__town.allSpots());
  expect(spots.map((s) => s.id)).not.toContain("kyuryo");
  await page.goto("/stage/kyuryo");
  await page.waitForURL(/\/stages/);
});
