/**
 * Zoomの 打ち合わせの 山本社長と 小川店長（Gemini Live）の 役の 文と 関数（docs/design/28_予約のページ.md §3）。
 * 事実は content/uchiawase.json に ある 物だけ。画面に 出す 文は、いつも 端末が 決めた 台本の 文（src/lib/yoyaku.ts）。
 * 声は 1本の 接続で 2人分（小川店長の 声）。だれの 言葉かは、画面の 名前と、緑の わくで 分かる。
 */
import { SPEAKER_VOICES } from "@/lib/speaker-voices";
import { KOKAI, UCHIAWASE, type Serifu } from "@/lib/yoyaku";

export const UCHIAWASE_VOICE = SPEAKER_VOICES.ogawa!.geminiVoice;

export const UCHIAWASE_FUNCTIONS = [
  {
    name: "told",
    description: "Call this when you have told the student one of the facts.",
    parameters: {
      type: "OBJECT",
      properties: {
        factId: {
          type: "STRING",
          enum: UCHIAWASE.asks.map((a) => a.id),
          description: "the id of the fact",
        },
      },
      required: ["factId"],
    },
  },
];

export function uchiawaseSystem(): string {
  const facts = UCHIAWASE.asks
    .map((a) => {
      const text = (say: typeof a.answer) =>
        say.map((s) => `${s.who}: ${s.lines.join(" ")}`).join(" / ");
      return `- ${a.id}: ${text(a.answer)}${a.naze ? ` (reason: ${text(a.naze)})` : ""}`;
    })
    .join("\n");
  return UCHIAWASE.persona.join("\n").replace("%facts%", facts);
}

/** 7月 30日の Zoom（でき上がった ページを 見せる）の 役の 文。言って よい 文は content/kokai.json の 分だけ。 */
export function kokaiSystem(): string {
  const k = KOKAI.yoyaku.miseru;
  const text = (say: readonly Serifu[]) =>
    say.map((s) => `${s.who}: ${s.lines.join(" ")}`).join(" / ");
  const facts = [
    `- when the learner says two mistakes were found and fixed: ${text(k.kekka.ok)}`,
    `- when the learner only says that everything passed: ${text(k.kekka.oksugi.lines)}`,
    `- when the learner asks permission to release the page: ${text(k.ok.ok)}`,
    `- when the learner asks about the page in a vague way: ${text(k.ok.bonyari)}`,
  ].join("\n");
  return [
    "You play two people in one online meeting: Yamamoto, the president of Aoba, and Ogawa, the manager of its Aoyama shop. A new employee of an IT company shows you the finished reservation page. The learner is a beginner in Japanese (JLPT N5).",
    UCHIAWASE.persona[1],
    "You may say only the lines below, word for word. Never add numbers, names, places or episodes.",
    facts,
    "Never correct the Japanese, and never tell the learner what to say.",
  ].join("\n");
}
