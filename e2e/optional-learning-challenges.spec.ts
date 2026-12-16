import { expect, test } from "@playwright/test";

test.use({ launchOptions: { args: ["--disable-gpu", "--no-zygote"] } });
const harness = "/e2e/fixtures/optional-learning-challenges.html";

test("all five challenge cards are optional, teach different decisions, and use the same routes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(harness);
  for (const [id, cue] of [
    ["lunch-adv", "売り切れ"],
    ["nomikai-adv", "自分の ことば"],
    ["denwa-adv", "新しい 番号と 時間"],
    ["shitsumon-adv", "聞き返し"],
    ["stage3-adv", "聞き直し"],
  ] as const) {
    const card = page.getByTestId(`${id}-challenge`);
    await expect(card.getByText("N5くらい", { exact: false })).toBeVisible();
    await expect(card.getByText("N3くらい", { exact: false })).toBeVisible();
    await expect(card).toContainText("やって みたい");
    const task = await card
      .locator("dd")
      .last()
      .evaluate((element) => {
        const copy = element.cloneNode(true) as HTMLElement;
        copy.querySelectorAll("rt").forEach((ruby) => ruby.remove());
        return copy.textContent;
      });
    expect(task).toContain(cue);
    const button = card.getByTestId(`${id}-start`);
    await expect(button).toBeEnabled();
    await button.click();
    await expect(page).toHaveURL(new RegExp(`/stage/${id}$`));
  }
  await expect(
    page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).resolves.toBe(true);
});

test("locked and cleared states remain separate without changing how a stage unlocks", async ({
  page,
}) => {
  await page.goto(`${harness}?locked=denwa-adv&cleared=shitsumon-adv`);
  const locked = page.getByTestId("denwa-adv-start");
  await expect(locked).toBeDisabled();
  await expect(page.getByTestId("denwa-adv-locked")).toBeVisible();
  await expect(locked).not.toContainText("✓");
  const cleared = page.getByTestId("shitsumon-adv-start");
  await expect(cleared).toContainText("✓");
  await expect(cleared).toBeEnabled();
});
