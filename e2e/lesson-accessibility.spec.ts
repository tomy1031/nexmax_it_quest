import { expect, test, type Page } from "@playwright/test";

test.use({ reducedMotion: "reduce" });

async function prepare(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: {
          profile: { name: "テスト", nickname: "テスト", hasPhoto: false },
          stages: {},
        },
        version: 7,
      }),
    );
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { sound: false, furigana: true, quality: "low", textScale: 1 },
        version: 1,
      }),
    );
  });
}

test("スマホの『はじめる』は隠れず、ことばカードとNMChatをキーボードで操作できる", async ({
  page,
}, info) => {
  await prepare(page);
  await page.setViewportSize({ width: 360, height: 565 });
  await page.goto("/stage/stage1?from=s02-nmchat&fast=1");
  const preview = page.getByTestId("word-preview");
  const start = page.getByTestId("word-preview-go");
  await expect(start).toBeInViewport({ ratio: 1, timeout: 60_000 });
  await expect(start).toBeFocused();
  await expect(page.getByTestId("hud-menu")).toBeInViewport({ ratio: 1 });
  const card = preview.getByTestId("word-preview-card-teikiken");
  // ことばの 一覧を スクロールしても、はじめる ボタンは 下に 残る
  await card.scrollIntoViewIfNeeded();
  await expect(start).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath("preview-mobile.png") });
  await page.keyboard.press("Shift+Tab");
  await expect(card).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("word-card")).toBeVisible();
  await expect(page.getByTestId("word-card-close")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("word-card")).toHaveCount(0);
  await expect(card).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(start).toBeFocused();
  await page.keyboard.press("Space");
  await expect(preview).toHaveCount(0);
  await page.getByTestId("dialogue-next").click();
  const hint = page.getByTestId("nmchat-read-hint");
  const close = page.getByTestId("nmchat-close");
  await expect(hint).toContainText("#onboarding");
  await expect(close).toHaveCount(0);
  await page.getByTestId("channel-general").click();
  await expect(hint).toContainText("#onboarding");
  await expect(close).toHaveCount(0);
  // 台本の指定チャンネルだけ、開くと「とじる」を出して進める。
  const open = page.getByTestId("nmchat-open-required");
  await open.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("channel-onboarding")).toHaveAttribute("aria-current", "true");
  await expect(page.getByRole("heading", { name: /#onboarding/ })).toBeFocused();
  await expect(close).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath("chat-mobile.png") });
  await close.click();
  await expect(page.getByTestId("nmchat")).toHaveCount(0);

  // 同じステージ画面で、仕事のチャンネルを指定して開く場合も表示に反映。
  for (const name of ["tester-project", "aoba-project", "aoba-support"]) {
    await page.evaluate((id) => {
      const w = window as unknown as {
        __quest: { openPanel: (panel: string, mode: string) => void };
      };
      w.__quest.openPanel("nmchat", id);
    }, name);
    await expect(hint).toContainText("#" + name);
    await expect(hint).not.toContainText("#onboarding");
    await expect(close).toHaveCount(0);
    await open.click();
    await expect(page.getByTestId("channel-" + name)).toHaveAttribute("aria-current", "true");
    await close.click();
    await expect(page.getByTestId("nmchat")).toHaveCount(0);
  }
});

test("行き先の3段目は待っても自動で出ず、押すと開く。操作のヒントは今までどおり", async ({
  page,
}, info) => {
  await prepare(page);
  await page.goto("/stage/stage1?from=s08-platform&fast=1");
  await page.getByTestId("word-preview-go").click({ timeout: 60_000 });
  await page.getByTestId("dialogue-next").click();
  await page.getByTestId("dialogue-next").click();
  await page.getByTestId("tip-close").click();
  const bubble = page.getByTestId("hint-bubble");
  const near = bubble.getByTestId("objective-near-toggle");
  await expect(near).toBeVisible({ timeout: 45_000 });
  await expect(bubble).toHaveAttribute("data-level", "2");
  await expect(bubble.getByTestId("hint-step-2")).toBeVisible();
  await page.waitForTimeout(1_500); // ?fast=1の3段目は本来70秒の1/100＝0.7秒
  await expect(bubble.getByTestId("hint-step-3")).toHaveCount(0);
  await expect(near).toHaveAttribute("aria-expanded", "false");
  await near.focus();
  await page.keyboard.press("Enter");
  await expect(near).toHaveAttribute("aria-expanded", "true");
  await expect(bubble.getByTestId("hint-step-3")).toBeVisible();
  await page.screenshot({ path: info.outputPath("requested-hint.png") });
  await page.keyboard.press("Space");
  await expect(bubble.getByTestId("hint-step-3")).toHaveCount(0);

  await page.goto("/stage/stage1?from=s04-crossing&fast=1");
  await page.getByTestId("word-preview-go").click({ timeout: 60_000 });
  // 駅の 方向の 2行と、町の 場所の ピンの 説明の 2行（content/stages/stage1.json の s04-crossing）
  for (let i = 0; i < 4; i += 1) await page.getByTestId("dialogue-next").click();
  await expect(bubble).toHaveAttribute("data-level", "3", { timeout: 45_000 });
  await expect(near).toHaveCount(0);
  await expect(bubble.getByTestId("hint-step-3")).toBeVisible();
});
