import { expect, test, type Page } from "@playwright/test";

/**
 * 管理者（DB の profiles.is_admin）は、何も クリアして いなくても 町の 全部の ステージを 開ける（tomy さん 2026-12-09）。
 * 管理者で ない 人は、これまで どおり ステージ1 だけ 開いて いる（変えて いない 所の 確かめ）。
 */
type Spot = { id: string; locked: boolean };

const spots = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __town: { allSpots: () => Spot[] } }).__town.allSpots(),
  );

async function open(page: Page, admin: boolean) {
  await page.addInitScript((admin) => {
    if (admin) {
      document.cookie = "fixture-instructor=1; path=/";
      (window as unknown as { __fakeProgress: unknown }).__fakeProgress = {
        rows: [],
        openUntil: {},
      };
    }
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: {
          profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false },
          stages: {},
          words: {},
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
          quality: "low",
          textScale: 1,
          geminiKey: "",
          geminiOk: false,
        },
        version: 1,
      }),
    );
  }, admin);
  await page.goto("/stages");
  await page.waitForFunction(() => Boolean((window as unknown as { __town?: unknown }).__town));
}

test("管理者は 全部の ステージを はじめから 開ける", async ({ page }) => {
  await open(page, true);
  await expect
    .poll(async () => (await spots(page)).filter((s) => s.locked).map((s) => s.id))
    .toEqual([]);
  expect((await spots(page)).length).toBeGreaterThan(10);
  expect((await spots(page)).find((s) => s.id === "mail")?.locked).toBe(false);
  expect((await spots(page)).find((s) => s.id === "security")?.locked).toBe(false);
  expect((await spots(page)).find((s) => s.id === "yukyu")?.locked).toBe(false);
  expect((await spots(page)).find((s) => s.id === "kyoto")?.locked).toBe(false);
});

test("管理者で ない 人は、ステージ1 だけ 開いて いる", async ({ page }) => {
  await open(page, false);
  const all = await spots(page);
  expect(all.find((s) => s.id === "1")?.locked).toBe(false);
  expect(all.find((s) => s.id === "2")?.locked).toBe(true);
  expect(all.find((s) => s.id === "supermarket")?.locked).toBe(true);
  expect(all.find((s) => s.id === "gomi")?.locked).toBe(true);
  expect(all.find((s) => s.id === "byoin")?.locked).toBe(true);
  // ランチ・コンビニ・日程の メールも まだ 開かない
  expect(all.find((s) => s.id === "life")?.locked).toBe(true);
  expect(all.find((s) => s.id === "konbini")?.locked).toBe(true);
  expect(all.find((s) => s.id === "mail")?.locked).toBe(true);
  // 情報セキュリティの 研修も ランチを クリアするまで 開かない（docs/design/13_週ごとの並び.md）
  expect(all.find((s) => s.id === "security")?.locked).toBe(true);
  // Aoba の 打ち合わせも、前の 仕事を クリアするまで 開かない
  expect(all.find((s) => s.id === "uchiawase")?.locked).toBe(true);
  expect(all.find((s) => s.id === "bosai")?.locked).toBe(true);
  expect(all.find((s) => s.id === "yubin")?.locked).toBe(true);
  expect(all.find((s) => s.id === "security2")?.locked).toBe(true);
  // 給料明細は はじめから 隠して いる（docs/design/05_先生の画面.md §15）
  expect(all.some((s) => s.id === "kyuryo")).toBe(false);
  // 先輩の 依頼も まだ 開かない（ステージ2（バグ探し）の あと）
  expect(all.find((s) => s.id === "irai")?.locked).toBe(true);
  expect(all.find((s) => s.id === "nippo")?.locked).toBe(true);
  // 有給休暇も まだ 開かない（給料明細の あと）
  expect(all.find((s) => s.id === "yukyu")?.locked).toBe(true);
  // 週末の 京都も まだ 開かない（2週目の ごみの あと）
  expect(all.find((s) => s.id === "kyoto")?.locked).toBe(true);
  // 3週目の 土曜日の 奈良・5月の 神戸も まだ 開かない
  expect(all.find((s) => s.id === "nara")?.locked).toBe(true);
  expect(all.find((s) => s.id === "kobe")?.locked).toBe(true);
});
