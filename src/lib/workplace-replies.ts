import type { Talk } from "@/content/schema";
import { t } from "@/lib/t";
import { normalizeJa } from "@/lib/voice-check";

/** 「二人」「2名」の意味は同じ。ただし、12人・2皿・2人ではない、は別の答え。 */
const TWO_GUESTS =
  /^(?:はい|ええ)?(?:(?:(?:全部|ぜんぶ|合計|ごうけい)で|(?:私たち|わたしたち)は|(?:大人|おとな)(?:が)?|へんでぃさんと(?:私|わたし)(?:の|で)?))?(?:(?:2|二)(?:人|名|にん|めい)|ふたり|ににん|にめい)(?:様|さま)?(?:です|で|だ|います|になります|で(?:来ました|きました))?(?:(?:お願い|おねがい)します)?$/;

/** 声の 聞きとりで 変わりやすい 音を そろえる（ソピア・ソフィア、ビ・ピ など）。 */
function nameSound(value: string): string {
  return (
    value
      // ふぃ・ゔぃ → ひ（小さい 母音と 1字に する。は行は 文字の 表で 3つ おきに 並ぶ）
      .replace(/[ふぷぶゔ]([ぁぃぅぇぉ])/g, (_, v: string) =>
        String.fromCharCode(0x306f + ((v.charCodeAt(0) - 0x3041) / 2) * 3),
      )
      .normalize("NFD")
      .replace(/[\u3099\u309a]/g, "")
      .replace(/[ぁぃぅぇぉっゃゅょ]/g, "")
  );
}

/** 文字の ちがいの 数（足す・消す・かえる）。 */
function editDistance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1)
      next[j] = Math.min(
        row[j]! + 1,
        next[j - 1]! + 1,
        row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    row = next;
  }
  return row[b.length]!;
}

/** 本人の 名前を 言ったか。名字だけ・名前だけでも よい。声の 聞きとりの 1字の ちがいは 許す。 */
function saysOwnName(s: string, learnerName: string): boolean {
  const names = [learnerName, ...learnerName.split(/[\s\u3000・]+/)]
    .map(normalizeJa)
    .filter((n) => n.length >= 2);
  // 「〇〇の友だちです」は 本人では ない
  const ending =
    /^(?:です|だ|と?申|と?もう|と(?:言|い)い|という|入社|にゅうしゃ|今日|きょう|本日|ほんじつ|$)/;
  return names.some((name) => {
    const sound = nameSound(name);
    const slack = sound.length >= 3 ? 1 : 0;
    for (let from = 0; from < s.length; from += 1) {
      for (let size = name.length - 1; size <= name.length + 2; size += 1) {
        if (size < 1 || from + size > s.length || !ending.test(s.slice(from + size))) continue;
        const said = s.slice(from, from + size);
        if (said === name || editDistance(nameSound(said), sound) <= slack) return true;
      }
    }
    return false;
  });
}

/**
 * 受付では 本人の 名前と 用件（入社・入社式・今日から 働く）を 別々に 見る。両方 あれば、順番や 前後の あいさつは 自由。
 * 敬語も、おじぎも、名前の 代わりに ならない。
 */
function reception(text: string, learnerName: string) {
  if (!normalizeJa(learnerName)) return null;
  const s = normalizeJa(text);
  if (
    /(?:入社|にゅうしゃ)(?:は)?(?:しません|しない)|(?:入社式|にゅうしゃしき)(?:に|には|は|へ)?(?:来ません|きません|来ない|こない|行きません|いきません|出ません|でません)/.test(
      s,
    )
  )
    return null;
  const ceremony = /(?:入社式|にゅうしゃしき)/.test(s);
  const join =
    /(?:入社|にゅうしゃ)(?:する|した|します|しました|です|の日|いたします|致します)/.test(s) ||
    /(?:今日|きょう|本日|ほんじつ)から.*(?:働|はたら|仕事|しごと|お世話|おせわ)/.test(s) ||
    /(?:新しい|あたらしい)(?:社員|しゃいん)|(?:新入社員|しんにゅうしゃいん)/.test(s);
  if ((!ceremony && !join) || !saysOwnName(s, learnerName)) return null;
  return {
    purpose: ceremony ? ("ceremony" as const) : ("join" as const),
    plain: !/(?:申します|もうします|申し上げます|もうしあげます)/.test(s),
  };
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
    return /^(?:(?:すみません|申し訳(?:ありません|ございません)?|もうしわけ(?:ありません|ございません)?)(?:が)?)?(?:(?:へんでぃ|へんりー|へんり|へんで)(?:は|が)?)?(?:今|いま|ただいま)?(?:(?:席|せき)(?:を|は|には?|に)?(?:外して(?:います|おります)|はずして(?:います|おります)|いません|おりません)|(?:席|せき)に(?:いない|おりません|いません)|(?:不在|ふざい)です|いません|おりません)(?:ので)?$/.test(
      s,
    );
  }
  if (step === 1) {
    if (/(?:不要|ふよう|いりません|要りません|しません|しない|いたしません|しなくて)/.test(s))
      return false;
    // 勝手に折り返しを約束したり、先方に折り返しをお願いしたりするのとは別。
    return /^(?:では|よろしければ|それでは)?(?:こちらから)?(?:後で|あとで|のちほど|後ほど)?(?:(?:折り返し|おりかえし)(?:で|は)?(?:お?(?:電話|でんわ))?(?:を)?(?:し(?:ましょうか|ますか|ても(?:いいですか|よろしいですか))|いたしましょうか|差し上げましょうか|さしあげましょうか|しましょうか|必要ですか|ひつようですか|ご希望ですか)|(?:こちらから)?お?(?:電話|でんわ)(?:を)?(?:し(?:ましょうか|てもいいですか)|いたしましょうか|差し上げましょうか|さしあげましょうか))$/.test(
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
  // お客さまには 自分の 会社の 人に「さん」を 付けない（付けたら 伝わらない）
  if (parts.some((x) => /(?:へんでぃ|へんりー|へんり|へんで)(?:さん|様|さま)/.test(normalizeJa(x))))
    return false;
  const away = parts.some((x) => takingPhoneMessage(0, x));
  // 「あとで 電話します」も 折り返しの 申し出。お客さまに 電話を お願いする 文は 申し出では ない。
  const callBack = parts.some(
    (x) =>
      takingPhoneMessage(1, x) ||
      (/(?:後で|あとで|のちほど|後ほど|折り返し|おりかえし)/.test(x) &&
        /お?(?:電話|でんわ)(?:を)?(?:し|いたし)(?:ます|ましょうか|てもいいですか|てもよろしいですか)$/.test(
          normalizeJa(x),
        ) &&
        !/(?:お願い|おねがい|ください|下さい)/.test(x)),
  );
  // 片方だけなら、決まった ことばの 組（席・外・折り返し）に まかせる（「ヘンディは いません。」だけは 通らない）。
  // お客さまに「折り返し お電話を お願いします」と 頼む 文は、こちらから 折り返す 申し出では ない。
  const asksCaller = parts.some((x) =>
    /(?:折り返し|おりかえし|後で|あとで|のちほど|後ほど).*(?:お願い|おねがい|ください|下さい)/.test(x),
  );
  if (asksCaller && !callBack) return false;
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
