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
  for (let i = 0; i < 40; i += 1) {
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

  // 全 30 ステージが 8 エリア（日と 週。2週目の 週末の 京都を 足した）に 整理されている（docs/design/13_週ごとの並び.md §3）
  const all = await allSpots(page);
  expect(all).toHaveLength(30);
  expect(all.find((s) => s.id === "life")).toMatchObject({ cleared: true, locked: false });
  expect(all.find((s) => s.id === "konbini")).toMatchObject({ cleared: false, locked: true });
  // ランチの あとは セキュリティ。バグ探し（ステージ2）は まだ 開かない（tomy さん 2026-12-12）
  expect(all.find((s) => s.id === "security")).toMatchObject({ locked: false });
  expect(all.find((s) => s.id === "2")).toMatchObject({ locked: true });
  expect(all.find((s) => s.id === "life")!.words!.found).toBe(2);
  expect(all.find((s) => s.id === "life")!.words!.total).toBeGreaterThan(2);
  expect(all.find((s) => s.id === "1")!.words).toBeNull();

  // 初期表示は エリア1（1日目：入社と 研修。3けん）。右の ステージ一覧より 左の 3D 領域に 見やすく 並ぶ
  const area1 = await spots(page);
  expect(area1.map((s) => s.id)).toEqual(["1", "life", "security"]);
  // 次に 遊ぶ ステージ（セキュリティ）だけが 光り、はじめから 選ばれて いる
  await expect(page.locator('[data-next="true"][data-testid^="stage-tab-"]')).toHaveCount(1);
  await expect(page.getByTestId("stage-tab-security")).toHaveAttribute("data-next", "true");
  await expect(page.getByTestId("stage-tab-security")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("area-tab-day1")).toHaveAttribute("data-next", "true");
  const listBox = await page.getByTestId("town-map").boundingBox();
  for (const s of area1) {
    expect(s.x).toBeGreaterThan(0);
    expect(s.x).toBeLessThan(listBox!.x);
    expect(s.y).toBeGreaterThan(110);
  }

  // 進み具合バーが 表示される
  await expect(page.getByTestId("select-progress")).toContainText("2 / 30");

  await page.waitForTimeout(1200);
  await page.screenshot({ path: "e2e-screens/town3d-area1.png" });

  // エリア1 の ランチ建物を 3D クリック → ランチの カード（ことば数つき）
  await clickBuilding(page, "life");
  await expect(page.getByTestId("stage-card-life")).toBeVisible();
  await expect(page.getByTestId("shop-words-lunch")).toHaveAttribute("data-found", "2");
  await expect(page.getByTestId("shop-words-lunch")).toContainText("2 /");

  // エリア5（2週目。6けん）に 切り替え → 6けんが 3D に 出る → 電話を クリック
  await page.getByTestId("area-tab-week2").click();
  await expect
    .poll(async () => (await spots(page)).map((s) => s.id))
    .toEqual(["ame", "mail", "denwa", "yakusho", "ginko", "gomi"]);
  await clickBuilding(page, "denwa");
  await expect(page.getByTestId("stage-card-denwa")).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "e2e-screens/town3d-area5.png" });

  // エリア2（1日目：はじめての 仕事。バグ探し・依頼・勤怠・コンビニ）→ ロック中の コンビニも 押せる
  await page.getByTestId("area-tab-day1pm").click();
  await expect
    .poll(async () => (await spots(page)).map((s) => s.id))
    .toEqual(["2", "irai", "kintai", "konbini"]);
  await clickBuilding(page, "konbini");
  await expect(page.getByTestId("stage-card-konbini")).toBeVisible();
  await expect(page.getByTestId("stage-card-konbini")).toContainText("クリアすると");
  await page.waitForTimeout(600);
  await page.screenshot({ path: "e2e-screens/town3d-area2.png" });

  // エリア3（1週目）→ 5けん。先頭は 2日目の 朝の 電話の 取り次ぎ
  await page.getByTestId("area-tab-week1").click();
  await expect
    .poll(async () => (await spots(page)).map((s) => s.id))
    .toEqual(["toritsugi", "life2", "nippo", "review", "shitsumon"]);
  await page.waitForTimeout(600);
  await page.screenshot({ path: "e2e-screens/town3d-area3.png" });

  // エリア4（1週目の 金曜日と 週末）→ 配属・歓迎会・帰りの 電車・日曜日の スーパー
  await page.getByTestId("area-tab-week1end").click();
  await expect
    .poll(async () => (await spots(page)).map((s) => s.id))
    .toEqual(["3", "nomikai", "kaerimichi", "supermarket"]);
  await clickBuilding(page, "3");
  await expect(page.getByTestId("stage-card-3")).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "e2e-screens/town3d-area4.png" });

  // エリア6（2週目の 週末）→ 京都 1けん。ロック中の カードも 開く
  await page.getByTestId("area-tab-weekend2").click();
  await expect.poll(async () => (await spots(page)).map((s) => s.id)).toEqual(["kyoto"]);
  await clickBuilding(page, "kyoto");
  await expect(page.getByTestId("stage-card-kyoto")).toBeVisible();
  await expect(page.getByTestId("stage-card-kyoto")).toContainText("クリアすると");
  await page.waitForTimeout(600);
  await page.screenshot({ path: "e2e-screens/town3d-area6-kyoto.png" });

  // エリア7（3週目）→ 3けん
  await page.getByTestId("area-tab-week3").click();
  await expect
    .poll(async () => (await spots(page)).map((s) => s.id))
    .toEqual(["kusuri", "byoin", "yubin"]);

  // エリア8（5月から 秋へ）に 切り替え → 4けん（給料明細の あとに 有給）が 3D に 出る
  await page.getByTestId("area-tab-later").click();
  await expect
    .poll(async () => (await spots(page)).map((s) => s.id))
    .toEqual(["shogai", "kyuryo", "yukyu", "bosai"]);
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
  await page.getByTestId("area-tab-later").click();
  await clickBuilding(page, "kyuryo");
  await expect(page.getByTestId("stage-card-kyuryo")).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "e2e-screens/town3d-area7.png" });

  // 右の 縦型一覧から ランチを 押すと、エリア1 に 自動で 戻って ランチの カードが 開く
  await page.getByTestId("stage-tab-life").click();
  await expect(page.getByTestId("stage-card-life")).toBeVisible();
  await expect
    .poll(async () => (await spots(page)).map((s) => s.id))
    .toEqual(["1", "life", "security"]);

  // 縦型一覧・カード・左下の 札が 重ならない
  const map = await page.getByTestId("town-map").boundingBox();
  const lifeCard = await page.getByTestId("stage-card-life").boundingBox();
  const whys = await page.getByTestId("select-whys").boundingBox();
  expect(map!.x + map!.width).toBeLessThanOrEqual(lifeCard!.x + 1);
  expect(whys!.x + whys!.width).toBeLessThanOrEqual(map!.x + 1);

  // 画質 low でも 3D マップが 出て、押せる
  await setup(page, "low");
  await page.getByTestId("area-tab-week1").click();
  await clickBuilding(page, "life2");
  await expect(page.getByTestId("stage-card-life2")).toBeVisible();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "e2e-screens/town3d-low.png" });

  expect(errors).toEqual([]);
});
