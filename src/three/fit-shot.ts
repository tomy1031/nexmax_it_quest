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
