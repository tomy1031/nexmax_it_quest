import type { ClassAnswerRow } from "@/lib/answers-rules";
import { SKITS, SPEAKS, SUMMARIES, type SkitRecords, type SkitStatus } from "@/lib/homework";
import { heardOf, type KoeRecord } from "@/lib/koe";
import { needsRetry, WORD_SETS } from "@/lib/word-sets";

/**
 * 半年の 記録の 1枚（先生の 画面「クラスの 進み具合」の 表に 列を 足す。docs/design/05_先生の画面.md §15）。
 * 画面も DB も 使わない 計算だけ（tests/hantoshi.test.ts）。読むのは src/lib/hantoshi-data.ts。
 * 学生ごとに: 単語 テストの 点（23回）・まとめの テスト（6回）・スキットの 発表・声で 言うの 文字。
 * 先生だけが 見る（学生どうしで 点を 比べる 画面は 作らない）。
 */

/** 単語 テストの 回数（第2週〜第24週の 月曜。授業の 構成の 案 §3）。 */
export const WORD_TEST_COUNT = 23;

/** 単語 テストの 点の 答えの id（src/app/WordSetsScreen.tsx が 送る `free:wtest:<テストの id>:score`）。 */
const SCORE_ID = /^free:wtest:([a-z0-9-]+):score$/;

/** 1つの テストの 点（最初に 受けた 点・いちばん よい 点・受けた 回数）。 */
export interface ScoreCell {
  first: number;
  best: number;
  tries: number;
}

/** 学生の id → テストの id（w3・m1 など）→ 点。 */
export type ScoreMap = Record<string, Record<string, ScoreCell>>;

/** 答えの 文（「80点」など）から 点を 取る。読めなければ null。 */
export function scoreFromAnswer(answer: string): number | null {
  const m = /(\d{1,3})/.exec(answer.normalize("NFKC"));
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 0 && n <= 100 ? n : null;
}

/** クラスの 答えから、単語 テストと まとめの テストの 点を 集める（古い 順に 見て、最初の 点を 残す）。 */
export function scoresFromAnswers(rows: readonly ClassAnswerRow[]): ScoreMap {
  const out: ScoreMap = {};
  const list = [...rows].sort(
    (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || a.id - b.id,
  );
  for (const r of list) {
    const m = SCORE_ID.exec(r.item_id);
    if (!m) continue;
    const score = scoreFromAnswer(r.answer);
    if (score === null) continue;
    const mine = (out[r.profile_id] ??= {});
    const old = mine[m[1]!];
    mine[m[1]!] = old
      ? { first: old.first, best: Math.max(old.best, score), tries: old.tries + 1 }
      : { first: score, best: score, tries: 1 };
  }
  return out;
}

/** 表の 列。 */
export type RecordColumn =
  | { kind: "word"; n: number; testId: string | null }
  | { kind: "summary"; n: number; testId: string }
  | { kind: "skit"; id: string; title: string }
  | { kind: "koe"; id: string; title: string; week: number };

/**
 * 表の 列の 並び: 単語 テスト 1〜23 → まとめの テスト → スキット（配る 順）→ 声で 言う。
 * 単語 セットが まだ アプリに 無い 回は testId が null（紙で した 回。点は 出ない）。
 */
export function recordColumns(): RecordColumn[] {
  return [
    ...Array.from({ length: WORD_TEST_COUNT }, (_, i) => ({
      kind: "word" as const,
      n: i + 1,
      testId: WORD_SETS.find((s) => s.test === i + 1)?.id ?? null,
    })),
    ...SUMMARIES.map((m) => ({ kind: "summary" as const, n: m.test, testId: m.id })),
    ...SKITS.map((s) => ({ kind: "skit" as const, id: s.id, title: s.title })),
    ...SPEAKS.map((k) => ({ kind: "koe" as const, id: k.id, title: k.title, week: k.week })),
  ];
}

/** 表の 学生（進み具合・答え・記録の どこかに 出た 人。名前の 順は 先に 出た 順）。 */
export function recordStudents(
  progress: readonly { id: string; name: string }[],
  answers: readonly ClassAnswerRow[],
): { id: string; name: string }[] {
  const out = [...progress];
  const have = new Set(out.map((p) => p.id));
  for (const r of answers)
    if (!have.has(r.profile_id) && SCORE_ID.test(r.item_id)) {
      have.add(r.profile_id);
      out.push({ id: r.profile_id, name: (r.display_name ?? "").trim() || "?" });
    }
  return out;
}

/** スキットの 発表の 状態（付けて いなければ todo）。 */
export function skitStatusOf(
  all: Record<string, SkitRecords>,
  skitId: string,
  profileId: string,
): SkitStatus {
  return all[skitId]?.[profileId]?.status ?? "todo";
}

/** 声で 言うの 1人分（評価と、質問ごとの 文字を つないだ 文）。 */
export function koeCellOf(
  all: Record<string, KoeRecord[]>,
  setId: string,
  profileId: string,
): { grade: SkitStatus; text: string; done: boolean } {
  const rec = all[setId]?.find((r) => r.id === profileId);
  const set = SPEAKS.find((k) => k.id === setId);
  const text = (set?.questions ?? [])
    .map((q) => heardOf(rec, q.id))
    .filter(Boolean)
    .join(" ／ ");
  return { grade: rec?.grade ?? "todo", text, done: rec?.status === "done" };
}

/** 60点より 下か（単語 テストの「もう一度 覚えましょう」と 同じ 線）。 */
export const isLow = (score: number) => needsRetry(score);
