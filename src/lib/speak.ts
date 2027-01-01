import { testMode } from "@/lib/test-mode";
import { useEffect, useState } from "react";
import { create } from "zustand";
import {
  audioEntryKey,
  hasLoadedPrebuiltAudio,
  loadAudioManifest,
  prebuiltAudioUrl,
} from "@/lib/audio-hash";
import { BASE_URL, isDevTools } from "@/lib/env";
import { synthesizeLinePcm } from "@/lib/listening/voice";
import { pcmToWav } from "@/lib/listening/wav";
import { setRuntimeSpeakReadings, speakText } from "@/lib/speak-text";
import { avatarVoiceGender, pickJaBrowserVoice, voiceProfileFor } from "@/lib/speaker-voices";
import { useGame, useSettings, type Figure } from "@/lib/store";

export { setRuntimeSpeakReadings, speakText };

/**
 * すべての セリフ・ことばの「聞く」（docs/design/04_ことばと読む補助.md §6・tomy さん 2026-12-10 / 2026-12-11）。
 *
 * - 登場人物ごとに 声（Gemini の 声 ＋ ブラウザの 声の 性別・高さ）を 分ける。
 * - まず 事前生成した 音声ファイル（public/audio/<voice>/<hash>.mp3）が あれば 即再生する
 *   （キー不要・待ち時間なし）。
 * - 事前音声が 無い 文（ユーザーの 名前入りなど）は、使う人の Gemini キーが あれば Gemini Live で
 *   その場で 作って WAV キャッシュ再生し、キーが 無い・失敗した ときは ブラウザの 日本語の 声
 *   （speechSynthesis）で 読み上げる（AGENTS.md ルール4: 共有キーは 置かない）。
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

/** 音声の 再生機能が 使えるか（事前音声・ブラウザの 声・Gemini キーの いずれかが あれば true）。 */
export function canSpeak(): boolean {
  if (fakeSpeak()) return true;
  if (hasLoadedPrebuiltAudio()) return true;
  if (useSettings.getState().geminiKey.trim()) return true;
  return synth() !== null;
}

/** 読み上げが 実際に 聞こえるか（声が あって、設定で 音を 消して いない。e2e の 作り物の 声も 入る）。 */
export function speechAudible(): boolean {
  if (fakeSpeak()) return true;
  const settings = useSettings.getState();
  if (!settings.sound) return false;
  if (hasLoadedPrebuiltAudio()) return true;
  // Gemini の キーが あれば その 声で 読む。無ければ ブラウザに 日本語の 声が ある ときだけ 聞こえる
  if (settings.geminiKey.trim()) return true;
  const s = synth();
  return s !== null && pickJaBrowserVoice(s.getVoices(), "f") !== null;
}

/** 音声の 再生ボタンを 出せるか（事前音声の 目録・voiceschanged・Gemini キーの 変更に 追従する）。 */
export function useCanSpeak(
  localOnly = false,
  text = "",
  who = "nexmax",
  voiceGender?: Figure,
): boolean {
  const geminiKey = useSettings((s) => s.geminiKey);
  const key =
    localOnly && text
      ? audioEntryKey(
          voiceProfileFor(who, voiceGender ?? avatarVoiceGender(useGame.getState().avatar))
            .geminiVoice,
          speakText(text),
        )
      : null;
  const [manifest, setManifest] = useState<ReadonlySet<string> | null>(null);
  const [browserOk, setBrowserOk] = useState(() => hasBrowserSpeech(localOnly));
  useEffect(() => {
    let alive = true;
    void loadAudioManifest(BASE_URL).then((set) => {
      if (alive) setManifest(set);
    });
    const s = synth();
    const update = () => setBrowserOk(hasBrowserSpeech(localOnly));
    s?.getVoices();
    s?.addEventListener?.("voiceschanged", update);
    return () => {
      alive = false;
      s?.removeEventListener?.("voiceschanged", update);
    };
  }, [localOnly]);
  if (localOnly) return browserOk || Boolean(key && manifest?.has(key));
  return browserOk || hasLoadedPrebuiltAudio() || Boolean(geminiKey.trim());
}

function hasBrowserSpeech(localOnly: boolean): boolean {
  if (fakeSpeak()) return true;
  const s = synth();
  if (!s) return false;
  return (
    !localOnly ||
    Boolean(
      pickJaBrowserVoice(
        s.getVoices().filter((v) => v.localService),
        "f",
      ),
    )
  );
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
  /** 自動で読む セリフは、事前音声か 端末の 日本語音声だけ。外部に セリフを 送らない。 */
  localOnly?: boolean;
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
  const voices = s.getVoices();
  const voice = pickJaBrowserVoice(
    opts?.localOnly ? voices.filter((v) => v.localService) : voices,
    profile.gender,
  );
  if (opts?.localOnly && !voice) {
    if (seq === speakSeq) useSpeakState.setState({ activeKey: null, status: "idle" });
    opts.onEnd?.();
    return;
  }
  s.cancel();
  const u = new SpeechSynthesisUtterance(spoken);
  u.lang = "ja-JP";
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

function speakLiveOrBrowser(
  text: string,
  spoken: string,
  profile: ReturnType<typeof voiceProfileFor>,
  rate: number,
  seq: number,
  activeKey: string,
  opts?: SpeakOptions,
): void {
  if (seq !== speakSeq) return;
  const apiKey = useSettings.getState().geminiKey.trim();
  if (!apiKey || testMode.offline) {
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
}

/** 読み上げる（前の 声は 止める）。戻り値で、この 再生だけを 止められる。 */
export function speakJa(text: string, opts?: SpeakOptions): (() => void) | undefined {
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
  const speed = useSettings.getState().speakSpeed ?? 0.75;
  const rate = opts?.rate ?? speed;
  if (opts?.localOnly) useSpeakState.setState({ activeKey, status: "loading" });

  // 1. 事前生成した 音声ファイルが あれば 即再生（キー不要・待ち時間なし）
  void prebuiltAudioUrl(BASE_URL, profile.geminiVoice, spoken).then(async (staticUrl) => {
    if (seq !== speakSeq) return;
    if (staticUrl) {
      // 事前音声は 選んだ 読み上げ速度（既定 0.75倍）で 鳴らす
      const playRate = opts?.rate ? opts.rate / profile.rate : speed;
      const ok = await playAudioUrl(staticUrl, playRate, seq, activeKey, opts);
      if (ok || seq !== speakSeq) return;
    }
    // 2. 事前音声が 無い 文は Gemini Live（キーあり時）または ブラウザの 声で 読む
    if (opts?.localOnly) {
      playBrowserSpeech(spoken, profile, rate, seq, activeKey, opts);
    } else {
      speakLiveOrBrowser(text, spoken, profile, rate, seq, activeKey, opts);
    }
  });
  return () => {
    if (seq === speakSeq) stopSpeak();
  };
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
