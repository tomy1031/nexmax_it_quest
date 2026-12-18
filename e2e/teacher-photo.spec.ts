import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * 顔写真を 先生に 見せる（docs/design/05_先生の画面.md §13）。にせの DB（window.__fakeProgress）で 確かめる。
 * 写真は 単色の にせの 画像だけ（本人・学生の 写真は 使わない）。
 * 1. ログインした 生徒（にせの DB）: 画像を 選ぶと 小さな webp が 送られ、「写真を 消す」で サーバーからも 消える。
 * 2. ログインして いない 生徒: 送らない（「ログインして から」の 説明が 出る）。
 * 3. 先生: 進み具合の 一覧で、名前の となりに 顔写真（無い 学生は 頭文字の 丸）。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });
const FAKE_ID = "00000000-0000-4000-8000-000000000001";

type Fake = {
  photoUploads?: { path: string; type: string; size: number; width: number }[];
  photoDeletes?: string[];
};

async function setupStudent(page: Page, fake: boolean) {
  await page.addInitScript((withFake) => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
    if (withFake) (window as unknown as { __fakeProgress: unknown }).__fakeProgress = { rows: [] };
  }, fake);
}

/** 単色の にせの 写真（PNG 640×480）。 */
async function fakePhoto(page: Page): Promise<Buffer> {
  const data = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 640;
    c.height = 480;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#8fc9b9";
    ctx.fillRect(0, 0, 640, 480);
    return c.toDataURL("image/png").split(",")[1]!;
  });
  return Buffer.from(data, "base64");
}

const fakeDb = (page: Page) =>
  page.evaluate(() => (window as unknown as { __fakeProgress: Fake }).__fakeProgress);

test("ログインした 生徒が 写真を 選ぶと 先生に 送られ、消すと サーバーからも 消える", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setupStudent(page, true);
  await page.goto("/settings");

  const teacher = page.getByTestId("settings-photo-teacher");
  await expect(teacher).toBeVisible({ timeout: 20000 });
  await expect(teacher).toContainText("見");
  await expect(page.getByTestId("settings-photo-note")).toContainText("学生");

  await page
    .locator('input[type="file"][accept="image/*"]')
    .setInputFiles({ name: "face.png", mimeType: "image/png", buffer: await fakePhoto(page) });
  const status = page.getByTestId("settings-photo-send");
  await expect(status).toHaveAttribute("data-state", "sent", { timeout: 15000 });

  const up = (await fakeDb(page)).photoUploads ?? [];
  expect(up).toHaveLength(1);
  expect(up[0]!.path).toBe(`${FAKE_ID}/face.webp`);
  expect(up[0]!.type).toBe("image/webp");
  expect(up[0]!.width).toBe(256);
  expect(up[0]!.size).toBeLessThan(100 * 1024);

  await status.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/teacher-photo-settings.png` });

  await page.getByTestId("settings-photo-delete").click();
  await expect(status).toHaveAttribute("data-state", "deleted");
  expect((await fakeDb(page)).photoDeletes).toEqual([`${FAKE_ID}/face.webp`]);
  await expect(page.getByTestId("settings-photo-delete")).toHaveCount(0);
  const hasPhoto = await page.evaluate(
    () => JSON.parse(localStorage.getItem("nexmax-it-quest:game")!).state.profile.hasPhoto,
  );
  expect(hasPhoto).toBe(false);
  await status.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/teacher-photo-settings-deleted.png` });
  expect(errors).toEqual([]);
});

test.describe("ログインして いない 生徒", () => {
  // ほかの テストは ログイン済みの 状態で はじまる（playwright.config.ts）。ここだけ ログインの 保存を 空に する
  test.use({ storageState: { cookies: [], origins: [] } });

  test("ログインして いない 生徒の 写真は 送らない", async ({ page }) => {
    await setupStudent(page, false);
    await page.goto("/settings");
    const note = page.getByTestId("settings-photo-note");
    await expect(note).toContainText("ログイン", { timeout: 20000 });
    await page
      .locator('input[type="file"][accept="image/*"]')
      .setInputFiles({ name: "face.png", mimeType: "image/png", buffer: await fakePhoto(page) });
    await expect(page.getByTestId("settings-photo-delete")).toBeVisible();
    await page.waitForTimeout(500);
    await expect(page.getByTestId("settings-photo-send")).toHaveCount(0);
    await note.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/teacher-photo-settings-local.png` });
  });
});

test("先生の 進み具合の 一覧で、名前の となりに 顔写真が 出る", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
    const r = (o: Record<string, unknown>) => ({
      stage_id: "stage1",
      started_at: ago(5),
      finished_at: null,
      hint_level: 0,
      wrong: 0,
      words: {},
      check_ok: null,
      check_total: null,
      updated_at: ago(1),
      ...o,
    });
    // 単色の にせの 写真（SVG）
    const solid = (color: string) =>
      `data:image/svg+xml,${encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="${color}"/></svg>`,
      )}`;
    document.cookie = "fixture-instructor=1; path=/";
    (window as unknown as { __fakeProgress: unknown }).__fakeProgress = {
      rows: [],
      openUntil: {},
      classRows: [
        r({ profile_id: "p1", display_name: "ソク", section_id: "s01-wake" }),
        r({ profile_id: "p2", display_name: "ダラ", section_id: "s02-nmchat" }),
        r({ profile_id: "p3", display_name: "リナ", stage_id: null, section_id: null }),
      ],
      classPhotos: { p1: solid("#8fc9b9"), p3: solid("#f2b8a0") },
    };
  });
  await page.goto("/admin");
  await page.getByTestId("admin-tab-progress").click();
  await expect(page.getByTestId("admin-class-row")).toHaveCount(3, { timeout: 20000 });
  const row = (name: string) => page.getByTestId("admin-class-row").filter({ hasText: name });
  await expect(row("ソク").getByTestId("admin-class-photo")).toBeVisible();
  await expect(row("リナ").getByTestId("admin-class-photo")).toBeVisible();
  await expect(row("ダラ").getByTestId("admin-class-photo")).toHaveCount(0);
  await expect(row("ダラ").getByTestId("admin-class-nophoto")).toHaveText("ダ");
  await page.getByTestId("admin-class-table").scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page
    .getByTestId("admin-class-table")
    .screenshot({ path: `${SHOTS}/teacher-photo-class.png` });
  expect(errors).toEqual([]);
});
