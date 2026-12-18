import { describe, expect, it } from "vitest";
import data from "@content/furigana.json";
import {
  annotateRuby,
  buildFuriganaIndex,
  kanaOf,
  rubyInnerPositions,
  uncoveredKanji,
  type FuriganaEntry,
} from "@/lib/text/furigana";
import { checkFuriganaEntries } from "@/lib/text/furigana-checks";

const entries = data.entries as unknown as FuriganaEntry[];
const index = buildFuriganaIndex(entries);
describe("教材の文脈に応じた画面のふりがな", () => {
  it.each([
    ["1人", "ひとり"],
    ["2人", "ふたり"],
    ["1人分", "ひとりぶん"],
    ["2人分", "ふたりぶん"],
    ["１人", "ひとり"],
    ["２人", "ふたり"],
    ["３人", "３にん"],
    ["10人", "10にん"],
    ["11人", "11にん"],
    ["12人", "12にん"],
    ["１１２人", "１１２にん"],
    ["0人", "0にん"],
    ["21人", "21にん"],
    ["102人分", "102にんぶん"],
    ["1人で、2人で", "ひとりで、ふたりで"],
    ["何人", "なんにん"],
    ["二人", "ふたり"],
    ["日本人", "にほんじん"],
    ["会社の 人", "かいしゃの ひと"],
    ["人気", "にんき"],
    ["初めての 方", "はじめての かた"],
    ["右の 方", "みぎの ほう"],
    ["初めての 方法", "はじめての ほうほう"],
    ["取り方", "とりかた"],
    ["決め方", "きめかた"],
    ["学び方", "まなびかた"],
    ["つなぎ方", "つなぎかた"],
    ["時刻", "じこく"],
    ["仕事の 時", "しごとの とき"],
    ["始まった 時", "はじまった とき"],
    ["いない 時", "いない とき"],
    ["仕事の 時間", "しごとの じかん"],
    ["何時", "なんじ"],
    ["9時", "9じ"],
    ["日を 決めます", "ひを きめます"],
    ["日が 決まる", "ひが きまる"],
    ["戻った 日", "もどった ひ"],
    ["日程", "にってい"],
    ["4月1日", "4がつついたち"],
    ["1日目", "1にちめ"],
    ["3か月", "3かげつ"],
    ["月末", "げつまつ"],
    ["次の 月", "つぎの つき"],
    ["月30万", "つき30まん"],
    ["何月", "なんがつ"],
    ["月曜日", "げつようび"],
    ["上と 下が 同じ", "うえと したが おなじ"],
    ["熱が 下がらない", "ねつが さがらない"],
    ["空き", "あき"],
    ["出せます", "だせます"],
    ["目次", "もくじ"],
    ["入り口", "いりぐち"],
    ["取り次ぐ", "とりつぐ"],
    ["取り次いで", "とりついで"],
    ["取り次ぎ", "とりつぎ"],
    ["台風", "たいふう"],
    ["名乗る", "なのる"],
    ["事務所", "じむしょ"],
    ["新入社員", "しんにゅうしゃいん"],
    ["変です", "へんです"],
    ["本町", "ほんまち"],
    ["阿波座", "あわざ"],
    ["靱公園", "うつぼこうえん"],
  ])("%s → %s", (source, expected) => {
    expect(
      annotateRuby(source, index)
        .map((x) => x.text)
        .join(""),
    ).toBe(source);
    expect(uncoveredKanji(source, index)).toEqual([]);
    expect(kanaOf(source, index)).toBe(expected);
  });
  it("人数の途中で辞書の下線のために切らない", () => {
    expect(rubyInnerPositions("1人・2人", index)).toEqual(new Set([1, 4]));
  });
  it("読み辞書の構造・重複を確認", () => {
    expect(checkFuriganaEntries(entries)).toEqual([]);
  });
});
