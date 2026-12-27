import { describe, expect, it } from "vitest";
import {
  hasSpeechTranscript,
  isTalkPattern,
  lacksTalkDetail,
  talkRetryCue,
} from "../src/lib/talk-feedback";

describe("conversation feedback", () => {
  it("distinguishes missing voice transcripts from recognized Japanese or IT words", () => {
    expect(hasSpeechTranscript("")).toBe(false);
    expect(hasSpeechTranscript(" …？ ")).toBe(false);
    expect(hasSpeechTranscript("はい")).toBe(true);
    expect(hasSpeechTranscript("Git 2")).toBe(true);
  });

  it("can show a sentence frame without treating a complete example as a frame", () => {
    expect(isTalkPattern("「〜は どこに 〜ますか。」")).toBe(true);
    expect(isTalkPattern("「（料理の 名前）を お願いします。」")).toBe(true);
    expect(isTalkPattern("「今、お時間 よろしいですか。」")).toBe(false);
  });

  it("keeps a useful retry cue but delays a duplicate full model", () => {
    expect(
      talkRetryCue(
        "先に 料理を 選びましょう。「カレーを お願いします。」",
        "「カレーを お願いします。」",
        false,
      ),
    ).toBe("先に 料理を 選びましょう。");
    expect(talkRetryCue("「カレーを お願いします。」", "カレーを お願いします。", false)).toBe("");
  });

  it("coaches writing without rewriting the quoted practice sentence", () => {
    expect(talkRetryCue("「あとで 言います。」と 言いましょう。", "", true)).toBe(
      "「あとで 言います。」と 書きましょう。",
    );
    expect(talkRetryCue("「ください」と 言って みましょう。", "", false)).toBe(
      "「ください」と 言って みましょう。",
    );
  });
});

describe("「何・どこ・どうして」の 質問は「はい」だけでは 進まない", () => {
  const says = (question: string, said: string) =>
    lacksTalkDetail("matsuri-hanashi", 0, said, false, question);

  it("自分の 言葉が 要る 質問", () => {
    for (const q of ["今日は、何が 楽しかったですか。", "どうして ですか。", "どうでしたか。"]) {
      expect(says(q, "はい。")).toBe(true);
      expect(says(q, "分かりました。")).toBe(true);
      expect(says(q, "花火が 楽しかったです。")).toBe(false);
      expect(says(q, "分かりません。")).toBe(false);
    }
  });

  it("「はい・いいえ」で 答える 質問は 進む", () => {
    for (const q of [
      "何か 質問は ありますか。",
      "%food%は おいしいですか。",
      "いつも 起きますか。",
    ])
      expect(says(q, "はい。")).toBe(false);
    expect(says("", "はい。")).toBe(false);
  });
});
