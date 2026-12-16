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
    if (!deep && index >= 2) return false;
    return onlyReply || /^(?:はい)?(?:(?:昨日|きのう|今日|きょう)(?:は|と)?)+(?:です)?$/.test(s);
  }
  return onlyReply && (id === "aoba-soudan" || (id === "hendy" && index > 0));
}
