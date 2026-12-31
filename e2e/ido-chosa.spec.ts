import { expect, test, type Page } from "@playwright/test";
import { STAGE_TEST_TIMEOUT, STAGE_TIME, passWordPreview } from "./helpers";
import { mkdirSync } from "node:fs";
import { idoBlocked, idoPassers } from "../src/lib/ido";
import { ROADS, SOLIDS, spotLayout, STAIRS, TREES, WATER } from "../src/stages/ido/castle-layout";

/**
 * 自社開発：現地調査（docs/design/19_案件の構成.md §24）を 最初から 最後まで 通す。
 * 大阪城を 歩く（5つ 見ると「次へ 進む」が 出る。6つ 見て 進む）→ 5つ 選ぶ（6つ目は「5つまで」）→ 理由を 1文で 書く（短すぎ → ヒント 3段 →「〜からです」の 形を すすめる → 書き直す）
 * → 立て札を 5つ 置く（階段の 途中・道の 真ん中・丸の 外は 置けない。置き直す）
 * → 5つの 数を ならべて 見る（1つ 置き直す）→ 観光客が QR を 読む → 修了証。
 * 声の 会話は 無いので、キーが 無い 人も 同じ 道（この 1本で 通る）。2本目は、置く 場面の 途中から 続きを 始める。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

const GROUND = { roads: ROADS, stairs: STAIRS, water: WATER, solids: SOLIDS, trees: TREES };
const ALL = ["tenshu", "otemon", "takoishi", "sakuramon", "hokoku", "ishigaki", "tamon", "sakura"];
const PICK = ["tenshu", "otemon", "takoishi", "hokoku", "sakura"];

type Play = {
  sectionId: string;
  line: { text: string } | null;
  verdict: { ok: boolean; text: string } | null;
  choice: { prompt: string; options: string[] } | null;
  panel: { id: string; mode?: string } | null;
  tip: string | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
  dream: unknown[] | null;
  focus: string | null;
};

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const targets = (page: Page) =>
  page.evaluate(() =>
    Object.keys(
      (
        window as unknown as { __quest: { layout: () => { targets: Record<string, unknown> } } }
      ).__quest.layout().targets,
    ),
  );
const quest = (page: Page, fn: string, arg?: unknown, payload?: unknown) =>
  page.evaluate(
    ([f, a, p]) =>
      (
        window as unknown as { __quest: Record<string, (x?: unknown, y?: unknown) => void> }
      ).__quest[f as string]?.(a, p),
    [fn, arg, payload] as const,
  );
const ground = (page: Page, x: number, z: number) =>
  quest(page, "emit", "click:chosa-zone", { point: [x, 0, z] });
/** 地面の 丸を 本当に マウスで 押す（Interactable が 当たった 点を 渡すかを 確かめる）。 */
async function clickGround(page: Page, x: number, z: number) {
  const at = await page.evaluate(
    ([px, pz]) =>
      (
        window as unknown as {
          __quest: { project: (x: number, y: number, z: number) => { x: number; y: number } };
        }
      ).__quest.project(px, 0.03, pz),
    [x, z] as const,
  );
  await page.mouse.click(at.x, at.y);
}

/** 丸の 中で 置ける 点（道に 近い 順に 探す）。 */
function goodPoint(id: string): [number, number] {
  const zone = spotLayout(id)!.zone;
  let best: [number, number] | null = null;
  let bestN = -1;
  for (let i = 0; i < 400; i += 1) {
    const a = i * 0.47;
    const d = (zone.r * 0.9 * (i % 20)) / 20;
    const x = zone.at[0] + Math.cos(a) * d;
    const z = zone.at[1] + Math.sin(a) * d;
    if (idoBlocked(GROUND, zone, x, z)) continue;
    const n = idoPassers(GROUND, x, z);
    if (n > bestN) {
      bestN = n;
      best = [x, z];
    }
  }
  return best!;
}

async function setup(page: Page, url: string, plan?: unknown) {
  await page.goto("/");
  await page.evaluate((p) => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
    if (p)
      localStorage.setItem(
        "nexmax-it-quest:ido-plan",
        JSON.stringify({ state: { plan: p }, version: 1 }),
      );
    else localStorage.removeItem("nexmax-it-quest:ido-plan");
  }, plan ?? null);
  await page.goto(url);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
}

async function walkAll(page: Page) {
  await expect
    .poll(() => targets(page))
    .toEqual(expect.arrayContaining(ALL.map((id) => `chosa-${id}`)));
  await expect(page.getByTestId("chosa-walk")).toBeVisible();
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `${SHOTS}/ido-chosa-walk-0.png` });
  for (const [i, id] of ALL.slice(0, 6).entries()) {
    await expect(page.getByTestId("chosa-walk-go")).toHaveCount(i < 5 ? 0 : 1);
    await quest(page, "emit", `click:chosa-${id}`);
    await expect(page.getByTestId("chosa-card")).toBeVisible();
    if (i === 0 || id === "ishigaki") {
      await page.waitForTimeout(500);
      await page.screenshot({ path: `${SHOTS}/ido-chosa-card-${id}.png` });
    }
    await expect(page.getByTestId("chosa-seen-note")).toContainText(`${i + 1} / 8`);
    await page.getByTestId("chosa-card-close").click();
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/ido-chosa-walk-1-go.png` });
  await page.getByTestId("chosa-walk-go").click();
}

async function pickFive(page: Page) {
  await expect(page.getByTestId("chosa-pick")).toBeVisible();
  await expect(page.getByTestId("chosa-pick-go")).toBeDisabled();
  for (const id of PICK) await quest(page, "emit", `click:chosa-${id}`);
  // 6つ目は「5つまで」
  await quest(page, "emit", "click:chosa-ishigaki");
  await expect(page.getByTestId("chosa-pick-warn")).toBeVisible();
  // 押し直すと はずれる → もう 1回 押して もどす
  await quest(page, "emit", "click:chosa-sakura");
  await expect(page.getByTestId("chosa-pick-count")).toContainText("4 / 5");
  await quest(page, "emit", "click:chosa-sakura");
  await expect(page.getByTestId("chosa-pick-count")).toContainText("5 / 5");
  await expect(page.getByTestId("chosa-map-tenshu")).toHaveAttribute("data-no", "1");
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/ido-chosa-pick.png` });
  await page.getByTestId("chosa-pick-go").click();
}

async function placeFive(page: Page, start = 0) {
  await expect(page.getByTestId("chosa-place")).toBeVisible();
  await expect.poll(() => targets(page)).toEqual(expect.arrayContaining(["chosa-zone"]));
  for (let k = start; k < PICK.length; k += 1) {
    const id = PICK[k]!;
    await expect(page.getByTestId("chosa-place")).toHaveAttribute("data-spot", id);
    const shoot = true;
    if (shoot) {
      // カメラが その スポットの 丸の 全体が 見える 所へ 寄る
      await expect.poll(async () => (await play(page)).focus).toBe(`zone-${id}`);
      await page.waitForTimeout(1200);
      await page.screenshot({ path: `${SHOTS}/ido-chosa-place-${id}-0-zone.png` });
    }
    if (id === "tenshu") {
      // 階段の 途中は 置けない
      await ground(page, 0.5, -18.6);
      await expect(page.getByTestId("chosa-block")).toHaveAttribute("data-block", "kaidan");
      await page.waitForTimeout(800);
      await page.screenshot({ path: `${SHOTS}/ido-chosa-place-block-kaidan.png` });
    }
    if (id === "otemon") {
      // 道の 真ん中・丸の 外も 置けない
      await ground(page, 0, 0.4);
      await expect(page.getByTestId("chosa-block")).toHaveAttribute("data-block", "michi");
      await ground(page, 6, 7);
      await expect(page.getByTestId("chosa-block")).toHaveAttribute("data-block", "far");
      // まず 道から 遠い 所に 置いて、置き直す（数が 変わる）
      const zone = spotLayout(id)!.zone;
      await ground(page, zone.at[0] - 2.3, zone.at[1] + 0.6);
      await expect(page.getByTestId("chosa-passers")).toBeVisible();
      const far = Number(await page.getByTestId("chosa-passers").getAttribute("data-n"));
      const [x, z] = goodPoint(id);
      await ground(page, x, z);
      await expect
        .poll(async () => Number(await page.getByTestId("chosa-passers").getAttribute("data-n")))
        .toBeGreaterThan(far);
    } else if (id === "tenshu") {
      // 1つ目は 本当に マウスで 地面を 押す（押した 点で 置ける）
      const [x, z] = goodPoint(id);
      await clickGround(page, x, z);
      await expect(page.getByTestId("chosa-passers")).toBeVisible();
      const qr = await page.evaluate((spot) => {
        const raw = localStorage.getItem("nexmax-it-quest:ido-plan") ?? "{}";
        const st = JSON.parse(raw) as {
          state?: { plan?: { spots?: { id: string; qr: { x: number; z: number } | null }[] } };
        };
        return st.state?.plan?.spots?.find((s) => s.id === spot)?.qr ?? null;
      }, id);
      expect(qr).toBeTruthy();
      expect(Math.hypot(qr!.x - x, qr!.z - z)).toBeLessThan(0.2);
    } else {
      const [x, z] = goodPoint(id);
      await ground(page, x, z);
    }
    await expect(page.getByTestId("chosa-block")).toHaveCount(0);
    await expect(page.getByTestId("chosa-passers")).toBeVisible();
    if (shoot) {
      await page.waitForTimeout(1000);
      await page.screenshot({ path: `${SHOTS}/ido-chosa-place-${id}.png` });
    }
    if (k < PICK.length - 1) await page.getByTestId("chosa-next").click();
  }
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${SHOTS}/ido-chosa-place-all.png` });
  // 5つの 数を ならべて 見る → 1つ 置き直す → もう 1回 見て 決める
  await page.getByTestId("chosa-review-open").click();
  await expect(page.getByTestId("chosa-review").locator("li")).toHaveCount(5);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/ido-chosa-review.png` });
  await page.getByTestId("chosa-redo-otemon").click();
  await expect(page.getByTestId("chosa-place")).toHaveAttribute("data-spot", "otemon");
  await expect(page.getByTestId("chosa-next")).toHaveCount(0);
  const zone = spotLayout("otemon")!.zone;
  await ground(page, zone.at[0] - 2.3, zone.at[1] + 0.6);
  await page.getByTestId("chosa-review-open").click();
  const shown = await page.getByTestId("chosa-review-otemon").getAttribute("data-n");
  const rx = Math.round((zone.at[0] - 2.3) * 10) / 10;
  const rz = Math.round((zone.at[1] + 0.6) * 10) / 10;
  expect(Number(shown)).toBe(idoPassers(GROUND, rx, rz));
  await page.getByTestId("chosa-finish").click();
}

async function whyPanel(page: Page) {
  await expect(page.getByTestId("chosa-why")).toBeVisible();
  await expect(page.getByTestId("chosa-why-picked")).toContainText("天守閣");
  await page.getByTestId("chosa-why-input").fill("城");
  await page.getByTestId("chosa-why-send").click();
  await expect(page.getByTestId("chosa-why-miss")).toBeVisible();
  for (let i = 0; i < 3; i += 1) await page.getByTestId("chosa-why-hint").click();
  await expect(page.getByTestId("chosa-why-hints").locator("li")).toHaveCount(3);
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/ido-chosa-why-0-hint.png` });
  // 「から」「ので」が 無い ときは、1回だけ 形を すすめる
  await page.getByTestId("chosa-why-input").fill("大手門です。");
  await page.getByTestId("chosa-why-send").click();
  await expect(page.getByTestId("chosa-why-miss")).toContainText("からです");
  await page.getByTestId("chosa-why-input").fill("大手門が 見たい 人が 多いからです。");
  await page.getByTestId("chosa-why-send").click();
  await expect(page.getByTestId("chosa-why-ok")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/ido-chosa-why-1-ok.png` });
  await page.getByTestId("chosa-why-done").click();
}

async function runStage(page: Page, tag: string) {
  const seen = new Set<string>();
  const panels: string[] = [];
  const waits: string[] = [];
  const focuses: string[] = [];
  let dreams = 0;
  const deadline = Date.now() + STAGE_TIME;
  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.focus && focuses.at(-1) !== p.focus) {
      focuses.push(p.focus);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${SHOTS}/ido-chosa-${tag}-focus-${p.focus}.png` });
    }
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/ido-chosa-${tag}-preview-${p.sectionId}.png` });
      }
      await passWordPreview(page);
      await page.waitForTimeout(200);
      continue;
    }
    if (p.wordCheck) {
      await quest(page, "closeWords");
      await page.waitForTimeout(200);
      continue;
    }
    if (p.panel) {
      const key = `${p.panel.id}:${p.panel.mode ?? ""}`;
      if (panels.at(-1) !== key) panels.push(key);
      await page.waitForTimeout(400);
      if (p.panel.id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${SHOTS}/ido-chosa-${tag}-zz-certificate.png` });
        return { panels, waits, focuses, dreams };
      }
      if (p.panel.id === "ido-chosa") await whyPanel(page);
      else throw new Error(`知らない 画面: ${key}`);
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.dream) {
      dreams += 1;
      if (!seen.has("dream")) {
        seen.add("dream");
        await page.waitForTimeout(700);
        await page.screenshot({ path: `${SHOTS}/ido-chosa-${tag}-dream.png` });
      }
      await quest(page, "advance");
      await page.waitForTimeout(150);
      continue;
    }
    if (p.verdict || p.line) {
      const text = p.line?.text ?? "";
      if (text.includes("%")) await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/ido-chosa-${tag}-stage-${p.sectionId}.png` });
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (!waits.includes(w)) waits.push(w);
      if (w === "ido:seen-all") await walkAll(page);
      else if (w === "ido:picked") await pickFive(page);
      else if (w === "ido:placed") await placeFive(page, tag === "resume" ? 2 : 0);
      else throw new Error(`知らない 合図: ${w}`);
      await page.waitForTimeout(400);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
}

test("自社開発：現地調査 を 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(STAGE_TEST_TIMEOUT);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, "/stage/ido-chosa?fast=1");
  const r = await runStage(page, "full");
  expect(r.panels).toEqual(["ido-chosa:why", "certificate:"]);
  expect(r.waits).toEqual(["ido:seen-all", "ido:picked", "ido:placed"]);
  expect(r.focuses).toEqual(expect.arrayContaining(["ashiato", "qr-reader"]));
  expect(r.dreams).toBeGreaterThanOrEqual(1);
  const game = await page.evaluate(() => localStorage.getItem("nexmax-it-quest:game") ?? "");
  expect(JSON.parse(game).state.stages["ido-chosa"].cleared).toBe(true);
  const raw = await page.evaluate(() => localStorage.getItem("nexmax-it-quest:ido-plan") ?? "");
  const plan = JSON.parse(raw).state.plan as {
    spots: { id: string; qr: { x: number; z: number } | null }[];
    reason: string;
  };
  expect(plan.spots.map((s) => s.id)).toEqual(PICK);
  expect(plan.spots.every((s) => s.qr)).toBe(true);
  expect(plan.reason).toContain("大手門");
  expect(errors).toEqual([]);
});

test("立て札を 置く 場面の 途中から 始めると、置いた 所が 残って いて 続きから 置ける", async ({
  page,
}) => {
  test.setTimeout(STAGE_TEST_TIMEOUT);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const names: Record<string, string> = {
    tenshu: "天守閣",
    otemon: "大手門",
    takoishi: "蛸石",
    hokoku: "豊国神社",
    sakura: "公園の 桜",
  };
  const plan = {
    placeId: "osaka-castle",
    teamName: "",
    spots: PICK.map((id, i) => {
      const [x, z] = goodPoint(id);
      return { id, name: names[id], story: [], qr: i < 2 ? { x, z } : null };
    }),
    reason: "天守閣が 見たい 人が 多いからです。",
    freeSpotId: "",
    price: 0,
    shops: [],
    reward: "",
  };
  await setup(page, "/stage/ido-chosa?fast=1&from=s03-oku", plan);
  const r = await runStage(page, "resume");
  expect(r.waits).toEqual(["ido:placed"]);
  const raw = await page.evaluate(() => localStorage.getItem("nexmax-it-quest:ido-plan") ?? "");
  const saved = JSON.parse(raw).state.plan as { spots: { qr: unknown }[] };
  expect(saved.spots.every((s) => s.qr)).toBe(true);
  expect(errors).toEqual([]);
});
