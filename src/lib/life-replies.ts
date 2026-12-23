import { looksJapanese, normalizeJa } from "@/lib/voice-check";

/**
 * 日本の生活のステージ（週末の京都・風邪・病院・不在票・有給）の、話す・書く答えの見かた。
 * 語の一部分だけで合格にすると、正しい答えが落ちたり、意味が反対の文が通ったりする。
 * ここでは「正しい答えは通す・意味が反対の文は止める」を場面ごとに決める（tests/life-replies.test.ts）。
 * true = 合格、false = 不合格、undefined = 決まった言葉の組（content/talks.json の check）にまかせる。
 */

/** 体の所・病気の名前。 */
const BODY =
  /熱|ねつ|のど|喉|頭|あたま|せき|咳|鼻|はな|おなか|お腹|はら|胃|風邪|かぜ|体|からだ|寒気|さむけ|ずつう|はきけ|吐き気|具合|ぐあい|気分|きぶん|くしゃみ/;
/** 体の様子（痛い・ある・出る・ひく）。 */
const STATE =
  /痛|いた|あり|ある|出|でま|でて|でる|ひき|ひい|引き|引い|だる|つら|苦し|悪|わる|しんどい|はれ|腫|かゆ|止まらな|とまらな/;

/** 「痛くない」「熱は ありません」のような、体の様子を打ち消した部分を取りのぞく。 */
function withoutDenied(s: string): string {
  return s
    .replace(
      /(?:のど|喉|頭|あたま|おなか|お腹|はら|胃|鼻|はな|熱|ねつ|せき|咳|体|からだ)(?:は|も|が)?(?:痛く|いたく)(?:ない|ありません|なく)/g,
      "",
    )
    .replace(
      /(?:痛み|いたみ|熱|ねつ|せき|咳|寒気|さむけ|ずつう|頭痛|はきけ|吐き気)(?:は|も|が)?(?:ありません|ない|出ていません|でていません|出ません|でません)/g,
      "",
    )
    .replace(/(?:風邪|かぜ)(?:では|じゃ)(?:ありません|ない)/g, "")
    .replace(/(?:風邪|かぜ)(?:を)?(?:ひ|引)いて(?:い)?(?:ません|ない)/g, "");
}

/** 「どう しましたか」に、体の所と様子を言ったか（薬局・診察）。「熱が 出ました」「風邪を ひきました」も よい。 */
export function symptomAnswer(text: string): boolean {
  const s = withoutDenied(normalizeJa(text));
  if (BODY.test(s) && STATE.test(s)) return true;
  // 「熱です」「風邪だと 思います」だけの 短い 答えも、体の 具合を 伝えて いる
  return /^(?:はい|えっと|あの|すみません|たぶん)?(?:少し|すこし)?(?:熱|ねつ|せき|咳|風邪|かぜ|頭痛|ずつう|寒気|さむけ)(?:です|だと(?:思い|おもい)ます|みたいです|かもしれません)$/.test(
    s,
  );
}

const PLACE =
  /京都|きょうと|伏見|ふしみ|稲荷|いなり|神戸|こうべ|北野|きたの|南京町|なんきんまち|鹿|しか(?:に|を|が)|大仏|だいぶつ|東大寺|とうだいじ|神社|じんじゃ|鳥居|とりい|千本|せんぼん|参り|まいり|奈良|大阪|おおさか/;
/** 「〜ました」「〜でした」「〜った」で 終わる（「あした」の「した」は 数えない）。 */
const DONE = /(?:ました|でした|った|いた|んだ|べた|みた)(?:よ|ね|けど|が)?$/;
const DONE_SURU =
  /(?:勉強|べんきょう|散歩|さんぽ|買い物|かいもの|掃除|そうじ|洗濯|せんたく|料理|りょうり|電話|でんわ|仕事|しごと)した$/;

/** 週末の話: 行った所・した事を 言ったか。自分の体験を 自由に 話して よい（行かなかった、だけは 止める）。 */
export function weekendWhere(text: string): boolean {
  const s = normalizeJa(text);
  if (s.length < 2) return false;
  if (
    /(?:行き|いき|行か|いか|行って|いって|行け|いけ)(?:ません|なかった|ない|ませんでした|ていません)|(?:何も|なにも)(?:し|行き|いき)(?:ません|なかった)/.test(
      s,
    )
  )
    return false;
  // 「京都へ 行きたいです」「京都は どこですか」は、週末に した ことの 答えでは ない
  if (
    !/(?:ました|でした|った)/.test(s) &&
    /(?:たい(?:です)?|ます|ませんか|ですか|でしょうか|(?:じゃ|では)(?:ない|ありません)(?:です)?)$/.test(
      s,
    )
  )
    return false;
  return PLACE.test(s) || DONE.test(s) || DONE_SURU.test(s);
}

/** 体温の答え: 先に表示した体温計の 37.8度。「はい、」「くらい」「37点8」「さんじゅうななてんはち」も よい。 */
const DEGREE_NUM =
  /(?:37[.,点]80*|37度8分?|三十七[度点]八分?|さんじゅうなな(?:ど|てん)はち(?:ぶ|ふん)?)/;
const DEGREE_HEAD =
  /^(?:はい|ええ|えっと|えーと|あの)?(?:(?:今朝|けさ|今|いま|体温|たいおん|熱|ねつ)(?:は|が|の熱は|の体温は)?)?約?/;
const DEGREE_TAIL =
  /(?:度|°c|ど)?(?:くらい|ぐらい|ほど)?(?:です|でした|ありました|あります|でしたよ|ですよ|ですね|ですが)?(?:くらい|ぐらい)?$/;
const DEGREE = new RegExp(DEGREE_HEAD.source + DEGREE_NUM.source + DEGREE_TAIL.source);

export function degreeAnswer(text: string): boolean {
  const s = text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\u3000、。，!！?？]/g, "");
  return DEGREE.test(s);
}

const SINCE_RIGHT =
  /おととい|一昨日|13日|十三日|じゅうさんにち|2日前|二日前|ふつかまえ|4\/13|四月十三|月曜|げつよう/;

/** 病気が始まった時: 前の話（薬局の朝＝13日）から数えて「おととい」。 */
export function sinceAnswer(text: string): boolean {
  return SINCE_RIGHT.test(normalizeJa(text));
}

/** インターホンの 返事: 「今から ドアへ 行きます」と 伝える。「待って」「お待ちください」「開けます」「どうぞ」も よい。 */
export function intercomAnswer(text: string): boolean {
  const s = normalizeJa(text);
  if (
    /(?:行き|いき|行か|いか|行け|いけ|開け|あけ|出|で|待ち|まち|待て|まて)(?:ません|ない|なくて|ないで)|(?:待た|またない|まった)(?:ない|ないで)|いません|不在|ふざい/.test(
      s,
    )
  )
    return false;
  return /行き|行く|行って|いきま|いきたい|いって|いくよ|待って|まって|お待ち|おまち|開け|あけま|あけて|どうぞ|出ます|でます|向かい|むかい/.test(
    s,
  );
}

/** 玄関で はんこが ないとき、サインで いいかを 聞く（「サインは しません」は 止める）。 */
export function signNegated(text: string): boolean {
  const s = normalizeJa(text);
  return /(?:さいん|sign)(?:は|を|も)?(?:しません|しない|できません|書きません|かきません|いりません|いやです)/.test(
    s,
  );
}

const HANDOVER_ACT =
  /(?:お願い|おねがい|わたし|渡し|頼み|たのみ|任せ|まかせ|引きつぎ|引き継ぎ|ひきつぎ|共有|きょうゆう)/;
const HANDOVER_NO = new RegExp(
  HANDOVER_ACT.source + /(?:しません|しない|いたしません|できません)/.source,
);
const HANDOVER_PERSON =
  /(?:さん|同僚|どうりょう|ちーむ|担当者|たんとうしゃ|先輩|せんぱい|上司|じょうし|へんでぃ|へんりー)(?:に|へ|と)(?:は)?[ぁ-ん一-龠]{0,10}?/;
const HANDOVER_END = /(?:し|いたし)?(?:ます|ました|ておきます|ますね|ましょう|する|たいです)$/;
const HANDOVER = new RegExp(HANDOVER_PERSON.source + HANDOVER_ACT.source + HANDOVER_END.source);

/** 休む日の 仕事を 人に わたす・たのむ 言い方（「ヘンディさんに お願いします」「テストを ヘンディさんに わたします」）。 */
export function handoverToPerson(text: string): boolean {
  const s = normalizeJa(text);
  if (HANDOVER_NO.test(s)) return false;
  return HANDOVER.test(s);
}

const NOT_AN_ANSWER =
  /^(?:(?:はい|いいえ|うん|ええ)?(?:そうです(?:ね)?)?|(?:わかり|分かり)(?:ました|ません)|(?:知り|しり)ません|ありがとう(?:ございます)?|(?:おはよう|こんにちは|お疲れ|おつかれ).*|(?:特に|とくに)?(?:何も|なにも)(?:ありません|ないです|(?:使い|つかい)ません|(?:し|買い|かい)ません))$/;

/**
 * はじめての 給料の 話（0 = 何に 使いますか、1 = どうして ですか）。使い道は 自由なので、正しい 使い道は 決めない。
 * 「はい」だけ・あいさつ・聞き返し（〜か）だけを 止める。「まだ 決めて いません」も 本当の 答えなので 通す。
 */
export function salaryAnswer(step: number, text: string): boolean {
  const s = normalizeJa(text);
  if (s.length < 2 || !looksJapanese(text) || NOT_AN_ANSWER.test(s)) return false;
  if (/(?:です|ます|でしょう)か$/.test(s)) return false;
  // 「送りません」だけでは 使い道が 分からない（「まだ 決めて いません」は 本当の 答え）
  if (step === 0) return !/(?:ません|ないです|ない)$/.test(s) || /(?:決め|きめ|決ま|きま)/.test(s);
  // 理由: 〜から・〜ので・〜ため・〜たい・ほしい、または 理由に なる 様子を 言い切る（「今の くつは 古いです」）
  return /から|ので|ため|たい|ほし|欲し|です|ます|ました|ません/.test(s);
}

/**
 * 100円ショップの 値段を くらべる 答え: 「日本の ほうが 安いです」。
 * 「カンボジアの ほうが 安いです」「日本は 安く ないです」は、同じ ことばが 入って いても 止める。
 */
export function japanCheaper(text: string): boolean {
  const s = normalizeJa(text);
  if (/(?:安く|やすく)(?:は)?(?:ない|ありません)/.test(s)) return false;
  if (
    /(?:かんぼじあ|カンボジア)(?:の(?:ほう|方))?(?:が|は|も)(?!.*(?:日本|にほん|にっぽん)).*(?:安|やす)/.test(
      s,
    )
  )
    return false;
  if (/(?:日本|にほん|にっぽん)より/.test(s)) return false;
  return /(?:日本|にほん|にっぽん).*(?:安い|やすい|安く|やすく)/.test(s);
}

/** 話す・書く答えの 場面ごとの 見かた。 */
export function judgeLifeReply(
  id: string,
  step: number,
  text: string,
  writing = false,
): boolean | undefined {
  switch (id) {
    case "kyoto-shumatsu":
    case "nara-shumatsu":
    case "kobe-shumatsu":
      // 2つ目から 後ろは talks.json の とおり（感想は check を 置かないので、日本語で 答えて いれば よい）
      return step === 0 ? weekendWhere(text) : undefined;
    case "kusuri-ask":
      return step === 0 ? symptomAnswer(text) : undefined;
    case "byoin-shinsatsu":
      if (step === 0) return symptomAnswer(text);
      if (step === 1) return sinceAnswer(text);
      if (step === 2) return degreeAnswer(text);
      return undefined;
    case "yubin-intercom":
      return intercomAnswer(text);
    case "yubin-genkan":
      return (step === 1 || writing) && signNegated(text) ? false : undefined;
    case "hyakkin-tomo":
      return japanCheaper(text);
    case "kyuryo-tsukaimichi":
      return salaryAnswer(step, text);
    default:
      return undefined;
  }
}
