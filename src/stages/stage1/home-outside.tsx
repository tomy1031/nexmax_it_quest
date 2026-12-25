import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { artMaterial } from "@/factory/art";
import { Foliage, type TreeAt } from "@/factory/foliage";
import { box, cyl, merge, paint, shade, type PartOpts } from "@/factory/kit";
import { SkyDome } from "@/factory/props";
import { TownBackdrop } from "@/factory/town-backdrop";
import { useSettings } from "@/lib/store";

/**
 * 上から 見る 部屋（自分の 家・部屋さがし）の 外。3階より 少し 高い 所から、まわりの 庭と 屋根が 下に 見える。
 * 地面（道・歩道・庭・畑・石だたみ）は 絵 1まい（tex/art/town-ground。72m 四方・まん中が 自分の 部屋）、
 * 家と 車は 1つの 形、木は foliage.tsx。部屋より 目立たない ように、色は 淡く する。
 */
const DOWN = -15;
const SIZE = 72;

/** 絵の 庭に 合わせた 家 [x, z, はば, おくゆき, 色の 番号]。 */
const HOUSES: [number, number, number, number, number][] = [
  [-32, -31.6, 5, 4.4, 0],
  [-23.4, -31.4, 5.6, 4.4, 1],
  [-14.8, -31.6, 5, 4.2, 2],
  [-6.4, -31.4, 5.4, 4.4, 3],
  [1.7, -31.6, 5, 4.2, 4],
  [21, -31.4, 5.6, 4.4, 5],
  [29.8, -31.6, 5, 4.2, 0],
  [-31.6, -22.6, 5.2, 4.4, 3],
  [-23, -22.6, 5.4, 4.2, 5],
  [-13.8, -22.4, 6, 4.6, 0],
  [-4, -22.6, 6, 4.4, 2],
  [4.6, -22.4, 4.6, 4.2, 1],
  [21.2, -22.6, 5.8, 4.4, 4],
  [30.6, -22.4, 5.6, 4.4, 3],
  [-32, -13.8, 5, 4, 4],
  [-23.6, -13.6, 5, 4.2, 2],
  [-15.6, -13.8, 5, 4, 1],
  [-7, -13.6, 5.4, 4.2, 5],
  [1.6, -13.8, 5.2, 4, 3],
  [21.4, -13.6, 6, 4.2, 1],
  [30.8, -13.8, 5.4, 4, 0],
  [-24, -5.2, 5, 4.2, 0],
  [-15.8, -5.2, 5.2, 4, 3],
  [20.4, -5.2, 5, 4.2, 5],
  [28.8, -5.2, 5.6, 4.2, 2],
  [-22.8, 3.4, 5.8, 4.4, 4],
  [-14, 3.4, 5, 4.2, 1],
  [21.4, 3.4, 5.8, 4.4, 0],
  [30.8, 3.4, 5.6, 4.4, 3],
];
const WALLS = ["#fff6e6", "#fbeede", "#f6f3ea", "#fdf0e4", "#eff3ee", "#fff2dc"];
const ROOFS = ["#8fa9c4", "#d99a80", "#9db39a", "#a9a3b8", "#c98f7c", "#87a8b2"];

/** 角を 丸く しない 板（上から 小さく 見える だけなので 軽く する）。 */
const slab = (w: number, h: number, d: number, c: string, o: PartOpts) =>
  box(w, h, d, c, { round: 0, ...o });

/** 家 1けん（切り妻の 屋根・2階の 窓・玄関の ひさし・物干しの ベランダ）。 */
function house([x, z, w, d, k]: (typeof HOUSES)[number], night: boolean): THREE.BufferGeometry[] {
  const c = (hex: string) => (night ? shade(hex, 0.62) : hex);
  const h = 4.6;
  const wall = c(WALLS[k]!);
  const roof = c(ROOFS[k]!);
  const lit = night ? "#ffdf9c" : "#a5cde0";
  const along = k % 2 === 0;
  // 屋根: 長い 方に そって 2まいの 板
  const span = (along ? d : w) / 2 + 0.5;
  const len = (along ? w : d) + 1;
  const tilt = 0.52;
  const slope = span / Math.cos(tilt) + 0.1;
  const rise = Math.tan(tilt) * span;
  const p = [slab(w, h, d, wall, { pos: [0, h / 2, 0], surf: "stucco" })];
  for (const s of [-1, 1]) {
    p.push(
      along
        ? slab(len, 0.2, slope, roof, {
            pos: [0, h + rise / 2 - 0.12, (s * span) / 2],
            rot: [s * tilt, 0, 0],
            surf: "kawara",
          })
        : slab(slope, 0.2, len, roof, {
            pos: [(s * span) / 2, h + rise / 2 - 0.12, 0],
            rot: [0, 0, -s * tilt],
            surf: "kawara",
          }),
    );
  }
  // むねの 瓦と、妻の 三角の かべ
  p.push(
    slab(along ? len : 0.34, 0.24, along ? 0.34 : len, shade(roof, 0.88), {
      pos: [0, h + rise, 0],
      surf: null,
    }),
  );
  for (const s of [-1, 1])
    p.push(
      paint(new THREE.CylinderGeometry(0.02, span - 0.5, rise - 0.3, 4, 1), wall, null)
        .rotateY(Math.PI / 4)
        .scale(along ? 0.1 : 1.41, 1, along ? 1.41 : 0.1)
        .translate(
          along ? (s * w) / 2 - s * 0.12 : 0,
          h + rise / 2 - 0.15,
          along ? 0 : (s * d) / 2 - s * 0.12,
        ),
    );
  for (const s of [-1, 1])
    p.push(
      slab(1.1, 1.1, 0.08, "#fffdf6", { pos: [s * w * 0.24, 3.3, d / 2 + 0.02] }),
      slab(0.9, 0.9, 0.1, lit, { pos: [s * w * 0.24, 3.3, d / 2 + 0.03] }),
      slab(0.08, 1.0, 1.2, lit, { pos: [(s * w) / 2, 3.2, 0] }),
    );
  p.push(
    slab(w * 0.52, 0.14, 1.1, roof, { pos: [w * 0.18, 2.5, d / 2 + 0.5], surf: "kawara" }),
    slab(0.95, 2.0, 0.1, c("#c08a62"), { pos: [w * 0.24, 1.0, d / 2 + 0.03] }),
    slab(w * 0.4, 0.7, 0.1, c("#fdf8ee"), { pos: [-w * 0.24, 2.4, d / 2 + 0.8] }),
    slab(w * 0.4, 0.1, 0.9, c("#e8dcc8"), { pos: [-w * 0.24, 2.05, d / 2 + 0.42] }),
  );
  if (k % 3 === 0)
    p.push(
      slab(along ? 1.9 : 1.1, 0.08, along ? 1.1 : 1.9, c("#6d8fc4"), {
        pos: along ? [w * 0.1, h + rise / 2 + 0.05, span / 2] : [span / 2, h + rise / 2 + 0.05, 0],
        rot: along ? [tilt, 0, 0] : [0, 0, -tilt],
        surf: null,
      }),
    );
  return p.map((g) => g.translate(x, 0, z));
}

/** 丸い 小さい 車。 */
function car(x: number, z: number, turn: boolean, color: string, night: boolean) {
  const c = (hex: string) => (night ? shade(hex, 0.66) : hex);
  const p = [
    box(1.6, 0.72, 3.2, c(color), { pos: [0, 0.62, 0], round: 0.28, surf: null }),
    box(1.44, 0.7, 1.9, c("#eaf4f8"), { pos: [0, 1.18, 0.1], round: 0.26, surf: null }),
    box(1.36, 0.12, 1.7, c(color), { pos: [0, 1.52, 0.1], round: 0.05, surf: null }),
    ...[-1, 1].flatMap((s) =>
      [-1, 1].map((e) =>
        cyl(0.3, 0.22, c("#4c5262"), {
          pos: [s * 0.74, 0.32, e * 0.98],
          rot: [0, 0, Math.PI / 2],
        }),
      ),
    ),
  ];
  return p.map((g) => (turn ? g.rotateY(Math.PI / 2) : g).translate(x, 0, z));
}

/** 庭の 木（家の わき・通りの 角）。 */
const TREES: TreeAt[] = (
  [
    ["sakura", -9.4, -19.6, 0.95],
    ["round", 7, -20, 0.8],
    ["sakura", 7.4, -11.4, 0.95],
    ["round", -2.4, -11, 0.75],
    ["sakura", -11.4, -11.6, 0.9],
    ["round", 18, -11, 0.8],
    ["sakura", 26.6, -11.2, 0.9],
    ["round", 17.8, -2.6, 0.75],
    ["round", -10, 5.6, 0.8],
    ["round", 18, 6, 0.8],
  ] as const
).map(([kind, x, z, s], i) => ({ kind, p: [x, 0, z], s, r: i * 1.3, far: true }));

export function HomeOutside({ night = false, rain = false }: { night?: boolean; rain?: boolean }) {
  const low = useSettings((s) => s.quality) === "low";
  const yard = useMemo(
    () =>
      merge([
        ...HOUSES.flatMap((h) => house(h, night)),
        ...car(14.1, -12.6, false, "#f2a08e", night),
        ...car(11.9, -20.4, false, "#fbf7ee", night),
        ...car(14.1, -26, false, "#8fc3e0", night),
        ...car(-16, 13.1, true, "#f7d27e", night),
        ...car(22.4, 10.9, true, "#a8d6b4", night),
      ]),
    [night],
  );
  useEffect(() => () => yard.dispose(), [yard]);
  const ground = useMemo(() => new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2), []);
  useEffect(() => () => ground.dispose(), [ground]);
  const trees = useMemo(() => (low ? TREES.filter((_, i) => i % 2 === 0) : TREES), [low]);
  return (
    <>
      <group position={[0, DOWN, 0]} userData={{ noShadow: true }}>
        <mesh
          geometry={ground}
          material={artMaterial("town-ground", {
            tone: night ? "#6474ac" : rain ? "#c9d3da" : "#ffffff",
          })}
          position={[0, 0.02, 0]}
          raycast={() => null}
        />
        <Foliage trees={trees} extra={yard} tone={night ? "#7f8cc4" : undefined} />
      </group>
      {night ? (
        <SkyDome top="#27336a" bottom="#5c6cab" />
      ) : rain ? (
        <SkyDome top="#a7b4c2" bottom="#e2e7ec" />
      ) : (
        <SkyDome />
      )}
      <TownBackdrop
        y={DOWN}
        near={39}
        far={72}
        haze={night ? "#4f5f9a" : rain ? "#d3dbe1" : "#eaf5f6"}
        mist={0.22}
        ground={night ? "#56659c" : "#b9d793"}
        night={night}
        seed={21}
      />
    </>
  );
}
