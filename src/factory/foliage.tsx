import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { artTexture } from "@/factory/art";
import { FLAT, merge, PASTEL, pastelize } from "@/factory/kit";
import { LOOK_SWAY } from "@/factory/look";
import { surfCode, type SurfaceName } from "@/factory/surface-atlas";
import { sceneSeason, useSceneSeason, type SceneSeason } from "@/lib/season";
import { useSettings } from "@/lib/store";

/**
 * 木・植えこみ・草（docs/design/29_見た目と操作の手本.md §2「木は、もこもこの丸いかたまり」）。
 *
 * 1本 ＝ 皮の 模様の みきと 枝 ＋ 丸い かたまり 数こ（下が こく、上が 明るい）＋ 花や 葉の 切りぬきの 板。
 * 何本 置いても、描く 回数は 2回（みきと かたまりは FLAT・切りぬきは 絵 1まい）。
 * - 絵は public/img/tex/art/boughs.webp（4×4 ます。0〜5 桜・6〜11 丸い 葉・12〜15 杉。うすい 灰色で、色は 頂点が 持つ）。
 * - 季節（src/lib/season.ts）で 花・葉の 色が 変わる。冬は 桜・もみじ・いちょうの 葉が 落ちる。
 * - 画質「かるい」では 板が 半分・かたまりも あらく なる。
 */

export type TreeKind = "sakura" | "round" | "maple" | "ginkgo" | "cedar" | "pine" | "shrub";
type V3 = [number, number, number];

export interface TreeAt {
  kind: TreeKind;
  /** 根もと。 */
  p: V3;
  /**
   * 大きさ（1 で、桜・丸い 木・もみじは 高さ 4.6m・はば 4.2m、いちょうは 高さ 9m、杉は 高さ 9m、松は 高さ 4m）。
   * 桜・いちょう・杉は、前の 部品（street/cherry・street/ginkgo・kyoto/tall-pine）と 同じ 数で 同じ くらいの 大きさに なる。
   */
  s?: number;
  /** 向き。 */
  r?: number;
  /** 植えこみの 大きさ（はば・高さ・おくゆき）。kind が shrub の ときだけ。 */
  size?: V3;
  /** 植えこみに さく 花の 色。 */
  bloom?: string;
  /** 遠くの 木（かたまりを あらく、板を 半分に する）。 */
  far?: boolean;
  /** みきを 出さない（町の 並木など、みきが もう ある とき）。 */
  crownOnly?: boolean;
  /** 冬でも 葉を 落とさない・秋でも 緑の まま（くすの木など）。 */
  evergreen?: boolean;
}

/** 葉の 色（下・まん中・上）。 */
type Tones = readonly [string, string, string];
const GREEN: Tones = ["#4f9166", "#74b562", "#b4da78"];
const DEEP: Tones = ["#3f7d63", "#5c9d62", "#8cbf68"];
const CEDAR: Tones = ["#41846a", "#5da472", "#90c97c"];
const PINE: Tones = ["#3c7a5c", "#5a9d5c", "#93c465"];

const SAKURA: Record<SceneSeason, Tones> = {
  spring: ["#ffc6d8", "#ffdbe6", "#fff4f7"],
  hazakura: ["#7fb65c", "#a9d673", "#d3ec9f"],
  fresh: ["#64ab54", "#92cf66", "#c9ea8c"],
  summer: ["#4f9560", "#70b65c", "#a9d670"],
  autumn: ["#c85a3c", "#ea8645", "#ffbf62"],
  winter: GREEN,
};
const ROUND: Record<SceneSeason, Tones> = {
  spring: ["#5faa62", "#86c867", "#c3e688"],
  hazakura: ["#5faa62", "#86c867", "#c3e688"],
  fresh: ["#5cab5a", "#8acf66", "#c9ea8c"],
  summer: GREEN,
  autumn: ["#6f9a56", "#a5bb5a", "#e6cd6c"],
  winter: ["#4f8a6a", "#76a873", "#aac98a"],
};
const MAPLE: Record<SceneSeason, Tones> = {
  ...SAKURA,
  spring: ["#5faa62", "#86c867", "#c3e688"],
  hazakura: ["#5faa62", "#86c867", "#c3e688"],
  autumn: ["#b83a34", "#e25f3c", "#ffa14f"],
};
const GINKGO: Record<SceneSeason, Tones> = {
  ...ROUND,
  autumn: ["#dd9a2c", "#f7c23e", "#ffe37c"],
};

function tonesOf(t: TreeAt, season: SceneSeason): Tones {
  switch (t.kind) {
    case "sakura":
      return SAKURA[season];
    case "maple":
      return MAPLE[season];
    case "ginkgo":
      return GINKGO[season];
    case "cedar":
      return CEDAR;
    case "pine":
      return PINE;
    case "shrub":
      return t.evergreen === false ? ROUND[season] : GREEN;
    default:
      return t.evergreen ? DEEP : ROUND[season];
  }
}

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const tmp = new THREE.Color();
const linear = (hex: string): V3 => {
  tmp.set(hex).convertSRGBToLinear();
  return [tmp.r, tmp.g, tmp.b];
};
const mix = (a: V3, b: V3, k: number): V3 => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];

/** 形を ためる 入れ物（みき・かたまり）。 */
class Solid {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  surf: number[] = [];

  vert(p: V3, n: V3, c: V3, surf: number): void {
    this.pos.push(p[0], p[1], p[2]);
    this.nor.push(Math.round(n[0] * 127), Math.round(n[1] * 127), Math.round(n[2] * 127));
    this.col.push(c[0], c[1], c[2]);
    this.surf.push(surf);
  }

  /** 点を つないだ 筒（先が 細い みき・枝）。 */
  limb(points: V3[], radii: number[], sides: number, c0: V3, c1: V3): void {
    const code = surfCode("bark");
    const rings = points.map((p, i) => {
      const a = new THREE.Vector3(...points[Math.max(0, i - 1)]!);
      const b = new THREE.Vector3(...points[Math.min(points.length - 1, i + 1)]!);
      const dir = b.sub(a).normalize();
      const u = new THREE.Vector3(1, 0, 0);
      if (Math.abs(dir.x) > 0.9) u.set(0, 0, 1);
      u.cross(dir).normalize();
      const w = dir.clone().cross(u);
      return Array.from({ length: sides + 1 }, (_, k) => {
        const t = (k / sides) * Math.PI * 2;
        const n: V3 = [
          u.x * Math.cos(t) + w.x * Math.sin(t),
          u.y * Math.cos(t) + w.y * Math.sin(t),
          u.z * Math.cos(t) + w.z * Math.sin(t),
        ];
        const r = radii[i]!;
        const at: V3 = [p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r];
        return { at, n, c: mix(c0, c1, i / (points.length - 1)) };
      });
    });
    for (let i = 0; i + 1 < rings.length; i += 1)
      for (let k = 0; k < sides; k += 1) {
        const [a, b, c, d] = [
          rings[i]![k]!,
          rings[i]![k + 1]!,
          rings[i + 1]![k + 1]!,
          rings[i + 1]![k]!,
        ];
        for (const v of [a, b, c, a, c, d]) this.vert(v.at, v.n, v.c, code);
      }
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(this.nor), 3, true));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("surf", new THREE.BufferAttribute(new Uint8Array(this.surf), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    return g;
  }
}

/** 切りぬきの 板を ためる 入れ物。 */
class Cards {
  pos: number[] = [];
  nor: number[] = [];
  col: number[] = [];
  uv: number[] = [];

  /** まん中・横の 向き・たての 向き（どちらも 半分の 長さ）・光を 受ける 向き・上と 下の 色・ます。 */
  add(at: V3, u: THREE.Vector3, v: THREE.Vector3, n: V3, hi: V3, lo: V3, cell: number): void {
    const cx = cell % 4;
    const cy = 3 - Math.floor(cell / 4);
    for (const [a, b] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      this.pos.push(
        at[0] + u.x * a + v.x * b,
        at[1] + u.y * a + v.y * b,
        at[2] + u.z * a + v.z * b,
      );
      this.nor.push(Math.round(n[0] * 127), Math.round(n[1] * 127), Math.round(n[2] * 127));
      const c = b > 0 ? hi : lo;
      this.col.push(c[0], c[1], c[2]);
      this.uv.push((cx + 0.5 + a * 0.49) / 4, (cy + 0.5 + b * 0.49) / 4);
    }
  }

  geometry(): THREE.BufferGeometry | null {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(this.nor), 3, true));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeBoundingSphere();
    return g;
  }
}

/** 玉の もと（向きの 点の 列。3つで 1つの 三角形）。 */
const balls = new Map<number, V3[]>();
function ball(detail: number): V3[] {
  const hit = balls.get(detail);
  if (hit) return hit;
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.getAttribute("position");
  const list = Array.from({ length: p.count }, (_, i): V3 => [p.getX(i), p.getY(i), p.getZ(i)]);
  g.dispose();
  balls.set(detail, list);
  return list;
}

interface Puff {
  at: V3;
  r: V3;
}
interface Look {
  tones: [V3, V3, V3];
  /** 葉の ある 高さ（下・上）。色の 明るさを 決める。 */
  y0: number;
  y1: number;
  cells: [number, number];
  surf: SurfaceName | null;
  /** 1つの かたまりに 付ける 板の 数。 */
  cards: number;
  detail: number;
  /** 板の 大きさ（かたまりの 大きさに かける）。 */
  spread?: number;
  /** 光を 受ける 向きを 上へ 寄せる 量。 */
  up: number;
}

const tone = (l: Look, k: number): V3 =>
  k < 0.5 ? mix(l.tones[0], l.tones[1], k * 2) : mix(l.tones[1], l.tones[2], k * 2 - 1);

/** 丸い かたまりと、その ふちの 板。 */
function puff(s: Solid, c: Cards, p: Puff, l: Look, mid: V3, r: () => number): void {
  const code = surfCode(l.surf);
  // 下の 面も 暗く しずまない ように、光を 受ける 向きを 少し 上へ 寄せる（花や 葉は 光を すかす）
  const lift = (n: V3): V3 => {
    const y = n[1] + l.up;
    const q = Math.hypot(n[0], y, n[2]) || 1;
    return [n[0] / q, y / q, n[2] / q];
  };
  const ph = [r() * 6.3, r() * 6.3, r() * 6.3] as const;
  const gain = 0.92 + r() * 0.16;
  const height = (y: number) => THREE.MathUtils.clamp((y - l.y0) / (l.y1 - l.y0), 0, 1);
  const shadeAt = (n: V3, y: number): V3 => {
    const k = THREE.MathUtils.clamp(0.5 * (n[1] * 0.5 + 0.5) + 0.5 * height(y) + 0.02, 0, 1);
    const q = tone(l, k);
    return [q[0] * gain, q[1] * gain, q[2] * gain];
  };
  for (const n of ball(l.detail)) {
    // 少し でこぼこの 玉（もこもこ）
    const k =
      1 +
      0.07 * Math.sin(n[0] * 4.2 + ph[0]) * Math.cos(n[2] * 3.8 + ph[1]) +
      0.05 * Math.sin(n[1] * 5.1 + ph[2]);
    const at: V3 = [
      p.at[0] + n[0] * p.r[0] * k,
      p.at[1] + n[1] * p.r[1] * k,
      p.at[2] + n[2] * p.r[2] * k,
    ];
    s.vert(at, lift(n), shadeAt(n, at[1]), code);
  }
  const turn = r() * 6.3;
  const size = ((p.r[0] + p.r[2]) / 2) * 0.62 * (l.spread ?? 1);
  let made = 0;
  for (let i = 0; made < l.cards && i < l.cards * 4; i += 1) {
    // 玉の 上に むらなく 並ぶ 向き（うら＝木の 中を 向く 所は とばす）
    const y = 1 - ((i + 0.5) / (l.cards * 1.7)) * 1.75;
    if (y < -0.8) break;
    const a = turn + i * 2.39996;
    const q = Math.sqrt(Math.max(0, 1 - y * y));
    const n: V3 = [Math.cos(a) * q, y, Math.sin(a) * q];
    const out = [p.at[0] - mid[0], p.at[1] - mid[1], p.at[2] - mid[2]] as const;
    if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < -0.32 * Math.hypot(...out)) continue;
    const at: V3 = [
      p.at[0] + n[0] * p.r[0] * 0.95,
      p.at[1] + n[1] * p.r[1] * 0.95,
      p.at[2] + n[2] * p.r[2] * 0.95,
    ];
    const dir = new THREE.Vector3(...n);
    const w = size * (0.82 + r() * 0.42);
    const u = new THREE.Vector3();
    const v = new THREE.Vector3();
    if (made % 5 < 2) {
      // 外へ つき出す 板（ふちが 花や 葉の 形に なる）
      v.copy(dir)
        .lerp(new THREE.Vector3(0, 1, 0), 0.25)
        .normalize();
      u.crossVectors(v, new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5)).normalize();
    } else {
      // 面に そった 板（少し おこす）
      const face = dir
        .clone()
        .add(new THREE.Vector3((r() - 0.5) * 0.9, (r() - 0.35) * 0.7, (r() - 0.5) * 0.9))
        .normalize();
      u.crossVectors(new THREE.Vector3(0, 1, 0), face);
      if (u.lengthSq() < 0.01) u.set(1, 0, 0);
      u.normalize().applyAxisAngle(face, (r() - 0.5) * 0.9);
      v.crossVectors(face, u);
    }
    u.multiplyScalar(w);
    v.multiplyScalar(w);
    const base = shadeAt(n, at[1]);
    c.add(
      at,
      u,
      v,
      lift(n),
      mix(base, l.tones[2], 0.3),
      mix(base, l.tones[0], 0.12),
      l.cells[0] + Math.floor(r() * l.cells[1]),
    );
    made += 1;
  }
}

const BARK: Record<string, [string, string]> = {
  sakura: ["#a07a66", "#a8806c"],
  cedar: ["#a8745a", "#b07e60"],
  pine: ["#8d5f48", "#a87a5c"],
};

/** 木を まとめて 2つの 形に する（みきと かたまり・切りぬきの 板）。 */
export function buildFoliage(
  trees: readonly TreeAt[],
  o: { season?: SceneSeason; low?: boolean; tone?: string } = {},
): { solid: THREE.BufferGeometry; cards: THREE.BufferGeometry | null } {
  const season = o.season ?? sceneSeason();
  const low = o.low ?? useSettings.getState().quality === "low";
  const wash = o.tone ? linear(o.tone) : null;
  const dye = (hex: string): V3 => {
    const c = linear(hex);
    return wash ? [c[0] * wash[0], c[1] * wash[1], c[2] * wash[2]] : c;
  };
  const s = new Solid();
  const c = new Cards();
  for (const t of trees) {
    const k = t.s ?? 1;
    const r = rng(Math.round((t.p[0] + 311) * 71 + (t.p[2] + 207) * 135 + (t.r ?? 0) * 57));
    const rot = t.r ?? r() * 6.3;
    const [cos, sin] = [Math.cos(rot), Math.sin(rot)];
    /** 木の 中の 点（m）→ 場面の 点。 */
    const at = (x: number, y: number, z: number): V3 => [
      t.p[0] + (x * cos + z * sin) * k,
      t.p[1] + y * k,
      t.p[2] + (z * cos - x * sin) * k,
    ];
    const tn = tonesOf(t, season);
    const half = low || t.far;
    const look = (y0: number, y1: number, cards: number, extra: Partial<Look> = {}): Look => ({
      tones: [dye(tn[0]), dye(tn[1]), dye(tn[2])],
      y0: t.p[1] + y0 * k,
      y1: t.p[1] + y1 * k,
      cells: t.kind === "sakura" && season === "spring" ? [0, 6] : [6, 6],
      surf: "leaf",
      cards: half ? Math.ceil(cards / 2) : cards,
      detail: low || t.far ? 1 : 2,
      up: t.kind === "sakura" && season === "spring" ? 1.15 : 0.45,
      ...extra,
    });
    const [b0, b1] = (BARK[t.kind] ?? ["#a37a60", "#b08a6c"]).map(dye) as [V3, V3];
    const sides = half ? 5 : 8;
    const bare =
      season === "winter" &&
      !t.evergreen &&
      ["sakura", "round", "maple", "ginkgo"].includes(t.kind);

    if (t.kind === "shrub") {
      const [w, h, d] = t.size ?? [1.4, 0.8, 0.9];
      const nx = Math.max(1, Math.round(w / Math.max(0.55, h * 0.85)));
      const nz = Math.max(1, Math.round(d / Math.max(0.7, h)));
      const l = look(0, h * 0.95, 5, { spread: 1.05 });
      if (t.bloom) l.cells = [6, 6];
      const mid = at(0, h * 0.3, 0);
      for (let i = 0; i < nx; i += 1)
        for (let j = 0; j < nz; j += 1) {
          const rx = (w / nx) * 0.66;
          const rz = (d / nz) * 0.62;
          const top = h * (0.86 + r() * 0.22);
          const p: Puff = {
            at: at(-w / 2 + (i + 0.5) * (w / nx), top * 0.42, -d / 2 + (j + 0.5) * (d / nz)),
            r: [rx * k, top * 0.58 * k, rz * k],
          };
          // 横長の 植えこみを 回す ときは、丸の はばを ならす
          if (Math.abs(cos) < 0.92) p.r[0] = p.r[2] = Math.max(p.r[0], p.r[2]) * 0.98;
          puff(s, c, p, l, mid, r);
          if (t.bloom && r() < 0.85) {
            const hi = dye(t.bloom);
            const lo: V3 = [hi[0] * 0.8, hi[1] * 0.74, hi[2] * 0.8];
            const a = r() * 6.3;
            for (let q = 0; q < (half ? 1 : 2); q += 1) {
              const e = a + q * 2.4;
              const n: V3 = [Math.cos(e) * 0.55, 0.8, Math.sin(e) * 0.55];
              const g = 0.24 * Math.min(1.2, h + 0.35) * k;
              const f = new THREE.Vector3(...n).normalize();
              const u = new THREE.Vector3(0, 0, 1).cross(f).normalize();
              const v = f.clone().cross(u);
              c.add(
                [p.at[0] + n[0] * p.r[0], p.at[1] + n[1] * p.r[1] * 1.12, p.at[2] + n[2] * p.r[2]],
                u.multiplyScalar(g),
                v.multiplyScalar(g),
                n,
                hi,
                lo,
                Math.floor(r() * 6),
              );
            }
          }
        }
      continue;
    }

    if (t.kind === "cedar") {
      const H = 9;
      s.limb(
        [at(0, -0.1, 0), at(0, 1.2, 0), at(0, H * 0.8, 0)],
        [0.3 * k, 0.2 * k, 0.05 * k],
        sides,
        b0,
        b1,
      );
      const tiers = half ? 5 : 7;
      const l = look(1.2, H, 0);
      const code = surfCode("leaf");
      for (let i = 0; i < tiers; i += 1) {
        const f = i / (tiers - 1);
        const y = 1.1 + f * (H - 2.5);
        const R = (1.75 * (1 - f) ** 0.8 + 0.42) * (0.94 + r() * 0.12);
        const h = 2.05 - f * 0.55;
        const n = half ? 6 : 8;
        // しんの 円すい（すき間から 空が 見えない ように）
        const m = half ? 6 : 9;
        for (let j = 0; j < m; j += 1) {
          const [a0, a1] = [(j / m) * Math.PI * 2, ((j + 1) / m) * Math.PI * 2];
          const top = at(0, y + h, 0);
          const q = (a: number) => at(Math.cos(a) * R * 0.72, y + 0.12, Math.sin(a) * R * 0.72);
          const nn = (a: number): V3 => {
            const [x, z] = [Math.cos(a) * 0.86, Math.sin(a) * 0.86];
            return [x * cos + z * sin, 0.5, z * cos - x * sin];
          };
          const lo = tone(l, 0.12 + f * 0.4);
          const hi = tone(l, 0.4 + f * 0.45);
          s.vert(top, nn((a0 + a1) / 2), hi, code);
          s.vert(q(a1), nn(a1), lo, code);
          s.vert(q(a0), nn(a0), lo, code);
        }
        for (let j = 0; j < n; j += 1) {
          const a = ((j + (i % 2) * 0.5 + r() * 0.22) / n) * Math.PI * 2;
          const wide = ((Math.PI * 2 * R) / n) * 0.92 * k;
          const top = at(Math.cos(a) * 0.1, y + h, Math.sin(a) * 0.1);
          const low1 = at(Math.cos(a) * R * 1.1, y - 0.18, Math.sin(a) * R * 1.1);
          const v = new THREE.Vector3(
            top[0] - low1[0],
            top[1] - low1[1],
            top[2] - low1[2],
          ).multiplyScalar(0.5);
          const dir = new THREE.Vector3(low1[0] - t.p[0], 0, low1[2] - t.p[2]).normalize();
          const u = new THREE.Vector3(0, 1, 0).cross(dir).normalize().multiplyScalar(wide);
          const g = 0.92 + r() * 0.16;
          const lit = (x: number): V3 => tone(l, x).map((e) => e * g) as V3;
          c.add(
            [(top[0] + low1[0]) / 2, (top[1] + low1[1]) / 2, (top[2] + low1[2]) / 2],
            u,
            v,
            [dir.x * 0.8, 0.6, dir.z * 0.8],
            lit(0.55 + f * 0.4),
            lit(0.3 + f * 0.4),
            12 + Math.floor(r() * 4),
          );
        }
      }
      continue;
    }

    if (t.kind === "pine") {
      // 松: まがった みきに、平たい 葉の だん
      const bend = r() < 0.5 ? 1 : -1;
      const pts: V3[] = [
        at(0, -0.1, 0),
        at(0.28 * bend, 1.0, 0.05),
        at(-0.12 * bend, 2.1, -0.05),
        at(0.22 * bend, 3.2, 0),
      ];
      s.limb(
        pts,
        [0.2, 0.15, 0.11, 0.05].map((e) => e * k),
        sides,
        b0,
        b1,
      );
      const l = look(1.2, 4, 7, { spread: 1.1 });
      const mid = at(0, 2.2, 0);
      for (const [x, y, z, w] of [
        [0.95 * bend, 1.75, 0.3, 0.85],
        [-0.95 * bend, 2.2, -0.25, 0.95],
        [0.55 * bend, 2.75, -0.5, 0.8],
        [-0.35 * bend, 3.05, 0.45, 0.72],
        [0.2 * bend, 3.6, 0, 0.8],
      ] as const) {
        s.limb(
          [at(0.05 * bend, y - 0.45, 0), at(x * 0.8, y - 0.1, z * 0.8)],
          [0.07 * k, 0.03 * k],
          5,
          b0,
          b1,
        );
        puff(s, c, { at: at(x, y, z), r: [w * k, w * 0.42 * k, w * 0.9 * k] }, l, mid, r);
      }
      continue;
    }

    if (t.kind === "ginkgo") {
      const l = look(2.6, 9, 9);
      if (!t.crownOnly)
        s.limb(
          [at(0, -0.1, 0), at(0.06, 1.6, 0), at(0, 4.6, 0), at(0, 7.4, 0)],
          [0.26, 0.19, 0.13, 0.05].map((e) => e * k),
          sides,
          b0,
          b1,
        );
      if (bare || !t.crownOnly)
        for (let i = 0; i < 6; i += 1) {
          const a = i * 2.4;
          const y = 2.6 + i * 0.75;
          s.limb(
            [at(0, y, 0), at(Math.cos(a) * 1.0, y + 0.9, Math.sin(a) * 1.0)],
            [0.08 * k, 0.025 * k],
            5,
            b0,
            b1,
          );
        }
      if (bare) continue;
      const mid = at(0, 5.4, 0);
      for (let i = 0; i < 9; i += 1) {
        const f = i / 8;
        const a = i * 2.4;
        const R = i === 8 ? 0 : 1.15 * Math.sin(Math.PI * (0.22 + f * 0.62)) + 0.1;
        const w = 1.55 - f * 0.62;
        puff(
          s,
          c,
          {
            at: at(Math.cos(a) * R, 3.6 + f * 4.7, Math.sin(a) * R),
            r: [w * k, w * 0.92 * k, w * k],
          },
          l,
          mid,
          r,
        );
      }
      continue;
    }

    // 桜・丸い 木・もみじ: 低い 所で 分かれる みきと、かさの 形の 葉
    const sakura = t.kind === "sakura";
    const n = half ? 5 : 6;
    const fork = at(0.06, sakura ? 1.4 : 1.35, 0.03);
    if (!t.crownOnly)
      s.limb(
        [at(0, -0.12, 0), at(0.02, 0.22, 0), at(0.1, 0.75, 0.02), fork],
        (sakura ? [0.34, 0.23, 0.18, 0.17] : [0.27, 0.19, 0.15, 0.14]).map((e) => e * k),
        sides,
        b0,
        b1,
      );
    const l = look(1.9, 4.7, sakura ? 12 : 9);
    // 葉桜: 若葉の 上に、のこった 花の ふさを ちらす（葉と 花の 色を まぜると にごる）
    const petals =
      sakura && season === "hazakura" ? (SAKURA.spring.map(dye) as [V3, V3, V3]) : null;
    const mid = at(0, 2.9, 0);
    const spots: { x: number; y: number; z: number; w: number }[] = [];
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.5;
      const R = (sakura ? 1.28 : 1.08) * (0.88 + r() * 0.24);
      spots.push({
        x: Math.cos(a) * R,
        y: (sakura ? 2.95 : 2.6) + (i % 2) * 0.32 + r() * 0.16,
        z: Math.sin(a) * R,
        w: (sakura ? 0.92 : 0.95) * (0.9 + r() * 0.24),
      });
    }
    if (!t.crownOnly)
      spots.forEach((q, i) => {
        if (half && i % 2) return;
        const e = at(q.x * 0.5, 2.05 + r() * 0.15, q.z * 0.5);
        const tip = bare ? at(q.x * 1.12, q.y + 0.35, q.z * 1.12) : at(q.x * 0.92, q.y, q.z * 0.92);
        s.limb(
          [fork, e, tip],
          [0.12, 0.08, 0.025].map((v) => v * k),
          half ? 4 : 6,
          b0,
          b1,
        );
        if (!bare) return;
        // 冬の 細い 枝
        for (let j = 0; j < 4; j += 1) {
          const a = r() * 6.3;
          const f = 0.35 + j * 0.2;
          const from: V3 = [
            e[0] + (tip[0] - e[0]) * f,
            e[1] + (tip[1] - e[1]) * f,
            e[2] + (tip[2] - e[2]) * f,
          ];
          const g = 0.55 * k;
          s.limb(
            [from, [from[0] + Math.cos(a) * g * 0.7, from[1] + g, from[2] + Math.sin(a) * g * 0.7]],
            [0.032 * k, 0.01 * k],
            4,
            b0,
            b1,
          );
        }
      });
    if (bare) continue;
    // 上の かたまり
    spots.push(
      { x: 0.35, y: sakura ? 3.7 : 3.45, z: -0.3, w: 1.02 },
      { x: -0.45, y: sakura ? 3.65 : 3.4, z: 0.38, w: 0.95 },
      { x: 0, y: 3.95, z: 0, w: 0.85 },
    );
    if (half) spots.splice(n + 1, 1);
    spots.forEach((q) => {
      const w = q.w * k;
      const o = at(q.x, q.y, q.z);
      puff(s, c, { at: o, r: [w, w * 0.8, w] }, l, mid, r);
      if (!petals) return;
      const turn = r() * 6.3;
      for (let j = 0; j < (half ? 3 : 6); j += 1) {
        const [a, y] = [turn + j * 2.39996, 0.85 - j * (half ? 0.42 : 0.21)];
        const e = Math.sqrt(1 - y * y);
        const f = new THREE.Vector3(Math.cos(a) * e, y, Math.sin(a) * e);
        const g = w * (0.27 + r() * 0.12);
        const u = new THREE.Vector3(0, 1, 0).cross(f).normalize();
        const v = f.clone().cross(u);
        c.add(
          [o[0] + f.x * w * 1.06, o[1] + f.y * w * 0.88, o[2] + f.z * w * 1.06],
          u.multiplyScalar(g),
          v.multiplyScalar(g),
          [f.x * 0.6, 0.8, f.z * 0.6],
          petals[2],
          petals[0],
          Math.floor(r() * 6),
        );
      }
    });
  }
  return { solid: s.geometry(), cards: c.geometry() };
}

/** 切りぬきの 素材（光は かたまりと 同じ 向きで 受ける）。絵が とどくまでは 何も 出ない。 */
let boughs: THREE.MeshStandardMaterial | null = null;
export function boughMaterial(): THREE.MeshStandardMaterial {
  if (boughs) return boughs;
  const m = pastelize(
    new THREE.MeshStandardMaterial({
      map: artTexture("boughs"),
      vertexColors: true,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.9,
    }),
    PASTEL,
  );
  const before = m.onBeforeCompile.bind(m);
  m.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    // 風で ゆれる（かたまりと 同じ 式なので、いっしょに 動く）
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", `${LOOK_SWAY}\nvoid main() {`)
      .replace(
        "#include <project_vertex>",
        "transformed += lookSway(transformed);\n  #include <project_vertex>",
      );
    // うらから 見ても、かたまりの 外の 向きで 光を 受ける
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      "vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;",
    );
  };
  const key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => `${key}|bough2`;
  boughs = m;
  return m;
}

/** 木を 何本でも（描く 回数は 2回）。trees は 部品の 外で 作るか useMemo で とっておく。 */
export function Foliage({
  trees,
  tone: wash,
  extra,
}: {
  trees: readonly TreeAt[];
  /** 全体に かける 色（夕方・夜は 暗く）。 */
  tone?: string;
  /** いっしょに 1回で 描く、ほかの 動かない 形（FLAT の 物）。 */
  extra?: THREE.BufferGeometry;
}) {
  const season = useSceneSeason();
  const low = useSettings((st) => st.quality === "low");
  const { solid, cards } = useMemo(() => {
    const g = buildFoliage(trees, { season, low, tone: wash });
    if (!extra) return g;
    const all = merge([g.solid, extra]);
    g.solid.dispose();
    return { solid: all, cards: g.cards };
  }, [trees, season, low, wash, extra]);
  useEffect(
    () => () => {
      solid.dispose();
      cards?.dispose();
    },
    [solid, cards],
  );
  return (
    <>
      <mesh geometry={solid} material={FLAT} raycast={() => null} />
      {cards && <mesh geometry={cards} material={boughMaterial()} raycast={() => null} />}
    </>
  );
}

/** 草の 束（細い 葉を 5まい 立てる）。FLAT で 描く 形に 足して 使う。 */
export function grassTufts(
  spots: readonly { x: number; z: number; y?: number; s?: number }[],
  colors: readonly string[] = ["#7fbf5a", "#9ad16b", "#6aae58"],
): THREE.BufferGeometry {
  const s = new Solid();
  spots.forEach(({ x, z, y = 0, s: k = 1 }, i) => {
    const r = rng(i * 31 + 5);
    const c1 = linear(colors[i % colors.length]!);
    const c0: V3 = [c1[0] * 0.62, c1[1] * 0.7, c1[2] * 0.66];
    for (let j = 0; j < 5; j += 1) {
      const a = j * 1.26 + r();
      const h = (0.13 + r() * 0.12) * k;
      const lean = (0.05 + r() * 0.07) * k;
      const w = 0.02 * k;
      const [dx, dz] = [Math.cos(a), Math.sin(a)];
      const o: V3 = [x + dx * 0.03 * k, y, z + dz * 0.03 * k];
      const tip: V3 = [o[0] + dx * lean, y + h, o[2] + dz * lean];
      const l: V3 = [o[0] - dz * w, y, o[2] + dx * w];
      const q: V3 = [o[0] + dz * w, y, o[2] - dx * w];
      const n: V3 = [0, 1, 0];
      for (const tri of [
        [l, q, tip],
        [q, l, tip],
      ] as const) {
        s.vert(tri[0], n, c0, 0);
        s.vert(tri[1], n, c0, 0);
        s.vert(tri[2], n, c1, 0);
      }
    }
  });
  return s.geometry();
}
