import speakJson from "@content/speak.json";
import { useEffect, useState } from "react";
import { isDevTools } from "@/lib/env";
import { useSettings } from "@/lib/store";

/**
 * セリフと ことばの「聞く」（docs/design/04_ことばと読む補助.md §6）。
 * ブラウザの 日本語の 声（speechSynthesis）で 読み上げる。お金が かからず、キーも 要らない。
 * リスニング（虫食い）の 声（src/lib/listening/voice.ts）とは 別。
 */

const READINGS = [...(speakJson.readings as [string, string][])].sort(
  (a, b) => b[0].length - a[0].length,
);

/** 少し ゆっくり（N4 学習中の 学生が 聞きとれる 速さ）。 */
export const SPEAK_RATE = 0.85;

/** 声に わたす 文（分かち書きの 空白を 消し、読みまちがえやすい 言葉を 読みに 置きかえる）。 */
export function speakText(text: string): string {
  let s = text.replace(/\s+/g, "");
  for (const [word, reading] of READINGS) s = s.replaceAll(word, reading);
  return s;
}

declare global {
  interface Window {
    /** e2e の テスト用。配列を 置くと 声が ある ことに して、読む 文を その 配列に 入れる。 */
    __fakeSpeak?: string[];
  }
}

function fakeSpeak(): string[] | null {
  return isDevTools && typeof window !== "undefined" && Array.isArray(window.__fakeSpeak)
    ? window.__fakeSpeak
    : null;
}

function synth(): SpeechSynthesis | null {
  return typeof window !== "undefined" && "speechSynthesis" in window
    ? window.speechSynthesis
    : null;
}

function jaVoice(): SpeechSynthesisVoice | null {
  const voices = synth()?.getVoices() ?? [];
  return (
    voices.find((v) => v.lang === "ja-JP" && v.localService) ??
    voices.find((v) => v.lang.toLowerCase().startsWith("ja")) ??
    null
  );
}

/** 日本語の 声が この 端末に あるか。 */
export function canSpeak(): boolean {
  if (fakeSpeak()) return true;
  return jaVoice() !== null;
}

/** 読み上げが 実際に 聞こえるか（声が あって、設定で 音を 消して いない。e2e の 作り物の 声も 入る）。 */
export function speechAudible(): boolean {
  if (fakeSpeak()) return true;
  return jaVoice() !== null && useSettings.getState().sound;
}

/** 声の 一覧は あとから 読みこまれる ことが あるので、変わったら 見直す。無い ときは「聞く」を 出さない。 */
export function useCanSpeak(): boolean {
  const [ok, setOk] = useState(canSpeak);
  useEffect(() => {
    const s = synth();
    if (!s) return;
    const update = () => setOk(canSpeak());
    update();
    s.addEventListener?.("voiceschanged", update);
    return () => s.removeEventListener?.("voiceschanged", update);
  }, []);
  return ok;
}

/** 読み上げる（前の 声は 止める）。設定で 音を 消して いる ときは 鳴らさない。 */
export function speakJa(text: string, opts?: { rate?: number; onEnd?: () => void }): void {
  const fake = fakeSpeak();
  if (fake) {
    fake.push(speakText(text));
    opts?.onEnd?.();
    return;
  }
  const s = synth();
  const voice = jaVoice();
  if (!s || !voice || !useSettings.getState().sound) {
    opts?.onEnd?.();
    return;
  }
  s.cancel();
  const u = new SpeechSynthesisUtterance(speakText(text));
  u.lang = "ja-JP";
  u.voice = voice;
  u.rate = opts?.rate ?? SPEAK_RATE;
  u.onend = () => opts?.onEnd?.();
  u.onerror = () => opts?.onEnd?.();
  s.speak(u);
}

export function stopSpeak(): void {
  synth()?.cancel();
}
