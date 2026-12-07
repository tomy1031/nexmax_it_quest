import type { WordEntry } from "@/content/schema";

/**
 * 場面の おわりの「ことば チェック」の 問題を 作る（docs/design/04_ことばと読む補助.md §5）。
 * やさしい 日本語と 絵を 見て、合う ことばを 3つの 中から 選ぶ。画面に よらない 計算だけ。
 */

/** 1つの 場面で 聞く、場面の ことばの 数の 上限。 */
const MAX_SECTION = 4;
/** 選ぶ ものの 数（答え 1つ ＋ ちがう もの 2つ）。 */
const OPTIONS = 3;

/**
 * 意味が 近くて、ならべると 答えが 1つに 決まらない 組（id）。
 * 字が 重なる 組（会議／会議室 など）は、字で よけるので ここには 書かない。
 */
const NEAR_GROUPS: string[][] = [
  ["kaigi", "meeting"],
  ["homen", "hoko"],
  ["kawaru", "kaeru"],
  ["shingo", "aoshingo", "akashingo"],
  ["kaishibi", "shuryobi"],
];

function near(a: string, b: string): boolean {
  return NEAR_GROUPS.some((g) => g.includes(a) && g.includes(b));
}

/** 答えと ならべて よい ちがう ものか（字が 重なる・意味が 近い・答えの 言いかえに 出る ものは よける）。 */
export function canPair(answer: WordEntry, other: WordEntry): boolean {
  if (other.id === answer.id) return false;
  if (other.word.includes(answer.word) || answer.word.includes(other.word)) return false;
  if (near(answer.id, other.id)) return false;
  // 言いかえの 文に 出る ことばを ならべると、まぎらわしい（改札の「タッチ」など）
  if (answer.easy.replace(/\s/g, "").includes(other.word)) return false;
  return true;
}

function shuffle<T>(list: T[], rng: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** 1問の 選ぶ もの（id）。答え ＋ ちがう もの 2つを まぜて 返す。同じ 分け方（kind）の ことばを 先に 使う。 */
export function buildOptions(
  answerId: string,
  all: WordEntry[],
  rng: () => number = Math.random,
): string[] {
  const answer = all.find((w) => w.id === answerId);
  if (!answer) return [answerId];
  const pool = shuffle(
    all.filter((w) => canPair(answer, w)),
    rng,
  );
  const picked: WordEntry[] = [];
  const ok = (w: WordEntry) =>
    !picked.some((p) => p.id === w.id || p.word === w.word || !canPair(p, w));
  for (const sameKind of [true, false]) {
    for (const w of pool) {
      if (picked.length >= OPTIONS - 1) break;
      if ((w.kind === answer.kind) === sameKind && ok(w)) picked.push(w);
    }
  }
  return shuffle([answer.id, ...picked.map((w) => w.id)], rng);
}

export interface WordCheckInput {
  /** いまの 場面の ことば（id）。 */
  sectionWords: string[];
  /** 同じ ステージの、前の 場面の ことば（場面の 順に）。 */
  earlierWords: string[];
  /** ことばノート（useGame().words）。 */
  notes: Record<string, { ok?: boolean } | undefined>;
  all: WordEntry[];
  rng?: () => number;
}

/**
 * 聞く ことば（id）を 決める。場面の ことば（多くて 4つ）と、
 * 前の 場面で 見たのに まだ ★が ない ことばを 1つ（まちがえた ことばは、後の 場面で また 出る）。
 */
export function pickCheckWords(input: Omit<WordCheckInput, "rng">): string[] {
  const known = new Set(input.all.map((w) => w.id));
  const ids = [...new Set(input.sectionWords)].filter((id) => known.has(id)).slice(0, MAX_SECTION);
  const review = input.earlierWords.find(
    (id) => known.has(id) && !ids.includes(id) && input.notes[id] && input.notes[id]?.ok !== true,
  );
  if (review) ids.push(review);
  return ids;
}

/** ことば チェックの 問題を ぜんぶ 作る。 */
export function buildWordCheck(input: WordCheckInput): { id: string; options: string[] }[] {
  const rng = input.rng ?? Math.random;
  return pickCheckWords(input).map((id) => ({ id, options: buildOptions(id, input.all, rng) }));
}

/** ステージの、ある 場面より 前の 場面の ことば（場面の 順に）。 */
export function earlierWordsOf(
  sections: { id: string; words?: string[] }[],
  sectionId: string,
): string[] {
  const i = sections.findIndex((s) => s.id === sectionId);
  return sections.slice(0, Math.max(0, i)).flatMap((s) => s.words ?? []);
}
