const KANJI_NUMBER = "〇一二三四五六七八九";

/** 時刻の 文字を 数字に する（八時四十五分・はちじよんじゅうごふん・8:45 → 8時45分）。 */
export function clockText(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[\s、,]/g, "")
    .replace(/([0-9]+):([0-9]{2})/g, "$1時$2分")
    .replace(/はちじ/g, "8時")
    .replace(/(?:くじ|きゅうじ)/g, "9時")
    .replace(/([一二三四五])?十([一二三四五六七八九])?/g, (_, a?: string, b?: string) =>
      String((a ? KANJI_NUMBER.indexOf(a) : 1) * 10 + (b ? KANJI_NUMBER.indexOf(b) : 0)),
    )
    .replace(/[一二三四五六七八九]/g, (c) => String(KANJI_NUMBER.indexOf(c)))
    .replace(/(?:よんじゅうご|しじゅうご)/g, "45")
    .replace(/(?:ごじゅっ|ごじっ)/g, "50")
    .replace(/(?:よんじゅっ|よんじっ)/g, "40")
    .replace(/(?:さんじゅっ|さんじっ)/g, "30")
    .replace(/(?:にじゅっ|にじっ)/g, "20")
    .replace(/じゅうご/g, "15")
    .replace(/(?:じゅっ|じっ)/g, "10")
    .replace(/(?:はん|半)/g, "30分")
    .replace(/じ(?=に|の|まえ|前|です|ごろ|$)/g, "時")
    .replace(/(?:ふん|ぷん)/g, "分")
    .replace(/(?:まえ|より早く|よりはやく)/g, "前")
    .replace(/までに/g, "前に");
}
