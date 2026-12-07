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

/** 助けの 段の 数（1 読み方・2 絵・3 やさしい 日本語・4 英語と クメール語）。 */
export const WORD_RUNGS = 4;
