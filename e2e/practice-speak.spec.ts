import { expect, test, type Page } from "@playwright/test";

/**
 * 見本なしの あいさつ・お礼（docs/design/09_チケットと朝礼.md §7-8）と、給料の 使い道の 話（08 §5-8）。
 * 会話の 画面だけを 開いて、声の 道・打つ 道・3回 だめな ときを 通す。
 */
const SHOTS = "e2e-screens";
type Harness = {
  __fakeLive?: { answers: string[] };
  __fakeSpeak?: string[];
  __fakeProgress?: { answers: { result: string }[]; rows: unknown[] };
};

async function openTalk(page: Page, id: string, answers?: string[]) {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.addInitScript((a) => {
    const w = window as unknown as Harness;
    w.__fakeLive = a ? { answers: a } : undefined;
    w.__fakeSpeak = [];
    w.__fakeProgress = { answers: [], rows: [] };
  }, answers);
  await page.goto(`/e2e/fixtures/polite-practice.html?talk=${id}&sound=0`);
}

async function speak(page: Page) {
  const mic = page.getByTestId("talk-mic");
  await expect(mic).toBeEnabled();
  await page.waitForTimeout(500);
  await mic.click();
  await page.waitForTimeout(200);
  await mic.click();
  await page.waitForTimeout(900);
}

async function typed(page: Page, text: string) {
  await page.getByTestId("talk-typed-input").fill(text);
  await page.getByTestId("talk-typed-check").click();
}

for (const [id, answers, bad] of [
  ["morning", ["おはようございます！ 今日も元気です。", "パンを食べました。"], "こんにちは"],
  [
    "morning-thanks",
    ["この前はバグ探しを手伝ってくれて、ありがとうございました。", "ログインの画面です。"],
    "ありがとう",
  ],
] as const) {
  test(`見本なし（${id}）: だめ → 言い直し → 相手の 質問に 答えて おわる`, async ({ page }) => {
    await openTalk(page, id, [bad, ...answers]);
    await page.getByTestId("talk-deep-start").click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${SHOTS}/practice-${id}-1-deep.png` });
    await speak(page);
    await expect(page.getByTestId("talk-retry")).toBeVisible();
    await speak(page);
    await page.waitForTimeout(700);
    await page.screenshot({ path: `${SHOTS}/practice-${id}-2-follow.png` });
    await speak(page);
    await expect(page.getByTestId("talk-done")).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/practice-${id}-3-done.png` });
  });

  test(`見本なし（${id}）: 3回 だめなら 見本が 出て、つぎへ 進める`, async ({ page }) => {
    await openTalk(page, id, [bad, bad, bad]);
    await page.getByTestId("talk-deep-start").click();
    for (let i = 0; i < 3; i += 1) await speak(page);
    await expect(page.getByTestId("talk-stuck-model")).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/practice-${id}-4-stuck.png` });
    await page.getByTestId("talk-stuck-skip").click();
    await expect(page.getByTestId("talk-stuck-model")).toHaveCount(0);
  });
}

test("キーが 無い 人には、見本なしの ボタンは 出ず、打つ 道が ある", async ({ page }) => {
  await openTalk(page, "morning");
  await expect(page.getByTestId("talk-typed-start")).toBeVisible();
  await expect(page.getByTestId("talk-deep-start")).toHaveCount(0);
});

test("給料の 使い道: 打って 答える。3回 だめなら 見本", async ({ page }) => {
  await openTalk(page, "kyuryo-tsukaimichi");
  await page.screenshot({ path: `${SHOTS}/practice-kyuryo-1-start.png` });
  await page.getByTestId("talk-typed-start").click();
  await typed(page, "はい。");
  await expect(page.getByTestId("talk-retry")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/practice-kyuryo-2-retry.png` });
  await typed(page, "国の 家族に 送りたいです。");
  await page.waitForTimeout(700);
  for (let i = 0; i < 3; i += 1) await typed(page, "はい。");
  await expect(page.getByTestId("talk-stuck-model")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/practice-kyuryo-3-stuck.png` });
  await typed(page, "家族に お礼を したいからです。");
  await expect(page.getByTestId("talk-done")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/practice-kyuryo-4-done.png` });
});

test("給料の 使い道: 声で 答える", async ({ page }) => {
  await openTalk(page, "kyuryo-tsukaimichi", ["くつを買います。", "今のくつが古いからです。"]);
  await expect(page.getByTestId("talk-typed-start")).toBeVisible();
  await page.getByTestId("talk-start").click();
  await speak(page);
  await speak(page);
  await expect(page.getByTestId("talk-done")).toBeVisible();
});
