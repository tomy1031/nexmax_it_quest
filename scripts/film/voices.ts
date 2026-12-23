/** 動画の セリフの 声の ファイルと 流す 時間を 出す（soundtrack.py が 読む）。npx tsx scripts/film/voices.ts > voices.json */
import { readFileSync } from "node:fs";
import { audioEntryKey } from "../../src/lib/audio-hash";
import { speakText } from "../../src/lib/speak-text";
import { AVATAR_VOICE_PROFILES } from "../../src/lib/speaker-voices";

const { lines } = JSON.parse(readFileSync("content/movies/opening.json", "utf8")) as {
  lines: { id: string; who: "f" | "m" | "both"; text: string; start: number }[];
};
const list = lines.flatMap((l) =>
  (l.who === "both" ? (["f", "m"] as const) : [l.who]).map((g) => ({
    id: `${l.id}-${g}`,
    file: `public/audio/${audioEntryKey(AVATAR_VOICE_PROFILES[g].geminiVoice, speakText(l.text))}.mp3`,
    at: l.start + 0.15,
    // 女の子は 少し 左、男の子は 少し 右から（画面の 位置と 同じ）
    pan: g === "f" ? -0.22 : 0.22,
    // 2人で 言う 行は 長さを そろえる
    tempo: l.who === "both" && g === "f" ? 0.88 : 0.9,
    gain: l.who === "both" ? 0.8 : 1,
  })),
);
console.log(JSON.stringify(list, null, 1));
