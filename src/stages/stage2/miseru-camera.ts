import type { Shot, V3 } from "@/three/layout";

/**
 * スクリーンと 人の 顔を、画面の 空いて いる 所（パネルの 外）に いっしょに 入れる カメラ
 * （docs/design/26_ページを見せる.md §4）。画面の 大きさ・パネルの 大きさから 計算する。
 * カメラの 向きは 決めて おき、全部の 点が 入る いちばん 近い 所を 出す。部屋の 外に 出る ときは 広く 写す。
 */
export interface Free {
  /** パネルが おおわない 四角（画面の 割合 0〜1。top は 上）。 */
  left: number;
  right: number;
  top: number;
  bottom: number;
}
export interface Room {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  maxY: number;
}
export interface FitInput {
  points: readonly V3[];
  /** カメラの 左右の 向き（0 = 奥の かべ −z を 正面に 見る。＋ で 左を 見る）。 */
  yaw: number;
  /** 上下の 向き（− で 下を 見る）。 */
  pitch: number;
  /** 画面の 横 ÷ 縦。 */
  aspect: number;
  free: Free;
  room: Room;
  minFov?: number;
}

/** 正面を 向いた 四角の 四すみ（まん中・はば・高さ）。 */
export const box = (c: V3, w: number, h: number): V3[] =>
  [-1, 1].flatMap((x) => [-1, 1].map((y): V3 => [c[0] + (x * w) / 2, c[1] + (y * h) / 2, c[2]]));

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const PAD = 0.03;
const MAX_FOV = 86;

export function fitShot({ points, yaw, pitch, aspect, free, room, minFov = 34 }: FitInput): Shot {
  const cp = Math.cos(pitch);
  const f: V3 = [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
  const r: V3 = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const u: V3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const L = (free.left + PAD) * 2 - 1;
  const R = (free.right - PAD) * 2 - 1;
  const T = 1 - (free.top + PAD) * 2;
  const B = 1 - (free.bottom - PAD) * 2;
  const pts = points.map((p) => [dot(p, r), dot(p, u), dot(p, f)] as const);
  /** 1つの 向き（横か 縦）で、いちばん 近づける 所と、その まん中。 */
  const axis = (i: 0 | 1, lo: number, hi: number, tan: number) => {
    const max = Math.max(...pts.map((p) => p[i] - hi * tan * p[2]));
    const min = Math.min(...pts.map((p) => p[i] - lo * tan * p[2]));
    return {
      d: (min - max) / ((hi - lo) * tan),
      at: (d: number) => (max + hi * tan * d + min + lo * tan * d) / 2,
    };
  };
  let out: Shot | null = null;
  for (let fov = minFov; fov <= MAX_FOV; fov += 2) {
    const tan = Math.tan((fov * Math.PI) / 360);
    const x = axis(0, L, R, tan * aspect);
    const y = axis(1, B, T, tan);
    const d = Math.min(x.d, y.d);
    const a = x.at(d);
    const b = y.at(d);
    const pos: V3 = [
      r[0] * a + u[0] * b + f[0] * d,
      r[1] * a + u[1] * b + f[1] * d,
      r[2] * a + u[2] * b + f[2] * d,
    ];
    out = {
      pos,
      look: [pos[0] + f[0] * 3, pos[1] + f[1] * 3, pos[2] + f[2] * 3],
      fov,
      exact: true,
    };
    if (
      pos[0] >= room.minX &&
      pos[0] <= room.maxX &&
      pos[1] <= room.maxY &&
      pos[1] >= 0.4 &&
      pos[2] >= room.minZ &&
      pos[2] <= room.maxZ
    )
      return out;
  }
  return out!;
}

/** 点が 画面の どこに 写るか（割合。x は 左から・y は 上から）。確かめる ときに 使う。 */
export function projectTo(shot: Shot, aspect: number, p: V3): { x: number; y: number } {
  const v: V3 = [
    shot.look[0] - shot.pos[0],
    shot.look[1] - shot.pos[1],
    shot.look[2] - shot.pos[2],
  ];
  const n = Math.hypot(...v);
  const f: V3 = [v[0] / n, v[1] / n, v[2] / n];
  const h = Math.hypot(f[0], f[2]);
  const r: V3 = [-f[2] / h, 0, f[0] / h];
  const u: V3 = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const q: V3 = [p[0] - shot.pos[0], p[1] - shot.pos[1], p[2] - shot.pos[2]];
  const tan = Math.tan(((shot.fov ?? 45) * Math.PI) / 360) * dot(q, f);
  return { x: (dot(q, r) / (tan * aspect) + 1) / 2, y: (1 - dot(q, u) / tan) / 2 };
}
