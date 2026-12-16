import clientsJson from "@content/clients.json";
import homeworkJson from "@content/homework.json";
import type {
  Dictation,
  HomeworkData,
  Skit,
  SpeakSet,
  SummaryTest,
  WordEntry,
  WordSet,
} from "@/content/schema";
import {
  HAS_KANJI,
  meaningOptions,
  readingOf,
  WORD_SETS,
  type WordTestQuestion,
} from "@/lib/word-sets";
import { codeMatches, localDay, testCode } from "@/lib/test-code";
import { wordById } from "@/lib/words";

export { codeMatches, localDay, testCode };

/**
 * 宿題の 材料（docs/design/04_ことばと読む補助.md §13）。画面に よらない 計算だけ（tests/homework.test.ts）。
 * 家では 覚えるだけ、確かめるのは 教室（ほかの AI で ズルが できない 物だけ）。
 * - 単語 テスト・まとめの テストは、先生が 教室で 言う「テストの 番号」（4けた）を 入れた 日だけ 受けられる。
 *   番号は テストと 日付から 決まる（DB が 要らない）。家で 受ける 練習（今日の 5問）とは 分ける。
 * - スキット: 台本を 覚えて、教室で ペアで 言う。役は 当日 くじで 決める（両方の 役を 覚える）。
 * - 書き取り: 先生が 読む 3文を 紙に 書く（アプリに 入力させない）。
 * - 声で 言う（1分）: 先生の 端末で 1人ずつ、自分が した ことを 言う（§14。画面は src/app/admin/KoeTime.tsx）。
 */

export const HOMEWORK = homeworkJson as HomeworkData;

/** お客さまの 会社の 名前（仮の 名前。content/clients.json の 1か所だけに 書く）。 */
export const CLIENT_NAME: string = clientsJson.name;

/** 台本の %client% に お客さまの 会社の 名前を 入れる。 */
export const withClient = (text: string, client: string = CLIENT_NAME) =>
  text.replaceAll("%client%", client);

function skitWithClient(s: Skit): Skit {
  return {
    ...s,
    scene: withClient(s.scene),
    ...(s.teacherNote ? { teacherNote: withClient(s.teacherNote) } : {}),
    roles: s.roles.map((r) => ({ ...r, name: withClient(r.name), label: withClient(r.label) })),
    lines: s.lines.map((l) => ({ ...l, text: withClient(l.text) })),
  };
}

/** まとめの テスト（出す セットを 決めた あと）。 */
export type Summary = SummaryTest & { sets: string[] };

/**
 * まとめの テストに 出す セット。sets が あれば それ、無ければ 単語 テストの 番号が upTo 以下の セット 全部
 * （まだ 入って いない 週が あっても、ある セットだけで 作る）。
 */
export function summarySets(m: SummaryTest, sets: readonly WordSet[] = WORD_SETS): string[] {
  if (m.sets) return m.sets;
  const upTo = m.upTo ?? m.week - 1;
  return sets.filter((s) => s.test <= upTo).map((s) => s.id);
}

export const SKITS: Skit[] = HOMEWORK.skits.map(skitWithClient);
export const DICTATIONS: Dictation[] = HOMEWORK.dictations;
export const SUMMARIES: Summary[] = HOMEWORK.summaries.map((m) => ({ ...m, sets: summarySets(m) }));
export const SPEAKS: SpeakSet[] = HOMEWORK.speaks ?? [];
export const speakById = (id: string) => SPEAKS.find((k) => k.id === id);

export const skitById = (id: string) => SKITS.find((s) => s.id === id);
export const dictationById = (id: string) => DICTATIONS.find((d) => d.id === id);
export const summaryById = (id: string) => SUMMARIES.find((m) => m.id === id);

// ── テストの 番号（先生が 開いた 時だけ 受けられる） ──

const OPEN_KEY = "nexmax-it-quest:wtest-open";

function readOpen(): Record<string, string> {
  try {
    const v = JSON.parse(localStorage.getItem(OPEN_KEY) ?? "{}") as unknown;
    return v && typeof v === "object" ? (v as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/** 今日 この テストを 開いたか（番号を 入れた 日だけ。次の 日は また 番号が 要る）。 */
export function isTestOpen(testId: string, now: Date): boolean {
  return readOpen()[testId] === localDay(now);
}

/** 番号が 合った ことを 端末に 残す（読み直しても 続けられる）。 */
export function markTestOpen(testId: string, now: Date): void {
  try {
    localStorage.setItem(OPEN_KEY, JSON.stringify({ ...readOpen(), [testId]: localDay(now) }));
  } catch {
    // 残せなくても テストは 受けられる（読み直すと もう一度 番号が 要る）
  }
}

// ── まとめの テスト ──

/** まとめの テストの ことば（出す セットの 全部。意味の 選ぶ ものも ここから）。 */
export function summarySet(m: Summary): WordSet {
  const sets = m.sets.map((id) => WORD_SETS.find((s) => s.id === id)).filter(Boolean) as WordSet[];
  return {
    id: m.id,
    label: m.label,
    title: m.title,
    case: m.title,
    test: m.test,
    words: sets.flatMap((s) => s.words),
    apart: sets.flatMap((s) => s.apart ?? []),
  };
}

function shuffle<T>(list: readonly T[], rng: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/**
 * まとめの テストの 問題（m.words 語 × 読みと 意味）。どの 週からも 同じ くらい 出す（順番に 1語ずつ 取る）。
 * 読みを 打てる ことば（漢字の ある ことば）だけ。学生ごとに ことばも 順番も 変わる。
 */
export function buildSummaryTest(
  m: Summary,
  reading: (id: string) => string | null = readingOf,
  rng: () => number = Math.random,
  byId: (id: string) => WordEntry | undefined = wordById,
): WordTestQuestion[] {
  const all = summarySet(m);
  const pools = m.sets
    .map((id) => WORD_SETS.find((s) => s.id === id))
    .filter((s): s is WordSet => Boolean(s))
    .map((s) =>
      shuffle(
        s.words.filter((w) => HAS_KANJI.test(byId(w.id)?.word ?? "") && reading(w.id)),
        rng,
      ),
    );
  const picked: string[] = [];
  for (let round = 0; picked.length < m.words && pools.some((p) => p.length > round); round++)
    for (const p of shuffle(pools, rng)) {
      const w = p[round];
      if (w && picked.length < m.words && !picked.includes(w.id)) picked.push(w.id);
    }
  return shuffle(picked, rng).map((id) => ({
    id,
    reading: reading(id)!,
    choices: meaningOptions(all, id, rng),
  }));
}

/** まとめの テストで くじで 選ぶ スキット（その 週までに 発表が 済んだ もの。配った ばかりの 物は 出さない）。 */
export function skitsUpTo(week: number): Skit[] {
  return SKITS.filter((s) => s.present <= week);
}

// ── スキット ──

/** 台本の 文の 名前（%nickname%）を 入れる。 */
export function skitText(text: string, name: string): string {
  return text.replaceAll("%nickname%", name);
}

export type SkitPart = "a" | "b";

/** 役の 組（a・b）の 役の 名前（「新入社員」・「受付・先輩」）。 */
export function partLabels(s: Skit, part: SkitPart): string[] {
  return [...new Set(s.roles.filter((r) => r.part === part).map((r) => r.label))];
}

/** くじの 1組（a・b に 学生の id。null は 先生が その 役を する）。 */
export interface SkitPair {
  a: string | null;
  b: string | null;
}

/**
 * くじで ペアと 役を 決める（両方の 役を 覚えて くるので、だれが どちらに なっても よい）。
 * 人数が 奇数の ときは、最後の 1人は 先生と ペア（役は くじ）。
 */
export function drawPairs(ids: readonly string[], rng: () => number = Math.random): SkitPair[] {
  const list = shuffle(ids, rng);
  const pairs: SkitPair[] = [];
  for (let i = 0; i < list.length; i += 2) {
    const x = list[i]!;
    const y = list[i + 1] ?? null;
    pairs.push(rng() < 0.5 ? { a: x, b: y } : { a: y, b: x });
  }
  return pairs;
}

// ── 発表の 記録 ──

/** 発表の 記録の 状態（言えた／もう1回／まだ）。声は 残さない。 */
export type SkitStatus = "ok" | "again" | "todo";
export const SKIT_STATUSES: readonly SkitStatus[] = ["ok", "again", "todo"];

/** スキット 1本の 学生ごとの 状態（profile の id → 状態と 日時）。 */
export type SkitRecords = Record<string, { status: SkitStatus; at: string }>;

/** 状態を 変える（「まだ」に もどすと 消す）。 */
export function setSkitStatus(
  records: SkitRecords,
  id: string,
  status: SkitStatus,
  now: Date,
): SkitRecords {
  const next = { ...records };
  if (status === "todo") delete next[id];
  else next[id] = { status, at: now.toISOString() };
  return next;
}

/** 状態ごとの 人数。 */
export function countSkit(
  records: SkitRecords,
  ids: readonly string[],
): Record<SkitStatus, number> {
  const out: Record<SkitStatus, number> = { ok: 0, again: 0, todo: 0 };
  for (const id of ids) out[records[id]?.status ?? "todo"]++;
  return out;
}

// ── 休みで 週を ずらす（§15） ──

/**
 * 休みの 週（カンボジアの 正月など）から あとの テストと 発表を 1週 うしろに ずらした 週。
 * holiday が null なら そのまま。週の 番号を 決め打ちに しない（先生の 画面で 選ぶ）。
 */
export function shiftWeek(week: number, holiday: number | null): number {
  return holiday !== null && week >= holiday ? week + 1 : week;
}
