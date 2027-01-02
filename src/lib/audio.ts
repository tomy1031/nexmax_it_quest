import { useSettings } from "@/lib/store";

/**
 * 音（WebAudio でその場で作る。横断歩道の音だけは音のファイルを使う。src/lib/street-sound.ts）。
 * 叱る音・ブザーは作らない（academy 01ガイド）。まちがえたときの音も、やわらかい音にする。
 */

let ctx: AudioContext | null = null;
function ac(): AudioContext | null {
  if (!useSettings.getState().sound) return null;
  try {
    ctx ??= new AudioContext();
    // iPad は、音声入力や 電話の あと「interrupted」で 止まった ままに なる
    if (ctx.state !== "running") void ctx.resume().catch(() => undefined);
    return ctx;
  } catch {
    return null;
  }
}

function tone(
  freq: number,
  start: number,
  dur: number,
  type: OscillatorType = "sine",
  gain = 0.12,
) {
  const a = ac();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.value = freq;
  const t0 = a.currentTime + start;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

/** 紙の 音（白い ざわざわを 帯の フィルターに 通す）。ライブラリの 本・ページ（§10）。 */
function rustle(start: number, dur: number, from: number, to: number, gain = 0.08) {
  const a = ac();
  if (!a) return;
  const len = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const bp = a.createBiquadFilter();
  bp.type = "bandpass";
  bp.Q.value = 0.9;
  const t0 = a.currentTime + start;
  bp.frequency.setValueAtTime(from, t0);
  bp.frequency.exponentialRampToValueAtTime(to, t0 + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + dur * 0.25);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(bp).connect(g).connect(a.destination);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

/** 短い 曲（オルゴールの ような 音）。notes は [高さ, 長さ（秒）]。はじめと おわりに 低い 音を そえる。 */
function melody(notes: [number, number][], bass: number) {
  let at = 0;
  for (const [f, len] of notes) {
    tone(f, at, len + 0.35, "triangle", 0.07);
    tone(f * 2, at, len + 0.15, "sine", 0.018);
    at += len;
  }
  tone(bass, 0, 1.1, "sine", 0.05);
  tone(bass, at - notes[notes.length - 1]![1], 1.2, "sine", 0.05);
}

/** 電車が ホームに 入って、止まる 音（ゴーッと 近づいて、しずかに なる）。 */
function trainIn() {
  const a = ac();
  if (!a) return;
  const dur = 5.4;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
  const src = a.createBufferSource();
  src.buffer = buf;
  const lp = a.createBiquadFilter();
  lp.type = "lowpass";
  const g = a.createGain();
  const t0 = a.currentTime;
  lp.frequency.setValueAtTime(220, t0);
  lp.frequency.exponentialRampToValueAtTime(900, t0 + 1.2);
  lp.frequency.exponentialRampToValueAtTime(140, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.14, t0 + 1.1);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(lp).connect(g).connect(a.destination);
  src.start(t0);
}

let alarmTimer: number | null = null;
let vibrateTimer: number | null = null;

export type SfxId =
  | "alarm"
  | "alarm-stop"
  | "vibrate"
  | "vibrate-stop"
  | "pi"
  | "click"
  | "ok"
  | "ng"
  | "dive"
  | "chime"
  | "button"
  | "card"
  | "star"
  | "found"
  | "cheer"
  | "book-open"
  | "book-close"
  | "page"
  | "eew"
  | "doorbell"
  | "hold"
  | "clap"
  | "suzu"
  | "glass"
  | "coin"
  | "shutter"
  | "water"
  | "arrival-m"
  | "arrival-c"
  | "train-in"
  | "hanabi"
  | "taiko"
  | "kuji";

export function playSfx(id: SfxId | string): void {
  switch (id) {
    case "alarm":
      stopLoop("alarm");
      alarmTimer = window.setInterval(() => {
        for (let i = 0; i < 4; i += 1) tone(1760, i * 0.12, 0.08, "square", 0.05);
      }, 900);
      return;
    case "alarm-stop":
      stopLoop("alarm");
      return;
    case "vibrate":
      stopLoop("vibrate");
      vibrateTimer = window.setInterval(() => {
        tone(70, 0, 0.35, "sawtooth", 0.06);
        tone(72, 0.45, 0.35, "sawtooth", 0.06);
      }, 1300);
      if (navigator.vibrate) navigator.vibrate([350, 100, 350]);
      return;
    case "vibrate-stop":
      stopLoop("vibrate");
      return;
    case "pi":
      tone(2200, 0, 0.12, "sine", 0.12);
      return;
    case "click":
      tone(880, 0, 0.05, "triangle", 0.06);
      return;
    case "button":
      tone(660, 0, 0.08, "triangle", 0.08);
      tone(990, 0.08, 0.1, "triangle", 0.08);
      return;
    case "ok":
      tone(784, 0, 0.12);
      tone(1047, 0.1, 0.2);
      return;
    case "ng":
      tone(392, 0, 0.18, "triangle", 0.08);
      tone(330, 0.16, 0.25, "triangle", 0.08);
      return;
    case "hold":
      // 電話の 保留の 音楽（オルゴールの ような 短い 曲。ベートーベン「エリーゼのために」の はじめ。著作権の 切れた 曲）
      [659, 622, 659, 622, 659, 494, 587, 523, 440].forEach((f, i) =>
        tone(f, i * 0.26, i === 8 ? 0.9 : 0.3, "triangle", 0.05),
      );
      return;
    case "chime":
      [659, 523, 587, 392].forEach((f, i) => tone(f, i * 0.32, 0.5, "sine", 0.08));
      return;
    case "eew":
      // 緊急地震速報が 来た ことを 知らせる、やわらかい 自作の 合図（地震の そなえ。docs/design/08 §5-6）。
      // 本物の 緊急地震速報の 音は 使わない・まねない。ブザーに しない（必ず守るルール1）。
      // ぽろん・ぽろん（まるい 音を 上へ 2つ）を 2回。
      [0, 0.9].forEach((s) => {
        tone(587, s, 0.45, "sine", 0.07);
        tone(880, s + 0.16, 0.6, "sine", 0.06);
      });
      return;
    case "doorbell":
      // インターホンの「ピンポーン」（2回）
      [0, 1.1].forEach((t0) => {
        tone(784, t0, 0.5, "sine", 0.1);
        tone(622, t0 + 0.45, 0.7, "sine", 0.1);
      });
      return;
    // 週末の 京都（神社）。手を たたく「ぱん」・鈴の「からん」・お賽銭の「ちゃりん」・写真の「かしゃ」・手水の 水
    case "clap":
      rustle(0, 0.06, 2400, 1200, 0.16);
      return;
    case "suzu":
      [1319, 1661, 1976].forEach((f, i) => tone(f, i * 0.07, 0.5, "sine", 0.05));
      tone(1319, 0.28, 0.6, "sine", 0.04);
      return;
    // 乾杯で グラスを 当てる「ちりん」（高い 音を 3つ 重ねて、すぐ 消える。ガラスの 音。自作）
    case "glass":
      tone(2093, 0, 0.55, "sine", 0.05);
      tone(2794, 0.008, 0.42, "sine", 0.04);
      tone(3322, 0.016, 0.32, "sine", 0.025);
      rustle(0, 0.03, 5200, 3000, 0.05);
      return;
    case "coin":
      tone(2637, 0, 0.08, "sine", 0.05);
      tone(3136, 0.07, 0.14, "sine", 0.04);
      tone(2349, 0.2, 0.1, "sine", 0.03);
      return;
    case "shutter":
      rustle(0, 0.05, 3000, 1800, 0.12);
      rustle(0.08, 0.06, 2200, 1200, 0.1);
      return;
    case "water":
      rustle(0, 0.6, 700, 1600, 0.06);
      return;
    // 駅の ホーム。電車が 来る 前の 短い 曲（自作。本物の 駅の 曲は 使わない・まねない）と、電車が 入って くる 音
    case "arrival-m":
      // 御堂筋線: 明るく はずむ 曲
      melody(
        [
          [784, 0.2],
          [1047, 0.2],
          [1319, 0.4],
          [1175, 0.2],
          [1047, 0.2],
          [880, 0.4],
          [1047, 0.2],
          [1175, 0.2],
          [1568, 0.8],
        ],
        523,
      );
      return;
    case "arrival-c":
      // 中央線: ゆっくりした 3拍子の 曲
      melody(
        [
          [698, 0.3],
          [880, 0.3],
          [1047, 0.3],
          [1175, 0.6],
          [1047, 0.3],
          [932, 0.3],
          [784, 0.3],
          [698, 0.9],
        ],
        349,
      );
      return;
    case "train-in":
      trainIn();
      return;
    // 夏祭り・初詣（docs/design/13_週ごとの並び.md §20・§22）。どれも 自作の 音
    case "hanabi":
      // 遠くの 花火の「どーん」と、あとの ぱらぱら
      tone(62, 0, 0.9, "sine", 0.3);
      tone(44, 0.02, 1.2, "sine", 0.22);
      rustle(0, 0.5, 420, 90, 0.2);
      rustle(0.35, 0.8, 3600, 1800, 0.05);
      return;
    case "taiko":
      // 盆踊りの 太鼓「どん どん どどん」
      [0, 0.5, 1.0, 1.25, 1.75].forEach((s) => {
        tone(98, s, 0.32, "sine", 0.2);
        tone(66, s, 0.4, "sine", 0.12);
        rustle(s, 0.05, 900, 300, 0.08);
      });
      return;
    case "kuji":
      // おみくじの 箱を ふる「からから」
      [0, 0.16, 0.32, 0.52, 0.68, 0.86].forEach((s, i) => {
        tone(i % 2 ? 720 : 610, s, 0.07, "triangle", 0.06);
        rustle(s, 0.05, 2600, 1400, 0.07);
      });
      return;
    case "card":
      tone(523, 0, 0.1, "triangle", 0.07);
      tone(784, 0.08, 0.14, "triangle", 0.07);
      return;
    // 「分かった！」の 演出（src/lib/cheer.ts）。どれも 小さく 短い 音
    case "star":
      // ★が ことばノートに 入る ときの「ちりん」（正解の 音の あとに 小さく）
      tone(1568, 0.32, 0.12, "sine", 0.05);
      tone(2093, 0.4, 0.18, "sine", 0.04);
      return;
    case "found":
      // なぜ？を 見つけた ときの きらきら
      [1047, 1319, 1568, 2093].forEach((f, i) => tone(f, i * 0.06, 0.16, "triangle", 0.045));
      return;
    case "cheer":
      // 区切りの カード（やさしい 和音を 3つ）
      [523, 659, 784].forEach((f, i) => tone(f, i * 0.09, 0.3, "triangle", 0.06));
      tone(1047, 0.3, 0.4, "sine", 0.05);
      return;
    // ライブラリの 本（§10）。本が 開く「ぱらっ」＋ 小さな 鈴、とじる「ぱたん」、ページを めくる「ぺらっ」
    case "book-open":
      rustle(0, 0.35, 900, 3200, 0.07);
      tone(1047, 0.32, 0.3, "sine", 0.045);
      tone(1568, 0.4, 0.35, "sine", 0.035);
      return;
    case "book-close":
      rustle(0, 0.22, 2600, 700, 0.07);
      tone(196, 0.18, 0.14, "triangle", 0.07);
      return;
    case "page":
      rustle(0, 0.26, 1400, 4200, 0.06);
      return;
    case "dive": {
      const a = ac();
      if (!a) return;
      // 1) VR ゴーグル起動の きらめきチャイム（やさしい和音）
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
        tone(f, 0.18 + i * 0.11, 0.34, "triangle", 0.07),
      );
      // 2) ポータルへ吸い込まれる 明るい光のスイープ
      const o = a.createOscillator();
      const o2 = a.createOscillator();
      const g = a.createGain();
      o.type = "sine";
      o2.type = "triangle";
      const t0 = a.currentTime + 0.85;
      o.frequency.setValueAtTime(220, t0);
      o.frequency.exponentialRampToValueAtTime(880, t0 + 2.1);
      o2.frequency.setValueAtTime(330, t0);
      o2.frequency.exponentialRampToValueAtTime(1320, t0 + 2.1);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.055, t0 + 1.1);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.35);
      o.connect(g);
      o2.connect(g);
      g.connect(a.destination);
      o.start(t0);
      o2.start(t0);
      o.stop(t0 + 2.45);
      o2.stop(t0 + 2.45);
      // 3) 到着の やわらかいベル
      tone(1046.5, 2.9, 0.45, "sine", 0.08);
      tone(1318.5, 3.0, 0.45, "sine", 0.07);
      return;
    }
    default:
      return;
  }
}

function stopLoop(which: "alarm" | "vibrate") {
  if (which === "alarm" && alarmTimer !== null) {
    window.clearInterval(alarmTimer);
    alarmTimer = null;
  }
  if (which === "vibrate" && vibrateTimer !== null) {
    window.clearInterval(vibrateTimer);
    vibrateTimer = null;
  }
}

export function stopAllSfx(): void {
  stopLoop("alarm");
  stopLoop("vibrate");
}
