import { BASE_URL } from "@/lib/env";
import { voiceClipId } from "@/lib/voice-clip-id";

/**
 * 作り置きの 声（GitHub Actions「セリフの音声づくり」が 作り、Gemini が 聞いて 確かめた もの）。
 * 表は content/voices/<教材>.json。アプリは その 中の clips（id の 並び）だけを 読む。
 */
const CLIP_LISTS = import.meta.glob<string[]>("../../content/voices/*.json", {
  eager: true,
  import: "clips",
});
const CLIPS = new Set(Object.values(CLIP_LISTS).flat());

/** その 声・その 読みの 作り置きが あれば URL。無ければ null。 */
export function voiceClipUrl(geminiVoice: string | undefined, spoken: string): string | null {
  if (!geminiVoice || !spoken) return null;
  const id = voiceClipId(geminiVoice, spoken);
  return CLIPS.has(id) ? `${BASE_URL}audio/voices/${id}.mp3` : null;
}
