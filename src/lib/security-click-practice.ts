/** 架空の練習用の記録だけを照合する。実際の事故の判定には使わない。 */
export function checkClickedMailPractice(action: string, when: string) {
  const normalized = action
    .normalize("NFKC")
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  const sentences = normalized.split(/[。.!！?？\n]/).map((s) => s.replace(/[\s、,「」『』]/g, ""));
  const what = sentences.some((s) => {
    const rest =
      /^(?:すみません|まちがえて|間違えて|うっかり|誤って|あやまって)*(?:(?:怪しい|あやしい|不審な|ふしんな|その|この)?めーる(?:の中の|のなかの|の))?(?:本文の|ほんぶんの)?りんく(.*)$/.exec(
        s,
      )?.[1];
    if (rest === undefined) return false;
    // 「何を」の欄なので、名詞での短い答えもよい。
    if (/^(?:です)?$/.test(rest)) return true;
    const verb = rest.replace(
      /^(?:を|は)?(?:まちがえて|間違えて|うっかり|誤って|あやまって|1回|一回)*/,
      "",
    );
    return /^(?:(?:押し|おし|くりっくし|たっぷし)(?:ました|た|てしまいました|てしまった)|(?:開き|ひらき)ました|(?:開い|ひらい)(?:た|てしまいました|てしまった))$/.test(
      verb,
    );
  });
  const contradiction = sentences.some((s) =>
    /(?:押して|おして|くりっくして|たっぷして|開いて|ひらいて)(?:いない|いません|ない|ません)|(?:押さ|おさ|開か|ひらか)なかった|(?:押し|おし|開き|ひらき)ませんでした/.test(
      s,
    ),
  );
  const time = when
    .normalize("NFKC")
    .replace(/\s/g, "")
    .replace(/[。.!！]+$/, "");
  const moment =
    /^(?:(?:押した|おした)のは|(?:時刻|じこく|時間|じかん)は)?(?:(?:午後|ごご)?(?:0?1|一|いち)|(?:13|十三|じゅうさん))(?:時|じ|:)(?:15|十五|じゅうご)(?:分|ふん|ぷん)?(?:ごろ|頃|くらい|ぐらい)?(?:です|でした)?$/.test(
      time,
    );
  return { what: what && !contradiction && !/[?？]\s*$/.test(normalized), when: moment };
}
