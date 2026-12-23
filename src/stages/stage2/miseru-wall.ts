import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import { useMiseruStage } from "@/lib/miseru-store";
import { box, fitShot, type Free } from "@/stages/stage2/miseru-camera";
import { useLayout, type Shot, type V3 } from "@/three/layout";

/** 第3章「奥田さんの ページ」（会社の おくの かべ。docs/design/26_ページを見せる.md §4）の 置き場と カメラ。 */

/** 1まいの 板（1つの 所 2:1 と、上の 題の 帯）。 */
export const PANEL_W = 1.62;
export const PANEL_TITLE = 0.15;
export const PANEL_H = PANEL_W / 2 + PANEL_TITLE;
/** 上 = 自分の ページ、下 = 奥田さんの ページ。 */
export const MINE_AT: V3 = [-0.3, 2.13, -4.74];
export const OKUDA_PAGE_AT: V3 = [-0.3, 1.13, -4.74];
/** 奥田さんは、自分の ページの 横に 立つ。 */
export const OKUDA_AT = { pos: [0.98, 0, -4.0] as V3, yaw: -0.25 };

const ROOM = { minX: -3, maxX: 3, minZ: -4.6, maxZ: 4.6, maxY: 2.9 };
export const WALL_POINTS: V3[] = [
  ...box(MINE_AT, PANEL_W, PANEL_H),
  ...box(OKUDA_PAGE_AT, PANEL_W, PANEL_H),
  ...box([OKUDA_AT.pos[0], 0.97, OKUDA_AT.pos[2]], 0.75, 0.75),
];

/** 縦長の 画面では 遠くから 写すので、つくえ・いすの 上から 見おろす（低いと いすの 背で かべが かくれる）。 */
export const wallShot = (aspect: number, free: Free): Shot =>
  fitShot({
    points: WALL_POINTS,
    yaw: 0,
    pitch: aspect < 1 ? -0.5 : -0.05,
    aspect,
    free,
    room: ROOM,
  });

/** 2つの ページと 奥田さんの 顔が、パネルの 空いて いる 所に 入る カメラ（focus "miseru-wall"）。 */
export function useMiseruWallCamera(): void {
  const size = useThree((s) => s.size);
  const free = useMiseruStage((s) => s.free);
  useEffect(() => {
    const shot = wallShot(size.width / Math.max(1, size.height), free);
    useLayout.setState((s) => ({ shots: { ...s.shots, "miseru-wall": shot } }));
  }, [size.width, size.height, free]);
}
