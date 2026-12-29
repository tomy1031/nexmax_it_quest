import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { passWordPreview } from "./helpers";

/** 打ち合わせの 前の 見本の 数（教材から 読む）。 */
const KICKOFF_EXAMPLES = (
  JSON.parse(
    readFileSync(new URL("../content/meetings/aoba-kickoff.json", import.meta.url), "utf8"),
  ) as { lesson: { examples: unknown[] } }
).lesson.examples.length;

const settingsToggle = (page: Page) => page.getByTestId("settings-dialogue-audio");
const lineCount = (page: Page) =>
  page.evaluate(() => (window as Window & { __fakeSpeak?: string[] }).__fakeSpeak?.length ?? 0);

async function role(page: Page, id: string | null, isAdmin = false) {
  // 再生経路の試験用。本物のDBを使わず、確認後の状態から始める。
  const modulePath = "/src/lib/auth.ts";
  await page.waitForFunction(async (p) => {
    const { useAuth } = await import(p);
    return useAuth.getState().ready;
  }, modulePath);
  await page.evaluate(
    async ({ modulePath, id, isAdmin }) => {
      const { useAuth } = await import(modulePath);
      useAuth.setState({ session: id ? { user: { id } } : null, isAdmin });
    },
    { modulePath, id, isAdmin },
  );
}

test("狭い画面で全員が読み上げを切り替え、設定・役割・消音を優先できる", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  // 台本、HUD、設定画面は本物。ここでは描画だけ省いて、音の試験をGPUに依存させない。
  await page.route("**/src/three/World.tsx*", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      // 読み込みの 画面（src/ui/LoadingCover.tsx）は 最初の 描画を 待つので、描いた ことだけは 知らせる
      body: "export function World({ pendingFrame, onReady }) { if (pendingFrame) setTimeout(() => onReady(pendingFrame), 0); return null; }",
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
  await role(page, null);
  await expect(settingsToggle(page)).not.toBeChecked();
  await settingsToggle(page).check();
  await role(page, "teacher-a", true);
  await expect(settingsToggle(page)).toBeChecked();
  await settingsToggle(page).uncheck();
  await page.reload();
  await role(page, "teacher-a", true);
  await expect(settingsToggle(page)).not.toBeChecked();
  await role(page, "teacher-b", true);
  await expect(settingsToggle(page)).toBeChecked();
  await role(page, "student");
  await expect(settingsToggle(page)).not.toBeChecked();
  await role(page, null);
  await expect(settingsToggle(page)).toBeChecked();

  await page.goto("/stage/stage1?fast=1&from=s00-yoru");
  await role(page, "student");
  // 前の 日の 夜は、日付と 時間の 札（src/ui/hud/TimeCard.tsx）の あとに 言葉の 予告が 出る。
  // 3D を 省いて いるので、場面の 用意は 台本の 待ちの 15秒が 過ぎてから 進む
  await page.getByTestId("time-card-next").click({ timeout: 60_000 });
  await passWordPreview(page);
  const line = page.getByTestId("dialogue");
  const hud = page.getByTestId("hud-dialogue-audio");
  await expect(page.getByTestId("hud-speak-speed")).toHaveAttribute("data-speed", "0.75");
  await expect(hud).toHaveAttribute("aria-checked", "false");
  await expect(line).toContainText("あしたは");
  expect(await lineCount(page)).toBe(0);
  await page.getByTestId("dialogue-speak").click();
  await expect.poll(() => lineCount(page)).toBe(1);

  await hud.press("Space");
  await expect(hud).toHaveAttribute("aria-checked", "true");
  await expect.poll(() => lineCount(page)).toBe(2);
  await expect(line).toContainText("あしたは"); // スペースでセリフを進めない
  await hud.press("Enter");
  await expect(hud).toHaveAttribute("aria-checked", "false");
  await page.getByTestId("dialogue-next").click();
  await expect(line).toContainText("あっ、メッセージが");
  expect(await lineCount(page)).toBe(2);
  await role(page, "teacher-b", true);
  await expect(hud).toHaveAttribute("aria-checked", "true");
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
      useSettings.getState().setSettings({ sound: false, textScale: 1.3 });
      const { usePlay } = await import(playPath);
      const next = { who: "nexmax", text: "音の テストです。" };
      usePlay.setState((s: { log: unknown[] }) => ({
        line: next,
        log: [...s.log, next],
        objective: {
          text: "ヘンディさんの メッセージを 読もう",
          lines: [],
          hints: [],
          arrow: true,
        },
      }));
    },
    { storePath, playPath },
  );
  await expect(line).toContainText("テストです。");
  await expect(hud).toContainText(/音(?:おと)?なし/);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  expect(await lineCount(page)).toBe(3);
  const buttons = await Promise.all(
    [hud, page.getByTestId("hud-nippo"), page.getByTestId("hud-menu")].map((l) => l.boundingBox()),
  );
  const target = (await page.getByTestId("objective").boundingBox())!;
  for (const b of buttons) {
    expect(b).not.toBeNull();
    expect(b!.x).toBeGreaterThanOrEqual(0);
    expect(b!.x + b!.width).toBeLessThanOrEqual(320);
    expect(b!.y + b!.height).toBeLessThanOrEqual(target.y);
  }

  // 会話のスペースキー捕捉がボタンの操作やマイク許可に割り込まない。
  for (const panel of [
    { id: "talk", mode: "hendy", testId: "talk-panel" },
    { id: "meeting", mode: "aoba-kickoff", testId: "meeting-panel" },
  ]) {
    await page.evaluate(
      async ({ playPath, panel }) => {
        const { usePlay } = await import(playPath);
        usePlay.setState({ line: null, panel: { id: panel.id, mode: panel.mode } });
      },
      { playPath, panel },
    );
    if (panel.id === "meeting") {
      await page.getByTestId("meeting-lesson-go").click();
      for (let i = 0; i < KICKOFF_EXAMPLES; i += 1) {
        await page.getByTestId("meeting-quiz-good").click();
        await page.getByTestId("meeting-quiz-next").click();
      }
    }
    await expect(page.getByTestId(panel.testId)).toBeVisible();
    const before = await hud.getAttribute("aria-checked");
    await hud.press("Space");
    await expect(hud).toHaveAttribute("aria-checked", before === "true" ? "false" : "true");
    expect(await lineCount(page)).toBe(3);
  }
  // ステージ側のON/OFFも、再読み込み後に同じアカウントの設定へ反映される。
  const last = await hud.getAttribute("aria-checked");
  await page.goto("/settings");
  await role(page, "teacher-b", true);
  await expect(settingsToggle(page)).toHaveJSProperty("checked", last === "true");
});
