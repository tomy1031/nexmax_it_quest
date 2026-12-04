/**
 * 短い 音声を 16kHz・16bit・モノラルの WAV（base64）で 録音する。
 * Gemini Decisions API（gemini-decision-1）の audio ブロック（mime_type: "audio/wav"）に
 * そのまま 渡せる 形に して、WebSocket の 接続待ち なしで 高速に 判定する。
 */
import { isDevTools } from "@/lib/env";

const TARGET_RATE = 16_000;

export interface WavRecorder {
  stop(): Promise<string>;
  cancel(): void;
}

export class RecorderError extends Error {
  constructor(readonly reason: "noMic") {
    super(reason);
  }
}

/** テスト（window.__fakeDecision）の ときは マイクを 開かず 空の WAV を 返す。 */
function isFakeDecisionActive(): boolean {
  return (
    isDevTools &&
    typeof window !== "undefined" &&
    Boolean((window as unknown as { __fakeDecision?: unknown }).__fakeDecision)
  );
}

/** Float32 PCM（任意の サンプリングレート）→ 16kHz モノラル 16-bit WAV の base64。 */
export function encodeWavBase64(chunks: Float32Array[], inRate: number): string {
  let totalIn = 0;
  for (const c of chunks) totalIn += c.length;
  const merged = new Float32Array(totalIn);
  let off = 0;
  for (const c of chunks) {
    merged.set(c, off);
    off += c.length;
  }

  // 線形補間で 16kHz へ 落とす
  const ratio = inRate / TARGET_RATE;
  const outLen = Math.max(1, Math.floor(merged.length / ratio));
  const pcm = new Int16Array(outLen);
  for (let i = 0; i < outLen; i += 1) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = merged[idx] ?? 0;
    const s1 = merged[Math.min(idx + 1, merged.length - 1)] ?? s0;
    const sample = Math.max(-1, Math.min(1, s0 * (1 - frac) + s1 * frac));
    pcm[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }

  const dataBytes = pcm.byteLength;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);
  const writeStr = (at: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(at + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, TARGET_RATE, true);
  view.setUint32(28, TARGET_RATE * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, "data");
  view.setUint32(40, dataBytes, true);
  new Uint8Array(buf, 44).set(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength));

  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

const CAPTURE_WORKLET = `
class RawCapture extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch && ch.length > 0) {
      const copy = new Float32Array(ch.length);
      copy.set(ch);
      this.port.postMessage(copy.buffer, [copy.buffer]);
    }
    return true;
  }
}
registerProcessor("raw-capture", RawCapture);
`;

/** マイクから WAV 録音を 始める。stop() で base64 を 返す。 */
export async function startWavRecorder(): Promise<WavRecorder> {
  if (isFakeDecisionActive()) {
    return {
      async stop() {
        return encodeWavBase64([new Float32Array(1600)], TARGET_RATE);
      },
      cancel() {},
    };
  }

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch {
    throw new RecorderError("noMic");
  }

  const ctx = new AudioContext();
  if (ctx.state === "suspended") await ctx.resume().catch(() => undefined);
  const source = ctx.createMediaStreamSource(stream);
  const chunks: Float32Array[] = [];

  const url = URL.createObjectURL(new Blob([CAPTURE_WORKLET], { type: "text/javascript" }));
  let node: AudioWorkletNode;
  try {
    await ctx.audioWorklet.addModule(url);
    node = new AudioWorkletNode(ctx, "raw-capture", {
      numberOfInputs: 1,
      numberOfOutputs: 0,
    });
  } catch {
    URL.revokeObjectURL(url);
    stream.getTracks().forEach((tr) => tr.stop());
    void ctx.close();
    throw new RecorderError("noMic");
  } finally {
    URL.revokeObjectURL(url);
  }

  node.port.onmessage = (e: MessageEvent<ArrayBuffer>) => {
    chunks.push(new Float32Array(e.data));
  };
  source.connect(node);

  let stopped = false;
  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    node.port.onmessage = null;
    node.disconnect();
    source.disconnect();
    stream.getTracks().forEach((tr) => tr.stop());
    void ctx.close();
  };

  return {
    async stop() {
      const rate = ctx.sampleRate;
      cleanup();
      return encodeWavBase64(chunks, rate);
    },
    cancel() {
      cleanup();
    },
  };
}
