import { mkdirSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { openStage, passManga, readLent, STEP_TIMEOUT } from "./helpers";

/**
 * 先輩が 貸して くれる まんが（台本の panel "manga"。docs/design/24_レクチャーの時間.md §10）の 部品の 道。
 * 台本の 中で 通す ところは irai・shokudo・card・review-pr・test・shogai の e2e が 見る。ここでは
 * キーの 無い 人（ちがう 答え → 直して 進む）・3回 だめで 見本・キーが ある 人（にせの AI・にせの 声）・ライブラリの 入口を 見る。
 */
const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Quest = { __quest: { openPanel: (id: string, mode?: string) => void; play: () => unknown } };
type Row = { kind: string; item_id: string; answer: string; result: string; judge?: string };

async function setup(page: Page, key = "") {
  page.setDefaultTimeout(STEP_TIMEOUT);
  await page.goto("/");
  await page.evaluate((geminiKey) => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { sound: false, furigana: true, quality: "low", geminiKey },
        version: 1,
      }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  }, key);
}

/** ステージの 中で 貸して もらった 画面を 開く。 */
async function open(page: Page, item: string) {
  await openStage(page, "/stage/irai?fast=1&from=s05-tanaka");
  await page.evaluate(() => {
    const w = window as unknown as { __fakeProgress?: { answers?: unknown[] } };
    w.__fakeProgress ??= {};
    w.__fakeProgress.answers = [];
  });
  await page.evaluate((id) => (window as unknown as Quest).__quest.openPanel("manga", id), item);
}

const write = async (page: Page, text: string) => {
  await page.getByTestId("koma-input").fill(text);
  await page.getByTestId("koma-send").click();
};

test("キーが 無い 人: まだ 読まない コマは 見えない。足りない 言葉を 直して 進む", async ({
  page,
}) => {
  await setup(page);
  await open(page, "test");
  const stage = page.getByTestId("manga-stage");
  await expect(stage).toHaveAttribute("data-lend", "1");
  // 貸して もらった 所だけ（しおり・ページ全体・とじるは 出ない）
  await expect(stage).toHaveAttribute("data-count", "2");
  await expect(page.getByTestId("manga-mode-page")).toHaveCount(0);
  await expect(page.getByTestId("manga-back")).toHaveCount(0);
  await page.getByTestId("manga-start").click();
  // 2ページ目では、答えの コマに 紙が かかって いる
  for (let i = 0; i < 20 && (await stage.getAttribute("data-index")) !== "1"; i += 1) {
    await page.getByTestId("manga-next").click();
    await page.waitForTimeout(100);
  }
  await expect(page.getByTestId("manga-covered")).toHaveCount(1);
  await expect(page.getByTestId("manga-zoom")).toHaveCount(0);
  await expect(page.getByTestId("manga-stage")).not.toContainText("決済");
  await page.getByTestId("manga-next").click();
  await expect(page.getByTestId("koma-write")).toBeVisible();

  await write(page, "テストは、1個と 10個で 大丈夫です。");
  await expect(page.getByTestId("koma-fb")).toContainText("どんな");
  await page.getByTestId("hint-ladder-btn").click();
  await expect(page.getByTestId("hint-word-zaiko")).toBeVisible();
  // もう 一度 読んで もどれる
  await page.getByTestId("koma-reread").click();
  await expect(page.getByTestId("manga-stage")).toBeVisible();
  await readLent(page, "read");
  // 打った 字が そのまま 吹き出しに 入る
  await page.getByTestId("koma-input").fill("カードで 払えない 時は、どう しますか。");
  await expect(page.getByTestId("koma-text")).toContainText("払");
  await page.getByTestId("koma-send").click();
  await expect(page.getByTestId("koma-mine")).toContainText("カード");
  await expect(page.getByTestId("koma-moto")).toBeVisible();
  await page.getByTestId("koma-next").click();
  await readLent(page, "after");
  await expect(page.getByTestId("manga-kashi")).toHaveCount(0);
  // ライブラリの しおり・「読んだ」は 付かない
  const lib = await page.evaluate(() => localStorage.getItem("nexmax-it-quest:library") ?? "");
  expect(lib).not.toContain("soudan_manga");
});

test("3回 だめな ときは 見本が 出て、つづきへ 進める", async ({ page }) => {
  await setup(page);
  await open(page, "kuuki");
  await readLent(page, "read");
  for (const [i, text] of [
    "分かりません",
    "何も しません",
    "ビールを 飲まないで ください",
  ].entries()) {
    await expect(page.getByTestId("koma-stuck")).toHaveCount(0);
    await write(page, text);
    await expect(page.getByTestId("koma-fb")).toBeVisible();
    if (i === 2) await expect(page.getByTestId("koma-stuck")).toContainText("ましょうか");
  }
  await page.screenshot({ path: `${SHOTS}/manga-stuck.png` });
  await page.getByTestId("koma-skip").click();
  await expect(page.getByTestId("koma-compare")).toHaveAttribute("data-own", "0");
  await page.getByTestId("koma-next").click();
  await readLent(page, "after");
  await expect(page.getByTestId("manga-kashi")).toHaveCount(0);
});

test("キーが ある 人: AI が 足りないと 言ったら 直す。声でも 書ける。記録が 残る", async ({
  page,
}) => {
  await setup(page, "test-key-0000");
  const choices = ["missing", "clear"];
  const inputs: string[] = [];
  await page.route("https://generativelanguage.googleapis.com/v1beta/decisions", async (route) => {
    const body = route.request().postDataJSON() as {
      input: string;
      questions: Record<string, unknown>;
    };
    inputs.push(body.input);
    const choice = choices.shift() ?? "clear";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        answers: Object.fromEntries(
          Object.keys(body.questions).map((id) => [
            id,
            { type: "choice", choice, probabilities: { [choice]: 1 }, confidence: 0.9 },
          ]),
        ),
      }),
    });
  });
  await open(page, "tsugi");
  await page.evaluate(() => {
    (window as unknown as { __fakeLive: unknown }).__fakeLive = {
      answers: ["次は 11時半に 連絡します"],
      reply: "はい",
    };
  });
  await readLent(page, "read");
  // 決まりで ✕の 文は、AI に 聞かない
  await write(page, "がんばります。");
  await expect(page.getByTestId("koma-fb")).toBeVisible();
  expect(inputs).toHaveLength(0);
  await write(page, "11時に ごはんを 食べて、連絡します。");
  await expect.poll(() => inputs.length).toBe(1);
  await expect(page.getByTestId("koma-fb")).toBeVisible();
  // 声で 言う
  await page.getByTestId("koma-voice").click();
  const mic = page.getByTestId("koma-mic");
  await mic.click();
  await page.waitForTimeout(400);
  await mic.click();
  await expect(page.getByTestId("koma-mine")).toContainText("11");
  // 足すと もっと よい ことを 1つ 言う
  await expect(page.getByTestId("koma-tip")).toBeVisible();
  await expect
    .poll(
      async () =>
        (
          (await page.evaluate(
            () =>
              (window as unknown as { __fakeProgress?: { answers?: unknown[] } }).__fakeProgress
                ?.answers ?? [],
          )) as Row[]
        )
          .filter((r) => r.item_id === "manga:tsugi")
          .map((r) => `${r.kind}:${r.result}`),
      { timeout: 30_000 },
    )
    .toEqual(["write:ng", "write:ng", "speak:part"]);
});

test("ライブラリの まんがからも、コマの 言葉を 書ける", async ({ page }) => {
  await setup(page);
  await page.goto("/library/manga/soudan_manga?kaku=conflict");
  await write(page, "コンフリクトが 起きました。どちらを 残しますか。");
  await expect(page.getByTestId("koma-compare")).toBeVisible();
  await page.getByTestId("koma-next").click();
  await expect(page).toHaveURL(/\/library\/manga\/soudan_manga$/);
  await expect(page.getByTestId("manga-stage")).toBeVisible();
});

/** 6つの まんがを 通して、写真を 撮る（SHOTS_MANGA=フォルダ の ときだけ）。 */
const DIR = process.env.SHOTS_MANGA;
if (DIR)
  for (const [size, width, height] of [
    ["pc", 1280, 720],
    ["sp", 390, 844],
  ] as const)
    for (const id of ["kuuki", "sekkeisho", "renraku", "conflict", "test", "tsugi"])
      test(`写真 ${id} ${size}`, async ({ page }) => {
        mkdirSync(DIR, { recursive: true });
        await page.setViewportSize({ width, height });
        await setup(page);
        await open(page, id);
        await passManga(page, id, { shots: `${DIR}/${id}-${size}` });
      });
