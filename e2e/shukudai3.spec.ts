import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { kanaToRomaji } from "./kana-romaji";
import { openGate } from "./wtest-gate";

/**
 * 宿題の 材料3（第17〜24週。docs/design/04_ことばと読む補助.md §15・05_先生の画面.md §15）。
 * 1. 学生: まとめの テスト5・6 の 札 → まとめの テスト6（番号 → 30問 → 100点）→ スキット「見積もりの 説明」→ チームの 発表の カード（企画シートの ファイル → 担当を 選ぶ → 印刷）。
 * 2. 先生: 休みの 週で 1週 ずらす・書き取り6・第24週の 声で 言う（キーが 無い 道で 先生が 読む）・半年の 記録の 表。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

async function seed(page: Page) {
  await page.evaluate(() => {
    // ログインの 保存（playwright.config.ts の テスト用 ログイン）は 消さない。アプリの 保存だけ 消す
    for (const k of Object.keys(localStorage))
      if (k.startsWith("nexmax-it-quest:")) localStorage.removeItem(k);
    localStorage.setItem(
      "nexmax-it-quest:game",
      JSON.stringify({
        state: { profile: { name: "ソク ピセット", nickname: "ソク", hasPhoto: false }, words: {} },
        version: 6,
      }),
    );
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { sound: false, furigana: true, quality: "low", textScale: 1, geminiKey: "" },
        version: 1,
      }),
    );
  });
}

async function answerRight(page: Page) {
  const q = page.getByTestId("wtest-q");
  await expect(q).toHaveAttribute("data-phase", "reading");
  const kana = (await q.getAttribute("data-reading"))!;
  await expect(page.getByTestId("wtest-input")).toBeFocused();
  await page.keyboard.type(kanaToRomaji(kana));
  await page.keyboard.press("Enter");
  await expect(q).toHaveAttribute("data-phase", "meaning");
  const word = await q.getAttribute("data-word");
  await q.getByTestId(`wtest-option-${word}`).click();
  await expect(page.getByTestId("wtest-verdict")).toHaveAttribute("data-ok", "true");
  await page.getByTestId("wtest-next").click();
}

const PLAN = {
  placeId: "phnom-penh",
  teamName: "チームA",
  spots: [
    { id: "a", name: "ワットプノン", story: ["とても きれいです。", "ふるい おてらです。"] },
    { id: "b", name: "マーケット", story: ["なんでも かえます。"] },
  ],
  freeSpotId: "b",
  price: 500,
  shops: ["カフェ"],
  reward: "えはがきを あげます。",
};

test("学生: まとめの テスト6（30問）・見積もりの 説明・チームの 発表の カード", async ({
  page,
}) => {
  test.setTimeout(3 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await seed(page);

  // まとめの テスト5・6 の 札
  await page.goto("/words/w3");
  // ログインの 確かめが 終わるまで 待つ（CI が 重い ときは 5秒を こえる）
  for (const id of ["m5", "m6"])
    await expect(page.getByTestId(`wset-summary-${id}`)).toBeVisible({ timeout: 30_000 });

  // まとめの テスト6: 番号を 入れる → 30問（15語 × 読みと 意味）→ 100点
  await page.getByTestId("wset-summary-m6").click();
  await openGate(page, "m6");
  await expect(page.getByTestId("wtest-count")).toContainText("1 / 30");
  await page.screenshot({ path: `${SHOTS}/shukudai3-01-m6.png` });
  for (let i = 0; i < 15; i++) await answerRight(page);
  await expect(page.getByTestId("wtest-result").locator("[data-score]")).toHaveAttribute(
    "data-score",
    "100",
  );

  // スキット「見積もりの 説明」（第18週に 配る・第20週に 発表）
  await page.goto("/skits");
  // 画面を 読みこむ 間を 待つ（上の ログインの 確かめと 同じ）
  await expect(page.locator("[data-testid^=skit-open-]")).toHaveCount(9, { timeout: 30_000 });
  await page.getByTestId("skit-open-mitsumori-setsumei").click();
  const lines = page.getByTestId("skit-lines");
  await expect(page.getByTestId("skit-line")).toHaveCount(10);
  await expect(lines).toContainText("マリンガード");
  await expect(lines).toContainText("93");
  await expect(lines).not.toContainText("%client%");
  await page.screenshot({ path: `${SHOTS}/shukudai3-02-skit.png`, fullPage: true });

  // チームの 発表の カード: 企画シートが まだ 無い → ファイルを 読む
  await page.goto("/skits");
  await page.getByTestId("skit-happyo").click();
  // CI が 重い ときは「よみこんで います」が 5秒を こえる
  await expect(page.getByTestId("happyo")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("happyo-none")).toBeVisible();
  // 形の ちがう ファイルは 読まない
  await page.getByTestId("happyo-file").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from('{"spots":[]}'),
  });
  await expect(page.getByTestId("happyo-load-err")).toBeVisible();
  await page.getByTestId("happyo-file").setInputFiles({
    name: "plan.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(PLAN)),
  });
  await expect(page.getByTestId("happyo-pick")).toBeVisible();
  await expect(page.getByTestId("happyo-card-empty")).toBeVisible();
  // 自分の 担当: 2つ目の スポットと 無料の 1本
  await page.getByTestId("happyo-part-spot:b").click();
  await page.getByTestId("happyo-part-free").click();
  const items = page.getByTestId("happyo-item");
  await expect(items).toHaveCount(2);
  await expect(items.first()).toContainText("マーケット");
  await expect(items.first()).toContainText("なんでも かえます");
  // 前の 人の 最後の 文が 合図。続けて 言う 所には 合図が 無い
  await expect(items.first().getByTestId("happyo-cue")).toContainText("ふるい おてらです");
  await expect(items.nth(1).getByTestId("happyo-cue")).toHaveCount(0);
  await expect(page.getByTestId("happyo-card")).not.toContainText("とても きれいです");
  await page.screenshot({ path: `${SHOTS}/shukudai3-03-happyo.png`, fullPage: true });

  // 読み直しても 企画シートと 担当が 残る
  await page.reload();
  await expect(items).toHaveCount(2);

  // 印刷: カードだけ（選ぶ 所と ボタンが 消える）
  await page.setViewportSize({ width: 794, height: 1123 });
  await page.emulateMedia({ media: "print" });
  await expect(page.getByTestId("happyo-pick")).toBeHidden();
  await expect(page.getByTestId("happyo-print")).toBeHidden();
  await expect(page.getByTestId("happyo-card")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/shukudai3-04-happyo-print.png`, fullPage: true });
  expect(errors).toEqual([]);
});

const P1 = "00000000-0000-4000-8000-000000000001";
const P2 = "00000000-0000-4000-8000-000000000002";

const score = (id: number, profile: string, name: string, test: string, n: number, at: string) => ({
  id,
  profile_id: profile,
  display_name: name,
  created_at: at,
  stage_id: "words",
  section_id: `test-${test}`,
  kind: "word",
  item_id: `free:wtest:${test}:score`,
  label: "",
  answer: `${n}点`,
  result: n < 60 ? "ng" : "ok",
  try: 1,
  judge: "rule",
});

test("先生: 休みの 週・書き取り6・第24週の 声で 言う・半年の 記録の 表", async ({ page }) => {
  test.setTimeout(3 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(
    ([p1, p2, answers]) => {
      const w = window as unknown as Record<string, unknown>;
      w.__fakeSpeak = [];
      w.__fakeProgress ??= {
        admin: true,
        rows: [],
        openUntil: {},
        classRows: [
          {
            profile_id: p1,
            display_name: "ソク",
            stage_id: null,
            section_id: null,
            started_at: null,
            finished_at: null,
            hint_level: null,
            wrong: null,
            words: null,
            check_ok: null,
            check_total: null,
            updated_at: "2027-06-18T02:00:00Z",
          },
        ],
        classAnswers: answers,
        jikoRoster: [
          { id: p1, name: "ソク", avatar: null },
          { id: p2, name: "ダラ", avatar: null },
        ],
        skitRows: [
          { profile_id: p1, skit_id: "nyukan", status: "ok", updated_at: "2027-02-12T02:00:00Z" },
          {
            profile_id: p2,
            skit_id: "mitsumori-setsumei",
            status: "again",
            updated_at: "2027-05-21T02:00:00Z",
          },
        ],
        koeRows: [
          {
            profile_id: p1,
            set_id: "k24",
            record: {
              id: p1,
              name: "ソク",
              status: "done",
              prep: null,
              turns: [
                { q: "dekiru", heard: "メールを 書く ことが できます" },
                { q: "nihon", heard: "日本で 働きたいです" },
              ],
              history: [],
              spokeAt: "2027-06-18T03:00:00Z",
              grade: "ok",
              gradedAt: "2027-06-18T03:01:00Z",
            },
          },
        ],
      };
    },
    [
      P1,
      P2,
      [
        score(1, P1, "ソク", "w3", 40, "2027-01-25T02:00:00Z"),
        score(2, P1, "ソク", "w3", 90, "2027-01-25T02:30:00Z"),
        score(3, P2, "ダラ", "w3", 80, "2027-01-25T02:00:00Z"),
        score(4, P1, "ソク", "m1", 75, "2027-01-29T02:00:00Z"),
      ],
    ] as const,
  );
  await page.goto("/");
  await seed(page);
  // 先生の 画面は 先生の ログイン だけ（テスト用の サーバーは この cookie で 先生に する）
  await page.evaluate(() => {
    document.cookie = "fixture-instructor=1; path=/";
  });
  await page.goto("/admin");
  await page.getByTestId("admin-tab-homework").click();

  // 休みの 週: 第15週を 休みに → 第15週から あとの 発表が 1週 ずれる
  const skitPick = page.getByTestId("admin-hw-skit-pick");
  await expect(skitPick.locator('option[value="kekka"]')).toContainText("第15週");
  await page.getByTestId("admin-hw-holiday-pick").selectOption("15");
  await expect(page.getByTestId("admin-hw-holiday-note")).toContainText("15");
  await expect(skitPick.locator('option[value="kekka"]')).toContainText("第16週");
  await expect(skitPick.locator('option[value="sekkei"]')).toContainText("第13週");
  await expect(skitPick.locator('option[value="mitsumori-setsumei"]')).toContainText("第21週");
  await page
    .getByTestId("admin-hw-holiday")
    .screenshot({ path: `${SHOTS}/shukudai3-05-holiday.png` });

  // 書き取り6（第18週。ずらした ので 第19週と 出る）
  const dictPick = page.getByTestId("admin-hw-dict-pick");
  await expect(dictPick.locator('option[value="d18"]')).toContainText("第19週");
  await dictPick.selectOption("d18");
  await page.getByTestId("admin-hw-dict-show").click();
  await expect(page.getByTestId("admin-hw-dict")).toContainText("議事録");

  // まとめの テスト6: くじは 発表が 済んだ スキット 全部から
  await page.getByTestId("admin-hw-test").selectOption("m6");
  await page.getByTestId("admin-hw-skit-draw").click();
  await expect(page.getByTestId("admin-hw-skit-drawn")).toBeVisible();

  // 読み直しても 休みの 週は 残る（先生の 端末）
  await page.reload();
  await page.getByTestId("admin-tab-homework").click();
  await expect(page.getByTestId("admin-hw-holiday-pick")).toHaveValue("15");

  // 第24週の 声で 言う（キーが 無い → 先生が 質問を 読む）
  await page.getByTestId("admin-hw-koe-pick").selectOption("k24");
  await expect(page.getByTestId("admin-hw-koe-qs")).toContainText("なぜですか");
  await page.getByTestId("admin-hw-koe-open").click();
  await expect(page.getByTestId("koe-time")).toBeVisible();
  await expect(page.getByTestId("koe-set")).toHaveValue("k24");
  await expect(page.getByTestId("koe-nokey")).toBeVisible();
  await page.locator('[data-testid=jiko-roster-row][data-name="ダラ"]').click();
  await expect(page.getByTestId("jiko-ready-name")).toHaveText("ダラ");
  await page.getByTestId("jiko-start").click();
  await expect(page.getByTestId("jiko-session")).toHaveAttribute("data-phase", "manual");
  for (const ask of ["できる", "なぜですか", "したいですか"]) {
    await expect(page.getByTestId("jiko-session-question")).toContainText(ask);
    await page.getByTestId("jiko-session-next").click();
  }
  await expect(page.getByTestId("koe-grade")).toBeVisible();
  await page.getByTestId("koe-grade-again").click();
  await expect(page.getByTestId("koe-grade-again")).toHaveAttribute("aria-pressed", "true");

  // 半年の 記録の 表（クラスの 進み具合 → 半年の 記録）
  await page.goto("/admin");
  await page.getByTestId("admin-tab-progress").click();
  await page.getByTestId("admin-class-stage").selectOption("-1");
  const table = page.getByTestId("admin-rec-table");
  // CI が 重いと、記録を 集めて 表が 出る まで 5秒を こえる ことが ある（2026-12-22 の CI）
  await expect(table).toBeVisible({ timeout: 60_000 });
  await expect(page.getByTestId("admin-rec-head-word")).toHaveCount(23);
  const sok = page.locator('[data-testid=admin-rec-row][data-name="ソク"]');
  const dara = page.locator('[data-testid=admin-rec-row][data-name="ダラ"]');
  await expect(sok).toBeVisible();
  await expect(dara).toBeVisible();
  // 単語 テスト3（第3週の ことば）: ソクは 最初 40点（赤い 下線）→ 受け直して 90点
  const sokW = sok.getByTestId("admin-rec-cell-w3").locator("[data-score]");
  await expect(sokW).toHaveAttribute("data-score", "40");
  await expect(sokW).toHaveAttribute("data-low", "1");
  await expect(sok.getByTestId("admin-rec-cell-w3")).toContainText("90");
  await expect(dara.getByTestId("admin-rec-cell-w3").locator("[data-score]")).toHaveAttribute(
    "data-score",
    "80",
  );
  await expect(sok.getByTestId("admin-rec-cell-m1").locator("[data-score]")).toHaveAttribute(
    "data-score",
    "75",
  );
  // スキット・声で 言う
  await expect(
    sok.getByTestId("admin-rec-cell-skit-nyukan").locator("[data-status]"),
  ).toHaveAttribute("data-status", "ok");
  await expect(
    dara.getByTestId("admin-rec-cell-skit-mitsumori-setsumei").locator("[data-status]"),
  ).toHaveAttribute("data-status", "again");
  await expect(sok.getByTestId("admin-rec-cell-koe-k24")).toContainText("働きたい");
  await expect(sok.getByTestId("admin-rec-cell-koe-k24").locator("[data-grade]")).toHaveAttribute(
    "data-grade",
    "ok",
  );
  // ずらした 週が 列の 名前にも 出る（まとめの テスト6 は 第25週）
  await expect(table).toContainText("25");
  await page.getByTestId("admin-rec").screenshot({ path: `${SHOTS}/shukudai3-06-record.png` });
  // ステージに もどすと 今までの 表
  await page.getByTestId("admin-class-stage").selectOption("1");
  await expect(page.getByTestId("admin-rec")).toHaveCount(0);
  expect(errors).toEqual([]);
});
