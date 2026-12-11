import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * 章の おわりの 報告（docs/design/06_報告と復習.md）。
 * 台本を 通さずに、画面だけを 出して 確かめる（window.__quest.openPanel。ステージ2の 長い 仕事を 通さない）。
 * - 3文: 理由を 空で 送る → 不合格（理由が ✕）→ 書き足して 送る → 合格・返事・つぎへ（キーが 無いので きまり）
 * - にせの AI の 答えの とおりに 出る
 * - 1文: キーワードの 無い 文 → 不合格 → 直して 合格 → 3文に チャレンジ
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type AnswerRow = { kind: string; item_id: string; result: string; try: number; judge: string };
/** 答えの 記録（10秒に 1回 まとめて にせの DB に 送られる ので、少し 待って から 取る）。 */
const answers = async (page: Page): Promise<AnswerRow[]> => {
  await page.waitForTimeout(11000);
  return (await page.evaluate(() => window.__fakeProgress?.answers ?? [])) as AnswerRow[];
};

const open = async (page: Page, fake?: unknown) => {
  // にせの DB（答えの 記録が ここに 入る）
  await page.addInitScript(() => {
    window.__fakeProgress = { rows: [] } as never;
  });
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { sound: false, furigana: true, quality: "low", geminiKey: "" },
        version: 1,
      }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    g.state.wrapReports = {};
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });
  await page.goto("/stage/stage2?fast=1&from=s02-bug-work");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  if (fake)
    await page.evaluate((f) => {
      (window as unknown as { __fakeDecision: unknown }).__fakeDecision = f;
    }, fake);
  await page.evaluate(() =>
    (
      window as unknown as { __quest: { openPanel: (id: string, mode: string) => void } }
    ).__quest.openPanel("wrap-report", "stage2-day"),
  );
  await expect(page.getByTestId("wrap-report")).toBeVisible();
};

test("3文: 理由を 空で 送ると 不合格、書き足すと 合格", async ({ page }) => {
  test.setTimeout(3 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page);
  await page.screenshot({ path: `${SHOTS}/report-choose.png` });

  await page.getByTestId("wrap-choose-three").click();
  await page.getByTestId("wrap-three-input-result").fill("バグを 見つけて 報告しました。");
  await page.getByTestId("wrap-three-input-next").fill("次は、ログイン画面を テストします。");
  await page.getByTestId("wrap-send").click();
  await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("wrap-item-reason")).toHaveAttribute("data-status", "missing");
  await expect(page.getByTestId("wrap-item-result")).toHaveAttribute("data-status", "ok");
  await expect(page.getByTestId("wrap-source")).toHaveAttribute("data-source", "rule");
  await page.screenshot({ path: `${SHOTS}/report-three-fail.png` });

  // 書いた 文は 消えて いない
  await expect(page.getByTestId("wrap-three-input-result")).toHaveValue(
    "バグを 見つけて 報告しました。",
  );
  await page.getByTestId("wrap-three-input-reason").fill("合計が 変わらなかったからです。");
  await page.getByTestId("wrap-send").click();
  await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("wrap-source")).toHaveAttribute("data-source", "rule");
  await expect(page.getByTestId("wrap-reply")).toContainText("ありがとうございます");
  await expect(page.getByTestId("wrap-try-three")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/report-three-pass.png` });

  await page.getByTestId("wrap-next").click();
  await expect(page.getByTestId("wrap-report")).toHaveCount(0);
  const saved = await page.evaluate(() => {
    const g = JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}");
    return g.state?.wrapReports?.["stage2-day"]?.mode;
  });
  expect(saved).toBe("three");
  expect(errors).toEqual([]);

  // 先生の 画面へ: 3つの 欄ごとに 1行。理由は 1回目 ✕・2回目 ○。同じ 答えが 重なって いない
  const rows = await answers(page);
  expect(rows.every((r) => r.kind === "write" && r.judge === "rule")).toBe(true);
  const reason = rows.filter((r) => r.item_id === "wrap:stage2-day:reason");
  expect(reason.map((r) => [r.try, r.result])).toEqual([
    [1, "ng"],
    [2, "ok"],
  ]);
  expect(rows.filter((r) => r.item_id === "wrap:stage2-day:result")).toHaveLength(2);
  expect(rows.filter((r) => r.item_id === "wrap:stage2-day:next")).toHaveLength(2);
  expect(rows).toHaveLength(6);
});

test("にせの AI の 答えの とおりに 出る", async ({ page }) => {
  test.setTimeout(3 * 60 * 1000);
  await open(page, {
    wrapReport: [
      {
        items: { result: "ok", reason: "partial", next: "ok" },
        polite: false,
        passed: false,
        source: "ai",
      },
      {
        items: { result: "ok", reason: "ok", next: "ok" },
        polite: true,
        passed: true,
        source: "ai",
      },
    ],
  });
  await page.getByTestId("wrap-choose-three").click();
  // 決まりでは 合格に なる 文でも、AI の 答えが 先
  await page.getByTestId("wrap-three-input-result").fill("バグを 報告しました。");
  await page.getByTestId("wrap-three-input-reason").fill("変わらなかったからです。");
  await page.getByTestId("wrap-three-input-next").fill("次は、テストします。");
  await page.getByTestId("wrap-send").click();
  await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("wrap-item-reason")).toHaveAttribute("data-status", "partial");
  await expect(page.getByTestId("wrap-polite")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("wrap-source")).toHaveAttribute("data-source", "ai");

  await page.getByTestId("wrap-send").click();
  await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("wrap-source")).toHaveAttribute("data-source", "ai");

  // AI が 判定した ことが 記録に 残る（理由は 1回目 △ → 2回目 ○）
  const rows = await answers(page);
  expect(rows.every((r) => r.judge === "ai")).toBe(true);
  expect(rows.filter((r) => r.item_id === "wrap:stage2-day:reason").map((r) => r.result)).toEqual([
    "part",
    "ok",
  ]);
});

test("1文: キーワードの 無い 文は 不合格、直すと 合格して 3文にも チャレンジ できる", async ({
  page,
}) => {
  test.setTimeout(3 * 60 * 1000);
  await open(page);
  await page.getByTestId("wrap-choose-one").click();
  await page.getByTestId("wrap-one-input").fill("今日は とても 楽しかったです。");
  await page.getByTestId("wrap-send").click();
  await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "false");
  await expect(page.getByTestId("wrap-verdict")).toContainText("まだ");
  await page.screenshot({ path: `${SHOTS}/report-one-fail.png` });

  await page.getByTestId("wrap-one-input").fill("バグを 報告しました。");
  await page.getByTestId("wrap-send").click();
  await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("wrap-try-three")).toBeVisible();
  {
    const rows = await answers(page);
    expect(rows.map((r) => [r.item_id, r.kind, r.result, r.try])).toEqual([
      ["wrap:stage2-day:one", "write", "ng", 1],
      ["wrap:stage2-day:one", "write", "ok", 2],
    ]);
  }
  await page.screenshot({ path: `${SHOTS}/report-one-pass.png` });

  await page.getByTestId("wrap-try-three").click();
  await expect(page.getByTestId("wrap-three-input-reason")).toBeVisible();
  await page.getByTestId("wrap-reselect").click();
  await expect(page.getByTestId("wrap-choose-one")).toBeVisible();
});
