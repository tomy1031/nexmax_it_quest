/**
 * ゲームの 中の 大阪城（3D の 場面 osaka-castle）の 地図の データ。画面に よらない（src/lib/ido.ts と tests/ido.test.ts も 読む）。
 * docs/design/19_案件の構成.md §24。本物の 城の 配置と 同じでは ない（スポットの 名前と 事実だけ docs/research/大阪城.md）。
 *
 * 座標: x は 右、z は 手前（+z が 入口の 広場。-z が 城の 奥）。単位は メートル。
 */

export type XZ = readonly [number, number];

export interface Rect2 {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** 観光客が 通る 道（1本の まっすぐな 線）。flow = 1時間に 通る 人（ゲームの 中の 作り物の 数）。 */
export interface IdoRoad {
  id: string;
  from: XZ;
  to: XZ;
  flow: number;
  /** 道の 幅の 半分（地面の 色・足あとの 広がり）。 */
  half: number;
}

/** 木（立て札と 道の 間に あると、見えにくい）。r = 葉の 広がり、trunk = 幹（ここには 置けない）。 */
export interface IdoTree {
  at: XZ;
  r: number;
  trunk: number;
  kind: "pine" | "cherry";
}

export interface IdoSpotLayout {
  id: string;
  /** 3D の 光る 印の 位置。 */
  marker: readonly [number, number, number];
  /** 印を 押すと ここまで 歩く（歩ける 所）。 */
  approach: XZ;
  /** 名前の 札の 位置と 向き。 */
  board: readonly [number, number, number];
  boardYaw: number;
  /** 立て札を 置ける 丸（中心と 半径）。 */
  zone: { at: XZ; r: number };
  /** 置く 間の カメラ（丸の 全体が 見える 上から。石垣や 木に かくれない 位置）。 */
  cam: readonly [number, number, number];
}

/** 門（大手門）の 石垣の 線の z。 */
export const GATE_Z = -4;
export const GATE_HALF = 1.7;
export const WALL_D = 2.2;
/** 外の 石垣の 前の 面の z。 */
export const WALL_FRONT = GATE_Z + WALL_D / 2;
/** 桜門の 石垣の 線の z と 厚さの 半分。 */
export const SAKURAMON_Z = -14;
export const SAKURAMON_D = 0.6;
/** 天守台の 前の 面の z（天守閣の 中心は TENSHU_Z）。 */
export const TENSHU_Z = -24;
export const TENSHU_FRONT = -19.5;

export const ROADS: readonly IdoRoad[] = [
  { id: "a", from: [0, 11], to: [0, GATE_Z], flow: 120, half: 1.6 },
  { id: "b", from: [0, GATE_Z], to: [0, -9], flow: 120, half: 1.4 },
  { id: "c", from: [0, -9], to: [0, -17.6], flow: 90, half: 1.2 },
  { id: "d", from: [0, -9], to: [-7.4, -9], flow: 30, half: 0.9 },
  { id: "e", from: [0, -9], to: [8.6, -9], flow: 50, half: 0.9 },
  { id: "f", from: [0, 3], to: [-6.4, 0.3], flow: 25, half: 0.7 },
  { id: "g", from: [0, 3], to: [6.4, 0.3], flow: 25, half: 0.7 },
];

/** 天守閣の 入口の 階段。 */
export const STAIRS: readonly Rect2[] = [
  { minX: -1.5, maxX: 1.5, minZ: TENSHU_FRONT, maxZ: -17.6 },
];

/** 堀（外の 石垣の 前。真ん中は 土の 橋）。 */
export const WATER: readonly Rect2[] = [
  { minX: -13, maxX: -3.6, minZ: WALL_FRONT, maxZ: -1.0 },
  { minX: 3.6, maxX: 13, minZ: WALL_FRONT, maxZ: -1.0 },
];

/** 物（石垣・建物・鳥居の 柱）。ここには 置けない。 */
export const SOLIDS: readonly Rect2[] = [
  // 外の 石垣（門の 左右）
  { minX: -13, maxX: -GATE_HALF, minZ: GATE_Z - WALL_D / 2, maxZ: WALL_FRONT },
  { minX: GATE_HALF, maxX: 13, minZ: GATE_Z - WALL_D / 2, maxZ: WALL_FRONT },
  // 桜門の 左右の 石垣
  { minX: -7, maxX: -GATE_HALF, minZ: SAKURAMON_Z - SAKURAMON_D, maxZ: SAKURAMON_Z + SAKURAMON_D },
  { minX: GATE_HALF, maxX: 7, minZ: SAKURAMON_Z - SAKURAMON_D, maxZ: SAKURAMON_Z + SAKURAMON_D },
  // 天守台
  { minX: -4.5, maxX: 4.5, minZ: TENSHU_Z - 4.5, maxZ: TENSHU_FRONT },
  // 豊国神社の 社殿
  { minX: -13, maxX: -7.6, minZ: -10.5, maxZ: -7.5 },
  // 鳥居の 柱
  { minX: -6.7, maxX: -6.1, minZ: -7.9, maxZ: -7.3 },
  { minX: -6.7, maxX: -6.1, minZ: -10.7, maxZ: -10.1 },
];

export const TREES: readonly IdoTree[] = [
  // 入口の 広場の 松
  { at: [-7.2, 7.5], r: 1.2, trunk: 0.4, kind: "pine" },
  { at: [7.6, 7.2], r: 1.2, trunk: 0.4, kind: "pine" },
  { at: [-8.0, 1.4], r: 1.2, trunk: 0.4, kind: "pine" },
  { at: [8.2, 1.6], r: 1.2, trunk: 0.4, kind: "pine" },
  // 公園の 桜
  { at: [6.2, -6.9], r: 1.3, trunk: 0.35, kind: "cherry" },
  { at: [9.4, -7.0], r: 1.3, trunk: 0.35, kind: "cherry" },
  { at: [7.6, -11.0], r: 1.3, trunk: 0.35, kind: "cherry" },
  { at: [10.4, -10.6], r: 1.3, trunk: 0.35, kind: "cherry" },
];

/** スポットの 3D の 位置（id は content/ido.json の spots と 同じ）。 */
export const SPOTS: readonly IdoSpotLayout[] = [
  {
    id: "otemon",
    marker: [0, 5.0, WALL_FRONT + 0.2],
    approach: [1.9, 0.4],
    board: [-2.6, 1.3, WALL_FRONT + 0.25],
    boardYaw: 0,
    zone: { at: [0, 0.4], r: 2.6 },
    cam: [0.8, 7.2, 6.6],
  },
  {
    id: "ishigaki",
    marker: [-6.2, 4.4, WALL_FRONT + 0.2],
    approach: [-6.0, 0.4],
    board: [-5.0, 1.2, -0.75],
    boardYaw: 0,
    zone: { at: [-6.0, 0.6], r: 2.6 },
    cam: [-4.4, 7.2, 6.6],
  },
  {
    id: "tamon",
    marker: [7.6, 7.4, GATE_Z],
    approach: [6.0, 0.4],
    board: [5.0, 1.2, -0.75],
    boardYaw: 0,
    zone: { at: [6.0, 0.6], r: 2.6 },
    cam: [4.4, 7.2, 6.6],
  },
  {
    id: "hokoku",
    marker: [-6.4, 4.0, -9],
    approach: [-4.6, -7.6],
    board: [-5.4, 1.2, -11.2],
    boardYaw: Math.PI / 2,
    zone: { at: [-5.0, -7.4], r: 2.4 },
    cam: [0.6, 7.0, -4.6],
  },
  {
    id: "sakura",
    marker: [7.8, 4.4, -8.6],
    approach: [5.0, -8.0],
    board: [4.4, 1.2, -6.6],
    boardYaw: -Math.PI / 4,
    zone: { at: [6.6, -8.4], r: 2.6 },
    cam: [5.0, 11.0, -4.4],
  },
  {
    id: "sakuramon",
    marker: [0, 4.6, SAKURAMON_Z + 0.4],
    approach: [-2.0, -11.6],
    board: [-3.6, 1.2, SAKURAMON_Z + SAKURAMON_D + 0.1],
    boardYaw: 0,
    zone: { at: [-2.2, -11.8], r: 2.0 },
    cam: [-2.2, 7.0, -6.6],
  },
  {
    id: "takoishi",
    marker: [4.0, 3.2, SAKURAMON_Z + SAKURAMON_D + 0.2],
    approach: [3.4, -11.6],
    board: [5.9, 1.2, SAKURAMON_Z + SAKURAMON_D + 0.1],
    boardYaw: 0,
    zone: { at: [3.6, -11.8], r: 2.0 },
    cam: [3.4, 7.0, -6.6],
  },
  {
    id: "tenshu",
    // いちばん 上の 階の 前（入口の 広場からも、門の 上に 見える）
    marker: [0, 12.6, TENSHU_Z + 3.6],
    approach: [2.2, -16.4],
    board: [-2.9, 1.3, TENSHU_FRONT + 0.1],
    boardYaw: 0,
    zone: { at: [0, -16.6], r: 2.6 },
    cam: [1.0, 8.6, -14.9],
  },
];

export function spotLayout(id: string): IdoSpotLayout | undefined {
  return SPOTS.find((s) => s.id === id);
}

/** 手もとの 地図の 範囲（上から 見た 図）。 */
export const MAP_BOX: Rect2 = { minX: -13, maxX: 13, minZ: -29, maxZ: 11 };
