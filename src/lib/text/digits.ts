/**
 * 文の 中の 数字を 取り出す（電話番号の 復唱を 見る ため。docs/design/09_チケットと朝礼.md §11-7）。
 * 声の 聞きとりは「090」でも「ぜろきゅうぜろ」でも「〇九〇」でも 返る ことが あるので、どれも 数字に する。
 */

const KANJI_DIGITS: Record<string, string> = {
  〇: "0",
  零: "0",
  一: "1",
  二: "2",
  三: "3",
  四: "4",
  五: "5",
  六: "6",
  七: "7",
  八: "8",
  九: "9",
};

/** 電話番号の 読み方（かな）。長い ものから 置きかえる。 */
const KANA_DIGITS: [string, string][] = [
  ["ぜろ", "0"],
  ["ゼロ", "0"],
  ["まる", "0"],
  ["れい", "0"],
  ["いち", "1"],
  ["きゅう", "9"],
  ["さん", "3"],
  ["よん", "4"],
  ["ろく", "6"],
  ["なな", "7"],
  ["しち", "7"],
  ["はち", "8"],
  ["にい", "2"],
  ["ごお", "5"],
  ["に", "2"],
  ["ご", "5"],
];

/** 全角・漢字の 数字を 半角の 数字に する（ほかの 字は そのまま）。 */
export function kanjiToDigits(text: string): string {
  return text.normalize("NFKC").replace(/[〇零一二三四五六七八九]/g, (c) => KANJI_DIGITS[c]!);
}

/**
 * 文の 中の 数字を 全部 つなげる（全角・漢字の 数字も。ハイフン・空白は 消える）。
 * かなで 書いた 数（ぜろきゅうぜろ）は、数字が 1つも 無い ときだけ 読む（「ご」「に」が ほかの ことばにも 入る ため）。
 */
export function digitsOf(text: string): string {
  const s = kanjiToDigits(text);
  const d = s.replace(/\D/g, "");
  if (d) return d;
  let k = s;
  for (const [w, n] of KANA_DIGITS) k = k.replaceAll(w, n);
  return k.replace(/\D/g, "");
}
