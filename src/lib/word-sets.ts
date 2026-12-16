import setsJson from "@content/word-sets.json";
import type { WordEntry, WordSet } from "@/content/schema";
import { FURIGANA } from "@/lib/furigana-index";
import { kanaOf } from "@/lib/text/furigana";
import { wordById } from "@/lib/words";

/**
 * 単語 セット（1週に 20語）と 単語 テスト（docs/design/04_ことばと読む補助.md §12）。
 * 授業で 先生が 20語を 配り、次の 授業の 最初に テストを する（授業の 資料「第1週・第2週の 授業の 詳細」）。
 * 画面に よらない 計算だけ（tests/word-sets.test.ts）。画面は src/app/WordSetsScreen.tsx。
 *
 * テストは 姉妹アプリ academy の 単語テスト（src/app/wordtest/・src/components/arcade/）と 同じ 形:
 * 1つの ことばごとに「読みを ひらがなで 打つ」→「同じ ことばの 意味を 英語の 4つから 選ぶ」。
 * - 読み: ふりがなを 出さずに 漢字を 見せる。外したら 欄が ゆれて 空に なり、何度でも 打ち直せる。
 *   不正解に なるのは 時間ぎれの ときだけ。漢字・英字が まざった 入力は 答えに 数えない。
 *   判定は readingMatches（カタカナ・長音・づ/ず などを ゆるす）。打つ 練習なので 選択式に しない（必ず守るルール3）。
 * - 意味: 読む 確認なので 4択で よい。読みを 落としても 必ず 出る。
 * 5語 × 2つ ＝ 10問。1問 10点で 100点。60点より 下は「もう一度 覚えましょう」。
 */

export const WORD_SETS = setsJson.sets as WordSet[];

/** テストに 出す ことばの 数（1語に 読みと 意味の 2問）。 */
export const TEST_WORDS = 5;
/** 1問の 点（読み・意味 それぞれ）。 */
export const POINT = 10;
/** 読みを 打つ 持ち時間（秒。academy の テスト・かんたんと 同じ くらい）。 */
export const READ_SECONDS = 25;
/** 意味を 選ぶ 持ち時間（秒。academy の かんたんと 同じ 9秒 × 2）。 */
export const MEAN_SECONDS = 18;
/** これより 下の 点は「もう一度 覚えましょう」（資料「60点より 下の 学生だけ、もう一度 覚えて くる」）。 */
export const PASS_SCORE = 60;
/** 意味の 問題の 選ぶ ものの 数。 */
const OPTIONS = 4;

export function wordSetById(id: string): WordSet | undefined {
  return WORD_SETS.find((s) => s.id === id);
}

/** ことばの 読み（ひらがな。読み方の データから。空白は 取る）。読めない ときは null。 */
export function readingOf(id: string): string | null {
  const w = wordById(id);
  const kana = w ? kanaOf(w.word, FURIGANA)?.replace(/\s/g, "") : null;
  return kana && !HAS_KANJI.test(kana) ? kana : null;
}

/** 漢字の 入って いる 文か。 */
export const HAS_KANJI = /[㐀-鿿]/;

export interface WordTestQuestion {
  /** ことばの id。 */
  id: string;
  /** 正しい 読み（ひらがな）。 */
  reading: string;
  /** 意味の 問題の 選ぶ もの（ことばの id。答えを ふくむ。画面には 英語を 出す）。 */
  choices: string[];
}

/** 1語の 答え。 */
export interface WordTestAnswer {
  id: string;
  /** 読みが 当たったか（時間ぎれは false）。 */
  readOk: boolean;
  /** 当たった ときの 入力（時間ぎれは 最後に 打った もの。打って いなければ null）。 */
  typed: string | null;
  /** 意味で 選んだ ことばの id（時間ぎれは null）。 */
  picked: string | null;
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
 * テストの 5語を 作る。漢字の ある ことば（読みを 打てる ことば）から 選ぶ。カタカナの ことばは 出さない。
 * 同じ ことばは 2回 出さない。readingOf は ことばの 正しい 読み（ひらがな）。
 */
export function buildWordTest(
  set: WordSet,
  reading: (id: string) => string | null = readingOf,
  rng: () => number = Math.random,
  byId: (id: string) => WordEntry | undefined = wordById,
): WordTestQuestion[] {
  const canRead = set.words.filter((w) => HAS_KANJI.test(byId(w.id)?.word ?? "") && reading(w.id));
  return shuffle(canRead, rng)
    .slice(0, TEST_WORDS)
    .map((w) => ({ id: w.id, reading: reading(w.id)!, choices: meaningOptions(set, w.id, rng) }));
}

/** 読みの 当たりの 数・意味の 当たりの 数。 */
export function countOk(answers: readonly WordTestAnswer[]): { read: number; mean: number } {
  return {
    read: answers.filter((a) => a.readOk).length,
    mean: answers.filter((a) => a.picked === a.id).length,
  };
}

/**
 * 点（100点 まん点）。単語 テスト（5語 = 10問）は 1問 10点。
 * まとめの テスト（10語 = 20問。docs/design/04_ことばと読む補助.md §13）は 1問 5点に なる。
 */
export function scoreOf(answers: readonly WordTestAnswer[]): number {
  const { read, mean } = countOk(answers);
  if (answers.length === 0) return 0;
  return Math.round(((read + mean) * 100) / (answers.length * 2));
}

/** 合格まで あと 何点か（合格なら 0）。 */
export function pointsToPass(score: number): number {
  return Math.max(0, PASS_SCORE - score);
}

/** 60点より 下は「もう一度 覚えましょう」。 */
export function needsRetry(score: number): boolean {
  return score < PASS_SCORE;
}

/** セットの ことばを データから 引く（無い id は 落とす）。 */
export function setWords(set: WordSet, byId: (id: string) => WordEntry | undefined): WordEntry[] {
  return set.words.map((w) => byId(w.id)).filter((w): w is WordEntry => Boolean(w));
}
