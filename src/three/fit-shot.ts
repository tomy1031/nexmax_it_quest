import type { Shot, V3 } from "@/three/layout";

/**
 * 板の アップ（Shot の fit）を、たてに 長い 画面（スマホ）でも 横が 切れない ように、カメラを 後ろへ 下げる。
 * PC の 画面では 何も 変えない。画面の 向きが 変わっても 合う ように、カメラが 毎回 計算する。
 */
export function fitShot(shot: Shot, aspect: number): Shot {
  if (shot.tall && aspect < 1) return { ...shot, ...shot.tall };
  if (!shot.fit) return shot;
  const { width, drop } = shot.fit;
  const [dx, dy, dz] = [0, 1, 2].map((i) => shot.pos[i]! - shot.look[i]!) as V3;
  const need = (width * 1.06) / (2 * Math.tan(((shot.fov ?? 45) * Math.PI) / 360) * aspect);
  const k = need / Math.hypot(dx, dy, dz);
  if (k <= 1) return shot;
  const y = shot.look[1] - (k - 1) * drop;
  return {
    ...shot,
    look: [shot.look[0], y, shot.look[2]],
    pos: [shot.look[0] + dx * k, y + dy * k, shot.look[2] + dz * k],
  };
}

const half = (fov: number) => Math.tan((fov * Math.PI) / 360);

/**
 * スマホでは セリフ・選択肢が 画面の 下を 大きく かくす。かくれて いない 所の まん中に、見せたい 物が 来る ように、
 * 絵を 上へ ずらす 長さ（px）。カメラの 位置と 向きは 変えない。top: 上の ボタンの 帯、cover: 下から かくれた 高さ。
 */
export function liftBy(height: number, cover: number, top = 48): number {
  return Math.round(Math.min(height * 0.3, Math.max(0, (cover - top) / 2)));
}

/** 横に 見える はばを、この 形（横 0.8: 縦 1）の 画面と 同じ くらいまで 足す。 */
const WIDE_ENOUGH = 0.8;

/**
 * たてに 長い 画面（スマホを 縦に 持つ）では、同じ 画角だと 左右が ほとんど 見えない。
 * 先に 画角を 広げ（most まで。広げすぎると はしが ゆがむ）、足りない 分は カメラを 後ろへ 下げる（far 倍まで）。
 * 横長の 画面では 何も 変えない。
 */
export function tallLens(
  fov: number,
  aspect: number,
  most: number,
  far: number,
): { fov: number; back: number } {
  if (aspect >= WIDE_ENOUGH) return { fov, back: 1 };
  const need = WIDE_ENOUGH / aspect;
  const wide = Math.max(1, Math.min(need, half(most) / half(fov)));
  return {
    fov: (Math.atan(half(fov) * wide) * 360) / Math.PI,
    back: Math.min(far, need / wide),
  };
}
