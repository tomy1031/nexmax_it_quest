import { useSettings } from "@/lib/store";
import { useSpeakState } from "@/lib/speak";
import { BASE_URL } from "@/lib/env";
import type { CarLight, PedLight } from "@/factory/street-parts";

/**
 * 横断歩道の 音（tomy さん 2026-12-22）。
 *
 * - 自分が わたる 側が 青: 通りゃんせ
 * - 歩行者の 信号が 切り替わる とき: ファ♯と シを 交互に ならす 音（この ファイルで 作る）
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
const CHANGE_NOTES = [740, 988]; // ファ♯5・シ5
const CHANGE_STEP = 0.16;
/** 歩行者の 信号が 点滅して いる 長さ（StreetScene）と 同じ */
const CHANGE_SEC = 2.4;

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
    const peak = side === "far" ? 0.09 : 0.14;
    for (let i = 0; i * CHANGE_STEP < CHANGE_SEC; i += 1) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle";
      o.frequency.value = CHANGE_NOTES[i % 2]!;
      const t0 = ctx.currentTime + 0.02 + i * CHANGE_STEP;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
      g.gain.setValueAtTime(peak, t0 + CHANGE_STEP * 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + CHANGE_STEP * 0.95);
      o.connect(g).connect(out);
      o.start(t0);
      o.stop(t0 + CHANGE_STEP);
    }
  };

  const set = (id: FileId, on: boolean, pan: number) => {
    if (on) start(id, pan, true);
    else playing.get(id)?.stop();
  };

  return {
    update: (s, x) => {
      if (closed) return;
      if (ctx.state === "suspended") void ctx.resume();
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
