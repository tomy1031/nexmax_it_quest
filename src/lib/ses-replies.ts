import { clockText } from "@/lib/text/clock-text";
import type { Talk } from "@/content/schema";
import { saysOwnName } from "@/lib/own-name";
import { matchedGroups, normalizeJa } from "@/lib/voice-check";

/**
 * SES の 面接（skillsheet）と はじめての 日（hajimete）の 会話の 見かた（tests/ses-replies.test.ts）。
 * 正しい 答えを 落とさない ことを 先に する。止めるのは、意味が 反対の 文・ちがう 時間・名前の 無い 自己紹介だけ。
 * docs/design/22_会話の判定と任意練習.md。
 */

export type SesCue = "name" | "start";

/** 文に 切って、比べやすい 形に する。 */
const sentences = (text: string) =>
  text
    .split(/[。．！？!?\n]+/)
    .map(normalizeJa)
    .filter(Boolean);

const SAYS_NAME = /(?:です|と?申します|と?もうします|と(?:言い|いい)ます)/;

/**
 * 自分の 名前を 言ったか（本名でも ニックネームでも よい）。
 * 名前を ローマ字だけで 登録した 人は、カタカナの 書き方が 決まらないので、名前らしい ことばが あれば よい。
 */
function namedSelf(text: string, names: readonly string[]): boolean {
  const known = names.filter((n) => normalizeJa(n).length > 0);
  const s = normalizeJa(text);
  if (known.length === 0) return SAYS_NAME.test(s);
  if (known.some((n) => saysOwnName(s, n) || s === normalizeJa(n))) return true;
  if (known.some((n) => /[ぁ-ん一-龠]/.test(normalizeJa(n)))) return false;
  return sentences(text).some((x) => {
    const said = /([ぁ-んa-z]{2,}?)(?:です|と申します|ともうします|と言います|といいます)/.exec(
      x.replace(/^.*(?:の|は|から来ました|からきました)(?=.)/, ""),
    )?.[1];
    return (
      said !== undefined &&
      !/(?:ねくすとめいく|nextmake|かんぼじあ|ぷろぐらま|えんじにあ|きむら|おくだ|がくせい|こんにちは|おはよう)/.test(
        said,
      )
    );
  });
}

/** 自己紹介: 名前と「よろしく」。 */
function introduction(text: string) {
  const s = normalizeJa(text);
  const greets = /よろしく/.test(s) && SAYS_NAME.test(s);
  return { greets, named: (names: readonly string[]) => namedSelf(text, names) };
}

/** 経験: 1つの 文でも「〜ました」「〜て います」で 作った・勉強した ことを 言って いれば よい。 */
function experience(text: string): boolean | undefined {
  const said = sentences(text).filter(
    (s) =>
      !/(?:ません(?:でした)?|ないです|なかったです|ない)$|(?:やめ|止め)(?:ました|ています)/.test(s),
  );
  if (said.length === 0) return false;
  const done =
    /(?:ました|ています|てます|(?:中|ちゅう)です|ことがあります|ことあります|(?:経験|けいけん)があります)/;
  const work =
    /(?:勉強|べんきょう|開発|かいはつ|練習|れんしゅう|研究|けんきゅう|設計|せっけい|習|なら(?:い|って)|学(?:び|んで)|まな(?:び|んで)|作(?:り|って)|つく(?:り|って)|直(?:し|して))/;
  // 料理などは、ITの 話では ない（学校の ことばの 組 check に まかせる）
  const other = /(?:ごはん|ご飯|料理|りょうり|けき|かれ|おかし|お菓子|音楽|おんがく|すぽつ|さっか)/;
  return said.some((s) => done.test(s) && work.test(s) && !other.test(s)) || undefined;
}

/** 困った とき: 人に 伝える（言います・話します）、自分で 探す（探します・検索します）も よい。 */
function whenTrouble(text: string): boolean | undefined {
  const person =
    /(?:先輩|せんぱい|上司|じょうし|担当|たんとう|先生|せんせい|社長|しゃちょう|りだ|ちむ|友だち|ともだち|みんな|さん|会社の人|かいしゃのひと)/;
  const tell =
    /(?:言い|いい|話し|はなし|伝え|つたえ)(?:ます|てみます)$|に(?:言う|いう|話す|はなす|伝える|つたえる)$/;
  const search =
    /(?:探し|さがし|検索し|けんさくし)(?:ます|てみます)$|(?:探す|さがす|検索する|けんさくする)$/;
  const offTopic = /(?:仕事|しごと|会社|かいしゃ)を(?:探|さが)/;
  const said = sentences(text);
  const looksUp = (s: string) => search.test(s) && !offTopic.test(s);
  if (said.some((s) => (person.test(s) && /に/.test(s) && tell.test(s)) || looksUp(s))) return true;
  return said.some((s) => offTopic.test(s)) ? false : undefined;
}

/** 「毎日、9時に 来られますか。」: はい・行けます・問題 ありません。来られない ことを 正直に 言う 答えも よい。 */
function everyMorning(text: string): boolean | undefined {
  const s = normalizeJa(text);
  if (/(?:わか|分か|知り|しり)(?:り)?ません/.test(s)) return false;
  // 来られない・難しい・いいえ も、正直な 答え
  if (
    /(?:来られ|こられ|来れ|これ|行け|いけ|来|でき)(?:ません|ない)|(?:難し|むずかし)い|(?:無理|むり)です|^いいえ/.test(
      s,
    )
  )
    return true;
  // 「はい、10時に 来ます。」は、9時では ない
  const hours = [...s.matchAll(/(\d+)時/g)].map((m) => Number(m[1]));
  if (/(?:午後|ごご|夜|よる)/.test(s) || hours.some((h) => h > 9)) return false;
  if (/^(?:はい|ええ)+(?:そうです)?$/.test(s)) return true;
  return (
    /(?:行けます|いけます|行きます|いきます|来ます|きます|来られます|こられます|来れます|これます|もちろん|(?:問題|もんだい)(?:は|が|も)?(?:ありません|ない)|(?:大丈夫|だいじょうぶ)|できます|(?:間に合|まにあ)います)/.test(
      s,
    ) || undefined
  );
}

/**
 * 明日 着く 時間（仕事は 9時から）。8時〜8時55分・「9時の 前」・「15分 前」・「今日と 同じ」は よい。
 * 「9時に 来ます」は、仕事が 始まる 時間なので start（もう 1回 聞く）。
 */
function arrival(text: string): "ok" | "start" | "ng" {
  const s = clockText(text);
  if (
    /(?:来|き|こ|行|い)(?:られ|れ|け)?(?:ません|ない)|(?:では|じゃ)(?:ありません|ない)|(?:遅れ|おくれ|遅刻し|ちこくし)ます|(?:午後|ごご|夕方|ゆうがた|夜|よる)/.test(
      s,
    )
  )
    return "ng";
  if (/(?:です|ます)か(?!ら)/.test(s) && !/(?:いい|良い|よろしい|大丈夫)ですか/.test(s))
    return "ng";
  let start = false;
  let good = false;
  for (const m of s.matchAll(
    /(\d+)時(?:(\d+)分?)?(すぎ|過ぎ)?(の?(\d+分|1時間|少し|すこし)?前)?(から|に?始|に?はじ)?/g,
  )) {
    const hour = Number(m[1]);
    const minute = m[2] ? Number(m[2]) : 0;
    // 「9時からですから、8時45分に 来ます」の 9時は、仕事が 始まる 時間の 話
    if (m[6]) {
      start ||= hour === 9 && minute === 0;
      continue;
    }
    if (hour === 9 && minute === 0 && m[4]) good = true;
    else if (hour === 9 && minute === 15 && /前$/.test(m[4] ?? "")) good = true;
    else if (hour === 9 && minute === 0 && !m[3]) return "start";
    else if (hour === 8 && minute <= 55) good = true;
    else return "ng";
  }
  if (good) return "ok";
  if (/(?:^|[^\d時])(?:\d{1,2}分|1時間)前/.test(s) || /(?:同じ|おなじ)/.test(s)) return "ok";
  return start ? "start" : "ng";
}

/** 受付: 会社の 名前と 自分の 名前。書く 形は、約束の 人（木村さん）も。 */
function neonReception(text: string, names: readonly string[], writing: boolean) {
  const s = normalizeJa(text);
  const company =
    /(?:ねくすと|next)/.test(s) && !/め[いー]?く(?:では|じゃ)(?:ありません|ない)/.test(s);
  const visit =
    !writing ||
    (/(?:木村|きむら)/.test(s) && !/(?:約束|やくそく)(?:は|が)?(?:ありません|ない)/.test(s));
  return { rest: company && visit, named: namedSelf(text, names) };
}

/** この 2つの ステージの 会話だけ 見る。undefined は、いつもの 見かた（ことばの 組）の まま。 */
export function judgeSesReply(
  id: string,
  step: number,
  text: string,
  names: readonly string[],
  writing = false,
): boolean | undefined {
  if ((id === "mensetsu-renshu" || id === "mensetsu-honban") && step === 0) {
    // 名前が 分からない ときは、いつもの 見かたに まかせる
    if (!names.some((n) => normalizeJa(n))) return undefined;
    const r = introduction(text);
    return r.greets && r.named(names);
  }
  if (id === "mensetsu-renshu-keiken" || (id === "mensetsu-honban" && step === 1))
    return experience(text);
  if (id === "mensetsu-renshu-komatta" || (id === "mensetsu-honban" && step === 2))
    return whenTrouble(text);
  if (id === "mensetsu-jikan" && step === 0) return everyMorning(text);
  if (id === "nyukan-uketsuke" && step === 0) {
    const r = neonReception(text, names, writing);
    return r.rest && r.named;
  }
  if (
    id === "nyukan-uketsuke" &&
    /(?:約束|やくそく)(?:は|が)?(?:ありません|ない)/.test(normalizeJa(text))
  )
    return false;
  if (id === "neon-kaeri") return arrival(text) === "ok";
  // 「どこも 読みません」は、質問では ない
  if (
    id === "shiryo-kiku" &&
    /(?:読み|よみ|読んで(?:は)?い|よんで(?:は)?い|見|み)ません$|(?:読ま|よま)ない$/.test(
      normalizeJa(text),
    )
  )
    return false;
  return undefined;
}

/** あと 1つだけ 足りない とき、いつもの retry の かわりに 出す 文（talk.cues）。 */
export function sesReplyCue(
  talk: Talk,
  step: number,
  text: string,
  names: readonly string[],
): string | null {
  const cues = talk.cues;
  if (!cues) return null;
  let key: SesCue | null = null;
  if (talk.id === "neon-kaeri") key = arrival(text) === "start" ? "start" : null;
  else if (talk.id === "nyukan-uketsuke" && step === 0) {
    const r = neonReception(text, names, false);
    key = r.rest && !r.named ? "name" : null;
  } else if (step === 0 && /^mensetsu-(?:renshu|honban)$/.test(talk.id)) {
    const r = introduction(text);
    key = /よろしく/.test(normalizeJa(text)) && !(r.greets && r.named(names)) ? "name" : null;
  }
  return (key && cues[key]) ?? null;
}

/** 会話の さいごの 文。学生の 質問への 答え（replies）が あれば それ、無ければ closing。 */
export function talkReply(talk: Talk, said: string): string | undefined {
  return matchedReply(talk, said)?.text ?? talk.closing;
}

/** 学生の 文の ことばに 合った 返事（無ければ undefined）。set の ある 返事は、画面が 印を 覚える。 */
export function matchedReply(talk: Talk, said: string) {
  return talk.replies?.find((r) => matchedGroups(said, [r.when]) > 0);
}
