import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * 場面に はる 絵（遠くの 景色・ポスター・商品の 包み・窓の 中 など。docs/design/28_画面の見た目の底上げ.md §8）。
 *
 * - 絵は public/img/tex/art/<名前>.webp。名前と 大きさは docs/codex/材質と景色の絵.md の 表の とおり。
 * - 画像生成の 絵が できるまでは、同じ 名前の 仮の 絵（tools/textures/）で 動く。上書き すれば そのまま 替わる。
 * - 1まいの 絵に いくつも 入れて（ます目）、1回の 描画で 何まいも はる（ArtQuads）。
 * - とどくまでは 出さない（黒い 板が 見えない）。絵が 無い ときは、うしろの 物が そのまま 見える。
 */

const BASE = import.meta.env.BASE_URL;
const textures = new Map<string, THREE.Texture>();
const materials = new Map<string, THREE.Material>();
const waiting = new Map<string, (() => void)[]>();
const ready = new Set<string>();
const loader = new THREE.TextureLoader();

/** 絵を 1回だけ 読む。 */
export function artTexture(name: string): THREE.Texture {
  const hit = textures.get(name);
  if (hit) return hit;
  const tex = loader.load(`${BASE}img/tex/art/${name}.webp`, () => {
    ready.add(name);
    waiting.get(name)?.forEach((f) => f());
    waiting.delete(name);
  });
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textures.set(name, tex);
  return tex;
}

export interface ArtLook {
  /** すける 所を 切りぬく（葉・花・旗など）。 */
  cutout?: boolean;
  /** 光を 受ける（外の 看板や 布）。書かなければ 絵の 色の まま。 */
  lit?: boolean;
  /** うらも 見える。 */
  double?: boolean;
  /** かける 色（夜は 暗く、など）。 */
  tone?: string;
  /** 遠くの かすみを かける。 */
  fog?: boolean;
}

/** 絵を はる 素材。同じ 絵・同じ 見せ方なら 使い回す。 */
export function artMaterial(name: string, look: ArtLook = {}): THREE.Material {
  const key = `${name}|${JSON.stringify(look)}`;
  const hit = materials.get(key);
  if (hit) return hit;
  const o = {
    map: artTexture(name),
    color: look.tone ?? "#ffffff",
    alphaTest: look.cutout ? 0.5 : 0,
    side: look.double ? THREE.DoubleSide : THREE.FrontSide,
    fog: look.fog ?? false,
  };
  const m = look.lit
    ? new THREE.MeshStandardMaterial({ ...o, roughness: 0.8 })
    : new THREE.MeshBasicMaterial({ ...o, toneMapped: false });
  if (!ready.has(name)) {
    m.visible = false;
    waiting.set(name, [...(waiting.get(name) ?? []), () => (m.visible = true)]);
  }
  materials.set(key, m);
  return m;
}

export interface ArtItem {
  /** 絵の まん中。 */
  at: [number, number, number];
  /** 横・たて（m）。 */
  size: [number, number];
  /** y の まわりの 向き（0 で +z を 向く）。 */
  yaw?: number;
  /** x の まわりの 向き（−π/2 で 上を 向く）。 */
  pitch?: number;
  /** ます目の 番号（左上から 右へ 0,1,2…）。 */
  cell?: number;
  /** ますの 中の 使う 所（0〜1。左・上・右・下）。 */
  crop?: [number, number, number, number];
}

/** 絵の 板を まとめて 1つの 形に する。grid は ます目（横の 数・たての 数）。 */
export function artGeometry(
  items: ArtItem[],
  grid: [number, number] = [1, 1],
): THREE.BufferGeometry {
  const [gc, gr] = grid;
  const parts = items.map((it) => {
    const g = new THREE.PlaneGeometry(it.size[0], it.size[1]);
    const cell = it.cell ?? 0;
    const [l, t, r, b] = it.crop ?? [0, 0, 1, 1];
    // となりの ますの 色が にじまない ように、ほんの 少し 内がわを 使う
    const e = gc * gr > 1 ? 0.004 : 0;
    const uv = g.getAttribute("uv") as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i += 1) {
      const u = THREE.MathUtils.lerp(l + e, r - e, uv.getX(i));
      const v = THREE.MathUtils.lerp(t + e, b - e, 1 - uv.getY(i));
      uv.setXY(i, ((cell % gc) + u) / gc, 1 - (Math.floor(cell / gc) + v) / gr);
    }
    g.applyMatrix4(
      new THREE.Matrix4().makeRotationFromEuler(
        new THREE.Euler(it.pitch ?? 0, it.yaw ?? 0, 0, "YXZ"),
      ),
    );
    g.translate(...it.at);
    return g;
  });
  const merged = mergeGeometries(parts, false) ?? new THREE.BufferGeometry();
  parts.forEach((g) => g.dispose());
  return merged;
}

/** 絵の 板を 何まいでも、1回の 描画で はる。items は 部品の 外で 作るか useMemo で とっておく。 */
export function ArtQuads({
  name,
  items,
  grid,
  ...look
}: { name: string; items: ArtItem[]; grid?: [number, number] } & ArtLook) {
  const gc = grid?.[0] ?? 1;
  const gr = grid?.[1] ?? 1;
  const geo = useMemo(() => artGeometry(items, [gc, gr]), [items, gc, gr]);
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={artMaterial(name, look)} raycast={() => null} />;
}

/**
 * まわりを ぐるっと かこむ 遠くの 景色（円い かべの 内がわ）。横に つながる 絵を 使う。
 * from〜to は 角度（度。0 は −z の 正面、90 は 右）。repeat は その 間に 絵を 何回 くり返すか。
 */
export function Panorama({
  name,
  radius,
  height,
  y,
  at = [0, 0],
  from = -180,
  to = 180,
  repeat = 2,
  cutout = true,
  ...look
}: {
  name: string;
  radius: number;
  height: number;
  /** 絵の 下の はしの 高さ。 */
  y: number;
  /** まん中（x・z）。 */
  at?: [number, number];
  from?: number;
  to?: number;
  repeat?: number;
} & ArtLook) {
  const [cx, cz] = at;
  const geo = useMemo(() => {
    const n = Math.max(4, Math.ceil((to - from) / 9));
    const pos: number[] = [];
    const uv: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= n; i += 1) {
      const a = THREE.MathUtils.degToRad(from + ((to - from) * i) / n);
      const x = cx + Math.sin(a) * radius;
      const z = cz - Math.cos(a) * radius;
      pos.push(x, y, z, x, y + height, z);
      uv.push((i / n) * repeat, 0, (i / n) * repeat, 1);
      if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }, [cx, cz, radius, height, y, from, to, repeat]);
  useEffect(() => () => geo.dispose(), [geo]);
  const mat = artMaterial(name, { cutout, ...look });
  artTexture(name).wrapS = THREE.RepeatWrapping;
  return <mesh geometry={geo} material={mat} raycast={() => null} />;
}
