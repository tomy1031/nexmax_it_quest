import { BufferAttribute, BufferGeometry, MathUtils } from "three";

// 配布モデルの頂点色（リニアRGB）。線は表情のメッシュに入っているが、目・歯・唇とは別の面。
const CHIN_TRIM = [0.078187, 0.158961, 0.313989] as const;
const MOUTH_RIM = [0.041802, 0.011612, 0.008023] as const;
const FACE_PART = /^(features|eyeballs)_(happy|determined|worried|surprised)$/;
const eyeVariants = new WeakMap<BufferGeometry, BufferGeometry>();
const featureVariants = new WeakMap<BufferGeometry, BufferGeometry>();

function isColor(color: BufferAttribute, i: number, c: readonly [number, number, number]): boolean {
  return (
    Math.abs(color.getX(i) - c[0]) < 0.0015 &&
    Math.abs(color.getY(i) - c[1]) < 0.0015 &&
    Math.abs(color.getZ(i) - c[2]) < 0.0015
  );
}

/** 変えない頂点、法線、バウンディングを共有する。シェーダーや描画を足さない。 */
function sharedGeometry(source: BufferGeometry): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.name = source.name;
  for (const [name, attribute] of Object.entries(source.attributes))
    geometry.setAttribute(name, attribute);
  geometry.setIndex(source.index);
  // この GLB の各表情は1メッシュ1材質。スケールだけで表情を切りかえる。
  geometry.boundingBox = source.boundingBox;
  geometry.boundingSphere = source.boundingSphere;
  return geometry;
}

function softenEyes(source: BufferGeometry, color: BufferAttribute): BufferGeometry {
  const index = source.index!;
  const edges = new Map<number, number>();
  const n = color.count;
  const add = (a: number, b: number) => {
    if (a === b) return;
    const key = Math.min(a, b) * n + Math.max(a, b);
    edges.set(key, (edges.get(key) ?? 0) + 1);
  };
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    const b = index.getX(i + 1);
    const c = index.getX(i + 2);
    add(a, b);
    add(b, c);
    add(c, a);
  }
  const perimeter = new Set<number>();
  for (const [key, count] of edges) {
    if (count !== 1) continue;
    perimeter.add(Math.floor(key / n));
    perimeter.add(key % n);
  }
  const smooth = color.clone();
  for (const i of perimeter) {
    const r = color.getX(i);
    const g = color.getY(i);
    const b = color.getZ(i);
    // 黒目のふちだけ（光の点ではない）。中心の黒と形はそのまま。
    if (Math.max(r, g, b) >= 0.03) continue;
    smooth.setXYZ(
      i,
      MathUtils.lerp(r, 0.43, 0.29),
      MathUtils.lerp(g, 0.45, 0.29),
      MathUtils.lerp(b, 0.49, 0.29),
    );
  }
  const geometry = sharedGeometry(source);
  geometry.setAttribute("color", smooth);
  return geometry;
}

function removePaintedRims(source: BufferGeometry, color: BufferAttribute): BufferGeometry {
  const index = source.index!;
  const rim = new Uint8Array(color.count);
  for (let i = 0; i < color.count; i++)
    rim[i] = isColor(color, i, CHIN_TRIM) ? 1 : isColor(color, i, MOUTH_RIM) ? 2 : 0;

  const keep: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    const b = index.getX(i + 1);
    const c = index.getX(i + 2);
    // 唇や歯に接する面は落とさず、線の色だけからなる面を選ぶ。
    if (rim[a] !== 0 && rim[a] === rim[b] && rim[b] === rim[c]) continue;
    keep.push(a, b, c);
  }
  if (keep.length === index.count) return source;
  const geometry = sharedGeometry(source);
  geometry.setIndex(keep);
  return geometry;
}

/** 元の GLB と通常画質はそのまま。4つの表情ごとに軽量用の顔を一度だけ作る。 */
export function nexmaxLightFace(source: BufferGeometry, name: string): BufferGeometry {
  if (!FACE_PART.test(name)) return source;
  const isEye = name.startsWith("eyeballs_");
  const variants = isEye ? eyeVariants : featureVariants;
  const hit = variants.get(source);
  if (hit) return hit;
  const color = source.getAttribute("color");
  if (
    !source.index ||
    !(color instanceof BufferAttribute) ||
    source.index.count % 3 !== 0 ||
    source.groups.length > 0 ||
    Object.keys(source.morphAttributes).length > 0
  )
    return source;
  const next = isEye ? softenEyes(source, color) : removePaintedRims(source, color);
  variants.set(source, next);
  return next;
}
