import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { block, box, cyl, FLAT, merge, paint } from "@/factory/kit";
import { useSettings } from "@/lib/store";

/**
 * 会社や 病院の 観葉植物（docs/design/29_見た目と操作の手本.md §2「葉が 触った 感じまで 分かる」）。
 * 何本 置いても 1つの 形・1回の 描画。葉は まん中で 少し 折れて、先が たれる。葉の うらも 明るい。
 *
 * - leafy: 大きい 丸い 葉（高さ 1.3m）。palm: 細長い 葉が 広がる（1.45m）。tree: 小さい 木（1.9m）。
 * - planter: 白い 長い 箱に 植えた 緑（はば 1.6m・高さ 0.95m。かべぎわの 仕切り）。
 */
export type GreenKind = "leafy" | "palm" | "tree" | "planter";
type V3 = [number, number, number];
export interface GreenAt {
  p: V3;
  r?: number;
  s?: number;
  /** 書かなければ 並びの 順に leafy と palm を まぜる。 */
  kind?: GreenKind;
  /** 遠くや ガラスの 向こう（葉を へらす）。 */
  far?: boolean;
}

const LEAVES = ["#4fa06a", "#5fb36c", "#79c274", "#94cf7c"] as const;
const POTS = ["#fff4e2", "#f3c9a6", "#cfe6dc", "#ffe0a8"] as const;
const tint = new THREE.Color();

function rng(seed: number): () => number {
  let a = (seed * 7919 + 17) >>> 0;
  return () => (a = (Math.imul(1664525, a) + 1013904223) >>> 0) / 4294967296;
}

interface Leaf {
  at: V3;
  /** 向き・はじめの 上向きの 角度（ラジアン）。 */
  yaw: number;
  up: number;
  len: number;
  wide: number;
  /** 先の たれ方（0 で まっすぐ）。 */
  droop: number;
  color: string;
}

/** 葉を まとめた 形（1まい 三角形 20。うら表の どちらからも 見える）。 */
function leafGeometry(leaves: Leaf[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const cut = [0, 0.32, 0.68, 1];
  const width = [0.1, 1, 0.82, 0];
  for (const l of leaves) {
    const [cy, sy] = [Math.cos(l.yaw), Math.sin(l.yaw)];
    const base = tint.set(l.color).convertSRGBToLinear().clone();
    // まん中の 線（だんだん 下へ たれる）
    const spine: THREE.Vector3[] = [new THREE.Vector3(...l.at)];
    const face: THREE.Vector3[] = [];
    let a = l.up;
    for (let i = 1; i < cut.length; i += 1) {
      const step = (cut[i]! - cut[i - 1]!) * l.len;
      const prev = spine[i - 1]!;
      face.push(new THREE.Vector3(-sy * Math.sin(a), Math.cos(a), -cy * Math.sin(a)));
      spine.push(
        new THREE.Vector3(
          prev.x + sy * Math.cos(a) * step,
          prev.y + Math.sin(a) * step,
          prev.z + cy * Math.cos(a) * step,
        ),
      );
      a -= l.droop;
    }
    face.push(face[face.length - 1]!);
    const side = new THREE.Vector3(cy, 0, -sy);
    const edge = (i: number, s: number) =>
      spine[i]!.clone()
        .addScaledVector(side, (s * width[i]! * l.wide) / 2)
        .addScaledVector(face[i]!, width[i]! * l.wide * 0.14);
    const put = (p: THREE.Vector3, i: number, s: number) => {
      pos.push(p.x, p.y, p.z);
      // 光は 上から すかす: 向きを 少し 上へ 寄せる
      const n = face[i]!.clone()
        .addScaledVector(side, -s * 0.35)
        .add(new THREE.Vector3(0, 0.5, 0))
        .normalize();
      nor.push(n.x, n.y, n.z);
      const k = (s ? 0.94 : 1.16) * (0.86 + cut[i]! * 0.26);
      col.push(Math.min(1, base.r * k), Math.min(1, base.g * k), Math.min(1, base.b * k));
    };
    for (let i = 0; i < cut.length - 1; i += 1)
      for (const s of [-1, 1]) {
        const quad: [THREE.Vector3, number, number][] = [
          [spine[i]!, i, 0],
          [edge(i, s), i, s],
          [edge(i + 1, s), i + 1, s],
          [spine[i + 1]!, i + 1, 0],
        ];
        // 先は はばが 0 なので、三角形 1つで 足りる
        const tris =
          i === cut.length - 2
            ? [
                [0, 1, 3],
                [3, 1, 0],
              ]
            : [
                [0, 1, 2],
                [0, 2, 3],
                [2, 1, 0],
                [3, 2, 0],
              ];
        for (const t of tris) for (const v of t) put(...quad[v]!);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}

/** 丸い 植木鉢（下が 細い）と 土・受け皿。 */
function pot(r: number, h: number, color: string): THREE.BufferGeometry[] {
  return [
    paint(new THREE.CylinderGeometry(r, r * 0.78, h, 16), color).translate(0, h / 2 + 0.02, 0),
    paint(new THREE.TorusGeometry(r, 0.018, 6, 18), color)
      .rotateX(Math.PI / 2)
      .translate(0, h + 0.015, 0),
    cyl(r * 0.92, 0.02, "#7a5842", { pos: [0, h + 0.005, 0], surf: null }, 14),
    cyl(r * 0.98, 0.025, "#c99a6c", { pos: [0, 0.0125, 0], surf: null }, 16),
  ];
}

function stem(from: V3, to: V3, r: number, color: string): THREE.BufferGeometry {
  const a = new THREE.Vector3(...from);
  const d = new THREE.Vector3(...to).sub(a);
  return paint(new THREE.CylinderGeometry(r * 0.7, r, d.length(), 6), color)
    .applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()),
    )
    .translate(...a.addScaledVector(d, 0.5).toArray());
}

/** 1本ぶんの 形（足もとが 0）。 */
function green(kind: GreenKind, seed: number, low: boolean): THREE.BufferGeometry[] {
  const r = rng(seed);
  const leaves: Leaf[] = [];
  const parts: THREE.BufferGeometry[] = [];
  const color = () => LEAVES[Math.floor(r() * LEAVES.length)]!;
  if (kind === "planter") {
    parts.push(
      block(1.6, 0.42, 0.36, "#fff4e2", { surf: null }),
      block(1.62, 0.05, 0.38, "#d3a06c", { pos: [0, 0.4, 0] }),
      box(1.5, 0.02, 0.28, "#7a5842", { pos: [0, 0.45, 0], surf: null }),
    );
    const n = low ? 24 : 46;
    for (let i = 0; i < n; i += 1) {
      const x = -0.72 + (1.44 * (i + 0.5)) / n;
      const z = (r() - 0.5) * 0.2;
      leaves.push({
        at: [x, 0.44, z],
        yaw: r() * 6.3,
        up: 0.95 + r() * 0.45,
        len: 0.34 + r() * 0.24,
        wide: 0.12 + r() * 0.05,
        droop: 0.4 + r() * 0.35,
        color: color(),
      });
    }
  } else if (kind === "palm") {
    parts.push(...pot(0.18, 0.32, POTS[seed % POTS.length]!));
    const n = low ? 12 : 22;
    for (let i = 0; i < n; i += 1) {
      const k = i / (n - 1);
      leaves.push({
        at: [(r() - 0.5) * 0.08, 0.33 + k * 0.42, (r() - 0.5) * 0.08],
        yaw: i * 2.4,
        up: 0.75 + k * 0.62,
        len: 0.62 + r() * 0.16,
        wide: 0.1 + r() * 0.03,
        droop: 0.62 - k * 0.2,
        color: color(),
      });
    }
    for (const s of [-1, 0, 1])
      parts.push(stem([s * 0.03, 0.3, s * 0.02], [s * 0.05, 0.78, -s * 0.03], 0.018, "#8fae62"));
  } else if (kind === "tree") {
    parts.push(...pot(0.22, 0.36, POTS[seed % POTS.length]!));
    parts.push(stem([0, 0.3, 0], [0.03, 1.15, 0.01], 0.032, "#a67c5a"));
    const puffs: V3[] = [
      [0, 1.42, 0],
      [0.27, 1.3, 0.06],
      [-0.24, 1.34, 0.1],
      [0.05, 1.66, -0.04],
      [-0.04, 1.28, -0.24],
      [0.1, 1.36, 0.26],
    ];
    puffs.forEach(([x, y, z], i) => {
      const q = i ? 0.24 : 0.32;
      parts.push(
        paint(new THREE.IcosahedronGeometry(q, i || low ? 1 : 2), LEAVES[i % 3]!, "leaf")
          .scale(1, 0.9, 1)
          .translate(x, y, z),
      );
      for (let j = 0; j < (low ? 0 : 7); j += 1) {
        const a = j * 2.4 + i;
        const e = 0.1 + r() * 0.7;
        leaves.push({
          at: [
            x + Math.sin(a) * Math.cos(e) * q * 0.86,
            y + Math.sin(e) * q * 0.8,
            z + Math.cos(a) * Math.cos(e) * q * 0.86,
          ],
          yaw: a + (r() - 0.5),
          up: e * 0.7,
          len: 0.13 + r() * 0.04,
          wide: 0.07,
          droop: 0.3,
          color: LEAVES[1 + (j % 3)]!,
        });
      }
    });
  } else {
    parts.push(...pot(0.19, 0.32, POTS[(seed + 1) % POTS.length]!));
    // 3本の くきに、下から 上へ 小さく なる 大きい 葉
    const n = low ? 5 : 8;
    for (let k = 0; k < 3; k += 1) {
      const a = k * 2.1 + r();
      const top: V3 = [Math.sin(a) * 0.13, 0.86 + k * 0.13, Math.cos(a) * 0.13];
      parts.push(stem([Math.sin(a) * 0.03, 0.3, Math.cos(a) * 0.03], top, 0.014, "#8a9c58"));
      for (let i = 0; i < n; i += 1) {
        const t = 0.22 + (0.78 * i) / (n - 1);
        leaves.push({
          at: [top[0] * t, 0.32 + (top[1] - 0.32) * t, top[2] * t],
          yaw: a + i * 2.4,
          up: 0.25 + t * 0.75,
          len: 0.4 - t * 0.12 + r() * 0.05,
          wide: 0.2 - t * 0.05,
          droop: 0.42,
          color: color(),
        });
      }
    }
  }
  return [...parts, leafGeometry(leaves)];
}

export function greensGeometry(at: readonly GreenAt[], low = false): THREE.BufferGeometry {
  const parts = at.flatMap(({ p, r = 0, s = 1, kind, far }, i) => {
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...p),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), r),
      new THREE.Vector3(s, s, s),
    );
    return green(kind ?? (i % 2 ? "palm" : "leafy"), i + 1, low || !!far).map((g) =>
      g.applyMatrix4(m),
    );
  });
  const g = merge(parts);
  parts.forEach((q) => q.dispose());
  return g;
}

/** 観葉植物を 置く。at は 部品の 外の 定数か useMemo に する。 */
export function OfficeGreens({ at }: { at: readonly GreenAt[] }) {
  const low = useSettings((s) => s.quality) === "low";
  const geo = useMemo(() => greensGeometry(at, low), [at, low]);
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={FLAT} raycast={() => null} />;
}
