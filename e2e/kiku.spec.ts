import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { listeningData, openStage, passListening, passWordPreview } from "./helpers";

/**
 * 各所の 聞く 練習（docs/design/16_社長の話.md §12）。代表の 4本（朝礼・説明・ポイント・留守番電話）を 最初から 最後まで 打つ。
 * 打つ 前は 問題へ 進めない（選ぶだけで 進める 形に しない）こと、記録・メモ・「聞く 練習」の 一覧も 見る。
 */
const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

interface PlayState {
  sectionId: string;
  line: { text: string } | null;
  tip: string | null;
  choice: { options: unknown[] } | null;
  panel: { id: string; mode?: string } | null;
  waitingFor: string | null;
  wordPreview: unknown;
  wordCheck: unknown;
  focus: string | null;
}

const play = (page: Page) =>
  page.evaluate(() => {
    const p = (
      window as unknown as { __quest: { play(): Record<string, unknown> } }
    ).__quest.play();
    const keys = [
      "sectionId",
      "line",
      "tip",
      "choice",
      "panel",
      "waitingFor",
      "wordPreview",
      "wordCheck",
      "focus",
    ];
    return JSON.parse(JSON.stringify(Object.fromEntries(keys.map((k) => [k, p[k] ?? null]))));
  }) as Promise<PlayState>;

const quest = (page: Page, fn: string, arg?: unknown) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: unknown) => void> }).__quest[
        f as string
      ]!(a),
    [fn, arg],
  );

async function setup(page: Page, stages: Record<string, unknown> = {}): Promise<void> {
  await page.addInitScript((cleared) => {
    if (!localStorage.getItem("nexmax-it-quest:game"))
      localStorage.setItem(
        "nexmax-it-quest:game",
        JSON.stringify({
          state: {
            profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false },
            stages: cleared,
          },
          version: 3,
        }),
      );
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
    const w = window as unknown as { __fakeLive: unknown; __fakeProgress: unknown };
    w.__fakeLive = { answers: [] };
    w.__fakeProgress = { rows: [], openUntil: {} };
  }, stages);
}

/** 聞く 練習の パネルが 開くまで 進める。 */
async function walkTo(page: Page, id: string): Promise<void> {
  const until = Date.now() + 4 * 60_000;
  let turn = 0;
  while (Date.now() < until) {
    const p = await play(page);
    if (p.panel?.mode === id) return;
    if (p.wordPreview) await passWordPreview(page);
    else if (p.wordCheck) await quest(page, "closeWords");
    else if (p.panel) await quest(page, "closePanel", "ok");
    else if (p.tip) await page.getByTestId("tip-close").click();
    else if (p.choice) {
      await page
        .getByTestId(`choice-${turn++ % p.choice.options.length}`)
        .click({ timeout: 3000 })
        .catch(() => undefined);
    } else if (p.waitingFor) await quest(page, "emit", p.waitingFor);
    else await quest(page, "advance");
    await page.waitForTimeout(150);
  }
  throw new Error(`${id} が 開かない: ${JSON.stringify(await play(page))}`);
}

const CASES = [
  { stage: "test", from: "s01-koumoku", id: "chorei-test", wrong: 0 },
  { stage: "security", from: "s01-seki", id: "security-yakusoku" },
  { stage: "horenso", from: "s04-kotoba", id: "horenso-point" },
  { stage: "shogai", from: "s01-renraku", id: "shogai-rusuden" },
] as const;

for (const c of CASES) {
  test(`${c.stage}: ${c.id} を 全体で 聞いて 打って 終わる`, async ({ page }) => {
    test.setTimeout(10 * 60_000);
    await setup(page);
    await openStage(page, `/stage/${c.stage}?fast=1&from=${c.from}`);
    await walkTo(page, c.id);
    expect((await play(page)).focus).toBe(`listen-${c.id}`);
    await page.waitForTimeout(1500);
    await passListening(page, c.id, {
      shots: `${SHOTS}/kiku-${c.id}`,
      ...("wrong" in c ? { wrong: c.wrong } : {}),
    });
    await expect.poll(async () => (await play(page)).panel?.mode ?? null).not.toBe(c.id);
    const { questions, actions } = listeningData(c.id).lines;
    const memo = await page.evaluate(
      (id) =>
        (window as unknown as { __quest: { play(): { memos: { id: string }[] } } }).__quest
          .play()
          .memos.some((m) => m.id === `kiku-${id}`),
      c.id,
    );
    // 分かった ことが メモに 入り、先生の 画面に 出る 記録も 残る（打つ・問題・行動）
    expect(memo).toBe(true);
    await expect
      .poll(
        () =>
          page.evaluate(
            (id) =>
              (
                window as unknown as { __fakeProgress: { answers?: unknown[] } }
              ).__fakeProgress.answers?.filter((r) => JSON.stringify(r).includes(id)).length ?? 0,
            c.id,
          ),
        { timeout: 30_000 },
      )
      .toBeGreaterThanOrEqual(1 + questions.length + actions.length);
  });
}

test("「聞く 練習」の 一覧: ステージ選択から 入り、終えた ものを くり返し 打つ（ステージの 流れに 無い 練習も 残る）。まだの ものは 聞ける 所が 出る", async ({
  page,
}) => {
  test.setTimeout(5 * 60_000);
  await setup(page, { sekkei: { cleared: true } });
  await page.goto("/stages");
  await page.getByTestId("listen-open").click({ timeout: 60_000 });
  // はじめて 開く 画面の 読みこみは、CI では 5秒を こえる ことが ある
  await expect(page.getByTestId("listen-list")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("listen-open-shogai-rusuden")).toBeDisabled();
  await expect(page.getByTestId("listen-open-shogai-rusuden")).toContainText(/障/);
  await page.screenshot({ path: `${SHOTS}/kiku-list.png` });
  await page.getByTestId("listen-open-chorei-sekkei").click();
  await passListening(page, "chorei-sekkei", { shots: `${SHOTS}/kiku-practice` });
  await expect(page.getByTestId("listen-list")).toBeVisible();
  await expect(page.getByTestId("listen-open-chorei-sekkei")).toContainText("100%");
  // まだの ものは URL から でも 開かない
  await page.goto("/listen/shogai-rusuden");
  await expect(page.getByTestId("listen-list")).toBeVisible();
  // もう 一度 入ると、はじめから 打つ（答えが 見えた まま に しない）
  await page.goto("/listen/chorei-sekkei");
  await expect(page.getByTestId("listen-best")).toHaveAttribute("data-value", "100");
  await page.getByTestId("lines-start").click();
  // はじめから 開いて いる「ます」の 分だけ（50％より 下）。問題へは まだ 進めない
  await expect(page.getByTestId("lines-percent")).not.toHaveAttribute("data-value", "100");
  await expect(page.getByTestId("lines-to-questions")).toBeDisabled();
});
