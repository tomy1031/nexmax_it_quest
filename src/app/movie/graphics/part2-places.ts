import * as THREE from "three";
import { type Key, mix, onScreen, ramp } from "@/app/movie/film-time";
import { PLANET_RADIUS } from "@/three/planet/planet-layout";

/**
 * 組2の 場面の 3Dの 場所を、画面の 座標に 直す 道具。
 * カメラと 町の 動きは film-shots.tsx の Book・GlobeDay・FirstLight の 写し（そちらを 変えたら ここも 変える）。
 */
export const BOOK = 23.5;
export const GLOBE = 35.25;
export const NIGHT = 50.25;
export const RISE = BOOK + 5;
/** 昼の 町へ 開く 丸い 窓の まん中（timeline.mjs の globe-day の cut と 同じ）。 */
export const WINDOW = [800, 455] as const;
const CURL = 7.6;
const BOOK_CAM: Key[] = [
  { t: 0, pos: [0, 7.6, 5.0], look: [0, 0, 0.35], fov: 42 },
  { t: 3.4, pos: [0, 7.0, 5.4], look: [0, 0, 0.3], fov: 42 },
  { t: 5.2, pos: [-1.6, 3.6, 5.4], look: [0, 0.1, 0.4], fov: 42 },
  { t: 7.5, pos: [1.7, 2.6, 5.0], look: [0, 0.4, 0], fov: 42 },
  { t: 10.2, pos: [0, 2.3, 7.6], look: [0, 1.5, 0], fov: 42 },
  { t: 12, pos: [0, 2.2, 7.2], look: [0, 1.5, 0], fov: 42 },
];
const GLOBE_CAM: Key[] = [
  { t: 0, pos: [0, 0.7, 7.6], look: [0, 0.1, 0], fov: 38 },
  { t: 4.4, pos: [0, 0.4, 6.4], look: [0, 0.05, 0], fov: 38 },
  { t: 5.4, pos: [0, 0.35, 2.05], look: [0, 0.1, 0], fov: 46 },
];
const NIGHT_CAM: Key[] = [
  { t: 0, pos: [0.2, 0.45, 3.5], look: [0.1, 0.35, 0], fov: 38 },
  { t: 3.6, pos: [0, 0.4, 5.4], look: [0, 0.1, 0], fov: 38 },
];

/**
 * ノートの 紙（1ページの 絵は 920×864）の 上の 点。x は 見開きで 0〜920 が 左・920〜1840 が 右。
 * turn に めくれる 紙の はじまりの 秒を 書くと、右の ページの 点が その 紙と いっしょに 動く。
 */
const [PAGE_W, PAGE_H] = [5.75, 5.4];
export type Turn = { at: number; y: number };
/** めくれる 2枚の 紙（Book の Leaf）。0.62秒で 右から 左へ。 */
export const TURNS: [Turn, Turn] = [
  { at: BOOK + 1, y: 0.09 },
  { at: BOOK + 2.3, y: 0.06 },
];
export const TURN = 0.62;
export function onPage(t: number, x: number, y: number, turn?: Turn) {
  const z = (y / 864 - 0.5) * PAGE_H;
  const u = x / 920 - 1;
  // めくった 紙が 重なるので、紙の 高さは 少しずつ 変わる
  const [first, second] = [t < TURNS[0].at + TURN, t < TURNS[1].at + TURN];
  let px = u * PAGE_W;
  let up = u > 0 ? (first ? 0.09 : second ? 0.06 : 0) : first ? 0 : second ? 0.03 : 0.06;
  if (turn && u > 0) {
    const k = ramp(t, turn.at, turn.at + TURN);
    const bow = Math.sin(Math.PI * k);
    const a = Math.PI * k - bow * (1 - u) * 0.7;
    px = Math.cos(a) * u * PAGE_W;
    up =
      Math.sin(Math.max(a, 0)) * u * PAGE_W * 0.75 + bow * 0.25 * u + mix(turn.y, 0.12 - turn.y, k);
  }
  return onScreen(BOOK_CAM, t - BOOK, [px, up, z]);
}
/** めくれる 紙の 形を 道に する（右の ページの 紙。k 0.5 を すぎると 左へ たおれる）。 */
export function leafShape(ctx: CanvasRenderingContext2D, t: number, turn: Turn) {
  for (let i = 0; i <= 24; i += 1) {
    const p = onPage(t, 920.001 + (i / 24) * 919.999, 0, turn);
    if (i) ctx.lineTo(p.x, p.y);
    else ctx.moveTo(p.x, p.y);
  }
  for (let i = 24; i >= 0; i -= 1) {
    const p = onPage(t, 920.001 + (i / 24) * 919.999, 864, turn);
    ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
}
/** 紙に ねかせて 描く。draw の 中では 紙の 絵の px（原点は x,y）。 */
export function layOnPage(
  ctx: CanvasRenderingContext2D,
  t: number,
  [x, y]: [number, number],
  draw: () => void,
  turn?: Turn,
) {
  const o = onPage(t, x, y, turn);
  const a = onPage(t, x + 50, y, turn);
  const b = onPage(t, x, y + 50, turn);
  ctx.save();
  ctx.transform((a.x - o.x) / 50, (a.y - o.y) / 50, (b.x - o.x) / 50, (b.y - o.y) / 50, o.x, o.y);
  draw();
  ctx.restore();
}

const turn = new THREE.Matrix4();
const euler = new THREE.Euler();
/** 町の 点（経度・緯度は 度、h は 高さ）。bend 0 平らな 紙・1 丸い 町。 */
function bent(lon: number, lat: number, h: number, bend: number) {
  const b = Math.max(bend, 0.003);
  const r = PLANET_RADIUS / b;
  const lo = THREE.MathUtils.degToRad(lon) * b;
  const la = THREE.MathUtils.degToRad(lat) * b;
  return new THREE.Vector3(
    Math.cos(la) * Math.sin(lo) * (r + h),
    Math.sin(la) * (r + h),
    Math.cos(la) * Math.cos(lo) * (r + h) - r + PLANET_RADIUS * bend,
  );
}
/** ノートの 上の 町の 点（紙の 上 → 丸まる）。 */
export function onMap(t: number, lon: number, lat: number, h = 0) {
  const s = t - BOOK;
  const c = ramp(s, CURL, CURL + 2.4);
  const p = bent(lon, lat, h, c)
    .multiplyScalar(mix(1, 1.35, c))
    .applyMatrix4(
      turn.makeRotationFromEuler(
        euler.set(c * 1.42, 0, c * 0.35 + Math.max(0, s - CURL - 2) * 0.1),
      ),
    );
  p.z += mix(0.13, 1.4, c);
  return onScreen(BOOK_CAM, s, [p.x, p.z, -p.y]);
}
/** 夜の 町の 点（回る 前の 3Dの 場所）。 */
export const onNightAt = (t: number, x: number, y: number, z: number) => {
  const p = new THREE.Vector3(x, y, z).applyMatrix4(
    turn.makeRotationFromEuler(euler.set(0.14, -0.05 + (t - NIGHT) * 0.05, 0)),
  );
  return onScreen(NIGHT_CAM, t - NIGHT, [p.x, p.y, p.z]);
};
/** 丸い 町の 画面の 上の まん中と 半径（建物は 入れない）。昼の 場面に なったら そちらの 町。 */
export function globeAt(t: number) {
  const day = t >= GLOBE;
  const c = day
    ? onScreen(GLOBE_CAM, t - GLOBE, [0, 0, 0])
    : onScreen(BOOK_CAM, t - BOOK, [0, 1.4, 0]);
  const r = PLANET_RADIUS * (day ? 1 : 1.35);
  // 玉の ふちは、まん中より 少し 近い 所に 見える
  const far = 450 / Math.tan(((day ? 38 : 42) * Math.PI) / 360) / c.size;
  return { x: c.x, y: c.y, r: (c.size * r) / Math.sqrt(Math.max(0.05, 1 - (r / far) ** 2)) };
}
