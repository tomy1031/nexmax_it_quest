import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const clip = vi.hoisted(() => ({ url: null as string | null }));
vi.mock("@/lib/voice-clips", () => ({ voiceClipUrl: () => clip.url }));

import { createLineVoice } from "@/lib/listening/voice";
import { speakJa, stopSpeak } from "@/lib/speak";

/** 鳴らした ものの 記録。 */
let played: string[];
let spoken: string[];
let clipOk: boolean;

class FakeAudio {
  src = "";
  currentTime = 0;
  playbackRate = 1;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  play() {
    played.push(this.src);
    queueMicrotask(() => (clipOk ? this.onended?.() : this.onerror?.()));
    return Promise.resolve();
  }
  pause() {}
  removeAttribute() {}
}

beforeEach(() => {
  played = [];
  spoken = [];
  clipOk = true;
  clip.url = null;
  const speechSynthesis = {
    getVoices: () => [],
    cancel: () => undefined,
    speak: (u: { text: string }) => spoken.push(u.text),
  };
  vi.stubGlobal("window", { speechSynthesis });
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      constructor(readonly text: string) {}
    },
  );
});
afterEach(() => {
  stopSpeak();
  vi.unstubAllGlobals();
});

const settle = () => new Promise((r) => setTimeout(r, 5));

describe("作り置きの 声を 先に 鳴らす（Gemini の キーが 無い とき）", () => {
  it("作り置きが あれば それを 鳴らし、ブラウザの 声は 使わない", async () => {
    clip.url = "/audio/voices/abc.mp3";
    const onEnd = vi.fn();
    speakJa("おはよう ございます。", { who: "hendy", onEnd });
    await settle();
    expect(played).toEqual(["/audio/voices/abc.mp3"]);
    expect(spoken).toEqual([]);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("作り置きが 無ければ 今までどおり ブラウザの 声", async () => {
    speakJa("おはよう ございます。", { who: "hendy" });
    await settle();
    expect(played).toEqual([]);
    expect(spoken).toEqual(["おはようございます。"]);
  });

  it("作り置きが 鳴らせなかったら ブラウザの 声に もどる", async () => {
    clip.url = "/audio/voices/abc.mp3";
    clipOk = false;
    speakJa("おはよう ございます。", { who: "hendy" });
    await settle();
    expect(spoken).toEqual(["おはようございます。"]);
  });

  it("リスニングも、作り置きが あれば キーが 無くても 鳴る", async () => {
    clip.url = "/audio/voices/abc.mp3";
    const v = createLineVoice({
      lines: [{ speaker: "hendy", text: "こんにちは。" }],
      voices: { hendy: "Puck" },
      apiKey: "",
    });
    await v.play(0, 1);
    expect(played).toEqual(["/audio/voices/abc.mp3"]);
    v.dispose();
  });
});
