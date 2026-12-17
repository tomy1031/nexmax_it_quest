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
type Saved = { leaveAt?: string; inventory?: string[]; icocaBalance?: number; passStart?: string };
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
    if (p.wordPreview) await page.getByTestId("word-preview-go").click();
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

test("前夜はメッセージだけで進み、時刻の計算も地図も要らない", async ({ page }) => {
  await open(page);
  await until(page, (p) => p.panel?.id === "nmchat");
  await page.getByTestId("channel-onboarding").click();
  await page.getByTestId("nmchat-close").click();
  await until(page, (p) => p.sectionId === "s01-wake");
  expect((await save(page)).leaveAt).toBe("8:00");
});

test("案内のまま3Dの券売機で定期券を買い、チャージする", async ({ page }) => {
  test.setTimeout(150_000);
  await open(page, "s05-routemap");
  await until(page, (p) => p.panel?.id === "commute-guide");
  const guide = page.getByTestId("commute-summary");
  for (const station of ["天王寺", "本町", "阿波座"]) await expect(guide).toContainText(station);
  await expect(page.getByTestId("routemap-box")).toHaveCount(0);
  await page.screenshot({ path: "e2e-screens/commute-guided-summary.png" });
  await page.getByTestId("commute-to-ticket").click();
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

test("任意地図と大阪の路線は、買う前と買った後のメニューから読める", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "s05-routemap");
  await until(page, (p) => p.panel?.id === "commute-guide");
  await page.getByTestId("commute-open-map").click();
  await expect(page.getByRole("button", { name: "天王寺", exact: true })).toBeDisabled();
  await page.getByTestId("commute-open-osaka").click();
  const overview = page.getByTestId("osaka-rail-overview");
  for (const service of ["四つ橋線", "千日前線", "大阪環状線", "南海線"])
    await expect(overview).toContainText(service);
  await page.screenshot({ path: "e2e-screens/commute-guided-osaka.png" });
  await page.getByTestId("commute-back").click();
  await page.getByTestId("commute-to-ticket").click();
  await until(page, (p) => p.sectionId === "s06-ticket");
  // 購入後のスナップショットから再開。
  await open(page, "s07-gate", { inventory: ["icoca-pass"], icocaBalance: 1000 });
  await until(page, (p) => p.waitingFor === "click:gate-M");
  await page.getByTestId("hud-menu").click();
  await page.getByRole("button", { name: /路線図/ }).click();
  await page.locator("summary").filter({ hasText: "ほかの" }).click();
  await expect(overview).toBeVisible();
});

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
