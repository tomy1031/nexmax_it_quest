import { passWordPreview } from "./helpers";
import { expectItinerary, searchCommute } from "./navigation-helpers";
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

mkdirSync("e2e-screens", { recursive: true });

type Play = {
  sectionId: string;
  line: unknown;
  verdict: unknown;
  choice: { options: string[] } | null;
  dream: unknown;
  panel: { id: string } | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
  tip: string | null;
  focus: string | null;
  timeCard: unknown;
};
type Dev = {
  play: () => Play;
  project: (x: number, y: number, z: number) => { x: number; y: number } | null;
};
type Saved = {
  leaveAt?: string;
  inventory?: string[];
  icocaBalance?: number;
  passStart?: string;
  commuteRoute?: string;
};
const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: Dev }).__quest.play());
const quest = (page: Page, fn: string, arg?: string | number) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: string | number) => void> }).__quest[
        f!
      ]?.(a),
    [fn, arg] as const,
  );
const save = (page: Page): Promise<Saved> =>
  page.evaluate(() => JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state);

async function open(page: Page, section?: string, saved?: Saved) {
  await page.addInitScript(() => {
    const state = window as Window & { __ticketScreens?: string[] };
    state.__ticketScreens = [];
    window.addEventListener("ticket-machine:screen", (event) => {
      state.__ticketScreens?.push((event as CustomEvent<string>).detail);
    });
  });
  await page.goto("/");
  await page.evaluate((state) => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { sound: false, furigana: true, quality: "low", qualityChosen: true },
        version: 1,
      }),
    );
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: {
          profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false },
          inventory: [],
          stages: {},
          ...state,
        },
        version: 7,
      }),
    );
  }, saved);
  await page.goto(`/stage/stage1?fast=1${section ? "&from=" + section : ""}`);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
}

/** カードは閉じる。券売機の購入・チャージは代行しない。 */
async function until(page: Page, stop: (state: Play) => boolean) {
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    const p = await play(page);
    if (stop(p)) return p;
    if (p.wordPreview) await passWordPreview(page);
    else if (p.wordCheck) await quest(page, "closeWords");
    else if (p.tip) await page.getByTestId("tip-close").click();
    // 日付と 時間の 札（前の 日の 夜・次の 朝の はじめ）
    else if (p.line || p.verdict || p.dream || p.timeCard) await quest(page, "advance");
    else if (p.choice && p.sectionId === "s09-train") await quest(page, "choose", 1);
    else if (p.waitingFor && !p.waitingFor.startsWith("ticket:"))
      await quest(page, "emit", p.waitingFor);
    else if (p.panel) throw new Error(`Unexpected panel: ${p.panel.id}`);
    await page.waitForTimeout(125);
  }
  throw new Error(`Stage did not reach checkpoint: ${JSON.stringify(await play(page))}`);
}

const ticketScreens = (page: Page) =>
  page.evaluate(() => (window as Window & { __ticketScreens?: string[] }).__ticketScreens ?? []);

async function waitForTicketCamera(page: Page) {
  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const { project } = (window as unknown as { __quest: Dev }).__quest;
          const a = project(3.2 - 0.28, 1.235, -7.255);
          const b = project(3.2 + 0.28, 1.235, -7.255);
          const c = project(3.2, 1.235, -7.255);
          return (
            !!a &&
            !!b &&
            !!c &&
            Math.abs(b.x - a.x) >= innerWidth * 0.43 &&
            Math.abs(c.x - innerWidth / 2) < innerWidth * 0.07 &&
            Math.abs(c.y - innerHeight / 2) < innerHeight * 0.14
          );
        }),
      { timeout: 25_000 },
    )
    .toBe(true);
}

async function machine(page: Page, screenX: number, screenY: number, next: string) {
  const before = (await ticketScreens(page)).length;
  const hit = await page.evaluate(
    ([x, y]) => {
      const sy = (0.5 - y! / 900) * 0.42;
      const p = (window as unknown as { __quest: Dev }).__quest.project(
        3.2 + (x! / 1200 - 0.5) * 0.56,
        1.235 + sy * Math.cos(-0.18),
        -7.6 + 0.345 + sy * Math.sin(-0.18),
      );
      return p && document.elementFromPoint(p.x, p.y) instanceof HTMLCanvasElement ? p : null;
    },
    [screenX, screenY],
  );
  expect(hit, "the real ticket canvas receives the click").not.toBeNull();
  await page.mouse.click(hit!.x, hit!.y);
  // 後ろの段階へ進むまで固定時間でクリックを重ねない。
  await expect
    .poll(async () => (await ticketScreens(page)).slice(before), { timeout: 12_000 })
    .toContain(next);
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

async function openEveningMap(page: Page) {
  await until(page, (p) => p.panel?.id === "nmchat");
  await page.getByTestId("channel-onboarding").click();
  await page.getByTestId("nmchat-close").click();
  await until(page, (p) => p.sectionId === "s00-yoru" && p.panel?.id === "route-search");
  await expect(page.getByTestId("navigation-layout")).toHaveAttribute("data-nav-step", "place");
}

test("前夜に会社への行き方を検索でき、結果を保存せず翌朝に進む", async ({ page }) => {
  await open(page);
  await openEveningMap(page);
  await expect(page.getByTestId("nav-close")).toBeVisible();
  await searchCommute(page, "あわざ", true);
  await expectItinerary(page, true);
  await expect(page.getByTestId("commute-to-ticket")).toHaveCount(0);
  await page.screenshot({ path: "e2e-screens/commute-evening-search.png" });
  await page.getByTestId("nav-close").click();
  await until(page, (p) => p.sectionId === "s01-wake");
  expect((await save(page)).commuteRoute).toBeFalsy();
  expect((await save(page)).leaveAt).toBe("8:00");
});

test("前夜の検索をスキップしても翌朝に進む", async ({ page }) => {
  await open(page);
  await openEveningMap(page);
  await page.getByTestId("nav-close").click();
  await until(page, (p) => p.sectionId === "s01-wake");
  expect((await save(page)).commuteRoute).toBeFalsy();
});

test("案内のまま3Dの券売機で定期券を買い、チャージする", async ({ page }) => {
  test.setTimeout(150_000);
  await open(page, "s05-routemap");
  await until(page, (p) => p.panel?.id === "commute-guide");
  await searchCommute(page);
  await expect(page.getByTestId("navigation-line-M")).toBeVisible();
  await expect(page.getByTestId("navigation-line-C")).toHaveCount(1);
  await expect(page.getByTestId("commute-to-ticket")).toHaveCount(0);
  await page.getByTestId("nav-result").click();
  await expectItinerary(page);
  await page.screenshot({ path: "e2e-screens/commute-navigation-selected.png" });
  await page.getByTestId("commute-to-ticket").click();
  expect((await save(page)).commuteRoute).toBe("tennoji-hommachi-awaza");
  await until(page, (p) => p.waitingFor === "ticket:purchased" && p.focus === "pass-machine");
  await waitForTicketCamera(page);
  await expect.poll(() => ticketScreens(page)).toContain("top");
  // 3Dモデルの実際のボタンを押し、その操作の次画面まで確認する。
  await machine(page, 324, 379, "new");
  await machine(page, 324, 379, "kind");
  await machine(page, 324, 379, "via");
  await page.screenshot({ path: "e2e-screens/commute-guided-pass-route.png" });
  await machine(page, 600, 620, "months");
  await machine(page, 600, 379, "confirm");
  await machine(page, 960, 805, "pay");
  await page.screenshot({ path: "e2e-screens/commute-guided-ticket.png" });
  await machine(page, 600, 590, "issuing");
  await page.screenshot({ path: "e2e-screens/commute-guided-payment-click.png" });
  await expect
    .poll(async () => (await save(page)).inventory, { timeout: 15_000 })
    .toContain("icoca-pass");
  await until(page, (p) => p.waitingFor === "ticket:charged");
  await machine(page, 876, 379, "charge");
  await machine(page, 232, 319, "charge-pay");
  await machine(page, 600, 590, "charged");
  await expect.poll(async () => (await save(page)).icocaBalance, { timeout: 15_000 }).toBe(1000);
});

test("案内にそって御堂筋線へ入り、逆向きの電車から同じホームでやり直せる", async ({ page }) => {
  await open(page, "s07-gate", { inventory: ["icoca-pass"], icocaBalance: 1000 });
  await until(page, (p) => p.sectionId === "s08-platform" && p.waitingFor === "click:train-2");
  await expect(page.getByTestId("commute-board-details")).toContainText("本町");
  await expect(page.getByTestId("commute-board-details")).toContainText("新大阪");
  await quest(page, "emit", "click:train-1");
  await expect.poll(async () => (await play(page)).waitingFor).not.toBe("click:train-2");
  await until(page, (p) => p.sectionId === "s08-platform" && p.waitingFor === "click:train-2");
  await quest(page, "emit", "click:train-2");
  await until(page, (p) => p.sectionId === "s09-train");
});

test("本町では別の階段から戻り、中央線に乗りかえて阿波座に着く", async ({ page }) => {
  await open(page, "s10-hommachi", { inventory: ["icoca-pass"], icocaBalance: 1000 });
  await until(page, (p) => p.sectionId === "s10-hommachi" && p.waitingFor === "click:stairs-C");
  await quest(page, "emit", "click:stairs-Y");
  await expect.poll(async () => (await play(page)).verdict).not.toBeNull();
  expect((await play(page)).sectionId).toBe("s10-hommachi");
  await until(page, (p) => p.waitingFor === "click:stairs-C");
  await quest(page, "emit", "click:stairs-C");
  await until(page, (p) => p.sectionId === "s11-chuo" && p.waitingFor === "click:train-2");
  await expect(page.getByTestId("commute-board-details")).toContainText("阿波座");
  await expect(page.getByTestId("commute-board-details")).toContainText("コスモスクエア");
  await quest(page, "emit", "click:train-2");
  await until(page, (p) => p.sectionId === "s13-awaza");
  expect((await save(page)).inventory).toContain("icoca-pass");
});

test("任意地図と大阪の路線を見ても、入力と選択とフォーカスを保つ", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "s05-routemap");
  await until(page, (p) => p.panel?.id === "commute-guide");
  const input = page.getByTestId("nav-destination");
  await input.fill("東京");
  await expect(page.getByTestId("nav-empty")).toBeVisible();
  await input.fill("あわざ");
  const reference = page.getByTestId("nav-reference");
  await reference.click();
  const overview = page.getByTestId("osaka-rail-overview");
  const panel = page.getByTestId("nav-reference-panel");
  // 押せる ことば（gloss-word）は 数えない
  await expect(
    panel.getByRole("button").and(page.locator(":not([data-testid=gloss-word])")),
  ).toHaveCount(3);
  await expect(panel.locator("p, ul, ol")).toHaveCount(0);
  await expect(panel.getByRole("link")).toHaveCount(2);
  const image = overview.getByRole("img", { name: /JR/ });
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
  await page.screenshot({ path: "e2e-screens/commute-navigation-osaka.png" });
  await page.getByTestId("nav-reference-close").press("Escape");
  await expect(reference).toBeFocused();
  await expect(input).toHaveValue("あわざ");
  await page.getByTestId("nav-place").click();
  await page.getByTestId("nav-walk").click();
  await expect(page.getByTestId("nav-mode-alert")).toContainText("電車");
  await expect(page.getByTestId("nav-result")).toHaveCount(0);
  await page.getByTestId("nav-train").click();
  await page.getByTestId("nav-result").click();
  const layout = page.getByTestId("navigation-sheet");
  const detail = page.getByTestId("nav-station-details");
  await detail.locator("summary").click();
  const scrollBefore = await layout.evaluate((element) => {
    element.scrollTop = 90;
    return element.scrollTop;
  });
  expect(scrollBefore).toBeGreaterThan(0);
  await reference.click();
  await page.getByTestId("nav-reference-close").click();
  await expect(reference).toBeFocused();
  await expect.poll(() => layout.evaluate((element) => element.scrollTop)).toBe(scrollBefore);
  await expect(page.getByTestId("nav-details")).toBeVisible();
  await expect(detail).toHaveJSProperty("open", true);
  await page.getByTestId("commute-to-ticket").click();
  await until(page, (p) => p.sectionId === "s06-ticket");
  // 購入後のスナップショットから再開しても経路を見られる。
  await open(page, "s07-gate", {
    inventory: ["icoca-pass"],
    icocaBalance: 1000,
    commuteRoute: "tennoji-hommachi-awaza",
  });
  await until(page, (p) => p.waitingFor === "click:gate-M");
  await page.getByTestId("hud-menu").click();
  await page.getByTestId("menu-navigation").click();
  await expect(page.getByTestId("nav-details")).toContainText("本町");
  await expect(page.getByTestId("commute-to-ticket")).toHaveCount(0);
});

for (const size of [
  { width: 320, height: 680 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
  { width: 1280, height: 720 },
]) {
  test(`経路検索の表示：${size.width}×${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page, "s05-routemap");
    await until(page, (p) => p.panel?.id === "commute-guide");
    // 次の 朝は 調べ直さない: 経路と 時刻が 出た ところから 始まる
    await expect(page.getByTestId("nav-times")).toContainText("8:42");
    await expect(page.getByTestId("navigation-line-M")).toHaveCount(1);
    await page.getByTestId("nav-edit").click();
    await expect(page.getByTestId("navigation-line-M")).toHaveCount(0);
    await expect(page.getByTestId("nav-destination")).toBeInViewport();
    if (size.height >= 680)
      await expect(
        page.getByTestId("navigation-map").getByText("現在地", { exact: false }),
      ).toBeInViewport({ ratio: 1 });
    await page.screenshot({
      path: `e2e-screens/navigation-search-${size.width}x${size.height}.png`,
    });
    await searchCommute(page, "Awaza");
    const map = page.getByTestId("navigation-map");
    await expect(map).toBeInViewport();
    await expect(map.getByTestId("navigation-line-M")).toBeVisible();
    await expect(map.getByTestId("navigation-line-C")).toHaveCount(1);
    expect(
      await map
        .getByTestId("navigation-line-C")
        .locator("polyline")
        .last()
        .evaluate((line) => (line as unknown as SVGGeometryElement).getTotalLength()),
    ).toBeGreaterThan(1);
    await expect(map.getByTestId("navigation-walk")).toBeVisible();
    await expect(map.getByTestId("navigation-line-T")).toHaveCount(0);
    if (size.width <= 390) {
      const sheetBox = await page.getByTestId("navigation-sheet").boundingBox();
      const mapBox = await map.boundingBox();
      expect(sheetBox!.y).toBeGreaterThanOrEqual(mapBox!.y + mapBox!.height);
    }
    await page.screenshot({
      path: `e2e-screens/navigation-result-${size.width}x${size.height}.png`,
    });
    await expectItinerary(page);
    if (size.width <= 390) {
      await expect(page.getByTestId("nav-details").locator("[data-step=arrival]")).toBeInViewport({
        ratio: 0.7,
      });
    }
    const stationDetails = page.getByTestId("nav-station-details");
    await expect(stationDetails).toHaveJSProperty("open", false);
    await expect(page.getByTestId("nav-stops-M")).toBeHidden();
    await expect(map.getByTestId("navigation-line-M")).toBeVisible();
    await page.getByTestId("nav-result").click();
    await expect(page.getByTestId("commute-to-ticket")).toBeInViewport();
    await page.screenshot({
      path: `e2e-screens/navigation-details-${size.width}x${size.height}.png`,
    });
    const stops = page.getByTestId("nav-stops-M");
    await stationDetails.locator("summary").press("Enter");
    await expect(stationDetails).toHaveJSProperty("open", true);
    await expect(stops.locator("li")).toHaveCount(6);
    await expect(stops.locator("li").first()).toContainText("M23");
    await expect(stops.locator("li").nth(1)).toContainText("動物園前");
    await expect(stops.locator("li").nth(4)).toContainText("心斎橋");
    await expect(stops.locator("li").last()).toContainText("M18");
    await expect(page.getByTestId("nav-stops-C").locator("li")).toHaveCount(2);
    await expect(page.getByTestId("nav-stops-C")).toContainText("C15");
    await expect(map.getByTestId("navigation-line-M")).toBeInViewport();
    await stationDetails.locator("summary").press("Enter");
    await expect(stationDetails).toHaveJSProperty("open", false);
    await expect(page.getByTestId("nav-stops-M")).toBeHidden();
  });
}

test("購入・チャージ後の券売機を再開しても二重購入にならない", async ({ page }) => {
  await open(page, "s06-ticket", {
    leaveAt: "8:30",
    inventory: ["icoca-pass"],
    icocaBalance: 1000,
  });
  await page.reload();
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  await until(page, (p) => p.sectionId === "s07-gate");
  expect((await save(page)).leaveAt).toBe("8:30");
  expect((await save(page)).icocaBalance).toBe(1000);
  expect((await save(page)).inventory?.filter((item) => item === "icoca-pass")).toHaveLength(1);
});
