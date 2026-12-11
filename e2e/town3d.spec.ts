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

test("3D 大阪球体マップを回してエリアを選び、ステージ選択画面と全エリア切り替えが動く", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, "normal");

  // 1. 最初は 3D「バーチャル空間 Osaka」球体マップが開く
  await expect(page.getByTestId("osaka-planet-screen")).toBeVisible();
  await expect(page.getByTestId("osaka-planet-canvas")).toBeVisible();
  await expect(page.getByTestId("select-progress")).toContainText("2 / 24");

  // 全 24 ステージが 6 エリアに 整理されている
  const all = await allSpots(page);
  expect(all).toHaveLength(24);
  expect(all.find((s) => s.id === "life")).toMatchObject({ cleared: true, locked: false });
  expect(all.find((s) => s.id === "konbini")).toMatchObject({ cleared: false, locked: true });
  expect(all.find((s) => s.id === "life")!.words!.found).toBe(2);
  expect(all.find((s) => s.id === "life")!.words!.total).toBeGreaterThan(2);
  expect(all.find((s) => s.id === "1")!.words).toBeNull();

  // 6エリアのボタンがすべて画面内に収まる
  for (const id of ["onboarding", "work", "team", "life", "kurashi", "ses"]) {
    const box = await page.getByTestId(`area-tab-${id}`).boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(1280);
  }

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
  await page.getByTestId("area-tab-onboarding").click();
  await expect(page.getByTestId("stage-select-screen")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("area-bg-image")).toBeVisible();
  await expect(page.getByTestId("stage-path-map")).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: "e2e-screens/town3d-area1.png" });

  // ランチのノードを押す → ランチカード（ことば数つき）が開く
  await page.getByTestId("stage-tab-life").click();
  await expect(page.getByTestId("stage-card-life")).toBeVisible();
  await expect(page.getByTestId("shop-words-lunch")).toHaveAttribute("data-found", "2");
  await expect(page.getByTestId("shop-words-lunch")).toContainText("2 /");

  // 3. エリア2〜5 への切り替えとステージ選択
  await page.getByTestId("area-tab-work").click();
  await page.getByTestId("stage-tab-2").click();
  await expect(page.getByTestId("stage-card-2")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "e2e-screens/town3d-area2.png" });

  await page.getByTestId("area-tab-life").click();
  await page.getByTestId("stage-tab-konbini").click();
  await expect(page.getByTestId("stage-card-konbini")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "e2e-screens/town3d-area4.png" });

  await page.getByTestId("area-tab-kurashi").click();
  await page.getByTestId("stage-tab-yubin").click();
  await expect(page.getByTestId("stage-card-yubin")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "e2e-screens/town3d-area5.png" });

  // 4. 全ステージ一覧ドロワーからランチを押すとエリア1に戻ってランチカードが開く
  await page.getByTestId("toggle-all-list").click();
  await expect(page.getByTestId("town-map")).toBeVisible();
  await page.getByTestId("list-stage-tab-life").click();
  await expect(page.getByTestId("stage-card-life")).toBeVisible();

  // 5. 「エリア選択にもどる」で 3D 球体マップに戻る
  await page.getByTestId("back-to-areas").click();
  await expect(page.getByTestId("osaka-planet-screen")).toBeVisible();

  // 6. 画質 low でも 球体→ステージ選択が動く
  await setup(page, "low");
  await page.getByTestId("area-tab-life").click();
  await expect(page.getByTestId("stage-select-screen")).toBeVisible({ timeout: 15000 });
  await page.getByTestId("stage-tab-life2").click();
  await expect(page.getByTestId("stage-card-life2")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "e2e-screens/town3d-low.png" });

  expect(errors).toEqual([]);
});
