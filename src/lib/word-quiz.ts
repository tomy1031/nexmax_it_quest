import type { WordEntry } from "@/content/schema";
import { buildOptions, canPair } from "@/lib/word-check";

/**
 * 「ことば テスト」の 問題を 作る（docs/design/07_好奇心と日本の生活.md の 4）。
 * ことばノート（自分の 辞書）に 入って いる ことばだけを 出す。画面に よらない 計算だけ。
 *
 * 出す 順: 「知らない」を 押した ことば → ★が まだの ことば → ★の 付いた ことば（わすれて いないか）。
 * 問題は 2つの 形:
 * - picture: ことばを 見て、合う 絵を 4つから 選ぶ（絵の ある ことばだけ）
 * - word: 絵と やさしい 日本語を 見て、合う ことばを 3つから 選ぶ（ことば チェックと 同じ）
 * どちらも 読む 確認なので 選択式で よい（必ず守るルール3）。
 */

/** 1回の テストの 問題の 数の 上限。 */
export const QUIZ_MAX = 10;
/** テストが できる、ことばノートの ことばの 数の 下限。 */
export const QUIZ_MIN = 3;
/** 絵を 選ぶ 問題の、選ぶ ものの 数。 */
const PICTURES = 4;

export interface QuizQuestion {
  id: string;
  type: "picture" | "word";
  /** 選ぶ もの（ことばの id。答えを ふくむ）。 */
  options: string[];
}

type Notes = Record<string, { ok?: boolean; know?: boolean } | undefined>;

function shuffle<T>(list: T[], rng: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** 出す ことば（id）。「知らない」→ ★が まだ → ★あり の 順に、上限まで。 */
export function pickQuizWords(
  notes: Notes,
  all: WordEntry[],
  rng: () => number = Math.random,
  max: number = QUIZ_MAX,
): string[] {
  const ids = all.map((w) => w.id).filter((id) => notes[id]);
  const rank = (id: string) => (notes[id]?.know === false ? 0 : notes[id]?.ok ? 2 : 1);
  return [0, 1, 2]
    .flatMap((r) =>
      shuffle(
        ids.filter((id) => rank(id) === r),
        rng,
      ),
    )
    .slice(0, max);
}

/** 絵を 選ぶ 問題の 選ぶ もの（絵の ある ことばから）。足りなければ null。 */
function pictureOptions(answer: WordEntry, all: WordEntry[], rng: () => number): string[] | null {
  const picked: WordEntry[] = [];
  for (const w of shuffle(all, rng)) {
    if (picked.length >= PICTURES - 1) break;
    if (w.img && canPair(answer, w) && picked.every((p) => canPair(p, w))) picked.push(w);
  }
  if (picked.length < PICTURES - 1) return null;
  return shuffle([answer.id, ...picked.map((w) => w.id)], rng);
}

/** テストの 問題を 全部 作る。絵の ある ことばは、半分ほどを 絵を 選ぶ 問題に する。 */
export function buildQuiz(
  notes: Notes,
  all: WordEntry[],
  rng: () => number = Math.random,
): QuizQuestion[] {
  // 出す 順は まぜる（「知らない」ばかりが 先に つづかない ように）
  return shuffle(pickQuizWords(notes, all, rng), rng).map((id): QuizQuestion => {
    const answer = all.find((w) => w.id === id)!;
    if (answer.img && rng() < 0.5) {
      const options = pictureOptions(answer, all, rng);
      if (options) return { id, type: "picture", options };
    }
    return { id, type: "word", options: buildOptions(id, all, rng) };
  });
}
