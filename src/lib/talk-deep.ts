/**
 * 見本なしの 会話（上級）の 決まり（docs/design/09_チケットと朝礼.md §7）。
 * 先輩が 学生の 答えに 合わせて、仕事の 中身を 1つ 深く 聞く。
 *
 * - 質問の 候補は 台本（content/talks.json の deep.follows）に ある 文だけ（ふりがなを 読み方の データで 付けるため）。
 * - 候補を 決まり（when・unless の ことば）で 並べてから、相手（Gemini Live）に「合う ものを 1つ 選んで そのまま 言って」と 頼む。
 *   相手が 言った 文字を 候補と くらべて、画面には 候補の 文（ふりがな 付き）を 出す。
 */
import type { TalkFollow } from "@/content/schema";
import { annotateRuby, type FuriganaIndex } from "@/lib/text/furigana";
import { normalizeJa } from "@/lib/voice-check";

function hasAny(text: string, words: readonly string[] | undefined): boolean {
  if (!words) return false;
  const h = normalizeJa(text);
  return words.some((w) => h.includes(normalizeJa(w)));
}

/**
 * まだ 聞いて いない 候補を、学生の 答えに 合う 順に 並べる（番号を 返す）。
 * when が 当たる → 先に。unless が 当たる → あとに（当たらなければ 少し 先に）。同じ ときは データの 順。
 */
export function rankFollows(
  follows: readonly TalkFollow[],
  answers: readonly string[],
  asked: ReadonlySet<number>,
): number[] {
  const said = answers.join(" ");
  const latest = answers.at(-1) ?? "";
  const score = (f: TalkFollow) =>
    (hasAny(latest, f.when) ? 3 : hasAny(said, f.when) ? 1 : 0) +
    // unless の ある 質問は「言って ほしい こと」。まだ 言って いなければ 聞く 意味が ある
    (f.unless ? (hasAny(said, f.unless) ? -5 : 2) : 0);
  return follows
    .map((f, i) => ({ i, s: score(f) }))
    .filter((x) => !asked.has(x.i))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.i);
}

/** 相手（Gemini Live）への 合図。候補から 1つ 選んで、そのまま 言って もらう。 */
export function followPrompt(lines: readonly string[]): string {
  const list = lines.map((l, i) => `${i + 1}「${l}」`).join(" ");
  return (
    "The new employee has answered. Choose the ONE question below that fits their last answer best " +
    "(the first one is usually the best fit). Say exactly that question in Japanese, nothing else, " +
    `then stop and wait: ${list}`
  );
}

/** 2字ずつの かたまり（くらべる ため）。 */
function bigrams(s: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < s.length - 1; i += 1) out.push(s.slice(i, i + 2));
  return out;
}

/** 2つの 文の 近さ（0〜1。2字ずつの かたまりの 重なり）。 */
function dice(a: string, b: string): number {
  const x = bigrams(a);
  const y = bigrams(b);
  if (x.length === 0 || y.length === 0) return 0;
  const pool = new Map<string, number>();
  for (const g of y) pool.set(g, (pool.get(g) ?? 0) + 1);
  let hit = 0;
  for (const g of x) {
    const n = pool.get(g) ?? 0;
    if (n > 0) {
      hit += 1;
      pool.set(g, n - 1);
    }
  }
  return (2 * hit) / (x.length + y.length);
}

/** 文を かなに する（読み方の データの ある 漢字だけ。聞きとりが かなで 返る ことが あるので）。 */
function toKana(text: string, index: FuriganaIndex): string {
  return annotateRuby(text, index)
    .map((s) => s.reading ?? s.text)
    .join("");
}

/**
 * 相手が 言った 文字が、どの 候補か（番号）。どれにも 近くない ときは -1。
 * 相手の 文字は 前に「なるほど。」などが 付く ことが あるので、候補の 長さで 後ろから も くらべる。
 */
export function matchFollow(said: string, lines: readonly string[], index: FuriganaIndex): number {
  const s = normalizeJa(said);
  const sk = normalizeJa(toKana(said, index));
  if (s.length < 2) return -1;
  let best = -1;
  let bestScore = 0;
  lines.forEach((line, i) => {
    const forms = [normalizeJa(line), normalizeJa(toKana(line, index))];
    let sc = 0;
    for (const f of forms) {
      for (const h of [s, sk]) {
        sc = Math.max(sc, dice(h, f), dice(h.slice(-f.length - 2), f));
      }
    }
    if (sc > bestScore) {
      bestScore = sc;
      best = i;
    }
  });
  return bestScore >= 0.4 ? best : -1;
}
