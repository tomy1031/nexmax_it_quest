import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";

/**
 * 先生の 画面の 6つの タブ（docs/design/05_先生の画面.md §8・§10）。
 * にせの DB（window.__fakeProgress.classAnswers）に 学生 6人・ステージ 2つの 答えを 入れて、
 * まとめ（数の 札・つまずいた 問題の 順）・学生（押すと 答え）・問題（答えの 分布）・書いた 文（しぼる・CSV）・
 * 進み具合・設定 に 中身が 出る ことを 見る。タブごとに 写真を 残す。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

async function installFake(page: Page, withAnswers: boolean) {
  await page.addInitScript((withAns: boolean) => {
    const base = Date.now() - 3 * 3600_000;
    const at = (min: number) => new Date(base + min * 60_000).toISOString();
    const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
    const names: Record<string, string> = {
      p1: "ソク",
      p2: "ダラ",
      p3: "リナ",
      p4: "ピセット",
      p5: "ボパ",
      p6: "チャンナ",
    };
    type Q = {
      stage: string;
      section: string;
      kind: string;
      item: string;
      label: string;
      /** 学生 → 答えの 順（[答え, 判定]） */
      by: Record<string, [string, string][]>;
    };
    const R = "中央線";
    const W = "御堂筋線";
    const qs: Q[] = [
      {
        stage: "stage1",
        section: "s02-nmchat",
        kind: "word",
        item: "word:teikiken",
        label: "定期券",
        by: {
          p1: [["ていきけん", "ok"]],
          p2: [["ていきけん", "ok"]],
          p3: [["ていけん", "part"]],
          p4: [["ていきけん", "ok"]],
          p5: [["ていきけん", "ok"]],
          p6: [["ていきけん", "ok"]],
        },
      },
      {
        stage: "stage1",
        section: "s03-dress",
        kind: "speak",
        item: "talk:morning:0",
        label: "おはよう ございます。",
        by: {
          p1: [["おはようございます", "ok"]],
          p2: [["おはよう ございま", "part"]],
          p3: [
            ["おはよ", "ng"],
            ["おはようございます", "ok"],
          ],
          p6: [["おはようございます", "ok"]],
        },
      },
      {
        stage: "stage1",
        section: "s05-routemap",
        kind: "choice",
        item: "choice:route",
        label: "阿波座へ 行く 電車は どれですか。",
        by: {
          p1: [
            [W, "ng"],
            [R, "ok"],
          ],
          p2: [[R, "ok"]],
          p3: [
            [W, "ng"],
            ["四つ橋線", "ng"],
            [R, "ok"],
          ],
          p4: [[R, "ok"]],
          p5: [
            ["四つ橋線", "ng"],
            [R, "ok"],
          ],
          p6: [[R, "ok"]],
        },
      },
      {
        stage: "stage1",
        section: "s06-ticket",
        kind: "choice",
        item: "choice:pass",
        label: "定期券を 買う ボタンは どれですか。",
        by: {
          p1: [["定期券", "ok"]],
          p2: [["定期券", "ok"]],
          p3: [
            ["きっぷ", "ng"],
            ["定期券", "ok"],
          ],
          p4: [["定期券", "ok"]],
          p5: [["定期券", "ok"]],
          p6: [["定期券", "ok"]],
        },
      },
      {
        stage: "stage1",
        section: "s07-gate",
        kind: "task",
        item: "task:gate",
        label: "定期券で 改札を 通る",
        by: {
          p1: [
            ["きっぷの 改札", "ng"],
            ["定期券の 改札", "ok"],
          ],
          p2: [
            ["きっぷの 改札", "ng"],
            ["定期券の 改札", "ok"],
          ],
          p3: [
            ["きっぷの 改札", "ng"],
            ["定期券の 改札", "ok"],
          ],
          p4: [
            ["きっぷの 改札", "ng"],
            ["定期券の 改札", "ok"],
          ],
          p5: [["定期券の 改札", "ok"]],
        },
      },
      {
        stage: "stage1",
        section: "s08-platform",
        kind: "listen",
        item: "listen:platform:0",
        label: "（　）番線に 電車が まいります。",
        by: {
          p1: [["2", "ok"]],
          p2: [["2", "ok"]],
          p3: [
            ["3", "ng"],
            ["2", "ok"],
          ],
          p4: [["2", "ok"]],
          p5: [
            ["に", "part"],
            ["2", "ok"],
          ],
          p6: [["2", "ok"]],
        },
      },
      {
        stage: "stage2",
        section: "s01-tester-start",
        kind: "choice",
        item: "choice:tester",
        label: "テスターの 仕事は 何ですか。",
        by: {
          p1: [["バグを 見つける", "ok"]],
          p2: [["プログラムを 書く", "ng"]],
        },
      },
      {
        stage: "stage2",
        section: "s02-bug-work",
        kind: "write",
        item: "bug:title",
        label: "バグ報告の 題を 書いて ください。",
        by: {
          p1: [["ログイン ボタンを 押しても 次の 画面に 進みません", "ok"]],
          p2: [["ボタン だめ", "part"]],
          p4: [["=1+1 テスト", "ng"]],
          p5: [
            [
              '<b>太字</b> 保存の ボタンを 押すと、"エラー" が 出ます。\n2回目も 同じです。とても 長い 文で、画面の はしで 折り返す ことを 確かめる ための 文です。',
              "ok",
            ],
          ],
          p6: [
            ["バグ", "ng"],
            ["検索の 結果が 0件に なります", "ok"],
          ],
        },
      },
      {
        stage: "stage2",
        section: "s02-bug-work",
        kind: "write",
        item: "bug:steps",
        label: "バグが 出る 手順を 書いて ください。",
        by: {
          p1: [["1. ログインする 2. 保存を 押す", "ok"]],
          p5: [["保存を 押す", "part"]],
          p6: [["-", "ng"]],
        },
      },
    ];
    const answers: unknown[] = [];
    let id = 1;
    let min = 0;
    for (const q of qs) {
      for (const [pid, list] of Object.entries(q.by)) {
        list.forEach(([answer, result], i) => {
          min += 1;
          answers.push({
            id: id++,
            profile_id: pid,
            display_name: names[pid],
            stage_id: q.stage,
            section_id: q.section,
            kind: q.kind,
            item_id: q.item,
            label: q.label,
            answer,
            result,
            try: i + 1,
            judge: q.kind === "speak" ? "ai" : "rule",
            used_en_hint: q.item === "word:teikiken" && pid === "p1",
            created_at: at(min),
          });
        });
      }
    }
    const pr = (o: Record<string, unknown>) => ({
      stage_id: "stage1",
      started_at: ago(60),
      finished_at: ago(50),
      hint_level: 0,
      wrong: 0,
      words: {},
      check_ok: null,
      check_total: null,
      updated_at: ago(50),
      ...o,
    });
    const classRows: unknown[] = [];
    // ソク: ステージ2を 全部 終えた。ステージ1は とちゅう（s08 で 9分）
    classRows.push(
      pr({
        profile_id: "p1",
        display_name: "ソク",
        stage_id: "stage2",
        section_id: "s01-tester-start",
      }),
      pr({
        profile_id: "p1",
        display_name: "ソク",
        stage_id: "stage2",
        section_id: "s02-bug-work",
      }),
      pr({
        profile_id: "p1",
        display_name: "ソク",
        section_id: "s08-platform",
        started_at: ago(9),
        finished_at: null,
        updated_at: ago(1),
        words: { teikiken: 3 },
      }),
    );
    for (const [pid, sec] of [
      ["p2", "s06-ticket"],
      ["p3", "s05-routemap"],
      ["p4", "s07-gate"],
      ["p5", "s07-gate"],
      ["p6", "s06-ticket"],
    ] as const) {
      classRows.push(
        pr({ profile_id: pid, display_name: names[pid], section_id: "s01-wake" }),
        pr({
          profile_id: pid,
          display_name: names[pid],
          section_id: sec,
          started_at: ago(2),
          finished_at: null,
          updated_at: ago(1),
          words: pid === "p3" ? { teikiken: 4 } : {},
        }),
      );
    }
    document.cookie = "fixture-instructor=1; path=/";
    (window as unknown as { __fakeProgress: unknown }).__fakeProgress = {
      rows: [],
      openUntil: {},
      classRows,
      classAnswers: withAns ? answers : [],
    };
  }, withAnswers);
}

/** 横に はみ出して いない（ページも、管理者の 画面の 中も）。 */
async function expectNoOverflow(page: Page) {
  const over = await page.evaluate(() => {
    const main = document.querySelector("main")!;
    return {
      page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      main: main.scrollWidth - main.clientWidth,
    };
  });
  expect(over.page).toBeLessThanOrEqual(0);
  expect(over.main).toBeLessThanOrEqual(0);
}

/** 画面の 写真（管理者の 画面は 中で 縦に 動くので、高さを のばして 全部を 撮り、もとに もどす）。 */
async function shot(page: Page, name: string) {
  await page.waitForTimeout(250);
  const h = await page.evaluate(() => document.querySelector("main")!.scrollHeight);
  await page.setViewportSize({ width: 1280, height: Math.min(6000, Math.max(720, h)) });
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
  await page.setViewportSize({ width: 1280, height: 720 });
}

test("先生の 画面の 6つの タブに 答えの まとめが 出る", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await installFake(page, true);
  await page.goto("/admin");

  // ── まとめ ──
  await expect(page.getByTestId("admin-summary")).toBeVisible();
  await expect(page.getByTestId("admin-stat-players")).toContainText("6");
  await expect(page.getByTestId("admin-stat-cleared")).toContainText("1");
  const total = await page.evaluate(
    () =>
      (window as unknown as { __fakeProgress: { classAnswers: unknown[] } }).__fakeProgress
        .classAnswers.length,
  );
  expect(total).toBeGreaterThanOrEqual(50);
  await expect(page.getByTestId("admin-stat-answers")).toContainText(String(total));
  // つまずいた 問題: 1回目の 正解が 低い 順。2人しか 答えて いない 問題（choice:tester）は 出ない
  const hard = page.getByTestId("admin-hard-item");
  await expect(hard).toHaveCount(8);
  const order = await hard.evaluateAll((els) => els.map((e) => e.getAttribute("data-item")));
  expect(order).toEqual([
    "task:gate", // 1/5 = 20%
    "bug:steps", // 1/3 = 33%
    "bug:title", // 2/5 = 40%
    "choice:route", // 3/6 = 50%（6人）
    "talk:morning:0", // 2/4 = 50%（4人）
    "listen:platform:0", // 4/6
    "choice:pass", // 5/6
    "word:teikiken", // 5/6
  ]);
  await expect(hard.first()).toContainText("20%");
  await expect(page.getByTestId("admin-summary-stuck")).toContainText("ソク");
  await expect(page.getByTestId("admin-summary-words")).toContainText("2");
  await expect(page.getByTestId("admin-stage-bar")).toHaveCount(2);
  await expectNoOverflow(page);
  await shot(page, "teacher-tab-summary");

  // つまずいた 問題を 押すと、問題の タブで その 問題の 答えが 開く
  await hard.first().click();
  await expect(page.getByTestId("admin-items")).toBeVisible();
  const gate = page.locator('[data-testid="admin-item"][data-item="task:gate"]');
  await expect(gate.getByTestId("admin-item-answers")).toBeVisible();
  await expect(gate.getByTestId("admin-item-choice")).toHaveCount(2);
  await expect(gate.getByTestId("admin-item-choice").first()).toContainText("5");

  // ── 学生 ──
  await page.getByTestId("admin-tab-students").click();
  const rows = page.getByTestId("admin-student-row");
  await expect(rows).toHaveCount(6);
  await page.getByTestId("admin-sort-firstOkRate").click();
  // 1回目の 正解が 低い 人が 上（リナ: 1/5）
  await expect(rows.first()).toContainText("リナ");
  await rows.filter({ hasText: "ソク" }).getByTestId("admin-student-open").click();
  const detail = page.getByTestId("admin-student-answers");
  await expect(detail).toBeVisible();
  await expect(detail.getByTestId("admin-student-stage")).toHaveCount(2);
  await expect(detail).toContainText("ログイン ボタンを 押しても");
  await expect(detail).toContainText(/英語(?:えいご)?ヒントあり/);
  await expectNoOverflow(page);
  await shot(page, "teacher-tab-students");

  // ── 問題 ──
  await page.getByTestId("admin-tab-items").click();
  await page.getByTestId("admin-items-stage").selectOption("stage2");
  const title = page.locator('[data-testid="admin-item"][data-item="bug:title"]');
  await title.getByTestId("admin-item-open").click();
  await expect(title.getByTestId("admin-item-student")).toHaveCount(5);
  // 学生の 文は HTML に しない（<b> は 字の まま）
  await expect(title).toContainText("<b>太字</b>");
  await expect(title.locator("b")).toHaveCount(0);
  await expectNoOverflow(page);
  await shot(page, "teacher-tab-items");

  // ── 書いた 文・話した 文 ──
  await page.getByTestId("admin-tab-texts").click();
  const lines = page.getByTestId("admin-texts-list").getByTestId("admin-answer");
  const writeSpeak = await page.evaluate(
    () =>
      (
        window as unknown as { __fakeProgress: { classAnswers: { kind: string }[] } }
      ).__fakeProgress.classAnswers.filter((r) => r.kind === "write" || r.kind === "speak").length,
  );
  await expect(lines).toHaveCount(writeSpeak);
  await page.getByTestId("admin-texts-result").selectOption("ng");
  await expect(lines).toHaveCount(4);
  const csv = page.getByTestId("admin-csv");
  await expect(csv).toBeEnabled();
  await expect(csv).toContainText("4");
  const [download] = await Promise.all([page.waitForEvent("download"), csv.click()]);
  const text = readFileSync((await download.path())!, "utf8");
  expect(text.charCodeAt(0)).toBe(0xfeff);
  expect(text).toContain("'=1+1 テスト");
  expect(text).toContain("'-");
  expect(text.split("\r\n").filter(Boolean)).toHaveLength(5);
  await page.getByTestId("admin-texts-result").selectOption("");
  await expectNoOverflow(page);
  await shot(page, "teacher-tab-texts");

  // ── 進み具合 ──
  await page.getByTestId("admin-tab-progress").click();
  await expect(page.getByTestId("admin-class-table")).toBeVisible();
  await expect(page.getByTestId("admin-class-row")).toHaveCount(6);
  await expectNoOverflow(page);
  await shot(page, "teacher-tab-progress");

  // ── 設定 ──
  await page.getByTestId("admin-tab-settings").click();
  await expect(page.getByTestId("admin-lock")).toBeVisible();
  await expect(page.getByTestId("admin-teacher-name")).toBeVisible();
  await expectNoOverflow(page);
  await shot(page, "teacher-tab-settings");

  expect(errors).toEqual([]);
});

test("答えが まだ 無い クラスは、そう 出る", async ({ page }) => {
  await installFake(page, false);
  await page.goto("/admin");
  await expect(page.getByTestId("admin-answers-empty")).toBeVisible();
  await expect(page.getByTestId("admin-stat-answers")).toContainText("0");
  await page.getByTestId("admin-tab-texts").click();
  await expect(page.getByTestId("admin-answers-empty")).toBeVisible();
  await expect(page.getByTestId("admin-csv")).toHaveCount(0);
  await shot(page, "teacher-tab-empty");
});

test("日報の タブ: 3行の 日報と、まだ 出して いない 学生が 1枚で 見られる", async ({ page }) => {
  await installFake(page, true);
  await page.addInitScript(() => {
    type Row = Record<string, unknown>;
    const f = (window as unknown as { __fakeProgress: { classAnswers: Row[] } }).__fakeProgress;
    const base = f.classAnswers[0]!;
    // 夜中の 0時を またいでも 同じ 日に なる ように、いちばん 新しい 答えの 時刻に そろえる
    const at = new Date(
      Math.max(...f.classAnswers.map((r) => Date.parse(r.created_at as string))),
    ).toISOString();
    const say = (who: string, name: string, row: string, answer: string, n: number) => ({
      ...base,
      id: 9000 + n,
      profile_id: who,
      display_name: name,
      created_at: at,
      kind: "write",
      item_id: `free:nippo-day:${row}`,
      label: "",
      answer,
    });
    f.classAnswers.push(
      say("p1", "ソク", "did", "今日は 電車の 乗り方を 勉強しました。", 1),
      say("p1", "ソク", "learned", "定期券の 使い方が わかりました。", 2),
      say("p1", "ソク", "next", "次は 会社で あいさつを します。", 3),
      say("p2", "ダラ", "did", "今日は 改札まで しました。", 4),
    );
  });
  await page.goto("/admin");
  await page.getByTestId("admin-tab-nippo").click();
  const list = page.getByTestId("admin-nippo-list");
  await expect(list.locator("li")).toHaveCount(2);
  await expect(list).toContainText("ソク");
  await expect(page.getByTestId("admin-nippo-sent")).toContainText("2");
  await expect(page.getByTestId("admin-nippo-missing").locator("li").first()).toBeVisible();
  await expect(page.getByTestId("admin-nippo-missing")).not.toContainText("ソク");
  await page.screenshot({ path: `${SHOTS}/teacher-nippo.png`, fullPage: true });
  const got = page.waitForEvent("download");
  await page.getByTestId("admin-nippo-csv").click();
  const csv = readFileSync((await (await got).path())!, "utf8");
  expect(csv).toContain("定期券の 使い方が わかりました。");
  expect(csv).toContain("ダラ");
});
