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

test("入社式で聞き返すと同じ質問。あいづちだけでは進まず、自分の答えで次へ", async ({ page }) => {
  await page.goto(`${harness}?talk=hendy`);
  await page.getByTestId("talk-typed-start").click();
  const answer = async (s: string) => {
    await page.getByTestId("talk-typed-input").fill(s);
    await page.getByTestId("talk-typed-check").click();
  };
  await answer("おはようございます");
  const partner = page.getByTestId("talk-partner");
  await expect(partner).toContainText("名前");
  await expect(partner).not.toContainText("いいですか");
  for (let i = 0; i < 3; i++) await answer("もう 一度 お願いします。");
  await expect(page.getByTestId("talk-replay")).toBeVisible();
  await expect(page.getByTestId("talk-stuck-model")).toHaveCount(0);
  await expect(partner).not.toContainText("どこから");
  await answer("はい。");
  await expect(page.getByTestId("talk-retry")).toBeVisible();
  await answer("ソクです。");
  await expect(partner).toContainText("どこから");
});

test("依頼の条件は型を写さず、自分の言い方で聞ける", async ({ page }) => {
  await page.goto(`${harness}?talk=irai-ok`);
  await page.getByTestId("talk-write-input").fill("どうなればOKですか。");
  await page.getByTestId("talk-write-check").click();
  await expect(page.getByTestId("talk-write-ok")).toBeVisible();
});

test("まだ調べていないと伝えたら、次に確かめることを聞く。聞き直しても同じ番", async ({ page }) => {
  await page.addInitScript(() => {
    window.__fakeLive = {
      answers: [
        "まだ 分かりません。",
        "もう一度お願いします。",
        "はい。",
        "ほかの 画面を 調べます。",
      ],
      reply: "はい。",
    };
  });
  await page.goto(`${harness}?talk=stage2-bug-deep`);
  await page.getByTestId("talk-start").click();
  const say = async () => {
    const mic = page.getByTestId("talk-mic");
    await expect(mic).toBeEnabled();
    await tapMic(mic);
    await tapMic(mic);
  };
  await expect(page.getByTestId("talk-partner")).toContainText("いつも");
  await page.waitForTimeout(400);
  await say();
  await expect(page.getByTestId("talk-partner")).toContainText("次");
  await expect(page.getByTestId("talk-deep-round")).toContainText("2/2");
  await page.waitForTimeout(400);
  await say();
  await expect(page.getByTestId("talk-replay")).toBeVisible();
  await expect(page.getByTestId("talk-deep-round")).toContainText("2/2");
  await expect(page.getByTestId("talk-partner")).toContainText("次");
  await page.waitForTimeout(400);
  await say();
  await expect(page.getByTestId("talk-retry")).toBeVisible();
  await expect(page.getByTestId("talk-deep-round")).toContainText("2/2");
  await say();
  await expect(page.getByTestId("talk-done")).toBeVisible();
});

test("依頼の文字入力で聞き返しても、採点や答えの表示をせず同じ問いと下書きに戻る", async ({
  page,
}) => {
  const tasks = [
    ["irai-doko", "ボタンを 作りますか。", "どこに 置きますか。"],
    ["irai-itsu", "明日は 休みですか。", "いつまでですか。"],
    ["irai-ok", "ボタンは 青ですか。", "押すと、どう なりますか。"],
  ] as const;
  for (const [mode, draft, final] of tasks) {
    await page.goto(`${harness}?talk=${mode}`);
    const question = page.getByTestId("talk-write-ask");
    const expected = await question.textContent();
    const input = page.getByTestId("talk-write-input");
    const check = page.getByTestId("talk-write-check");
    await input.fill(draft);
    await check.click();
    await expect(page.getByTestId("talk-write-retry")).toBeVisible();
    for (let i = 0; i < 3; i++) {
      await input.fill("すみません、もう１回、お願いします！");
      await check.click();
      await expect(question).toHaveText(expected!);
      await expect(input).toHaveValue(draft);
      await expect(input).toBeFocused();
      await expect(page.getByTestId("talk-replay")).toBeVisible();
      await expect(page.getByTestId("talk-write-retry")).toHaveCount(0);
      await expect(page.getByTestId("talk-write-ok")).toHaveCount(0);
      await expect(page.getByTestId("talk-stuck-model")).toHaveCount(0);
      await expect(page.getByTestId("talk-polite-toggle")).toHaveCount(0);
    }
    await input.fill(final);
    await check.click();
    await expect(page.getByTestId("talk-write-ok")).toBeVisible();
  }
});
