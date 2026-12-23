import { looksJapanese, normalizeJa } from "@/lib/voice-check";

/**
 * 町の 生活（ランチ・飲み会・区役所・スーパー・銀行）の 声・書く 会話の 判定。
 * 決まった ことばが 入って いるかだけで 見ない。N5 の 学生が 言いそうな 正しい 短い 答え（「〜に します」「〜です」「引っ越し」「探して います」）を
 通し、意味が 反対の 文（「飲みません」「出したくないです」「持っていません」）は 通さない。
 undefined を 返す 場面は 今までの 採点（content/talks.json の check）の ままに する。tests/town-replies.test.ts が 場面ごとの 答えを 確かめる。
 */

function endsAsQuestion(raw: string, s: string): boolean {
  return /[?？]\s*$/.test(raw) || /(?:ですか|ますか|でしょうか)$/.test(s);
}

/** 飲み物の 名前（聞きとった 文字と 同じ ように、カタカナは ひらがな・長音は なしに そろえて ある）。 */
const DRINKS =
  /(?:うろん|烏龍|お茶|緑茶|麦茶|紅茶|じゅす|おれんじ|あっぷる|さいだ|じんじゃ|はいぼる|かるぴす|珈琲|みるく|牛乳|のんある|そふとどりんく|らむね|わいん|日本酒|梅酒|焼酎|ういすき|うぃすき|かくてる|お水|お湯|(?:こら|さわ|びる|そだ|こひ)(?:を|に|が|で|は|お願い|おねがい|ください|$)|(?<![一-龠])(?:水|生)(?:を|に|が|で|は|びる|お願い|1|一|ください|$))/;
const DRINK_NEGATION =
  /(?:飲み|のみ)ません|飲めません|飲まない|飲みたくない|いりません|いらない|要りません|ほしくない|欲しくない/;
/** 「〜に します」「〜が いいです」「〜を ください」の 形（飲み物の 名前が 表に 無くても 通す）。 */
const ORDER_FRAME =
  /^(?:じゃあ|では|えっと|あの|それでは)?(?:わたしは|私は|ぼくは|僕は)?(?!何|なに|なん)[^\s]{1,16}?(?:に|が|を|で)(?:します|する|いいです|いい|お願い|おねがい|ください|下さい|いただき|飲みます|のみます)/;

/** 「何に しますか。」「何を 飲みますか。」への 答え。飲み物の 名前が あって、「飲みません」だけの 文では ない。 */
export function drinkOrder(raw: string): boolean {
  const clauses = raw
    .split(/[。、，,.!！?？\n]+/)
    .map(normalizeJa)
    .filter(Boolean);
  return clauses.some((c) => {
    if (DRINK_NEGATION.test(c) || /か$/.test(c)) return false;
    return DRINKS.test(c) || ORDER_FRAME.test(c);
  });
}

/** 部長への「何を 飲みますか。」。ことわる 答え（大丈夫です）も 正しい 答え。 */
function drinkOrDecline(raw: string): boolean {
  const s = normalizeJa(raw);
  if (/(?:大丈夫|だいじょうぶ|結構|けっこう|いりません|まだ(?:あります|大丈夫))/.test(s))
    return true;
  return drinkOrder(raw);
}

/** 自由に 答える 質問（好きな 料理・休み・食べ物）。あいづち・聞き返し・分からない だけは 答えに ならない。 */
export function openAnswer(raw: string): boolean {
  const s = normalizeJa(raw);
  if (s.length < 2 || !looksJapanese(raw)) return false;
  if (
    /^(?:はい|いいえ|うん|ええ|そうです|そうですね|わかりました|ありがとう(?:ございます)?|えっと|ええと|あの|すみません|わかりません|分かりません|しりません|知りません|ないです)$/.test(
      s,
    )
  )
    return false;
  if (endsAsQuestion(raw, s) || /か$/.test(s)) return false;
  // 「好きじゃ ありません」だけでは、何が 好きかを 答えて いない
  if (/^(?:好き|すき|おいしい)(?:じゃ|では)(?:ありません|ない)(?:です)?$/.test(s)) return false;
  return true;
}

/** 「会計は ご一緒ですか。」→ 別々。「1人ずつ」「それぞれ」も 同じ 意味。 */
function payApart(raw: string): boolean {
  const s = normalizeJa(raw);
  if (
    /(?:別々|べつべつ|別|べつ|1人ずつ|一人ずつ|ひとりずつ|それぞれ)(?:で|に|は)?(?:は)?(?:ありません|じゃ(?:ありません|ない)|ではありません|ではない|いや|しません|できません)/.test(
      s,
    )
  )
    return false;
  return /(?:別々|べつべつ|別で|べつで|別会計|べつかいけい|1人ずつ|一人ずつ|ひとりずつ|それぞれ)/.test(
    s,
  );
}

/** 二次会を ことわる 練習。先に 理由か おわびを 言って、帰る・失礼する 意味に する。 */
function declineSecondParty(raw: string): boolean {
  const s = normalizeJa(raw);
  if (
    /(?:帰り|かえり)ません|(?:帰ら|かえら)ない|失礼しません|(?:行き|いき)ます$|(?:行き|いき)たい/.test(
      s,
    )
  )
    return false;
  const leave = /(?:帰り|かえり|帰る|かえる|失礼|しつれい|お先|おさき|遠慮|えんりょ)/.test(s);
  const polite =
    /(?:すみません|すいません|ごめん|申し訳|もうしわけ|ありがとう|ので|から|また今度|またこんど|明日|あした|早い|はやい)/.test(
      s,
    );
  return leave && polite;
}

/** 部長の グラスが 空。「注ぎます」「いかがですか」「何か 飲みますか」など、声を かける 言い方。 */
function offerRefill(raw: string): boolean {
  const s = normalizeJa(raw);
  if (/(?:飲み|のみ)ません(?!か)|注ぎません|つぎません|いりません/.test(s)) return false;
  return /(?:注ぎ|つぎ|いかが|どうぞ|おかわり|お代わり|もう(?:1|一)杯|もういっぱい|追加|ついか|注文|ちゅうもん|(?:飲み|のみ)(?:ます|ません|ましょう)か|頼み|たのみ)/.test(
    s,
  );
}

/** 「ご注文は ありますか。」。ない・大丈夫・頼む、どれも 正しい。 */
function lastOrder(raw: string): boolean {
  const s = normalizeJa(raw);
  if (s.length < 2 || /(?:ですか|ますか)$/.test(s)) return false;
  return /(?:大丈夫|だいじょうぶ|結構|けっこう|いいえ|ありません|ないです|^ない$|以上|いじょう|もういい|お願い|おねがい|ください|下さい|頼み|たのみ|注文し|ちゅうもんし|いりません|要りません|いらない|要らない)/.test(
    s,
  );
}

/** 「今日は どうでしたか。」。よかった ことを 言う。「楽しくなかった」は 別の 意味。 */
function howWasIt(raw: string): boolean {
  const s = normalizeJa(raw);
  if (s.length < 2 || !looksJapanese(raw)) return false;
  if (
    /(?:楽し|たのし|よ|良|いい|おいし|美味し|おもしろ|面白|うれし|すご|よろこ)(?:く|くて)(?:なかった|ない|ありません|なくて)|つまら|最悪|さいあく|だめ|いやだった|嫌だった/.test(
      s,
    )
  )
    return false;
  return /(?:楽し|たのし|よかった|良かった|いい|良い|おいし|美味し|おもしろ|面白|うれしかった|すごかった|勉強|べんきょう|ためになり|ありがとう)/.test(
    s,
  );
}

/** 区役所の 窓口「今日は どう されましたか。」。何の 手続きを したいか。 */
function yakushoAsk(raw: string): boolean {
  const s = normalizeJa(raw);
  if (s.length < 3 || /(?:ですか|ますか|でしょうか)$/.test(s)) return false;
  if (
    /(?:出し|届け|届け出|変え|かえ|もらい|登録|し|やり)(?:ません|たくない|ない)|(?:いりません|必要ありません)/.test(
      s,
    )
  )
    return false;
  const purpose =
    /(?:転入|てんにゅう|引っ?越|引っ?こ|ひっこし|ひっこ|住所|じゅうしょ|転居|てんきょ|届け出|届出|とどけで|住民登録|登録|とうろく|手続き|てつづき)/.test(
      s,
    );
  const intent =
    /(?:出し|だし|届け|とどけ|したい|します|お願い|おねがい|変え|かえ|もらい|来ました|きました|ました|ください|下さい|ほしい|欲しい|必要|ひつよう)/.test(
      s,
    );
  return purpose && intent;
}

/** 「在留カードは お持ちですか。」。持って いる ときだけ 合格。持って いない・忘れた は 先へ 進めない。 */
function haveCard(raw: string): boolean {
  const s = normalizeJa(raw);
  if (
    /(?:持って(?:い)?|もって(?:い)?)(?:ません|ない)|ありません|ないです|^ない$|忘れ|わすれ|家に|いえに|うちに/.test(
      s,
    )
  )
    return false;
  if (/(?:ですか|ますか)$/.test(s)) return false;
  return /^(?:はい|ええ)|あります|これ|どうぞ|(?:持って|もって)(?:い)?ます|お願い|おねがい|出します|だします|見せます|みせます/.test(
    s,
  );
}

/** 「ほかに 何か ありますか。」→ 住民票。「もらいたい」「必要です」も 通す。 */
function juminhyoRequest(raw: string): boolean {
  const s = normalizeJa(raw);
  if (
    /(?:いりません|要りません|いらない|ほしくない|欲しくない|(?:必要|ひつよう)(?:では|じゃ)?(?:ありません|ない))/.test(
      s,
    )
  )
    return false;
  const item = /(?:住民票|じゅうみんひょう|住民ひょう)/.test(s);
  const want =
    /(?:写し|うつし|もらい|ください|下さい|お願い|おねがい|ほしい|欲しい|必要|ひつよう|いります|要ります|取りたい|とりたい|出して|1まい|いちまい|一枚|1枚|発行|はっこう)/.test(
      s,
    );
  return item && want;
}

/** スーパーの「何か お探しですか。」。卵と、探して いる・どこ・ありますか の どれか。 */
function askEggs(raw: string): boolean {
  const s = normalizeJa(raw);
  if (
    /(?:いりません|いらない|要りません|ほしくない|欲しくない|ありません(?!か)|ないです(?!か)|(?:さがし|探し)て(?:い)?ません)/.test(
      s,
    )
  )
    return false;
  const egg = /(?:卵|玉子|たまご)/.test(s);
  const intent =
    /(?:どこ|どちら|どっち|さがし|探し|ありますか|ありませんか|あれば|ほしい|欲しい|ください|下さい|買いたい|かいたい|見つかり|みつかり|場所|ばしょ|教えて|おしえて)/.test(
      s,
    );
  return egg && intent;
}

/** 銀行の 窓口「今日は どう されましたか。」。口座を 作る・開く。 */
function ginkoAsk(raw: string): boolean {
  const s = normalizeJa(raw);
  if (s.length < 3 || /(?:ですか|ますか|でしょうか)$/.test(s)) return false;
  if (
    /(?:作り|つくり|開き|ひらき)(?:ません|たくない)|作らない|つくらない|いりません|ほしくない|解約|かいやく/.test(
      s,
    )
  )
    return false;
  const account = /(?:口座|こうざ)/.test(s);
  const verb =
    /(?:作り|つくり|作って|つくって|作る|つくる|開設|かいせつ|開き|ひらき|開いて|ひらいて|開く|ひらく|お願い|おねがい|したい|ほしい|欲しい|申し込|もうしこ|新しく|あたらしく)/.test(
      s,
    );
  return account && verb;
}

/** 印鑑は ないので サインで いいか。サインの ことを 言う、または 印鑑が ない ことを 言う。 */
function ginkoSign(raw: string, requireSign: boolean): boolean {
  const s = normalizeJa(raw);
  if (
    /サインは?(?:しません|したくない|できません|いりません)|さいんは?(?:しません|したくない|できません|いりません)/.test(
      s,
    )
  )
    return false;
  const sign = /(?:さいん|sign|署名|しょめい)/.test(s);
  if (requireSign) return sign;
  if (sign) return true;
  if (/(?:ですか|ますか)$/.test(s)) return false;
  // 「いいえ、ありません」だけでも、持って いない という 答えに なる。「はい、あります」は 印鑑が ある 意味
  if (
    /(?:持って(?:い)?(?:ません|ない)|もって(?:い)?(?:ません|ない)|ありません|ないです|^ない$|^いいえ|忘れ|わすれ)/.test(
      s,
    )
  )
    return true;
  return false;
}

/** 書く 形（キーが 無い 人）。口座の ことと、サインの ことを 1回で 書く。 */
function ginkoWritten(raw: string): boolean {
  const sentences = raw.split(/[。.!！\n]+/).filter((x) => x.trim());
  // 「口座を作りたいです サインでもいいですか」: 「。」が 無くても、サインの 話の 前で 切って 見る
  const want = raw.replace(/(?:印鑑|いんかん|はんこ|ハンコ|サイン|さいん|sign)[^]*$/i, "");
  return (sentences.some(ginkoAsk) || ginkoAsk(want)) && ginkoSign(raw, true);
}

/** 場面ごとの 判定。undefined は 今までの 採点（talks.json の check）に まかせる。 */
export function judgeTownReply(
  id: string,
  step: number,
  text: string,
  writing = false,
): boolean | undefined {
  switch (id) {
    case "lunch2-pay":
      return step === 0 ? payApart(text) : undefined;
    case "nomikai-drink":
      return step === 0 ? drinkOrder(text) : undefined;
    case "nomikai-chat":
      return step <= 1 ? openAnswer(text) : undefined;
    case "nomikai-kotowaru":
      return declineSecondParty(text);
    case "nomikai-adv-oshaku":
      if (step === 0) return offerRefill(text);
      return step === 1 ? drinkOrDecline(text) : undefined;
    case "nomikai-adv-boss":
      return step === 1 ? openAnswer(text) : undefined;
    case "nomikai-adv-lastorder":
      return lastOrder(text);
    case "nomikai-adv-close":
      return step === 0 ? howWasIt(text) : undefined;
    case "yakusho-ask":
      if (step === 0) return yakushoAsk(text);
      return step === 1 ? haveCard(text) : undefined;
    case "yakusho-juminhyo":
      return juminhyoRequest(text);
    case "super-ask":
      return askEggs(text);
    case "ginko-ask":
      if (writing) return ginkoWritten(text);
      if (step === 0) return ginkoAsk(text);
      return step === 2 ? ginkoSign(text, false) : undefined;
    default:
      return undefined;
  }
}
