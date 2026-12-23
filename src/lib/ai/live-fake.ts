import type { LiveConn, LiveEvent } from "@/lib/ai/live";

/**
 * にせの Gemini Live（e2e の テストと 開発の 道具だけで 使う。本番では 使わない）。
 * マイクも キーも 無い ところで、会話の 流れ（押す → 聞きとった 文字 → 相手の 返事）を ためす。
 *
 * テストは window.__fakeLive = { answers: ["おはようございます", ...] } を 置く。
 * 話しおわる（talkEnd）たびに、answers を 1つずつ「聞きとった 文字」として 返し、相手が みじかく 返事を する。
 * 進行の 合図（prompt）には、合図の 中の「」の 文を 相手の 返事として 返す。
 */
export interface FakeLiveScript {
  answers: string[];
  /** 相手の 返事（無ければ OK）。 */
  reply?: string;
  /**
   * つなぐ ときに 1回だけ 失敗する（見本なしの 会話が つながらない ときに、見本の ある 形に もどるかを ためす）。
   * 1回 使うと 消える（次は つながる）。
   */
  fail?: "network" | "model" | "key";
  /**
   * 聞きとった 文字の あとに、相手が この 名前の 処理を 呼ぶ（引数は { answer: 聞きとった 文字 }）。
   * 自己紹介の 記録の ファンクションコーリング（docs/design/17_自己紹介.md）を ためす。
   */
  tool?: string;
  /** 処理の 引数を 決めて おく ときだけ（呼ぶ たびに 1つずつ 使う。社長が 話した 事実の id など）。 */
  toolArgs?: Record<string, unknown>[];
  /**
   * 本物に 近い 遅れ（自己紹介タイムの 声の 不具合を ためす。tomy さん 2026-12-15）。無ければ 今までどおり すぐ 返す。
   * - speakMs: 相手の 声が 鳴る 長さ。生成の 終わり（turn）は 声が 鳴り終わる 前に 届く（本物と 同じ）。
   * - heardLateMs: 聞きとった 文字が、turn の あと この 時間 遅れて 届く。
   * - turnBeforeReply: 処理（tool）を 呼んだ すぐ あとに turn が 1回 来て、反応の 声は その あとに 来る。
   */
  slow?: { speakMs?: number; heardLateMs?: number; turnBeforeReply?: boolean };
  /** この 回数目の 発言の あとで、つなぎが 切れる（Live の 時間切れ・goAway を ためす）。 */
  dropAfter?: number;
  /** 相手の 声が 鳴って いる 間に マイクを 押された（声が 途中で 切れた）回数。テストが 読む。 */
  cut?: number;
  /** 区切りの 前に 送った 発言の 数（talkEnd の 数）。テストが 読む。 */
  ends?: number;
}

export function openFakeLive(script: FakeLiveScript, emit: (e: LiveEvent) => void): LiveConn {
  let closed = false;
  let speaking = false;
  let speakTimer = 0;
  const later = (fn: () => void, ms: number) =>
    window.setTimeout(() => {
      if (!closed) fn();
    }, ms);
  const speak = (on: boolean) => {
    if (speaking === on) return;
    speaking = on;
    emit({ type: "speaking", on });
  };
  const slow = script.slow;
  /** 相手が 話す（at ミリ秒 あとから）。本物と 同じく turn は 声が 鳴り終わる 前に 届く。 */
  const respond = (text: string, at = 0) => {
    if (!slow?.speakMs) {
      later(() => speak(true), at + 60);
      later(() => emit({ type: "said", text }), at + 120);
      later(() => speak(false), at + 200);
      later(() => emit({ type: "turn" }), at + 240);
      return;
    }
    later(() => {
      speak(true);
      window.clearTimeout(speakTimer);
      speakTimer = later(() => speak(false), slow.speakMs!);
    }, at + 60);
    later(() => emit({ type: "said", text }), at + 120);
    later(() => emit({ type: "turn" }), at + 240);
  };
  return {
    talkStart() {
      // 本物は 鳴って いる 声を 止める（player.clear）。止めた ことを 数える
      if (speaking) {
        script.cut = (script.cut ?? 0) + 1;
        window.clearTimeout(speakTimer);
        speak(false);
      }
    },
    talkEnd() {
      script.ends = (script.ends ?? 0) + 1;
      const heard = script.answers.shift() ?? "";
      if (script.dropAfter === script.ends) {
        later(() => {
          if (heard) emit({ type: "heard", text: heard });
        }, 40);
        window.setTimeout(() => {
          if (closed) return;
          closed = true;
          emit({ type: "closed" });
        }, 150);
        return;
      }
      if (!slow) {
        later(() => {
          if (heard) emit({ type: "heard", text: heard });
        }, 40);
        if (script.tool && heard)
          later(
            () =>
              emit({
                type: "tool",
                name: script.tool!,
                args: script.toolArgs?.shift() ?? { answer: heard },
              }),
            200,
          );
        respond(script.reply ?? "OK");
        return;
      }
      // 遅れの ある 形: 処理（tool）→（turn）→ 反応の 声 → turn → 聞きとった 文字（遅れて）
      let at = 100;
      if (script.tool && heard) {
        later(() => emit({ type: "tool", name: script.tool!, args: { answer: heard } }), at);
        if (slow.turnBeforeReply) later(() => emit({ type: "turn" }), at + 40);
        at += 400;
      }
      respond(script.reply ?? "OK", at);
      if (heard)
        later(() => emit({ type: "heard", text: heard }), at + 240 + (slow.heardLateMs ?? 0));
    },
    prompt(text: string) {
      const quoted = /「([^」]+)」/.exec(text)?.[1];
      respond(quoted ?? "OK");
    },
    hush() {
      window.clearTimeout(speakTimer);
      speak(false);
    },
    close() {
      closed = true;
      window.clearTimeout(speakTimer);
    },
  };
}
