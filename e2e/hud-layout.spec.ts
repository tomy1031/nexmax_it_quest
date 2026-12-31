import { expect, test, type Page } from "@playwright/test";
import { SETTLE_TIMEOUT } from "./helpers";

/**
 * ステージの 上に 重ねる 表示が、おたがいに 重ならない こと（src/ui/hud/Hud.tsx）。
 * 右上の ボタン・メモ・やる こと・選択肢・大きい パネル。はば・文字の 大きさを かえても くずれない。
 */
const PLAY = "/src/stages/play-store.ts";
type Box = { x: number; y: number; width: number; height: number };
const apart = (a: Box, b: Box) =>
  a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;

async function open(page: Page, textScale = 1) {
  await page.addInitScript((scale) => {
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: { profile: { name: "テスト", nickname: "テスト", hasPhoto: false } },
        version: 7,
      }),
    );
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { sound: false, furigana: true, quality: "low", textScale: scale },
        version: 1,
      }),
    );
  }, textScale);
  await page.goto("/stage/stage1?fast=1&from=s13-awaza");
  await expect(page.getByTestId("hud-menu")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("memo-box")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("loading-cover")).toHaveCount(0, { timeout: 60_000 });
  // はじめに 出る ことばの 予告を 閉じる（この テストは 上に 重ねる 表示だけを 見る）
  await page
    .getByTestId("word-preview")
    .waitFor({ timeout: 6000 })
    .catch(() => undefined);
  await page.evaluate(() =>
    (window as unknown as { __quest: { closeWords: () => void } }).__quest.closeWords(),
  );
}

const setPlay = (page: Page, patch: Record<string, unknown>) =>
  page.evaluate(
    async ({ path, patch }) => {
      const { usePlay } = await import(path);
      usePlay.setState(patch);
    },
    { path: PLAY, patch },
  );

for (const textScale of [1, 1.3]) {
  test(`右上の ボタンは、どの はばでも メモ・やる こと・大きい パネルに 重ならない（文字 ${textScale}倍）`, async ({
    page,
  }) => {
    test.setTimeout(4 * 60 * 1000);
    await open(page, textScale);
    // 信頼の コップも 出した、いちばん 長い 形で 見る
    await page.evaluate(async (path) => {
      const { useTrustCup } = await import(path);
      useTrustCup.setState({ started: true, level: 40 });
    }, "/src/lib/trust-cup.ts");
    await expect(page.getByTestId("trust-cup")).toBeVisible();
    const sizes = [
      [1024, 768],
      [1280, 720],
      [1366, 768],
      [1920, 1080],
      [390, 844],
    ] as const;
    const bar = page.locator("[data-stage-toolbar]");
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(200);
      const toolbar = (await bar.boundingBox())!;
      for (const id of ["memo-box", "todo-list"]) {
        const box = (await page.getByTestId(id).boundingBox())!;
        expect(apart(toolbar, box), `${id} ${width}px`).toBe(true);
      }
      // PC の はばでは いつも 1段。スマホの はばは、コップの 分だけ 2段に なって よい（重ならない ことは 上で 見た）
      if (width >= 1024) expect(toolbar.height).toBeLessThan(48 * textScale);
    }
    await page.evaluate(() =>
      (
        window as unknown as { __quest: { openPanel: (id: string, mode?: string) => void } }
      ).__quest.openPanel("shiryo", "read:3-2"),
    );
    const panel = page.getByTestId("shiryo").locator("> div");
    await expect(panel).toBeVisible();
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      // 遅い 機械では、はばを かえてから 描き直すまでに 時間が かかる。決まった 時間で 1回だけ 測らず、落ち着くのを 待つ
      await expect(async () => {
        const toolbar = (await bar.boundingBox())!;
        const box = (await panel.boundingBox())!;
        expect(box.y, `パネル ${width}px`).toBeGreaterThanOrEqual(toolbar.y + toolbar.height);
        expect(box.y + box.height).toBeLessThanOrEqual(height);
      }).toPass({ timeout: SETTLE_TIMEOUT });
    }
    // パネルを 開いた ままでも メニューを 押せる
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.getByTestId("hud-menu").click();
    await expect(page.getByTestId("menu")).toBeVisible();
  });
}

test("着がえの 画面は 右上の ボタンの 下に 入り、「これで 決定」が 切れない", async ({ page }) => {
  test.setTimeout(4 * 60 * 1000);
  await open(page);
  await page.evaluate(() =>
    (
      window as unknown as { __quest: { openPanel: (id: string, mode?: string) => void } }
    ).__quest.openPanel("avatar", "today"),
  );
  const editor = page.getByTestId("avatar-editor");
  await page.getByTestId("avatar-cat-outfit").click();
  for (const [width, height] of [
    [1280, 720],
    [1366, 768],
    [1920, 1080],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect(async () => {
      const toolbar = (await page.locator("[data-stage-toolbar]").boundingBox())!;
      const box = (await editor.boundingBox())!;
      const done = (await page.getByTestId("avatar-done").boundingBox())!;
      expect(box.y, `着がえ ${width}px`).toBeGreaterThanOrEqual(toolbar.y + toolbar.height);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
      expect(done.y + done.height).toBeLessThanOrEqual(box.y + box.height);
    }).toPass({ timeout: SETTLE_TIMEOUT });
  }
});

test("選択肢は 画面の 下に 出て、3D の 看板を かくさない。長い 4つの 答えも 押せる", async ({
  page,
}) => {
  test.setTimeout(4 * 60 * 1000);
  await open(page);
  await setPlay(page, {
    line: null,
    choice: {
      prompt: "電光掲示板を 読みましょう。電車は どう なって いますか？",
      options: ["いつもの 時刻に 来る。", "今日は 電車が 来ない。", "約15分 おくれて 来る。"],
    },
  });
  const choice = page.getByTestId("choice");
  for (const [width, height] of [
    [1280, 720],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(300);
    expect((await choice.boundingBox())!.y).toBeGreaterThan(height * 0.5);
    // 箱の 外は 幕で おおわない（画面の まん中を 押すと、いちばん 上に あるのは 3D の 画面）
    expect(
      await page.evaluate(
        ([w, h]) =>
          Boolean(
            document.elementFromPoint(w! / 2, h! * 0.42)?.closest('[data-testid="choice"]') ??
            document.elementFromPoint(w! / 2, h! * 0.42)?.closest('[data-testid="hud"]'),
          ),
        [width, height],
      ),
    ).toBe(false);
  }
  await setPlay(page, {
    choice: {
      prompt:
        "田中さんは「ヘンディさんは コンビニに 行って います。」と 言いました。山本社長に 何と 言いますか。",
      options: [
        "ヘンディさんは 席を 外して いらっしゃいます。",
        "ヘンディは コンビニに 行って おります。",
        "ヘンディは ただいま 席を 外して おります。",
        "お電話 ありがとう ございます。ネクストメイクで ございます。",
      ],
    },
  });
  for (const [width, height] of [
    [1280, 720],
    [390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (let i = 0; i < 4; i += 1)
      await expect(page.getByTestId(`choice-${i}`)).toBeInViewport({ ratio: 1 });
    expect(await choice.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
  }
  await page.getByTestId("choice-3").click();
});

test("できた やる ことは 横線の あと 自動で たたみ、「ぜんぶ 見る」で 出せる", async ({ page }) => {
  test.setTimeout(4 * 60 * 1000);
  await open(page);
  const todo = (done: boolean) => [
    { id: "a-test", text: "傘を 持つ", done },
    { id: "b-test", text: "会社に 行く", done: false },
  ];
  await setPlay(page, { todos: todo(false) });
  await expect(page.getByTestId("todo-a-test")).toBeVisible();
  await setPlay(page, { todos: todo(true) });
  await expect(page.getByTestId("todo-a-test")).toHaveAttribute("data-done", "true");
  await expect(page.getByTestId("todo-a-test")).toHaveCount(0, { timeout: 6000 });
  await expect(page.getByTestId("todo-b-test")).toBeVisible();
  const toggle = page.getByTestId("todo-toggle");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(page.getByTestId("todo-a-test")).toBeVisible();
  await page.waitForTimeout(3000); // 自分で 出した ものは、また 勝手に たたまない
  await expect(page.getByTestId("todo-a-test")).toBeVisible();
  await toggle.click();
  await expect(page.getByTestId("todo-a-test")).toHaveCount(0);
  // リボンの 絵が 画面の はしで 切れない
  const bow = (await page.getByTestId("todo-list").locator("img").first().boundingBox())!;
  expect(bow.x).toBeGreaterThanOrEqual(0);
  expect(bow.y).toBeGreaterThanOrEqual(0);
});
