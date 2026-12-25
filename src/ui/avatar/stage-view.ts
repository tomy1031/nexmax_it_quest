/**
 * 着がえの 画面の カメラ・鏡・台の 数字（ここ 1か所だけ）。人の 形や 部屋の 絵が 変わったら、ここを 直す。
 * 長さは、身長 168cm の 人が 立った ときの m（足の うら ＝ 0）。
 */

import { HEAD as HEAD_AT } from "@/three/chibi";
import { JOINT } from "@/three/avatar/form";

/** 人の 体の 高さ。 */
export const BODY = {
  /** 頭の まん中（目の 高さ）。 */
  head: HEAD_AT.y,
  /** 首もと（かた）・こし。 */
  neck: JOINT.shoulder[1],
  hip: JOINT.hip[1],
  /** くつ。 */
  foot: 0.08,
};

/** 足もとの まるい 台（人は この 上に 立つ）。 */
export const STAND = { height: 0.075, radius: 0.47 };

/**
 * 部屋の 絵（public/img/ui/changing-room.webp）。3D の カメラと 同じ 所から 描いて ある
 * （tools/textures/art_editor_room.js の VIEW と そろえる）。
 */
export const ROOM = {
  fov: 24,
  eye: 0.9,
  look: 0.555,
  dist: 4.35,
  /** 絵の 横 ÷ たて と、鏡の まん中が 左から 何割か。 */
  ratio: 1920 / 800,
  center: 0.2375,
  /** 鏡と かべが、人より どれだけ おくか（近づく ときに、人より ゆっくり 大きく なる）。 */
  behind: 0.72,
  /** 鏡の 中の 四角（絵の 左・上・はば・高さ の %）。 */
  glass: { left: 15.4, top: 8, width: 16.7, height: 59 },
};

/** 種類ごとの カメラ。y＝見る 高さ、tall＝画面に 入る 高さ、up＝見おろす 高さ。 */
export interface View {
  y: number;
  tall: number;
  up?: number;
  /** 頭の 上の 物（高い ぼうし・おだんご）が 切れない ように、要る 時だけ 引く。 */
  crown?: true;
}
const FULL: View = {
  y: ROOM.look - STAND.height,
  tall: 2 * ROOM.dist * Math.tan((ROOM.fov * Math.PI) / 360),
  up: ROOM.eye - ROOM.look,
};
const FACE: View = { y: BODY.head - 0.01, tall: 1.06, up: 0.05 };
const HEAD: View = { y: BODY.head - 0.01, tall: 1.4, up: 0.12, crown: true };
/** 上着（首から こしまで）・下の 服（こしから 足まで）。 */
const TOP: View = { y: BODY.neck - 0.1, tall: 1.12, up: 0.12 };
const LOW: View = { y: BODY.hip - 0.08, tall: 0.94, up: 0.22 };
const FOOT: View = { y: BODY.foot + 0.04, tall: 0.72, up: 0.42 };

export const VIEWS = {
  full: FULL,
  face: FACE,
  presets: FULL,
  faceShape: { ...FACE, tall: 1.16 },
  skin: FACE,
  eyes: FACE,
  eyebrow: FACE,
  nose: FACE,
  mouth: FACE,
  cheek: FACE,
  faceMark: FACE,
  beard: FACE,
  // 長い 髪・大きい おだんごも 入る 高さ
  hairStyle: { ...HEAD, y: BODY.head - 0.06, tall: 1.5 },
  hair: { ...HEAD, y: BODY.head - 0.06, tall: 1.5 },
  hairTip: { ...HEAD, y: BODY.head - 0.06, tall: 1.5 },
  outfit: FULL,
  casualStyle: FULL,
  topPattern: FULL,
  topMark: TOP,
  suitStyle: FULL,
  suitNeck: TOP,
  kigurumi: FULL,
  bottomStyle: LOW,
  shoes: FOOT,
  socks: FOOT,
  figure: FULL,
  hat: { ...FACE, tall: 1.1, crown: true },
  glasses: FACE,
  accessory: { ...HEAD, tall: 1.3 },
  neckwear: { ...TOP, y: BODY.neck + 0.06 },
  bag: { y: 0.52, tall: 1.5, up: 0.2 },
} as const satisfies Record<string, View>;
export type ViewId = keyof typeof VIEWS;

/** 全身を 見せる とき（身長の ちがいが 鏡と くらべて 分かる ように、カメラを 動かさない）。 */
export const isFull = (id: ViewId): boolean => VIEWS[id] === FULL;

/** 画面の はばに 入れる 横の 長さ（たて長の 画面で 頭が 切れない ように）。 */
const WIDE = { full: 0.98, near: 0.84, shoes: 0.6 };

/** 足もとの ボタンが かくす 高さ（px。avatar.css の .av-dock）。寄る ときは、その 分だけ 上に 写す。 */
const DOCK = 80;

/**
 * いまの 画面の 大きさと 身長に 合わせた カメラの 位置。
 * top = 頭と 頭の 上の 物の いちばん 高い 所（身長 168cm の とき の m。VIEWS の crown が 使う）。
 */
export function cameraFor(
  id: ViewId,
  heightCm: number,
  screen: { width: number; height: number },
  top = 0,
) {
  const v: View = VIEWS[id];
  const full = isFull(id);
  const k = full ? 1 : heightCm / 168;
  const aspect = screen.width / Math.max(1, screen.height);
  const wide = VIEWS[id] === FOOT ? WIDE.shoes : full ? WIDE.full : WIDE.near;
  const fit = Math.max(v.tall, wide / Math.max(0.2, aspect));
  // 上の はしは そのまま（高い 物が あれば、そこまで）、下の はしを ボタンの 分だけ 下げる
  const above = Math.max(v.y + fit / 2, v.crown ? top + 0.05 : 0);
  const under = full ? 0 : Math.min(0.26, DOCK / Math.max(1, screen.height));
  const tall = (above - (v.y - fit / 2)) * (1 + under / 2) * k;
  const y = above * k - tall / 2 + STAND.height;
  return { y, eye: y + (v.up ?? 0) * k, dist: tall / 2 / Math.tan((ROOM.fov * Math.PI) / 360) };
}

/** カメラの 位置から、部屋の 絵の 大きさと ずれ（px）を 出す。絵は 高さ height px で 置いて ある。 */
export function roomShift(cam: { y: number; eye: number; dist: number }, height: number) {
  const b = ROOM.behind;
  const at = (y: number, eye: number, dist: number) => y - ((eye - y) * b) / dist;
  const scale = (ROOM.dist + b) / (cam.dist + b);
  const px = height / (2 * (ROOM.dist + b) * Math.tan((ROOM.fov * Math.PI) / 360));
  const up = at(cam.y, cam.eye, cam.dist) - at(ROOM.look, ROOM.eye, ROOM.dist);
  // 絵の 上と 下の はしが 画面に 出ない 所で 止める
  const most = ((scale - 1) * height) / 2;
  return { scale, y: Math.max(-most, Math.min(most, up * px * scale)) };
}
