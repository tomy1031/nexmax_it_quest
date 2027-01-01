import { mkdirSync, readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { ROMAJI_SPELLINGS } from "../src/lib/text/romaji";
import { STAGE_TEST_TIMEOUT, STAGE_TIME, STEP_TIMEOUT } from "./helpers";

/**
 * 「パソコンの 準備」（docs/design/36_パソコンの準備.md）を、本物の 人と 同じに キーを 1つずつ 押して 最初から 最後まで 通す。
 * 1本目: 名前が まだ 無い、日本語の 入力も 無い 学生。タイトル → 箱 → 「あ」→ あかさたな → 例外 → 変換 → 名札 →
 *        メッセージ → シューティング（全部 こわす）→ 修了証 → 前日の 夜（入社式の ステージ）へ。
 * 2本目: もう 学んで いる 学生。記録は そのまま、つぎの 仕事も そのまま。3つの 文で 試して 先へ 進み、ゲームを しなくても 修了証が 出る。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

const words = (
  JSON.parse(readFileSync("content/junbi.json", "utf8")) as {
    game: { words: Record<string, { word: string }> };
  }
).game.words;

/** その 言葉の はじめの キー（カタカナ → ひらがな → ローマ字の 1字目）。 */
function firstKey(id: string): string {
  const kana = words[id]!.word.replace(/[ァ-ヶ]/g, (c) =>
    String.fromCharCode(c.charCodeAt(0) - 0x60),
  );
  const spell = ROMAJI_SPELLINGS.get(kana.slice(0, 2)) ?? ROMAJI_SPELLINGS.get(kana[0]!);
  return spell![0]![0]!;
}

const game = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}").state);

type Plan = {
  /** ローマ字で 打った ことが あるか の 答え。 */
  check: "junbi-check-no" | "junbi-check-yes";
  /** 名札に のる 名前と、チャットの 名前。 */
  name: string;
  nick: string;
  /** シューティングを するか。 */
  shoot: boolean;
};

/** 画面に 出て いる 物を 見て、次の 1つを する。修了証が 出たら おわり。 */
async function walk(page: Page, plan: Plan): Promise<Set<string>> {
  const seen = new Set<string>();
  const shot = async (name: string) => {
    if (seen.has(name)) return;
    seen.add(name);
    await page.screenshot({ path: `${SHOTS}/junbi-${plan.shoot ? "new" : "old"}-${name}.png` });
  };
  const at = (id: string) => page.getByTestId(id).first();
  const look = () =>
    page.evaluate(() => {
      const on = (id: string) => {
        const e = document.querySelector(`[data-testid="${id}"]`);
        return !!e && e.getClientRects().length > 0;
      };
      const ids = [
        "certificate",
        "junbi-card-next",
        "junbi-kibodo",
        "junbi-check-go",
        "junbi-check-no",
        "type-word",
        "junbi-henkan",
        "junbi-name",
        "junbi-chat",
        "junbi-game-start",
        "junbi-result",
        "junbi-game",
        "dialogue",
        "time-card-next",
        "objective",
      ];
      const g = document.querySelector<HTMLElement>('[data-testid="junbi-game"]');
      return {
        id: ids.find(on) ?? null,
        next: document.querySelector<HTMLElement>('[data-testid="type-raw"]')?.dataset.next ?? null,
        light: document.querySelector<HTMLElement>(".kb-key[data-on]")?.dataset.key ?? null,
        ok: on("junbi-next"),
        ready: !(
          document.querySelector<HTMLButtonElement>('[data-testid="junbi-henkan-next"]')
            ?.disabled ?? true
        ),
        ask: on("sg-choices"),
        word: g?.dataset.word ?? "",
        key: g?.dataset.next ?? "",
        rock: g?.querySelector<HTMLElement>('[data-testid="sg-rock"]')?.dataset.word ?? "",
      };
    });
  const until = Date.now() + STAGE_TIME;
  while (Date.now() < until) {
    const now = await look();
    if (now.id) seen.add(now.id);
    switch (now.id) {
      case "certificate":
        await page.waitForTimeout(600);
        await shot("cert-page");
        return seen;
      case "junbi-card-next":
        await at("junbi-card-next").click();
        break;
      case "junbi-kibodo":
        if (now.ok) {
          await at("junbi-next").click();
          break;
        }
        // 日本語の 入力が 無い パソコン: a が 出る → この 機械の やり方 → できない ときは そのまま
        await at("junbi-a").fill("a");
        await expect(at("junbi-steps")).toBeVisible();
        await shot("steps");
        await at("junbi-without").click();
        break;
      case "junbi-check-go":
        await at("junbi-check-go").click();
        break;
      case "junbi-check-no":
        await at(plan.check).click();
        break;
      case "type-word":
        if (now.next) await page.keyboard.press(now.next);
        else await page.waitForTimeout(40);
        break;
      case "junbi-henkan":
        if (now.ready) await at("junbi-henkan-next").click();
        else if (now.light)
          await page.keyboard.press({ space: "Space", enter: "Enter" }[now.light] ?? now.light);
        else await page.waitForTimeout(40);
        break;
      case "junbi-name": {
        // 2つ目の 名前は、Enterで 決めないで ボタンを 押す（打ちかけの 字が 消えない こと）
        // 名前が もう ある 人は、その 名前が 入って いる（そのまま 決める だけ）
        const had = ((await at("junbi-tag").textContent()) ?? "").trim();
        if (!had)
          for (const k of [..."soku", "Space", "Enter", "Space", ..."pisetto"])
            await page.keyboard.press(k);
        await expect(at("junbi-tag")).toHaveText(plan.name);
        await shot("name");
        await at("junbi-name-next").click();
        await expect(at("junbi-nick-input")).toHaveAttribute("data-value", plan.nick);
        await at("junbi-name-next").click();
        await expect(at("junbi-name")).toHaveCount(0);
        break;
      }
      case "junbi-chat":
        if (now.ok) await at("junbi-next").click();
        else await page.waitForTimeout(60);
        break;
      case "junbi-game-start":
        await shot("game-start");
        await at(plan.shoot ? "junbi-game-go" : "junbi-game-skip").click();
        // スタートの あと、船が 飛んで いってから ゲームに かわる
        await expect(at("junbi-game-start")).toHaveCount(0);
        break;
      case "junbi-game":
        if (now.ask) {
          await shot("game-ask");
          await page.evaluate(
            (w) =>
              document
                .querySelector<HTMLElement>(`[data-testid="sg-choices"] [data-id="${w}"]`)
                ?.click(),
            now.word,
          );
          await page.waitForTimeout(80);
        } else if (now.key) await page.keyboard.press(now.key);
        else if (now.rock) await page.keyboard.press(firstKey(now.rock));
        else await page.waitForTimeout(100);
        break;
      case "junbi-result":
        await shot("game-result");
        await at("junbi-result-done").click();
        break;
      case "time-card-next":
        await at("time-card-next").click();
        break;
      case "dialogue":
        await page.keyboard.press("Enter");
        await page.waitForTimeout(150);
        break;
      case "objective":
        // 机の 上の 箱（3D の 物）を 開ける
        if (!seen.has("box")) await shot("box");
        await page.mouse.click(640, 256);
        await page.waitForTimeout(1500);
        break;
      default:
        await page.waitForTimeout(150);
    }
  }
  throw new Error("時間切れ");
}

async function quiet(page: Page, state: Record<string, unknown> | null) {
  page.setDefaultTimeout(STEP_TIMEOUT);
  await page.addInitScript((game) => {
    window.__fakeProgress = { rows: [] } as never;
    if (sessionStorage.getItem("junbi-test")) return;
    sessionStorage.setItem("junbi-test", "1");
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        version: 1,
        state: { sound: false, quality: "low", qualityChosen: true },
      }),
    );
    if (game)
      localStorage.setItem("nexmax-it-quest:game", JSON.stringify({ version: 7, state: game }));
  }, state);
}

test.use({ viewport: { width: 1280, height: 720 } });

test("名前が まだ 無い 学生: タイトルから 修了証まで 打って、入社式の 前の 夜へ 進む", async ({
  page,
}) => {
  test.setTimeout(STAGE_TEST_TIMEOUT);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await quiet(page, null);
  await page.goto("/");
  await page.getByTestId("title-profile").click();
  await expect(page).toHaveURL(/\/stage\/junbi/);
  const seen = await walk(page, {
    check: "junbi-check-no",
    name: "ソク ピセット",
    nick: "ソク",
    shoot: true,
  });
  for (const id of ["junbi-kibodo", "junbi-henkan", "junbi-name", "junbi-chat", "junbi-result"])
    expect(seen.has(id), id).toBe(true);

  // 修了証: 名前と ゲームの 成績が のる
  const cert = page.getByTestId("certificate");
  await expect(cert).toContainText("ソク ピセット");
  await expect(page.getByTestId("cert-marks")).toBeVisible();
  const g = await game(page);
  expect(g.profile).toMatchObject({ name: "ソク ピセット", nickname: "ソク" });
  expect(g.stages.junbi.cleared).toBe(true);

  // つぎは 入社式の ステージ（もう 名前を 入れる 所は 出ない）
  await page.goto("/stages");
  await expect(page.getByTestId("next-stage-shortcut")).toHaveAttribute("data-stage", "stage1", {
    timeout: 120_000,
  });
  expect(errors).toEqual([]);
});

test("もう 学んで いる 学生: 記録も つぎの 仕事も そのまま。試して 先へ 進める", async ({
  page,
}) => {
  test.setTimeout(STAGE_TEST_TIMEOUT);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const old = {
    profile: { name: "チャン ダラ", nickname: "ダラ", hasPhoto: false },
    stages: { stage1: { section: "s04-crossing", done: ["s01-wake"] } },
  };
  await quiet(page, old);
  await page.goto("/");
  await expect(page.getByTestId("title-start")).toBeEnabled();
  await page.goto("/stages");
  const next = page.getByTestId("next-stage-shortcut");
  await expect(next).toHaveAttribute("data-stage", "stage1", { timeout: 120_000 });
  await expect(next).toHaveAttribute("data-section", "s04-crossing");

  await page.goto("/stage/junbi");
  const seen = await walk(page, {
    check: "junbi-check-yes",
    name: "チャン ダラ",
    nick: "ダラ",
    shoot: false,
  });
  // 試して できたので、あかさたなの 練習と メッセージは とばす。ゲームを しなくても 修了証が 出る
  expect(seen.has("junbi-chat")).toBe(false);
  expect(seen.has("junbi-game")).toBe(false);
  const g = await game(page);
  expect(g.profile).toMatchObject(old.profile);
  expect(g.stages.stage1).toMatchObject(old.stages.stage1);
  expect(g.stages.junbi.cleared).toBe(true);
  await page.goto("/stages");
  await expect(next).toHaveAttribute("data-stage", "stage1", { timeout: 120_000 });
  expect(errors).toEqual([]);
});
