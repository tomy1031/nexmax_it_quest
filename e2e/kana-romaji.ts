/**
 * ひらがな → ローマ字（e2e で 単語 テストの 読みを キーボードで 打つ ため。アプリの src/lib/text/romaji.ts の 逆）。
 * ん は いつも nn、っ は 次の 子音を 2つ、ー は -。
 */
const BASE: Record<string, string> = {};
const ROWS: [string, string][] = [
  ["", "あいうえお"],
  ["k", "かきくけこ"],
  ["g", "がぎぐげご"],
  ["s", "さしすせそ"],
  ["z", "ざじずぜぞ"],
  ["t", "たちつてと"],
  ["d", "だぢづでど"],
  ["n", "なにぬねの"],
  ["h", "はひふへほ"],
  ["b", "ばびぶべぼ"],
  ["p", "ぱぴぷぺぽ"],
  ["m", "まみむめも"],
  ["r", "らりるれろ"],
];
for (const [c, row] of ROWS) [...row].forEach((k, i) => (BASE[k] = c + "aiueo"[i]));
Object.assign(BASE, {
  し: "shi",
  ち: "chi",
  つ: "tsu",
  ふ: "fu",
  じ: "ji",
  や: "ya",
  ゆ: "yu",
  よ: "yo",
  わ: "wa",
  を: "wo",
  ん: "nn",
  ー: "-",
  ぁ: "xa",
  ぃ: "xi",
  ぅ: "xu",
  ぇ: "xe",
  ぉ: "xo",
});
const SMALL_Y: Record<string, string> = { ゃ: "a", ゅ: "u", ょ: "o" };

export function kanaToRomaji(kana: string): string {
  const out: string[] = [];
  const chars = [...kana];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]!;
    const n = chars[i + 1];
    if (c === "っ") {
      out.push("__TSU__");
      continue;
    }
    let r: string;
    if (n && SMALL_Y[n]) {
      const head = BASE[c]!;
      r =
        head.endsWith("hi") || head === "ji" || head === "chi"
          ? head.slice(0, -1)
          : head.slice(0, -1) + "y";
      r += SMALL_Y[n];
      i++;
    } else r = BASE[c] ?? c;
    out.push(r);
  }
  return out.map((r, i) => (r === "__TSU__" ? (out[i + 1]?.[0] ?? "xtu") : r)).join("");
}
