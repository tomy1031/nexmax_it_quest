import { expect, test } from "@playwright/test";
import { tapMic } from "./helpers";

const harness = "/e2e/fixtures/talk-feedback.html";
test.use({ launchOptions: { args: ["--disable-gpu", "--no-zygote"] } });

test("keeps written corrections and uses the question rather than answer mode", async ({
  page,
}) => {
  await page.goto(`${harness}?talk=irai-ok`);
  await expect(page.getByTestId("talk-pattern")).toBeVisible();
  const input = page.getByTestId("talk-write-input");
  const check = page.getByTestId("talk-write-check");
  await expect(check).toContainText("質問");
  await input.fill("ボタンが 青ですか");
  await check.click();
  const feedback = page.getByTestId("talk-write-retry");
  await expect(feedback).toBeVisible();
  await expect(page.getByTestId("talk-stuck-model")).toHaveCount(0);
  await input.fill("ボタンを 押すと、どう なりますか");
  await expect(feedback).toBeVisible();
  await check.click();
  await expect(page.getByTestId("talk-write-ok")).toBeVisible();
});

test("recognition can fail without showing a content error or revealing a model", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.__fakeLive = { answers: ["…", "…", "…"], reply: "はい" };
  });
  await page.goto(harness);
  await page.getByTestId("talk-start").click();
  const mic = page.getByTestId("talk-mic");
  for (let i = 0; i < 3; i += 1) {
    await expect(mic).toBeEnabled();
    await tapMic(mic);
    await expect(page.getByTestId("talk-recognition")).toHaveCount(0);
    await tapMic(mic);
    await expect(page.getByTestId("talk-recognition")).toContainText("文字");
    await expect(page.getByTestId("talk-retry")).toHaveCount(0);
    await expect(page.getByTestId("talk-stuck-model")).toHaveCount(0);
    if (i === 0) await expect(page.getByTestId("talk-recognition-write")).toBeVisible();
  }
  await page.getByTestId("talk-stuck-write").click();
  const input = page.getByTestId("talk-typed-input");
  await expect(input).toHaveValue("");
  await expect(page.getByTestId("talk-line")).toContainText("フライドチキン");
  await input.fill("フライドチキンも 1つ ください。");
  await page.getByTestId("talk-typed-check").click();
  await expect(page.getByTestId("talk-line")).toHaveCount(0);
});

test("after content retries keeps the transcribed draft and coaching in write mode", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.__fakeLive = { answers: ["こんにちは", "こんにちは", "こんにちは"], reply: "はい" };
  });
  await page.goto(harness);
  await page.getByTestId("talk-start").click();
  const mic = page.getByTestId("talk-mic");
  for (let i = 0; i < 3; i += 1) {
    await expect(mic).toBeEnabled();
    await tapMic(mic);
    await expect(page.getByTestId("talk-retry")).toHaveCount(0);
    await tapMic(mic);
    await expect(page.getByTestId("talk-retry")).toContainText("フライドチキン");
    if (i < 2) await expect(page.getByTestId("talk-stuck-model")).toHaveCount(0);
  }
  await expect(page.getByTestId("talk-stuck-model")).toContainText("フライドチキン");
  await page.getByTestId("talk-stuck-write").click();
  const input = page.getByTestId("talk-typed-input");
  await expect(input).toHaveValue("こんにちは");
  await expect(page.getByTestId("talk-retry")).toContainText("きます");
  await input.fill("フライドチキン");
  await expect(page.getByTestId("talk-retry")).toBeVisible();
});
