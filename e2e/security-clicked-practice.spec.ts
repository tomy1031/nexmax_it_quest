import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const security = JSON.parse(
  readFileSync(new URL("../content/security.json", import.meta.url), "utf8"),
) as { inbox: { mails: { fake: boolean; address: string }[] } };

async function completeOrdinaryReport(page: Page) {
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return ["localhost", "127.0.0.1"].includes(url.hostname) ? route.continue() : route.abort();
  });
  await page.goto("/e2e/fixtures/education-recheck.html?mode=security&large=1");
  await expect(page.getByTestId("sec-clicked-open")).toHaveCount(0);
  await page.getByTestId("sec-input-yobikake").fill("みなさん、お疲れさまです。");
  await page.getByTestId("sec-input-nani").fill("怪しい メールが 来ました。");
  await page
    .getByTestId("sec-input-sashidashi")
    .fill(security.inbox.mails.find((m) => m.fake)!.address);
  await page.getByTestId("sec-input-shita").fill("リンクは 押して いません。");
  await page.getByTestId("sec-report-send").click();
  await expect(page.getByTestId("sec-report-verdict")).toHaveAttribute("data-ok", "true");
  await expect(page.getByTestId("sec-report-reply")).toBeVisible();
}

test("押していない元の場面のあと、追加練習なしでも次へ進める", async ({ page }) => {
  await completeOrdinaryReport(page);
  await expect(page.getByTestId("sec-clicked-open")).toBeVisible();
  await expect(page.getByTestId("sec-clicked-frame")).toHaveCount(0);
  await page.getByTestId("sec-report-next").click();
  await expect(page.getByTestId("fixture-done")).toBeVisible();
});

test("押してしまった事実と時刻を報告し、システム担当への連絡を練習できる", async ({
  page,
}, info) => {
  await completeOrdinaryReport(page);
  await page.setViewportSize({ width: 320, height: 620 });
  const requests: string[] = [];
  page.on("request", (req) => {
    if (["POST", "PUT", "PATCH"].includes(req.method())) requests.push(req.url());
  });
  await page.getByTestId("sec-clicked-open").focus();
  await page.keyboard.press("Enter");
  const practice = page.getByTestId("sec-clicked-practice");
  const what = page.getByTestId("sec-clicked-what");
  const when = page.getByTestId("sec-clicked-when");
  await expect(practice).toBeVisible();
  await expect(practice.locator("a")).toHaveCount(0);
  await expect(page.getByTestId("sec-clicked-next")).toBeEnabled();
  await expect(page.getByTestId("sec-clicked-reply")).toHaveCount(0);
  await what.fill("リンクは 押して いません。");
  await when.fill("13:15");
  await page.getByTestId("sec-clicked-check").click();
  await expect(what).toHaveAttribute("aria-invalid", "true");
  await expect(when).toHaveAttribute("aria-invalid", "false");
  await expect(page.getByTestId("sec-clicked-reply")).toHaveCount(0);
  await what.fill("リンクをタップしてしまいました。");
  await when.fill("午前1時15分");
  await page.getByTestId("sec-clicked-check").click();
  await expect(what).toHaveAttribute("aria-invalid", "false");
  await expect(when).toHaveAttribute("aria-invalid", "true");
  await when.fill("午後1時15分ごろです。");
  await page.getByTestId("sec-clicked-check").click();
  await expect(page.getByTestId("sec-clicked-reply")).toContainText("ありがとう");
  await expect(practice).toContainText("システム");
  await expect(what).toHaveValue("リンクをタップしてしまいました。");
  const frame = page.getByTestId("sec-clicked-frame");
  expect(await frame.evaluate((el) => el.scrollWidth)).toBeLessThanOrEqual(
    await frame.evaluate((el) => el.clientWidth + 1),
  );
  const next = page.getByTestId("sec-clicked-next");
  await expect(next).toBeInViewport();
  expect((await next.boundingBox())?.height).toBeLessThanOrEqual(76);
  await page.screenshot({ path: info.outputPath("押した事実の報告と次の行動_320.png") });
  await page.getByTestId("sec-clicked-handoff").click();
  await expect(page.getByTestId("sec-clicked-done")).toBeVisible();
  await page.screenshot({ path: info.outputPath("押したときの報告_320.png") });
  expect(requests).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "タップしてしまいました",
  );
  await page.getByTestId("sec-clicked-back").click();
  await expect(page.getByTestId("sec-report-reply")).toBeVisible();
  await expect(page.getByTestId("sec-report-next")).toBeEnabled();
});
