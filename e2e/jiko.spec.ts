import { test } from "./auth-fixture-page";
import { expect, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { fillJikoPrep, fillJikoPrepFree } from "./jiko-common";

/**
 * 入社式の 自己紹介（docs/design/17_自己紹介.md）。
 * 1. 学生: 社長の 話の あとに 準備（テンプレート → 文が できる）→ 答えの 記録に 送る →
 *    自己紹介タイムを 聞く（先生が 選んだ 人の 食べ物を 絵から 選ぶ）→ 先生が「次へ 進む」を 押すと 学生の 画面が 進む。
 * 2. 先生: 自己紹介タイム（Gemini は にせ）で 学生を 選んで 5つの 質問 → はくしゅ → 終わった。スキップ・欠席・
 *    欠席の 学生は 準備から（先生が 質問する 形）→ 途中で「次へ 進む」→ 残りは 後日 → 記録が 先生の 画面に 出る。
 */

const SHOTS = "e2e-screens";
mkdirSync(SHOTS, { recursive: true });

type Play = {
  sectionId: string;
  line: { text: string; who: string } | null;
  tip: string | null;
  panel: { id: string; mode?: string } | null;
  waitingFor: string | null;
  wordPreview: string[] | null;
  wordCheck: string[] | null;
};
type Q = Record<string, (x?: unknown) => unknown> & { play: () => Play };
type AnswerRow = { item_id: string; answer: string; kind: string; result: string; label: string };
type Fake = {
  answers?: AnswerRow[];
  jikoLive?: Record<string, unknown> | null;
  jikoRows?: {
    id: string;
    status: string;
    turns: { q: string; heard: string; saved?: string }[];
    live?: boolean;
    prep: unknown;
  }[];
};

const play = (page: Page) =>
  page.evaluate(() => (window as unknown as { __quest: Q }).__quest.play());
const quest = (page: Page, fn: string, arg?: unknown) =>
  page.evaluate(([f, a]) => (window as unknown as { __quest: Q }).__quest[f as string]?.(a), [
    fn,
    arg,
  ] as const);
const fake = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __fakeProgress: Fake }).__fakeProgress,
  ) as Promise<Fake>;

const STUDENT_ID = "00000000-0000-4000-8000-000000000001";
const ROSTER = [
  { id: STUDENT_ID, name: "ソク", avatar: null },
  { id: "00000000-0000-4000-8000-000000000002", name: "ピア", avatar: null },
  { id: "00000000-0000-4000-8000-000000000003", name: "ダラ", avatar: null },
];

async function studentSetup(page: Page, fakeExtra: Record<string, unknown> = {}) {
  await page.addInitScript((ex) => {
    const { admin, ...progress } = ex;
    if (admin) document.cookie = "fixture-instructor=1; path=/";
    (window as unknown as { __fakeProgress: unknown }).__fakeProgress = {
      rows: [],
      openUntil: {},
      ...progress,
    };
    (window as unknown as { __fakeLive: unknown }).__fakeLive = { answers: [] };
    localStorage.setItem(
      "nexmax-it-quest:settings",
      JSON.stringify({
        state: { sound: false, furigana: true, quality: "low", geminiKey: "" },
        version: 1,
      }),
    );
  }, fakeExtra);
  await page.goto("/");
  await page.evaluate(() => {
    const raw = localStorage.getItem("nexmax-it-quest:game");
    const g = raw ? JSON.parse(raw) : { state: {}, version: 3 };
    g.state.profile = { name: "ソク ピセット", nickname: "ソク", hasPhoto: false };
    localStorage.setItem("nexmax-it-quest:game", JSON.stringify(g));
  });
  await page.goto("/stages");
  await page.goto(`/stage/stage1?fast=1&from=s15-hall`);
  await page.waitForFunction(() => Boolean((window as unknown as { __quest?: unknown }).__quest));
}

/** 台本を 進めて、その 画面が 出るまで 待つ（ほかの 画面は 閉じる）。 */
async function until(page: Page, panelId: string, said: string[] = []) {
  const end = Date.now() + 150_000;
  while (Date.now() < end) {
    const p = await play(page);
    if (p.panel?.id === panelId) return;
    if (p.wordPreview || p.wordCheck) {
      await quest(page, "closeWords");
      continue;
    }
    if (p.panel) {
      await quest(page, "closePanel");
      await page.waitForTimeout(200);
      continue;
    }
    if (p.line || p.tip) {
      if (p.line && said[said.length - 1] !== p.line.text) said.push(p.line.text);
      if (p.tip) await page.getByTestId("tip-close").click();
      else await quest(page, "advance");
      await page.waitForTimeout(60);
      continue;
    }
    if (p.waitingFor) {
      await quest(page, "emit", p.waitingFor);
      await page.waitForTimeout(200);
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error(`${panelId} が 出ない（${said.slice(-2).join(" / ")}）`);
}

async function teacherSetup(page: Page, extra: Record<string, unknown> = {}, fakeLive?: unknown) {
  await page.addInitScript(
    ([ex, fl]) => {
      const w = window as unknown as { __fakeProgress?: unknown; __fakeLive?: unknown };
      document.cookie = "fixture-instructor=1; path=/";
      w.__fakeProgress ??= {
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

test("自己紹介: 準備で 文が できる → 聞く 問題 → 先生の「次へ 進む」で 学生の 画面が 進む", async ({
  page,
  openSecondPage,
}) => {
  test.setTimeout(5 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await studentSetup(page);
  const said: string[] = [];
  await until(page, "jiko-prep", said);
  // 社長の 話と ヘンディさんの 確かめの あと
  expect(said).toContain("次は、みなさんの 自己紹介です。");
  await fillJikoPrep(page, { shots: `${SHOTS}/jiko-prep` });
  await expect(page.getByTestId("jiko-prep")).toHaveCount(0);

  await until(page, "jiko-listen", said);
  expect(said).toContain("自己紹介を おねがいします。");
  await expect(page.getByTestId("jiko-listen")).toBeVisible();
  await expect(page.getByTestId("jiko-listen-wait")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/jiko-listen-01-wait.png` });

  // 準備の 答えが 答えの 記録に 送られた（場面が かわると 送る。ここでは 待つ）
  await page.waitForTimeout(10_500);
  const rows = ((await fake(page)).answers ?? []).filter((r) => r.item_id.startsWith("free:jiko:"));
  expect(rows.find((r) => r.item_id === "free:jiko:prep:food")?.answer).toBe(
    "日本の 食べ物では、すしが 好きです。",
  );
  expect(rows.find((r) => r.item_id === "free:jiko:prep:like")?.answer).toBe(
    "日本の アニメが 好きです。とくに ドラえもんが 好きです。",
  );
  expect(rows.find((r) => r.item_id === "free:jiko:prep:all")?.answer).toMatch(
    /^おはようございます。 ソクと もうします。.*どうぞ よろしく おねがいします。$/,
  );
  expect(rows.find((r) => r.item_id === "free:jiko:prep:cards")?.answer).toContain("food=sushi");

  // 先生の 端末（同じ ブラウザの 別の ページ。にせの DB は ページごとなので、今の 様子を 学生の ページへ 写す）
  const teacher = await openSecondPage(page);
  teacher.on("pageerror", (e) => errors.push(e.message));
  const prepRows = rows.map((r, i) => ({
    ...r,
    id: i + 1,
    profile_id: ROSTER[1]!.id,
    display_name: "ピア",
    stage_id: "stage1",
    section_id: "s15-jiko",
    try: 1,
    judge: "rule",
    created_at: new Date(Date.now() - 1000).toISOString(),
  }));
  await teacherSetup(teacher, { jikoRoster: ROSTER, classAnswers: prepRows, jikoRows: [] });
  await teacher.goto("/admin/jiko");
  // CI の 重い ときは、先生か どうかを 確かめる 間 5秒を こえる ことが ある
  await expect(teacher.getByTestId("jiko-roster-row")).toHaveCount(3, { timeout: 30_000 });
  // ピアさん（準備で すしを 選んだ）を 選ぶ
  await teacher.getByTestId("jiko-roster-row").filter({ hasText: "ピア" }).click();
  await expect(teacher.getByTestId("jiko-ready-name")).toHaveText("ピア");
  const live1 = (await fake(teacher)).jikoLive;
  expect(live1).toMatchObject({ speakerName: "ピア", food: "sushi" });
  await page.evaluate((l) => {
    (window as unknown as { __fakeProgress: Fake }).__fakeProgress.jikoLive = l;
  }, live1);

  // 学生の 画面: 今 話して いる 人と、食べ物の 絵の 問題（数秒ごとに 読みに 行く）
  await expect(page.getByTestId("jiko-listen-speaker")).toBeVisible({ timeout: 8000 });
  await expect(page.getByTestId("jiko-listen-speaker")).toContainText("ピア");
  await expect(page.locator("[data-testid^=jiko-listen-option-]")).toHaveCount(3);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/jiko-listen-02-quiz.png` });
  await page.locator("[data-testid^=jiko-listen-option-]:not([data-correct])").first().click();
  await expect(page.getByTestId("jiko-listen-ng")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/jiko-listen-03-ng.png` });

  // 自分の 番の とき
  await page.evaluate((id) => {
    const f = (window as unknown as { __fakeProgress: Fake }).__fakeProgress;
    f.jikoLive = { ...(f.jikoLive ?? {}), speakerId: id, speakerName: "ソク" };
  }, STUDENT_ID);
  await expect(page.getByTestId("jiko-listen-me")).toBeVisible({ timeout: 8000 });
  await page.screenshot({ path: `${SHOTS}/jiko-listen-04-me.png` });

  // 先生が 途中で「次へ 進む」（確かめ → はい）→ 残りは 後日
  await teacher.getByTestId("jiko-release").click();
  await expect(teacher.getByTestId("jiko-release-confirm")).toBeVisible();
  await teacher.getByTestId("jiko-release").click();
  await expect(teacher.getByTestId("jiko-released")).toBeVisible();
  await expect(teacher.locator("[data-testid=jiko-roster-row][data-status=later]")).toHaveCount(3);
  const live2 = (await fake(teacher)).jikoLive;
  expect(live2?.releasedAt).toBeTruthy();
  await page.evaluate((l) => {
    (window as unknown as { __fakeProgress: Fake }).__fakeProgress.jikoLive = l;
  }, live2);
  await expect(page.getByTestId("jiko-listen-released")).toBeVisible({ timeout: 8000 });
  await page.screenshot({ path: `${SHOTS}/jiko-listen-05-released.png` });
  // 学生の 画面は 次へ（ヘンディさんの お礼）
  await expect(page.getByTestId("jiko-listen")).toHaveCount(0, { timeout: 5000 });
  // 先生の「次へ 進む」で 日報が 開く（docs/design/05_先生の画面.md §14）。「あとで 書く」で 閉じて 続きへ
  await expect(page.getByTestId("nippo-day-teacher")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/jiko-listen-06-nippo.png` });
  await page.getByTestId("nippo-day-later").click();
  await expect(page.getByTestId("nippo-day")).toHaveCount(0);
  const end = Date.now() + 30_000;
  let next = false;
  while (Date.now() < end && !next) {
    const p = await play(page);
    if (p.line?.text.includes("みなさん、ありがとう")) next = true;
    else if (p.line) await quest(page, "advance");
    await page.waitForTimeout(120);
  }
  expect(next).toBe(true);
  // 聞く 問題の 答えも 記録に 残る
  await page.waitForTimeout(10_500);
  const listen = ((await fake(page)).answers ?? []).find((r) => r.item_id === "jiko:listen:food");
  expect(listen?.result).toBe("ng");
  expect(errors).toEqual([]);
});

test("自己紹介タイム: 先生の 端末で 5つ 聞いて はくしゅ。スキップ・欠席は 準備から・途中で 次へ → 記録が 出る", async ({
  page,
}) => {
  test.setTimeout(5 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const now = Date.now();
  const prep = (id: string, name: string, item: string, answer: string, k: number) => ({
    id: k,
    profile_id: id,
    display_name: name,
    stage_id: "stage1",
    section_id: "s15-jiko",
    kind: "write",
    item_id: item,
    label: "",
    answer,
    result: "ok",
    try: 1,
    judge: "rule",
    created_at: new Date(now - 60_000).toISOString(),
  });
  const S = ROSTER[0]!.id;
  const classAnswers = [
    prep(S, "ソク", "free:jiko:prep:name", "ソクと もうします。", 1),
    prep(S, "ソク", "free:jiko:prep:major", "ITを 勉強して います。", 2),
    prep(S, "ソク", "free:jiko:prep:food", "日本の 食べ物では、ラーメンが 好きです。", 3),
    prep(
      S,
      "ソク",
      "free:jiko:prep:like",
      "日本の アニメが 好きです。とくに ドラえもんが 好きです。",
      4,
    ),
    prep(S, "ソク", "free:jiko:prep:place", "日本で 京都に 行きたいです。花見を したいです。", 5),
    prep(S, "ソク", "free:jiko:prep:cards", "food=ramen like=anime place=kyoto", 6),
  ];
  await teacherSetup(
    page,
    { jikoRoster: ROSTER, classAnswers, jikoRows: [] },
    {
      answers: [
        "ソクともうします",
        "ITを勉強しています",
        "ラーメンが好きです",
        "アニメが好きですドラえもんが好きです",
        "京都に行きたいです",
      ],
      reply: "いいですね",
      tool: "save_answer",
    },
  );
  // 管理者の 画面の「自己紹介」タブから 開く
  await page.goto("/admin");
  await page.getByTestId("admin-tab-jiko").click();
  await expect(page.getByTestId("admin-jiko")).toBeVisible();
  await page.getByTestId("admin-jiko-open").click();
  await expect(page.getByTestId("jiko-time")).toBeVisible();
  await expect(page.getByTestId("jiko-roster-row")).toHaveCount(3);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/jiko-time-01-roster.png` });

  // 順番どおり → ソク
  await page.getByTestId("jiko-pick-order").click();
  await expect(page.getByTestId("jiko-ready-name")).toHaveText("ソク");
  await expect(page.getByTestId("jiko-consent")).toBeVisible();
  await expect(page.getByTestId("jiko-ready-face")).toBeVisible({ timeout: 20_000 });
  await page.screenshot({ path: `${SHOTS}/jiko-time-02-ready.png` });
  await page.getByTestId("jiko-start").click();
  await expect(page.getByTestId("jiko-session")).toBeVisible();

  for (let i = 0; i < 5; i += 1) {
    const mic = page.getByTestId("jiko-session-mic");
    await expect(mic).toHaveAttribute("data-phase", "listen", { timeout: 10_000 });
    if (i === 1) {
      // もう一度 聞く（ゆっくり）と、ヒント（準備の 文）
      await page.getByTestId("jiko-session-again").click();
      await expect(mic).toHaveAttribute("data-phase", "listen", { timeout: 10_000 });
      await page.getByTestId("jiko-session-hint-btn").click();
      await expect(page.getByTestId("jiko-session-hint")).toHaveText(/勉強/);
      await page.screenshot({ path: `${SHOTS}/jiko-time-03-hint.png` });
    }
    await mic.dispatchEvent("pointerdown");
    await expect(mic).toHaveAttribute("data-phase", "talking");
    await mic.dispatchEvent("pointerdown");
    if (i === 0) {
      await expect(page.getByTestId("jiko-session-heard")).toHaveText(/ソク/);
      await expect(page.getByTestId("jiko-session-reply")).toBeVisible();
      await page.screenshot({ path: `${SHOTS}/jiko-time-04-answer.png` });
    }
  }
  await expect(page.getByTestId("jiko-clap")).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SHOTS}/jiko-time-05-clap.png` });
  const sok = (await fake(page)).jikoRows?.find((r) => r.id === S);
  expect(sok?.status).toBe("done");
  expect(sok?.live).toBe(true);
  expect(sok?.turns).toHaveLength(5);
  expect(sok?.turns[2]).toMatchObject({
    q: "food",
    heard: "ラーメンが好きです",
    saved: "ラーメンが好きです",
  });

  // ピア: スキップ（後ろに 回す）→ 次は ダラ
  await page.getByTestId("jiko-clap-next").click();
  await expect(page.getByTestId("jiko-ready-name")).toHaveText("ピア");
  await page.getByTestId("jiko-status-skip").click();
  await expect(page.locator("[data-testid=jiko-roster-row][data-name=ピア]")).toHaveAttribute(
    "data-status",
    "skip",
  );
  await page.getByTestId("jiko-pick-order").click();
  await expect(page.getByTestId("jiko-ready-name")).toHaveText("ダラ");
  // ダラは 欠席（準備も まだ）→ やる ときは 準備から。Gemini を 切って 先生が 質問する 形
  await page.getByTestId("jiko-status-absent").click();
  await page.getByTestId("jiko-set-live").click();
  await expect(page.getByTestId("jiko-start")).toBeVisible();
  await page.getByTestId("jiko-start").click();
  // 準備は はじめの 形（自分で 書く）。ヒントは 押した ときだけ
  await fillJikoPrepFree(page, { shots: `${SHOTS}/jiko-prep` });
  await expect(page.getByTestId("jiko-session")).toHaveAttribute("data-phase", "manual");
  await page.screenshot({ path: `${SHOTS}/jiko-time-06-manual.png` });
  for (let i = 0; i < 5; i += 1) await page.getByTestId("jiko-session-next").click();
  await expect(page.getByTestId("jiko-clap")).toBeVisible();
  const dara = (await fake(page)).jikoRows?.find((r) => r.id === ROSTER[2]!.id);
  expect(dara?.status).toBe("done");
  expect(dara?.live).toBe(false);
  expect(dara?.prep).toBeTruthy();

  // 「次へ 進む」: まだ スキップの 人が いるので 確かめる → はい → ピアは 後日
  await expect(page.getByTestId("jiko-release")).toHaveAttribute("data-settled", "false");
  await page.getByTestId("jiko-release").click();
  await expect(page.getByTestId("jiko-release-confirm")).toBeVisible();
  await page.getByTestId("jiko-release").click();
  await expect(page.getByTestId("jiko-released")).toBeVisible();
  await expect(page.locator("[data-testid=jiko-roster-row][data-name=ピア]")).toHaveAttribute(
    "data-status",
    "later",
  );
  await page.screenshot({ path: `${SHOTS}/jiko-time-07-released.png` });
  expect((await fake(page)).jikoLive?.releasedAt).toBeTruthy();

  // 管理者の 画面の 記録（準備の 文と 話した 文を ならべる）
  await page.getByTestId("jiko-back").click();
  await page.getByTestId("admin-tab-jiko").click();
  const rec = page.locator("[data-testid=admin-jiko-record][data-name=ソク]");
  await expect(rec).toBeVisible();
  await expect(rec).toHaveAttribute("data-status", "done");
  await expect(rec.getByTestId("admin-jiko-prep").nth(2)).toContainText("ラーメンが");
  // ふりがな 付きなので「好（す）き」の 形で 読める
  await expect(rec.getByTestId("admin-jiko-said").nth(2)).toContainText(/ラーメンが好す?きです/);
  await expect(rec.getByTestId("admin-jiko-said").nth(2)).toContainText("いいですね");
  await expect(
    page
      .locator("[data-testid=admin-jiko-record][data-name=ダラ] [data-testid=admin-jiko-said]")
      .first(),
  ).toContainText("文字");
  await expect(page.locator("[data-testid=admin-jiko-record][data-name=ピア]")).toHaveAttribute(
    "data-status",
    "later",
  );
  await rec.scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${SHOTS}/jiko-time-08-records.png`, fullPage: true });
  expect(errors).toEqual([]);
});

test("自己紹介タイム: DB に 表が まだ 無い ときも 先生の 端末だけで 動く（学生は「先に 進む」で 進める）", async ({
  page,
  openSecondPage,
}) => {
  test.setTimeout(3 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await teacherSetup(page, { jikoRoster: ROSTER.slice(0, 1), jikoMissing: true });
  await page.goto("/admin/jiko");
  await expect(page.getByTestId("jiko-local")).toBeVisible();
  await expect(page.getByTestId("jiko-nokey")).toBeVisible();
  await page.getByTestId("jiko-pick-random").click();
  await expect(page.getByTestId("jiko-ready-name")).toHaveText("ソク");
  await page.getByTestId("jiko-status-later").click();
  // 全員 後日 → 「全員 終わりました」の 形
  await expect(page.getByTestId("jiko-release")).toHaveAttribute("data-settled", "true");
  await page.screenshot({ path: `${SHOTS}/jiko-time-09-local.png` });
  // 記録は この 端末に 残る（開き直しても 後日）
  await page.reload();
  await expect(page.locator("[data-testid=jiko-roster-row][data-name=ソク]")).toHaveAttribute(
    "data-status",
    "later",
  );
  await page.getByTestId("jiko-release").click();
  await expect(page.getByTestId("jiko-released")).toBeVisible();

  // 学生: 表が 無い ときは 先生の 画面を 見る ように 出て、「先に 進む」で 進める
  const student = await openSecondPage(page);
  student.on("pageerror", (e) => errors.push(e.message));
  await studentSetup(student);
  await student.evaluate(() => {
    (window as unknown as { __fakeProgress: { jikoMissing: boolean } }).__fakeProgress.jikoMissing =
      true;
  });
  await until(student, "jiko-prep");
  await quest(student, "closePanel");
  await until(student, "jiko-listen");
  await expect(student.getByTestId("jiko-listen")).toHaveAttribute("data-state", "missing", {
    timeout: 8000,
  });
  await student.screenshot({ path: `${SHOTS}/jiko-listen-06-missing.png` });
  await student.getByTestId("jiko-listen-skip").click();
  await expect(student.getByTestId("jiko-listen")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("ストーリーの 中の 自己紹介タイム: 先生の 端末で「自己紹介を おねがいします」の あとに 開き、「次へ 進む」で 先生の ストーリーも 進む", async ({
  page,
}) => {
  test.setTimeout(5 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // 先生（管理者）が 自分の 端末で ストーリーを 進める
  await studentSetup(page, {
    admin: true,
    classRows: [],
    classAnswers: [],
    jikoRoster: ROSTER,
    jikoRows: [],
  });
  const said: string[] = [];
  await until(page, "jiko-prep", said);
  await quest(page, "closePanel");
  await until(page, "jiko-listen", said);
  expect(said).toContain("自己紹介を おねがいします。");
  // その 場で 自己紹介タイムが 開く（管理者の 画面と 同じ 物）
  const time = page.getByTestId("jiko-time");
  await expect(time).toBeVisible({ timeout: 15_000 });
  await expect(time).toHaveAttribute("data-where", "story");
  await expect(page.getByTestId("jiko-roster-row")).toHaveCount(3);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/jiko-story-01-time.png` });

  // 「聞く 画面へ」で 閉じても、聞く 画面の ボタンから もう一度 開ける
  await page.getByTestId("jiko-back").click();
  await expect(time).toHaveCount(0);
  await expect(page.getByTestId("jiko-listen")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/jiko-story-02-listen.png` });
  await page.getByTestId("jiko-listen-open-time").click();
  await expect(time).toBeVisible();

  // 1人 選んで 後日に して、「次へ 進む」（確かめ → はい）→ 先生の ストーリーも 続きへ
  await page.getByTestId("jiko-pick-order").click();
  await expect(page.getByTestId("jiko-ready-name")).toHaveText("ソク");
  await page.getByTestId("jiko-release").click();
  await expect(page.getByTestId("jiko-release-confirm")).toBeVisible();
  await page.getByTestId("jiko-release").click();
  await expect(page.getByTestId("jiko-released")).toBeVisible();
  expect((await fake(page)).jikoLive?.releasedAt).toBeTruthy();
  await expect(time).toHaveCount(0, { timeout: 5000 });
  await expect(page.getByTestId("jiko-listen")).toHaveCount(0);
  const end = Date.now() + 30_000;
  let next = false;
  while (Date.now() < end && !next) {
    const p = await play(page);
    if (p.line?.text.includes("みなさん、ありがとう")) next = true;
    else if (p.line) await quest(page, "advance");
    await page.waitForTimeout(120);
  }
  expect(next).toBe(true);
  expect(errors).toEqual([]);
});

type FakeLive = { cut?: number; ends?: number };
const fakeLive = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __fakeLive: FakeLive }).__fakeLive,
  ) as Promise<FakeLive>;

const S_PREP = (now: number) =>
  ["name", "major", "food", "like", "place"].map((q, k) => ({
    id: k + 1,
    profile_id: ROSTER[0]!.id,
    display_name: "ソク",
    stage_id: "stage1",
    section_id: "s15-jiko",
    kind: "write",
    item_id: `free:jiko:prep:${q}`,
    label: "",
    answer: `${q} の 文`,
    result: "ok",
    try: 1,
    judge: "rule",
    created_at: new Date(now - 60_000).toISOString(),
  }));

test("自己紹介タイムの 声: 声を 最後まで 聞いてから マイク・関数の あとの turn・遅れて 来る 文字でも 切れない", async ({
  page,
}) => {
  test.setTimeout(3 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await teacherSetup(
    page,
    { jikoRoster: ROSTER.slice(0, 1), classAnswers: S_PREP(Date.now()), jikoRows: [] },
    {
      answers: ["ソクです", "ITです", "すしです", "アニメです", "京都です"],
      reply: "いいですね",
      tool: "save_answer",
      // 本物に 近い 遅れ: 声は 4秒 鳴る（turn は その 前に 来る。短いと 遅い 機械で 確かめる 前に 鳴り終わる）・関数の すぐ あとに turn・文字は 0.8秒 遅れる
      slow: { speakMs: 4000, heardLateMs: 800, turnBeforeReply: true },
    },
  );
  await page.goto("/admin/jiko");
  await page.getByTestId("jiko-pick-order").click();
  await page.getByTestId("jiko-start").click();
  const mic = page.getByTestId("jiko-session-mic");
  for (let i = 0; i < 5; i += 1) {
    // 質問の 声が 鳴って いる 間は マイクを 押せない（押しても 声を 切らない）
    await expect(mic).toHaveAttribute("data-phase", "asking", { timeout: 10_000 });
    await page.waitForTimeout(500);
    await expect(mic).toBeDisabled();
    await mic.dispatchEvent("pointerdown");
    await expect(mic).toHaveAttribute("data-phase", "asking");
    // 声が 鳴り終わったら 押せる・「マイクの 近くで」
    await expect(mic).toHaveAttribute("data-phase", "listen", { timeout: 10_000 });
    await expect(page.getByTestId("jiko-session-mic-near")).toBeVisible();
    if (i === 0) await page.screenshot({ path: `${SHOTS}/jiko-voice-01-listen.png` });
    await mic.dispatchEvent("pointerdown");
    await expect(mic).toHaveAttribute("data-phase", "talking");
    await mic.dispatchEvent("pointerdown");
    // 反応の 声が 鳴り終わる まで 次の 質問に 進まない
    await expect(page.getByTestId("jiko-session-reply")).toContainText("いいですね", {
      timeout: 10_000,
    });
    await expect(page.getByTestId("jiko-session-unheard")).toHaveCount(0);
  }
  await expect(page.getByTestId("jiko-clap")).toBeVisible({ timeout: 15_000 });
  expect((await fakeLive(page)).cut ?? 0).toBe(0);
  const sok = (await fake(page)).jikoRows?.find((r) => r.id === ROSTER[0]!.id);
  expect(sok?.turns).toHaveLength(5);
  // 遅れて 来た 文字も、関数の あとの 反応も 記録に 入る
  expect(sok?.turns[2]).toMatchObject({ q: "food", heard: "すしです", saved: "すしです" });
  for (const turn of sok?.turns ?? []) {
    expect(turn.heard).not.toBe("");
    expect((turn as { reply?: string }).reply).toBe("いいですね");
  }
  expect(errors).toEqual([]);
});

test("自己紹介タイムの 声: Gemini が 途中で 切れたら、切れた ことを 出して 先生が 質問する 形に なる（答えは 残る）", async ({
  page,
}) => {
  test.setTimeout(3 * 60 * 1000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await teacherSetup(
    page,
    { jikoRoster: ROSTER.slice(0, 1), classAnswers: S_PREP(Date.now()), jikoRows: [] },
    { answers: ["ソクです", "ITです"], reply: "いいですね", tool: "save_answer", dropAfter: 2 },
  );
  await page.goto("/admin/jiko");
  await page.getByTestId("jiko-pick-order").click();
  await page.getByTestId("jiko-start").click();
  const mic = page.getByTestId("jiko-session-mic");
  for (let i = 0; i < 2; i += 1) {
    await expect(mic).toHaveAttribute("data-phase", "listen", { timeout: 10_000 });
    await mic.dispatchEvent("pointerdown");
    await expect(mic).toHaveAttribute("data-phase", "talking");
    await mic.dispatchEvent("pointerdown");
  }
  // 2つ目の 答えの あとで 切れる → 切れた ことが 出て、3つ目の 質問を 先生が 読む 形
  await expect(page.getByTestId("jiko-session-dropped")).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId("jiko-session")).toHaveAttribute("data-phase", "manual");
  // ふりがなの 文字が 間に 入る（食た べ物もの）
  await expect(page.getByTestId("jiko-session-question")).toContainText(/食(た)?べ物/);
  await page.screenshot({ path: `${SHOTS}/jiko-voice-02-dropped.png` });
  for (let i = 0; i < 3; i += 1) await page.getByTestId("jiko-session-next").click();
  await expect(page.getByTestId("jiko-clap")).toBeVisible();
  const sok = (await fake(page)).jikoRows?.find((r) => r.id === ROSTER[0]!.id);
  expect(sok?.turns).toHaveLength(5);
  expect(sok?.turns[0]?.heard).toBe("ソクです");
  // 切れる 直前の 答えも 残る
  expect(sok?.turns[1]?.heard).toBe("ITです");
  expect(errors).toEqual([]);
});
