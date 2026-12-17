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
