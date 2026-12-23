import wordsJson from "@content/words.json";
import type { WordEntry } from "@/content/schema";

/**
 * ことばの 助けの データ（content/words.json。docs/design/04_ことばと読む補助.md）。
 * 文の 中の ことばを さがす 仕組みは src/lib/gloss.ts、画面は src/ui/GlossText.tsx・src/ui/hud/WordCard.tsx。
 */
export const WORDS = wordsJson.words as WordEntry[];

const BY_ID = new Map(WORDS.map((w) => [w.id, w]));

export function wordById(id: string): WordEntry | undefined {
  return BY_ID.get(id);
}

/** 押すと 意味が 出るだけの ことば（content/dict.json）を 足す。大きいので src/lib/dict.ts が 届いた ときに 入れる。 */
export function addDictWords(words: readonly WordEntry[]): void {
  for (const w of words) if (!BY_ID.has(w.id)) BY_ID.set(w.id, w);
}

/** ことばの 問題に 使う ことば: 教材の ことばと、学生が 押して ことばノートに 入れた 辞書の ことば。 */
export function quizWords(notes: Readonly<Record<string, unknown>>): WordEntry[] {
  const main = new Set(WORDS.map((w) => w.id));
  const extra = Object.keys(notes).flatMap((id) => {
    const w = main.has(id) ? undefined : BY_ID.get(id);
    return w ? [w] : [];
  });
  return [...WORDS, ...extra];
}
