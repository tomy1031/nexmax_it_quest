import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { passListening, passManga, passWordPreview, tapMic } from "./helpers";

/**
 * SES「社員食堂」（docs/design/19_案件の構成.md §2）を 最初から 最後まで 通す。
 * 30階の 自分の 席（12:00。1回目は わざと ロックしないで ドア → 自分で ロック → ドア → エレベーターで 32階へ）→
 * 社員食堂（大きな 窓 → 豆知識 → トレー → 見本 → タッチの 機械で 日替わり定食 → 料理を もらう → 前の 人の アプリ →
 * レジで 入館証を タッチ → 窓の 前の 席）→ いただきます → 森さんと 声の 会話（どこから）→
 * となりの テーブルの 人の 質問（1回目は わざと くわしく 話す）→ 声の 会話（食べ物）→ ごちそうさまでした → トレーを 返す → 修了証。
 * 1本目は 声の 会話（__fakeLive の にせの 相手）・画質 ふつう。2本目は キーが 無い 人の 道（書いて 伝える）・画質「軽い」。
 * 食堂の 全体と、レジの タッチの 写真を 残す。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  scene: string | null;
  line: { text: string } | null;
  verdict: { ok: boolean; text: string } | null;
  choice: { prompt: string; options: string[] } | null;
  panel: { id: string; mode?: string } | null;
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

const ANSWERS: Record<string, string[]> = {
  "shokudo-doko": ["カンボジアから来ました。"],
  "shokudo-tabemono": ["おいしいです。からあげが好きです。"],
};
const WRITE: Record<string, { miss: string; ok: string }> = {
  "shokudo-doko": { miss: "ソクです。", ok: "カンボジアから 来ました。" },
  "shokudo-tabemono": { miss: "はい。", ok: "おいしいです。からあげが 好きです。" },
};
const PROMPT = "となりの テーブルの 人に 聞かれました。どう しますか。";
const RIGHT = "『すみません。仕事の 話は ここでは できません』と 言う";

async function setup(
  page: Page,
  opts: { voice: boolean; quality: "low" | "normal"; from?: string },
) {
  await page.addInitScript(() => {
    window.__fakeProgress = { rows: [] } as never;
  });
  await page.goto("/");
  await page.evaluate((quality) => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    g.state.stages = {
      skillsheet: { cleared: true, clearedAt: "2026-05-20T12:00:00.000Z" },
      hajimete: { cleared: true, clearedAt: "2026-06-01T12:00:00.000Z" },
    };
    g.state.inventory = ["nyukansho"];
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  }, opts.quality);
  await page.goto(`/stage/shokudo?fast=1${opts.from ? `&from=${opts.from}` : ""}`);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  if (opts.voice)
    await page.evaluate(() => {
      (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: [], reply: "はい" };
    });
}

async function runStage(page: Page, voice: boolean) {
  const tag = voice ? "shokudo" : "shokudo-write";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, { voice, quality: voice ? "normal" : "low" });

  const seen = new Set<string>();
  const panels: string[] = [];
  const tips: string[] = [];
  const verdicts: string[] = [];
  let wrongChoice = false;
  // CI は 手元より 2〜3倍 おそい（画質 ふつうで 10分を こえた ことが ある）
  const deadline = Date.now() + 20 * 60 * 1000;

  const shot = async (name: string, wait = 1500) => {
    if (seen.has(name)) return;
    seen.add(name);
    await page.waitForTimeout(wait);
    await page.screenshot({ path: `${SHOTS}/${tag}-${name}.png` });
  };

  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      await shot(`preview-${p.sectionId}`, 300);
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
      if (p.panel.id === "manga") {
        await passManga(page, p.panel.mode!);
        continue;
      }
      await page.waitForTimeout(500);
      if (p.panel.id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/${tag}-zz-certificate.png` });
        expect(panels).toEqual([
          "manga:sekkeisho",
          "food-menu:shokudo",
          "food-serve:",
          "talk:shokudo-doko",
          "talk:shokudo-tabemono",
          "certificate:",
        ]);
        expect(tips).toEqual(["shainshokudo"]);
        expect(verdicts).toEqual([
          "ng:不正解。画面が 開いた ままです。先に ロックしましょう。",
          "ok:正解。自分で ロックできました。",
          "ng:不正解。ここには、ほかの 会社の 人も います。",
          "ok:正解。仕事の 中身は、ここで 話しません。",
        ]);
        const game = await page.evaluate(() =>
          JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}"),
        );
        // 日替わり定食が 食べ物ずかんに 入る。入館証は 持った まま（次の「カードが ない！」の 前）
        expect(game.state.foods).toContain("higawari");
        expect(game.state.inventory).toContain("nyukansho");
        expect(game.state.stages.shokudo.cleared).toBe(true);
        // 先生の 画面へ: 行動の 判断（くわしく 話す → 話さない）と、書いた 文
        const sent = (await page.evaluate(() => window.__fakeProgress?.answers ?? [])) as {
          item_id: string;
          answer: string;
          result: string;
        }[];
        expect(sent.filter((r) => r.item_id.startsWith("choice:")).map((r) => r.result)).toEqual([
          "ng",
          "ok",
        ]);
        if (!voice) {
          const w = sent.filter((r) => r.item_id.startsWith("talkwrite:"));
          expect(w.map((r) => `${r.item_id}:${r.result}`)).toEqual([
            "talkwrite:shokudo-doko:text:ng",
            "talkwrite:shokudo-doko:text:ok",
            "talkwrite:shokudo-tabemono:text:ng",
            "talkwrite:shokudo-tabemono:text:ok",
          ]);
          expect(w.at(-1)?.answer).toContain("からあげ");
        }
        expect(errors).toEqual([]);
        return;
      }
      if (p.panel.id === "food-menu") {
        await expect(page.getByTestId("food-menu")).toBeVisible();
        // 3つの 料理が、会社の 食堂の ねだんで 出る
        await expect(page.locator('[data-menu="shokudo"] [data-testid^="food-item-"]')).toHaveCount(
          3,
        );
        await expect(page.getByTestId("food-item-higawari")).toContainText("500");
        await expect(page.getByTestId("food-item-curry")).toContainText("400");
        await page.screenshot({ path: `${SHOTS}/${tag}-food-menu.png` });
        await page.getByTestId("food-item-higawari").click();
        await expect(page.getByTestId("food-name")).toContainText("定食");
        await page.screenshot({ path: `${SHOTS}/${tag}-food-card.png` });
        await page.getByTestId("food-choose").click();
        await page.waitForTimeout(300);
        continue;
      }
      if (p.panel.id === "food-serve") {
        await expect(page.getByTestId("food-serve")).toHaveAttribute("data-food", "higawari");
        await expect(page.getByTestId("food-serve")).toContainText("500");
        await page.screenshot({ path: `${SHOTS}/${tag}-food-serve.png` });
        await page.getByTestId("food-serve-next").click();
        await page.waitForTimeout(300);
        continue;
      }
      if (p.panel.id !== "talk") throw new Error(`知らない 画面: ${key}`);
      const mode = p.panel.mode ?? "";
      if (!voice) {
        // キーが 無い 人: 書いて 伝える。1回目は 足りない 文 → 直す
        await expect(page.getByTestId("talk-write")).toBeVisible();
        await page.getByTestId("talk-write-input").fill(WRITE[mode]!.miss);
        await page.getByTestId("talk-write-check").click();
        await expect(page.getByTestId("talk-write-retry")).toBeVisible();
        await page.getByTestId("talk-write-input").fill(WRITE[mode]!.ok);
        await page.getByTestId("talk-write-check").click();
        await expect(page.getByTestId("talk-write-ok")).toBeVisible();
        await page.screenshot({ path: `${SHOTS}/${tag}-talk-${mode}-ok.png` });
        await page.getByTestId("talk-write-next").click();
        await page.waitForTimeout(300);
        continue;
      }
      await page.evaluate((a) => {
        (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: a, reply: "はい" };
      }, ANSWERS[mode] ?? []);
      await page.getByTestId("talk-start").click();
      for (let i = 0; i < 40; i += 1) {
        await page.waitForTimeout(500);
        if (await page.getByTestId("talk-next").isVisible()) break;
        const mic = page.getByTestId("talk-mic");
        const ready =
          (await mic.isVisible()) && (await mic.isEnabled({ timeout: 1000 }).catch(() => false));
        if (ready) {
          await tapMic(mic);
          await page.waitForTimeout(300);
          await tapMic(mic);
          await page.waitForTimeout(900);
        }
      }
      await page.screenshot({ path: `${SHOTS}/${tag}-talk-${mode}-done.png` });
      await page.getByTestId("talk-next").click();
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      if (tips.at(-1) !== p.tip) tips.push(p.tip);
      await shot(`tip-${p.tip}`, 250);
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      expect(p.choice.prompt).toBe(PROMPT);
      const right = p.choice.options.indexOf(RIGHT);
      expect(right).toBeGreaterThanOrEqual(0);
      if (!wrongChoice) {
        wrongChoice = true;
        await shot("choice-neighbor", 2500);
        await page.getByTestId(`choice-${right === 0 ? 1 : 0}`).click();
        // 判定の 前の 間（1.8秒）に、自分の ふきだしと まわりの「！」を 撮る
        await shot("overhear-bubble", 1000);
      } else {
        await page.getByTestId(`choice-${right}`).click();
      }
      await page.waitForTimeout(300);
      continue;
    }
    if (p.verdict) {
      const v = `${p.verdict.ok ? "ok" : "ng"}:${p.verdict.text}`;
      if (verdicts.at(-1) !== v) verdicts.push(v);
      // 言いすぎた とき: まわりの 人が こちらを 見る
      if (v.includes("ほかの 会社の 人")) await shot("overhear", 400);
      if (v.includes("ロックできました")) await shot("my-lock", 300);
      await quest(page, "advance");
      await page.waitForTimeout(150);
      continue;
    }
    if (p.line) {
      const text = p.line.text;
      if (text.includes("%")) await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (!seen.has(`sec-${p.sectionId}`)) await shot(`sec-${p.sectionId}`);
      for (const [mark, name] of [
        ["昼休みです", "clock-12"],
        ["使い方を 話しますね", "to-32"],
        ["大きい 窓", "window"],
        ["ほかの 会社の 人も 使います", "shokudo-all"],
        ["見本を 見て", "sample-case"],
        ["はい、どうぞ", "counter"],
        ["私たちが 作って", "app-phone"],
        ["給料から", "register-touch"],
        ["窓の 近くの 席", "to-seat"],
        ["ここ、いいですか", "mori"],
        ["何を 作って いますか", "neighbor"],
        ["日本の 食堂の 決まり", "tray-back"],
      ] as const)
        if (text.includes(mark)) await shot(name, name === "window" ? 3500 : 1500);
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      await shot(`wait-${w.replace(":", "-")}`, 2500);
      if (w === "click:my-pc" && !seen.has("door-first")) {
        // 1回目は わざと ロックしないで ドアを 押す
        seen.add("door-first");
        await quest(page, "emit", "click:door");
      } else {
        await quest(page, "emit", w);
      }
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
}

test("SES 社員食堂を 声の 会話で 通す（画質 ふつう）", async ({ page }) => {
  test.setTimeout(22 * 60 * 1000);
  await runStage(page, true);
});

test("SES 社員食堂を キーが 無い 人の 道（書いて 伝える）で 通す（画質 軽い）", async ({
  page,
}) => {
  test.setTimeout(22 * 60 * 1000);
  await runStage(page, false);
});

test("SES 社員食堂を 場面3から 始めても、席で 続きが できる（料理は 日替わり定食）", async ({
  page,
}) => {
  test.setTimeout(5 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page, { voice: false, quality: "low", from: "s03-zatsudan" });
  // 部屋の 読みこみ・ことばの 画面・セリフまで 全部で、CI では 60秒を こえる ことが ある
  const deadline = Date.now() + 150 * 1000;
  let p = await play(page);
  while (Date.now() < deadline) {
    p = await play(page);
    if (p.wordPreview) {
      await passWordPreview(page);
      await page.waitForTimeout(200);
      continue;
    }
    if (p.line && p.sectionId === "s03-zatsudan") break;
    await page.waitForTimeout(200);
  }
  expect(p.scene).toBe("neon-shokudo");
  expect(p.line?.text).toContain("いただきます");
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${SHOTS}/shokudo-from-s03.png` });
  expect(errors).toEqual([]);
});
