import { expect, test, type Page } from "@playwright/test";

/**
 * ステージ選択の 複数エリア 3D マップ（docs/design/10_ステージ選択と今後のステージ.md）。
 * エリアを 切りかえ、3D の 曲がり道の 建物を 本当に クリックして カードが 開く ことを 確かめる。
 */
type Spot = {
  id: string;
  areaId: string;
  x: number;
  y: number;
  cleared: boolean;
  locked: boolean;
  words: { found: number; total: number } | null;
};

type AllSpot = {
  id: string;
  areaId: string;
  cleared: boolean;
  locked: boolean;
  words: { found: number; total: number } | null;
};

const spots = (page: Page) =>
  page.evaluate(() => (window as unknown as { __town: { spots: () => Spot[] } }).__town.spots());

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
          // ステージ1と ランチを クリア（ランチの 店で ことばを 2つ 見つけた）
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

/** 建物を 3D の 画素で クリックする（HTML が 上に 重なって いない ことも 確かめる）。 */
async function clickBuilding(page: Page, id: string) {
  for (let i = 0; i < 20; i += 1) {
    const s = (await spots(page)).find((p) => p.id === id);
    if (!s) {
      await page.waitForTimeout(200);
      continue;
    }
    const onCanvas = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x!, y!)?.tagName === "CANVAS",
      [s.x, s.y],
    );
    expect(onCanvas).toBe(true);
    await page.mouse.click(s.x, s.y);
    if ((await page.getByTestId(`stage-tab-${id}`).getAttribute("aria-selected")) === "true")
      return;
    await page.waitForTimeout(300);
  }
  throw new Error(`建物 ${id} を 押せなかった`);
}

test("複数エリアの 3D マップで 建物を 押すと カードが 開き、エリア切り替えも 動く", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, "normal");

  // 全 27 ステージが 5 エリアに 整理されている
  const all = await allSpots(page);
  expect(all).toHaveLength(27);
  expect(all.find((s) => s.id === "life")).toMatchObject({ cleared: true, locked: false });
  expect(all.find((s) => s.id === "konbini")).toMatchObject({ cleared: false, locked: true });
  expect(all.find((s) => s.id === "life")!.words!.found).toBe(2);
  expect(all.find((s) => s.id === "life")!.words!.total).toBeGreaterThan(2);
  expect(all.find((s) => s.id === "1")!.words).toBeNull();

  // 初期表示は エリア1（4けん）。右の ステージ一覧より 左の 3D 領域に 見やすく 並ぶ
  const area1 = await spots(page);
  expect(area1.map((s) => s.id)).toEqual(["1", "life", "nomikai", "kaerimichi"]);
  const listBox = await page.getByTestId("town-map").boundingBox();
  for (const s of area1) {
    expect(s.x).toBeGreaterThan(0);
    expect(s.x).toBeLessThan(listBox!.x);
    expect(s.y).toBeGreaterThan(110);
  }

  // 進み具合バーが 表示される
  await expect(page.getByTestId("select-progress")).toContainText("2 / 27");

  await page.waitForTimeout(1200);
  await page.screenshot({ path: "e2e-screens/town3d-area1.png" });

  // エリア1 の ランチ建物を 3D クリック → ランチの カード（ことば数つき）
  await clickBuilding(page, "life");
  await expect(page.getByTestId("stage-card-life")).toBeVisible();
  await expect(page.getByTestId("shop-words-lunch")).toHaveAttribute("data-found", "2");
  await expect(page.getByTestId("shop-words-lunch")).toContainText("2 /");

  // エリア2（IT の 仕事）に 切り替え → 9けんが 3D に 出る（セキュリティ・依頼・勤怠は ステージ2の 次。並べ直しで 1日目の 午後の エリアへ 動かす）→ ステージ2 を クリック
  await page.getByTestId("area-tab-work").click();
  await expect
    .poll(async () => (await spots(page)).map((s) => s.id))
    .toEqual(["2", "security", "irai", "kintai", "nippo", "review", "shitsumon", "denwa", "mail"]);
  await clickBuilding(page, "2");
  await expect(page.getByTestId("stage-card-2")).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "e2e-screens/town3d-area2.png" });

  // エリア4（町の 店と 病院）に 切り替え → 5けんが 3D に 出る → ロック中の コンビニも 押せる
  await page.getByTestId("area-tab-life").click();
  await expect
    .poll(async () => (await spots(page)).map((s) => s.id))
    .toEqual(["life2", "konbini", "supermarket", "kusuri", "byoin"]);
  await clickBuilding(page, "konbini");
  await expect(page.getByTestId("stage-card-konbini")).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "e2e-screens/town3d-area4.png" });

  // エリア5（手続きと そなえ）に 切り替え → 6けんが 3D に 出る。エリアの 札は 5つとも 画面の 中に 入る
  await page.getByTestId("area-tab-kurashi").click();
  await expect
    .poll(async () => (await spots(page)).map((s) => s.id))
    .toEqual(["yakusho", "ginko", "gomi", "yubin", "bosai", "kyuryo"]);
  for (const id of ["onboarding", "work", "team", "life", "kurashi"]) {
    const box = await page.getByTestId(`area-tab-${id}`).boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(1280);
  }
  await clickBuilding(page, "yubin");
  await expect(page.getByTestId("stage-card-yubin")).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "e2e-screens/town3d-area5.png" });

  // 右の 縦型一覧から ランチを 押すと、エリア1 に 自動で 戻って ランチの カードが 開く
  await page.getByTestId("stage-tab-life").click();
  await expect(page.getByTestId("stage-card-life")).toBeVisible();
  await expect
    .poll(async () => (await spots(page)).map((s) => s.id))
    .toEqual(["1", "life", "nomikai", "kaerimichi"]);

  // 縦型一覧・カード・左下の 札が 重ならない
  const map = await page.getByTestId("town-map").boundingBox();
  const lifeCard = await page.getByTestId("stage-card-life").boundingBox();
  const whys = await page.getByTestId("select-whys").boundingBox();
  expect(map!.x + map!.width).toBeLessThanOrEqual(lifeCard!.x + 1);
  expect(whys!.x + whys!.width).toBeLessThanOrEqual(map!.x + 1);

  // 画質 low でも 3D マップが 出て、押せる
  await setup(page, "low");
  await page.getByTestId("area-tab-life").click();
  await clickBuilding(page, "life2");
  await expect(page.getByTestId("stage-card-life2")).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "e2e-screens/town3d-low.png" });

  expect(errors).toEqual([]);
});
