/**
 * メモの 声を 録る。押して いる 間（録音中）だけ マイクを 開く。
 * 2秒ごとに かけらを 返すので、とちゅうで アプリが 止まっても そこまでの 声が 残る。
 */
export interface VoiceRecorder {
  type: string;
  /** keep なら、マイクは 開いた まま（つづけて 次の 録音を 始める）。 */
  stop(keep?: boolean): Promise<number>;
}

const TYPES = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"];

export function openMic(): Promise<MediaStream> {
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
}

export function startVoice(
  stream: MediaStream,
  onPart: (n: number, part: Blob) => Promise<void>,
): VoiceRecorder {
  const type = TYPES.find((x) => MediaRecorder.isTypeSupported(x));
  const rec = new MediaRecorder(stream, {
    ...(type ? { mimeType: type } : {}),
    audioBitsPerSecond: 48_000,
  });
  const began = Date.now();
  let n = 0;
  let saving: Promise<void> = Promise.resolve();
  rec.ondataavailable = (e) => {
    if (!e.data.size) return;
    const at = n++;
    saving = saving.then(() => onPart(at, e.data)).catch(() => undefined);
  };
  const ended = new Promise<void>((r) => {
    rec.onstop = () => r();
    rec.onerror = () => r();
  });
  rec.start(2000);
  return {
    type: rec.mimeType || type || "audio/webm",
    async stop(keep = false) {
      const ms = Date.now() - began;
      if (rec.state !== "inactive") rec.stop();
      await ended;
      if (!keep) stream.getTracks().forEach((x) => x.stop());
      await saving;
      return ms;
    },
  };
}
