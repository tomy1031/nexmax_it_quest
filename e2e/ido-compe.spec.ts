import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { passWordPreview } from "./helpers";
import { playLines } from "./kiku-common";

/**
 * 自社開発：社内コンペ（docs/design/19_案件の構成.md §26）。
 * 1本目: ステージを 最初から 最後まで（キーが 無い 人の 道 = 書いて 発表する）。
 *   社長の 話を 聞いて 打つ → 山田さんの 例で 足りない 物に 気づく → 発表の 紙（「だれに」を 1回 まちがえる → 直す・値段の 理由）
 *   → 前に 立つ → 6つを 発表（はじめに ちがう 値段で 止まる。スライドが 変わる）→ 社長の 質問 4つ（3回 失敗 → 見本と つぎへ）
 *   → 採用 → 修了証。
 * 2本目: 企画シートが 空の 人（見本で 補う）。
 * 3本目: チームの 発表の 画面（企画シートの 保存から スライド・文を 見せる・時計・質問の 時間・ファイル）。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  line: { text: string } | null;
  verdict: { ok: boolean; text: string } | null;
  choice: { prompt: string; options: string[] } | null;
  panel: { id: string; mode?: string } | null;
  tip: string | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
  dream: unknown[] | null;
};
type StageJson = {
  sections: { beats: { t: string; prompt?: string; options?: { correct?: boolean }[] }[] }[];
};
const stage = JSON.parse(
  readFileSync(new URL("../content/stages/ido-compe.json", import.meta.url), "utf8"),
) as StageJson;
const correctOf = (prompt: string) =>
  stage.sections
    .flatMap((s) => s.beats)
    .find((b) => b.t === "choice" && b.prompt === prompt)!
    .options!.findIndex((o) => o.correct);

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: { play: () => Play } }).__quest.play());
const quest = (page: Page, fn: string, arg?: string) =>
  page.evaluate(
    ([f, a]) =>
      (window as unknown as { __quest: Record<string, (x?: string) => void> }).__quest[f!]?.(a),
    [fn, arg] as const,
  );

/** 「物語と 売り方」で 書いた 企画シート。 */
const PLAN = {
  placeId: "osaka-castle",
  teamName: "",
  spots: [
    { id: "tenshu", name: "天守閣", story: ["1931年、市民が 天守閣を 作りました。"], qr: null },
    { id: "sakura", name: "公園の 桜", story: ["春、たくさんの 人が 桜を 見ます。"], qr: null },
  ],
  reason: "人が 多いからです。",
  freeSpotId: "sakura",
  price: 500,
  shops: ["takoyaki", "kimono"],
  reward: "全部 回った 人に、桜の お菓子を あげます。",
};

async function seed(page: Page, extra: Record<string, unknown> = {}) {
  await page.goto("/");
  await page.evaluate((items) => {
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
    );
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
    for (const [k, v] of Object.entries(items)) localStorage.setItem(k, JSON.stringify(v));
  }, extra);
}

const shot = (page: Page, name: string) =>
  page.screenshot({ path: `${SHOTS}/ido-compe-${name}.png` });

/** 発表の 紙。 */
async function junbi(page: Page, own: boolean) {
  const panel = page.getByTestId("compe-junbi");
  await expect(panel).toHaveAttribute("data-mode", "who");
  await expect(page.getByTestId("compe-junbi-done")).toBeDisabled();
  await expect(page.getByTestId("compe-sampled")).toHaveCount(own ? 0 : 1);
  if (own) {
    await expect(page.getByTestId("compe-paper-story")).toContainText("たくさん");
    await page.getByTestId("compe-who-input").fill("子どもに 来て ほしくないです。");
    await page.getByTestId("compe-who-check").click();
    await expect(page.getByTestId("compe-who-miss")).toBeVisible();
    for (let i = 0; i < 3; i += 1) await page.getByTestId("compe-who-hint").click();
    await expect(page.getByTestId("compe-who-hints").locator("li")).toHaveCount(3);
    await shot(page, "1-who");
    await page.getByTestId("compe-who-input").fill("家族に 来て ほしいです。");
    await page.getByTestId("compe-who-check").click();
    await expect(panel).toHaveAttribute("data-mode", "reason");
    // 500円なのに「高いから」は 止まる
    await page.getByTestId("compe-reason-input").fill("高いからです。");
    await page.getByTestId("compe-reason-check").click();
    await expect(page.getByTestId("compe-reason-miss")).toContainText("500");
    await page.getByTestId("compe-reason-input").fill("たくさんの 人が 買えるからです。");
    await page.getByTestId("compe-reason-check").click();
  } else {
    // 3回 うまく いかない → 見本と つぎへ
    for (const id of ["compe-who", "compe-reason"]) {
      for (let i = 0; i < 3; i += 1) {
        await page.getByTestId(`${id}-input`).fill("大阪城です。");
        await page.getByTestId(`${id}-check`).click();
        await expect(page.getByTestId(`${id}-miss`)).toBeVisible();
      }
      await expect(page.getByTestId(`${id}-stuck`)).toBeVisible();
      if (id === "compe-who") await shot(page, "1b-stuck");
      await page.getByTestId(`${id}-skip`).click();
    }
  }
  await expect(panel).toHaveAttribute("data-mode", "read");
  await page.waitForTimeout(300);
  await shot(page, own ? "2-paper" : "2b-paper-sample");
  await page.getByTestId("compe-junbi-done").click();
}

async function answerTyped(page: Page, text: string) {
  await page.getByTestId("talk-typed-input").fill(text);
  await page.getByTestId("talk-typed-check").click();
  await page.waitForTimeout(250);
}

async function happyo(page: Page, own: boolean) {
  await page.getByTestId("talk-typed-start").click();
  await expect(page.getByTestId("talk-partner")).toContainText("はじめ");
  if (!own) {
    for (const x of [
      "大阪城の IDOを 発表します。",
      "歴史が 好きな 人に 来て ほしいです。",
      "天守閣の 物語です。1583年、豊臣秀吉が 城を 作り始めました。",
      "値段は 1,000円です。多くの 人が 買えるからです。",
      "写真の カードを あげます。",
      "以上です。",
    ])
      await answerTyped(page, x);
    return;
  }
  await answerTyped(page, "これから 大阪城の 企画を 発表します。");
  await answerTyped(page, "家族に 来て ほしいです。");
  await page.waitForTimeout(500);
  await shot(page, "4-story-slide");
  await answerTyped(page, "公園の 桜の 物語です。春、たくさんの 人が 桜を 見ます。");
  // ちがう 値段は 止まる
  await answerTyped(page, "値段は 1,500円です。お金が 多いからです。");
  await expect(page.getByTestId("talk-retry")).toBeVisible();
  await page.getByTestId("talk-hint").click();
  await expect(page.getByTestId("talk-panel")).toContainText("500");
  await page.waitForTimeout(400);
  await shot(page, "5-price-hint");
  await answerTyped(page, "500円です。たくさんの 人が 買えるからです。");
  await answerTyped(page, "全部 回った 人に、桜の お菓子を あげます。");
  await answerTyped(page, "以上です。ありがとう ございました。");
}

async function shitsumon(page: Page, own: boolean) {
  await page.getByTestId("talk-typed-start").click();
  await expect(page.getByTestId("talk-partner")).toContainText("だれ");
  await page.waitForTimeout(500);
  if (own) await shot(page, "7-question");
  await answerTyped(page, "日本人の 家族が 買います。");
  if (own) {
    await answerTyped(page, "人が 少ないからです。");
    await expect(page.getByTestId("talk-retry")).toBeVisible();
    await answerTyped(page, "長い 歴史が あるからです。");
    await answerTyped(page, "ポスターを 増やします。");
    // 練習で 聞かれた 質問が 本番に 出る（docs/design/24 §11）
    await expect(page.getByTestId("talk-partner")).toContainText("どこで");
    await shot(page, "7-question-doko");
    await answerTyped(page, "はい、本当です。");
    await expect(page.getByTestId("talk-retry")).toBeVisible();
    await answerTyped(page, "事実の カードで 調べました。");
  } else {
    await answerTyped(page, "有名な 場所だからです。");
    await answerTyped(page, "ポスターを 増やします。");
    for (let i = 0; i < 3; i += 1) await answerTyped(page, "分かりません。");
    await expect(page.getByTestId("talk-stuck")).toBeVisible();
    await page.getByTestId("talk-stuck-skip").click();
  }
}

async function runStage(page: Page, own: boolean) {
  const seen = new Set<string>();
  const panels: string[] = [];
  const waits: string[] = [];
  const wrong = new Set<string>();
  let tips = 0;
  const deadline = Date.now() + 9 * 60 * 1000;
  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.wordPreview) {
      await passWordPreview(page);
      await page.waitForTimeout(200);
      continue;
    }
    if (p.wordCheck) {
      await quest(page, "closeWords");
      await page.waitForTimeout(200);
      continue;
    }
    if (p.panel) {
      const key = `${p.panel.id}:${p.panel.mode ?? ""}`;
      if (panels.at(-1) !== key) {
        panels.push(key);
        await page.waitForTimeout(500);
        if (key === "ido-happyo:happyo") {
          await page.waitForTimeout(1200);
          await shot(page, "3-start");
        }
        if (key === "listening-lines:shacho-compe")
          await playLines(page, "shacho-compe", (n) =>
            own ? shot(page, `kiku-${n}`) : Promise.resolve(),
          );
        else if (key === "ido-happyo:junbi") await junbi(page, own);
        else if (key === "ido-happyo:happyo") await happyo(page, own);
        else if (key === "ido-happyo:shitsumon") await shitsumon(page, own);
      }
      if (p.panel.id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await page.waitForTimeout(500);
        await shot(page, "9-certificate");
        return { panels, waits, tips };
      }
      const done = page.getByTestId("talk-next");
      if (await done.isVisible().catch(() => false)) await done.click();
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      tips += 1;
      await page.waitForTimeout(300);
      await shot(page, "6-tip");
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      if (!wrong.has(key)) {
        wrong.add(key);
        await shot(page, "0-choice");
        await page.getByTestId(`choice-${correctOf(key) === 0 ? 1 : 0}`).click();
        await page.waitForTimeout(400);
        expect((await play(page)).verdict?.ok).toBe(false);
      } else {
        await page.getByTestId(`choice-${correctOf(key)}`).click();
        await page.waitForTimeout(300);
      }
      continue;
    }
    if (p.dream) {
      await page.waitForTimeout(400);
      if (!seen.has("dream2")) await shot(page, seen.has("dream1") ? "0-dream2" : "0-dream1");
      seen.add(seen.has("dream1") ? "dream2" : "dream1");
      await quest(page, "advance");
      await page.waitForTimeout(150);
      continue;
    }
    if (p.verdict || p.line) {
      const text = p.line?.text ?? "";
      for (const [mark, name] of [
        ["楽しみです", "s2-audience"],
        ["大きな 拍手", "6-clap"],
        ["おめでとう", "8-saiyo-clap"],
        ["いい 提案", "s3-start"],
      ] as const)
        if (text.includes(mark) && !seen.has(name)) {
          seen.add(name);
          await page.waitForTimeout(1500);
          await shot(page, name);
        }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (!seen.has(w)) {
        seen.add(w);
        waits.push(w);
        await page.waitForTimeout(1200);
        await shot(page, `wait-${w.replace(":", "-")}`);
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    if (p.sectionId === "s04-shitsumon" && panels.includes("ido-happyo:shitsumon")) {
      if (!seen.has("saiyo")) {
        seen.add("saiyo");
        await page.waitForTimeout(900);
        await shot(page, "8-saiyo");
      }
    }
    await page.waitForTimeout(100);
  }
  throw new Error("時間切れ");
}

for (const own of [true, false])
  test(
    own
      ? "社内コンペを 最初から 最後まで 通す（自分の 企画シート・キーが 無い 人の 道）"
      : "企画シートが 空の 人も、見本で 補って 最後まで 進める",
    async ({ page }) => {
      test.setTimeout(10 * 60 * 1000);
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await seed(
        page,
        own ? { "nexmax-it-quest:ido-plan": { state: { plan: PLAN }, version: 1 } } : {},
      );
      await page.goto("/stage/ido-compe?fast=1");
      await page.waitForFunction(() =>
        Boolean((window as unknown as { __quest?: unknown }).__quest),
      );
      const r = await runStage(page, own);
      expect(r.panels).toEqual([
        "listening-lines:shacho-compe",
        "ido-happyo:junbi",
        "ido-happyo:happyo",
        "ido-happyo:shitsumon",
        "certificate:",
      ]);
      expect(r.waits).toEqual(["click:hendy", "click:happyo-stand"]);
      expect(r.tips).toBe(1);
      const saved = await page.evaluate(() => ({
        game: localStorage.getItem("nexmax-it-quest:game") ?? "",
        plan: localStorage.getItem("nexmax-it-quest:ido-plan") ?? "",
      }));
      expect(JSON.parse(saved.game).state.stages["ido-compe"].cleared).toBe(true);
      const plan = JSON.parse(saved.plan).state.plan;
      if (own) {
        // 前の ステージで 書いた 物は そのまま。足りない 2つだけ 増える
        expect(plan).toEqual({
          ...PLAN,
          who: "家族に 来て ほしいです。",
          priceReason: "たくさんの 人が 買えるからです。",
        });
      } else expect(plan.spots.length).toBeGreaterThan(0);
      expect(errors).toEqual([]);
    },
  );

test("チームの 発表の 画面: 企画シートから スライドが できる", async ({ page }) => {
  test.setTimeout(3 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await seed(page);
  await page.goto("/stages?view=area");
  await page.getByTestId("area-tab-ido").click();
  await page.getByTestId("stage-tab-ido-compe").click();
  await page.getByTestId("ido-happyo-open").click();
  await expect(page.getByTestId("team-happyo-none")).toBeVisible();
  await expect(page.getByTestId("team-happyo-start")).toHaveCount(0);

  const team = {
    ...PLAN,
    placeId: "phnom-penh",
    teamName: "チームA",
    spots: [
      { id: "team-1", name: "中央市場", story: ["毎朝、人が 市場で 買い物を します。"], qr: null },
      { id: "team-2", name: "川の 公園", story: ["夕方、家族が 公園を 歩きます。"], qr: null },
      { id: "team-3", name: "王宮", story: ["今、王さまが 住んで います。"], qr: null },
    ],
    freeSpotId: "team-1",
    shops: ["eat:屋台", "stay:川の ホテル"],
  };
  const load = (body: unknown) =>
    page.getByTestId("team-happyo-file").setInputFiles({
      name: "ido-phnom-penh.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(body)),
    });
  await load({});
  await expect(page.getByTestId("team-happyo-bad")).toBeVisible();
  await load({ kind: "nexmax-ido-plan", version: 1, savedAt: "2027-06-09T00:00:00Z", plan: team });
  await page.getByTestId("team-happyo-who").fill("日本人の 観光客に 来て ほしいです。");
  await page.getByTestId("team-happyo-priceReason").fill("学生も 買えるからです。");
  await shot(page, "team-1-start");
  await page.getByTestId("team-happyo-start").click();

  const slides = page.getByTestId("team-slides");
  const ids = ["open", "who", "map", "spot:team-1", "spot:team-2", "spot:team-3"];
  ids.push("free", "price", "shop", "reward", "close");
  for (const [i, id] of ids.entries()) {
    await expect(slides).toHaveAttribute("data-slide", id);
    // 言う 文は はじめは 見えない
    await expect(page.getByTestId("team-slide-text")).toHaveAttribute("data-shown", "0");
    if (["who", "spot:team-1", "shop"].includes(id)) {
      await page.getByTestId("team-text-toggle").click();
      await expect(page.getByTestId("team-slide-text")).toHaveAttribute("data-shown", "1");
    }
    await page.waitForTimeout(200);
    await shot(page, `team-2-${String(i).padStart(2, "0")}-${id.replace(":", "-")}`);
    if (i % 2) await page.getByTestId("team-slide-next").click();
    else await page.keyboard.press("ArrowRight");
  }
  await expect(page.getByTestId("team-questions")).toBeVisible();
  await expect(page.getByTestId("team-slide-next")).toBeDisabled();
  await page.getByTestId("team-clock-toggle").click();
  await expect(page.getByTestId("team-clock")).toContainText("2:5");
  await shot(page, "team-3-questions");
  await page.getByTestId("team-slides-end").click();

  // 発表の カード（自分が 言う 文）も 同じ 企画シートを 使う
  await page.goto("/happyo");
  await page.getByTestId("happyo-part-shop").click();
  await expect(page.getByTestId("happyo-line")).toContainText("屋台");
  await expect(page.getByTestId("happyo-line")).not.toContainText("eat");
  expect(errors).toEqual([]);
});
