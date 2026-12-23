import { describe, expect, it } from "vitest";
import talksJson from "../content/talks.json";
import { setRuntimeSpeakReadings, speakText } from "@/lib/speak";
import { avatarVoiceGender, SPEAKER_VOICES, voiceProfileFor } from "@/lib/speaker-voices";

describe("speakText（声に わたす 文）", () => {
  it("分かち書きの 空白を 消す", () => {
    expect(speakText("まず、元気に あいさつしましょう。")).toBe("まず、元気にあいさつしましょう。");
  });

  it("読みまちがえやすい 駅の 名前を 読みに 置きかえる", () => {
    expect(speakText("本町で 乗りかえます。")).toBe("ほんまちで乗りかえます。");
    expect(speakText("阿波座駅に 着きました！")).toBe("あわざ駅に着きました！");
    expect(speakText("千日前線は、お乗りかえです。")).toBe("せんにちまえせんは、お乗りかえです。");
  });

  it("英字の 名前を カタカナの 読みに する", () => {
    expect(speakText("NMChatを 読みましょう。")).toBe("エヌエムチャットを読みましょう。");
    expect(speakText("よければ Approve を 押します。")).toBe("よければアプルーブを押します。");
  });

  it("山本社長が 本社に 巻きこまれない（最長一致の 1回 変換）", () => {
    expect(speakText("山本社長から、エラーの 連絡です。")).toBe(
      "やまもとしゃちょうから、エラーの連絡です。",
    );
    expect(speakText("本社は 阿波座に あります。")).toBe("ほんしゃはあわざにあります。");
  });

  it("改札・様子などの 複合語が 札・様に 壊されない", () => {
    expect(speakText("御堂筋線の 改札に 入ろう")).toBe("みどうすじせんのかいさつにはいろう");
    expect(speakText("番号札を 取りましょう。")).toBe("ばんごうふだを取りましょう。");
    // 「ふだは」だと音声モデルが「ふだんは」と誤読しやすいためカタカナ「フダ」で渡す
    expect(speakText("札は 自分で 持ちます。")).toBe("フダは自分で持ちます。");
    expect(speakText("ヘンディさんの 様子を 見ます。")).toBe("ヘンディさんのようすを見ます。");
    expect(speakText("宛名は 〇〇様です。")).toBe("宛名はまるまるさまです。");
  });

  it("読みまちがえやすい 日常・仕事ことばを 正しい 読みに する", () => {
    expect(speakText("グラスが 空に なりました。")).toBe("グラスがからになりました。");
    expect(speakText("30分 たちました。")).toBe("さんじゅっぷんたちました。");
    expect(speakText("これが「報連相」です。")).toBe("これが「ほうれんそう」です。");
    expect(speakText("通帳と 風邪薬と 取り皿。")).toBe("つうちょうとかぜぐすりととりざら。");
    expect(speakText("「税抜」と「税込」")).toBe("「ぜいぬき」と「ぜいこみ」");
    // 古い PR #20 の「まだ間違うもの」: 声の読み
    expect(speakText("げた箱を 押して、くつを 出します。")).toBe(
      "げたばこを押して、くつを出します。",
    );
    expect(speakText("すべての 間違いを 理解できたよ")).toBe("すべてのまちがいを理解できたよ");
    expect(speakText("3週間にする")).toBe("3しゅうかんにする");
  });

  it("実行時の 先生の 名前の 読みも 反映される", () => {
    setRuntimeSpeakReadings([["冨永", "とみなが"]]);
    expect(speakText("今後の ことは、冨永先生から お話が あります。")).toBe(
      "今後のことは、とみなが先生からお話があります。",
    );
    setRuntimeSpeakReadings([]);
  });
});

describe("登場人物の 声（speaker-voices）", () => {
  it("すでに 決まっている 人物の 声を そのまま 守る", () => {
    expect(SPEAKER_VOICES.hendy?.geminiVoice).toBe("Puck");
    expect(SPEAKER_VOICES.yamamoto?.geminiVoice).toBe("Kore");
    expect(SPEAKER_VOICES.reception?.geminiVoice).toBe("Leda");
    expect(SPEAKER_VOICES.waiter?.geminiVoice).toBe("Leda");
    expect(SPEAKER_VOICES.boss?.geminiVoice).toBe("Charon");
    expect(SPEAKER_VOICES.clerk?.geminiVoice).toBe("Kore");
    expect(SPEAKER_VOICES.pharmacist?.geminiVoice).toBe("Kore");
    expect(SPEAKER_VOICES.phone?.geminiVoice).toBe("Kore");
  });

  it("お医者さん・管理人さん・配達の 人の 声は、声の 会話と セリフで 同じ", () => {
    for (const who of ["doctor", "kanrinin", "haitatsu"]) {
      const voices = new Set(talksJson.talks.filter((x) => x.partner === who).map((x) => x.voice));
      expect([...voices], who).toEqual([SPEAKER_VOICES[who]?.geminiVoice]);
    }
  });

  it("りさ先生は 女性の 少し 高めの 可愛らしい 声", () => {
    const risa = voiceProfileFor("teacher");
    expect(risa.gender).toBe("f");
    expect(risa.geminiVoice).toBe("Aoede");
    expect(risa.pitch).toBeGreaterThan(1.1);
    expect(voiceProfileFor("risa")).toEqual(risa);
  });

  it("アバター（me）の 声は voiceGender 未設定なら figure に 合わせ、設定すれば 上書きする", () => {
    expect(avatarVoiceGender({ figure: "m" })).toBe("m");
    expect(avatarVoiceGender({ figure: "f" })).toBe("f");
    expect(avatarVoiceGender({ figure: "m", voiceGender: "f" })).toBe("f");
    expect(avatarVoiceGender({ figure: "f", voiceGender: "m" })).toBe("m");

    const maleMe = voiceProfileFor("me", "m");
    const femaleMe = voiceProfileFor("me", "f");
    expect(maleMe.gender).toBe("m");
    expect(femaleMe.gender).toBe("f");
    expect(maleMe.geminiVoice).toBe("Fenrir");
    expect(femaleMe.geminiVoice).toBe("Leda");
    expect(maleMe.geminiVoice).not.toBe(femaleMe.geminiVoice);
  });
});

import { audioEntryKey, hashSpeakKey } from "@/lib/audio-hash";

describe("事前音声の 鍵（audio-hash）", () => {
  it("同じ 声と 文なら 常に 同じ 16桁の ハッシュに なる", () => {
    const k1 = audioEntryKey("Puck", "おはようございます！");
    const k2 = audioEntryKey("Puck", "おはようございます！");
    const k3 = audioEntryKey("Aoede", "おはようございます！");
    expect(k1).toBe(k2);
    expect(k1).toMatch(/^Puck\/[0-9a-f]{16}$/);
    expect(k1).not.toBe(k3);
    expect(hashSpeakKey("Fenrir", "はい")).toHaveLength(16);
  });
});
