import { expect, test, type Page } from "@playwright/test";
import { passWordPreview } from "./helpers";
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
  // 全部の ことばに 答えないと 閉じられない（2026-12-21）ので、答える 時間も 入れて 長めに 待つ
  const preview = page.getByTestId("word-preview-go");
  await expect
    .poll(
      async () => {
        if (await preview.isVisible()) await passWordPreview(page).catch(() => {});
        return page.getByTestId("word-preview").count();
      },
      { timeout: 150_000, intervals: [1000] },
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
  // 日本の なぜ？は、問いだけが 先に 出る。「答えを 見る」を 押すと 答えが 出る（町の 場所は すぐ 全部 出る）
  await quest(page, "emit", "click:why-post");
  const why = page.getByTestId("why");
  await expect(why).toContainText("ポストは");
  await expect(page.getByTestId("why-body")).toHaveCount(0);
  await expect(page.getByTestId("why-english")).toHaveCount(0);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/why-post-1-toi.png` });
  await page.getByTestId("why-answer").click();
  await expect(page.getByTestId("why-body")).toContainText("遠");
  await expect(page.getByTestId("why-answer")).toHaveCount(0);
  await page.screenshot({ path: `${SHOTS}/why-post-2-kotae.png` });
  await page.getByTestId("why-close").click();
  await expect(why).toHaveCount(0);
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

/**
 * tomy さん 2026-12-16「何を 指して いるのか わからない」→ ピンの 上に 場所の 名前の 札を 出し、
 * 町の 道に 出た ときに ネクマックスが 一度だけ ピンの 説明を する（閉じたら いつもの 流れに もどる）。
 */
test("町の 道に 出ると ネクマックスが ピンを 説明し、ピンの 上に 名前の 札が 出る", async ({
  page,
}) => {
  test.setTimeout(4 * 60 * 1000);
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

  const dialogue = page.getByTestId("dialogue");
  const preview = page.getByTestId("word-preview-go");
  // 「この 場面の ことば」の 札と、前の セリフを 閉じながら、ピンの 説明まで 進む
  await expect
    .poll(
      async () => {
        if (await preview.isVisible()) await passWordPreview(page).catch(() => {});
        const text =
          (await dialogue.count()) > 0
            ? ((await dialogue.textContent({ timeout: 2000 }).catch(() => "")) ?? "")
            : "";
        if (text.includes("ピン")) return "pin";
        if (await page.getByTestId("dialogue-next").isVisible())
          await page
            .getByTestId("dialogue-next")
            .click({ force: true, timeout: 5000 })
            .catch(() => {});
        return "wait";
      },
      { timeout: 120000, intervals: [700] },
    )
    .toBe("pin");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (
            window as unknown as { __quest: { play: () => { focus: string | null } } }
          ).__quest.play().focus,
      ),
    )
    .toBe("basho-pin");
  // 家の 前から 向かいの 神社（と バス停・銭湯）の 札が 見える。遠い 商店街・公園の 札は 出ない
  const tags = () =>
    page.evaluate(() =>
      (window as unknown as { __quest: { bashoTags: () => string[] } }).__quest.bashoTags(),
    );
  await expect.poll(tags, { timeout: 30000 }).toContain("basho-jinja");
  expect(await tags()).not.toContain("basho-shotengai");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/town-basho-guide.png` });

  // 2つの セリフを 閉じると、いつもの「左へ まっすぐ 歩こう」に もどる
  await page.getByTestId("dialogue-next").click();
  await expect(dialogue).toContainText("説明");
  await page.getByTestId("dialogue-next").click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (
            window as unknown as { __quest: { play: () => { waitingFor: string | null } } }
          ).__quest.play().waitingFor,
      ),
    )
    .toBe("reach:crosswalk-stop");
  // 札は 進む 間も 出たまま（寄り道は 自由）
  expect(await tags()).toContain("basho-jinja");
  await page.screenshot({ path: `${SHOTS}/town-basho-tags.png` });
  expect(errors).toEqual([]);
});
