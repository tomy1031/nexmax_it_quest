import {
  MathUtils,
  SphereGeometry,
  type BufferGeometry,
  Vector3,
  CatmullRomCurve3,
  Float32BufferAttribute,
  Uint16BufferAttribute,
} from "three";
import { faceShapeOf, type AvatarConfig, type FaceShape, type HairStyle } from "@/lib/store";

/** tools/blender/build_avatar.py の R と同じ。髪の付け根はこの半径が基準。 */
export const AVATAR_HEAD_RADIUS = 0.29;

const { smoothstep, lerp } = MathUtils;

/** フードの開口は従来の形に合わせ、着替えれば選択した形に戻す。 */
export function wornFaceShape(cfg: Pick<AvatarConfig, "outfit" | "faceShape">): FaceShape {
  return cfg.outfit === "kigurumi" ? "classic" : faceShapeOf(cfg.faceShape);
}

/** 耳とピアスを同じだけ内に寄せる。 */
export function earScale(shape: FaceShape): number {
  return shape === "oval" ? 0.925 : shape === "softTaper" ? 0.95 : 1;
}

/** 単位球の点を頭の中の点に直す。額・後頭部の上部は全パターンで共通。 */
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
    // 耳の後ろは保ち、頬の側面まで連続して包む。急に絞ると斜めから見た時に溝ができる。
    const wrap = lerp(smoothstep(z, -0.54, 0.3), 1, smoothstep(-y, 0.24, 0.58));
    const side = wrap * (1 - smoothstep(y, 0.18, 0.6));
    const temple = lerp(smoothstep(Math.abs(x), 0.24, 0.95), 1, smoothstep(-y, 0.33, 0.75));
    const cheek = smoothstep(-y, 0.1, 0.76);
    // 卵形では、こめかみを少し絞り、頬骨の下は丸く残す。輪郭全体を縮めない。
    const taper = oval
      ? lerp(0.061, 0.065, cheek) - 0.026 * Math.exp(-(((y + 0.43) / 0.23) ** 2))
      : lerp(0.059, 0.203, cheek);
    px *= 1 - side * taper * temple;
    const tip = chin * smoothstep(z, -0.22, 0.21);
    py += (oval ? 0.003 : 0.023) * tip;
    pz -= (oval ? 0.025 : 0.052) * tip;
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
  if (shape !== "classic") {
    // 立体の縁にごく薄く暖色の陰を乗せる。顔の中央は元の絵の色を変えない。
    const tint = new Float32BufferAttribute(new Float32Array(pos.count * 3), 3);
    for (let i = 0; i < pos.count; i++) {
      const x = Math.abs(pos.getX(i)) / r;
      const y = pos.getY(i) / r;
      const edge = smoothstep(x, 0.53, 0.96);
      const shadow =
        0.085 * edge + 0.13 * smoothstep(-y, 0.56, 0.98) + 0.09 * smoothstep(y, 0.16, 0.5);
      tint.setXYZ(i, 1 - shadow * 0.56, 1 - shadow, 1 - shadow * 1.06);
    }
    g.setAttribute("color", tint);
  }
  g.computeVertexNormals();
  geometries.set(shape, g);
  return g;
}

/** こめかみの髪をほおに沿わせる角度（ラジアン）。髪型で決めるので男女とも同じ仕上がり。 */
const sweepByStyle: Partial<Record<HairStyle, number>> = {
  longwave: 0.141,
  long: 0.11,
  bob: 0.11,
  lob: 0.11,
  wavy: 0.07,
  hime: 0.06,
  halfup: 0.1,
  clipbob: 0.09,
  headband: 0.06,
  model: 0.11,
  side: 0.1,
  center: 0.09,
  pixie: 0.08,
  twoblock: 0.12,
  lowpony: 0.09,
};
// GLB では髪型ごとに、固有のジオメトリと付け根が一組。色や表情には依存しない。
const hairBySource = new WeakMap<BufferGeometry, BufferGeometry>();

/** GLB の房を頭の軸まわりに巻く。分け目・頭頂・後ろ髪は動かさず、元のメッシュと同じ描画数。 */
export function drapeHair(
  source: BufferGeometry,
  offset: Vector3,
  style: HairStyle,
  shape: FaceShape,
): BufferGeometry {
  if (shape === "classic") return source;
  const sweep = sweepByStyle[style];
  if (!sweep) return source;
  const hit = hairBySource.get(source);
  if (hit) return hit;
  const g = source.clone();
  const pos = g.getAttribute("position");
  const r = AVATAR_HEAD_RADIUS;
  for (let i = 0; i < pos.count; i++) {
    const x = (pos.getX(i) + offset.x) / 1.08;
    const y = (pos.getY(i) + offset.y) / r;
    const z = pos.getZ(i) + offset.z;
    const phi = Math.atan2(Math.abs(x), z);
    const side = smoothstep(phi, 0.29, 0.84) * (1 - smoothstep(phi, 1.07, 1.6));
    const lock = side * smoothstep(y, -1.35, -0.33) * (1 - smoothstep(y, 0.1, 0.95));
    if (style === "longwave") {
      const crown =
        (1 - smoothstep(phi, 0.34, 0.81)) *
        smoothstep(y, 0.31, 0.67) *
        (1 - smoothstep(y, 0.7, 1.05));
      pos.setY(i, pos.getY(i) - 0.053 * r * crown);
    }
    if (lock === 0) continue;
    const angle = phi - sweep * lock;
    const radius = Math.hypot(x, z) * (1 + 0.025 * sweep * lock);
    pos.setXYZ(
      i,
      Math.sign(x) * 1.08 * radius * Math.sin(angle) - offset.x,
      pos.getY(i),
      radius * Math.cos(angle) - offset.z,
    );
  }
  if (style === "longwave") frameLongWave(g, offset);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.computeBoundingBox();
  hairBySource.set(source, g);
  return g;
}

/** GPT Image の正面・斜めの案に合わせて、髪の縁を作る。頭の半径を1とした
 * [顔の側の端、上下、前後]。目尻の脇で内に入り、ほおで離れて後ろ髪へ戻る。
 * 元の GLB の縁は上下に長い三角で、頂点を動かすだけだと輪郭に角が出る。
 * 左右の房を同じジオメトリに編み込み、描画回数と色・表情のバリエーションを保つ。
 */
function frameLongWave(g: BufferGeometry, offset: Vector3) {
  const pos = g.getAttribute("position"),
    color = g.getAttribute("color");
  if (!g.index || !color || color.itemSize !== 4) return;
  const points = [
    [0.37, 0.67, 0.68],
    [0.41, 0.492, 0.78],
    [0.51, 0.376, 0.849],
    [0.67, 0.302, 0.785],
    [0.768, 0.214, 0.716],
    [0.806, 0.08, 0.7],
    [0.787, -0.065, 0.706],
    [0.77, -0.195, 0.694],
    [0.805, -0.367, 0.606],
    [0.816, -0.496, 0.498],
    [0.86, -0.73, 0.247],
    [0.84, -0.934, 0.151],
    [0.895, -1.05, 0.02],
  ];
  const path = new CatmullRomCurve3(points.map(([x, y, z]) => new Vector3(x, y, z)));
  const rows = 48,
    cols = 14;
  const count = pos.count + 2 * cols * (rows + 1);
  const p = new Float32BufferAttribute(new Float32Array(count * 3), 3);
  const c = new Uint16BufferAttribute(new Uint16Array(count * 4), 4, true);
  for (let i = 0; i < pos.count; i++) {
    p.setXYZ(i, pos.getX(i), pos.getY(i), pos.getZ(i));
    c.setXYZW(i, color.getX(i), color.getY(i), color.getZ(i), color.getW(i));
  }
  const indices = Array.from(g.index.array);
  const r = AVATAR_HEAD_RADIUS;
  let n = pos.count;
  // 髪の房は断面が細長いだ円。左右で周回方向を逆にして、法線を外へ向ける。
  for (const side of [1, -1]) {
    for (let i = 0; i <= rows; i++) {
      const { x, y, z } = path.getPoint(i / rows);
      const scale = 0.002 + 0.998 * smoothstep(y, -1.05, -0.54) * (1 - smoothstep(y, 0.43, 0.67));
      for (let j = 0; j < cols; j++) {
        const angle = (2 * Math.PI * j * side) / cols;
        const u = (1 + Math.cos(angle)) * 0.5;
        const dx = lerp(0.176, 0.284, smoothstep(y, -0.43, -0.05)) * scale * u;
        const dz = scale * (0.1 * Math.sin(angle) - 0.284 * u);
        p.setXYZ(n, side * r * (x + dx) - offset.x, y * r - offset.y, (z + dz) * r - offset.z);
        const tone = 0.455 + 0.152 * smoothstep(y, -0.42, 0.44) + 0.032 * Math.sin(angle);
        c.setXYZW(n, tone, tone, tone, 1);
        if (i > 0) {
          const k = j === cols - 1 ? n + 1 - cols : n + 1;
          indices.push(n - cols, k - cols, n, n, k - cols, k);
        }
        n++;
      }
    }
  }
  g.setAttribute("position", p);
  g.setAttribute("color", c);
  g.deleteAttribute("normal");
  g.setIndex(indices);
}
