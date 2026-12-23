import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import type { MiseruFace } from "@/content/schema";
import { useMiseruStage } from "@/lib/miseru-store";
import { box, fitShot } from "@/stages/stage2/miseru-camera";
import type { Expression } from "@/three/chibi";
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
const SCREEN = box(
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

const setShot = (name: string, shot: Shot) =>
  useLayout.setState((s) => ({ shots: { ...s.shots, [name]: shot } }));

/** 💡 の 2段目で 光らせる 3D の 所（HintMarker が targets の 場所に 印を 出す）。 */
export function useHintSpots(spots: Record<string, V3>): void {
  useEffect(() => {
    useLayout.setState((s) => ({ targets: { ...s.targets, ...spots } }));
  }, [spots]);
}

/** 画面の 大きさと パネルの 大きさに 合わせて、アップの カメラ（focus "miseru"）を 置きなおす。 */
export function useMiseruCamera(): void {
  const size = useThree((s) => s.size);
  const free = useMiseruStage((s) => s.free);
  const close = useMiseruStage((s) => s.close);
  const away = useMiseruStage((s) => s.place === "soto");
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const tall = aspect < 1;
    setShot(
      "miseru",
      close
        ? fitShot({
            points: box(SHACHO_HEAD, 1.25, 1.0),
            yaw: 0.5,
            pitch: -0.12,
            aspect,
            free,
            room: ROOM,
          })
        : fitShot({
            points: away
              ? [
                  ...SCREEN,
                  ...box(PHOTO_AT, PHOTO_SIZE, PHOTO_SIZE),
                  ...box(HENDY_HEAD, 0.72, 0.72),
                ]
              : [...SCREEN, ...box(SHACHO_HEAD, 0.72, 0.72)],
            yaw: 0,
            pitch: tall ? -0.34 : -0.2,
            aspect,
            free,
            room: ROOM,
          }),
    );
  }, [size.width, size.height, free, close, away]);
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
