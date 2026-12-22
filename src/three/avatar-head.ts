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
  return SHAPES[shape].wide;
}

/**
 * 顔の 下半分の 形（tomy さん 2026-11-23「おもちのような顔」・2026-12-22「輪郭が 不自然」）。
 * full: 頬の 張り（2 で 球。大きいほど 頬が 下まで ふくらみ、あごが 平らに なる）。
 * long: あごまでの 長さ。wide: 耳の 高さの はば。jaw: あごの 先へ 向かって 細くする 量。
 */
const SHAPES: Record<
  FaceShape,
  { full: number; long: number; wide: number; jaw: number; puff: number }
> = {
  // まるい ほお: おもち。頬が いちばん 張って、あごは 短く 少し 平ら
  classic: { full: 2.45, long: 0.94, wide: 1, jaw: 0, puff: 0.045 },
  // 卵形: 横を 少し しぼって、たてに 長い
  oval: { full: 2.2, long: 1.0, wide: 0.925, jaw: 0.02, puff: 0.012 },
  // 細めの あご: 頬の 丸みは 残して、口の 横から あごへ 細くする
  softTaper: { full: 2.3, long: 0.985, wide: 0.975, jaw: 0.17, puff: 0.03 },
};
/** 正面を 少し 平らに して、斜めから 見た 時に 頬の ふくらみを 出す（2 で 球）。 */
const FRONT = 2.22;

/** 単位球の点を頭の中の点に直す。額の上・後頭部は全パターンで共通（髪が のる所なので 動かさない）。 */
export function shapeHeadPoint(
  x: number,
  y: number,
  z: number,
  shape: FaceShape,
): [number, number, number] {
  const o = SHAPES[shape];
  const ring = Math.hypot(x, z);
  const sin = ring > 1e-6 ? x / ring : 0;
  const cos = ring > 1e-6 ? z / ring : 1;
  const low = Math.max(0, -y);

  // 後頭部: 短い髪でも耳の後ろの肌が突き抜けないよう、えりあしへ細くする
  const lower = smoothstep(low, 0, 1);
  const nape =
    smoothstep(-z, 0.12, 0.5) * smoothstep(low, 0.04, 0.29) * (1 - smoothstep(low, 0.38, 0.78));
  const backX = x * 1.08 * (1 - 0.08 * nape - 0.088 * lower);
  const backY = y * 0.95 * (1 - 0.047 * lower);
  const backZ = z * (1 - 0.08 * nape);

  // 顔の 面: 横から 見た 断面・上から 見た 断面とも、角の 丸い 四角（スーパーだ円）に 近づける
  const flat = 1 - smoothstep(y, 0.02, 0.52);
  const corner = lerp(1, (Math.abs(sin) ** FRONT + Math.abs(cos) ** FRONT) ** (-1 / FRONT), flat);
  // 目の 高さは どの形も 同じに して、その 下から 形を 分ける
  const own = smoothstep(low, 0.08, 0.42);
  const e = lerp(1, 2 / o.full, own);
  const k = ring > 1e-6 ? ring ** (e - 1) * corner : 0;
  // 前後は 横より 角を 立てる: 口の 高さまで 前を まっすぐに おろす（ななめに 下がると、斜めで 口の 絵が ゆがむ）
  const kz = ring > 1e-6 ? ring ** (lerp(e, 0.38, own * smoothstep(cos, 0, 0.6)) - 1) * corner : 0;
  const faceY = low > 0 ? -0.95 * lerp(1, o.long, own) * low ** e : y * 0.95;
  const down = smoothstep(low, 0.08, 0.95);
  // こめかみから 上は もとの はばの まま（髪との すきまを 作らない）
  const wide = lerp(
    1,
    o.wide,
    (1 - smoothstep(y, 0.1, 0.55)) * smoothstep(Math.abs(sin), 0.3, 0.8),
  );
  // 頬の ふくらみ。口の まわりは 平らな ままに する（まん中が へこむと、斜めで 口の 絵が ゆがむ）
  const cheek = smoothstep(Math.abs(sin), 0.28, 0.72) * smoothstep(cos, 0, 0.5);
  const puff = o.puff * own * (1 - smoothstep(low, 0.5, 0.95)) * cheek;
  const faceX = 1.08 * x * k * wide * (1 - o.jaw * down) * (1 + puff);
  const faceZ = z * kz * (1 - 0.35 * o.jaw * down) * (1 + puff);

  // 耳の 後ろで 後頭部へ つなぐ。あごの 先（極）では 向きに よらず 1点に まとめる
  const front = lerp(smoothstep(cos, -0.62, 0.12), 1, smoothstep(low, 0.62, 1));
  return [lerp(backX, faceX, front), lerp(backY, faceY, front), lerp(backZ, faceZ, front)];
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
