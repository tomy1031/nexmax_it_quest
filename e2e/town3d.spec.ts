import { expect, test, type Page } from "@playwright/test";

/**
 * ステージ選択の うしろの 3D の 町（07 の E2・G7・D5。docs/design/00_全体設計.md §2.1）。
 * 3D の 建物を 本当に クリックして、その ステージの カードが 開く ことを 確かめる（VR の 光線と 同じ Interactable）。
 * 建物の 画面の 位置は、開発用の 口 window.__town.spots() で 分かる。
 */
type Spot = {
  id: string;
  x: number;
  y: number;
  cleared: boolean;
  locked: boolean;
  words: { found: number; total: number } | null;
};

const spots = (page: Page) =>
  page.evaluate(() => (window as unknown as { __town: { spots: () => Spot[] } }).__town.spots());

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
    const s = (await spots(page)).find((p) => p.id === id)!;
    const onCanvas = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x!, y!)?.tagName === "CANVAS",
      [s.x, s.y],
    );
    expect(onCanvas).toBe(true);
    await page.mouse.click(s.x, s.y);
    // 重い 機械では 1回目の クリックが 描く 前に 来る ことが ある。毎回 確かめる
    if ((await page.getByTestId(`stage-tab-${id}`).getAttribute("aria-selected")) === "true")
      return;
    await page.waitForTimeout(300);
  }
  throw new Error(`建物 ${id} を 押せなかった`);
}

test("3D の 町の 建物を 押すと、その ステージの カードが 開く（店の ことばの 数も 出る）", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, "normal");

  // 仕事の 10けんと 生活の 8けんが 町に ある。全部 画面の 中（右の カードより 左）に 見える
  const all = await spots(page);
  expect(all.map((s) => s.id)).toEqual([
    "1",
    "2",
    "nippo",
    "review",
    "denwa",
    "shitsumon",
    "3",
    "shogai",
    "kaerimichi",
    "ame",
    "life",
    "nomikai",
    "life2",
    "konbini",
    "supermarket",
    "kusuri",
    "yakusho",
    "ginko",
  ]);
  const card = await page.getByTestId("stage-card-1").boundingBox();
  for (const s of all) {
    expect(s.x).toBeGreaterThan(0);
    expect(s.x).toBeLessThan(card!.x);
    expect(s.y).toBeGreaterThan(80);
  }
  expect(all.find((s) => s.id === "life")).toMatchObject({ cleared: true, locked: false });
  expect(all.find((s) => s.id === "konbini")).toMatchObject({ cleared: false, locked: true });
  // D5: 店ごとの ことばの 数（ランチの 店で 2つ 見つけた）。会社や 駅には 出ない
  expect(all.find((s) => s.id === "life")!.words!.found).toBe(2);
  expect(all.find((s) => s.id === "life")!.words!.total).toBeGreaterThan(2);
  expect(all.find((s) => s.id === "1")!.words).toBeNull();

  await page.waitForTimeout(1500);
  await page.screenshot({ path: "e2e-screens/town3d-day.png" });

  // ランチの 建物を 3D で 押す → ランチの カード（ことばの 数つき）
  await clickBuilding(page, "life");
  await expect(page.getByTestId("stage-card-life")).toBeVisible();
  await expect(page.getByTestId("shop-words-lunch")).toHaveAttribute("data-found", "2");
  await expect(page.getByTestId("shop-words-lunch")).toContainText("2 /");
  // まだ 開いて いない 建物も 押せる（カードに「まだ」の 説明が 出る）
  await clickBuilding(page, "konbini");
  await expect(page.getByTestId("stage-card-konbini")).toBeVisible();
  // ステージ2（会社の ビル）
  await clickBuilding(page, "2");
  await expect(page.getByTestId("stage-card-2")).toBeVisible();
  // 一覧の 札を 押しても 同じ 動き
  await page.getByTestId("stage-tab-life").click();
  await expect(page.getByTestId("stage-card-life")).toBeVisible();
  // カードと 一覧と 3D の 町が 重ならない（一覧は カードの 上・3D の 建物は カードの 左）
  const map = await page.getByTestId("town-map").boundingBox();
  const lifeCard = await page.getByTestId("stage-card-life").boundingBox();
  expect(map!.y + map!.height).toBeLessThanOrEqual(lifeCard!.y + 1);
  await page.waitForTimeout(800);
  await page.screenshot({ path: "e2e-screens/town3d-click-life.png" });

  // 画質 low でも 町が 出て、押せる
  await setup(page, "low");
  await clickBuilding(page, "life2");
  await expect(page.getByTestId("stage-card-life2")).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "e2e-screens/town3d-low.png" });

  expect(errors).toEqual([]);
});
