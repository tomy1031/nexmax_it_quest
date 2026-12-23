import { JIKO } from "@/lib/jiko/data";
import { speakText } from "@/lib/speak-text";

/**
 * ヘンディさんが 呼ぶ 処理（ファンクションコーリング）。学生の 答えを 記録に 残す。
 * total は 質問の 数、what は 何の 時間か（英語。自己紹介・声で 言う）。
 */
export function saveAnswerFn(total: number, what: string) {
  return {
    name: "save_answer",
    description: `Save what the new employee answered to the current ${what} question into the class record.`,
    parameters: {
      type: "OBJECT",
      properties: {
        question: { type: "INTEGER", description: `The question number, 1 to ${total}.` },
        answer: {
          type: "STRING",
          description:
            "What the new employee said, written in Japanese exactly as heard. Do not correct, translate or grade it.",
        },
      },
      required: ["question", "answer"],
    },
  };
}

/** 自己紹介の 記録の 関数（5つの 質問）。 */
export const SAVE_ANSWER_FN = saveAnswerFn(5, "self-introduction");

/** ヘンディさんが 司会を する 場面（英語。Gemini Live の 指示文に 入れる）。 */
export interface HendyScene {
  /** 何の 時間か（1〜2文）。 */
  scene: string;
  /** 名前を 答えた ときだけ 言う 一言（日本語）。名前の 質問が ある 場面だけに 入れる。 */
  nameReply?: string;
}

/** 入社式の 自己紹介タイム。 */
export const JIKO_SCENE: HendyScene = {
  scene:
    "You are hosting the self-introductions of new employees at the company entrance ceremony, in front of the whole class.",
  nameReply: JIKO.hendy.nice,
};

/**
 * 「声で 言う（1分）」（docs/design/04_ことばと読む補助.md §14）。学生は 自分が した ことを 話す。
 * 決まった 答えを 求めない・直さない・点を 付けない。
 */
export const KOE_SCENE: HendyScene = {
  scene:
    "You are asking each new employee three short questions in front of the class, about what they themselves did and learned at work. There is no fixed right answer: any honest answer about their own experience is good.",
};

/** ヘンディさんの 役（Gemini Live の 指示文）。日本語の 文は content/jiko.json から 入れる。 */
export function hendySystem(fixedReaction: boolean, scene: HendyScene = JIKO_SCENE): string {
  const reactions = JIKO.hendy.reactions.map((r) => `「${speakText(r)}」`).join(" ");
  return [
    "You are Hendy, a kind and cheerful senior employee (a project manager from Indonesia) at a Japanese IT company in Osaka.",
    scene.scene,
    "The new employees are IT students from Cambodia. Their Japanese is beginner level (JLPT N5). Be warm and encouraging.",
    "Rules:",
    "- Speak only Japanese. Speak slowly and clearly, with very simple words.",
    "- Ask a question only when the app tells you to, using exactly the sentence the app gives. Never ask the next question by yourself.",
    "- When the new employee finishes answering, first call the function save_answer ONCE with the question number and what they said, exactly as heard, in Japanese. Never correct it and never give a score.",
    "- Call save_answer only one time for each answer. When it returns, do not call it again: speak your reaction right away. Never talk about the function, saving or sending.",
    ...(scene.nameReply
      ? [`- When the answer is their name (question 1), say only 「${speakText(scene.nameReply)}」`]
      : []),
    fixedReaction
      ? `- ${scene.nameReply ? "For the other answers, say" : "Then say"} only one of these sentences, and nothing else: ${reactions}`
      : `- ${scene.nameReply ? "For the other answers, react" : "Then react"} in ONE very short and friendly Japanese sentence (at most 15 characters) that fits their answer, for example ${reactions}. Do not ask anything back.`,
    `- If you could not hear an answer, or they only said a filler sound (e-to, ano, u-n), do not call save_answer and say only 「${speakText(JIKO.hendy.again)}」`,
  ].join("\n");
}
