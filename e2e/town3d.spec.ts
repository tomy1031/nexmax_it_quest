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
  await expect(page.getByTestId("select-progress")).toContainText("2 / 64");

  // はじめから 出て いる 64 ステージ（2027-01-01 に「パソコンの 準備」を 足した）（給料明細は 隠して ある）が 案件ごとの 14 エリア（仕事 9・町の 生活 5。はじめての チケットと 自社開発を 足した）に 整理されている（docs/design/13_週ごとの並び.md §14）
  const all = await allSpots(page);
  expect(all).toHaveLength(64);
  expect(all.find((s) => s.id === "life")).toMatchObject({ cleared: true, locked: false });
  expect(all.find((s) => s.id === "konbini")).toMatchObject({ cleared: false, locked: true });
  // 入社の 日: ランチの あとは バグ探し（ステージ2）。セキュリティは 第3週の エリアなので まだ 開かない
  expect(all.find((s) => s.id === "2")).toMatchObject({ locked: false });
  expect(all.find((s) => s.id === "security")).toMatchObject({ locked: true });
  // 町の 生活は、仕事の ステージを 終えるまで 開かない
  expect(all.find((s) => s.id === "life2")).toMatchObject({ locked: true });
  expect(all.find((s) => s.id === "life")!.words!.found).toBe(2);
  expect(all.find((s) => s.id === "life")!.words!.total).toBeGreaterThan(2);
  expect(all.find((s) => s.id === "1")!.words).toBeNull();
  expect(new Set(all.map((s) => s.areaId)).size).toBe(14);

  // 10エリアのボタンがすべて画面内に収まり、次に 遊ぶ エリア（入社の 日）だけに 印が 付く
  const AREA_IDS = [
    "join",
    "tickets",
    "protect",
    "request",
    "ses",
    "aoba",
    "deliver",
    "ido",
    "town1",
    "town2",
    "town3",
    "town4",
    "town5",
  ];
  await expect(page.locator('[data-testid^="area-tab-"]')).toHaveCount(14);
  for (const id of AREA_IDS) {
    const box = await page.getByTestId(`area-tab-${id}`).boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(1280);
    expect(box!.y + box!.height).toBeLessThanOrEqual(720);
  }
  await expect(page.locator('[data-next="true"][data-testid^="area-tab-"]')).toHaveCount(1);
  await expect(page.getByTestId("area-tab-join")).toHaveAttribute("data-next", "true");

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

  // どの 向きに 回しても、エリアと 名所の 札が 画面の ボタンの 下に 入らない。名所の 名前も 出る
  const names = new Set<string>();
  for (const [y, x] of [
    [-0.02, 0.05],
    [0.9, 0.1],
    [2.5, 0.1],
    [-2.8, 0.15],
    [0, 0.6],
    [0, -0.6],
  ] as const) {
    const look = () =>
      page.evaluate(
        ([ry, rx]) => {
          (
            window as unknown as { __planet: { spin: (y: number, x: number) => void } }
          ).__planet.spin(ry!, rx!);
          const on = (el: Element) => Number(getComputedStyle(el).opacity) > 0.9;
          const labels = Array.from(document.querySelectorAll(".osaka-pins > *")).filter(on);
          const under = labels.filter((el) => {
            const r = el.getBoundingClientRect();
            return Array.from(document.querySelectorAll("[data-pin-avoid]")).some((o) => {
              const b = o.getBoundingClientRect();
              return (
                r.left < b.right - 1 &&
                b.left < r.right - 1 &&
                r.top < b.bottom - 1 &&
                b.top < r.bottom - 1
              );
            });
          });
          const id = (el: Element) => el.getAttribute("data-testid") ?? "";
          return { shown: labels.map(id), under: under.map(id) };
        },
        [y, x],
      );
    await look();
    // おそい 機械では、900ms の 間に 1枚も 描けない ことが ある。新しい 向きが 描かれるまで 待ってから 札を 読む
    const drawn = () =>
      page.evaluate(() =>
        (window as unknown as { __planet: { drawn: () => number } }).__planet.drawn(),
      );
    const from = await drawn();
    await expect.poll(drawn, { timeout: 30_000 }).toBeGreaterThan(from + 3);
    await page.waitForTimeout(900);
    await expect.poll(async () => (await look()).under).toEqual([]);
    for (const id of (await look()).shown) names.add(id);
  }
  expect([...names]).toEqual(
    expect.arrayContaining(["planet-mark-castle", "planet-mark-kofun", "planet-area-join"]),
  );

  // 2. エリア1 を 1回目クリックすると地球儀が回転して説明が広がり、2回目クリックでステージ選択画面へ移る
  await page.getByTestId("area-tab-join").click();
  await expect(page.getByTestId("osaka-planet-screen")).toBeVisible();
  await expect(page.getByTestId("planet-area-enter-join")).toBeVisible();
  await page.getByTestId("area-tab-join").click();
  await expect(page.getByTestId("stage-select-screen")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("area-bg-image")).toBeVisible();
  await expect(page.getByTestId("stage-path-map")).toBeVisible();
  // エリア1（入社の 日。5けん。2027-01-01 に「パソコンの 準備」を いちばん 前に 足した）
  expect(await areaSpotIds(page)).toEqual(["junbi", "1", "life", "2", "konbini"]);
  // 次に 遊ぶ ステージ（バグ探し）だけが 光り、はじめから 選ばれて いる
  await expect(page.locator('[data-next="true"][data-testid^="area-tab-"]')).toHaveCount(1);
  await expect(page.getByTestId("area-tab-join")).toHaveAttribute("data-next", "true");
  await expect(page.getByTestId("stage-tab-2")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("stage-card-2")).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: "e2e-screens/town3d-area1.png" });

  // ランチのノードを押す → ランチカード（ことば数つき）が開く
  await page.getByTestId("stage-tab-life").click();
  await expect(page.getByTestId("stage-card-life")).toBeVisible();
  await expect(page.getByTestId("shop-words-lunch")).toHaveAttribute("data-found", "2");
  await expect(page.getByTestId("shop-words-lunch")).toContainText("2 /");

  // 3. エリアの切り替えとステージ選択（エリアごとの ステージの 並びは src/app/stage-order.ts）
  // はじめての チケット・2つ目の チケット（第2週）→ コンビニの 次
  await page.getByTestId("area-tab-tickets").click();
  await expect.poll(() => areaSpotIds(page)).toEqual(["ticket", "ticket2"]);

  // 会社の データを 守る→ ロック中の セキュリティも 押せる
  await page.getByTestId("area-tab-protect").click();
  await expect.poll(() => areaSpotIds(page)).toEqual(["security", "security2"]);
  await page.getByTestId("stage-tab-security").click();
  await expect(page.getByTestId("stage-card-security")).toBeVisible();
  await expect(page.getByTestId("stage-card-security")).toContainText("クリアすると");
  await page.waitForTimeout(300);
  await page.screenshot({ path: "e2e-screens/town3d-area2.png" });

  // エリア3（たのまれた 仕事）→ 依頼・雨の 朝・質問・日報・伝え方
  await page.getByTestId("area-tab-request").click();
  await expect
    .poll(() => areaSpotIds(page))
    .toEqual(["irai", "ame", "shitsumon", "nippo", "horenso"]);
  await page.waitForTimeout(300);
  await page.screenshot({ path: "e2e-screens/town3d-area3.png" });

  // エリア4（SES ネオンモール）→ スキルシートと 面接
  await page.getByTestId("area-tab-ses").click();
  await expect
    .poll(() => areaSpotIds(page))
    .toEqual(["skillsheet", "hajimete", "shiyosho", "shokudo", "card", "kisha"]);

  // エリア5（受託 Aoba）→ 配属・メール・打ち合わせ・電話
  await page.getByTestId("area-tab-aoba").click();
  await expect
    .poll(() => areaSpotIds(page))
    .toEqual(["3", "seiri", "miseru", "mail", "uchiawase", "denwa"]);
  await page.getByTestId("stage-tab-3").click();
  await expect(page.getByTestId("stage-card-3")).toBeVisible();
  // 炎アイコン（town-adv-3）は廃止され、基本クリア前は上級がロックされる（2026-12-21 #2）
  await expect(page.getByTestId("town-adv-3")).toHaveCount(0);
  await page.waitForTimeout(300);
  await page.screenshot({ path: "e2e-screens/town3d-area4.png" });

  // エリア6（作って とどける）→ 設計書・レビュー・テスト・公開・本番の エラー
  await page.getByTestId("area-tab-deliver").click();
  await expect
    .poll(() => areaSpotIds(page))
    .toEqual(["sekkei", "review", "test", "kokai", "shogai", "mittsu"]);

  // 自社開発 IDO → IDO を 知る・現地調査・物語と 売り方（docs/design/19_案件の構成.md §23〜§25）
  await page.getByTestId("area-tab-ido").click();
  await expect
    .poll(() => areaSpotIds(page))
    .toEqual(["ido-shiru", "ido-chosa", "ido-kikaku", "ido-compe", "ido-release"]);

  // エリア7（町の 生活1。5けん）
  await page.getByTestId("area-tab-town1").click();
  await expect
    .poll(() => areaSpotIds(page))
    .toEqual(["hanami", "life2", "nomikai", "kaerimichi", "heya"]);
  await page.getByTestId("stage-tab-heya").click();
  await expect(page.getByTestId("stage-card-heya")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "e2e-screens/town3d-area5.png" });

  // エリア8（町の 生活2）→ 京都。ロック中の カードも 開く
  await page.getByTestId("area-tab-town2").click();
  await expect
    .poll(() => areaSpotIds(page))
    .toEqual(["supermarket", "hyakkin", "hanko", "gomi", "kyoto"]);
  await page.getByTestId("stage-tab-kyoto").click();
  await expect(page.getByTestId("stage-card-kyoto")).toBeVisible();
  await expect(page.getByTestId("stage-card-kyoto")).toContainText("クリアすると");
  await page.waitForTimeout(300);
  await page.screenshot({ path: "e2e-screens/town3d-area6-kyoto.png" });

  // エリア9（町の 生活3）→ 薬局・経費・病院・不在票・奈良・健康診断
  await page.getByTestId("area-tab-town3").click();
  await expect
    .poll(() => areaSpotIds(page))
    .toEqual(["kusuri", "keihi", "byoin", "yubin", "nara", "kenshin"]);
  await page.getByTestId("stage-tab-byoin").click();
  await expect(page.getByTestId("stage-card-byoin")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "e2e-screens/town3d-area8.png" });

  // 町の 生活4 → 国際郵便・神戸・地震・台風
  await page.getByTestId("area-tab-town4").click();
  await expect.poll(() => areaSpotIds(page)).toEqual(["ems", "kobe", "bosai", "taifu"]);
  await page.waitForTimeout(300);
  await page.screenshot({ path: "e2e-screens/town3d-area9.png" });

  // 季節の 行事 → 夏祭り・忘年会・初詣
  await page.getByTestId("area-tab-town5").click();
  await expect.poll(() => areaSpotIds(page)).toEqual(["matsuri", "bonenkai", "hatsumode"]);
  await page.waitForTimeout(300);
  await page.screenshot({ path: "e2e-screens/town3d-area14.png" });

  // エリアの 札は 10。帯は 横に 動き、選んだ 札は 帯の 見える 所に 入る（崩れない）
  await expect(page.locator('[data-testid^="area-tab-"]')).toHaveCount(14);
  const nav = await page
    .locator("nav")
    .filter({ has: page.getByTestId("area-tab-join") })
    .boundingBox();
  for (const id of ["town5", "join"]) {
    if (id === "join") await page.getByTestId("area-tab-join").click();
    await page.waitForTimeout(500);
    const box = await page.getByTestId(`area-tab-${id}`).boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(nav!.x - 1);
    expect(box!.x + box!.width).toBeLessThanOrEqual(Math.min(1280, nav!.x + nav!.width) + 1);
    expect(box!.height).toBeLessThan(70);
  }

  // 1280 の はばでは、どの エリアを 選んでも 11の 札が 全部 帯の 中に 入る（端で 切れない）
  for (const picked of AREA_IDS) {
    await page.getByTestId(`area-tab-${picked}`).click();
    await expect(page.getByTestId(`area-tab-${picked}`)).toHaveAttribute("aria-pressed", "true");
    // 札の はばが 変わる 動き（transition）が 終わるまで 待つ
    await expect
      .poll(() =>
        page
          .locator("nav")
          .filter({ has: page.getByTestId("area-tab-join") })
          .evaluate((el) => {
            const bar = el.getBoundingClientRect();
            return Array.from(el.querySelectorAll("button"))
              .filter((b) => {
                const r = b.getBoundingClientRect();
                return r.left < bar.left - 1 || r.right > bar.right + 1;
              })
              .map((b) => b.dataset.testid);
          }),
      )
      .toEqual([]);
  }

  // 4. 全ステージ一覧ドロワーからランチを押すとエリア1に戻ってランチカードが開く
  await page.getByTestId("area-tab-town3").click();
  await page.getByTestId("toggle-all-list").click();
  await expect(page.getByTestId("town-map")).toBeVisible();
  await page.getByTestId("list-stage-tab-life").click();
  await expect(page.getByTestId("stage-card-life")).toBeVisible();
  expect(await areaSpotIds(page)).toEqual(["junbi", "1", "life", "2", "konbini"]);

  // 5. 「エリア選択にもどる」で 3D 球体マップに戻る
  await page.getByTestId("back-to-areas").click();
  await expect(page.getByTestId("osaka-planet-screen")).toBeVisible();

  // 6. 画質 low でも 球体→ステージ選択が動く（1回目で選択・2回目で入る）
  await setup(page, "low");
  await page.getByTestId("area-tab-town1").click();
  await page.getByTestId("area-tab-town1").click();
  await expect(page.getByTestId("stage-select-screen")).toBeVisible({ timeout: 15000 });
  await page.getByTestId("stage-tab-life2").click();
  await expect(page.getByTestId("stage-card-life2")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "e2e-screens/town3d-low.png" });

  expect(errors).toEqual([]);
});
