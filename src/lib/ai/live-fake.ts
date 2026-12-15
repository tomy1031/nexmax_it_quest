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
   * 本物と 同じく、処理の すぐ あとに 区切りが 来て、反応の 声は その あと（区切り なし）。
   * 自己紹介の 記録の ファンクションコーリング（docs/design/17_自己紹介.md）を ためす。
   */
  tool?: string;
}

export function openFakeLive(script: FakeLiveScript, emit: (e: LiveEvent) => void): LiveConn {
  let closed = false;
  const later = (fn: () => void, ms: number) =>
    window.setTimeout(() => {
      if (!closed) fn();
    }, ms);
  const respond = (text: string) => {
    later(() => emit({ type: "speaking", on: true }), 60);
    later(() => emit({ type: "said", text }), 120);
    later(() => emit({ type: "speaking", on: false }), 200);
    later(() => emit({ type: "turn" }), 240);
  };
  return {
    talkStart() {},
    talkEnd() {
      const heard = script.answers.shift() ?? "";
      later(() => {
        if (heard) emit({ type: "heard", text: heard });
      }, 40);
      if (script.tool && heard) {
        // 本物と 同じ 順（scripts/hendy_probe.ts で 確かめた）: 処理を 2回 呼ぶ → すぐ ターンの 区切り →
        // その あとで 反応の 声（反応の あとには 区切りが 来ない）
        const call = () => emit({ type: "tool", name: script.tool!, args: { answer: heard } });
        later(call, 120);
        later(() => emit({ type: "turn" }), 130);
        later(call, 160);
        later(() => emit({ type: "turn" }), 170);
        later(() => emit({ type: "speaking", on: true }), 400);
        later(() => emit({ type: "said", text: script.reply ?? "OK" }), 450);
        later(() => emit({ type: "speaking", on: false }), 700);
        return;
      }
      respond(script.reply ?? "OK");
    },
    prompt(text: string) {
      const quoted = /「([^」]+)」/.exec(text)?.[1];
      respond(quoted ?? "OK");
    },
    hush() {},
    close() {
      closed = true;
    },
  };
}
