import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * 画質の 自動の 切りかえ（docs/design/12_日本の3D素材.md「画質の切りかえ」）。
 * テストの ブラウザ（navigator.webdriver）では 自動では 動かないので、テストの 入口（window.__qualityAuto）から ためす。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type QA = {
  pick: (info: { renderer?: string; deviceMemory?: number; cores?: number }) => string;
  apply: (info: { renderer?: string; deviceMemory?: number; cores?: number }) => void;
  showCard: () => void;
  state: () => { quality: string; qualityChosen: boolean; qualityAuto: boolean; slow: boolean };
};
type Q = {
  play: () => Record<string, unknown> & { line: unknown };
  advance: () => void;
  closeWords: () => void;
};

/** テストの 入口の 関数を 呼ぶ。 */
const qa = <K extends keyof QA>(page: Page, name: K, arg?: Parameters<QA[K]>[0]) =>
  page.evaluate(
    ([n, a]) => {
      const q = (window as unknown as { __qualityAuto: Record<string, (x?: unknown) => unknown> })
        .__qualityAuto;
      return q[n as string]!(a);
    },
    [name, arg] as const,
  ) as Promise<ReturnType<QA[K]>>;
const state = (page: Page) => qa(page, "state");

async function seed(page: Page) {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "normal" }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });
}

/** セリフ・予告などが 何も 出て いない ところまで 進める。 */
async function untilFree(page: Page) {
  const end = Date.now() + 90_000;
  while (Date.now() < end) {
    const busy = await page.evaluate(() => {
      const q = (window as unknown as { __quest: Q }).__quest;
      const p = q.play();
      if (p.wordPreview || p.wordCheck) q.closeWords();
      if (p.line) q.advance();
      return Boolean(
        p.line ||
        p.choice ||
        p.tip ||
        p.panel ||
        p.verdict ||
        p.dream ||
        p.chapterBanner ||
        p.wordPreview ||
        p.wordCheck ||
        p.wordCard ||
        p.why ||
        p.lock,
      );
    });
    if (!busy) return;
    await page.waitForTimeout(250);
  }
  throw new Error("セリフが 終わらない");
}

test("テストの ブラウザでは 自動で 画質を 変えない／端末の 情報で 決める", async ({ page }) => {
  await seed(page);
  await page.reload();
  // navigator.webdriver なので、はじめの 自動の 判定は しない（今までの テストは normal の まま）
  expect(await state(page)).toMatchObject({ quality: "normal", qualityAuto: false });
  expect(await qa(page, "pick", { renderer: "SwiftShader" })).toBe("low");

  // 入口から 判定を 動かす: 力の 強い 端末なら normal の まま、しるしだけ 立つ
  await qa(page, "apply", { renderer: "NVIDIA", deviceMemory: 8, cores: 8 });
  expect(await state(page)).toMatchObject({ quality: "normal", qualityAuto: true });
  // 2回目は 何も しない（1回だけ）
  await qa(page, "apply", { renderer: "SwiftShader" });
  expect(await state(page)).toMatchObject({ quality: "normal", qualityAuto: true });
});

test("おそい ときの カード: 「軽く する」で low に なり、もう 出ない", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await seed(page);
  await page.goto("/stage/stage1?fast=1&from=s10-hommachi");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  // セリフが 出て いる 間は 出さない
  await page.waitForFunction(() => {
    const q = (window as unknown as { __quest: Q }).__quest;
    return Boolean(q.play().line || q.play().wordPreview);
  });
  await qa(page, "showCard");
  await expect(page.getByTestId("quality-ask")).toHaveCount(0);

  // セリフが 終わったら 出る
  await untilFree(page);
  const card = page.getByTestId("quality-ask");
  await expect(card).toBeVisible();
  await expect(card).toContainText("🐢");
  // ボタンの 字は 白
  for (const id of ["quality-ask-yes", "quality-ask-no"]) {
    const color = await page.getByTestId(id).evaluate((el) => getComputedStyle(el).color);
    expect(color).toBe("rgb(255, 255, 255)");
  }
  await page.screenshot({ path: `${SHOTS}/quality-auto-card.png` });

  await page.getByTestId("quality-ask-yes").click();
  await expect(card).toHaveCount(0);
  expect(await state(page)).toMatchObject({ quality: "low", qualityChosen: true, slow: false });
  const saved = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("nexmax-it-quest:settings") ?? "{}"),
  );
  expect(saved.state).toMatchObject({ quality: "low", qualityChosen: true });

  // もう 一度 合図を 立てても 出ない（学生が 選んだ あと）
  await qa(page, "showCard");
  await page.waitForTimeout(500);
  await expect(page.getByTestId("quality-ask")).toHaveCount(0);
  expect(errors).toEqual([]);
});
