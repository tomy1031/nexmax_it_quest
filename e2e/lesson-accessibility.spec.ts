import { expect, test, type Page } from "@playwright/test";
import { passWordPreview } from "./helpers";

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
  await page.goto("/stage/stage1?from=s00-yoru&fast=1");
  // 日付と 時間の 札（前の 日の 夜）
  await page.getByTestId("time-card-next").click({ timeout: 60_000 });
  const preview = page.getByTestId("word-preview");
  const start = page.getByTestId("word-preview-go");
  await expect(start).toBeInViewport({ ratio: 1, timeout: 60_000 });
  await expect(start).toBeDisabled();
  await expect(page.getByTestId("hud-menu")).toBeInViewport({ ratio: 1 });
  const card = preview.getByTestId("word-preview-card-nyushashiki");
  // ことばの 一覧を スクロールしても、はじめる ボタンは 下に 残る
  await card.scrollIntoViewIfNeeded();
  await expect(start).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath("preview-mobile.png") });
  await card.focus();
  await expect(card).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("word-card")).toBeVisible();
  await expect(page.getByTestId("word-card-close")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("word-card")).toHaveCount(0);
  await expect(card).toBeFocused();
  // 全語を「知ってる」に答えると「はじめる」が押せるようになり、フォーカスも移る
  const cards = preview.locator('[data-testid^="word-preview-card-"]');
  const cardCount = await cards.count();
  for (let i = 0; i < cardCount; i += 1) {
    await cards.nth(i).click();
    await page.getByTestId("word-card-know").click();
    await expect(page.getByTestId("word-card")).toHaveCount(0);
  }
  await expect(start).toBeEnabled();
  await start.focus();
  await expect(start).toBeFocused();
  await page.keyboard.press("Space");
  await expect(preview).toHaveCount(0);
  // 夜の 部屋の セリフを 進めると、NMChat が 開く
  const hint = page.getByTestId("nmchat-read-hint");
  await expect(async () => {
    const next = page.getByTestId("dialogue-next");
    if (await next.isVisible()) await next.click({ timeout: 1000 });
    await expect(page.getByTestId("nmchat")).toBeVisible({ timeout: 500 });
  }).toPass({ timeout: 60_000 });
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
  // 1日目の ホーム（s08）は 2番線へ 案内する 形に なった（本体 #84）ので、
  // 3段目を 押して 開く 目当ては、帰り道の ホーム（k05b-board）で 確かめる。
  await page.goto("/stage/kaerimichi?from=k05b-board&fast=1");
  await expect(page.getByTestId("word-preview-go")).toBeVisible({ timeout: 60_000 });
  await passWordPreview(page);
  const bubble = page.getByTestId("hint-bubble");
  const near = bubble.getByTestId("objective-near-toggle");
  // 電車が 来る 前の アナウンス（2026-12-22）を 聞いてから、目当てと ヒントが 出る
  await expect(page.getByTestId("dialogue")).toContainText("あびこ", { timeout: 15_000 });
  await page.getByTestId("dialogue-next").click();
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
  // 大きな 町は、CI の 遅い 描画だと 読みこみに 1分を こえる ことが ある
  await expect(page.getByTestId("word-preview-go")).toBeVisible({ timeout: 180_000 });
  await passWordPreview(page);
  // 駅の 方向の 2行と、町の 場所の ピンの 説明の 2行（content/stages/stage1.json の s04-crossing）
  for (let i = 0; i < 4; i += 1) await page.getByTestId("dialogue-next").click();
  await expect(bubble).toHaveAttribute("data-level", "3", { timeout: 45_000 });
  await expect(near).toHaveCount(0);
  await expect(bubble.getByTestId("hint-step-3")).toBeVisible();
});
