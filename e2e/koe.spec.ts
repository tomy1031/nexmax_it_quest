import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";

/**
 * 「声で 言う（1分）」（docs/design/04_ことばと読む補助.md §14）。先生の 端末で 1人ずつ、自分が した ことを 言う。
 * 1. キーが 無い（Live が 使えない）: 先生が 画面の 質問を 読む 形で 3つ → 答えの 画面（文字は 無い）→ 先生が「言えた」→ 次の 人。
 *    欠席・スキップ・別の セットは 別の 記録・読み直しても 残る（DB の 表が まだ 無い ので 先生の 端末だけ）。
 * 2. Gemini（にせ）: ヘンディさんが 3つ 聞いて、文字だけ 残る（DB の 代わりの 表に 入る）。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

const ROSTER = [
  { id: "00000000-0000-4000-8000-000000000001", name: "ソク", avatar: null },
  { id: "00000000-0000-4000-8000-000000000002", name: "ピア", avatar: null },
  { id: "00000000-0000-4000-8000-000000000003", name: "ダラ", avatar: null },
];

type KoeRow = {
  profile_id: string;
  set_id: string;
  record: {
    status: string;
    grade?: string;
    live?: boolean;
    turns: { q: string; heard: string; saved?: string }[];
  };
};

async function teacherSetup(page: Page, extra: Record<string, unknown>, fakeLive?: unknown) {
  await page.addInitScript(
    ([ex, fl]) => {
      const w = window as unknown as Record<string, unknown>;
      // ログインの 代わりの サーバーは、この cookie が ある ときだけ 先生（管理者）と 答える
      document.cookie = "fixture-instructor=1; path=/";
      w.__fakeSpeak = [];
      w.__fakeProgress ??= {
        admin: true,
        rows: [],
        openUntil: {},
        classRows: [],
        classAnswers: [],
        ...(ex as object),
      };
      if (fl) w.__fakeLive = fl;
      localStorage.setItem(
        "nexmax-it-quest:settings",
        JSON.stringify({
          state: { sound: false, furigana: true, quality: "low", geminiKey: "" },
          version: 1,
        }),
      );
    },
    [extra, fakeLive ?? null] as const,
  );
}
async function setup(page: Page, extra: Record<string, unknown> = {}, fakeLive?: unknown) {
  await teacherSetup(page, { jikoRoster: ROSTER, ...extra }, fakeLive);
}

const row = (page: Page, name: string) =>
  page.locator(`[data-testid=jiko-roster-row][data-name="${name}"]`);

test("声で 言う: キーが 無い ときは 先生が 質問を 読む。言えた／もう1回 を 付ける・欠席・読み直しても 残る", async ({
  page,
}) => {
  test.setTimeout(4 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(page);
  await page.goto("/");

  // 管理者の 画面の「宿題」→ 声で 言う（第9週の 質問）
  await page.goto("/admin");
  await page.getByTestId("admin-tab-homework").click();
  const card = page.getByTestId("admin-hw-koe");
  await expect(card).toBeVisible();
  await expect(page.getByTestId("admin-hw-koe-qs")).toContainText("ネオンモール");
  await page.getByTestId("admin-hw-koe-pick").selectOption("k16");
  await expect(page.getByTestId("admin-hw-koe-qs")).toContainText("エラー");
  await page.getByTestId("admin-hw-koe-pick").selectOption("k9");
  await card.scrollIntoViewIfNeeded();
  await card.screenshot({ path: `${SHOTS}/koe-01-card.png` });
  await page.getByTestId("admin-hw-koe-open").click();

  await expect(page.getByTestId("koe-time")).toBeVisible();
  await expect(page.getByTestId("koe-set")).toHaveValue("k9");
  await expect(page.getByTestId("jiko-roster-row")).toHaveCount(3);
  // キーが 無い → ヘンディさんの 代わりに 先生が 質問する
  await expect(page.getByTestId("koe-nokey")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${SHOTS}/koe-02-roster.png` });

  // 順番どおり → ソク。最初に「文字に して 残します。先生が 読みます。」
  await page.getByTestId("koe-pick-order").click();
  await expect(page.getByTestId("jiko-ready-name")).toHaveText("ソク");
  await expect(page.getByTestId("jiko-consent")).toContainText("先生");
  await expect(page.getByTestId("jiko-consent")).toContainText("文字");
  await page.screenshot({ path: `${SHOTS}/koe-03-ready.png` });
  await page.getByTestId("jiko-start").click();

  // 先生が 読む 形（Gemini に つながらない）。質問は 3つ、声で 読み上げる
  const session = page.getByTestId("jiko-session");
  await expect(session).toHaveAttribute("data-phase", "manual");
  await expect(page.getByTestId("jiko-session-fallback")).toBeVisible();
  // ふりがなが 入るので、かなの 所で 見る
  const asks = ["ネオンモール", "でしたか", "がんばりますか"];
  for (let i = 0; i < 3; i += 1) {
    await expect(page.getByTestId("jiko-session-question")).toContainText(asks[i]!);
    if (i === 0) {
      // ヒントは 文の 形だけ（答えは 出さない）
      await page.getByTestId("jiko-session-hint-btn").click();
      await expect(page.getByTestId("jiko-session-hint")).toContainText("＿＿");
      await page.screenshot({ path: `${SHOTS}/koe-04-session.png` });
    }
    await page.getByTestId("jiko-session-next").click();
  }
  const spoken = await page.evaluate(
    () => (window as unknown as { __fakeSpeak: string[] }).__fakeSpeak,
  );
  expect(spoken.length).toBeGreaterThanOrEqual(3);

  // 答えの 画面: 文字は 無い（先生が 読んだ）。点は 付けない。先生が「言えた」
  const grade = page.getByTestId("koe-grade");
  await expect(grade).toBeVisible();
  await expect(page.getByTestId("koe-grade-q")).toHaveCount(3);
  await expect(page.getByTestId("koe-grade-heard").first()).toContainText("先生");
  await expect(page.getByTestId("koe-grade-todo")).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("koe-grade-ok").click();
  await expect(page.getByTestId("koe-grade-ok")).toHaveAttribute("aria-pressed", "true");
  await expect(row(page, "ソク")).toHaveAttribute("data-status", "done");
  await expect(row(page, "ソク").getByTestId("koe-roster-grade")).toHaveAttribute(
    "data-grade",
    "ok",
  );
  // DB の 表は まだ 無い → この 端末だけ
  await expect(page.getByTestId("koe-local")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/koe-05-grade.png` });

  // 次の 人 → ピアは 欠席・ダラは スキップ
  await page.getByTestId("koe-next").click();
  await expect(page.getByTestId("jiko-ready-name")).toHaveText("ピア");
  await page.getByTestId("jiko-status-absent").click();
  await expect(row(page, "ピア")).toHaveAttribute("data-status", "absent");
  await page.getByTestId("koe-pick-order").click();
  await expect(page.getByTestId("jiko-ready-name")).toHaveText("ダラ");
  await page.getByTestId("jiko-status-skip").click();
  await expect(row(page, "ダラ")).toHaveAttribute("data-status", "skip");
  await expect(page.getByTestId("koe-counts")).toContainText("1");

  // 読み直しても 残る（端末）。話し 終わった 人を 押すと 答えの 画面・評価を もう1回 に 変えられる
  await page.reload();
  // 読み直すと 先生か どうかを もう一度 確かめる。CI が 重いと 5秒を こえる
  await expect(row(page, "ソク")).toHaveAttribute("data-status", "done", { timeout: 30_000 });
  await expect(row(page, "ピア")).toHaveAttribute("data-status", "absent");
  await row(page, "ソク").click();
  await expect(page.getByTestId("koe-grade")).toBeVisible();
  await page.getByTestId("koe-grade-again").click();
  await expect(row(page, "ソク").getByTestId("koe-roster-grade")).toHaveAttribute(
    "data-grade",
    "again",
  );

  // 別の セット（第16週）は 別の 記録
  await page.getByTestId("koe-set").selectOption("k16");
  await expect(row(page, "ソク")).toHaveAttribute("data-status", "todo");
  await expect(page.locator("[data-testid=koe-roster-grade]")).toHaveCount(0);
  await page.getByTestId("koe-pick-order").click();
  await page.getByTestId("jiko-start").click();
  await expect(page.getByTestId("jiko-session-question")).toContainText("エラー");
  await page.getByTestId("jiko-session-cancel").click();
  await expect(page.getByTestId("jiko-ready")).toBeVisible();
  expect(errors).toEqual([]);
});

test("声で 言う: Gemini（にせ）の ヘンディさんが 3つ 聞いて、文字だけ 残る", async ({ page }) => {
  test.setTimeout(3 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await setup(
    page,
    { koeRows: [] },
    {
      answers: ["ポイントの計算を作りました", "仕様書が長くて大変でした", "次は質問をがんばります"],
      reply: "いいですね",
      tool: "save_answer",
    },
  );
  await page.goto("/");
  await page.goto("/admin/koe?set=k9");
  await expect(page.getByTestId("jiko-roster-row")).toHaveCount(3, { timeout: 30_000 });
  await page.getByTestId("koe-pick-order").click();
  await page.getByTestId("jiko-start").click();
  const mic = page.getByTestId("jiko-session-mic");
  for (let i = 0; i < 3; i += 1) {
    await expect(mic).toHaveAttribute("data-phase", "listen", { timeout: 10_000 });
    await mic.dispatchEvent("pointerdown");
    await expect(mic).toHaveAttribute("data-phase", "talking");
    await mic.dispatchEvent("pointerdown");
    if (i === 0)
      await expect(page.getByTestId("jiko-session-heard")).toContainText("ポイント", {
        timeout: 10_000,
      });
  }
  await expect(page.getByTestId("koe-grade")).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId("koe-grade-heard").nth(1)).toContainText("仕様書");
  await page.screenshot({ path: `${SHOTS}/koe-06-live-grade.png` });
  await page.getByTestId("koe-grade-ok").click();
  // DB の 代わりの 表に 入る（文字・状態・評価。声は 無い）
  const rows = await page.evaluate(
    () => (window as unknown as { __fakeProgress: { koeRows: KoeRow[] } }).__fakeProgress.koeRows,
  );
  const sok = rows.find((r) => r.profile_id === ROSTER[0]!.id && r.set_id === "k9");
  expect(sok?.record.status).toBe("done");
  expect(sok?.record.grade).toBe("ok");
  expect(sok?.record.live).toBe(true);
  expect(sok?.record.turns.map((x) => x.q)).toEqual(["what", "hard", "next"]);
  expect(sok?.record.turns[0]?.heard).toContain("ポイント");
  await expect(page.getByTestId("koe-local")).toHaveCount(0);
  expect(errors).toEqual([]);
});
