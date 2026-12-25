import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { openStage, passWordPreview } from "./helpers";

/**
 * 仕事「Aoba：予約の ページ」の 打ち合わせ（aoba-uchiawase）と 公開（aoba-kokai）を 通す（docs/design/28_予約のページ.md）。
 * どちらも キー 無し（文字だけ）。
 * 1. 打ち合わせ: 自分で 聞く → 欄が 出る → 2人の 意見を まとめる → 確かめる → 開き直しても 残る。
 * 2. 公開（9人の ことを 聞いて いない 学生・PC）: 2つだけの 再テストは 足りない → 見せる 順番は 自由 → OK → 公開。
 * 3. 見せる（9人の ことを 電話で 聞いた 学生・スマホの 縦）: ページに もう 書いて ある。
 */
const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  line: { who: string; text: string } | null;
  panel: { id: string; mode?: string } | null;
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

async function open(page: Page, url: string, save?: Record<string, unknown>) {
  await page.addInitScript(() => {
    window.__fakeProgress = { rows: [] } as never;
  });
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
  await openStage(page, url);
  if (save)
    await page.evaluate(async (s) => {
      const path = "/src/lib/yoyaku-store.ts";
      const m = (await import(/* @vite-ignore */ path)) as { saveYoyaku: (x: unknown) => void };
      m.saveYoyaku(s);
    }, save);
}

/** 台本を、つぎの パネル（id:mode）まで 進める。 */
async function until(page: Page, want: string) {
  for (let i = 0; i < 700; i += 1) {
    const s = await play(page);
    if (s.wordPreview) {
      await passWordPreview(page);
      continue;
    }
    if (s.wordCheck) await quest(page, "closeWords");
    else if (s.panel) {
      if (`${s.panel.id}:${s.panel.mode ?? ""}` === want) return;
    } else if (s.waitingFor) await quest(page, "emit", s.waitingFor);
    else if (s.line) await quest(page, "advance");
    await page.waitForTimeout(60);
  }
  throw new Error(`${want} まで 進めない: ${JSON.stringify(await play(page))}`);
}

const shoot = async (page: Page, name: string, ms = 1500) => {
  await page.waitForTimeout(ms);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
};
/** ふりがな（rt）を のぞいた 字。 */
const plain = (page: Page, testid: string) =>
  page
    .getByTestId(testid)
    .first()
    .evaluate((el) => {
      const c = el.cloneNode(true) as HTMLElement;
      c.querySelectorAll("rt, rp").forEach((x) => x.remove());
      return (c.textContent ?? "").replace(/\s+/g, "");
    });
/** 相手の 言葉に その 文が あって、話しおわる まで 待つ。 */
async function hear(page: Page, text: string) {
  await expect
    .poll(() => plain(page, "yoyaku-talk"), { timeout: 30_000 })
    .toContain(text.replace(/\s+/g, ""));
  await expect(page.getByTestId("yoyaku-talk")).toHaveAttribute("data-playing", "false", {
    timeout: 30_000,
  });
}
async function send(page: Page, id: string, text: string) {
  await page.getByTestId(`${id}-input`).fill(text);
  await page.getByTestId(`${id}-send`).click();
}
const saved = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem("nexmax-it-quest:yoyaku") ?? "{}").state);

test.describe("Aoba：予約の ページ", () => {
  test.use({ actionTimeout: 30_000 });

  test("打ち合わせ: 自分で 聞いて、2人の 意見を まとめる", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await open(page, "/stage/aoba-uchiawase?fast=1");
    await until(page, "uchiawase:kiku");
    const ask = async (q: string, answer: string) => {
      await send(page, "uchiawase-say", q);
      await hear(page, answer);
    };
    await ask("何を 書いて もらいますか。", "名前と");
    // 短い 質問でも 答えて くれる
    await ask("人数は？", "10人まで");
    // 決まって いない こと・知らない こと
    await ask("パスワードは 要りますか。", "まだ 決めて いません");
    await ask("どうして ほしいですか。", "電話");
    await expect(page.getByTestId("uchiawase-memo-nani")).toBeVisible();
    await expect(page.getByTestId("uchiawase-memo-ninzu")).toBeVisible();
    await expect(page.getByTestId("uchiawase-memo-naze")).toBeVisible();
    // 時間は 画面に 出さない（学生が 自分で 気づく 所）
    await expect(page.getByTestId("uchiawase-chip-time")).toHaveCount(0);
    await shoot(page, "yoyaku-1-kiku");
    await page.getByTestId("uchiawase-owaru").click();

    // 2人の 意見（1つだけ 聞く）
    await until(page, "uchiawase:iken");
    await hear(page, "どう したら");
    await send(page, "uchiawase-say", "1つだけ 聞きます。");
    await expect(page.getByTestId("uchiawase-lead")).toHaveAttribute("data-step", "label");
    await send(page, "uchiawase-say", "アレルギーです。");
    await expect(page.getByTestId("uchiawase-lead")).toHaveAttribute("data-step", "riyu");
    await send(page, "uchiawase-say", "1つなら、すぐ 書けるからです。");
    await page.getByTestId("uchiawase-next").waitFor();
    await shoot(page, "yoyaku-2-iken");
    await page.getByTestId("uchiawase-next").click();
    expect(await saved(page)).toMatchObject({ kata: "hitotsu", hitotsu: "アレルギー" });
    expect((await saved(page)).asked).toEqual(expect.arrayContaining(["nani", "ninzu", "naze"]));

    // 確かめる
    await until(page, "uchiawase:owari");
    await expect(page.getByTestId("yoyaku-talk")).toHaveAttribute("data-playing", "false");
    await send(page, "uchiawase-say", "名前と 日と 人数と 電話ですね。");
    await expect(page.getByTestId("uchiawase-owaru")).toBeVisible();
    await expect(page.getByTestId("uchiawase-owaru")).toBeEnabled();
    await shoot(page, "yoyaku-3-owari");
    await page.getByTestId("uchiawase-owaru").click();
    await page.getByTestId("uchiawase-next").click();
    await until(page, "certificate:");
    // 開き直しても 残る（つぎの 日の 設計書で 使う）
    await page.reload();
    expect(await saved(page)).toMatchObject({ kata: "hitotsu" });
  });

  test("公開: もう 一度 テスト → 2人に 見せる → 公開（9人の ことは まだ）", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await open(page, "/stage/aoba-kokai?fast=1", { asked: ["nani", "ninzu"], kata: "nini" });
    await until(page, "incident:aoba-reserve:saitest");
    // 直した 2つだけでは 足りない
    await page.getByTestId("saitest-row-5").click();
    await page.getByTestId("saitest-row-7").click();
    await page.getByTestId("saitest-check").click();
    await expect(page.getByTestId("saitest-dake")).toBeVisible();
    for (const no of [1, 2, 3, 4, 6]) await page.getByTestId(`saitest-row-${no}`).click();
    await page.getByTestId("saitest-check").click();
    await page.getByTestId("saitest-run").click();
    await expect(page.getByTestId("saitest-count")).toBeVisible();
    await shoot(page, "yoyaku-4-saitest", 400);
    await page.getByTestId("saitest-next").click();

    await until(page, "kokai:yoyaku:miseru");
    await hear(page, "楽しみに");
    await shoot(page, "yoyaku-5-miseru");
    // 先に OKを 聞いても、もらえない（しからない）
    await page.getByTestId("kokai-mono-ok").click();
    await send(page, "kokai-say", "公開しても いいですか。");
    await hear(page, "その 前に");
    await expect(page.getByTestId("kokai-lead")).toHaveAttribute("data-step", "menu");
    // 予約を 入れる（書かない 所が あると 入らない）
    await page.getByTestId("kokai-mono-yoyaku").click();
    await page.getByTestId("test-form-name").fill("");
    await page.getByTestId("test-form-submit").click();
    await expect(page.getByTestId("test-form-result")).toHaveAttribute("data-outcome", "error");
    await page.getByTestId("test-form-name").fill("ソク");
    await page.getByTestId("test-form-submit").click();
    await hear(page, "9人の お客さまは");
    expect(await plain(page, "kokai-sumaho")).toContain("8人までです。");
    await shoot(page, "yoyaku-6-kyunin");
    await send(page, "kokai-say", "だめです。");
    await expect(page.getByTestId("kokai-fix")).toBeVisible();
    await send(page, "kokai-say", "9人からは、お店に 電話して ください。");
    await expect(page.getByTestId("kokai-mono-yoyaku")).toHaveAttribute("data-done", "true");
    // テストの 結果（「合格」だけでは、まちがいの ことを 聞かれる）
    await page.getByTestId("kokai-mono-kekka").click();
    await send(page, "kokai-say", "全部 合格です。");
    await hear(page, "まちがいは、ありませんでしたか");
    await shoot(page, "yoyaku-7-kekka", 300);
    await send(page, "kokai-say", "2つ 見つけて、直しました。");
    await expect(page.getByTestId("kokai-mono-kekka")).toHaveAttribute("data-done", "true");
    // はっきり 聞いた ときだけ OK
    await page.getByTestId("kokai-mono-ok").click();
    await send(page, "kokai-say", "どうですか。");
    await hear(page, "いい ページですね");
    await expect(page.getByTestId("kokai-next")).toHaveCount(0);
    await send(page, "kokai-say", "公開しても いいですか。");
    await hear(page, "8月 2日に お願いします");
    await page.getByTestId("kokai-next").click();

    await until(page, "kokai:yoyaku:kokai");
    await page.getByTestId("kokai-press").click();
    await expect(page.getByTestId("kokai-nagare")).toBeVisible();
    for (let i = 2; i <= 6; i += 1) {
      await page.getByTestId("kokai-next").click();
      await expect(page.getByTestId("kokai-nagare")).toHaveAttribute("data-at", String(i));
    }
    await shoot(page, "yoyaku-8-kokai", 400);
    await page.getByTestId("kokai-next").click();
    await until(page, "certificate:");
  });

  test("見せる: 9人の ことを 電話で 聞いた 学生（スマホの 縦）", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, "/stage/aoba-kokai?fast=1&from=s02-miseru", {
      asked: ["nani", "gamen", "itsu"],
      kata: "hitotsu",
      hitotsu: "アレルギー",
      kyunin: true,
    });
    await until(page, "kokai:yoyaku:miseru");
    await hear(page, "楽しみに");
    await page.getByTestId("kokai-mono-kekka").click();
    await send(page, "kokai-say", "まちがいが 2つ ありました。直しました。");
    await expect(page.getByTestId("kokai-mono-kekka")).toHaveAttribute("data-done", "true");
    await page.getByTestId("kokai-mono-yoyaku").click();
    await expect(page.getByTestId("test-form-memo")).toBeVisible();
    await page.getByTestId("test-form-submit").click();
    // もう 書いて あるので、言葉を 足す 所は 出ない
    await hear(page, "これなら、分かりますね");
    await expect(page.getByTestId("kokai-mono-yoyaku")).toHaveAttribute("data-done", "true");
    await shoot(page, "yoyaku-9-sumaho", 300);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(wide).toBeLessThanOrEqual(0);
    await page.getByTestId("kokai-mono-ok").click();
    await send(page, "kokai-say", "公開しても いいですか。");
    await hear(page, "8月 2日に お願いします");
    await page.getByTestId("kokai-next").click();
    await until(page, "kokai:yoyaku:kokai");
  });
});
