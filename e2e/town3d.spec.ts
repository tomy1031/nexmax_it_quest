import { expect, test, type Page } from "@playwright/test";

/**
 * エリア選択（ぐるぐる回せる 3D「バーチャル空間 Osaka」球体マップ）→
 * ステージ選択（nanobanana イラスト背景 ＋ 3D アバター ＋ ステージ道 ＋ 右の詳細カード）。
 */
type AllSpot = {
  id: string;
  areaId: string;
  cleared: boolean;
  locked: boolean;
  words: { found: number; total: number } | null;
};

const allSpots = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __town: { allSpots: () => AllSpot[] } }).__town.allSpots(),
  );

async function setup(page: Page, quality: "normal" | "low") {
  await page.goto("/");
  await page.evaluate((quality) => {
    const at = "2027-04-01T09:00:00.000Z";
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: {
          profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false },
          stages: {
            stage1: { cleared: true, clearedAt: at },
            lunch: { cleared: true, clearedAt: at },
          },
          words: {
            teishoku: { level: 1, taps: 1, ok: true, at },
            reji: { level: 1, taps: 1, ok: true, at },
          },
          whys: [],
          inventory: [],
          icocaBalance: 0,
          memo: "",
          tipsSeen: [],
          reportText: "",
        },
        version: 5,
      }),
    );
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: {
          sound: false,
          furigana: true,
          quality,
          textScale: 1,
          geminiKey: "",
          geminiOk: false,
        },
        version: 1,
      }),
    );
  }, quality);
  await page.goto("/stages");
  await page.waitForFunction(() => Boolean((window as unknown as { __town?: unknown }).__town));
}

/** 今 開いて いる エリアの ステージ（道の 順）。 */
async function areaSpotIds(page: Page) {
  const area = await page.evaluate(() =>
    (window as unknown as { __town: { activeArea: () => string } }).__town.activeArea(),
  );
  return (await allSpots(page)).filter((s) => s.areaId === area).map((s) => s.id);
}

test("3D 大阪球体マップを回してエリアを選び、ステージ選択画面と全エリア切り替えが動く", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, "normal");

  // 1. 最初は 3D「バーチャル空間 Osaka」球体マップが開く
  await expect(page.getByTestId("osaka-planet-screen")).toBeVisible();
  await expect(page.getByTestId("osaka-planet-canvas")).toBeVisible();
  await expect(page.getByTestId("select-progress")).toContainText("2 / 32");

  // 全 32 ステージが 8 エリア（日と 週。2週目の 週末の 京都・1週目の SES の 面接・3週目の 見つけたら 知らせるを 足した）に 整理されている（docs/design/13_週ごとの並び.md §3）
  const all = await allSpots(page);
  expect(all).toHaveLength(32);
  expect(all.find((s) => s.id === "life")).toMatchObject({ cleared: true, locked: false });
  expect(all.find((s) => s.id === "konbini")).toMatchObject({ cleared: false, locked: true });
  // ランチの あとは セキュリティ。バグ探し（ステージ2）は まだ 開かない（tomy さん 2026-12-12）
  expect(all.find((s) => s.id === "security")).toMatchObject({ locked: false });
  expect(all.find((s) => s.id === "2")).toMatchObject({ locked: true });
  expect(all.find((s) => s.id === "life")!.words!.found).toBe(2);
  expect(all.find((s) => s.id === "life")!.words!.total).toBeGreaterThan(2);
  expect(all.find((s) => s.id === "1")!.words).toBeNull();
  expect(new Set(all.map((s) => s.areaId)).size).toBe(8);

  // 8エリアのボタンがすべて画面内に収まり、次に 遊ぶ エリア（1日目）だけに 印が 付く
  const AREA_IDS = ["day1", "day1pm", "week1", "week1end", "week2", "weekend2", "week3", "later"];
  await expect(page.locator('[data-testid^="area-tab-"]')).toHaveCount(8);
  for (const id of AREA_IDS) {
    const box = await page.getByTestId(`area-tab-${id}`).boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(1280);
    expect(box!.y + box!.height).toBeLessThanOrEqual(720);
  }
  await expect(page.locator('[data-next="true"][data-testid^="area-tab-"]')).toHaveCount(1);
  await expect(page.getByTestId("area-tab-day1")).toHaveAttribute("data-next", "true");

  // ドラッグで 3D 球体を回せる
  const before = await page.evaluate(
    () =>
      (window as unknown as { __planet: { rotation: () => { rotY: number } } }).__planet.rotation()
        .rotY,
  );
  await page.mouse.move(640, 360);
  await page.mouse.down();
  await page.mouse.move(780, 350, { steps: 6 });
  await page.mouse.up();
  const after = await page.evaluate(
    () =>
      (window as unknown as { __planet: { rotation: () => { rotY: number } } }).__planet.rotation()
        .rotY,
  );
  expect(Math.abs(after - before)).toBeGreaterThan(0.2);

  await page.waitForTimeout(400);
  await page.screenshot({ path: "e2e-screens/town3d-planet.png" });

  // 2. エリア1 を選ぶとズームしてステージ選択画面（イラスト背景＋3Dアバター＋ステージ道）へ移る
  await page.getByTestId("area-tab-day1").click();
  await expect(page.getByTestId("stage-select-screen")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("area-bg-image")).toBeVisible();
  await expect(page.getByTestId("stage-path-map")).toBeVisible();
  // エリア1（1日目：入社と 研修。3けん）
  expect(await areaSpotIds(page)).toEqual(["1", "life", "security"]);
  // 次に 遊ぶ ステージ（セキュリティ）だけが 光り、はじめから 選ばれて いる
  await expect(page.locator('[data-next="true"][data-testid^="area-tab-"]')).toHaveCount(1);
  await expect(page.getByTestId("area-tab-day1")).toHaveAttribute("data-next", "true");
  await expect(page.getByTestId("stage-tab-security")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("stage-card-security")).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: "e2e-screens/town3d-area1.png" });

  // ランチのノードを押す → ランチカード（ことば数つき）が開く
  await page.getByTestId("stage-tab-life").click();
  await expect(page.getByTestId("stage-card-life")).toBeVisible();
  await expect(page.getByTestId("shop-words-lunch")).toHaveAttribute("data-found", "2");
  await expect(page.getByTestId("shop-words-lunch")).toContainText("2 /");

  // 3. エリアの切り替えとステージ選択（エリアごとの ステージの 並びは src/app/stage-order.ts）
  // エリア2（1日目：はじめての 仕事。バグ探し・依頼・勤怠・コンビニ）→ ロック中の コンビニも 押せる
  await page.getByTestId("area-tab-day1pm").click();
  await expect.poll(() => areaSpotIds(page)).toEqual(["2", "irai", "kintai", "konbini"]);
  await page.getByTestId("stage-tab-konbini").click();
  await expect(page.getByTestId("stage-card-konbini")).toBeVisible();
  await expect(page.getByTestId("stage-card-konbini")).toContainText("クリアすると");
  await page.waitForTimeout(300);
  await page.screenshot({ path: "e2e-screens/town3d-area2.png" });

  // エリア3（1週目）→ 6けん（レビューの 次に SES の 面接）。先頭は 2日目の 朝の 電話の 取り次ぎ
  await page.getByTestId("area-tab-week1").click();
  await expect
    .poll(() => areaSpotIds(page))
    .toEqual(["toritsugi", "life2", "nippo", "review", "skillsheet", "shitsumon"]);
  await page.waitForTimeout(300);
  await page.screenshot({ path: "e2e-screens/town3d-area3.png" });

  // エリア4（1週目の 金曜日と 週末）→ 配属・歓迎会・帰りの 電車・日曜日の スーパー
  await page.getByTestId("area-tab-week1end").click();
  await expect.poll(() => areaSpotIds(page)).toEqual(["3", "nomikai", "kaerimichi", "supermarket"]);
  await page.getByTestId("stage-tab-3").click();
  await expect(page.getByTestId("stage-card-3")).toBeVisible();
  // ミーティングの 上級も ステージ3の 印に 付く
  await expect(page.getByTestId("town-adv-3")).toHaveAttribute("data-cleared", "false");
  await page.waitForTimeout(300);
  await page.screenshot({ path: "e2e-screens/town3d-area4.png" });

  // エリア5（2週目。6けん）→ 電話
  await page.getByTestId("area-tab-week2").click();
  await expect
    .poll(() => areaSpotIds(page))
    .toEqual(["ame", "mail", "denwa", "yakusho", "ginko", "gomi"]);
  await page.getByTestId("stage-tab-denwa").click();
  await expect(page.getByTestId("stage-card-denwa")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "e2e-screens/town3d-area5.png" });

  // エリア6（2週目の 週末）→ 京都 1けん。ロック中の カードも 開く
  await page.getByTestId("area-tab-weekend2").click();
  await expect.poll(() => areaSpotIds(page)).toEqual(["kyoto"]);
  await page.getByTestId("stage-tab-kyoto").click();
  await expect(page.getByTestId("stage-card-kyoto")).toBeVisible();
  await expect(page.getByTestId("stage-card-kyoto")).toContainText("クリアすると");
  await page.waitForTimeout(300);
  await page.screenshot({ path: "e2e-screens/town3d-area6-kyoto.png" });

  // エリア7（3週目）→ 4けん（不在票の あとに「見つけたら、伝えて、知らせる」）
  await page.getByTestId("area-tab-week3").click();
  await expect.poll(() => areaSpotIds(page)).toEqual(["kusuri", "byoin", "yubin", "security2"]);
  await page.getByTestId("stage-tab-yubin").click();
  await expect(page.getByTestId("stage-card-yubin")).toBeVisible();

  // エリア8（5月から 秋へ）→ 4けん（給料明細の あとに 有給）
  await page.getByTestId("area-tab-later").click();
  await expect.poll(() => areaSpotIds(page)).toEqual(["shogai", "kyuryo", "yukyu", "bosai"]);
  await page.getByTestId("stage-tab-kyuryo").click();
  await expect(page.getByTestId("stage-card-kyuryo")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "e2e-screens/town3d-area8.png" });

  // エリアの 札は 8つ。帯は 横に 動き、選んだ 札は 帯の 見える 所に 入る（崩れない）
  await expect(page.locator('[data-testid^="area-tab-"]')).toHaveCount(8);
  const nav = await page
    .locator("nav")
    .filter({ has: page.getByTestId("area-tab-day1") })
    .boundingBox();
  for (const id of ["later", "day1"]) {
    if (id === "day1") await page.getByTestId("area-tab-day1").click();
    await page.waitForTimeout(500);
    const box = await page.getByTestId(`area-tab-${id}`).boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(nav!.x - 1);
    expect(box!.x + box!.width).toBeLessThanOrEqual(Math.min(1280, nav!.x + nav!.width) + 1);
    expect(box!.height).toBeLessThan(70);
  }

  // 4. 全ステージ一覧ドロワーからランチを押すとエリア1に戻ってランチカードが開く
  await page.getByTestId("area-tab-later").click();
  await page.getByTestId("toggle-all-list").click();
  await expect(page.getByTestId("town-map")).toBeVisible();
  await page.getByTestId("list-stage-tab-life").click();
  await expect(page.getByTestId("stage-card-life")).toBeVisible();
  expect(await areaSpotIds(page)).toEqual(["1", "life", "security"]);

  // 5. 「エリア選択にもどる」で 3D 球体マップに戻る
  await page.getByTestId("back-to-areas").click();
  await expect(page.getByTestId("osaka-planet-screen")).toBeVisible();

  // 6. 画質 low でも 球体→ステージ選択が動く
  await setup(page, "low");
  await page.getByTestId("area-tab-week1").click();
  await expect(page.getByTestId("stage-select-screen")).toBeVisible({ timeout: 15000 });
  await page.getByTestId("stage-tab-life2").click();
  await expect(page.getByTestId("stage-card-life2")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "e2e-screens/town3d-low.png" });

  expect(errors).toEqual([]);
});
