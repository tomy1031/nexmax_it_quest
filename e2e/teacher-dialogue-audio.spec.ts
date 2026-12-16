import { expect, test, type Page } from "@playwright/test";

const teacherToggle = (page: Page) => page.getByTestId("settings-teacher-dialogue-audio");
const lineCount = (page: Page) =>
  page.evaluate(() => (window as Window & { __fakeSpeak?: string[] }).__fakeSpeak?.length ?? 0);

async function role(page: Page, id: string | null, isAdmin = false) {
  // 再生経路の試験用。本物のDBを使わず、確認後の状態から始める。
  const modulePath = "/src/lib/auth.ts";
  await page.evaluate(
    async ({ modulePath, id, isAdmin }) => {
      const { useAuth } = await import(modulePath);
      useAuth.setState({ session: id ? { user: { id } } : null, isAdmin });
    },
    { modulePath, id, isAdmin },
  );
}

test("講師のセリフだけ自動で読み、設定と共通の消音を優先する", async ({ page }) => {
  // 台本、HUD、設定画面は本物。ここでは描画だけ省いて、音の試験をGPUに依存させない。
  await page.route("**/src/three/World.tsx*", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: "export function World() { return null; }",
    }),
  );
  await page.addInitScript(() => {
    Object.assign(window, { __fakeSpeak: [] });
    const mute = localStorage.getItem("nexmax-it-quest:settings");
    if (!mute)
      localStorage.setItem(
        "nexmax-it-quest:settings",
        JSON.stringify({ state: { sound: true, quality: "low", qualityChosen: true }, version: 1 }),
      );
    if (!localStorage.getItem("nexmax-it-quest:game"))
      localStorage.setItem(
        "nexmax-it-quest:game",
        JSON.stringify({ state: { profile: { name: "テスト", nickname: "テスト" } }, version: 3 }),
      );
  });
  await page.goto("/settings");
  await expect(teacherToggle(page)).toHaveCount(0);
  await role(page, "teacher-a", true);
  await expect(teacherToggle(page)).toBeChecked();
  await teacherToggle(page).uncheck();
  await page.reload();
  await role(page, "teacher-a", true);
  await expect(teacherToggle(page)).not.toBeChecked();
  await role(page, "teacher-b", true);
  await expect(teacherToggle(page)).toBeChecked();
  await role(page, "teacher-a", true);
  await teacherToggle(page).check();
  await role(page, "student");
  await expect(teacherToggle(page)).toHaveCount(0);

  await page.goto("/stage/stage1?fast=1&from=s00-yoru");
  await role(page, "student");
  await page.getByTestId("word-preview-go").click();
  const line = page.getByTestId("dialogue");
  await expect(line).toContainText("あしたは");
  expect(await lineCount(page)).toBe(0);
  await page.getByTestId("dialogue-speak").click();
  await expect.poll(() => lineCount(page)).toBe(1);

  await role(page, "teacher-a", true);
  // 今の文か、次に進んで表示した文を、講師の設定で読む。
  await expect.poll(() => lineCount(page)).toBe(2);
  await page.getByTestId("dialogue-next").click();
  await expect(line).toContainText("あっ、メッセージが");
  await expect.poll(() => lineCount(page)).toBe(3);
  // 前のセリフへ戻る操作では、自動で読み返さない。
  await page.getByTestId("dialogue-back").click();
  await expect(line).toContainText("あしたは");
  expect(await lineCount(page)).toBe(3);

  const storePath = "/src/lib/store.ts";
  const playPath = "/src/stages/play-store.ts";
  await page.evaluate(
    async ({ storePath, playPath }) => {
      const { useSettings } = await import(storePath);
      useSettings.getState().setSettings({ sound: false });
      const { usePlay } = await import(playPath);
      const next = { who: "nexmax", text: "音の テストです。" };
      usePlay.setState((s: { log: unknown[] }) => ({ line: next, log: [...s.log, next] }));
    },
    { storePath, playPath },
  );
  await expect(line).toContainText("テストです。");
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  expect(await lineCount(page)).toBe(3);
});
