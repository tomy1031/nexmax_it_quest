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
export function sickReportCheck(text: string): "apology" | "reason" | "fact" | "absence" | "ok" {
  const { ja } = forms(text);
  const apology = /すみません|すいません|申し訳|もうしわけ|ごめんなさい/.test(ja);
  // 本人の健康状態を推測せず、この朝の設定を否定した文だけで達成にしない。
  // 「熱はないけれど、具合が悪い」のように別の理由が続く場合は、それを読む。
  const condition = ja
    .replace(
      /(?:発熱|熱|ねつ|咳|せき|頭痛|ずつう)(?:が|は|も)?(?:(?:出|で)(?:て(?:は)?い)?)?(?:ありません|ません|ない|なく|なかっ)/g,
      "",
    )
    .replace(/(?:風邪|かぜ|病気|びょうき)(?:では|じゃ)(?:ありません|ない|なく)/g, "")
    .replace(/(?:風邪|かぜ)を?(?:引|ひ)いて(?:は)?い?(?:ない|ません|なく)/g, "")
    .replace(
      /(?:体調|たいちょう|具合|ぐあい)(?:が|は|も)?(?:いい|良い|よい|悪く(?:ない|ありません)|わるく(?:ない|ありません))/g,
      "",
    )
    .replace(/(?:痛|いた)く(?:ない|ありません|なく)/g, "");
  if (/(?:うそ|嘘)(?:の理由|です|を(?:つきます|ついた|ついて|つく))|仮病|けびょう/.test(ja))
    return "fact";
  const reason =
    /熱|ねつ|風邪|かぜ|体調|たいちょう|具合|ぐあい|頭痛|病気|びょうき|痛|いたい|せきが|咳|病院|びょういん|吐き気|気分が悪|きぶんがわる/.test(
      condition,
    );
  if (!reason) return condition !== ja ? "fact" : "reason";
  if (
    /(?:休|やす)み(?:は)?ません|(?:休|やす)まない|(?:欠勤|けっきん)しません|(?:休|やす)みたくない|(?:休|やす)みたくありません|(?:休|やす)み(?:では|じゃ)(?:ない|ありません)|(?:休|やす)まなくて/.test(
      ja,
    )
  )
    return "absence";
  // 今日の欠勤の連絡。「今日と明日」のように両日なら受け付ける。
  if (
    /(?:明日|あした|あす)(?:は|から)?(?:会社を|仕事を)?お?(?:休|やす|欠勤|けっきん)/.test(ja) &&
    !/(?:今日|きょう|本日)(?:と|も|から|、|,)/.test(ja)
  )
    return "absence";
  const absence =
    /(?:休|やす)(?:みます|む(?:ことに|予定|つもり|日|[。.!]|$)|ませて(?:ください|下さい|いただ|頂|もら|ほしい))|(?:休|やす)み(?:たい|です)|(?:休|やす)んでも(?:いい|よろしい|大丈夫|だいじょうぶ)|(?:休|やす)んでいい/.test(
      ja,
    ) ||
    /(?:休|やす)み(?:を)?(?:くださ|下さ|いただ|頂|もら|お願い|おねがい|します|したい|させて)/.test(
      ja,
    ) ||
    /(?:欠勤|けっきん)(?:します|いたします|させて)|(?:出勤|しゅっきん)できません/.test(ja) ||
    /(?:会社|かいしゃ|仕事|しごと)(?:に|へ)は?(?:行|い)けません/.test(ja);
  if (!absence) return "absence";
  return apology ? "ok" : "apology";
}

export function sickOk(text: string): boolean {
  return sickReportCheck(text) === "ok";
}

/** 「9時15分に着きます」のように、始業(9時)より後の時刻に会社へ着く、と伝える文。9時ちょうど以前は遅れではない。 */
function lateArrivalClock(ja: string): boolean {
  const m =
    /([0-9]{1,2})(?:時|じ|:)(半|はん|[0-9]{1,2})?(?:分|ふん|ぷん)?(?:ごろ|頃|ぐらい|くらい)?(?:に|には|までに)?(?:会社に|かいしゃに)?(?:(?:着|つ|行|い)きます|(?:来|き)ます|(?:着|つ)く予定|(?:到着|とうちゃく)(?:します|です|予定))/.exec(
      ja,
    );
  if (!m) return false;
  const hour = Number(m[1]);
  const min = /半|はん/.test(m[2] ?? "") ? 30 : m[2] ? Number(m[2]) : 0;
  return hour > 9 ? hour < 12 : hour === 9 && min > 0 && min < 60;
}

/** 掲示は電車の遅れ。会社への到着見込みは別。未定でも次の連絡を約束できる。 */
export function delayReportCheck(text: string): "ok" | "late" | "minutes" {
  const { ja, en } = forms(text);
  // N5 では「おくれる」より「おそい」を先に習う。「電車がおそいです」「おそく着きます」も遅れの連絡にする。
  const delay =
    /遅れ|おくれ|遅延|ちえん|遅刻|ちこく|(?:遅|おそ)(?:くな|い|く)|(?:間に合|まにあ)いません/.test(
      ja,
    ) || /\b(?:delay(?:ed)?|late)\b/.test(en);
  const denied =
    /(?:遅れ|おくれ)(?:て(?:は)?(?:い|おり)?|は)?(?:ません|ない|ありません)|(?:遅延|ちえん|遅刻|ちこく)(?:は|が|し|してい)?(?:ません|ない|ありません)|(?:遅|おそ)く(?:ない|ありません|なかっ)|(?:遅|おそ)くは(?:ない|ありません)|(?:遅|おそ)く(?:は)?(?:なりません|ならない)/.test(
      ja,
    ) || /\b(?:not|no|never)\s+(?:be\s+)?(?:late|delay(?:ed)?)\b/.test(en);
  if (denied) return "late";
  // 「すみません、9時15分に着きます。」のように、遅れの言葉が無くても、始業(9時)より後の到着時刻を伝えていれば、遅れの連絡になる。
  if (!delay) return lateArrivalClock(ja) ? "ok" : "late";
  // 到着時刻が分からないのに、数字を作るよう求めない。
  const update =
    /(?:連絡|れんらく)(?:を)?(?:し|いたし)ます|(?:知らせ|しらせ|伝え|つたえ)(?:し|いたし)?ます/;
  const when =
    /(?:分|わ)か(?:ったら|りしだい|り次第|れば)|(?:着|つ)いたら|(?:乗|の)ったら|(?:動|うご)いたら|(?:次|つぎ)の(?:駅|えき)で|[0-9]+(?:時|じ|:\d\d)|[1-9]\d*(?:分|ふん|ぷん)(?:後|ご)/;
  if (when.test(ja) && update.test(ja)) return "ok";
  // 時刻での到着見込みも可。連絡時刻の「30分」を遅れる分数と間違えない。
  const clock =
    /(?:[0-9一二三四五六七八九十]+(?:時|じ)(?:半|はん|[0-9一二三四五六七八九十]+(?:分|ふん|ぷん))?|\d{1,2}:\d\d)/g;
  const estimate = ja.replaceAll("@", "").replace(clock, "@");
  if (
    /@(?:ごろ|頃|ぐらい|くらい)?(?:に|には|までに)?(?:会社に|かいしゃに)?(?:(?:着|つ)きます|(?:着|つ)く予定|(?:到着|とうちゃく)(?:します|です|予定))/.test(
      estimate,
    )
  )
    return "ok";
  // 「15分後に連絡しません」のような、到着見込みではない分数は数えない。
  const duration = estimate.replace(
    /(?:[0-9]+|[一二三四五六七八九十]+)(?:分|ふん|ぷん)(?:後|ご)(?=に?(?:また|再度)?(?:連絡|れんらく|お?知らせ|お?しらせ|伝え|つたえ))/g,
    "",
  );
  return /(?:[1-9]\d*|[一二三四五六七八九十]+)(?:分|ふん|ぷん|min)(?!前|まえ)/.test(duration)
    ? "ok"
    : "minutes";
}

/** 「おそい」「おそく着きます」と書いて通った文。「おくれます」という言い方を教える合図に使う。 */
export function usedOsoi(text: string): boolean {
  const { ja } = forms(text);
  return /(?:遅|おそ)(?:い|く)/.test(ja) && !/遅れ|おくれ|遅延|ちえん|遅刻|ちこく/.test(ja);
}
