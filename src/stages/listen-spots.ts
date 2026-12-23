import type { Shot, V3 } from "@/three/layout";

/**
 * 聞く 練習（panel "listening-lines"）の 3D の 中の 見せ方（docs/design/16_社長の話.md §11）。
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

export const LISTEN_SPOTS: Record<string, ListenSpot> = {
  "chorei-yotei": { base: "irai-hendy", up: 0.35, left: 0.5, board: BOARD },
  "security-yakusoku": { base: "hendy", up: 0.35, left: 0.5, board: BOARD },
  "eki-chien": {
    base: "led-boards",
    up: 0.1,
    board: { d: 1.8, x: 0.2, y: 0.42, h: 0.54 },
    face: { icon: "📢" },
  },
  "nyukan-rule": {
    base: { pos: [-0.3, 1.7, -2.2], look: [-1.7, 1.2, -6], fov: 50 },
    up: 0.3,
    left: 0.4,
    board: BOARD,
  },
  // 机の むこうから、いすに 座った 奥田さんの 顔を 見る（office30-parts の OKUDA_X・CHAIR_Z）
  "shokudo-tsukaikata": {
    base: { pos: [-3.0, 1.5, -1.0], look: [-2.25, 1.0, 0.78], fov: 48 },
    up: 0.6,
    left: 0.45,
    board: BOARD,
  },
  "kisha-shacho": {
    base: "talk-view",
    up: 0.35,
    board: { ...BOARD, x: 0.12 },
    face: { image: "img/people/matsui-3d.webp" },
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
    face: { image: "img/people/matsui-3d.webp" },
  },
  "kanpai-aisatsu": { base: "seat-back", up: 0.35, left: 0.5, board: BOARD },
  "super-hoso": {
    base: "deli",
    up: 0.3,
    board: { d: 1.2, x: 0.2, y: 0.42, h: 0.6 },
    face: { icon: "📢" },
  },
  "hyakkin-hoso": {
    base: { pos: [0.3, 1.6, 3.2], look: [0, 1.5, -2], fov: 52 },
    up: 0.25,
    board: { d: 1.2, x: 0.16, y: 0.42, h: 0.6 },
    face: { icon: "📢" },
  },
  "inari-guide": {
    base: "torii-big",
    up: 0.1,
    board: { ...BOARD, x: 0.14 },
    face: { icon: "🚩" },
  },
  "isha-setsumei": { base: "doctor", up: 0.35, left: 0.5, board: { ...BOARD, d: 0.85, x: 0.3 } },
  "bosai-hoso": {
    base: "room",
    up: 0.2,
    board: { ...BOARD, x: 0.12 },
    face: { icon: "📢" },
  },
  // 会社の かべの 仕事の 地図の 前に 立つ ヘンディさん（shigoto-parts.tsx の HENDY_AT）
  "ses-shigoto": { base: "shigoto-hendy", up: 0.35, left: 0.5, board: BOARD },
  "houkoku-tehon": {
    base: { pos: [-0.35, 1.45, 0.3], look: [1.05, 0.95, -1.55], fov: 48 },
    up: 0.5,
    left: 0.45,
    board: { ...BOARD, d: 0.8 },
  },
  // となりに ならぶ ヘンディさんと りささん（shigoto-parts.tsx の CHOREI_HOUKOKU_RISA）
  "chorei-houkoku": {
    base: { pos: [-1.5, 1.55, 4.5], look: [-2.15, 0.95, 1.7], fov: 46 },
    up: 0.35,
    left: 0.5,
    board: BOARD,
  },
  "ginko-card": { base: "clerk", up: 0.35, left: 0.5, board: BOARD },
  // 会議室の スクリーンに 出る（カメラも もとの アップの まま）
  "mg-shigoto": { base: "board" },
  "mg-henji": { base: "board" },
  "shacho-compe": { base: "compe-shacho" },
  "shacho-owari": { base: "compe-shacho" },
  // 週末の 町: 案内の 人の 横に、場面の 板が ある
  // 会社の 自分の フロア（はじめての 週末の 花見の さそい）
  "hanami-sasoi": { base: "hendy", up: 0.35, left: 0.5, board: BOARD },
  "nara-shika": { base: "guide" },
  "kobe-kitano": { base: "guide" },
  // 本人限定受取（不在票の ステージ）。国際郵便と 同じ 郵便局の 窓口
  "yubin-honnin": { base: "madoguchi", up: 0.35, left: 0.5, board: BOARD },
  "ems-madoguchi": { base: "madoguchi", up: 0.35, left: 0.5, board: BOARD },
  "taifu-news": {
    base: "taifu-tv",
    up: 0.35,
    left: 0.45,
    board: { d: 0.8, x: 0.34, y: 0.42, h: 0.6 },
    face: { icon: "📺" },
  },
  "shucho-hoso": {
    base: "shanai",
    up: 0.2,
    board: { d: 1, x: 0.14, y: 0.42, h: 0.56 },
    face: { icon: "📢" },
  },
  "hanko-setsumei": { base: "tenshu", up: 0.35, left: 0.5, board: { ...BOARD, d: 1.2 } },
  "heya-setsumei": { base: "staff", up: 0.35, left: 0.5, board: { ...BOARD, d: 1.2 } },
  // ヘンディさんの となりに 立つ りささん（keihi-shots.ts の KEIHI_RISA）
  "keihi-dashikata": {
    base: { pos: [-0.7, 1.5, 4.1], look: [-1.75, 0.95, 1.75], fov: 46 },
    up: 0.35,
    left: 0.5,
    board: BOARD,
  },
  "kenshin-annai": { base: "reception", up: 0.35, left: 0.5, board: BOARD },
  "nenmatsu-setsumei": {
    base: "kurashi-risa",
    up: 0.35,
    left: 0.5,
    // 自分の 頭より 手前に 立てる
    board: { ...BOARD, d: 0.8 },
  },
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
