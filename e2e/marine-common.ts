import { expect, type Page } from "@playwright/test";
import marine from "../content/marine.json" with { type: "json" };

/**
 * 受託の 作業の 画面（panel "marine"）を 通す 共通の 手順（youken の 後半と mitsumori。docs/design/19 §19・§20）。
 * 答えは content/marine.json から 読む。3D の 場面の クリックは 台本の emit で 行う。
 */
type Step = { kind: string; id: string } & Record<string, unknown>;
const works = marine.works as unknown as { id: string; steps: Step[] }[];
export const stepsOf = (work: string) => works.find((w) => w.id === work)!.steps;

export const verdict = (page: Page) => page.getByTestId("marine-verdict");
export const next = async (page: Page) => page.getByTestId("marine-next").click();

export async function atStep(page: Page, work: string, step: string) {
  await expect(page.getByTestId("marine")).toHaveAttribute("data-mode", work);
  await expect(page.getByTestId("marine")).toHaveAttribute("data-step", step);
  await page.waitForTimeout(350);
}

/** 読む 確認。wrong が あれば、先に その 番号を まちがえる。 */
export async function quiz(page: Page, work: string, id: string, wrong?: number, shot?: string) {
  await atStep(page, work, id);
  const s = stepsOf(work).find((x) => x.id === id)!;
  if (wrong !== undefined) {
    await page.getByTestId(`marine-option-${wrong}`).click();
    await expect(verdict(page)).toHaveAttribute("data-ok", "false");
    await expect(verdict(page)).toContainText("不正解");
  }
  if (shot) await page.screenshot({ path: shot });
  await page.getByTestId(`marine-option-${s.answer as number}`).click();
  await expect(verdict(page)).toHaveAttribute("data-ok", "true");
  await next(page);
}

/** カードを 列に 分ける（wrong は 先に まちがえて 置く カード → 列）。 */
export async function sort(
  page: Page,
  work: string,
  id: string,
  wrong: Record<string, string> = {},
  shot?: string,
) {
  await atStep(page, work, id);
  const step = stepsOf(work).find((x) => x.id === id)!;
  const cards = step.cards as { id: string; to: string[] }[];
  // はじめは 出ない 列（置けない カードだけに なってから、ボタンで 出す）
  const late = (step.columns as { id: string; later?: unknown }[])
    .filter((c) => c.later)
    .map((c) => c.id);
  if (shot) await page.screenshot({ path: `${shot}-1.png` });
  const put = async (card: string, col: string) => {
    await page.getByTestId(`marine-card-${card}`).click();
    await page.getByTestId(`marine-col-${col}`).click({ position: { x: 20, y: 16 } });
  };
  if (late.length > 0) {
    for (const col of late) await expect(page.getByTestId(`marine-col-${col}`)).toHaveCount(0);
    await page.getByTestId("marine-later").click();
    await expect(verdict(page)).toHaveAttribute("data-ok", "false");
    if (shot) await page.screenshot({ path: `${shot}-1b-early.png` });
  }
  const last = cards.filter((c) => c.to.some((x) => late.includes(x)));
  for (const c of cards) if (!last.includes(c)) await put(c.id, wrong[c.id] ?? c.to[0]!);
  if (late.length > 0) {
    if (shot) await page.screenshot({ path: `${shot}-1c-nokori.png` });
    await page.getByTestId("marine-later").click();
    await expect(verdict(page)).toHaveAttribute("data-ok", "true");
    if (shot) await page.screenshot({ path: `${shot}-1d-hako.png` });
  }
  for (const c of last) await put(c.id, wrong[c.id] ?? c.to[0]!);
  if (Object.keys(wrong).length > 0) {
    await page.getByTestId("marine-check").click();
    await expect(verdict(page)).toHaveAttribute("data-ok", "false");
    if (shot) await page.screenshot({ path: `${shot}-2-ng.png` });
    for (const c of cards) if (wrong[c.id]) await put(c.id, c.to[0]!);
  }
  await page.getByTestId("marine-check").click();
  await expect(verdict(page)).toHaveAttribute("data-ok", "true");
  await page.waitForTimeout(200);
  if (shot) await page.screenshot({ path: `${shot}-3-ok.png` });
  await next(page);
}

/** 書く（bad は 先に 書く まちがい）。 */
export async function write(
  page: Page,
  work: string,
  id: string,
  good: string,
  bad?: string,
  shot?: string,
) {
  await atStep(page, work, id);
  if (bad) {
    await page.getByTestId("marine-input").fill(bad);
    await page.getByTestId("marine-check").click();
    await expect(verdict(page)).toHaveAttribute("data-ok", "false");
    if (shot) await page.screenshot({ path: shot });
  }
  await page.getByTestId("marine-input").fill(good);
  await page.getByTestId("marine-check").click();
  await expect(verdict(page)).toHaveAttribute("data-ok", "true");
  await next(page);
}

/** 3回 まちがえると 見本と「つぎへ」が 出る（授業を 止めない）。 */
export async function rescue(page: Page, work: string, id: string, bad: string, shot?: string) {
  await atStep(page, work, id);
  for (let i = 0; i < 3; i += 1) {
    await page.getByTestId("marine-input").fill(`${bad}${i}`);
    await page.getByTestId("marine-check").click();
    await expect(verdict(page)).toHaveAttribute("data-ok", "false");
  }
  await expect(page.getByTestId("marine-model")).toBeVisible();
  if (shot) await page.screenshot({ path: shot });
  await page.getByTestId("marine-rescue").click();
}

/** 計算（number）。答えは データから。 */
export async function number(page: Page, work: string, id: string, bad?: string, shot?: string) {
  const s = stepsOf(work).find((x) => x.id === id)!;
  await write(page, work, id, String(s.answer), bad, shot);
}

export async function show(page: Page, work: string, id: string, shot?: string) {
  await atStep(page, work, id);
  if (shot) await page.screenshot({ path: shot });
  await next(page);
}
