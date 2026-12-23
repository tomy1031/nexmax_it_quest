import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { passListening, passWordPreview } from "./helpers";
import { komaruSort, komaruTyped } from "./komaru-common";

/**
 * 自社開発：物語と 売り方（docs/design/19_案件の構成.md §25）。
 * 1本目: ステージを 最初から 最後まで（キーが 無い 人の 道。物語の 判定は 決まりだけ）。
 *   現地調査で 選んだ 5つが 企画シートに 出る → 最初の 物語（「いつ」が 無い → ヒント 3段 → 直す）→ 残りの 物語
 *   → 無料の 1本 → 値段（選ぶと 買う 人の 数が 変わる）→ 読む 確認（わざと まちがえる）→ 店 → ごほうび（短すぎ → 直す）
 *   → 自分の スマホの 画面に 自分の 物語
 *   → 金曜の 発表の 練習（どこで 調べたか 聞かれる → 2つに 分ける → もう 1回。docs/design/24 §11）→ 修了証。
 * 2本目: チームの モード（プノンペン）。ステージ選択の 札から 開く → スポットを 足して 書く → 保存 → 読み直す
 *   → ファイルに 書き出す → 端末を 空に して 読みこむ。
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
  readFileSync(new URL("../content/stages/ido-kikaku.json", import.meta.url), "utf8"),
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

/** 現地調査で 選んだ 5つ（ido-chosa の 保存の 形）。 */
const PICKED = [
  { id: "otemon", name: "大手門" },
  { id: "takoishi", name: "蛸石" },
  { id: "sakura", name: "公園の 桜" },
  { id: "tamon", name: "多聞櫓と 千貫櫓" },
  { id: "tenshu", name: "天守閣" },
];

/** 学生が 書く 物語（いつ・だれが・何を。大阪城の 文は docs/research/大阪城.md の 確かめた 事実）。 */
const STORIES: Record<string, string> = {
  otemon: "1628年、徳川幕府が 城を 作り直しました。",
  takoishi: "1624年、池田忠雄が 石垣を 作りました。",
  sakura: "春、たくさんの 人が 桜を 見ます。",
  tamon: "徳川の 時代に、人が この 建物を 作りました。",
  tenshu: "1931年、市民が 寄付で 天守閣を 作りました。",
};

async function seed(page: Page, plan: boolean) {
  await page.goto("/");
  await page.evaluate(
    ([picked, withPlan]) => {
      localStorage.setItem(
        "nexmax-it-quest:settings",
        JSON.stringify({ state: { sound: false, furigana: true, quality: "low" }, version: 1 }),
      );
      const raw = localStorage.getItem("nexmax-it-quest:game");
      const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
      g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
      localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
      if (withPlan) {
        const spots = (picked as { id: string; name: string }[]).map((p, i) => ({
          ...p,
          story: [],
          qr: { x: i, z: i },
        }));
        localStorage.setItem(
          "nexmax-it-quest:ido-plan",
          JSON.stringify({
            state: {
              plan: {
                placeId: "osaka-castle",
                teamName: "",
                spots,
                reason: "天守閣が 見たい 人が 多いからです。",
                freeSpotId: "",
                price: 0,
                shops: [],
                reward: "",
              },
            },
            version: 1,
          }),
        );
      }
    },
    [PICKED, plan] as const,
  );
}

async function writeStory(page: Page, id: string) {
  await page.getByTestId(`plan-spot-${id}`).click();
  await expect(page.getByTestId("plan-editor")).toHaveAttribute("data-spot", id);
  await page.getByTestId("plan-line-0").fill(STORIES[id]!);
  await page.getByTestId("plan-check").click();
  await expect(page.getByTestId("plan-story-ok")).toBeVisible();
  await expect(page.getByTestId(`plan-spot-${id}`)).toHaveAttribute("data-ok", "1");
}

/** 企画シート（mode ごと）。 */
async function planPanel(page: Page, mode: string) {
  const sheet = page.getByTestId("ido-plan");
  await expect(sheet).toHaveAttribute("data-mode", mode);
  await expect(page.getByTestId("plan-done")).toBeDisabled();
  if (mode === "story1") {
    // 最初の スポットだけ（現地調査で 選んだ 順の 1つ目）
    await expect(page.getByTestId("plan-spots").locator("[data-testid^=plan-spot-]")).toHaveCount(
      1,
    );
    await expect(page.getByTestId("plan-editor")).toHaveAttribute("data-spot", "otemon");
    // 事実の カード（確かめた 事実だけ）と 型
    await expect(page.getByTestId("plan-facts")).toContainText("1628");
    await expect(page.getByTestId("plan-form")).toContainText("1583");
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/ido-kikaku-plan-1-story1.png` });
    // 「いつ」が 無い → 足りない 物を 1つだけ（直した 文は 出さない）
    await page.getByTestId("plan-line-0").fill("徳川幕府が 城を 作り直しました。");
    await page.getByTestId("plan-check").click();
    await expect(page.getByTestId("plan-verdict")).toHaveAttribute("data-miss", "itsu");
    await expect(page.getByTestId("plan-line-0")).toHaveValue("徳川幕府が 城を 作り直しました。");
    for (let i = 0; i < 3; i += 1) await page.getByTestId("plan-story-hint").click();
    await expect(page.getByTestId("plan-story-hints").locator("li")).toHaveCount(3);
    await expect(page.getByTestId("plan-story-hint")).toBeDisabled();
    // 30字を こえる 文は 字の 数が 色で 分かる
    await page.getByTestId("plan-line-1").fill("あ".repeat(31));
    await page.getByTestId("plan-check").click();
    await expect(page.getByTestId("plan-verdict")).toHaveAttribute("data-miss", "long");
    await expect(page.getByTestId("plan-count-1")).toContainText("31 / 30");
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/ido-kikaku-plan-2-miss.png` });
    await page.getByTestId("plan-line-1").fill("");
    await page.getByTestId("plan-line-0").fill(STORIES.otemon!);
    await page.getByTestId("plan-check").click();
    await expect(page.getByTestId("plan-story-ok")).toBeVisible();
  } else if (mode === "story") {
    await expect(page.getByTestId("plan-spots").locator("[data-testid^=plan-spot-]")).toHaveCount(
      5,
    );
    await expect(page.getByTestId("plan-spot-otemon")).toHaveAttribute("data-ok", "1");
    for (const p of PICKED.slice(1)) await writeStory(page, p.id);
    await expect(page.getByTestId("plan-tab-story")).toHaveAttribute("data-done", "1");
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/ido-kikaku-plan-3-story.png` });
  } else if (mode === "free") {
    await expect(page.getByTestId("plan-free-takoishi")).toContainText("1624");
    await page.getByTestId("plan-free-takoishi").click();
    await expect(page.getByTestId("plan-free-takoishi")).toHaveAttribute("aria-pressed", "true");
    await page.screenshot({ path: `${SHOTS}/ido-kikaku-plan-4-free.png` });
  } else if (mode === "price") {
    await expect(page.getByTestId("plan-forecast")).toHaveAttribute("data-buyers", "0");
    await expect(page.getByTestId("plan-fake")).toContainText("ゲームの");
    await page.getByTestId("plan-price-500").click();
    await expect(page.getByTestId("plan-forecast")).toHaveAttribute("data-buyers", "40");
    await expect(page.getByTestId("plan-yen")).toContainText("20,000");
    await page.getByTestId("plan-price-1500").click();
    await expect(page.getByTestId("plan-forecast")).toHaveAttribute("data-buyers", "15");
    await page.getByTestId("plan-price-1000").click();
    await expect(page.getByTestId("plan-forecast")).toHaveAttribute("data-buyers", "25");
    await expect(page.getByTestId("plan-yen")).toContainText("25,000");
    await expect(page.locator("[data-buy='1']")).toHaveCount(5);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/ido-kikaku-plan-5-price.png` });
  } else if (mode === "shop") {
    for (const k of ["eat", "stay", "buy", "do"])
      await expect(page.getByTestId(`plan-kind-${k}`)).toBeVisible();
    await page.getByTestId("plan-shop-takoyaki").click();
    await page.getByTestId("plan-shop-kimono").click();
    await page.getByTestId("plan-shop-takoyaki").click();
    await page.getByTestId("plan-shop-takoyaki").click();
    await expect(page.getByTestId("plan-shop-takoyaki")).toHaveAttribute("aria-pressed", "true");
    await page.screenshot({ path: `${SHOTS}/ido-kikaku-plan-6-shop.png` });
  } else if (mode === "reward") {
    await page.getByTestId("plan-reward-input").fill("城");
    await page.getByTestId("plan-reward-send").click();
    await expect(page.getByTestId("plan-reward-miss")).toBeVisible();
    for (let i = 0; i < 3; i += 1) await page.getByTestId("plan-reward-hint").click();
    await expect(page.getByTestId("plan-reward-hints").locator("li")).toHaveCount(3);
    await page.getByTestId("plan-reward-input").fill("全部 回った 人に、城の シールを あげます。");
    await page.getByTestId("plan-reward-send").click();
    await expect(page.getByTestId("plan-reward-ok")).toContainText("シール");
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/ido-kikaku-plan-7-reward.png` });
  } else throw new Error(`知らない mode: ${mode}`);
  await expect(page.getByTestId("plan-done")).toBeEnabled();
  await page.getByTestId("plan-done").click();
}

/** 自分の スマホの 画面（自分の 物語）。 */
async function minePanel(page: Page) {
  await expect(page.getByTestId("ido-mine")).toBeVisible();
  await expect(page.getByTestId("ido-mine-takoishi")).toContainText("無料");
  await expect(page.getByTestId("ido-mine-price")).toContainText("1,000");
  await expect(page.getByTestId("ido-mine-reward")).toContainText("シール");
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/ido-kikaku-mine-1.png` });
  await page.getByTestId("ido-mine-otemon").click();
  await expect(page.getByTestId("ido-story-text")).toContainText("1628");
  await page.screenshot({ path: `${SHOTS}/ido-kikaku-mine-2-story.png` });
  await page.getByTestId("ido-story-done").click();
  await expect(page.getByTestId("ido-mine-otemon")).toHaveAttribute("data-seen", "1");
  await page.getByTestId("ido-mine-done").click();
}

async function runStage(page: Page) {
  const seen = new Set<string>();
  const panels: string[] = [];
  const waits: string[] = [];
  const verdicts: string[] = [];
  const wrongChoice = new Set<string>();
  let dreams = 0;
  const deadline = Date.now() + 14 * 60 * 1000;
  while (Date.now() < deadline) {
    const p = await play(page);
    if (p.panel?.id === "listening-lines") {
      await passListening(page, p.panel.mode!);
      continue;
    }
    if (p.wordPreview) {
      if (!seen.has(`preview-${p.sectionId}`)) {
        seen.add(`preview-${p.sectionId}`);
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${SHOTS}/ido-kikaku-preview-${p.sectionId}.png` });
      }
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
      if (panels.at(-1) !== key) panels.push(key);
      await page.waitForTimeout(400);
      if (p.panel.id === "certificate") {
        await expect(page.getByTestId("certificate")).toBeVisible();
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${SHOTS}/ido-kikaku-zz-certificate.png` });
        return { panels, waits, verdicts, dreams };
      }
      if (p.panel.id === "ido-plan") await planPanel(page, p.panel.mode ?? "story");
      else if (p.panel.id === "ido" && p.panel.mode === "mine") await minePanel(page);
      else if (p.panel.id === "talk")
        await komaruTyped(page, p.panel.mode!, (n) =>
          page.screenshot({ path: `${SHOTS}/ido-kikaku-${n}.png` }),
        );
      else if (key === "marine:shirabeta")
        await komaruSort(page, "shirabeta", `${SHOTS}/ido-kikaku-shirabeta`);
      else throw new Error(`知らない 画面: ${key}`);
      await page.waitForTimeout(300);
      continue;
    }
    if (p.tip) {
      await page.getByTestId("tip-close").click();
      continue;
    }
    if (p.choice) {
      const key = p.choice.prompt;
      await expect(page.getByTestId("choice")).toBeVisible();
      if (!wrongChoice.has(key)) {
        wrongChoice.add(key);
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${SHOTS}/ido-kikaku-choice.png` });
        const wrong = correctOf(key) === 0 ? 1 : 0;
        await page.getByTestId(`choice-${wrong}`).click();
        await page.waitForTimeout(400);
        expect((await play(page)).verdict?.ok).toBe(false);
        await expect(page.getByText("不正解").first()).toBeVisible();
      } else {
        await page.getByTestId(`choice-${correctOf(key)}`).click();
        await page.waitForTimeout(300);
      }
      continue;
    }
    if (p.dream) {
      dreams += 1;
      if (!seen.has("dream")) {
        seen.add("dream");
        await page.waitForTimeout(700);
        await page.screenshot({ path: `${SHOTS}/ido-kikaku-dream.png` });
      }
      await quest(page, "advance");
      await page.waitForTimeout(150);
      continue;
    }
    if (p.verdict || p.line) {
      if (p.verdict && verdicts.at(-1) !== p.verdict.text) verdicts.push(p.verdict.text);
      const text = p.line?.text ?? "";
      if (text.includes("%")) await expect(page.getByTestId("dialogue")).not.toContainText("%");
      if (p.sectionId && !seen.has(`sec-${p.sectionId}`)) {
        seen.add(`sec-${p.sectionId}`);
        await page.waitForTimeout(1500);
        await page.screenshot({ path: `${SHOTS}/ido-kikaku-stage-${p.sectionId}.png` });
      }
      await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      const w = p.waitingFor;
      if (!seen.has(`wait-${w}`)) {
        seen.add(`wait-${w}`);
        waits.push(w);
        await page.waitForTimeout(1000);
      }
      await quest(page, "emit", w);
      await page.waitForTimeout(300);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("時間切れ");
}

test("自社開発：物語と 売り方 を 最初から 最後まで 通す（キーが 無い 人の 道）", async ({
  page,
}) => {
  test.setTimeout(16 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await seed(page, true);
  await page.goto("/stage/ido-kikaku?fast=1");
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
  const r = await runStage(page);
  expect(r.panels).toEqual([
    "ido-plan:story1",
    "ido-plan:story",
    "ido-plan:free",
    "ido-plan:price",
    "ido-plan:shop",
    "ido-plan:reward",
    "ido:mine",
    "talk:compe-renshu",
    "marine:shirabeta",
    "talk:compe-renshu-mou",
    "certificate:",
  ]);
  expect(r.waits).toEqual(["click:hendy"]);
  expect(r.verdicts.filter((v) => v.startsWith("不正解")).length).toBe(1);
  expect(r.verdicts.filter((v) => v.startsWith("正解")).length).toBe(1);
  expect(r.dreams).toBeGreaterThanOrEqual(1);
  const saved = await page.evaluate(() => ({
    game: localStorage.getItem("nexmax-it-quest:game") ?? "",
    plan: localStorage.getItem("nexmax-it-quest:ido-plan") ?? "",
  }));
  expect(JSON.parse(saved.game).state.stages["ido-kikaku"].cleared).toBe(true);
  const plan = JSON.parse(saved.plan).state.plan;
  expect(plan.spots.map((s: { id: string }) => s.id)).toEqual(PICKED.map((p) => p.id));
  expect(plan.spots[0].story).toEqual([STORIES.otemon]);
  // 現地調査の 立て札の 場所と 理由は そのまま
  expect(plan.spots[0].qr).toEqual({ x: 0, z: 0 });
  expect(plan.reason).toContain("天守閣");
  expect(plan).toMatchObject({
    freeSpotId: "takoishi",
    price: 1000,
    shops: ["kimono", "takoyaki"],
    reward: "全部 回った 人に、城の シールを あげます。",
  });
  expect(errors).toEqual([]);
});

test("チームの 企画シート（プノンペン）: スポットを 足して 保存し、読み直す・ファイルで 渡す", async ({
  page,
}) => {
  test.setTimeout(9 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await seed(page, false);
  // ステージ選択の エリアの 札から 開く（ステージの 外）
  await page.goto("/stages?view=area");
  await page.getByTestId("area-tab-ido").click();
  await page.getByTestId("stage-tab-ido-kikaku").click();
  await page.getByTestId("ido-team-open").click();
  await expect(page.getByTestId("ido-team-screen")).toBeVisible();
  await expect(page.getByTestId("ido-team-teacher")).toContainText("事実");
  // はじめは スポットが 無い。事実の カードの 代わりに 先生が 確かめる 注意
  await expect(page.getByTestId("plan-no-spot")).toBeVisible();
  await expect(page.getByTestId("plan-team-note")).toBeVisible();
  await expect(page.getByTestId("plan-facts")).toHaveCount(0);

  await page.getByTestId("ido-team-name").fill("チームA");
  await page.getByTestId("plan-add-input").fill("中央市場");
  await page.getByTestId("plan-add").click();
  await page.getByTestId("plan-add-input").fill("川の 公園");
  await page.getByTestId("plan-add").click();
  await expect(page.getByTestId("plan-spots").locator("[data-testid^=plan-spot-]")).toHaveCount(2);
  await page.getByTestId("plan-spot-team-1").click();
  await page.getByTestId("plan-line-0").fill("毎朝、たくさんの 人が 市場で 買い物を します。");
  await page.getByTestId("plan-check").click();
  await expect(page.getByTestId("plan-story-ok")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/ido-kikaku-team-1-story.png` });

  // チームの モードは どの タブにも 行ける。店は 名前を 書いて 足す
  await page.getByTestId("plan-tab-shop").click();
  await page.getByTestId("plan-shop-input-eat").fill("屋台");
  await page.getByTestId("plan-shop-add-eat").click();
  await expect(page.getByTestId("plan-shop-chip")).toContainText("屋台");
  await page.getByTestId("plan-tab-price").click();
  await page.getByTestId("plan-price-500").click();
  await page.getByTestId("plan-tab-free").click();
  await page.getByTestId("plan-free-team-1").click();
  await page.screenshot({ path: `${SHOTS}/ido-kikaku-team-2-free.png` });

  await page.getByTestId("ido-team-save").click();
  await expect(page.getByTestId("ido-team-note")).toHaveAttribute("data-note", "saved");

  // 読み直しても 残る
  await page.reload();
  await expect(page.getByTestId("ido-team-name")).toHaveValue("チームA");
  await expect(page.getByTestId("plan-spot-team-1")).toHaveAttribute("data-ok", "1");
  await expect(page.getByTestId("plan-spot-team-2")).toHaveAttribute("data-ok", "0");
  await page.getByTestId("plan-spot-team-1").click();
  await expect(page.getByTestId("plan-line-0")).toHaveValue(
    "毎朝、たくさんの 人が 市場で 買い物を します。",
  );
  await expect(page.getByTestId("plan-tab-free")).toHaveAttribute("data-done", "1");
  await expect(page.getByTestId("plan-tab-shop")).toHaveAttribute("data-done", "1");

  // ファイルに 書き出す → 端末を 空に して 読みこむ（ほかの パソコンへ 渡す）
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("ido-team-export").click(),
  ]);
  expect(download.suggestedFilename()).toBe("ido-phnom-penh.json");
  const file = await download.path();
  const text = readFileSync(file, "utf8");
  expect(JSON.parse(text).plan.spots).toHaveLength(2);
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage))
      if (k.startsWith("nexmax-it-quest:team-save:")) localStorage.removeItem(k);
  });
  await page.reload();
  await expect(page.getByTestId("plan-no-spot")).toBeVisible();
  await page.getByTestId("ido-team-file").setInputFiles({
    name: "broken.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(page.getByTestId("ido-team-note")).toHaveAttribute("data-note", "bad");
  await page.getByTestId("ido-team-file").setInputFiles(file);
  await expect(page.getByTestId("ido-team-note")).toHaveAttribute("data-note", "loaded");
  await expect(page.getByTestId("ido-team-name")).toHaveValue("チームA");
  await expect(page.getByTestId("plan-spot-team-1")).toHaveAttribute("data-ok", "1");
  await page.screenshot({ path: `${SHOTS}/ido-kikaku-team-3-loaded.png` });
  // 読みこんだ 物も 端末に 残る
  await page.reload();
  await expect(page.getByTestId("plan-spot-team-2")).toBeVisible();

  await page.getByTestId("ido-team-back").click();
  await expect(page).toHaveURL(/\/stages/);
  expect(errors).toEqual([]);
});
