import { useSettings } from "@/lib/store";
import { useSpeakState } from "@/lib/speak";
import { BASE_URL } from "@/lib/env";
import type { CarLight, PedLight } from "@/factory/street-parts";

/**
 * 横断歩道の 音（tomy さん 2026-12-22）。
 *
 * - 自分が わたる 側が 青: 通りゃんせ
 * - 歩行者の 信号が 切り替わる とき: ファと シ♭を 交互に ならす 音（この ファイルで 作る）
 * - ボタンを 押した あと: 押しボタンの 音（自分の 側の 柱から）
 * - 信号を 待つ 間: カッコー（別の 側の 横断歩道から。右から 小さく）。車の 信号が 赤に なるまで
 *
 * 音の ファイルは OtoLogic（https://otologic.jp、CC BY 4.0）を 小さく した もの（assets.json の sounds）。
 */
export interface CrossingSounds {
  /** 自分の 側の 青（通りゃんせ） */
  toryanse: boolean;
  /** 別の 側の 青（カッコー） */
  kakko: boolean;
  /** 押しボタンの 柱の 音 */
  buttonWait: boolean;
  /** 信号が 切り替わる 音。near = 自分の 側、far = 別の 側 */
  change: "near" | "far" | null;
}

/** 信号の 色から、いま 鳴らす 音を 決める。 */
export function crossingSounds(ped: PedLight, car: CarLight, waiting: boolean): CrossingSounds {
  const carRed = car === "red" || car === "red-arrow";
  return {
    toryanse: ped === "green",
    kakko: ped === "red" && !carRed,
    buttonWait: waiting && ped === "red",
    // 右へ 曲がる 矢印の 間に、別の 側の 歩行者の 信号が 赤に 変わる
    change: ped === "blink" ? "near" : ped === "red" && car === "red-arrow" ? "far" : null,
  };
}

/** 横断歩道から はなれるほど 小さく（0〜1）。 */
export function crossingVolume(x: number): number {
  const away = Math.max(0, Math.abs(x - 32) - 6);
  return Math.max(0, 1 - away / 26) ** 1.6;
}

const FILES = {
  toryanse: "toryanse",
  kakko: "kakko",
  buttonWait: "button-wait",
  buttonPress: "button-press",
} as const;
type FileId = keyof typeof FILES;

/** くり返す 長さ（秒）。元の 音の 間（ま）に 合わせて はかった 値。 */
const LOOP_SEC: Partial<Record<FileId, number>> = { kakko: 3.0286, buttonWait: 3 };
const GAIN: Record<FileId, number> = {
  toryanse: 0.3,
  kakko: 0.2,
  buttonWait: 0.14,
  buttonPress: 0.45,
};
/** 別の 側は 右の 方から */
const FAR_PAN = 0.75;
/** 通りゃんせの 一拍（1分に 110拍。音源から はかった 値）。切り替わる 音は、一拍に 1音 */
export const CHANGE_STEP = 60 / 110;
/** ファ・シ♭・ファ・シ♭。歩行者の 信号の 点滅（StreetScene の 2.4秒）の 間に 鳴り おわる 数 */
export const CHANGE_COUNT = 4;
/**
 * ファ4 と シ♭4（通りゃんせと 同じ オクターブ）。base が 耳に 聞こえる 高さ。
 * 音色は 通りゃんせの いちばん 近い 音（ファ4・ラ4）の 倍音を はかった もの。通りゃんせの 音は 3番目より 上の
 * 倍音が 強いので、いちばん 強い 成分を 高さだと 思うと まちがえる（前は シと ミに 聞こえた。tomy さん 2026-12-22）。
 * 高さが はっきり 聞こえる ように、1番目の 倍音だけ 大きく して ある。
 */
export const CHANGE_NOTES = [
  {
    base: 349.2,
    partials: [0.04, 0.006, 0.08, 0.004, 0.034, 0.004, 0.1, 0.003, 0.022, 0.001, 0.003],
  },
  {
    base: 466.2,
    partials: [0.04, 0.003, 0.075, 0.001, 0.12, 0.003, 0.025, 0.001, 0.003, 0, 0.001],
  },
];

export interface CrossingPlayer {
  update: (s: CrossingSounds, x: number) => void;
  press: () => void;
  dispose: () => void;
}

/** 場面に いる 間だけ 使う。出る ときに dispose を よぶ（全部の 音が 止まる）。 */
export function createCrossingPlayer(): CrossingPlayer | null {
  let ctx: AudioContext;
  try {
    ctx = new AudioContext();
  } catch {
    return null;
  }
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  const buffers = new Map<FileId, Promise<AudioBuffer | null>>();
  const load = (id: FileId) => {
    let p = buffers.get(id);
    if (!p) {
      p = fetch(`${BASE_URL}sound/${FILES[id]}.mp3`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => ctx.decodeAudioData(b))
        .catch(() => null);
      buffers.set(id, p);
    }
    return p;
  };
  // 待たずに 鳴らせる ように、先に 読んで おく
  for (const id of Object.keys(FILES) as FileId[]) void load(id);

  let closed = false;
  const playing = new Map<FileId, { stop: () => void }>();

  const start = (id: FileId, pan: number, loop: boolean) => {
    if (playing.has(id)) return;
    let src: AudioBufferSourceNode | null = null;
    const g = ctx.createGain();
    g.gain.value = GAIN[id];
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    g.connect(p).connect(master);
    let stopped = false;
    const handle = {
      stop: () => {
        stopped = true;
        playing.delete(id);
        g.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
        src?.stop(ctx.currentTime + 0.35);
      },
    };
    playing.set(id, handle);
    void load(id).then((buf) => {
      if (!buf || stopped || closed) return;
      src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = loop;
      const sec = LOOP_SEC[id];
      if (loop && sec) src.loopEnd = sec;
      src.onended = () => {
        if (playing.get(id) === handle) playing.delete(id);
      };
      src.connect(g);
      src.start();
    });
  };

  let changeSide: CrossingSounds["change"] = null;
  let changeOut: GainNode | null = null;
  const stopChange = () => {
    changeOut?.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
    changeOut = null;
  };
  // 音の 側の 時計で 先に 全部 予約する（画面が 重い パソコンでも、交互の 間が くずれない）
  const startChange = (side: "near" | "far") => {
    stopChange();
    const out = ctx.createGain();
    const p = ctx.createStereoPanner();
    p.pan.value = side === "far" ? FAR_PAN : 0;
    out.connect(p).connect(master);
    changeOut = out;
    out.gain.value = GAIN.toryanse * (side === "far" ? 0.6 : 1);
    const waves = CHANGE_NOTES.map((n) =>
      ctx.createPeriodicWave(new Float32Array(n.partials.length + 1), [0, ...n.partials], {
        disableNormalization: true,
      }),
    );
    for (let i = 0; i < CHANGE_COUNT; i += 1) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.setPeriodicWave(waves[i % 2]!);
      o.frequency.value = CHANGE_NOTES[i % 2]!.base;
      const t0 = ctx.currentTime + 0.02 + i * CHANGE_STEP;
      const end = t0 + CHANGE_STEP;
      // 出だしが 強く、0.25秒で 半分に なって のびる（通りゃんせの 1音と 同じ 形）
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(2, t0 + 0.015);
      g.gain.linearRampToValueAtTime(1, t0 + 0.25);
      g.gain.setValueAtTime(1, end - 0.04);
      g.gain.linearRampToValueAtTime(0, end);
      o.connect(g).connect(out);
      o.start(t0);
      o.stop(end);
    }
  };

  const set = (id: FileId, on: boolean, pan: number) => {
    if (on) start(id, pan, true);
    else playing.get(id)?.stop();
  };

  return {
    update: (s, x) => {
      if (closed) return;
      // iPad は、音声入力や 電話の あと「interrupted」で 止まった ままに なる
      if (ctx.state !== "running") void ctx.resume().catch(() => undefined);
      // 設定で 音を 消した とき・別の タブを 見て いる ときは 鳴らさない。セリフの 声の 間は 小さく する
      const on = useSettings.getState().sound && !document.hidden;
      const duck = useSpeakState.getState().status === "playing" ? 0.3 : 1;
      master.gain.setTargetAtTime(on ? crossingVolume(x) * duck : 0, ctx.currentTime, 0.12);
      set("toryanse", s.toryanse, 0);
      set("kakko", s.kakko, FAR_PAN);
      set("buttonWait", s.buttonWait, 0);
      if (s.change !== changeSide) {
        changeSide = s.change;
        if (s.change) startChange(s.change);
        else stopChange();
      }
    },
    press: () => start("buttonPress", 0, false),
    dispose: () => {
      closed = true;
      stopChange();
      void ctx.close();
    },
  };
}
