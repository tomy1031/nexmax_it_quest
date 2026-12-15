import { MathUtils, SphereGeometry } from "three";
import type { FaceShape } from "@/lib/store";

/** tools/blender/build_avatar.py の R と同じ。髪の付け根はこの半径が基準。 */
export const AVATAR_HEAD_RADIUS = 0.29;

const { smoothstep, lerp } = MathUtils;

/** 単位球の点を頭の中の点に直す。額・後頭部は全パターンで共通。 */
export function shapeHeadPoint(
  x: number,
  y: number,
  z: number,
  shape: FaceShape,
): [number, number, number] {
  const lower = smoothstep(-y, 0, 1);
  // 短い髪でも耳の後ろの肌が突き抜けない、本番の後頭部のラインを残す。
  const nape =
    smoothstep(-z, 0.12, 0.5) * smoothstep(-y, -0.04, 0.29) * (1 - smoothstep(-y, 0.38, 0.78));
  let px = x * 1.08 * (1 - 0.08 * nape - 0.088 * lower - 0.046 * smoothstep(-y, 0.52, 1));
  let py = y * 0.95 * (1 - 0.047 * lower) + 0.045 * lower * x * x;
  const jaw = smoothstep(-y, 0.22, 1);
  const chin = jaw * (1 - 0.78 * x * x);
  let pz =
    z * (1 - 0.08 * nape) +
    0.276 * chin +
    0.31 * x * x * smoothstep(z, 0.3, 0.73) * (1 - lower) * (1 - smoothstep(y, 0.06, 0.42));

  if (shape !== "classic") {
    const oval = shape === "oval";
    // 額と耳の付け根には触れず、目の外の側面だけを髪の内側に寄せる。
    const frontSide = smoothstep(z, -0.12, 0.56) * (1 - smoothstep(y, 0.33, 0.57));
    const temple = Math.exp(-(((y + 0.045) / 0.44) ** 2)) * smoothstep(Math.abs(x), 0.39, 0.87);
    const lowerCheek = smoothstep(-y, 0.09, 0.81) * smoothstep(Math.abs(x), 0.22, 0.75);
    px *= 1 - frontSide * ((oval ? 0.158 : 0.124) * temple + (oval ? 0.1 : 0.28) * lowerCheek);
    // 後ろから見た髪の収まりと、あごから首につながる曲率を保つ。
    const tip = chin * smoothstep(z, -0.2, 0.18);
    py += (oval ? -0.012 : 0.037) * tip;
    pz -= (oval ? 0.025 : 0.068) * tip;
  }

  return [px, py, pz];
}

const geometries = new Map<FaceShape, SphereGeometry>();

/** 輪郭ごとに形を一つ共有。目・まゆ・口は同じ正面座標へ投影する。 */
export function avatarHeadGeometry(shape: FaceShape): SphereGeometry {
  const cached = geometries.get(shape);
  if (cached) return cached;
  const r = AVATAR_HEAD_RADIUS;
  const g = new SphereGeometry(r, 64, 40);
  const pos = g.getAttribute("position");
  const uv = g.getAttribute("uv");
  for (let i = 0; i < pos.count; i += 1) {
    const z = pos.getZ(i) / r;
    const [x, y, depth] = shapeHeadPoint(pos.getX(i) / r, pos.getY(i) / r, z, shape);
    pos.setXYZ(i, r * x, r * y, r * depth);
    const front = smoothstep(z, 0.24, 0.68);
    uv.setXY(i, lerp(uv.getX(i), 0.25 + x / 6.18, front), lerp(uv.getY(i), 0.5 + y / 2.93, front));
  }
  g.computeVertexNormals();
  geometries.set(shape, g);
  return g;
}
