import { t } from "@/lib/t";
import { normalizeJa } from "@/lib/voice-check";

/** A missing speech transcript is a recording/recognition problem, not a wrong answer. */
export const TALK_STUCK_AFTER = 3;

export function hasSpeechTranscript(text: string): boolean {
  return /[\p{L}\p{N}]/u.test(text);
}

/** Keep an incomplete sentence frame visible without displaying the complete answer. */
export function isTalkPattern(text: string): boolean {
  return /[〜～＿_]|（[^）]+）/.test(text);
}

/** Keep quoted learner speech intact while making coaching match the input mode. */
export function talkRetryCue(retry: string, model: string, typed: boolean): string {
  const quote = model.trim().replace(/^「|」$/g, "");
  if (quote && !isTalkPattern(quote)) {
    // Some legacy retries append a full example. Save it for the model disclosure.
    const tail = `「${quote}」`;
    if (retry.endsWith(tail)) retry = retry.slice(0, -tail.length).trimEnd();
  }
  if (!typed) return retry;
  return retry
    .split(/(「[^」]*」)/)
    .map((part) =>
      part.startsWith("「")
        ? part
        : part
            .replace(/言って *みましょう/g, t("talk.feedback.writeTry"))
            .replace(/言って *ください/g, t("talk.feedback.writePlease"))
            .replace(/言いましょう/g, t("talk.feedback.writeSuggest"))
            .replace(/言います/g, t("talk.feedback.writeDo")),
    )
    .join("");
}

/** 聞き返すことも仕事の一部。実際のやり直し（「もう一度テストします」）と区別する。 */
export function requestsReplay(text: string): boolean {
  const s = normalizeJa(text).replace(/^(すみません|すいません|ごめんなさい)/, "");
  if (/^(?:よく|あまり)?(?:聞き取れ|聞こえ|ききとれ|きこえ)ません(?:でした)?$/.test(s)) return true;
  const lead =
    /^(?:もう(?:一度|1度|いちど|一回|1回|いっかい)|もう少しゆっくり|もうすこしゆっくり|ゆっくり)(?:ゆっくり)?/;
  if (!lead.test(s)) return false;
  const rest = s.replace(lead, "").replace(/^(?:言って|いって|話して|はなして|読んで|よんで)/, "");
  return /^(?:(?:お願い|おねがい)(?:します|いたします|できますか)|ください|(?:もらえ|いただけ|くれ)(?:ますか|ませんか))?$/.test(
    rest,
  );
}

/** 自由回答で、あいづちだけを仕事の報告や説明としない。はい・いいえで答えられる質問は除く。 */
export function lacksTalkDetail(
  id: string,
  index: number,
  text: string,
  deep: boolean,
  question = "",
): boolean {
  const s = normalizeJa(text);
  // 「分かりません」はバグ等の未確認事項に対しては大切な報告。名前を聞いたときだけ聞き直す。
  if (
    id === "hendy" &&
    index === 1 &&
    /^(?:名前は|なまえは)?(?:わかりません|分かりません|知りません|しりません)(?:でした)?$/.test(s)
  )
    return true;
  const onlyReply =
    /^(?:はい|いいえ|うん|そうです|ありがとう(?:ございます)?|わかりました|分かりました|えっと|あの)$/.test(
      s,
    );
  // 同じ上級会話でも「ほかの画面でも起きますか」と「次は何を確かめますか」は区別する。
  if (deep && index > 0)
    return (
      onlyReply &&
      /何を|何回|何時|どうして|どんな|どうやって|言ってみて/.test(normalizeJa(question))
    );
  if (id === "chorei-standup" || id === "chorei-standup-deep") {
    if (!deep && index >= 2) {
      // 「特にありません」は完成した報告。「質問です」だけでは、次の人が対応できない。
      return /^(?:はい)?(?:質問|しつもん)(?:(?:が)?(?:あります|ある)|です|したいです)?$/.test(s);
    }
    return (
      onlyReply ||
      /^(?:はい)?(?:(?:昨日|きのう|今日|きょう)(?:は|と|も|が|に)?)+(?:です|でした|だ|だった)?$/.test(
        s,
      )
    );
  }
  return (
    onlyReply &&
    (id === "aoba-soudan" ||
      // 「好きな 食べ物は 何ですか」に「はい」だけでは 答えに ならない（「はい・いいえ」で 答える 質問は 除く）
      (/^lunch(?:-adv)?-eat$/.test(id) && /何|どこ/.test(question)) ||
      (id === "hendy" && index > 0) ||
      (id === "nomikai-adv-boss" && index !== 1))
  );
}

/**
 * 仕事の会話で、語群だけだと逆の意味まで認める例を取り除く。
 * 自由回答の意味を推測して採点するための関数ではない。書く代替と声の双方で使う。
 */
export function conflictsWithTask(id: string, index: number, text: string): boolean {
  const s = normalizeJa(text);
  if (id === "shacho-check" || id === "speech-check") {
    // 「外に出してはいけません」などの禁止は正しい教訓。
    if (
      /(?:情報|じょうほう).{0,12}(?:外|そと|社外|しゃがい)(?:に|へ)?(?:持ち|もち)?(?:出し|だし)(?:ます|ました|ましょう)/.test(
        s,
      )
    )
      return true;
    if (
      /(?:情報|じょうほう).{0,12}(?:外|そと|社外|しゃがい)(?:に|へ)?(?:持ち|もち)?(?:出す|だす|出してもいい|だしてもいい)(?:こと|事|です|よ|ね|ことです)?$/.test(
        s,
      )
    )
      return true;
    if (
      /(?:時間|じかん).{0,4}(?:(?:守ら|まもら)(?:ない|なくていい)|(?:守り|まもり)ません)|(?:聞き|きき|相談し|そうだんし|あいさつし|挨拶し)ません$/.test(
        s,
      )
    )
      return true;
    // 「おくれる とき、連絡しない」「質問は しません」は 社長の 話と 反対
    if (
      /(?:連絡|れんらく|質問|しつもん|相談|そうだん)(?:は|を|も)?(?:しません|しない)(?:こと|事)?(?:です)?$|(?:聞か|きか)ない(?:こと|事)?(?:です)?$/.test(
        s,
      )
    )
      return true;
  }
  if (id === "sec-hokoku") {
    if (index === 0)
      return (
        !/(?:怪しい|あやしい|不審|ふしん|ふぃっしんぐ|変な|へんな|おかしい|おかしな)/.test(s) ||
        /(?:来|届[いき]|とど[いき])(?:て(?:は)?い?)?ません/.test(s)
      );
    return /(?:押し|おし|くりっくし|たっぷし|開き|ひらき|開い|ひらい)(?:ました|てしまいました|た)$/.test(
      s,
    );
  }
  if (id === "denwa-uketsuke") return !/(?:ねくすとめいく|nextmake)/.test(s);
  if (id === "toritsugi-nanori" || id === "yamamoto-greet")
    return /(?:ねくすとめいく|nextmake)(?:です|でございます)(?:よろしく(?:お願い|おねがい)?(?:します|いたします)?)?$/.test(
      s,
    );
  if (id === "toritsugi-seki")
    return /(?:席|せき)(?:に|には)(?:います|おります)|(?:電話|でんわ|折り返し|おりかえし)(?:は|を)?(?:しません|しない|できません)/.test(
      s,
    );
  // 「待ちません」「待って います」は お願いに ならない。お客さまには、自分の 会社の 人に「さん」を 付けない
  if (id === "toritsugi-shosho")
    return /(?:待ち|まち)(?:ます|ました|ません)$|(?:待って|まって)(?:い)?(?:ます|ません)$|(?:へんでぃ|へんりー|へんり|へんで)(?:さん|様|さま)/.test(
      s,
    );
  if (id === "gate-kotowaru") return /(?:聞か|きか|行か|いか)ないで/.test(s);
  if (id === "shogai-renraku")
    return (
      /(?:押せ|おせ)(?:ます|ました|る)(?:と|よ|$)/.test(s) &&
      !/(?:押せ|おせ)(?:ない|ません)/.test(s)
    );
  if (id === "konbini-register" && index === 2)
    return /(?:現金|げんきん|かーど|かど)(?:は|が)(?:ありません|ないです|ない)$/.test(s);
  // 「ボタンに まちがいは ありません」は、見つけた 報告と 反対
  if (id === "ticket-betsu")
    return /(?:まちがい|間違い|ばぐ|ちがう所|ちがうところ|変な所|変なところ|おかしい所|おかしいところ)(?:は|が|も)?(?:ありません|ないです|ない)/.test(
      s,
    );
  if (id === "lunch-adv-nani") return /(?:何|なに|なん)(?:でも|も)/.test(s);
  if (id === "chorei" && index === 0)
    return /(?:お願い|おねがい)(?:は)?(?:しません|しない)/.test(s);
  if (id === "yamamoto-close") return /(?:連絡|れんらく)(?:は|を)?(?:しません|しない)/.test(s);
  if (id === "ses-risa-greet") return /^(?:はじめまして|初めまして)よろしく/.test(s);
  if (id.startsWith("mensetsu-renshu") || id === "mensetsu-honban") {
    if (
      index === 0 &&
      /^(?:はじめまして|初めまして)?(?:です|と?申します|と?もうします)よろしく/.test(s)
    )
      return true;
    if (index <= 1 && /(?:勉強|べんきょう)(?:を|は)?(?:やめました|止めました)$/.test(s))
      return true;
  }
  if (id === "mensetsu-shitsumon" || id === "mensetsu-renshu-shitsumon") {
    return /^(?:ですか|ますか|でしょうか|教えてください|おしえてください|昼ごはんですか)$/.test(s);
  }
  if ((id === "jikan-kakunin" || id === "mensetsu-jikan") && index === 1) {
    const action =
      /(?:連絡|れんらく|電話|でんわ)(?:を|は|も)?(?:します|いたします|する|を入れます|しました|しましょう)/;
    const refusal =
      /(?:連絡|れんらく|電話|でんわ)(?:を|は|も)?(?:しない|しません|できません|せず|要りません|いりません|しなくていい)/;
    // 電話できないのでチャットで連絡する、は正しい。
    return refusal.test(s) && !action.test(s);
  }
  if (id === "jikan-kakunin" && index === 0) {
    return /(?:午後|ごご|夜|よる|1)9(?:時|じ|:)45|(?:9(?:時|じ|:)45|九時四十五)(?:分|ふん)?(?:では|じゃ)(?:ありません|ない)/.test(
      s,
    );
  }
  if (id === "mensetsu-renshu-komatta" || (id === "mensetsu-honban" && index === 2)) {
    if (
      /(?:質問|しつもん|相談|そうだん)(?:は|を|も)?(?:しません|しない|せず)|(?:聞き|きき|調べ|しらべ)ません|(?:聞か|きか|調べ|しらべ)ない/.test(
        s,
      )
    ) {
      return !/(?:聞き|きき|調べ|しらべ)(?:ます|てみます)|(?:質問|しつもん|相談|そうだん)(?:を)?(?:します|する|いたします)/.test(
        s,
      );
    }
  }
  if (id === "toritsugi-tsutaeru") {
    return /(?:電話|でんわ)(?:は|が|も)?(?:ありません|なかった|ない|ありませんでした|来ていません|きていません)/.test(
      s,
    );
  }
  if (id === "yukyu-sodan") {
    if (
      /(?:木曜|もく).*(?:金曜|きん)(?:日|ようび)?(?:です|の|で|は|合計|ごうけい|合わせて|あわせて)*(?:1|[3-9]|一|三|四|五|六|七|八|九)日(?:間|かん)?(?:です|休みます|やすみます)?$/.test(
        s,
      )
    )
      return true;
    return /(?:引きつぎ|引き継ぎ|引継ぎ|ひきつぎ|お願い|おねがい)(?:を|は|も)?(?:しません|しない|しなくていい)|(?:引き継|引きつ|ひきつ)(?:がない|ぎません)|めも(?:を|は|も)?(?:残しません|書きません)|(?:休み|やすみ)ません/.test(
      s,
    );
  }
  if (
    id === "irai-ok" &&
    /(?:どこ|何|なに|どれ)(?:を|に)(?:押し|おし|くりっくし|たっぷし)(?:ますか|たらいいですか)$/.test(
      s,
    )
  )
    return true;
  if (
    id === "irai-doko" &&
    /(?:といれ|お手洗い|おてあらい|駅|えき|会議室|かいぎしつ)(?:は|が|の場所は)(?:どこ|どちら)/.test(
      s,
    )
  )
    return true;
  if (
    id === "irai-itsu" &&
    /(?:始ま|はじま|開始し|かいしし|始め|はじめ)(?:りますか|ますか|るの|る予定)/.test(s) &&
    !/(?:まで|期限|きげん|納期|のうき)/.test(s)
  )
    return true;
  if (id === "irai-doko" || id === "irai-itsu" || id === "irai-ok") {
    // 「いつ？」のような短い聞き方も残す。「場所はここです」「期限は決めません」は質問ではない。
    return (
      !/[?？]\s*$/.test(text) &&
      /(?:です|ます|でした|ました|ません|分かりました|ない|ある|だ)$/.test(s) &&
      !/(?:教えて|おしえて|お願い|おねがい)(?:いただきたいです|します|いたします)$/.test(s)
    );
  }
  return false;
}
