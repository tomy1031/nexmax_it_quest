import setsJson from "@content/word-sets.json";
import type { WordEntry, WordSet } from "@/content/schema";

/**
 * 単語 セット（1週に 20語）と 単語 テスト（docs/design/04_ことばと読む補助.md §12）。
 * 授業で 先生が 20語を 配り、次の 授業の 最初に 10問の テストを する（授業の 資料「第1週・第2週の 授業の 詳細」）。
 * 画面に よらない 計算だけ（tests/word-sets.test.ts）。画面は src/app/WordSetsScreen.tsx。
 *
 * テストは 10問: 読み方の 問題 5問 ＋ 意味の 問題 5問（資料の とおり）。
 * - read: 漢字の ことばを 見て、正しい 読み方（ひらがな）を 4つから 選ぶ。答えるまで その ことばの ふりがなは 出さない。
 * - mean: ことば（ふりがな付き）を 見て、合う 英語を 4つから 選ぶ。
 * どちらも 読む 確認なので 選択式で よい（必ず守るルール3）。
 */

export const WORD_SETS = setsJson.sets as WordSet[];

/** 読み方の 問題の 数。 */
export const TEST_READ = 5;
/** 意味の 問題の 数。 */
export const TEST_MEAN = 5;
/** これより 下の 点は「もう一度 覚えましょう」（資料「60点より 下の 学生だけ、もう一度 覚えて くる」）。 */
export const PASS_SCORE = 60;
/** 1つの 問題の 選ぶ ものの 数。 */
const OPTIONS = 4;

export function wordSetById(id: string): WordSet | undefined {
  return WORD_SETS.find((s) => s.id === id);
}

export interface WordTestQuestion {
  /** ことばの id。 */
  id: string;
  type: "read" | "mean";
  /** read は ひらがなの 読み、mean は ことばの id（答えを ふくむ）。 */
  options: string[];
  /** 正しい もの（read は 読み、mean は ことばの id）。 */
  answer: string;
}

function shuffle<T>(list: readonly T[], rng: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** 意味の 問題で いっしょに ならべて よいか（英語が 近い 組は ならべない）。 */
function canSit(set: WordSet, a: string, b: string): boolean {
  if (a === b) return false;
  return !(set.apart ?? []).some((g) => g.includes(a) && g.includes(b));
}

/** 意味の 問題の 選ぶ もの（同じ セットの ことばから。英語の 近い 組は よける）。 */
export function meaningOptions(set: WordSet, answer: string, rng: () => number): string[] {
  const picked: string[] = [];
  for (const w of shuffle(set.words, rng)) {
    if (picked.length >= OPTIONS - 1) break;
    if (canSit(set, answer, w.id) && picked.every((p) => canSit(set, p, w.id))) picked.push(w.id);
  }
  return shuffle([answer, ...picked], rng);
}

/**
 * テストの 10問を 作る。読み方 5問（read の ある ことばから）→ 意味 5問（のこりの ことばから）。
 * 同じ ことばは 2回 出さない。readingOf は ことばの 正しい 読み（ひらがな。読み方の データから）。
 */
export function buildWordTest(
  set: WordSet,
  readingOf: (id: string) => string | null,
  rng: () => number = Math.random,
): WordTestQuestion[] {
  const canRead = set.words.filter((w) => w.read && readingOf(w.id));
  const readWords = shuffle(canRead, rng).slice(0, TEST_READ);
  const used = new Set(readWords.map((w) => w.id));
  const meanWords = shuffle(
    set.words.filter((w) => !used.has(w.id)),
    rng,
  ).slice(0, TEST_MEAN);
  const read: WordTestQuestion[] = readWords.map((w) => {
    const answer = readingOf(w.id)!;
    return { id: w.id, type: "read", answer, options: shuffle([answer, ...w.read!], rng) };
  });
  const mean: WordTestQuestion[] = meanWords.map((w) => ({
    id: w.id,
    type: "mean",
    answer: w.id,
    options: meaningOptions(set, w.id, rng),
  }));
  return [...read, ...mean];
}

/** 点（100点 まん点）。 */
export function scoreOf(ok: number, total: number): number {
  return total > 0 ? Math.round((ok / total) * 100) : 0;
}

/** 60点より 下は「もう一度 覚えましょう」。 */
export function needsRetry(score: number): boolean {
  return score < PASS_SCORE;
}

/** セットの ことばを データから 引く（無い id は 落とす）。 */
export function setWords(set: WordSet, byId: (id: string) => WordEntry | undefined): WordEntry[] {
  return set.words.map((w) => byId(w.id)).filter((w): w is WordEntry => Boolean(w));
}
