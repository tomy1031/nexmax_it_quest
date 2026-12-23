import { expect, test, type Page } from "@playwright/test";

/**
 * まんがを アニメで 読む（docs/design/11_ネクストメイクライブラリ.md §10）。
 * 本だな → 本が 開く → コマに 寄る → セリフが 順に 出る → オートで 進む（声なしの 時間で）→ ページが めくれる
 * → 最後まで →「読んだ」→ 本を とじて 本だなへ。せまい 画面と、4つの まんがの コマの 寄りも 写真に 残す。
 */
const SHOTS = "e2e-screens";

async function seed(
  page: Page,
  opts: { quality?: "normal" | "low"; bookmark?: Record<string, number> } = {},
) {
  await page.addInitScript((o) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: {
          sound: false,
          furigana: true,
          quality: o.quality ?? "normal",
          textScale: 1,
          geminiKey: "",
        },
        version: 1,
      }),
    );
    if (o.bookmark)
      localStorage.setItem(
        "nexmax-it-quest:library",
        JSON.stringify({ state: { done: {}, bookmark: o.bookmark }, version: 1 }),
      );
  }, opts);
}

const stage = (page: Page) => page.getByTestId("manga-stage");

async function beatOf(page: Page) {
  const s = stage(page);
  return {
    unit: Number(await s.getAttribute("data-index")),
    beat: Number(await s.getAttribute("data-beat")),
    beats: Number(await s.getAttribute("data-beats")),
    count: Number(await s.getAttribute("data-count")),
  };
}

test("本だなから 開いて、アニメで 最後まで 読む", async ({ page }) => {
  await seed(page);
  await page.goto("/library/shelf");
  await expect(page.getByTestId("library-manga-kuuki_manga")).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(400);
  await page.getByTestId("library-manga-kuuki_manga").click();

  // 本が 飛んで きて 開く
  await expect(page.getByTestId("book-open")).toBeVisible();
  await page.waitForTimeout(260);
  await page.screenshot({ path: `${SHOTS}/library-manga-01-book-fly.png` });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/library-manga-02-book-open.png` });
  await expect(page.getByTestId("book-open")).toHaveCount(0, { timeout: 4000 });

  // はじめに 押す
  await expect(stage(page)).toHaveAttribute("data-index", "0");
  await expect(page.getByTestId("manga-start")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/library-manga-03-start.png` });
  await page.getByTestId("manga-start").click();
  await expect(stage(page)).toHaveAttribute("data-playing", "1");

  // 1行め: コマ 0 に 寄って、ヘンディさんが 話す
  await expect(stage(page)).toHaveAttribute("data-frame", "0");
  await expect(page.getByTestId("manga-line")).toHaveAttribute("data-speaker", "hendy");
  await expect(page.getByTestId("manga-face")).toHaveAttribute("data-talking", "1");
  const scale = Number(await page.getByTestId("manga-layer").getAttribute("data-scale"));
  expect(scale).toBeGreaterThan(1.3);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/library-manga-04-zoom-frame0.png` });

  // オートで 次の 行（次の コマ）へ 進む（声なしの 時間で）。進んだら すぐ とめる
  await expect(stage(page)).toHaveAttribute("data-beat", "1", { timeout: 12000 });
  await page.getByTestId("manga-play").click();
  await expect(stage(page)).toHaveAttribute("data-playing", "0");

  // 遅い 機械では、とめる までに オートが 先へ 進み、次の ページに 入る ことも ある
  // （2026-12-12 の CI では 2ページめの 1行めで 止まった）。← で 1ページめの 1行めまで もどる
  const where = async () => {
    const b = await beatOf(page);
    return `${b.unit}:${b.beat}`;
  };
  for (let i = 0; i < 8 && (await where()) !== "0:0"; i += 1) {
    const was = await where();
    await page.keyboard.press("ArrowLeft");
    await expect.poll(where).not.toBe(was);
  }
  expect(await where()).toBe("0:0");
  // 1行めの 字は、止めて もどした あとに 読む（先に 読むと、遅い 機械では もう 2行めに なって いる）
  // （行の 字は 印より 少し 後に 変わるので、落ち着くまで 待つ）
  await expect(page.getByTestId("manga-line")).toHaveAttribute("data-speaker", "hendy");
  await page.waitForTimeout(1200);
  const first = await page.getByTestId("manga-line-text").innerText();

  // → で 2行め（次の コマ）へ。行の 字も 変わる（印より 少し 後に 変わる ことが あるので、変わるまで 待つ）
  await page.keyboard.press("ArrowRight");
  await expect(stage(page)).toHaveAttribute("data-beat", "1");
  await expect(stage(page)).toHaveAttribute("data-frame", "1");
  await expect(page.getByTestId("manga-line-text")).not.toHaveText(first);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/library-manga-05-auto-frame1.png` });
  await page.keyboard.press("ArrowRight");
  await expect(stage(page)).toHaveAttribute("data-beat", "2");

  // ページの 終わりで めくれる（1ページの 行の 数に よらず、めくれるまで 押す）
  for (let i = 0; i < 10 && (await stage(page).getAttribute("data-index")) === "0"; i += 1) {
    await page.getByTestId("manga-next").click();
    await page.waitForTimeout(120);
  }
  await expect(stage(page)).toHaveAttribute("data-index", "1");
  await page.waitForTimeout(220);
  await page.screenshot({ path: `${SHOTS}/library-manga-06-page-flip.png` });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/library-manga-07-page2.png` });

  // ことば・速さ・声の ボタン
  await page.getByTestId("manga-speed").click();
  await expect(page.getByTestId("manga-voice")).toBeVisible();

  // 最後まで（つぎ を 押しつづける）
  for (let i = 0; i < 200; i += 1) {
    if ((await stage(page).getAttribute("data-finished")) === "1") break;
    await page.getByTestId("manga-next").click();
  }
  await expect(page.getByTestId("manga-finish")).toBeVisible();
  await expect(page.getByTestId("manga-read-mark")).toBeVisible();
  await expect(page.getByTestId("manga-next-book")).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/library-manga-08-finish.png` });

  // 本を とじて 本だなへ。「読んだ」の しるし
  await page.getByTestId("manga-finish-shelf").click();
  await expect(page.getByTestId("book-close")).toBeVisible();
  await page.waitForTimeout(250);
  await page.screenshot({ path: `${SHOTS}/library-manga-09-book-close.png` });
  await expect(page.getByTestId("library-read-manga-kuuki_manga")).toBeVisible({ timeout: 4000 });
});

test("ページ全体の 見方に 切りかえて もどる・しおりは 同じ", async ({ page }) => {
  await seed(page, { quality: "low" });
  await page.goto("/library/manga/renraku_manga");
  // 3D を 軽く した 人には 本の 動きを 出さない
  await expect(page.getByTestId("book-open")).toHaveCount(0);
  await page.getByTestId("manga-start").click();
  await page.getByTestId("manga-play").click();
  for (let i = 0; i < 12; i += 1) await page.keyboard.press("ArrowRight");
  const at = await beatOf(page);
  expect(at.unit).toBeGreaterThan(0);
  await page.getByTestId("manga-mode-page").click();
  await expect(page.getByTestId("manga-reader")).toHaveAttribute("data-index", String(at.unit));
  await page.getByTestId("manga-mode-anime").click();
  await expect(stage(page)).toHaveAttribute("data-index", String(at.unit));
});

test("せまい 画面（390×780）でも 読める", async ({ browser }) => {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 780 },
    deviceScaleFactor: 1,
  });
  const page = await ctx.newPage();
  await seed(page);
  await page.goto("/library/manga/soudan_manga");
  await expect(page.getByTestId("book-open")).toHaveCount(0, { timeout: 4000 });
  await page.getByTestId("manga-start").click();
  await page.getByTestId("manga-play").click();
  await page.waitForTimeout(1300);
  await page.screenshot({ path: `${SHOTS}/library-manga-10-narrow.png` });
  for (let i = 0; i < 2; i += 1) await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(1300);
  await page.screenshot({ path: `${SHOTS}/library-manga-11-narrow-long.png` });
  // 操作の ボタンが 画面の 中
  for (const id of ["manga-prev", "manga-play", "manga-next", "manga-voice"]) {
    const box = await page.getByTestId(id).boundingBox();
    expect(box, id).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    expect(box!.y + box!.height).toBeLessThanOrEqual(780);
  }
  await ctx.close();
});

/** 4つの まんがで、いくつかの ページの コマの 寄りを 写真に 残す（6コマ・横長・ななめ・たて長）。 */
const SAMPLES: { id: string; unit: number; skip?: number }[] = [
  { id: "soudan_manga", unit: 0 },
  { id: "soudan_manga", unit: 2 },
  { id: "kuuki_manga", unit: 1 },
  { id: "kuuki_manga", unit: 9, skip: 5 },
  { id: "renraku_manga", unit: 8 },
  { id: "renraku_manga", unit: 16 },
  { id: "hajimari_manga", unit: 1 },
];
for (const s of SAMPLES)
  test(`コマの 寄り ${s.id} ${s.unit + 1} ページめ`, async ({ page }) => {
    await seed(page, { bookmark: { [s.id]: s.unit } });
    await page.goto(`/library/manga/${s.id}`);
    await expect(page.getByTestId("book-open")).toHaveCount(0, { timeout: 4000 });
    // 本が 開く 前にも 上の 行は 通るので、遅い 機械で ページを 読みこむ 時間も ここで 待つ
    await expect(stage(page)).toHaveAttribute("data-index", String(s.unit), { timeout: 30_000 });
    await page.getByTestId("manga-start").click();
    await page.getByTestId("manga-play").click();
    // 最後の ページは しおりで 開けない（読みおえた 本は はじめから）ので、前の ページから 進む
    for (let i = 0; i < (s.skip ?? 0); i += 1) await page.keyboard.press("ArrowRight");
    const { beats, unit } = await beatOf(page);
    for (let b = 0; b < Math.min(beats, 8); b += 1) {
      if (b > 0) await page.keyboard.press("ArrowRight");
      await page.waitForTimeout(1250);
      await page.screenshot({
        path: `${SHOTS}/library-manga-frames-${s.id}-${unit + 1}-${b}.png`,
      });
    }
  });
