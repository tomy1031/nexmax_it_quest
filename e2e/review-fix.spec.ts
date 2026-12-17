import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * N5 目線の 見直し（2026-12-15）の 直し。
 * - 路線図の クイズ: 画面の 向きに よらず 線と 駅が 一致し、凡例と 駅名が 重ならない。
 * - スマホの 幅: セリフと 判定の 文が 1字ずつ 縦に ならばない。ボタンが 画面の 外に 出ない。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  line: unknown;
  verdict: unknown;
  choice: { options: string[] } | null;
  panel: { id: string } | null;
  tip: string | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
};
const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, arg?: string) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: string) => void> }).__quest[f!]?.(a),
    [fn, arg] as const,
  );

async function open(page: Page, url: string) {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { sound: false, furigana: true, quality: "low" },
        version: 1,
      }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = {
      name: "ソク ピセット",
      nickname: "ソク",
      hasPhoto: false,
    };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });
  await page.goto(url);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
}

/** stop が true を 返すまで 台本を 進める。 */
async function advanceUntil(page: Page, stop: (p: Play) => boolean) {
  const deadline = Date.now() + 6 * 60 * 1000;
  while (Date.now() < deadline) {
    const p = await play(page);
    if (stop(p)) return p;
    if (p.wordPreview) await page.getByTestId("word-preview-go").click();
    else if (p.wordCheck) await quest(page, "closeWords");
    else if (p.tip) await page.getByTestId("tip-close").click();
    else if (p.verdict || p.line) await quest(page, "advance");
    else if (p.waitingFor) await quest(page, "emit", p.waitingFor);
    await page.waitForTimeout(120);
  }
  throw new Error("時間切れ");
}

for (const size of [
  { width: 1280, height: 800 },
  { width: 1280, height: 720 },
  { width: 320, height: 680 },
  { width: 390, height: 844 },
  { width: 844, height: 390 },
]) {
  test(`路線図の クイズ: 線と 駅が 合う・駅名が 重ならない（${size.width}x${size.height}）`, async ({
    page,
  }) => {
    test.setTimeout(8 * 60 * 1000);
    await page.setViewportSize(size);
    await open(page, "/stage/stage1?fast=1&from=s05-routemap");
    await advanceUntil(page, (p) => p.panel?.id === "routemap-quiz");
    await expect(page.getByTestId("routemap-quiz")).toBeVisible();
    await page.waitForTimeout(600);
    await page.screenshot({
      path: `${SHOTS}/review-routemap-${size.width}x${size.height}.png`,
    });

    const r = await page.evaluate(() => {
      const rect = (el: Element) => {
        const b = el.getBoundingClientRect();
        return { l: b.left, t: b.top, r: b.right, b: b.bottom };
      };
      const box = document.querySelector("[data-testid=routemap-box]")!;
      const viewport = document.querySelector("[data-testid=routemap-scroll]")!;
      const svg = document.querySelector<SVGSVGElement>("[data-testid=routemap-lines]")!;
      const matrix = svg.getScreenCTM()!;
      const points = Array.from(svg.querySelectorAll("polyline")).flatMap((line) =>
        Array.from({ length: line.points.numberOfItems }, (_, i) => {
          const pt = line.points.getItem(i);
          return new DOMPoint(pt.x, pt.y).matrixTransform(matrix);
        }),
      );
      const labels = Array.from(document.querySelectorAll("[data-testid^=station-]")).map((el) => ({
        id: el.getAttribute("data-testid")!,
        hit: rect(el),
        dot: rect(el.querySelector("[data-route-dot]")!),
        label: rect(el.querySelector("[data-route-label]")!),
      }));
      const overlaps: string[] = [];
      for (let i = 0; i < labels.length; i += 1)
        for (let j = i + 1; j < labels.length; j += 1) {
          const a = labels[i]!.label;
          const b = labels[j]!.label;
          if (a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1)
            overlaps.push(`${labels[i]!.id} × ${labels[j]!.id}`);
        }
      return {
        box: rect(box),
        scroll: viewport.scrollHeight - viewport.clientHeight,
        viewport: rect(viewport),
        title: rect(document.querySelector("[data-testid=routemap-quiz] h2")!),
        toolbar: rect(document.querySelector("[data-stage-toolbar]")!),
        minHit: Math.min(...labels.map(({ hit }) => Math.min(hit.r - hit.l, hit.b - hit.t))),
        maxOffset: Math.max(
          ...labels.map(({ dot }) =>
            Math.min(
              ...points.map(({ x, y }) =>
                Math.hypot((dot.l + dot.r) / 2 - x, (dot.t + dot.b) / 2 - y),
              ),
            ),
          ),
        ),
        tennoji: labels.find((x) => x.id === "station-tennoji")!,
        legend: rect(document.querySelector("[data-testid=routemap-legend]")!),
        overlaps,
        view: { w: window.innerWidth, h: window.innerHeight },
        font: parseFloat(
          getComputedStyle(document.querySelector("[data-testid=station-tennoji] span + span")!)
            .fontSize,
        ),
      };
    });
    expect(r.maxOffset).toBeLessThanOrEqual(1);
    expect(r.minHit).toBeGreaterThanOrEqual(24);
    expect(r.legend.t).toBeGreaterThanOrEqual(r.viewport.b - 1);
    expect(r.legend.b).toBeLessThanOrEqual(r.view.h);
    if (size.width <= 672 || size.height <= 544) {
      expect(r.title.t).toBeGreaterThanOrEqual(r.toolbar.b);
    }
    for (const element of [r.tennoji.dot, r.tennoji.label]) {
      expect(element.t).toBeGreaterThanOrEqual(r.viewport.t - 1);
      expect(element.b).toBeLessThanOrEqual(r.viewport.b + 1);
      expect(element.l).toBeGreaterThanOrEqual(r.viewport.l - 1);
      expect(element.r).toBeLessThanOrEqual(r.viewport.r + 1);
    }
    if (size.width === 1280) {
      // PC なら 天王寺も 凡例も 最初から 見える。
      expect(r.scroll).toBeLessThanOrEqual(1);
    }
    // 駅の 名前どうしが 重ならない（本町・谷町四丁目・天満橋の あたり）
    expect(r.overlaps).toEqual([]);
    // 字が 小さく なりすぎない
    expect(r.font).toBeGreaterThanOrEqual(9.5);

    if (size.height === 390) {
      // 地図を 自分で 動かしたら、最初の 駅に 戻されない。
      const viewport = page.getByTestId("routemap-scroll");
      await viewport.evaluate((el) => {
        el.scrollTop = 0;
      });
      await page.waitForTimeout(150);
      expect(await viewport.evaluate((el) => el.scrollTop)).toBe(0);
    }

    // 問題は 今までどおり 解ける
    const first = page.getByRole("button", { name: "天王寺", exact: true });
    await first.focus();
    await first.press("Enter");
    await page.waitForTimeout(1300);
    await page.getByTestId("station-awaza").click();
    await page.waitForTimeout(1300);
    await page.getByTestId("line-M").click();
    await page.waitForTimeout(1300);
    await page.getByTestId("station-hommachi").click();
    await page.waitForTimeout(1300);
    await page.getByTestId("line-C").click();
    await expect(page.getByTestId("quiz-close")).toBeVisible();
  });
}

test("スマホの 幅（390x844）: セリフと 判定の 文が 縦に ならばず、ボタンが 画面の 中に ある", async ({
  page,
}) => {
  test.setTimeout(8 * 60 * 1000);
  await page.setViewportSize({ width: 390, height: 844 });
  // 顔の 絵つきの セリフ（ネクマックス）
  await open(page, "/stage/security?fast=1");
  const p = await advanceUntil(page, (x) => Boolean(x.line));
  expect(p.line).toBeTruthy();
  await expect(page.getByTestId("dialogue")).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/review-phone-dialogue.png` });
  const d = await page.evaluate(() => {
    const dlg = document.querySelector("[data-testid=dialogue]")!;
    const text = dlg.querySelector("span.text-ink")!.getBoundingClientRect();
    const btns = ["dialogue-speak", "dialogue-next"].map((id) =>
      document.querySelector(`[data-testid=${id}]`)!.getBoundingClientRect(),
    );
    return {
      textW: text.width,
      right: Math.max(...btns.map((b) => b.right)),
      left: Math.min(...btns.map((b) => b.left)),
      vw: window.innerWidth,
    };
  });
  expect(d.textW).toBeGreaterThan(180);
  expect(d.right).toBeLessThanOrEqual(d.vw);
  expect(d.left).toBeGreaterThanOrEqual(0);

  // 判定（コンビニの 選ぶ 問題で 選択肢 0 = 不正解）
  await open(page, "/stage/konbini?fast=1");
  await advanceUntil(page, (x) => Boolean(x.choice) && !x.verdict && !x.line);
  await page.getByTestId("choice-0").click();
  await expect(page.getByTestId("verdict")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/review-phone-verdict.png` });
  const v = await page.evaluate(() => {
    const el = document.querySelector("[data-testid=verdict]")!;
    const text = el.querySelector("span.text-2xl")!.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    return { textW: text.width, right: b.right, vw: window.innerWidth };
  });
  expect(v.textW).toBeGreaterThan(180);
  expect(v.right).toBeLessThanOrEqual(v.vw);
});
