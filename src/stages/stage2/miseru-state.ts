import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import type { MiseruFace } from "@/content/schema";
import { useMiseruStage } from "@/lib/miseru-store";
import { box, fitShot, type Free } from "@/stages/stage2/miseru-camera";
import type { Expression } from "@/three/chibi";
import { usePlay } from "@/stages/play-store";
import { useLayout, type Shot, type V3 } from "@/three/layout";

/** 会議室A で ページを 見せる 所（ステージ id "aoba-miseru"。docs/design/26_ページを見せる.md §4）の 置き場と カメラ。 */

export const MISERU_BOARD_POS: V3 = [-0.9, 1.78, -3.4];
export const MISERU_BOARD_W = 2.9;
export const MISERU_BOARD_H = (MISERU_BOARD_W * 620) / 1000;
/** 山本社長の 席（ホワイトボード側の 左）。顔が 見える ように、体を 少し 手前へ 向ける。 */
export const SHACHO_SEAT = { pos: [-1.0, 0, -1.5] as V3, yaw: 0.8 };
/** 学生が 立つ 所（スクリーンの 右）。 */
export const MISERU_STAND: V3 = [1.95, 0, -2.85];
const HENDY_HEAD: V3 = [1.0, 0.95, -1.5];

const ROOM = { minX: -3.8, maxX: 3.8, minZ: -3.25, maxZ: 3.3, maxY: 2.8 };
/** 頭の はば・高さ（髪まで）。 */
const HEAD_W = 0.72;
export const SCREEN = box(
  [MISERU_BOARD_POS[0], MISERU_BOARD_POS[1], -3.38],
  MISERU_BOARD_W,
  MISERU_BOARD_H,
);
export const SHACHO_HEAD: V3 = [SHACHO_SEAT.pos[0], 0.97, SHACHO_SEAT.pos[2]];

/** 止まった 時の 顔の 写真（スクリーンの 右どなり）。 */
export const PHOTO_AT: V3 = [1.12, 1.98, -3.36];
export const PHOTO_SIZE = 0.96;

/** 聞く 練習の 間（下の 半分に 打つ 画面）: 上に スクリーンと 山本社長。 */
export const MISERU_SHOTS: Record<string, Shot> = {
  "miseru-kiku": { pos: [-0.5, 2.2, 1.7], look: [-0.8, 1.2, -3.4], fov: 54 },
};

/** 💡 の 2段目で 光らせる 3D の 所（HintMarker が targets の 場所に 印を 出す）。 */
export function useHintSpots(spots: Record<string, V3>): void {
  useEffect(() => {
    useLayout.setState((s) => ({ targets: { ...s.targets, ...spots } }));
  }, [spots]);
}

/** セリフの 枠が 下に 出て いる 間の、空いて いる 所（横長の 小さい 画面では 枠が 大きい）。 */
export const lineFree = (w: number, h: number): Free => ({
  left: 0,
  right: 1,
  top: 58 / h,
  bottom: h < 500 ? 0.41 : w < h ? 0.66 : 0.74,
});

export type MiseruView = "kaiwa" | "kao" | "photo";
/**
 * 会議室の カメラ。kaiwa = スクリーンと 山本社長の 顔 ／ kao = 顔に 寄る（はじめの 1回）／
 * photo = 社長が 帰った あと（スクリーン・止まった 時の 顔の 写真・ヘンディさん）。
 */
export function miseruShot(view: MiseruView, aspect: number, free: Free): Shot {
  if (view === "kao")
    return fitShot({
      points: box(SHACHO_HEAD, 1.25, 1.0),
      // 縦長の 画面では 遠くから 写すので、つくえの お茶が 顔に かからない 上から 見る
      yaw: aspect < 1 ? 0.15 : 0.5,
      pitch: aspect < 1 ? -0.35 : -0.12,
      minFov: aspect < 1 ? 56 : 34,
      aspect,
      free,
      room: ROOM,
    });
  const more =
    view === "photo"
      ? [...box(PHOTO_AT, PHOTO_SIZE, PHOTO_SIZE), ...box(HENDY_HEAD, HEAD_W, HEAD_W)]
      : box(SHACHO_HEAD, HEAD_W, HEAD_W);
  return fitShot({
    points: [...SCREEN, ...more],
    yaw: 0,
    pitch: aspect < 1 ? -0.34 : -0.2,
    aspect,
    free,
    room: ROOM,
  });
}

/** 画面の 大きさと パネルの 大きさに 合わせて、アップの カメラ（focus "miseru"）を 置きなおす。 */
export function useMiseruCamera(): void {
  const size = useThree((s) => s.size);
  const open = usePlay((s) => s.panel?.id === "miseru");
  const dock = useMiseruStage((s) => s.free);
  const view = useMiseruStage((s): MiseruView =>
    s.close ? "kao" : s.place === "soto" ? "photo" : "kaiwa",
  );
  useEffect(() => {
    const free = open ? dock : lineFree(size.width, size.height);
    const shot = miseruShot(view, size.width / Math.max(1, size.height), free);
    useLayout.setState((s) => ({ shots: { ...s.shots, miseru: shot } }));
  }, [size.width, size.height, open, dock, view]);
}

/** 顔の 出し方（今の 表情の 部品＋首の かたむき）。なつかしい = にこにこ しながら、上を 見て 首を かしげる。 */
export const FACE: Record<MiseruFace, { expr: Expression; roll: number; pitch: number }> = {
  normal: { expr: "normal", roll: 0, pitch: 0 },
  thinking: { expr: "thinking", roll: 0.16, pitch: 0 },
  happy: { expr: "happy", roll: 0, pitch: 0 },
  surprised: { expr: "surprised", roll: 0, pitch: -0.1 },
  troubled: { expr: "troubled", roll: -0.12, pitch: 0.06 },
  natsukashii: { expr: "happy", roll: 0.14, pitch: -0.2 },
};
