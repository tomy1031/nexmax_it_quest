import { useEffect, useState } from "react";
import { create } from "zustand";
import { isDevTools } from "@/lib/env";
import { synthesizeLinePcm } from "@/lib/listening/voice";
import { pcmToWav } from "@/lib/listening/wav";
import { setRuntimeSpeakReadings, speakText } from "@/lib/speak-text";
import { avatarVoiceGender, pickJaBrowserVoice, voiceProfileFor } from "@/lib/speaker-voices";
import { voiceClipUrl } from "@/lib/voice-clips";
import { useGame, useSettings, type Figure } from "@/lib/store";

export { setRuntimeSpeakReadings, speakText };

/**
 * すべての セリフ・ことばの「聞く」（docs/design/04_ことばと読む補助.md §6・tomy さん 2026-12-10）。
 *
 * - 登場人物ごとに 声（Gemini Live の 声 ＋ ブラウザの 声の 性別・高さ）を 分ける。
 * - 作り置きの 声（public/audio/voices/。docs/design/14_音声づくり.md）が ある 文は、それを 鳴らす。
 * - 無い 文は、使う人の Gemini キーが ある ときは、Gemini Live で キャラクターの 声を その場で 作り、
 *   WAV の Blob URL を キャッシュして 鳴らす（AGENTS.md ルール4: 共有キーは 置かない）。
 * - Gemini キーが 無い・オフライン・失敗した ときは、自動で ブラウザの 日本語の 声（speechSynthesis）で
 *   キャラクターごとの 声の 高さ・性別に 合わせて 読み上げる（無料・キー不要）。
 */

/** 少し ゆっくり（N4 学習中の 学生が 聞きとれる 速さ）。 */
export const SPEAK_RATE = 0.85;

/** 現在 再生中／じゅんび中の 状態（画面の どの スピーカーボタンも そろって 反応する）。 */
export const useSpeakState = create<{
  activeKey: string | null;
  status: "idle" | "loading" | "playing";
}>(() => ({
  activeKey: null,
  status: "idle",
}));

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

/** 音声の 再生機能が 使えるか（ブラウザの 声 または Gemini キーが あれば true）。 */
export function canSpeak(): boolean {
  if (fakeSpeak()) return true;
  if (useSettings.getState().geminiKey.trim()) return true;
  return synth() !== null;
}

/** 読み上げが 実際に 聞こえるか（声が あって、設定で 音を 消して いない。e2e の 作り物の 声も 入る）。 */
export function speechAudible(): boolean {
  if (fakeSpeak()) return true;
  const settings = useSettings.getState();
  if (!settings.sound) return false;
  // Gemini の キーが あれば その 声で 読む。無ければ ブラウザに 日本語の 声が ある ときだけ 聞こえる
  if (settings.geminiKey.trim()) return true;
  const s = synth();
  return s !== null && pickJaBrowserVoice(s.getVoices(), "f") !== null;
}

/** 音声の 再生ボタンを 出せるか（voiceschanged や Gemini キーの 変更に 追従する）。 */
export function useCanSpeak(): boolean {
  const geminiKey = useSettings((s) => s.geminiKey);
  const [browserOk, setBrowserOk] = useState(() => Boolean(fakeSpeak() || synth()));
  useEffect(() => {
    const s = synth();
    if (!s) return;
    const update = () => setBrowserOk(Boolean(fakeSpeak() || synth()));
    s.getVoices();
    s.addEventListener?.("voiceschanged", update);
    return () => s.removeEventListener?.("voiceschanged", update);
  }, []);
  return browserOk || Boolean(geminiKey.trim());
}

export interface SpeakOptions {
  /** 話者 id（"hendy"・"yamamoto"・"teacher"・"me"・"nexmax" など）。 */
  who?: string;
  /** アバター（me）の 声の 性別を 明示したい とき（ためし聞き など）。 */
  voiceGender?: Figure;
  /** 読み上げの 速さ（無ければ キャラクターの 既定値）。 */
  rate?: number;
  /** 同じ ボタンを 識別する キー（無ければ who + text）。 */
  key?: string;
  onLoading?: () => void;
  onStart?: () => void;
  onEnd?: () => void;
}

const MAX_CACHE = 80;
const audioCache = new Map<string, string>();
const liveMemo: { model?: string } = {};
let activeAudio: HTMLAudioElement | null = null;
let speakSeq = 0;

function cachePut(cacheKey: string, url: string): void {
  if (audioCache.has(cacheKey)) {
    audioCache.delete(cacheKey);
  } else if (audioCache.size >= MAX_CACHE) {
    const oldest = audioCache.keys().next().value;
    if (oldest) {
      const oldUrl = audioCache.get(oldest);
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      audioCache.delete(oldest);
    }
  }
  audioCache.set(cacheKey, url);
}

function setPitchKeep(audio: HTMLAudioElement): void {
  const a = audio as HTMLAudioElement & {
    preservesPitch?: boolean;
    mozPreservesPitch?: boolean;
    webkitPreservesPitch?: boolean;
  };
  a.preservesPitch = true;
  a.mozPreservesPitch = true;
  a.webkitPreservesPitch = true;
}

export function speakKeyOf(text: string, who?: string): string {
  return `${who ?? "nexmax"}::${text}`;
}

function playBrowserSpeech(
  spoken: string,
  profile: ReturnType<typeof voiceProfileFor>,
  rate: number,
  seq: number,
  activeKey: string,
  opts?: SpeakOptions,
): void {
  const s = synth();
  if (!s) {
    if (seq === speakSeq) useSpeakState.setState({ activeKey: null, status: "idle" });
    opts?.onEnd?.();
    return;
  }
  s.cancel();
  const u = new SpeechSynthesisUtterance(spoken);
  u.lang = "ja-JP";
  const voice = pickJaBrowserVoice(s.getVoices(), profile.gender);
  if (voice) u.voice = voice;
  u.pitch = profile.pitch;
  u.rate = rate;
  let ended = false;
  const finish = () => {
    if (ended) return;
    ended = true;
    if (seq === speakSeq) useSpeakState.setState({ activeKey: null, status: "idle" });
    opts?.onEnd?.();
  };
  u.onstart = () => {
    if (seq === speakSeq) useSpeakState.setState({ activeKey, status: "playing" });
    opts?.onStart?.();
  };
  u.onend = finish;
  u.onerror = finish;
  useSpeakState.setState({ activeKey, status: "playing" });
  s.speak(u);
}

function playAudioUrl(
  url: string,
  rate: number,
  seq: number,
  activeKey: string,
  opts?: SpeakOptions,
): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    if (seq !== speakSeq) {
      resolve(true);
      return;
    }
    const el = (activeAudio ??= new Audio());
    setPitchKeep(el);
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      el.onended = null;
      el.onerror = null;
      if (ok && seq === speakSeq) {
        useSpeakState.setState({ activeKey: null, status: "idle" });
        opts?.onEnd?.();
      }
      resolve(ok);
    };
    el.onended = () => finish(true);
    el.onerror = () => finish(false);
    el.src = url;
    el.currentTime = 0;
    el.playbackRate = rate;
    useSpeakState.setState({ activeKey, status: "playing" });
    opts?.onStart?.();
    el.play().catch(() => finish(false));
  });
}

/** 読み上げる（前の 声は 止める）。設定で 音を 消して いる ときは 鳴らさない。 */
export function speakJa(text: string, opts?: SpeakOptions): void {
  const spoken = speakText(text);
  const fake = fakeSpeak();
  if (fake) {
    fake.push(spoken);
    opts?.onEnd?.();
    return;
  }
  stopSpeak();
  if (!useSettings.getState().sound || !spoken) {
    opts?.onEnd?.();
    return;
  }

  const seq = ++speakSeq;
  const activeKey = opts?.key ?? speakKeyOf(text, opts?.who);
  const genderForMe = opts?.voiceGender ?? avatarVoiceGender(useGame.getState().avatar);
  const profile = voiceProfileFor(opts?.who, genderForMe);
  const rate = opts?.rate ?? profile.rate;
  const apiKey = useSettings.getState().geminiKey.trim();

  /** 作り置きの 声が 無い とき: キーが あれば Gemini Live、無ければ ブラウザの 声。 */
  const speakLive = () => {
    if (!apiKey) {
      playBrowserSpeech(spoken, profile, rate, seq, activeKey, opts);
      return;
    }

    const cacheKey = `${profile.geminiVoice}::${spoken}`;
    const cached = audioCache.get(cacheKey);
    if (cached) {
      void playAudioUrl(cached, rate, seq, activeKey, opts).then((ok) => {
        if (!ok && seq === speakSeq) {
          playBrowserSpeech(spoken, profile, rate, seq, activeKey, opts);
        }
      });
      return;
    }

    useSpeakState.setState({ activeKey, status: "loading" });
    opts?.onLoading?.();

    void synthesizeLinePcm(apiKey, profile.geminiVoice, text, liveMemo)
      .then(async (pcm) => {
        const url = URL.createObjectURL(pcmToWav(pcm));
        cachePut(cacheKey, url);
        if (seq !== speakSeq) return;
        const ok = await playAudioUrl(url, rate, seq, activeKey, opts);
        if (!ok && seq === speakSeq) {
          playBrowserSpeech(spoken, profile, rate, seq, activeKey, opts);
        }
      })
      .catch(() => {
        // Gemini が 使えない（オフライン・制限・キー違い）ときは ブラウザの 声へ 自動で 切りかえる
        if (seq === speakSeq) {
          playBrowserSpeech(spoken, profile, rate, seq, activeKey, opts);
        }
      });
  };

  // 作り置きの 声（GitHub Actions で 作って 確かめた もの）が あれば、キーが 無くても それを 鳴らす
  const clip = voiceClipUrl(profile.geminiVoice, spoken);
  if (!clip) {
    speakLive();
    return;
  }
  void playAudioUrl(clip, rate, seq, activeKey, opts).then((ok) => {
    if (!ok && seq === speakSeq) speakLive();
  });
}

export function stopSpeak(): void {
  speakSeq += 1;
  synth()?.cancel();
  if (activeAudio) {
    activeAudio.onended = null;
    activeAudio.onerror = null;
    activeAudio.pause();
  }
  if (useSpeakState.getState().status !== "idle") {
    useSpeakState.setState({ activeKey: null, status: "idle" });
  }
}
