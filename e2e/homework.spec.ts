import { expect, test, type Page } from "@playwright/test";
import { localDay, testCode } from "../src/lib/test-code";
import { kanaToRomaji } from "./kana-romaji";
import { openGate } from "./wtest-gate";

/**
 * 宿題の 材料（docs/design/04_ことばと読む補助.md §13）。
 * 1. 学生: 第3〜6週の 単語 セット → まとめの テスト 1（番号を 入れて 開く・20問）→ スキットの 台本（片方の 役を かくす・印刷）。
 * 2. 先生: 管理者の 画面の「宿題」→ テストの 番号・スキットの くじ・書き取りの 読み上げ・スキットの 発表の 記録（DB の 表が まだ 無い ので 端末に 残る）。
 */

const SHOTS = "e2e-screens";

async function seed(page: Page) {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("word-fixture-seeded")) return;
    sessionStorage.setItem("word-fixture-seeded", "1");
    for (const key of Object.keys(localStorage))
      if (key.startsWith("nexmax-it-quest:")) localStorage.removeItem(key);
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
        state: { sound: false, furigana: true, quality: "low", textScale: 1 },
        version: 1,
      }),
    );
  });
}

/** 1語に 正しく 答える（読みを ローマ字で 打つ → 意味を 選ぶ）。 */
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

test("学生: 第3〜6週の 単語・まとめの テスト・スキットの 台本", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await seed(page);
  await page.goto("/");

  // 第3週〜第6週の 単語 セット（20語ずつ）
  await page.goto("/words/w3");
  const list = page.getByTestId("wset-list");
  await expect(list).toHaveAttribute("data-set", "w3");
  await expect(page.getByTestId("wset-words").locator("li")).toHaveCount(20);
  await expect(page.getByTestId("wset-word-shiraseru")).toContainText("let someone know");
  await page.screenshot({ path: `${SHOTS}/homework-01-w3.png` });
  for (const id of ["w4", "w5", "w6"]) {
    await page.getByTestId(`wset-tab-${id}`).click();
    await expect(list).toHaveAttribute("data-set", id);
    await expect(page.getByTestId("wset-words").locator("li")).toHaveCount(20);
  }
  await expect(page.getByTestId("wset-word-nyukansho").locator("ruby rt").first()).toHaveText(
    /にゅうかんしょう/,
  );
  // 第10・11・14・16週（宿題の 材料2。今ある ステージの 台本から）
  for (const id of ["w10", "w11", "w14", "w16"]) {
    await page.getByTestId(`wset-tab-${id}`).click();
    await expect(list).toHaveAttribute("data-set", id);
    await expect(page.getByTestId("wset-words").locator("li")).toHaveCount(20);
  }
  await expect(page.getByTestId("wset-word-honban")).toContainText("production");
  await page.screenshot({ path: `${SHOTS}/homework-01b-w16.png` });
  // まとめの テスト 2〜4 の 札（その 前の 週までに ある セットから）
  for (const id of ["m2", "m3", "m4"])
    await expect(page.getByTestId(`wset-summary-${id}`)).toBeVisible();

  // まとめの テスト 1: 番号を 入れるまで 始まらない → 20問 → 100点
  await page.getByTestId("wset-summary-m1").click();
  await expect(page.getByTestId("wtest-gate")).toBeVisible();
  await expect(page.getByTestId("wtest")).toHaveCount(0);
  await openGate(page, "m1", true);
  await expect(page.getByTestId("wtest-count")).toContainText("1 / 20");
  await page.screenshot({ path: `${SHOTS}/homework-02-summary.png` });
  for (let i = 0; i < 10; i++) await answerRight(page);
  const result = page.getByTestId("wtest-result");
  await expect(result.locator("[data-score]")).toHaveAttribute("data-score", "100");
  await expect(page.getByTestId("wtest-check").locator("li")).toHaveCount(10);
  await page.screenshot({ path: `${SHOTS}/homework-03-summary-result.png` });

  // 読み直しても、今日は 番号を 入れずに 受けられる
  await page.goto("/words/m1/test");
  await expect(page.getByTestId("wtest-q")).toBeVisible();

  // スキット: 単語 セットの 画面から 開く
  await page.goto("/words/w3");
  await page.getByTestId("wset-skits").click();
  await expect(page.getByTestId("skit-list")).toBeVisible();
  await expect(page.locator("[data-testid^=skit-open-]")).toHaveCount(9);
  await page.screenshot({ path: `${SHOTS}/homework-04-skits.png` });
  await page.getByTestId("skit-open-shiraseru").click();
  const lines = page.getByTestId("skit-line");
  await expect(lines).toHaveCount(10);
  // 新入社員の 役は 自分の 名前
  await expect(lines.first()).toContainText("ソク");
  await expect(page.getByTestId("skit-lines")).not.toContainText("報告");
  await page.screenshot({ path: `${SHOTS}/homework-05-skit.png`, fullPage: true });
  // A（新入社員）の 文を かくす → 押すと 出る
  await page.getByTestId("skit-hide-a").click();
  const hiddenA = page.locator('[data-testid=skit-line][data-part="a"][data-hidden="1"]');
  const nA = await page.locator('[data-testid=skit-line][data-part="a"]').count();
  await expect(hiddenA).toHaveCount(nA);
  await expect(page.locator('[data-testid=skit-line][data-part="b"][data-hidden="1"]')).toHaveCount(
    0,
  );
  await page.getByTestId("skit-reveal").first().click();
  await expect(hiddenA).toHaveCount(nA - 1);
  await page.screenshot({ path: `${SHOTS}/homework-06-skit-hide.png`, fullPage: true });

  // 印刷: 名前の 所は 線に なる・ボタンが 消える
  await page.getByTestId("skit-hide-a").click();
  await page.setViewportSize({ width: 794, height: 1123 });
  await page.emulateMedia({ media: "print" });
  await expect(page.getByTestId("skit-print")).toBeHidden();
  await expect(lines.first()).toContainText("＿＿＿＿");
  await page.screenshot({ path: `${SHOTS}/homework-07-skit-print.png`, fullPage: true });
  await page.pdf({ path: `${SHOTS}/homework-07-skit-print.pdf`, format: "A4" });

  // お客さまの 会社の 名前は content/clients.json から（台本に %client% が 残らない）
  await page.emulateMedia({ media: "screen" });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/skits/kiku-genba");
  await expect(page.getByTestId("skit-lines")).toContainText("マリンガード");
  await expect(page.getByTestId("skit-lines")).not.toContainText("%client%");
  await page.screenshot({ path: `${SHOTS}/homework-07b-skit-client.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test("先生: 宿題の タブで 番号・書き取り・スキットの くじと 記録", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__fakeSpeak = [];
    document.cookie = "fixture-instructor=1; path=/";
    w.__fakeProgress = {
      rows: [],
      classRows: [],
      jikoRoster: [
        { id: "p1", name: "ソク", avatar: null },
        { id: "p2", name: "ダラ", avatar: null },
        { id: "p3", name: "リナ", avatar: null },
      ],
    };
  });
  await seed(page);
  await page.goto("/");
  await page.goto("/admin");
  await page.getByTestId("admin-tab-homework").click();
  const day = localDay(new Date());

  // テストの 番号（単語 テスト 1 → まとめの テスト 1 に 切りかえ）
  const code = page.getByTestId("admin-hw-code");
  await expect(code).toHaveAttribute("data-code", testCode("w1", day));
  await page.getByTestId("admin-hw-test").selectOption("m1");
  await expect(code).toHaveAttribute("data-code", testCode("m1", day));
  await page.getByTestId("admin-hw-skit-draw").click();
  await expect(page.getByTestId("admin-hw-skit-drawn")).toHaveAttribute("data-skit", "shiraseru");
  await page
    .getByTestId("admin-hw-code-card")
    .screenshot({ path: `${SHOTS}/homework-08-code.png` });

  // 書き取り: 文は かくれて いて、読み上げる。「文を 見せる」で 出る
  await expect(page.getByTestId("admin-hw-dict-hidden")).toHaveCount(3);
  await page.getByTestId("admin-hw-dict-speak-0").click();
  await page.getByTestId("admin-hw-dict-slow-1").click();
  const spoken = await page.evaluate(
    () => (window as unknown as { __fakeSpeak: string[] }).__fakeSpeak,
  );
  expect(spoken).toHaveLength(2);
  expect(spoken[0]).toContain("机");
  await page.getByTestId("admin-hw-dict-show").click();
  await expect(page.getByTestId("admin-hw-dict-hidden")).toHaveCount(0);
  await expect(page.getByTestId("admin-hw-dict")).toContainText("置");
  await page.getByTestId("admin-hw-dict").screenshot({ path: `${SHOTS}/homework-09-dict.png` });

  // スキットの 発表: くじ（3人 → 2組。1人は 先生と）・状態を 付ける
  const skit = page.getByTestId("admin-hw-skit");
  await expect(page.getByTestId("admin-hw-record")).toHaveCount(3);
  await page.getByTestId("admin-hw-draw").click();
  await expect(page.getByTestId("admin-hw-pair")).toHaveCount(2);
  await expect(page.getByTestId("admin-hw-pairs")).toContainText("先生");
  const sok = page.locator('[data-testid=admin-hw-record][data-name="ソク"]');
  const dara = page.locator('[data-testid=admin-hw-record][data-name="ダラ"]');
  await sok.getByTestId("admin-hw-st-ok").click();
  await dara.getByTestId("admin-hw-st-again").click();
  await expect(sok).toHaveAttribute("data-status", "ok");
  await expect(dara).toHaveAttribute("data-status", "again");
  await expect(page.getByTestId("admin-hw-count")).toContainText("1");
  // DB の 表が まだ 無い → この 端末だけに 残す
  await expect(page.getByTestId("admin-hw-local")).toBeVisible();
  await skit.scrollIntoViewIfNeeded();
  await skit.screenshot({ path: `${SHOTS}/homework-10-skit-records.png` });

  // 読み直しても 残って いる（端末）・「まだ」に もどせる
  await page.reload();
  await page.getByTestId("admin-tab-homework").click();
  await expect(sok).toHaveAttribute("data-status", "ok");
  await expect(dara).toHaveAttribute("data-status", "again");
  await dara.getByTestId("admin-hw-st-todo").click();
  await expect(dara).toHaveAttribute("data-status", "todo");
  // 別の スキットは 別の 記録
  await page.getByTestId("admin-hw-skit-pick").selectOption("nyukan");
  await expect(sok).toHaveAttribute("data-status", "todo");
  await expect(page.getByTestId("admin-hw-skit-note")).toHaveCount(0);
  // 電話の 取り次ぎは 背中を 合わせて 言う（先生の メモ）
  await page.getByTestId("admin-hw-skit-pick").selectOption("toritsugi");
  await expect(page.getByTestId("admin-hw-skit-note")).toContainText("背中");
  await skit.screenshot({ path: `${SHOTS}/homework-11-skit-note.png` });
  // 休みの 週を えらんで 台本を 開くと、発表の 週が 1週 うしろに ずれる（学生が ふつうに 開くと ずれない）
  await page.getByTestId("admin-hw-holiday-pick").selectOption("1");
  await page.getByTestId("admin-hw-skit-script").click();
  await expect(page.getByTestId("skit-how")).toContainText("12");
  await page.screenshot({ path: `${SHOTS}/homework-12-skit-holiday.png` });
  await page.goto("/skits/toritsugi");
  await expect(page.getByTestId("skit-how")).toContainText("11");
  expect(errors).toEqual([]);
});
