import * as THREE from "three";

/**
 * 足もとの やわらかい かげ（浮いて 見えない ように。tomy さん 2026-12-22）。
 * 1人に 四角 1まい。形・色・絵は みんなで 使い回すので、「かるい」設定でも 出す。
 */
export const footShadowGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

let material: THREE.MeshBasicMaterial | null = null;
export function footShadowMaterial(): THREE.MeshBasicMaterial {
  if (material) return material;
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const r = Math.hypot(x - (size - 1) / 2, y - (size - 1) / 2) / (size / 2);
      const a = 1 - THREE.MathUtils.smoothstep(r, 0.12, 1);
      data.set([46, 32, 40, Math.round(255 * a)], (y * size + x) * 4);
    }
  const map = new THREE.DataTexture(data, size, size);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  material = new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    toneMapped: false,
    // 床・ラグ・道の 白い 線と ちらちら 重ならない
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  return material;
}

/** かげの 大きさ（m。体の 大きさ 1 の とき）と、床からの 高さ。 */
const WIDTH = 0.62;
const DEPTH = 0.46;
export const FOOT_SHADOW_Y = 0.012;

/**
 * かげの 大きさを 決める。0 なら 出さない。
 * 座って いる・寝て いる 人は 足が 床に ついて いない（いす・ふとんの 上）ので 出さない。
 * とんで いる（up）ときは 小さく、階段を 上り下り して いる（climbing）ときは 段から はみ出さない 大きさに する。
 */
export function footShadowSize(o: {
  resting: boolean;
  up: number;
  climbing: boolean;
  scale: number;
}): [number, number] {
  if (o.resting) return [0, 0];
  const k = o.scale * (1 - Math.min(0.45, Math.max(0, o.up) * 3.2)) * (o.climbing ? 0.55 : 1);
  return [WIDTH * k, DEPTH * k];
}
