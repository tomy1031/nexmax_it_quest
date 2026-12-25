import type { Shot, V3 } from "@/three/layout";

/**
 * 聞く 練習（panel "listening-lines"）の 3D の 中の 見せ方（docs/design/16_社長の話.md §11・§12）。
 * 台本は panel の 前に focus「listen-<聞く 練習の id>」を 書く。CameraRig が ここの カメラへ 寄り、
 * ListeningStand が 文の 虫食いの 板を その カメラの 前に 立てる（場面の 中に 固定。VR でも 読める）。
 *
 * 画面の 下 半分は 打つ パネル なので、話す 人と 板は 画面の 上 半分に 入れる。
 * - base: 場面の もとの アップ（layout.shots の 名前）か、自分で 書いた カメラ
 * - up・left: 見る 所を ずらして、話す 人を 画面の 上・左へ よせる 量（画面の 半分を 1 と する）
 * - board: 板の 置き場（カメラから の 近さ d と、画面の 中の 位置 x・y、高さ h。x・y・h も 画面の 半分を 1 と する）。
 *   無ければ 場面の 中の 画面（会議室の モニター）を 使う
 * - face: 3D に いない 人の 顔の 絵か、放送の しるし（板の 左に 出す）
 */
export interface ListenSpot {
  base: string | Shot;
  up?: number;
  left?: number;
  board?: { d: number; x: number; y: number; h: number };
  face?: { image: string } | { icon: string };
}

const BOARD = { d: 1.5, x: 0.34, y: 0.42, h: 0.64 };

/** 朝礼: ヘンディさんと、右の りささん。 */
const CHOREI: ListenSpot = {
  base: { pos: [-1.5, 1.55, 4.5], look: [-2.15, 0.95, 1.7], fov: 46 },
  up: 0.45,
  left: 0.5,
  board: BOARD,
};
/** 朝礼: ヘンディさんと、左の 奥田さん。 */
const CHOREI_LEFT: ListenSpot = {
  ...CHOREI,
  base: { pos: [-2.2, 1.55, 4.6], look: [-3.0, 0.95, 1.7], fov: 46 },
};
/** 朝礼: 3人とも 入る。 */
const CHOREI_ALL: ListenSpot = {
  ...CHOREI,
  base: { pos: [-2.15, 1.62, 5.35], look: [-2.8, 0.95, 1.7], fov: 50 },
  left: 0.54,
};

export const LISTEN_SPOTS: Record<string, ListenSpot> = {
  // 朝礼: ヘンディさんの となりに りささん・奥田さんが 立つ（stage2/chorei-people.tsx）
  "chorei-yotei": CHOREI_LEFT,
  "chorei-houkoku": CHOREI,
  "chorei-kankyo": CHOREI,
  "chorei-sekkei": CHOREI,
  "chorei-review": CHOREI_ALL,
  "chorei-test": CHOREI_ALL,
  // お客さまの 伝言（その 場に いないので、板の 左に 顔の 絵を 出す）
  "aoba-yoyaku": {
    base: "hendy",
    up: 0.35,
    left: 0.5,
    board: { ...BOARD, x: 0.2 },
    face: { image: "img/people/yamamoto.webp" },
  },
  // 会議室: 机の むこうから、いすに 座った ヘンディさんの 顔を 見る（meeting の SEATS.hendy）
  "horenso-point": {
    base: { pos: [-0.7, 1.4, -0.7], look: [1.0, 1.05, -1.5], fov: 50 },
    up: 0.66,
    left: 0.3,
    // 自分の 頭より 手前に 立てる
    board: { ...BOARD, d: 0.8, x: 0.4 },
  },
  // パン屋の カウンターの むこうの 店長（life/PanyaScene.tsx）
  "panya-nayami": {
    base: { pos: [1.0, 1.5, 1.75], look: [0.51, 0.98, -1.4], fov: 52 },
    up: 0.42,
    left: 0.45,
    board: BOARD,
  },
  "security-yakusoku": { base: "hendy", up: 0.35, left: 0.5, board: BOARD },
  // 机の むこうから、いすに 座った 奥田さんと、後ろに 立つ 木村さんを 見る（NeonOfficeScene の KIMURA_ASA）
  "chorei-neon": {
    base: { pos: [-2.35, 1.55, -1.75], look: [-1.95, 1.05, 0.9], fov: 48 },
    up: 0.52,
    left: 0.48,
    board: BOARD,
  },
  "kisha-shacho": {
    base: "talk-view",
    up: 0.35,
    board: { ...BOARD, x: 0.12 },
    face: { image: "img/people/matsui.webp" },
  },
  "aoba-kibou": {
    base: "talk-view",
    up: 0.35,
    board: { ...BOARD, x: 0.12 },
    face: { image: "img/people/yamamoto.webp" },
  },
  // つくえの むこうから、いすに 座って 話す 山本社長の 顔を 見る（miseru-state の SHACHO_HEAD）
  "aoba-egao": {
    base: { pos: [0.75, 1.4, 0.4], look: [-1.0, 1.0, -1.5], fov: 46 },
    up: 0.5,
    left: 0.45,
    // ヘンディさんの 頭が 板に かからない ように 手前へ
    board: { ...BOARD, d: 0.8 },
  },
  "shogai-rusuden": {
    base: "my-desk",
    up: 0.3,
    board: { d: 1.2, x: 0.12, y: 0.42, h: 0.6 },
    face: { icon: "📞" },
  },
  "ido-shacho": {
    base: "hendy",
    up: 0.35,
    left: 0.5,
    board: { ...BOARD, x: 0.2 },
    face: { image: "img/people/matsui.webp" },
  },
  // 会社の かべの 仕事の 地図の 前に 立つ ヘンディさん（shigoto-parts.tsx の HENDY_AT）
  "ses-shigoto": { base: "shigoto-hendy", up: 0.35, left: 0.5, board: BOARD },
  "houkoku-tehon": {
    base: { pos: [-0.35, 1.45, 0.3], look: [1.05, 0.95, -1.55], fov: 48 },
    up: 0.5,
    left: 0.45,
    board: { ...BOARD, d: 0.8 },
  },
  // 会議室の スクリーンに 出る（カメラも もとの アップの まま）
  "mg-shigoto": { base: "board" },
  "mg-henji": { base: "board" },
  "shacho-compe": { base: "compe-shacho" },
  "shacho-owari": { base: "compe-shacho" },
};

export const LISTEN_FOCUS = "listen-";

/** focus の 名前から 聞く 練習の id（ほかの focus なら null）。 */
export const listenIdOf = (focus: string | null): string | null =>
  focus?.startsWith(LISTEN_FOCUS) ? focus.slice(LISTEN_FOCUS.length) : null;

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: V3) => Math.hypot(...a);
const unit = (a: V3): V3 => {
  const n = len(a) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};
const cross = (a: V3, b: V3): V3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const along = (p: V3, ...parts: [V3, number][]): V3 => {
  const out: V3 = [...p];
  for (const [v, k] of parts) for (let i = 0; i < 3; i += 1) out[i]! += v[i]! * k;
  return out;
};

/** カメラの 前・右・上の 向き。 */
function axes(s: Shot) {
  const f = unit(sub(s.look, s.pos));
  const r = unit(cross(f, [0, 1, 0]));
  return { f, r, u: cross(r, f) };
}

const WIDE = 16 / 9;

/** 聞く 練習の カメラ（もとの アップが その 場面に 無ければ undefined）。 */
export function listenShot(
  focus: string | null,
  shots: Record<string, Shot>,
): (Shot & { fov: number }) | undefined {
  const spot = LISTEN_SPOTS[listenIdOf(focus) ?? ""];
  if (!spot) return undefined;
  const base = typeof spot.base === "string" ? shots[spot.base] : spot.base;
  if (!base) return undefined;
  const fov = base.fov ?? 45;
  const { r, u } = axes(base);
  const half = Math.tan((fov * Math.PI) / 360) * len(sub(base.look, base.pos));
  return {
    pos: base.pos,
    look: along(base.look, [u, -(spot.up ?? 0) * half], [r, (spot.left ?? 0) * half * WIDE]),
    fov,
  };
}

/** 板の 置き場（まん中・左右の 向き・高さ m）。 */
export function listenBoard(
  id: string,
  shots: Record<string, Shot>,
): { pos: V3; yaw: number; height: number } | null {
  const spot = LISTEN_SPOTS[id];
  const shot = listenShot(LISTEN_FOCUS + id, shots);
  if (!spot?.board || !shot) return null;
  const { d, x, y, h } = spot.board;
  const { f, r, u } = axes(shot);
  const half = Math.tan((shot.fov * Math.PI) / 360) * d;
  return {
    pos: along(shot.pos, [f, d], [r, x * half * WIDE], [u, y * half]),
    yaw: Math.atan2(-f[0], -f[2]),
    height: h * half,
  };
}
