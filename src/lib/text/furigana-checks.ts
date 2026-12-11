/**
 * 読み辞書エントリの構造検査 — 「そのエントリは 画面で ちゃんと 働けるか」。
 *
 * ふりがなの事故は 次の型で 繰り返し 起きた:
 *
 *  1. **漢字なし／数字始まり**: 漢字を 1字も 含まない見出しは `buildFuriganaIndex` で無視される。
 *     また数字から始まる見出し（例: 「2人」「4日」）は `furigana.ts` の助数詞ルールで一元管理する。
 *  2. **送りがな／前接かな落ち**: 「考え → かんが」「ごみ袋 → ぶくろ」のように、見出しのかな部分が
 *     読みに無いと、画面で読みが欠けたりずれたりする。
 *  3. **同表記異読**: 同じ表記に別の読みが 2つあると、並び順しだいで結果が変わる。
 *
 * 純関数のみ（node:fs も React も 無い）。
 */

import { KANJI, type FuriganaEntry } from "./furigana";

/** 読み1文字（スキーマ `hiragana` と同じ範囲: ひらがな・ー・ゔ・・・空白）。 */
const READING_CHAR = "[ぁ-ゖーゔ・\\s]";

/** ひらがな・カタカナ・ー（見出しの「かな部分」の判定）。 */
const KANA = /[ぁ-ゖァ-ヶー]/;

/** 先頭に来てはいけない文字（数字は助数詞ルール側で一元管理するため辞書に置かない）。 */
const LEADING_DIGIT = /^[0-9０-９]/;

/** エントリ1件の問題。 */
export interface EntryProblem {
  readonly surface: string;
  readonly reading: string;
  readonly kind: "dead" | "misaligned" | "conflict";
  readonly message: string;
}

/** カタカナをひらがなへ倒す（読みの照合は かなの 別で 落とさない）。 */
export function foldKana(text: string): string {
  return text.replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}

type Run = { readonly type: "kanji" | "kana" | "space" | "other"; readonly text: string };

/** 見出しを 漢字・かな・空白・その他 の 連続に 割る。 */
function surfaceRuns(surface: string): Run[] {
  const runs: Run[] = [];
  for (const ch of surface) {
    const type: Run["type"] = KANJI.test(ch)
      ? "kanji"
      : KANA.test(ch)
        ? "kana"
        : /\s/.test(ch)
          ? "space"
          : "other";
    const last = runs[runs.length - 1];
    if (last && last.type === type) runs[runs.length - 1] = { type, text: last.text + ch };
    else runs.push({ type, text: ch });
  }
  return runs;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * 見出しに対して「読みが 構造的に あり得る 形か」を見る正規表現。
 *  - 漢字の連続 … 読み1文字以上
 *  - かなの連続 … 読みに **そのまま** 現れる（前接かな・送りがな。無いと画面の読みが欠ける）
 *  - 空白の連続 … 読みにも同じ空白が現れる（文脈つきの語を `splitOkurigana` で綺麗に切り離すため）
 *  - その他（数字・記号）… 読みに 現れても 現れなくても よい（「第1回 → だいいっかい」「年・月・日 → ねん・がつ・にち」）
 */
function readingPattern(surface: string): RegExp | null {
  if (surface.length > 48 || surface.length === 0) return null;
  const runs = surfaceRuns(surface);
  if (!runs.some((run) => run.type === "kanji")) return null;
  const body = runs
    .map((run) => {
      if (run.type === "kanji") return `${READING_CHAR}+`;
      if (run.type === "kana") return escapeRe(foldKana(run.text));
      if (run.type === "space") return "\\s+";
      return `${READING_CHAR}*`;
    })
    .join("");
  return new RegExp(`^${body}$`);
}

/** エントリ1件の検査（漢字なし・数字始まり・かな整合）。問題が無ければ null。 */
export function checkFuriganaEntry(surface: string, reading: string): EntryProblem | null {
  if (!KANJI.test(surface)) {
    return {
      surface,
      reading,
      kind: "dead",
      message: `["${surface}", "${reading}"] は 漢字を 1字も 含まない — buildFuriganaIndex で 無視されるため 消す`,
    };
  }
  if (LEADING_DIGIT.test(surface)) {
    return {
      surface,
      reading,
      kind: "dead",
      message:
        `["${surface}", "${reading}"] は 先頭が 数字 — 数字＋助数詞は src/lib/text/furigana.ts の 助数詞ルールで まとめて 扱うため、` +
        `辞書には 置かず 助数詞ルールに 書く`,
    };
  }
  const pattern = readingPattern(surface);
  if (pattern && !pattern.test(foldKana(reading))) {
    return {
      surface,
      reading,
      kind: "misaligned",
      message:
        `["${surface}", "${reading}"] は 見出しの かな・空白部分が 読みと 合わない — 画面では 読みが 欠けたり ずれたり する` +
        `（例: ["考え","かんがえ"]、["ごみ袋","ごみぶくろ"]、["レジ袋","れじぶくろ"] のように かなまで 含めた 形に 直す）`,
    };
  }
  return null;
}

/**
 * エントリの 集まり（1つの 索引に 入る もの）の 検査。
 * 個々の 検査に 加えて、**同じ 表記に 別の 読み**を 見つける。
 */
export function checkFuriganaEntries(entries: readonly FuriganaEntry[]): EntryProblem[] {
  const problems: EntryProblem[] = [];
  const seen = new Map<string, string>();
  for (const [surface, reading] of entries) {
    const problem = checkFuriganaEntry(surface, reading);
    if (problem) problems.push(problem);
    const prev = seen.get(surface);
    if (prev !== undefined && prev !== reading) {
      problems.push({
        surface,
        reading,
        kind: "conflict",
        message:
          `「${surface}」に 読みが 2つ ある（"${prev}" と "${reading}"）— どちらが 勝つかは 並び順しだいで、` +
          `検査と 画面で 逆に なる。読みを 1つに するか、文脈ごと（送りがな・複合語）の 見出しに 分ける`,
      });
    }
    if (prev === undefined) seen.set(surface, reading);
  }
  return problems;
}
