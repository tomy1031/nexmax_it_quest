import { expect, test, type Page } from "@playwright/test";
import { passListening, passWordPreview } from "./helpers";
import { mkdirSync, readFileSync } from "node:fs";

/**
 * 自社開発：IDO を 知る（docs/design/19_案件の構成.md §23）を 最初から 最後まで 通す。
 * 朝礼（3つの 働き方・IDO の 使い方の 絵）→ 大阪城の 入口で 立て札の QR → スマホの 画面
 * （言葉・国・年 → 無料の 物語 → チケットを 買う → 地図で 有料の 物語を 1本 見る）→ オフィスで 読む 確認 3つ（わざと まちがえる）
 * → 「どこが 見たいですか」を 1文で 書く（はじめは 短すぎ → ヒント 3段 → 書き直す）→ 修了証。
 * 声の 会話は 無いので、キーが 無い 人も 同じ 道（この 1本で 通る）。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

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

type StageJson = {
  sections: { beats: { t: string; prompt?: string; options?: { correct?: boolean }[] }[] }[];
};
const stage = JSON.parse(
  readFileSync(new URL("../content/stages/ido-shiru.json", import.meta.url), "utf8"),
) as StageJson;
const correctOf = (prompt: string) =>
  stage.sections
    .flatMap((s) => s.beats)
    .find((b) => b.t === "choice" && b.prompt === prompt)!
    .options!.findIndex((o) => o.correct);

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
const quest = (page: Page, fn: string, arg?: string) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: string) => void> }).__quest[f!]?.(a),
    [fn, arg] as const,
  );

async function setup(page: Page) {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });
  await page.goto("/stage/ido-shiru?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
}

async function storyToEnd(page: Page, tag: string) {
  await expect(page.getByTestId("ido-story")).toBeVisible();
  let n = 0;
  while (await page.getByTestId("ido-story-next").isVisible()) {
    await page.getByTestId("ido-story-next").click();
    n += 1;
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/ido-shiru-phone-${tag}.png` });
  await page.getByTestId("ido-story-done").click();
  return n + 1;
}

/** スマホの 画面（mode ごと）。 */
async function idoPanel(page: Page, mode: string) {
  if (mode === "start") {
    await expect(page.getByTestId("ido-start")).toBeVisible();
    await expect(page.getByTestId("ido-start-go")).toBeDisabled();
    await page.getByTestId("ido-lang-ja").click();
    await page.getByTestId("ido-country-kh").click();
    await page.getByTestId("ido-age-20").click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/ido-shiru-phone-1-start.png` });
    await page.getByTestId("ido-start-go").click();
    return;
  }
  if (mode === "story:tenshu") {
    await expect(page.getByTestId("ido-story")).toHaveAttribute("data-story", "tenshu");
    await expect(page.getByTestId("ido-story-text")).toContainText("1583年");
    // 最後の こまで「続きは チケットで」
    while (await page.getByTestId("ido-story-next").isVisible()) {
      await page.getByTestId("ido-story-next").click();
      await page.waitForTimeout(150);
    }
    await expect(page.getByTestId("ido-more")).toBeVisible();
    await expect(page.getByTestId("ido-story-text")).toContainText("1931");
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/ido-shiru-phone-2-story.png` });
    await page.getByTestId("ido-story-done").click();
    return;
  }
  if (mode === "ticket") {
    await expect(page.getByTestId("ido-ticket")).toHaveAttribute("data-state", "buy");
    await expect(page.getByTestId("ido-price")).toContainText("1,500");
    await expect(page.getByTestId("ido-fake")).toContainText("アプリの");
    await expect(
      page.getByTestId("ido-fake").locator("ruby", { hasText: "作" }).first(),
    ).toBeVisible();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/ido-shiru-phone-3-ticket.png` });
    await page.getByTestId("ido-buy").click();
    await expect(page.getByTestId("ido-bought")).toBeVisible();
    await page.getByTestId("ido-ticket-done").click();
    return;
  }
  if (mode === "map") {
    await expect(page.getByTestId("ido-map")).toBeVisible();
    for (const id of ["tenshu", "otemon", "takoishi", "hokoku"])
      await expect(page.getByTestId(`ido-spot-${id}`)).toBeVisible();
    for (const id of ["takoyaki", "hotel", "omiyage", "kimono"])
      await expect(page.getByTestId(`ido-shop-${id}`)).toBeVisible();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/ido-shiru-phone-4-map.png` });
    // チケットで 開いた 物語を 1本 見て、地図に もどる
    await page.getByTestId("ido-spot-takoishi").click();
    expect(await storyToEnd(page, "5-map-story")).toBe(3);
    await expect(page.getByTestId("ido-spot-takoishi")).toHaveAttribute("data-seen", "1");
    await page.getByTestId("ido-map-done").click();
    return;
  }
  if (mode === "write") {
    await expect(page.getByTestId("ido-write")).toBeVisible();
    await page.getByTestId("ido-write-input").fill("城");
    await page.getByTestId("ido-write-send").click();
    await expect(page.getByTestId("ido-write-miss")).toBeVisible();
    await expect(page.getByTestId("ido-write-places")).toHaveCount(0);
    // 「分かりません」には、地図の 場所の 名前を 出す
    await page.getByTestId("ido-write-input").fill("わかりません。");
    await page.getByTestId("ido-write-send").click();
    await expect(page.getByTestId("ido-write-miss")).toContainText("1つ 選");
    await expect(page.getByTestId("ido-write-places").locator("li")).toHaveCount(4);
    for (let i = 0; i < 3; i += 1) await page.getByTestId("ido-write-hint").click();
    await expect(page.getByTestId("ido-write-hints").locator("li")).toHaveCount(3);
    await expect(page.getByTestId("ido-write-hint")).toBeDisabled();
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/ido-shiru-write-0-hint.png` });
    await page.getByTestId("ido-write-input").fill("わたしは 蛸石が 見たいです。");
    await page.getByTestId("ido-write-send").click();
    await expect(page.getByTestId("ido-write-ok")).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/ido-shiru-write-1-ok.png` });
    await page.getByTestId("ido-write-done").click();
    return;
  }
  throw new Error(`知らない IDO の 画面: ${mode}`);
}

async function runStage(page: Page) {
  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const waits: string[] = [];
  const verdicts: string[] = [];
  const wrongChoice = new Set<string>();
  let dreams = 0;
  let chizu = 0;
  const deadline = Date.now() + 8 * 60 * 1000;
  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/ido-shiru-preview-${p.sectionId}.png` });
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
    // 1文ずつ 聞いて 打つ 練習（全部の 文を 打つ）
    if (p.panel?.id === "listening-lines") {
      await passListening(page, p.panel.mode!);
      await page.waitForTimeout(300);
      continue;
    }
    if (p.panel) {
      const key = `${p.panel.id}:${p.panel.mode ?? ""}`;
      if (panels.at(-1) !== key) panels.push(key);
      await page.waitForTimeout(400);
      if (p.panel.id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${SHOTS}/ido-shiru-zz-certificate.png` });
        return { panels, tips, waits, verdicts, dreams, chizu };
      }
      if (p.panel.id === "ido") await idoPanel(page, p.panel.mode ?? "start");
      else throw new Error(`知らない 画面: ${key}`);
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) {
        tips.push(p.tip);
        await page.waitForTimeout(250);
        await page.screenshot({ path: `${SHOTS}/ido-shiru-tip-${p.tip}.png` });
      }
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        await page.waitForTimeout(600);
        await page.screenshot({ path: `${SHOTS}/ido-shiru-choice-${wrongChoice.size}.png` });
        const wrong = correctOf(key) === 0 ? 1 : 0;
        await page.getByTestId(`choice-${wrong}`).click();
        await page.waitForTimeout(400);
        expect((await play(page)).verdict?.ok).toBe(false);
        await expect(page.getByText("不正解").first()).toBeVisible();
      } else {
        await page.getByTestId(`choice-${correctOf(key)}`).click();
        await page.waitForTimeout(300);
      }
      continue;
    }
    if (p.dream) {
      dreams += 1;
      const n = seen.has("dream-1") ? 2 : 1;
      if (!seen.has(`dream-${n}`)) {
        seen.add(`dream-${n}`);
        await page.waitForTimeout(700);
        await page.screenshot({ path: `${SHOTS}/ido-shiru-dream-${n}.png` });
      }
      await quest(page, "advance");
      await page.waitForTimeout(150);
      continue;
    }
    if (p.verdict || p.line) {
      if (p.verdict && verdicts.at(-1) !== p.verdict.text) verdicts.push(p.verdict.text);
      const text = p.line?.text ?? "";
      if (p.line && p.focus === "shigoto-map" && chizu++ === 0) {
        await page.waitForTimeout(900);
        await page.screenshot({ path: `${SHOTS}/ido-shiru-chizu.png` });
      }
      if (text.includes("%")) await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/ido-shiru-stage-${p.sectionId}.png` });
      }
      if (text.includes("スマホで QRを") && !seen.has("qr")) {
        seen.add("qr");
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/ido-shiru-fx-qr-sign.png` });
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (!seen.has(`wait-${w}`)) {
        seen.add(`wait-${w}`);
        waits.push(w);
        if (w === "click:ido-sign")
          await expect
            .poll(async () => targets(page))
            .toEqual(expect.arrayContaining(["ido-sign"]));
        await page.waitForTimeout(1200);
        await page.screenshot({ path: `${SHOTS}/ido-shiru-wait-${w.replace(":", "-")}.png` });
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
}

test("自社開発：IDO を 知る を 最初から 最後まで 通す", async ({ page }) => {
  test.setTimeout(10 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page);
  const r = await runStage(page);
  expect(r.panels).toEqual([
    "ido:start",
    "ido:story:tenshu",
    "ido:ticket",
    "ido:map",
    "ido:write",
    "certificate:",
  ]);
  expect(r.tips).toEqual(["jishakaihatsu", "ido-rei", "ido-name"]);
  expect(r.waits).toEqual(["click:hendy", "click:ido-sign"]);
  expect(r.verdicts.filter((v) => v.startsWith("不正解")).length).toBe(3);
  expect(r.verdicts.filter((v) => v.startsWith("正解")).length).toBe(3);
  // 3つの 働き方は 会社の かべの「仕事の 地図」で 見せる（2つの セリフ）。絵は IDO の 使い方の 1つ
  expect(r.chizu).toBeGreaterThanOrEqual(2);
  expect(r.dreams).toBeGreaterThanOrEqual(1);
  const saved = await page.evaluate(() => localStorage.getItem("nexmax-it-quest:game") ?? "");
  expect(JSON.parse(saved).state.stages["ido-shiru"].cleared).toBe(true);
  expect(errors).toEqual([]);
});
