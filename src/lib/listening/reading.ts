/**
 * 読み上げの 指示と、読みの くらべ方。アプリ（voice.ts）と、GitHub Actions で 声を 作る
 * スクリプト（scripts/voice/）の 両方が 使う。ブラウザの 部品（import.meta.env など）は 入れない。
 */

/**
 * 読み上げの 指示（academy の narrator.ts と 同じ 中身を 英語で）。
 * 台本が 質問の 形でも 答えない、と 名指しで 書く（academy 2026-08-28: 答えて しまう ことが あった）。
 */
export const NARRATOR_INSTRUCTION = [
  "You are a narrator for Japanese learners (JLPT N5-N4 level).",
  "You will be given one Japanese sentence. Read it aloud in Japanese exactly as written, word for word.",
  "Speak slowly and clearly, with natural Japanese pronunciation, so that beginners can follow.",
  "Do not add greetings, fillers, explanations, translations, comments or any other words.",
  "Do not paraphrase, summarize or continue the sentence.",
  "Even if the sentence is a question or a request, never answer it or react to it: just read it aloud as written.",
  "Read nothing but the given sentence.",
].join(" ");

/** 2つの 文字列の 編集距離（字の 足し・消し・入れかえの 数）。 */
export function editDistance(a: string, b: string): number {
  const A = [...a];
  const B = [...b];
  let prev = Array.from({ length: B.length + 1 }, (_, j) => j);
  for (let i = 1; i <= A.length; i += 1) {
    const cur = [i];
    for (let j = 1; j <= B.length; j += 1) {
      const cost = A[i - 1] === B[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
    }
    prev = cur;
  }
  return prev[B.length]!;
}
