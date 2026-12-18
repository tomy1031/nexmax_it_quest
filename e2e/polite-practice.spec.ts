import { expect, test, type Page } from "@playwright/test";

type QuestHarness = {
  __fakeLive?: { answers: string[]; ends?: number };
  __fakeSpeak?: string[];
  __fakeDecision?: { approach: string[] };
  __fakeProgress?: { answers: { result: string }[]; rows: unknown[] };
  flushFixtureAnswers?: () => Promise<unknown>;
};

async function openTalk(page: Page, id: string, sound = false, answers?: string[]) {
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return ["localhost", "127.0.0.1"].includes(url.hostname) ? route.continue() : route.abort();
  });
  await page.addInitScript((answers) => {
    const w = window as unknown as QuestHarness;
    w.__fakeLive = answers ? { answers } : undefined;
    w.__fakeSpeak = [];
    w.__fakeProgress = { answers: [], rows: [] };
  }, answers);
  await page.goto(
    "/e2e/fixtures/polite-practice.html?talk=" + id + "&sound=" + (sound ? "1" : "0"),
  );
}

const logged = (page: Page) =>
  page.evaluate(async () => {
    const w = window as unknown as QuestHarness;
    await w.flushFixtureAnswers?.();
    return w.__fakeProgress?.answers.map((a) => a.result);
  });

async function answer(page: Page, value: string, mode = "typed") {
  await page.getByTestId("talk-" + mode + "-input").fill(value);
  await page.getByTestId("talk-" + mode + "-check").click();
}

test("依頼の内容が伝わったあと、マイクなしで言い方を練習できる", async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openTalk(page, "irai-ok");
  await expect(page.getByTestId("talk-polite-toggle")).toHaveCount(0);
  await answer(page, "どこを押しますか。", "write");
  await expect(page.getByTestId("talk-write-retry")).toBeVisible();
  await expect(page.getByTestId("talk-polite-toggle")).toHaveCount(0);
  await answer(page, "ボタンを押したらどうなる？", "write");
  await expect(page.getByTestId("talk-write-ok")).toBeVisible();
  const toggle = page.getByTestId("talk-polite-toggle");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId("talk-polite-model")).toHaveCount(0);
  await toggle.focus();
  await page.keyboard.press("Space");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByTestId("talk-polite-model")).toContainText("どう");
  await expect(page.getByTestId("talk-polite-hear")).toHaveCount(0);
  expect(await logged(page)).toEqual(["ng", "ok"]);
  await expect(page.getByTestId("talk-write-next")).toBeInViewport();
  await page.screenshot({ path: info.outputPath("依頼_任意練習_320.png") });
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("talk-polite-model")).toHaveCount(0);
  await page.getByTestId("talk-write-next").click();
  await expect(page.getByTestId("talk-write")).toHaveCount(0);
});

test("受付は名前と用件を判定し、正答後の見本に名前を出さない", async ({ page }, info) => {
  await openTalk(page, "reception");
  await page.getByTestId("talk-typed-start").click();
  await answer(page, "本日入社する者です。");
  await expect(page.getByTestId("talk-retry")).toBeVisible();
  await expect(page.getByTestId("talk-polite-toggle")).toHaveCount(0);
  await answer(page, "ソク ピセットです。入社式に 来ました。");
  await expect(page.getByTestId("talk-done")).toContainText("伝");
  await page.getByTestId("talk-polite-toggle").click();
  const model = page.getByTestId("talk-polite-model");
  await expect(model).toContainText("〇〇");
  await expect(model).not.toContainText("ピセット");
  await page.screenshot({ path: info.outputPath("受付_任意練習.png") });
  await page.getByTestId("talk-next").click();
});

test("元の音声会話を終えてから練習、任意の読み上げで録音は増えない", async ({ page }) => {
  await openTalk(page, "morning", true, ["おはよう"]);
  await page.getByTestId("talk-start").click();
  const mic = page.getByTestId("talk-mic");
  await mic.click();
  await mic.click();
  await expect(page.getByTestId("talk-done")).toContainText("伝");
  await expect(mic).toHaveCount(0);
  await page.getByTestId("talk-polite-toggle").click();
  const spoken = () => page.evaluate(() => (window as unknown as QuestHarness).__fakeSpeak!);
  const before = await spoken();
  await page.getByTestId("talk-polite-hear").click();
  expect((await spoken()).slice(before.length)).toEqual(["おはようございます。"]);
  expect(await page.evaluate(() => (window as unknown as QuestHarness).__fakeLive?.ends)).toBe(1);
  await page.getByTestId("talk-next").click();
});

test("既に丁寧な答えは、任意練習を挟まない", async ({ page }) => {
  await openTalk(page, "irai-itsu");
  await answer(page, "いつまでですか。", "write");
  await expect(page.getByTestId("talk-write-ok")).toBeVisible();
  await expect(page.getByTestId("talk-polite-toggle")).toHaveCount(0);
  await page.getByTestId("talk-write-next").click();
});

test("同じ人数の自然な別表現は正答、異なる人数は通さない", async ({ page }) => {
  await openTalk(page, "lunch-enter");
  await page.getByTestId("talk-typed-start").click();
  await answer(page, "12人です。");
  await expect(page.getByTestId("talk-retry")).toBeVisible();
  await answer(page, "ヘンディさんと 私の 二名です。");
  await expect(page.getByTestId("talk-done")).toBeVisible();
  await expect(page.getByTestId("talk-polite-toggle")).toHaveCount(0);
});

test("報告前の確認は意味で正答、復唱中に次の録音を始めない", async ({ page }, info) => {
  await page.addInitScript(() => {
    (window as unknown as QuestHarness).__fakeDecision = {
      approach: ["not_asking", "ok_plain"],
    };
  });
  await openTalk(page, "tester", false, []);
  const mic = page.getByTestId("tester-approach-mic");
  await expect(page.getByTestId("talk-polite-toggle")).toHaveCount(0);
  await mic.click();
  await mic.click();
  await expect(page.getByTestId("tester-approach-fail")).toBeVisible();
  await expect(page.getByTestId("talk-polite-toggle")).toHaveCount(0);
  await mic.click();
  await mic.click();
  await expect(page.getByTestId("tester-approach-ok")).toBeVisible();
  await page.getByTestId("talk-polite-toggle").focus();
  await page.keyboard.press("Space");
  await expect(page.getByTestId("talk-polite-model")).toContainText("よろしいでしょうか");
  await expect(page.getByTestId("tester-live-mic")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("バグ報告の声かけ.png") });
  await page.getByTestId("tester-approach-next").click();
  await expect(page.getByTestId("tester-live-mic")).toBeEnabled();
});
