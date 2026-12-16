import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * 先生が 授業で エリアを 開く（docs/design/05_先生の画面.md §13・13_週ごとの並び.md §14）。にせの DB（window.__fakeProgress）で 確かめる。
 * 1. 管理者の 画面の「設定」の「今日は ここまで」で、エリアの 札に ✓ を 付けて 保存すると、open_until に「area-エリアの id」が 入る。
 * 2. 前の 週を 終えて いない 学生も、先生が 開いた エリアの ステージに 入れる。光る 所は その エリアの 先頭。
 *    先生が 開いて いない ときは、今までどおり ロック。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

async function setupStudent(page: Page) {
  await page.goto("/");
  await page.evaluate(() => {
    const at = "2027-04-01T09:00:00.000Z";
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: {
          profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false },
          // 入社の 日の 最初だけ クリアした 学生（第3週・第4週の エリアは まだ 開いて いない）
          stages: { stage1: { cleared: true, clearedAt: at } },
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
  });
}

test("管理者の 画面で 授業の エリアを 開いて 保存できる", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    document.cookie = "fixture-instructor=1; path=/";
    (window as unknown as { __fakeProgress: unknown }).__fakeProgress = {
      admin: true,
      rows: [],
      openUntil: { stage1: "s12-train-chuo" },
      classRows: [],
    };
  });
  await page.goto("/admin");
  await page.getByTestId("admin-tab-settings").click();
  const box = page.getByTestId("admin-area-open");
  await expect(box).toBeVisible();
  // 画面に 出る エリア（ステージの ある エリア）が 全部 並ぶ
  await expect(box.locator('input[type="checkbox"]')).toHaveCount(9);
  await expect(page.getByTestId("admin-area-open-request")).not.toBeChecked();
  await page.getByTestId("admin-area-open-request").check();
  await page.getByTestId("admin-area-open-protect").check();
  await page.getByTestId("admin-area-open-protect").uncheck();
  await page.getByTestId("admin-lock-save").click();
  await expect(page.getByTestId("admin-lock-message")).toBeVisible();
  const saved = await page.evaluate(
    () =>
      (window as unknown as { __fakeProgress: { openUntil: unknown } }).__fakeProgress.openUntil,
  );
  // 「今日は ここまで」の 設定は そのまま 残る
  expect(saved).toEqual({ stage1: "s12-train-chuo", "area-request": "open" });
  await box.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.getByTestId("admin-lock").screenshot({ path: `${SHOTS}/class-area-open-admin.png` });
  expect(errors).toEqual([]);
});

test("先生が 開いた エリアには、前の 週が 終わって いない 学生も 入れる", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    // 先生の 設定（テストの 中で 書きかえる ため、ページを 読み直しても 残る sessionStorage に 置く）
    const open = sessionStorage.getItem("fake-open-until") ?? '{"area-request":"open"}';
    (window as unknown as { __fakeProgress: unknown }).__fakeProgress = {
      rows: [],
      openUntil: JSON.parse(open),
    };
  });
  await setupStudent(page);
  await page.goto("/stages?view=area");
  await page.waitForFunction(() => Boolean((window as unknown as { __town?: unknown }).__town));

  // はじめに 開くのは 先生が 開いた エリア（たのまれた 仕事）。光るのは その 先頭（依頼）
  await expect(page.getByTestId("area-tab-request")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-next="true"][data-testid^="area-tab-"]')).toHaveCount(1);
  await expect(page.getByTestId("area-tab-request")).toHaveAttribute("data-next", "true");
  await expect(page.getByTestId("stage-tab-irai")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("stage-card-irai")).toHaveAttribute("data-locked", "false");
  await page.getByTestId("stage-tab-shitsumon").click();
  await expect(page.getByTestId("stage-card-shitsumon")).toHaveAttribute("data-locked", "false");
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/class-area-open-student.png` });

  // 開いて いない エリア（会社の データを 守る）は ロックの まま
  await page.getByTestId("area-tab-protect").click();
  await page.getByTestId("stage-tab-security").click();
  await expect(page.getByTestId("stage-card-security")).toHaveAttribute("data-locked", "true");

  // 先生が 閉じると、今までどおり ロック
  await page.evaluate(() => sessionStorage.setItem("fake-open-until", "{}"));
  await page.goto("/stages?area=request");
  await page.getByTestId("stage-tab-irai").click();
  await expect(page.getByTestId("stage-card-irai")).toHaveAttribute("data-locked", "true");
  expect(errors).toEqual([]);
});
