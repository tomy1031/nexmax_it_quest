import { expect, test, type Page } from "@playwright/test";
import { play, quest, runLife, SHOTS, startStage, voiceTalk, writeTalk } from "./life-common";
import { openStage, passListening, passWordPreview } from "./helpers";

/**
 * 日本の 生活「印鑑を 作る」（docs/design/27_買い物と印鑑.md）。
 * 1. キーが 無い 道: 板 → 書いて 話す → 注文書（まちがい・長い 名前・縦と 横）→ 聞く → 字を 確かめる →
 *    押す（朱肉なし・うすい・ずれた・よい）→ 修了証に 押す → たなに 印鑑が ある → 郵便で 使う。
 * 2. 声の 道。3回 うまく いかない 人・キーボードで 押す 人。
 */
const shot = (page: Page, name: string) => page.screenshot({ path: `${SHOTS}/hanko-${name}.png` });

/** まるの まん中から dx, dy の 所を ms の 間 押す（本当の マウス）。 */
async function press(page: Page, dx: number, dy: number, ms: number): Promise<void> {
  // 画面が 開く 動き（0.86倍から 広がる）の 間は、まるの 場所が 38px ずれて いる。おそい 機械では 長く つづくので、終わるまで 待つ
  await page.waitForFunction(() => {
    const target = document.querySelector('[data-testid="inkan-target"]');
    return (
      target !== null &&
      document
        .getAnimations()
        .every(
          (a) =>
            a.playState === "finished" ||
            !(a.effect as KeyframeEffect | null)?.target?.contains(target),
        )
    );
  });
  const b = (await page.getByTestId("inkan-target").boundingBox())!;
  await page.mouse.move(b.x + b.width / 2 + dx, b.y + b.height / 2 + dy);
  await page.mouse.down();
  await page.waitForTimeout(ms);
  await page.mouse.up();
}
const result = (page: Page) => page.getByTestId("inkan-result");

async function chumon(page: Page): Promise<void> {
  const name = page.getByTestId("inkan-name");
  const msg = page.getByTestId("inkan-msg");
  await shot(page, "chumon-0");
  await page.getByTestId("inkan-order").click();
  await expect(msg).toHaveAttribute("data-reason", "empty");
  await name.fill("Sok");
  await page.getByTestId("inkan-order").click();
  await expect(msg).toHaveAttribute("data-reason", "kana");
  await name.fill("ソクピセットダラ");
  await page.getByTestId("inkan-order").click();
  await expect(msg).toHaveAttribute("data-reason", "long");
  await shot(page, "chumon-1-long");
  await name.fill("ピセット");
  await expect(page.getByTestId("inkan-preview")).toHaveAttribute("data-text", "ピセット");
  await page.getByTestId("inkan-yoko").click();
  await expect(page.getByTestId("inkan-preview")).toHaveAttribute("data-dir", "yoko");
  await shot(page, "chumon-2-yoko");
  await page.getByTestId("inkan-tate").click();
  await expect(page.getByTestId("inkan-preview")).toHaveAttribute("data-dir", "tate");
  await shot(page, "chumon-3-tate");
  await page.getByTestId("inkan-order").click();
}

async function kakunin(page: Page): Promise<void> {
  await shot(page, "kakunin-0");
  await page.locator('[data-testid^="inkan-pick-"]:not([data-correct])').first().click();
  await expect(page.getByTestId("inkan-verdict")).toHaveAttribute("data-ok", "0");
  await shot(page, "kakunin-1-ng");
  await page.locator('[data-testid^="inkan-pick-"][data-correct]').click();
  await expect(page.getByTestId("inkan-verdict")).toHaveAttribute("data-ok", "1");
  await shot(page, "kakunin-2-ok");
  await page.getByTestId("inkan-take").click();
}

/** 朱肉なし → うすい → ずれた → よい。 */
async function osu(page: Page, name: string): Promise<void> {
  await shot(page, `${name}-0`);
  await press(page, 0, 0, 700);
  await expect(result(page)).toHaveAttribute("data-result", "nashi");
  await page.getByTestId("inkan-shuniku").click();
  await press(page, 0, 0, 60);
  await expect(result(page)).toHaveAttribute("data-result", "usui");
  await shot(page, `${name}-1-usui`);
  await press(page, -60, -20, 700);
  await expect(result(page)).toHaveAttribute("data-result", "zure");
  await shot(page, `${name}-2-zure`);
  await press(page, 6, 4, 700);
  await expect(result(page)).toHaveAttribute("data-result", "ok");
  await shot(page, `${name}-3-ok`);
  await page.getByTestId("inkan-done").click();
}

test("印鑑を 作る ステージを 最後まで 通し、修了証と 郵便で 使う（キーが 無い 人）", async ({
  page,
}) => {
  test.setTimeout(33 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await startStage(page, "/stage/hanko?fast=1");
  const r = await runLife(page, {
    id: "hanko",
    extra: { "click:mihon": ["word-inkan"] },
    lines: {
      "日本人の 名字は": "mihon",
      "注文書を 書いて": "tenshu",
      "はい、できて": "dekita",
      山田さんは: "counter",
      "押すと、「はい」": "yoru",
    },
    panel: async (id, mode) => {
      if (id === "listening-lines") {
        await passListening(page, mode);
        return true;
      }
      if (id === "talk") {
        await writeTalk(
          page,
          { ng: "作りたいです。", ok: "わたしの 名前の 印鑑を 作りたいです。" },
          (n) => shot(page, `write-${n}`),
        );
        return true;
      }
      if (id !== "inkan") return false;
      if (mode === "chumon") await chumon(page);
      else if (mode === "kakunin") await kakunin(page);
      else await osu(page, "osu");
      return true;
    },
  });
  expect(r.panels).toEqual([
    "talk:hanko-tsukuru",
    "inkan:chumon",
    "inkan:kakunin",
    "inkan:osu",
    "certificate",
  ]);
  expect(r.tips).toEqual(["inkan-touroku"]);
  expect(r.choices).toBe(2);

  // 修了証に 押す
  await expect(page.getByTestId("cert-inkan-mark")).toHaveCount(0);
  await page.getByTestId("cert-inkan").click();
  await page.getByTestId("inkan-shuniku").click();
  await shot(page, "cert-0");
  await press(page, 0, 0, 700);
  await expect(result(page)).toHaveAttribute("data-result", "ok");
  await page.getByTestId("inkan-done").click();
  await expect(page.getByTestId("cert-inkan-mark")).toHaveAttribute("data-text", "ピセット");
  await expect(page.getByTestId("cert-inkan")).toHaveCount(0);
  await page.waitForTimeout(400);
  await shot(page, "cert-1");

  // 前に 取った 修了証にも 押せる
  await page.evaluate(() => {
    const key = "nexmax-it-quest:game";
    const g = JSON.parse(localStorage.getItem(key)!);
    g.state.stages.stage1 = { cleared: true, clearedAt: "2026-12-01T00:00:00.000Z" };
    localStorage.setItem(key, JSON.stringify(g));
  });
  await page.goto("/certificate/stage1");
  await expect(page.getByTestId("certificate")).toBeVisible();
  await expect(page.getByTestId("cert-inkan")).toBeVisible();

  // 郵便: はんこを 押して 受け取る
  await openStage(page, "/stage/yubin?from=s04-uketoru&fast=1");
  for (let i = 0; i < 400; i += 1) {
    const p = await play(page);
    if (p.panel?.id === "inkan") break;
    if (p.wordPreview) await passWordPreview(page);
    else if (p.panel?.mode === "yubin-intercom")
      await writeTalk(page, { ng: "はい", ok: "今 行きます。" }, async () => undefined);
    else if (p.panel?.mode === "yubin-genkan-inkan")
      await writeTalk(page, { ng: "はい", ok: "はんこを 押します。" }, (n) =>
        shot(page, `yubin-write-${n}`),
      );
    else if (p.line || p.verdict) await quest(page, "advance");
    else if (p.waitingFor) await quest(page, "emit", p.waitingFor);
    await page.waitForTimeout(150);
  }
  expect((await play(page)).panel).toMatchObject({ id: "inkan", mode: "yubin" });
  await page.waitForTimeout(400);
  await shot(page, "yubin-0");
  await page.getByTestId("inkan-shuniku").click();
  await press(page, 0, 0, 700);
  await expect(result(page)).toHaveAttribute("data-result", "ok");
  await shot(page, "yubin-1-ok");
  await page.getByTestId("inkan-done").click();
  await expect.poll(async () => (await play(page)).line?.text).toContain("ありがとう");
  expect(errors).toEqual([]);
});

test("声で 話す・3回 うまく いかない 人は 手伝って もらう・キーボードで 押す", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await startStage(page, "/stage/hanko?fast=1");
  await voiceTalk(page, "hanko-tsukuru", {
    ng: "作りたいです。",
    ok: "わたしの 名前の 印鑑を 作りたいです。",
  });
  await quest(page, "openPanel", "inkan", "osu");
  await page.getByTestId("inkan-shuniku").click();
  for (let i = 0; i < 3; i += 1) {
    await expect(page.getByTestId("inkan-help")).toHaveCount(0);
    await press(page, 0, 0, 50);
    await expect(result(page)).toHaveAttribute("data-result", "usui");
  }
  await shot(page, "osu-help");
  await page.getByTestId("inkan-help").click();
  await expect(page.getByTestId("inkan-pressed")).toHaveAttribute("data-text", "ソク");
  await page.getByTestId("inkan-done").click();
  await expect.poll(async () => (await play(page)).panel).toBeNull();

  // キーボード: Tab で 紙へ → 矢印 → スペースを 長く
  await quest(page, "openPanel", "inkan", "osu");
  await page.getByTestId("inkan-shuniku").press("Enter");
  await page.getByTestId("inkan-paper").focus();
  for (let i = 0; i < 6; i += 1) await page.keyboard.press("ArrowLeft");
  await page.keyboard.down("Space");
  await page.waitForTimeout(700);
  await page.keyboard.up("Space");
  await expect(result(page)).toHaveAttribute("data-result", "zure");
  for (let i = 0; i < 5; i += 1) await page.keyboard.press("ArrowRight");
  await page.keyboard.down("Space");
  await page.waitForTimeout(700);
  await page.keyboard.up("Space");
  await expect(result(page)).toHaveAttribute("data-result", "ok");
  await page.getByTestId("inkan-done").click();
  await expect.poll(async () => (await play(page)).panel).toBeNull();
  expect(errors).toEqual([]);
});
