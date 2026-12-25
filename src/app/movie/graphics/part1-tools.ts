import { EASE, FilmCamera, mix, onScreen } from "@/app/movie/film-time";
import { type Path, type Pt, track } from "@/app/movie/graphics/path";
import type { Tools } from "@/app/movie/graphics/tools";

/** 組1の 共通の 道具（左右に 分けた 画面・3Dの 面の 上の 道）。 */
export type Keys = Parameters<typeof FilmCamera>[0]["keys"];
export type Side = "left" | "right";
export const SIDES: Side[] = ["left", "right"];

/** 左右の どちらか 半分の 中だけに 描く。 */
export function inHalf(g: Tools, side: Side, draw: () => void) {
  const all = [g.ctx, g.light, g.glow];
  for (const c of all) {
    c.save();
    c.beginPath();
    c.rect(side === "left" ? 0 : 800, 0, 800, 900);
    c.clip();
  }
  try {
    draw();
  } finally {
    for (const c of all) c.restore();
  }
}

/** 面の 上の 道 p を、to で 画面の 道に する。 */
export const cast = (p: Path, to: (x: number, y: number) => Pt, n = 72): Path =>
  track(
    Array.from({ length: n + 1 }, (_, i) => {
      const q = p.at(i / n);
      return to(q.x, q.y);
    }),
  );

/* ------------------------------------------------------------------ 1. 部屋（film-shots.tsx の Room と 同じ カメラ） */
const ROOM: Keys = [
  { t: 0, pos: [0.9, 1.45, 3.5], look: [0, 0.86, 0], fov: 37 },
  { t: 2.6, pos: [0.55, 1.3, 3.0], look: [0.03, 0.85, 0], fov: 36 },
  { t: 5.0, pos: [0.3, 1.08, 2.1], look: [0.18, 0.86, 0.2], fov: 36 },
  { t: 6.2, pos: [0.42, 0.82, 1.12], look: [0.42, 0.8, 0.6], fov: 34 },
];
/** つくえの 上（x 左右・z 手前）。 */
export const onDesk =
  (t: number, side: Side) =>
  (x: number, z: number): Pt =>
    onScreen(ROOM, t, [x, 0.592, z], side);
/** 立てた スマホの 画面（まん中が 0,0。5秒から 後）。 */
export const onHeldPhone =
  (t: number, side: Side) =>
  (x: number, y: number): Pt =>
    onScreen(ROOM, t, [0.42 + x, 0.8 + y * 0.9636, 0.676 - y * 0.2675], side);

/* ------------------------------------------------------------------ 2. 電話の 画面（Phone と 同じ カメラ） */
export const PHONE_AT = 6.25;
const PHONE: Keys = [
  { t: 0, pos: [0.25, 0.1, 5.4], look: [0, 0, 0], fov: 34 },
  { t: 1.4, pos: [0, 0, 4.4], look: [0, 0, 0], fov: 34 },
  { t: 6.9, pos: [0, 0.02, 3.7], look: [0, 0, 0], fov: 34 },
  { t: 7.7, pos: [0, 0.0, 0.5], look: [0, 0, -1], fov: 44 },
];
/** 部屋 → 電話の 切りかえ（scripts/film/timeline.mjs の zoom と 同じ 数）。 */
const ZOOM = { lead: 5, frames: 12, box: [236, 116, 376, 744] } as const;
/** 広がる 四角（左上の x・y、幅、高さ、角の 丸み）。始まる 前と 終わった 後は null。 */
export function zoomBox(t: number, side: Side) {
  const u = (t * 24 - (PHONE_AT * 24 - ZOOM.lead) + 1) / (ZOOM.frames + 1);
  if (u <= 0 || u >= 1) return null;
  const k = EASE.move(u);
  const [bx, by, bw, bh] = ZOOM.box;
  const left = side === "left" ? 0 : 800;
  return {
    x: left + bx * (1 - k),
    y: by * (1 - k),
    w: mix(bw, 800, k),
    h: mix(bh, 900, k),
    r: 42 * (1 - k),
  };
}
/** 電話の 板（まん中が 0,0・y は 上）。切りかえの 間は、広がる 四角の 中の 場所に する。 */
export function onPhone(t: number, side: Side) {
  const left = side === "left" ? 0 : 800;
  const box = zoomBox(t, side);
  const s = box ? Math.max(box.w / 800, box.h / 900) : 1;
  const cx = box ? box.x + box.w / 2 : left + 400;
  const cy = box ? box.y + box.h / 2 : 450;
  return (x: number, y: number): Pt => {
    const p = onScreen(PHONE, Math.max(0, t - PHONE_AT), [x, y, 0.02], side);
    return { x: cx + (p.x - left - 400) * s, y: cy + (p.y - 450) * s };
  };
}
