import * as THREE from "three";
import { type Key, onScreen, ramp } from "@/app/movie/film-time";
import { type Path, track } from "@/app/movie/graphics/path";

/** 組3の 道具: 3Dの 場面の カメラ（film-shots.tsx の FilmCamera から 写す）と、3Dの 場所に ついて いく 道。 */
export type P3 = [number, number, number];

/** AI が 作る・人が 聞く（53.5〜66.5） */
export const WORK = 53.5;
export const WORK_CAMERA: Key[] = [
  { t: 0, pos: [0, 1.5, 4.6], look: [0, 1.25, -0.6], fov: 42 },
  { t: 2.2, pos: [0, 1.45, 3.9], look: [0, 1.3, -0.8], fov: 42 },
  { t: 3.1, pos: [-0.9, 1.35, 3.0], look: [-1.5, 1.05, 0], fov: 42 },
  { t: 4.3, pos: [-0.8, 1.35, 2.9], look: [-1.5, 1.05, 0], fov: 42 },
  { t: 5.1, pos: [0.7, 1.35, 3.1], look: [1.2, 1.1, 0], fov: 42 },
  { t: 6.6, pos: [0.6, 1.35, 3.1], look: [1.15, 1.1, 0], fov: 42 },
  { t: 7.6, pos: [-0.1, 1.42, 4.1], look: [-0.1, 1.2, 0], fov: 42 },
  { t: 9.2, pos: [0, 1.45, 4.2], look: [0, 1.25, -0.5], fov: 42 },
  { t: 13, pos: [0, 1.5, 4.5], look: [0, 1.25, -0.5], fov: 42 },
];
/** 夜の 町と 町の 名前（74〜81） */
export const FINALE = 74;
export const FINALE_CAMERA: Key[] = [
  { t: 0, pos: [0, 0.5, 4.6], look: [0, 0.15, 0], fov: 38 },
  { t: 4.6, pos: [0, 0.35, 7.4], look: [0, 0.35, 0], fov: 38 },
  { t: 8, pos: [0, 0.35, 7.0], look: [0, 0.35, 0], fov: 38 },
];
/** 約束（81〜85.75） */
export const PROMISE = 81;
export const PROMISE_CAMERA: Key[] = [
  { t: 0, pos: [0, 1.15, 3.5], look: [0, 0.9, 0], fov: 38 },
  { t: 5, pos: [0, 1.12, 2.7], look: [0, 0.94, 0.1], fov: 38 },
];
/** 2人の 影（85.75〜90） */
export const MERGE = 85.75;
export const MERGE_CAMERA: Key[] = [
  { t: 0, pos: [0, 0.95, 3.6], look: [0, 0.8, 0], fov: 38 },
  { t: 4.5, pos: [0, 1.0, 3.2], look: [0, 0.86, 0], fov: 38 },
];

/** 3Dの 点を なめらかに つなぐ。 */
export const curve3 = (...pts: P3[]): P3[] =>
  new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
    .getPoints(pts.length * 16)
    .map((p) => [p.x, p.y, p.z]);
/** 3Dの 道を、いまの カメラで 見た 画面の 道に する（t は 場面の 頭から）。 */
export const seen = (keys: Key[], t: number, pts: P3[]): Path =>
  track(pts.map((p) => onScreen(keys, t, p)));

const v = new THREE.Vector3();
const turn = new THREE.Euler();
/** 夜の 町（まわる 球）の 上の 点が、いま 3Dの どこに あるか（film-shots.tsx の Finale と 同じ 動き）。 */
export function onTown(t: number, p: P3): P3 {
  v.set(...p).applyEuler(turn.set(0.12, -0.9 + t * 0.14, 0));
  return [v.x, v.y + townY(t), v.z];
}
/** 夜の 町の まん中の 高さ。 */
export const townY = (t: number) => -0.95 * ramp(t, 2.8, 4.6);
