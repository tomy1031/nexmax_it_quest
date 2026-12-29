import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * 先生の 画面（docs/design/05_先生の画面.md）。にせの DB（window.__fakeProgress）で 確かめる。
 * 1. 管理者の 画面の「進み具合」の タブに 表・止まって いる 人・つまずいた 言葉が 出る。「設定」の タブで「今日は ここまで」を 保存できる。
 * 2. 「今日は ここまで」で 次の 場面の 入口で 止まり、先生が 開けると「もう一度 たしかめる」で 進む。
 *    進むと、にせの DB に 場面の 始めと 終わりの 行が 入る。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Row = {
  stage_id: string;
  section_id: string;
  finished_at: string | null;
  started_at?: null;
};
type Play = {
  sectionId: string;
  line: unknown;
  verdict: unknown;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
  lock: { sectionId: string } | null;
};

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, arg?: unknown) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: unknown) => void> }).__quest[
        f as string
      ]?.(a),
    [fn, arg] as const,
  );
const sentRows = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __fakeProgress: { rows: Row[] } }).__fakeProgress.rows,
  );

async function setupStudent(page: Page) {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });
}

test("管理者の 画面に クラスの 進み具合が 出て、今日は ここまでを 保存できる", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
    const r = (o: Record<string, unknown>) => ({
      stage_id: "stage1",
      started_at: null,
      finished_at: null,
      hint_level: 0,
      wrong: 0,
      words: {},
      check_ok: null,
      check_total: null,
      updated_at: null,
      ...o,
    });
    document.cookie = "fixture-instructor=1; path=/";
    (window as unknown as { __fakeProgress: unknown }).__fakeProgress = {
      rows: [],
      openUntil: {},
      classRows: [
        // ソク: s01〜s02 を 終えて、s03 で 12分 止まって いる
        r({
          profile_id: "p1",
          display_name: "ソク",
          section_id: "s01-wake",
          started_at: ago(40),
          finished_at: ago(35),
          updated_at: ago(35),
        }),
        r({
          profile_id: "p1",
          display_name: "ソク",
          section_id: "s00-yoru",
          started_at: ago(34),
          finished_at: ago(20),
          updated_at: ago(20),
          hint_level: 2,
          wrong: 1,
          check_ok: 2,
          check_total: 3,
          words: { teikiken: 3 },
        }),
        r({
          profile_id: "p1",
          display_name: "ソク",
          section_id: "s03-dress",
          started_at: ago(12),
          updated_at: ago(2),
          hint_level: 3,
          words: { nyushashiki: 4 },
        }),
        // ダラ: s01 の とちゅう（1分）
        r({
          profile_id: "p2",
          display_name: "ダラ",
          section_id: "s01-wake",
          started_at: ago(1),
          updated_at: ago(1),
          words: { teikiken: 4 },
        }),
        // まだ 始めて いない 人
        r({ profile_id: "p3", display_name: "リナ", stage_id: null, section_id: null }),
      ],
    };
  });

  await page.goto("/admin");
  // 進み具合は「進み具合」の タブ、「今日は ここまで」は「設定」の タブ
  await page.getByTestId("admin-tab-progress").click();
  const table = page.getByTestId("admin-class-table");
  await expect(table).toBeVisible();
  await expect(page.getByTestId("admin-class-row")).toHaveCount(3);

  const sok = page.getByTestId("admin-class-row").filter({ hasText: "ソク" });
  await expect(sok.locator('[data-state="done"]')).toHaveCount(2);
  await expect(sok.locator('[data-state="doing"]')).toHaveCount(1);
  await expect(sok.locator('[data-current="true"]')).toHaveCount(1);
  await expect(sok.locator('[data-current="true"]')).toContainText("▶");
  await expect(sok).toContainText("✓");
  await expect(sok).toContainText("💡2");
  await expect(sok).toContainText("✕1");
  await expect(sok).toContainText("★2/3");
  await expect(sok).toContainText("💡3");
  // 0 の 数は 出さない
  const dara = page.getByTestId("admin-class-row").filter({ hasText: "ダラ" });
  await expect(dara).not.toContainText("💡");
  await expect(dara).not.toContainText("✕");
  const rina = page.getByTestId("admin-class-row").filter({ hasText: "リナ" });
  // ステージ1の 節の 数（2026-12-27 の 見直しで 5つ 減らして 15）
  await expect(rina.locator('[data-state="none"]')).toHaveCount(15);

  // 止まって いる 人: ソク（12分）だけ。ダラ（1分）は 出ない
  const stuck = page.getByTestId("admin-class-stuck-item");
  await expect(stuck).toHaveCount(1);
  await expect(stuck).toContainText("ソク");
  await expect(stuck).toContainText("12");

  // つまずいた 言葉: 定期券（2人）が 先、入社式（1人）
  const words = page.getByTestId("admin-class-word");
  await expect(words).toHaveCount(2);
  await expect(words.nth(0)).toContainText("2");
  await expect(words.nth(0)).toContainText("券");
  await expect(words.nth(1)).toContainText("1");

  await expect(page.getByTestId("admin-class-updated")).toBeVisible();
  await page.getByTestId("admin-class").scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  await page.getByTestId("admin-class").screenshot({ path: `${SHOTS}/teacher-class.png` });

  // 今日は ここまで: ステージ1を s10 まで にして 保存
  await page.getByTestId("admin-tab-settings").click();
  await page.getByTestId("admin-lock-stage1").selectOption("s10-hommachi");
  await page.getByTestId("admin-lock-save").click();
  await expect(page.getByTestId("admin-lock-message")).toBeVisible();
  const saved = await page.evaluate(
    () =>
      (window as unknown as { __fakeProgress: { openUntil: unknown } }).__fakeProgress.openUntil,
  );
  expect(saved).toEqual({ stage1: "s10-hommachi" });
  await page.getByTestId("admin-lock").screenshot({ path: `${SHOTS}/teacher-lock-admin.png` });

  expect(errors).toEqual([]);
});

test("今日は ここまでで 止まり、先生が 開けると 進む。進み具合が 送られる", async ({ page }) => {
  test.setTimeout(6 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    (window as unknown as { __fakeProgress: unknown }).__fakeProgress = {
      rows: [],
      openUntil: { stage1: "s10-hommachi" },
    };
  });
  // 15秒ごとの 自動の 確かめを 止める（手で 押す 前に 自動で 開いて、ボタンが 消える ことが ある）。
  // ここで 見るのは「もう一度 たしかめる」を 押した とき
  await page.addInitScript(() => {
    const original = window.setInterval.bind(window);
    window.setInterval = ((fn: TimerHandler, ms?: number, ...args: unknown[]) =>
      original(ms === 15_000 ? () => {} : fn, ms, ...args)) as typeof window.setInterval;
  });
  await setupStudent(page);

  await page.goto("/stage/stage1?fast=1&from=s10-hommachi");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  // s10 を 終わりまで 進める（中央線の 階段は 合図で 押す）→ s13 の 入口で 止まる
  const lock = page.getByTestId("lock");
  for (let i = 0; i < 120; i += 1) {
    const p = await play(page);
    if (p.lock) break;
    if (p.wordPreview || p.wordCheck) await quest(page, "closeWords");
    else if (p.line || p.verdict) await quest(page, "advance");
    else if (p.waitingFor === "click:stairs-C") await quest(page, "emit", "click:stairs-C");
    await page.waitForTimeout(250);
  }
  await expect(lock).toBeVisible();
  expect((await play(page)).lock?.sectionId).toBe("s13-awaza");
  expect((await play(page)).sectionId).toBe("s10-hommachi");

  // 場面の 始めと 終わりが 送られた（s13 は まだ 送られない）
  let rows = await sentRows(page);
  const s10 = rows.filter((r) => r.section_id === "s10-hommachi");
  expect(s10.some((r) => r.finished_at === null && r.started_at === null)).toBe(true);
  expect(s10.some((r) => r.finished_at !== null)).toBe(true);
  expect(rows.some((r) => r.section_id === "s13-awaza")).toBe(false);

  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/teacher-lock.png` });

  // まだ 開いて いない
  await page.getByTestId("lock-retry").click();
  await expect(page.getByTestId("lock-still")).toBeVisible();

  // ことばノートを 見て もどる
  await page.getByTestId("lock-words").click();
  await expect(page.getByTestId("wordbook")).toBeVisible();
  await page.getByTestId("lock-words-close").click();
  await expect(page.getByTestId("lock-retry")).toBeVisible();

  // 先生が 開けた → もう一度 たしかめる → s13 へ 進む
  await page.evaluate(() => {
    (window as unknown as { __fakeProgress: { openUntil: unknown } }).__fakeProgress.openUntil = {
      stage1: "s13-awaza",
    };
  });
  await page.getByTestId("lock-retry").click();
  await expect(lock).toHaveCount(0);
  await expect.poll(async () => (await play(page)).sectionId).toBe("s13-awaza");
  await expect
    .poll(async () => (await sentRows(page)).some((r) => r.section_id === "s13-awaza"))
    .toBe(true);
  rows = await sentRows(page);
  expect(rows.every((r) => r.stage_id === "stage1")).toBe(true);

  expect(errors).toEqual([]);
});
