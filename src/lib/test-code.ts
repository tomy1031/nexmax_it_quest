/**
 * 単語 テスト・まとめの テストの「テストの 番号」（docs/design/04_ことばと読む補助.md §13）。
 * ほかの ファイルを 読まない（e2e の テストからも 読む）。
 */

/** 端末の 日付（YYYY-MM-DD。先生と 学生は 同じ 教室に いる ので 同じ 日に なる）。 */
export function localDay(now: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/**
 * その 日の テストの 番号（4けた。1000〜9999）。テストの id と 日付で 決まる。
 * 先生の 画面に 大きく 出し、学生は テストの 前に 入れる。秘密の 鍵では ない（家で 受けない ための 合図）。
 */
export function testCode(testId: string, day: string): string {
  // FNV-1a（32ビット）
  let h = 0x811c9dc5;
  for (const ch of `itquest-wtest:${testId}:${day}`) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return String(1000 + (h % 9000));
}

/** 入れた 番号が 合って いるか（全角の 数字・空白も ゆるす）。 */
export function codeMatches(input: string, testId: string, day: string): boolean {
  const n = input.normalize("NFKC").replace(/\s/g, "");
  return n === testCode(testId, day);
}
