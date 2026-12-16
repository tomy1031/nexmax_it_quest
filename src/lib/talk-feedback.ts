import { t } from "@/lib/t";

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
