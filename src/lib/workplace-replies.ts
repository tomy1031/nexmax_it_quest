import type { Talk } from "@/content/schema";
import { t } from "@/lib/t";
import { normalizeJa } from "@/lib/voice-check";

/** 「二人」「2名」の意味は同じ。ただし、12人・2皿・2人ではない、は別の答え。 */
const TWO_GUESTS =
  /^(?:はい|ええ)?(?:(?:(?:全部|ぜんぶ|合計|ごうけい)で|(?:私たち|わたしたち)は|(?:大人|おとな)(?:が)?|へんでぃさんと(?:私|わたし)(?:の|で)?))?(?:(?:2|二)(?:人|名|にん|めい)|ふたり|ににん|にめい)(?:様|さま)?(?:です|で|だ|います|になります|で(?:来ました|きました))?(?:(?:お願い|おねがい)します)?$/;

/** 受付では本人の名前と用件を確かめる。敬語も、おじぎも、名前の代わりにならない。 */
function reception(text: string, learnerName: string) {
  const name = normalizeJa(learnerName);
  if (!name) return null;
  const s = normalizeJa(text);
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const start =
    /^(?:おはよう(?:ございます)?|こんにちは|すみません)?(?:私(?:は)?|わたし(?:は)?|わたくし(?:は)?|僕(?:は)?|ぼく(?:は)?)?/
      .source;
  const politeName = /(?:と?(?:申します|もうします|申し上げます|もうしあげます))/.source;
  const plainName = /(?:です|と(?:言います|いいます)|だ)/.source;
  const nameDecl = `${escaped}(?:${politeName}|${plainName})?`;
  const end = /(?:(?:どうぞ)?よろしく(?:(?:お願い|おねがい)(?:します|いたします|致します)?)?)?$/
    .source;
  const joiningBefore =
    /(?:(?:今日|きょう|本日|ほんじつ)(?:から)?)?(?:入社|にゅうしゃ)(?:する|した|します|しました)/
      .source;
  const joiningAfter =
    /(?:(?:今日|きょう|本日|ほんじつ)(?:から)?)?(?:入社|にゅうしゃ)(?:します|しました|する|した)/
      .source;
  const ceremony =
    /(?:(?:今日|きょう|本日|ほんじつ)(?:の|は)?)?(?:入社式|にゅうしゃしき)(?:に|のために|で)(?:来ました|きました|来た|きた|参りました|まいりました|伺いました|うかがいました|来ています|きています|出ます|でます)/
      .source;
  for (const [purpose, patterns] of [
    ["join", [`${joiningBefore}${nameDecl}`, `${nameDecl}${joiningAfter}`]],
    ["ceremony", [`${ceremony}${nameDecl}`, `${nameDecl}${ceremony}`]],
  ] as const) {
    if (patterns.some((pattern) => new RegExp(`${start}${pattern}${end}`).test(s))) {
      return { purpose, plain: !new RegExp(`${escaped}${politeName}`).test(s) };
    }
  }
  return null;
}

// 時刻と体温は語の部分一致にしない。決まった会話だけ、場面に合う数値を確かめる。
const WORKPLACE_DIGITS = [
  /^〇$/,
  /^一$/,
  /^二$/,
  /^三$/,
  /^四$/,
  /^五$/,
  /^六$/,
  /^七$/,
  /^八$/,
  /^九$/,
];

function smallNumber(value: string): number {
  if (/^\d+$/.test(value)) return Number(value);
  if (/^零$/.test(value)) return 0;
  const digitOf = (part: string) => WORKPLACE_DIGITS.findIndex((pattern) => pattern.test(part));
  const [tens, ones] = value.split(/十/);
  if (ones !== undefined) return (tens ? digitOf(tens) : 1) * 10 + (ones ? digitOf(ones) : 0);
  return digitOf(value);
}

function meetingTime(text: string): boolean {
  const s = text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ \t\u3000]/g, "");
  if (/(?:[?？]|ですか|でしょうか|ますか|かな)[。.!！]*$/.test(s)) return false;
  const times = [];
  for (const m of s.matchAll(
    /(午前|ごぜん|朝|あさ|am|午後|ごご|夕方|ゆうがた|夜|よる|pm)?(?:(\d+|[〇零一二三四五六七八九十]+)(?:時|じ|:)(\d+|[〇零一二三四五六七八九十]+)?(?:分|ふん|ぷん)?|(?:くじ|きゅうじ)(?:よんじゅうご|しじゅうご)(?:ふん|ぷん)?)/g,
  )) {
    const from = m.index;
    const to = from + m[0].length;
    const after = s.slice(to);
    const nearBefore = s.slice(Math.max(0, from - 22), from);
    const meet =
      /^(?:には?|から)?(?:会い|あい|集合|しゅうごう|待ち合わせ|まちあわせ)/.test(after) ||
      /(?:会う|あう|集合|しゅうごう|待ち合わせ|まちあわせ)(?:の|の時間|のじかん|時刻|時間|じかん)?(?:は|が|で)?[、,：:]?$/.test(
        nearBefore,
      );
    const interview =
      /^(?:には?|から)?(?:面接|めんせつ)/.test(after) ||
      /(?:面接|めんせつ)(?:の|の時間|のじかん|時刻|時間|じかん)?(?:は|が|で)?[、,：:]?$/.test(
        nearBefore,
      );
    const negated =
      /^(?:では(?:なく|ない|ありません)|じゃ(?:なく|ない|ありません)|でなく|には?会(?:わない|いません)|には?あ(?:わない|いません))/.test(
        after,
      );
    if (negated) continue;
    const hours = m[2] ? smallNumber(m[2]) : 9;
    const minutes = m[2] ? (m[3] ? smallNumber(m[3]) : 0) : 45;
    const evening = /^(?:午後|ごご|夕方|ゆうがた|夜|よる|pm)$/.test(m[1] ?? "");
    const sure = !/^(?:か(?:な|も)?|ごろ|頃|くらい|ぐらい)/.test(after);
    times.push({ meet, interview, correct: hours === 9 && minutes === 45 && !evening && sure });
  }
  const appointments = times.filter((v) => v.meet);
  if (appointments.length > 0)
    return (
      appointments.every((v) => v.correct) && times.every((v) => v.meet || v.interview || v.correct)
    );
  const plain = times.filter((v) => !v.interview);
  return plain.length > 0 && plain.every((v) => v.correct);
}

function measuredTemperature(text: string): boolean {
  const s = text.normalize("NFKC").replace(/[\s\u3000]/g, "");
  // 病院の練習で先に表示した体温計の数字。実際の体温を判定するものではない。
  return /^(?:(?:今朝|けさ|体温|たいおん|熱|ねつ)(?:は|が|の熱は)?)?(?:37[.,]80*度?|37度8分?|三十七度八分?|さんじゅうななどはち(?:ぶ|ふん)?)(?:です|でした|ありました|あります|でしたよ)?[。.!！]*$/.test(
    s,
  );
}

function takingPhoneMessage(step: number, text: string): boolean | undefined {
  const s = normalizeJa(text);
  if (step === 0) {
    // 「外しておりません」は不在の報告ではない。丁寧さよりも、その場の事実を先に見る。
    return /^(?:(?:すみません|申し訳(?:ありません|ございません)?|もうしわけ(?:ありません|ございません)?)(?:が)?)?(?:(?:へんでぃ|へんりー|へんり|へんで)(?:さん)?(?:は|が)?)?(?:今|いま|ただいま)?(?:(?:席|せき)(?:を|は|には?|に)?(?:外して(?:います|おります)|はずして(?:います|おります)|いません|おりません)|(?:席|せき)に(?:いない|おりません|いません)|(?:不在|ふざい)です|いません|おりません)(?:ので)?$/.test(
      s,
    );
  }
  if (step === 1) {
    if (/(?:不要|ふよう|いりません|要りません|しません|しない|いたしません|しなくて)/.test(s))
      return false;
    // 勝手に折り返しを約束したり、先方に折り返しをお願いしたりするのとは別。
    return /^(?:では|よろしければ|それでは)?(?:こちらから)?(?:後で|あとで|のちほど)?(?:(?:折り返し|おりかえし)(?:で|は)?(?:お?(?:電話|でんわ))?(?:を)?(?:し(?:ましょうか|ますか|ても(?:いいですか|よろしいですか))|いたしましょうか|差し上げましょうか|さしあげましょうか|しましょうか|必要ですか|ひつようですか|ご希望ですか)|(?:こちらから)?お?(?:電話|でんわ)(?:を)?(?:し(?:ましょうか|てもいいですか)|いたしましょうか|差し上げましょうか|さしあげましょうか))$/.test(
      s,
    );
  }
  return undefined;
}

/**
 * 書いて 伝える 形は 1回で 両方を 書く（content/talks.json の write.retry「今 いない ことと、あとで 電話する ことを」）。
 * 文の どれかが 不在の 報告で、どれかが 折り返しの 申し出なら 伝わる。
 */
function takingPhoneMessageWritten(text: string): boolean | undefined {
  const parts = text
    .split(/[。．.!！?？\n]+/)
    .map((x) => x.trim())
    .filter(Boolean);
  const away = parts.some((x) => takingPhoneMessage(0, x));
  const callBack = parts.some((x) => takingPhoneMessage(1, x));
  // 片方だけなら、決まった ことばの 組（席・外・折り返し）に まかせる（「ヘンディは いません。」だけは 通らない）。
  return away && callBack ? true : undefined;
}

function handover(text: string): boolean {
  const s = normalizeJa(text);
  // 「紙のメモを作らない」ことと、「仕事を何も引き継がない」ことを分ける。
  return (
    /(?:引き継ぎ|引きつぎ|引継ぎ|ひきつぎ|共有|きょうゆう)(?:を)?(?:します|しました|しておきます|する|しますね|しておく|しましょう)$/.test(
      s,
    ) ||
    /(?:引き継|引きつ|ひきつ)(?:ぎます|いでおきます|ぐ|ぐ予定です)$/.test(s) ||
    /(?:めも|ちけっと|共有(?:の)?(?:欄|らん|のと)|きょうゆう(?:の)?(?:らん|のと))(?:に|を)?(?:[ぁ-ん一-龠]{0,14}(?:を|の))?(?:書きます|かきます|作ります|つくります|残します|のこします|書いておきます|かいておきます|残しておきます|のこしておきます|書く|かく|残す|のこす)$/.test(
      s,
    ) ||
    /(?:仕事|しごと|作業|さぎょう|対応|たいおう|確認|かくにん)(?:を|は).{1,16}(?:さん|同僚|どうりょう|ちむ|担当者|たんとうしゃ)に(?:お願い(?:します|する)|おねがい(?:します|する)|頼みます|たのみます|たのむ)$/.test(
      s,
    )
  );
}

/**
 * 場面ごとに根拠のある言い換えだけ判定する。undefined の場面は従来の採点のまま。
 * 質問と否定を安易に合格にしない。語の一部分だけで人数や用件を認めない。
 */
export function judgeWorkplaceReply(
  id: string,
  step: number,
  text: string,
  learnerName = "",
  writing = false,
): boolean | undefined {
  const s = normalizeJa(text);
  if (id === "jikan-kakunin" && step === 0) return meetingTime(text);
  if (id === "byoin-shinsatsu" && step === 2) return measuredTemperature(text);
  if (id === "toritsugi-seki")
    return writing ? takingPhoneMessageWritten(text) : takingPhoneMessage(step, text);
  if (id === "yukyu-sodan" && step === 2) return handover(text);
  if (step === 0 && (id === "lunch-enter" || id === "lunch2-enter")) {
    return TWO_GUESTS.test(s);
  }
  if (step === 0 && id === "reception") {
    return reception(text, learnerName) !== null;
  }
  if (step === 0 && id === "byoin-uketsuke") {
    // 初診の Yes/No。相手が「こちらは 初めてですか」と具体的に一つ聞いている。
    if (/^(?:はい|ええ|そうです|はいそうです|ええそうです|うん|うんそうです)$/.test(s)) return true;
    if (
      /^(?:いいえ|いや)|(?:初めて|はじめて|初診|しょしん)(?:では|じゃ|で)(?:ありません|ない)/.test(
        s,
      )
    )
      return false;
  }
  if (!writing && step === 2 && (id === "mensetsu-renshu" || id === "mensetsu-honban")) {
    // 「聞く」だけの部分一致では「聞かない」や「音楽を聞く」も通ってしまう。
    const person =
      /(?:先輩|せんぱい|上司|じょうし|担当者|たんとうしゃ|担当の人|たんとうのひと|奥田さん|おくださん|詳しい人|くわしいひと)/
        .source;
    const action =
      /(?:聞く|きく|訊く|聞いてみる|きいてみる|確かめる|たしかめる|確かめます|たしかめます|(?:確認|かくにん)(?:を)?(?:する|します|いたします)|(?:助け|たすけ)を(?:求める|もとめる|求めます|もとめます))/
        .source;
    if (new RegExp(`${person}${/に/.source}${action}${/(?:よ|ね)?$/.source}`).test(s)) return true;
    if (
      /(?:聞か|きか)(?:ず|なくて)|(?:助け|たすけ)を(?:求めない|求めません|もとめない|もとめません)|(?:確認|かくにん)(?:は|も|を)?(?:しない|しません)/.test(
        s,
      )
    )
      return false;
    if (/^(?:聞き|きき|訊き)(?:ます|たいです)$|(?:音楽|おんがく)を(?:聞き|きき)ます$/.test(s))
      return false;
  }
  if (
    !writing &&
    ((id === "mensetsu-shitsumon" && step === 0) || (id === "mensetsu-renshu" && step === 3))
  ) {
    if (
      /^(?:質問は|しつもんは)?(?:ありません|ないです)|^(?:そう|それ|何|なに|なん)?(?:ですか|ますか|でしょうか)$/.test(
        s,
      )
    )
      return false;
    const topic =
      /(?:開発|かいはつ|言語|げんご|ちーむ|人数|にんずう|仕事|しごと|研修|けんしゅう|ぷろじぇくと|担当|たんとう|入社|にゅうしゃ|勤務|きんむ|働き|はたらき|教育|きょういく)/
        .source;
    const request =
      /(?:教えて|おしえて|聞かせて|きかせて)(?:(?:ください|下さい|くれ(?:ますか|ませんか)?|もらえ(?:ますか|ませんか)?|いただけ(?:ますか|ませんか)?)?)$/;
    if (request.test(s)) return new RegExp(topic).test(s);
    if (/^(?:(?:開発|かいはつ)で)?(?:使う|つかう)?(?:言語|げんご)(?:は|って)?(?:何|なに)$/.test(s))
      return true;
  }
  return undefined;
}

/** 正答後だけ呼ぶ。曖昧な同義推測・聞き返し・合格していない発言に、見本を出さない。 */
export function politePracticeModel(
  talk: Talk,
  step: number,
  text: string,
  learnerName: string,
  writing = false,
): string | null {
  if (step !== talk.steps.length - 1) return null;
  if (talk.id === "reception" && !writing) {
    const result = reception(text, learnerName);
    if (!result?.plain) return null;
    return t(
      result.purpose === "join" ? "talk.polite.receptionJoin" : "talk.polite.receptionVisit",
    );
  }
  const practice = talk.politePractice;
  if (practice?.after !== step || (writing && !practice.alsoWriting)) return null;
  const reply = normalizeJa(text);
  return (
    practice.examples.find((entry) => entry.informal.some((x) => normalizeJa(x) === reply))
      ?.model ?? null
  );
}
