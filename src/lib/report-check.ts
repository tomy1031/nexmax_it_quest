import { toHiragana } from "@/lib/text/normalize";

function forms(text: string) {
  const en = text.normalize("NFKC").toLowerCase();
  return { en, ja: toHiragana(en).replace(/\s/g, "") };
}

/** 到着の報告。「着る」「〜について」のような別の意味や、未到着・予定の文は達成にしない。 */
export function reportOk(text: string): boolean {
  const { ja, en } = forms(text);
  if (
    /(?:着|つ)いて(?:は)?(?:い|おり)?(?:ない|ません)|(?:到着|とうちゃく)して(?:は)?(?:い|おり)?(?:ない|ません)/.test(
      ja,
    )
  )
    return false;
  if (/\b(?:not|never|haven['’]t|hasn['’]t)\s+(?:yet\s+)?arrived\b/.test(en)) return false;
  return (
    /(?:着|つ)(?:(?:きました|いています|いております)(?!か(?:[。!?]|$)|\?)|いた(?:[。.!、,]|よ|ところ|ので|から|$))/.test(
      ja,
    ) ||
    /(?:到着|とうちゃく)(?:しました|いたしました|した|しています|です|[。.!]|$)(?!か(?:[。!?]|$)|\?)/.test(
      ja,
    ) ||
    /\barrived\b/.test(en)
  );
}

/** 共通の到着表現と、課題ごとに伝える場所を別々に確認する。 */
export function arrivalReportCheck(text: string, home: boolean): "arrival" | "place" | "ok" {
  if (!reportOk(text)) return "arrival";
  const { ja } = forms(text);
  const place = home
    ? /天王寺|てんのうじ|tennoji|(?:家|いえ|うち|自宅|じたく)の(?:近くの|ちかくの)?(?:駅|えき)/
    : /阿波座|あわざ|awaza|(?:会社|かいしゃ)の(?:近くの|ちかくの)?(?:駅|えき)/;
  // 「阿波座から天王寺に着いた」のように、出発駅を書いただけでは到着駅にならない。
  const destination = ja.replace(
    /(?:天王寺|てんのうじ|阿波座|あわざ|awaza|tennoji)(?:駅|えき)?から/g,
    "",
  );
  return place.test(destination) ? "ok" : "place";
}

/** この場面は体調不良の連絡。理由は「ので・から」でつながなくても、別の文で伝えられる。 */
export function sickReportCheck(text: string): "apology" | "reason" | "absence" | "ok" {
  const { ja } = forms(text);
  const apology = /すみません|すいません|申し訳|もうしわけ|ごめんなさい/.test(ja);
  const reason =
    /熱|ねつ|風邪|かぜ|体調|たいちょう|具合|ぐあい|頭痛|病気|びょうき|痛|いたい|せきが|咳|病院|びょういん|吐き気/.test(
      ja,
    );
  if (!reason) return "reason";
  if (/(?:休|やす)み(?:は)?ません|(?:休|やす)まない|(?:欠勤|けっきん)しません/.test(ja))
    return "absence";
  // 今日の欠勤の連絡。「今日と明日」のように両日なら受け付ける。
  if (
    /(?:明日|あした|あす)(?:は|から)?(?:会社を|仕事を)?お?(?:休|やす|欠勤|けっきん)/.test(ja) &&
    !/(?:今日|きょう|本日)(?:と|も|から|、|,)/.test(ja)
  )
    return "absence";
  const absence =
    /(?:休|やす)(?:みます|む(?:ことに|予定|つもり|日|[。.!]|$)|ませて(?:ください|下さい|いただ|頂|もら|ほしい))/.test(
      ja,
    ) ||
    /(?:休|やす)み(?:を)?(?:いただ|頂|もら|お願い|おねがい|します|したい|させて)/.test(ja) ||
    /(?:欠勤|けっきん)(?:します|いたします|させて)|(?:出勤|しゅっきん)できません/.test(ja) ||
    /(?:会社|かいしゃ|仕事|しごと)(?:に|へ)は?(?:行|い)けません/.test(ja);
  if (!absence) return "absence";
  return apology ? "ok" : "apology";
}

export function sickOk(text: string): boolean {
  return sickReportCheck(text) === "ok";
}

/** 電車の掲示（約15分）と出社の見込みは別。予想する分数は固定せず、正の分数を確かめる。 */
export function delayReportCheck(text: string): "ok" | "late" | "minutes" {
  const { ja, en } = forms(text);
  const delay =
    /遅れ|おくれ|遅延|ちえん|遅刻|ちこく|(?:遅|おそ)くな|(?:間に合|まにあ)いません/.test(ja) ||
    /\b(?:delay(?:ed)?|late)\b/.test(en);
  const denied =
    /(?:遅れ|おくれ)(?:て(?:は)?(?:い|おり)?|は)?(?:ません|ない|ありません)|(?:遅延|ちえん|遅刻|ちこく)(?:は|が|し|してい)?(?:ません|ない|ありません)/.test(
      ja,
    ) || /\b(?:not|no|never)\s+(?:be\s+)?(?:late|delay(?:ed)?)\b/.test(en);
  if (!delay || denied) return "late";
  if (!/(?:[1-9]\d*|[一二三四五六七八九十]+)(?:分|ふん|ぷん|min)/.test(ja)) return "minutes";
  return "ok";
}
