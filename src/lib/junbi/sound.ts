import { useSettings } from "@/lib/store";

/**
 * シューティングの 音と 曲（docs/design/36_パソコンの準備.md §7）。ブラウザの 中で 作る（音の ファイルは 使わない）。
 * 読み上げの 間は 曲を 小さく する（duck）。叱る 音は 無い。
 */
export class GameSound {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private music: GainNode | null = null;
  private timer: number | null = null;
  private step = 0;
  private nextAt = 0;
  private heat = 0;

  constructor() {
    if (!useSettings.getState().sound) return;
    try {
      this.ctx = new AudioContext();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.9;
      this.out.connect(this.ctx.destination);
      this.music = this.ctx.createGain();
      this.music.gain.value = 0.5;
      this.music.connect(this.out);
    } catch {
      this.ctx = null;
    }
  }

  private note(
    f: number,
    at: number,
    len: number,
    type: OscillatorType,
    gain: number,
    to: AudioNode | null = this.out,
    slide?: number,
  ): void {
    const a = this.ctx;
    if (!a || !to) return;
    const o = a.createOscillator();
    const g = a.createGain();
    const t0 = a.currentTime + at;
    o.type = type;
    o.frequency.setValueAtTime(f, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t0 + len);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + len);
    o.connect(g).connect(to);
    o.start(t0);
    o.stop(t0 + len + 0.03);
  }

  private noise(len: number, from: number, to: number, gain: number): void {
    const a = this.ctx;
    if (!a || !this.out) return;
    const n = Math.floor(a.sampleRate * len);
    const buf = a.createBuffer(1, n, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
    const src = a.createBufferSource();
    src.buffer = buf;
    const f = a.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(from, a.currentTime);
    f.frequency.exponentialRampToValueAtTime(to, a.currentTime + len);
    const g = a.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(this.out);
    src.start();
  }

  /** 打てた（語の 先へ 進むほど 高い 音）。 */
  type(ratio: number): void {
    this.note(520 * 2 ** (ratio * 0.9), 0, 0.07, "triangle", 0.09);
  }
  miss(): void {
    this.note(240, 0, 0.09, "sine", 0.06);
  }
  ask(): void {
    this.note(784, 0, 0.1, "triangle", 0.07);
    this.note(1175, 0.07, 0.16, "triangle", 0.07);
  }
  fire(combo: number): void {
    const up = 2 ** (Math.min(combo, 12) / 12);
    this.note(1500 * up, 0, 0.28, "sawtooth", 0.05, this.out, 220);
    this.noise(0.5, 2600, 120, 0.22);
    [1, 1.25, 1.5].forEach((k, i) =>
      this.note(523 * up * k, 0.06 + i * 0.05, 0.3, "triangle", 0.06),
    );
  }
  /** 出発（低い 所から 上がる 音）。 */
  launch(): void {
    this.note(110, 0, 0.8, "sawtooth", 0.05, this.out, 880);
    this.noise(0.9, 300, 3600, 0.2);
    [523, 784, 1047].forEach((f, i) => this.note(f, i * 0.08, 0.35, "triangle", 0.08));
  }
  soft(): void {
    this.note(392, 0, 0.16, "sine", 0.07);
    this.note(330, 0.12, 0.24, "sine", 0.07);
  }
  level(): void {
    [523, 659, 784, 1047].forEach((f, i) => this.note(f, i * 0.09, 0.25, "triangle", 0.07));
  }
  win(): void {
    this.noise(1.4, 3200, 80, 0.3);
    [523, 659, 784, 1047, 1319, 1568].forEach((f, i) =>
      this.note(f, 0.5 + i * 0.1, 0.5, "triangle", 0.08),
    );
  }

  /** 曲（やわらかい 分散和音）。連続が のびると 音が ふえる。 */
  play(): void {
    if (!this.ctx || this.timer !== null) return;
    void this.ctx.resume();
    this.nextAt = this.ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.ahead(), 90);
  }
  setHeat(combo: number): void {
    this.heat = combo;
  }
  private ahead(): void {
    const a = this.ctx;
    if (!a) return;
    const chords = [
      [220, 261.6, 329.6, 440],
      [174.6, 220, 261.6, 349.2],
      [196, 246.9, 293.7, 392],
      [164.8, 207.7, 246.9, 329.6],
    ];
    // ページが 後ろに いた 間の 分は 鳴らさない
    if (this.nextAt < a.currentTime) this.nextAt = a.currentTime + 0.05;
    while (this.nextAt < a.currentTime + 0.25) {
      const at = this.nextAt - a.currentTime;
      const chord = chords[Math.floor(this.step / 16) % 4]!;
      const i = this.step % 16;
      this.note(
        chord[[0, 2, 1, 3, 2, 1, 3, 2][i % 8]!]! * 2,
        at,
        0.22,
        "triangle",
        0.045,
        this.music,
      );
      if (i % 4 === 0) this.note(chord[0]! / 2, at, 0.4, "sine", 0.16, this.music);
      if (this.heat >= 4 && i % 2 === 1)
        this.note(chord[i % 4]! * 4, at, 0.1, "sine", 0.03, this.music);
      if (this.heat >= 8 && i % 4 === 2)
        this.note(chord[3]! * 2, at, 0.3, "sawtooth", 0.012, this.music);
      this.step += 1;
      this.nextAt += 0.155;
    }
  }
  duck(on: boolean): void {
    if (!this.ctx || !this.music) return;
    this.music.gain.setTargetAtTime(on ? 0.12 : 0.5, this.ctx.currentTime, 0.08);
  }
  pause(): void {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
  }
  dispose(): void {
    this.pause();
    void this.ctx?.close().catch(() => undefined);
    this.ctx = null;
  }
}
