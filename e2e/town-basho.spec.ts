import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * 町の 場所（docs/design/12_日本の3D素材.md §7）。ステージ1の 町の道で、桃色の ピンを 押すと
 * 「ここは 〜です。」の カードが 出て、ずかんの「町の 場所」の たなに 入る。台本は 進まない（寄り道）。
 * 画質「軽い」でも ピンは 全部 ある（遠くの ビル・小物だけ 置かない）。町の 写真も 撮る。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

const BASHO: [id: string, title: string][] = [
  ["jinja", "神社"],
  ["koban", "交番"],
  ["konbini", "コンビニ"],
  ["sento", "銭湯"],
  ["shotengai", "商店街"],
  ["basutei", "バス停"],
  ["koen", "公園"],
];

const quest = (page: Page, fn: string, ...args: string[]) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (...x: string[]) => void> }).__quest[f!]?.(
        ...(a as string[]),
      ),
    [fn, args] as const,
  );
const targets = (page: Page) =>
  page.evaluate(() =>
    Object.keys(
      (window as unknown as { __quest: { layout: () => { targets: object } } }).__quest.layout()
        .targets,
    ),
  );
const waitingFor = (page: Page) =>
  page.evaluate(
    () =>
      (
        window as unknown as { __quest: { play: () => { waitingFor: string | null } } }
      ).__quest.play().waitingFor,
  );

test("町の 場所の ピンを 押すと カードが 出て、ずかんに 入る", async ({ page }) => {
  test.setTimeout(6 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: { profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false }, whys: [] },
        version: 5,
      }),
    );
  });
  await page.goto("/stage/stage1?from=s04-crossing&fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));

  // 町の道の ピンが 全部 出る（画質「軽い」でも）
  await expect
    .poll(() => targets(page), { timeout: 120000 })
    .toEqual(expect.arrayContaining(BASHO.map(([id]) => `why-basho-${id}`)));
  // 「この 場面の ことば」が 出て いたら 閉じて、町だけの 写真に する
  // 遅い CI では 札が あとから 出る ことが あるので、出たら 閉じる を しばらく くり返す
  const preview = page.getByTestId("word-preview-go");
  await expect
    .poll(
      async () => {
        if (await preview.isVisible()) await preview.click().catch(() => {});
        return page.getByTestId("word-preview").count();
      },
      { timeout: 30000, intervals: [1000] },
    )
    .toBe(0);
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${SHOTS}/town-basho-low.png` });
  const before = await waitingFor(page);

  for (const [id, title] of BASHO) {
    await quest(page, "emit", `click:why-basho-${id}`);
    await expect(page.getByTestId("why")).toContainText(title);
    if (id === "sento" || id === "shotengai" || id === "koen") {
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${SHOTS}/town-basho-${id}.png` });
    }
    await page.getByTestId("why-close").click();
    await expect(page.getByTestId("why")).toHaveCount(0);
  }
  // 寄り道なので、台本は 進まない
  expect(await waitingFor(page)).toBe(before);

  // ずかんの「町の 場所」の たなに 7つ 入る（まだの 物は 無い）
  await page.getByTestId("hud-menu").click();
  await page.getByTestId("menu-tips").click();
  await expect(page.getByTestId("basho-shelf")).toHaveAttribute("data-found", String(BASHO.length));
  for (const [id] of BASHO) await expect(page.getByTestId(`why-open-basho-${id}`)).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/town-basho-shelf.png` });
  await page.getByTestId("why-open-basho-sento").click();
  await expect(page.getByTestId("why")).toContainText("銭湯");
  await page.getByTestId("why-close").click();

  expect(errors).toEqual([]);
});
