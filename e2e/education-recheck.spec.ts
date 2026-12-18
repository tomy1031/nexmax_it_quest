import { expect, test, type Page } from "@playwright/test";

async function open(page: Page, mode: string, small = false) {
  if (small) await page.setViewportSize({ width: 320, height: 620 });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return ["localhost", "127.0.0.1"].includes(url.hostname) ? route.continue() : route.abort();
  });
  await page.addInitScript(() => {
    Object.assign(window, { __fakeSpeak: [], __fakeProgress: { answers: [], rows: [] } });
  });
  await page.goto("/e2e/fixtures/education-recheck.html?mode=" + mode + "&large=" + Number(small));
}

const selected = (page: Page, field: string) => page.getByTestId("irai-field-" + field);
const help = (page: Page, field: string) => page.getByTestId("irai-field-help-" + field);
const mark = (page: Page, field: string) => page.getByTestId("irai-mark-" + field);
const chip = (page: Page, id: string) => page.getByTestId("irai-chip-" + id);
const check = (page: Page) => page.getByTestId("irai-check");

async function noHorizontalOverflow(page: Page, testId: string) {
  const width = await page.getByTestId(testId).evaluate((el) => {
    const view = document.documentElement.clientWidth;
    const rect = el.getBoundingClientRect();
    return {
      left: rect.left,
      right: rect.right,
      view,
      scroll: el.scrollWidth,
      client: el.clientWidth,
    };
  });
  expect(width.left).toBeGreaterThanOrEqual(0);
  expect(width.right).toBeLessThanOrEqual(width.view);
  expect(width.scroll).toBeLessThanOrEqual(width.client + 1);
}

test("依頼の最初の文は、音声OFFでも待たずに読める", async ({ page }) => {
  await open(page, "kiku", true);
  await expect(page.getByTestId("irai-request")).toHaveCount(0);
  const read = page.getByTestId("irai-read-request");
  await read.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("irai-request")).toContainText("ボタン");
  await expect(page.getByTestId("irai-request").locator("rt")).not.toHaveCount(0);
  expect(await page.evaluate(() => (window as { __fakeSpeak?: string[] }).__fakeSpeak)).toEqual([]);
  await noHorizontalOverflow(page, "irai");
  await page.getByTestId("irai-next").click();
  await expect(page.getByTestId("fixture-done")).toBeVisible();
});

test("不足欄は編集で全消去されず、確かめ直した欄から消える", async ({ page }) => {
  await open(page, "hatena");
  await expect(help(page, "nani")).toHaveCount(0);
  await selected(page, "nani").click();
  await selected(page, "itsu").click();
  await check(page).click();
  await expect(mark(page, "nani")).toHaveText("✕");
  await expect(mark(page, "doko")).toHaveText("✕");
  await selected(page, "nani").click();
  await expect(mark(page, "nani")).toHaveCount(0);
  await expect(mark(page, "doko")).toHaveText("✕");
  await expect(help(page, "doko")).toBeVisible();
  await expect(help(page, "nani")).toContainText("チェック");
  await check(page).click();
  await expect(help(page, "nani")).toHaveCount(0);
  await expect(help(page, "doko")).toBeVisible();
  await selected(page, "doko").click();
  await selected(page, "ok").click();
  await check(page).click();
  await expect(page.getByTestId("irai-fb")).toHaveAttribute("data-ok", "1");
  await expect(page.getByTestId("irai-next")).toBeEnabled();
});

test("依頼メモの複数の助言が残る。見本は選んだ欄だけ・正答後は消える", async ({ page }, info) => {
  await open(page, "memo", true);
  await expect(help(page, "doko")).toHaveCount(0);
  await expect(page.getByTestId("irai-field-answer-doko")).toHaveCount(0);
  await chip(page, "doko-ng").click();
  await chip(page, "itsu-ng").click();
  await chip(page, "ok-ok").click();
  await check(page).click();
  await expect(help(page, "doko")).toContainText("ボタン");
  const doko = page.getByTestId("irai-field-answer-doko");
  const itsu = page.getByTestId("irai-field-answer-itsu");
  await expect(doko).toBeHidden();
  await expect(itsu).toBeHidden();
  await help(page, "doko").locator("summary").focus();
  await page.keyboard.press("Space");
  await expect(doko).toBeVisible();
  await expect(doko).toContainText("右");
  await expect(itsu).toBeHidden();
  await noHorizontalOverflow(page, "irai-memo");
  await help(page, "doko").scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("依頼メモ_助言と文字_320.png") });
  await selected(page, "doko").click();
  await chip(page, "doko-ok").click();
  await expect(mark(page, "doko")).toHaveCount(0);
  await expect(mark(page, "itsu")).toHaveText("✕");
  await expect(help(page, "doko")).toContainText("チェック");
  await expect(help(page, "itsu")).toBeVisible();
  await check(page).click();
  await expect(help(page, "doko")).toHaveCount(0);
  await expect(help(page, "itsu")).toBeVisible();
  await selected(page, "itsu").click();
  await chip(page, "itsu-ok").click();
  await check(page).click();
  await expect(page.getByTestId("irai-ready")).toBeVisible();
  await expect(help(page, "itsu")).toHaveCount(0);
  await page.getByTestId("irai-next").click();
  await expect(page.getByTestId("fixture-done")).toBeVisible();
});

test("AIの練習は画面の確認まで。追加課題は任意で保存されない", async ({ page }) => {
  await open(page, "ai");
  const writeRequests: string[] = [];
  page.on("request", (r) => {
    if (["POST", "PUT", "PATCH"].includes(r.method())) writeRequests.push(r.url());
  });
  await expect(page.getByTestId("irai-ai-local-only")).toContainText("データ");
  await expect(page.getByTestId("irai-ai-practice")).toHaveCount(0);
  await page.getByTestId("irai-ai-short").click();
  await expect(page.getByTestId("irai-fb")).toContainText("メモ");
  await page.getByTestId("irai-ai-again").click();
  await page.getByTestId("irai-ai-memo").click();
  await page.getByTestId("irai-portal-button-migiue").click();
  await expect(page.getByTestId("irai-ai-done")).toContainText("画面");
  const task = page.getByTestId("irai-ai-practice");
  const draft = page.getByTestId("irai-ai-practice-text");
  const example = page.getByTestId("irai-ai-practice-example");
  await expect(draft).toBeHidden();
  await expect(page.getByTestId("irai-next")).toBeEnabled();
  await task.locator(":scope > summary").click();
  await expect(draft).toBeVisible();
  await expect(example).toBeHidden();
  await draft.fill("画面は開きました。送れるかはまだ確認していません。");
  await task.locator("details summary").click();
  await expect(example).toContainText("まだ");
  await expect(page.getByTestId("irai-next")).toBeEnabled();
  await page.getByTestId("irai-next").click();
  await expect(page.getByTestId("fixture-done")).toBeVisible();
  expect(writeRequests).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain("画面は開きました");
});

test("ことばの誤答は、自分の選択と正しい言葉の意味を比べてから進める", async ({ page }, info) => {
  await open(page, "words", true);
  const options = page.getByTestId(/^word-check-option-/);
  const wrong = options.filter({ hasNotText: "依頼" }).first();
  const right = page.getByTestId("word-check-option-irai");
  const selfWord = await wrong.innerText();
  await expect(page.getByTestId("word-check-compare")).toHaveCount(0);
  await wrong.click();
  await expect(wrong).toHaveAttribute("data-state", "wrong");
  await expect(right).toHaveAttribute("data-state", "answer");
  const verdict = page.getByTestId("word-check-verdict");
  const compare = page.getByTestId("word-check-compare");
  const comparison = page.getByTestId("word-check-comparison");
  await expect(verdict).toHaveAttribute("data-ok", "false");
  await expect(comparison).toBeHidden();
  await compare.focus();
  await page.keyboard.press("Enter");
  await expect(comparison).toBeVisible();
  await expect(comparison.locator("dt").nth(0)).toHaveText(textFor(selfWord, "えらんだ"));
  await expect(comparison.locator("dt").nth(1)).toContainText("依頼");
  await expect(comparison.locator("dd").nth(0)).not.toBeEmpty();
  await expect(comparison.locator("dd").nth(1)).not.toBeEmpty();
  await noHorizontalOverflow(page, "word-check");
  await comparison.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("ことば_意味の比較_320.png") });
  const tries = await page.evaluate(async () => {
    const w = window as {
      flushFixtureAnswers?: () => Promise<unknown>;
      __fakeProgress?: { answers: { result: string }[] };
    };
    await w.flushFixtureAnswers?.();
    return w.__fakeProgress?.answers.map((row) => row.result);
  });
  expect(tries).toEqual(["ng"]);
  await page.getByTestId("word-check-next").click();
  await expect(compare).toHaveCount(0);
});

function textFor(buttonText: string, prefix: string): RegExp {
  const first = buttonText.trim().split(/\s/)[0] ?? "";
  const escaped = first.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");
  return new RegExp(prefix + ".*" + escaped);
}
