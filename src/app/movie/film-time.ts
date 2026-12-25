import { useFrame } from "@react-three/fiber";
import { useState } from "react";
import * as THREE from "three";

/** 動画の 場面の 時間（秒）の 道具。どの 動きも「何秒目か」だけで 決まる ので、1コマずつ 撮っても ずれない。 */
export const clamp01 = (x: number) => THREE.MathUtils.clamp(x, 0, 1);
/** a 秒から b 秒まで で 0 → 1（なめらか）。 */
export const ramp = (t: number, a: number, b: number) => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};
/** ぽんっと 出る（少し 行きすぎて もどる）。 */
export const pop = (t: number, a: number, d = 0.45) => {
  const x = clamp01((t - a) / d);
  if (x <= 0) return 0;
  const s = 1.9;
  const y = x - 1;
  return 1 + (s + 1) * y * y * y + s * y * y;
};
export const mix = THREE.MathUtils.lerp;

/* ------------------------------------------------------------------ 動く 絵の 動き（graphics/） */
export type Ease = (x: number) => number;
/** CSS と 同じ cubic-bezier。x から y を 解く（ニュートン法で 近づけ、だめなら 半分ずつ せばめる）。 */
export function bezier(x1: number, y1: number, x2: number, y2: number): Ease {
  const at = (p1: number, p2: number, u: number) =>
    ((1 - 3 * p2 + 3 * p1) * u + (3 * p2 - 6 * p1)) * u * u + 3 * p1 * u;
  const slope = (u: number) =>
    3 * (1 - 3 * x2 + 3 * x1) * u * u + 2 * (3 * x2 - 6 * x1) * u + 3 * x1;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let u = x;
    for (let i = 0; i < 6; i += 1) {
      const d = slope(u);
      if (Math.abs(d) < 1e-4) break;
      u -= (at(x1, x2, u) - x) / d;
    }
    if (!(u >= 0 && u <= 1) || Math.abs(at(x1, x2, u) - x) > 1e-5) {
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 30; i += 1) {
        u = (lo + hi) / 2;
        if (at(x1, x2, u) < x) lo = u;
        else hi = u;
      }
    }
    return at(y1, y2, u);
  };
}
/**
 * 動きの 形。out 出る・bounce はずんで 出る（少し 行きすぎる）・in 消える・move 画面の 中を 動く・
 * pull 動く 前に 少し 引く・flat 一定の 速さ（回る 物だけ）。
 */
export const EASE = {
  out: bezier(0.16, 1, 0.3, 1),
  bounce: bezier(0.34, 1.56, 0.64, 1),
  in: bezier(0.7, 0, 0.84, 0),
  move: bezier(0.65, 0, 0.35, 1),
  pull: bezier(0.6, -0.2, 0.25, 1),
  flat: (x: number) => x,
} satisfies Record<string, Ease>;
export type EaseName = keyof typeof EASE;

/** a 秒から d 秒かけて 0 → 1。 */
export const tween = (t: number, a: number, d: number, ease: EaseName = "out") =>
  EASE[ease](clamp01((t - a) / d));
/** from 秒に 出て（0 → 1）、to 秒までに 消える（1 → 0）。 */
export const appear = (
  t: number,
  from: number,
  to: number,
  { enter = 0.4, leave = 0.26, ease = "out" as EaseName } = {},
) => tween(t, from, enter, ease) * (1 - tween(t, to - leave, leave, "in"));
/** ならぶ 物の i こ目の おくれ（秒）。gap ずつ ずらし、全部で total 秒までに おさめる。 */
export const stagger = (i: number, n: number, gap = 0.06, total = 0.5) =>
  i * Math.min(gap, n > 1 ? total / (n - 1) : gap);
/** ばね。a 秒に はなすと 0 → 1 へ ゆれながら 止まる。hz 1秒に ゆれる 回数・damp 大きいほど 早く 止まる（1 で ゆれない）。 */
export const spring = (t: number, a: number, { hz = 2.4, damp = 0.4 } = {}) => {
  const x = t - a;
  if (x <= 0) return 0;
  const w = hz * Math.PI * 2;
  if (damp >= 1) return 1 - Math.exp(-w * x) * (1 + w * x);
  const wd = w * Math.sqrt(1 - damp * damp);
  return 1 - Math.exp(-damp * w * x) * (Math.cos(wd * x) + ((damp * w) / wd) * Math.sin(wd * x));
};

/** 1拍（秒）。場面の 切りかえと 効果音の 間かく（96BPM）。 */
export const BEAT = 0.625;
/** from 秒から 数えて n 拍目の 秒。 */
export const beat = (n: number, from = 0) => from + n * BEAT;
/** 効果音が 鳴る 秒（scripts/film/soundtrack.py と 同じ）。動きの 山を 合わせる。 */
export const SOUND = {
  /** 電話の ベル */
  ring: [2.2, 3.25],
  /** スマホが 大きく なる（しゅっ） */
  zoom: 5.55,
  /** 大人の 自分が うつる */
  year: 7.75,
  /** 左右の 画面が 1つに なる */
  open: 13.15,
  /** ノートの 線 */
  pen: [24.5, 25.8],
  /** 町が 丸まる */
  curl: 30.9,
  globe: 35.2,
  /** 町へ 寄る */
  dive: 40,
  /** ぽよん（間違えた） */
  oops: [41, 44],
  voice: 47.1,
  /** 「はい！」 */
  yes: 49.2,
  /** 町の 窓が つく */
  lights: [51, 51.28, 51.56, 51.84, 52.12],
  /** 「？」が 出る */
  ask: 55.75,
  /** できた アプリ */
  app: 64.45,
  /** 6つの 場面 */
  scenes: [66.5, 67.75, 69, 70.25, 71.5, 72.75],
  swell: 76.6,
  /** 町の 名前 */
  logo: 78.4,
  /** 2人の 影が 1つに なる */
  join: 86.7,
  /** 「？」 */
  question: 88.15,
};

/** 時間で 変わる 値を React の 状態に する（変わった ときだけ 描き直す）。 */
export function useAt<T extends string | number | boolean>(pick: (t: number) => T): T {
  const [v, setV] = useState<T>(() => pick(0));
  useFrame((s) => {
    const n = pick(s.clock.elapsedTime);
    if (n !== v) setV(n);
  });
  return v;
}

export type Key = {
  t: number;
  pos: [number, number, number];
  look: [number, number, number];
  fov?: number;
};

const a = new THREE.Vector3();
const b = new THREE.Vector3();
/** 道すじの t 秒の 所に カメラを 置く。 */
function aim(cam: THREE.PerspectiveCamera, keys: Key[], t: number) {
  let i = 0;
  while (i < keys.length - 2 && t > keys[i + 1]!.t) i += 1;
  const p = keys[i]!;
  const n = keys[Math.min(i + 1, keys.length - 1)]!;
  const k = p === n ? 0 : ramp(t, p.t, n.t);
  cam.position.copy(a.set(...p.pos)).lerp(b.set(...n.pos), k);
  a.set(...p.look).lerp(b.set(...n.look), k);
  cam.fov = mix(p.fov ?? 40, n.fov ?? 40, k);
  cam.near = 0.02;
  cam.far = 400;
  cam.updateProjectionMatrix();
  cam.lookAt(a);
}
/** カメラの 道すじ（時間・位置・見る 所）。 */
export function FilmCamera({ keys }: { keys: Key[] }) {
  useFrame(({ camera, clock }) => aim(camera as THREE.PerspectiveCamera, keys, clock.elapsedTime));
  return null;
}

const lens = new THREE.PerspectiveCamera();
/**
 * 3Dの 場所が 画面の どこに うつるか（1600×900 の 座標）。動く カメラに 動く 絵を ついて いかせる。
 * t は その 場面の 頭からの 秒。half は 左右に 分けた 場面（"left"・"right"）。size は 1m が 何 px か。
 */
export function onScreen(
  keys: Key[],
  t: number,
  pos: [number, number, number],
  half?: "left" | "right",
) {
  const w = half ? 800 : 1600;
  lens.aspect = w / 900;
  aim(lens, keys, t);
  lens.updateMatrixWorld();
  const p = b.set(...pos);
  const far = Math.max(0.01, -a.copy(p).applyMatrix4(lens.matrixWorldInverse).z);
  p.project(lens);
  return {
    x: ((p.x + 1) / 2) * w + (half === "right" ? 800 : 0),
    y: ((1 - p.y) / 2) * 900,
    size: 450 / Math.tan((lens.fov * Math.PI) / 360) / far,
  };
}
/** 目で はかった 画面の 場所 [秒, x, y, 大きさ] を つないで、動く 物に ついて いく。 */
export function follow(t: number, ...at: [number, number, number, number?][]) {
  let i = 0;
  while (i < at.length - 2 && t > at[i + 1]![0]) i += 1;
  const p = at[i]!;
  const n = at[Math.min(i + 1, at.length - 1)]!;
  const k = p === n ? 0 : clamp01((t - p[0]) / (n[0] - p[0]));
  return { x: mix(p[1], n[1], k), y: mix(p[2], n[2], k), size: mix(p[3] ?? 1, n[3] ?? 1, k) };
}
