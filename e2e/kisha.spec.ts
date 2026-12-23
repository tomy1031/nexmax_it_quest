import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { sort } from "./marine-common";
import { STEP_TIMEOUT, passListening, passWordPreview } from "./helpers";

/**
 * SES「帰社日」（docs/design/19_案件の構成.md §14）を 最初から 最後まで 通す。キーが 無い 人の 道（書いて 答える）。
 * 事務所に 戻る → エレベーターの 前で 松井社長に 短く 言えない → ヘンディさんに あいさつ → 同期の 田中さんの 質問（1回目は わざと「くわしく 全部 話す」）→
 * 会議室Aで ヘンディさんの 手本を 聞いて 順番の カードに 分ける → 報告（1文）→ りささんの 2つの 質問に 書いて 答える（1回目は 足りない）→
 * スキルシートに 行が 1つ 増える（一言を 書く）→ ふりかえり（7まいを 分ける → 理由の 1文。1回目は から・ので が 無い）→ 修了証。
 * 答えの 記録（先生の 画面）と、保存された 増えた 行も 確かめる。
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

const PROMPT = "田中さんに、どう 答えますか。";
const WRONG = "くわしく 全部 話す";
const RIGHT = "「お客さまの 仕事なので、話せません。」";
const CARDS = ["keshiki", "shokudo", "shiyosho", "shiryo", "nyukansho", "shashin", "kiku"];

type Ans = { item_id: string; answer: string; result: string };

async function setup(page: Page, from?: string) {
  // 部屋を 最初に 描く 間（CI の 遅い 描画）は、押す 操作が 20秒を こえて 待つ ことが ある
  page.setDefaultTimeout(STEP_TIMEOUT);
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
    g.state.stages = {
      skillsheet: { cleared: true, clearedAt: "2026-05-20T12:00:00.000Z" },
      hajimete: { cleared: true, clearedAt: "2026-06-01T12:00:00.000Z" },
      shiyosho: { cleared: true, clearedAt: "2026-06-02T12:00:00.000Z" },
      shokudo: { cleared: true, clearedAt: "2026-07-05T12:00:00.000Z" },
      card: { cleared: true, clearedAt: "2026-07-06T12:00:00.000Z" },
    };
    g.state.inventory = ["nyukansho"];
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });
  await page.goto(`/stage/kisha?fast=1${from ? `&from=${from}` : ""}`);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
}

async function writeReport(page: Page, shot: (n: string, w?: number) => Promise<void>) {
  await page.getByTestId("wrap-choose-one").click();
  await page.getByTestId("wrap-one-input").fill("ネオンモールで ポイントの 計算を 作りました。");
  await page.getByTestId("wrap-send").click();
  await expect(page.getByTestId("wrap-verdict")).toHaveAttribute("data-ok", "true");
  await shot("report", 300);
  await page.getByTestId("wrap-next").click();
}

async function answerRisa(
  page: Page,
  mode: string,
  ng: string,
  ok: string,
  shot: (n: string, w?: number) => Promise<void>,
) {
  // キーが 無い: 「書いて 答える」で 答える
  await expect(page.getByTestId("talk-typed-start")).toBeVisible();
  await shot(`${mode}-start`, 400);
  await page.getByTestId("talk-typed-start").click();
  await expect(page.getByTestId("talk-typed-input")).toBeVisible();
  await page.getByTestId("talk-typed-input").fill(ng);
  await page.getByTestId("talk-typed-check").click();
  await expect(page.getByTestId("talk-retry")).toBeVisible();
  await shot(`${mode}-retry`, 300);
  await page.getByTestId("talk-typed-input").fill(ok);
  await page.getByTestId("talk-typed-check").click();
  await expect(page.getByTestId("talk-done")).toBeVisible();
  await shot(`${mode}-done`, 300);
  await page.getByTestId("talk-next").click();
}

async function addLine(page: Page, shot: (n: string, w?: number) => Promise<void>) {
  await expect(page.getByTestId("skillsheet")).toHaveAttribute("data-mode", "genba");
  const line = page.getByTestId("sheet-genba-neon-point");
  await expect(line).toBeVisible();
  await expect(line).toHaveAttribute("data-fresh", "1");
  await expect(line).toContainText("ポイントの 計算");
  await shot("sheet-added", 1200);
  await page.getByTestId("sheet-genba-input").fill("仕様書を よく 読みました");
  await expect(page.getByTestId("sheet-genba-note-neon-point")).toContainText("仕様書");
  await shot("sheet-note", 300);
  await page.getByTestId("sheet-genba-done").click();
}

async function sortCards(page: Page, shot: (n: string, w?: number) => Promise<void>) {
  const panel = page.getByTestId("furikaeri");
  await expect(panel).toHaveAttribute("data-step", "sort");
  await shot("sort-start", 1200);
  for (const [i, c] of CARDS.entries())
    await page.getByTestId(`furikaeri-put-${c}-${i % 2 === 0 ? "good" : "care"}`).click();
  await expect(page.getByTestId("furikaeri-in-kiku")).toBeVisible();
  await shot("sort-done", 1500);
  await page.getByTestId("furikaeri-next").click();
  await expect(panel).toHaveAttribute("data-step", "reason");
  await page.getByTestId("furikaeri-pick-shokudo").click();
  // 1回目: から・ので が 無い
  await page.getByTestId("furikaeri-input").fill("食堂が 安くて おいしかったです。");
  await page.getByTestId("furikaeri-check").click();
  await expect(page.getByTestId("furikaeri-verdict")).toHaveAttribute("data-ok", "0");
  await shot("reason-ng", 300);
  await page.getByTestId("furikaeri-input").fill("食堂が 安くて おいしかった から です。");
  await page.getByTestId("furikaeri-check").click();
  await expect(page.getByTestId("furikaeri-verdict")).toHaveAttribute("data-ok", "1");
  await expect(panel).toHaveAttribute("data-step", "done");
  await shot("reason-ok", 300);
  await page.getByTestId("furikaeri-done").click();
}

test("SES 帰社日を キーが 無い 人の 道（書いて 答える）で 通す", async ({ page }) => {
  test.setTimeout(12 * 60 * 1000);
  const tag = "kisha";
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page);

  const seen = new Set<string>();
  const panels: string[] = [];
  const verdicts: string[] = [];
  let wrongChoice = false;
  const deadline = Date.now() + 10 * 60 * 1000;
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
      panels.push(`listening-lines:${p.panel.mode}`);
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
        await page.screenshot({ path: `${SHOTS}/${tag}-zz-certificate.png` });
        expect(panels).toEqual([
          "talk:kisha-ev",
          "listening-lines:houkoku-tehon",
          "marine:houkoku-junban",
          "wrap-report:kisha-day",
          "talk:kisha-komatta",
          "talk:kisha-sodan",
          "skillsheet:genba:neon-point",
          "listening-lines:kisha-shacho",
          "furikaeri:ses",
          "certificate:",
        ]);
        expect(verdicts).toEqual([
          "ng:不正解。お客さまの 仕事は、会社の 中でも 秘密です。",
          "ok:正解。お客さまの 秘密は、会社の 中でも 話しません。",
        ]);
        const game = await page.evaluate(() =>
          JSON.parse(localStorage.getItem("nexmax-it-quest:game") ?? "{}"),
        );
        expect(game.state.stages.kisha.cleared).toBe(true);
        const sheet = await page.evaluate(() =>
          JSON.parse(localStorage.getItem("nexmax-it-quest:skillsheet") ?? "{}"),
        );
        expect(sheet.state.sheet.genba).toEqual([
          { id: "neon-point", note: "仕様書を よく 読みました" },
        ]);
        // 先生の 画面へ: 秘密の 判断・報告・りささんへの 答え・一言・分け方・理由
        const sent = (await page.evaluate(() => window.__fakeProgress?.answers ?? [])) as Ans[];
        expect(sent.filter((r) => r.item_id.startsWith("choice:")).map((r) => r.result)).toEqual([
          "ng",
          "ok",
        ]);
        const ids = sent.map((r) => `${r.item_id}:${r.result}`);
        expect(ids).toContain("wrap:kisha-day:one:ok");
        for (const id of ["kisha-komatta", "kisha-sodan"]) {
          const rows = sent.filter((r) => r.item_id.startsWith(`talk:${id}:`));
          expect(rows.map((r) => r.result)).toEqual(["ng", "ok"]);
        }
        expect(ids.some((x) => x.includes("sheet:genba-note:neon-point"))).toBe(true);
        expect(ids.some((x) => x.includes("furikaeri:ses:sort"))).toBe(true);
        expect(ids.filter((x) => x.startsWith("furikaeri:ses:reason"))).toEqual([
          "furikaeri:ses:reason:ng",
          "furikaeri:ses:reason:ok",
        ]);
        expect(errors).toEqual([]);
        return;
      }
      if (p.panel.id === "talk" && p.panel.mode === "kisha-ev") {
        // エレベーターの 前の 松井社長（判定なし。何を 書いても 進む）
        await expect(page.getByTestId("talk-write")).toBeVisible();
        await shot("ev-talk", 400);
        await page.getByTestId("talk-write-input").fill("えっと、たくさん あります。");
        await page.getByTestId("talk-write-check").click();
        await expect(page.getByTestId("talk-write-ok")).toBeVisible();
        await page.getByTestId("talk-write-next").click();
      } else if (p.panel.id === "marine")
        await sort(page, "houkoku-junban", "junban", { bug: "ketsuron" }, `${SHOTS}/${tag}-junban`);
      else if (p.panel.id === "wrap-report") await writeReport(page, shot);
      else if (p.panel.id === "talk" && p.panel.mode === "kisha-komatta")
        await answerRisa(page, "komatta", "はい。", "資料が 多くて、大変でした。", shot);
      else if (p.panel.id === "talk" && p.panel.mode === "kisha-sodan")
        await answerRisa(
          page,
          "sodan",
          "相談しました。",
          "仕様書に 書いて いない ことを 相談しました。",
          shot,
        );
      else if (p.panel.id === "skillsheet") await addLine(page, shot);
      else if (p.panel.id === "furikaeri") await sortCards(page, shot);
      else throw new Error(`知らない 画面: ${key}`);
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      expect(p.choice.prompt).toBe(PROMPT);
      const right = p.choice.options.indexOf(RIGHT);
      const wrong = p.choice.options.indexOf(WRONG);
      expect(right).toBeGreaterThanOrEqual(0);
      expect(wrong).toBeGreaterThanOrEqual(0);
      if (!wrongChoice) {
        wrongChoice = true;
        await shot("choice", 1200);
        await page.getByTestId(`choice-${wrong}`).click();
      } else {
        await page.getByTestId(`choice-${right}`).click();
      }
      await page.waitForTimeout(300);
      continue;
    }
    if (p.verdict) {
      const v = `${p.verdict.ok ? "ok" : "ng"}:${p.verdict.text}`;
      if (verdicts.at(-1) !== v) verdicts.push(v);
      await quest(page, "advance");
      await page.waitForTimeout(150);
      continue;
    }
    if (p.line) {
      const text = p.line.text;
      if (!seen.has(`sec-${p.sectionId}`)) await shot(`sec-${p.sectionId}`);
      for (const [mark, name] of [
        ["今から 出かけます", "ev-shacho"],
        ["エレベーターが 来ました", "ev-open"],
        ["いちばん 大事な", "ev-after"],
        ["おかえりなさい", "okaeri"],
        ["どんな 物？", "douki"],
        ["1つ 増えましたね", "risa-fueta"],
        ["ビデオが 来て", "risa-next"],
      ] as const)
        if (text.includes(mark)) await shot(name, 1500);
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      await shot(`wait-${p.waitingFor.replace(":", "-")}`, 2000);
      await quest(page, "emit", p.waitingFor);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
});
