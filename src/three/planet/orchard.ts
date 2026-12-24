import * as T from "three";
import { Craft, earth, frame, rad, random, type Point, type Site } from "./craft";
import { districtCount, isClear, river, sites, type Shadow } from "./quays";
import { kofunForest, kofunTrees } from "./poles";
import { LIBRARY_SITE } from "./planet-layout";
import type { Season } from "@/lib/season";

/** Sapling atlas. A cell is one bough, not a billboard of a whole tree.
 * Broken leaf contours, flowers, old wood and fresh growth need to read on
 * 35px crowns as well as in the transition close-up. No downloaded textures. */
function boughs(season: Season) {
  const sheet = document.createElement("canvas");
  sheet.width = sheet.height = 512;
  const ctx = sheet.getContext("2d")!;
  const rng = random(64587);
  const spring = season === "spring";
  const palettes: Record<Season, string[]> = {
    spring: ["#a73261", "#e65485", "#ff8cb2", "#ffc4d6", "#fff2f1"],
    summer: ["#295635", "#45883a", "#6cb139", "#96d553", "#d1f278"],
    autumn: ["#9b251e", "#e44917", "#ff8120", "#ffae22", "#ffdc76"],
    winter: ["#6c7e95", "#9eb5c1", "#cae5e8", "#e5fcff", "#fffffe"],
  };
  const green = ["#23482e", "#397322", "#7eb331", "#acdb35", "#daf877"];
  const cedar = ["#134336", "#1c6745", "#379345", "#75c43f", "#b0da63"];
  const bloom = (x: number, y: number, r: number, c: string, q = 1, angle = 0) => {
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * q, angle, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
  };
  for (let cell = 0; cell < 16; cell++) {
    const sakura = cell < 6;
    const p = sakura ? palettes[season] : cell < 12 ? green : cedar;
    ctx.save();
    ctx.translate((cell % 4) * 128 + 64, Math.floor(cell / 4) * 128 + 64);
    // Different massing: cherries spread in sprays, laurels mound,
    // hinoki narrow toward a pointed leading shoot.
    const lobes = Array.from({ length: sakura ? 20 : 15 }, (_, k) => {
      const a = k * 2.4 + cell * 0.8;
      const d = Math.sqrt(rng());
      let x = Math.cos(a) * d * 38,
        y = Math.sin(a) * d * 34;
      if (cell > 11) {
        y = d * 80 - 47;
        x = Math.cos(a) * d * 34;
      }
      return { x, y, r: 11 + rng() * 8 };
    }).sort((a, b) => b.y - a.y);
    bloom(0, 5, 32, p[0]!, 1);
    for (const { x, y, r } of lobes) {
      const v = y > 13 ? 0 : y > -10 ? 1 : 2;
      bloom(x, y, r, p[v]!, 1);
      bloom(x - r * 0.08, y - r * 0.16, r * 0.87, p[v + 1]!, 1);
      for (let k = 0; k < 36; k++) {
        const angle = rng() * Math.PI * 2,
          d = r * Math.sqrt(rng());
        const px = x + d * Math.cos(angle),
          py = y + d * Math.sin(angle);
        const tier = Math.min(
          4,
          v + Number(py < y + 6) + Number(px + py < x + y) + Number(rng() > 0.82),
        );
        const ink = p[tier]!;
        if (sakura && spring && k % 5 === 0) {
          for (let j = 0; j < 5; j++)
            bloom(
              px + 2.5 * Math.cos(j * 1.257),
              py + 2.5 * Math.sin(j * 1.257),
              2.3,
              p[Math.min(4, tier + 1)]!,
            );
          bloom(px, py, 1.55, "#ffb128");
        } else bloom(px, py, 2 + rng() * 3, ink, sakura ? 0.9 : 0.49, angle + 0.5);
      }
    }
    ctx.restore();
  }
  const tex = new T.CanvasTexture(sheet);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}
type Tree = [number, number, number, number];
/** Composed groves: gaps open onto doors, the bridge and the castle steps. */
export const groves: Tree[] = [
  [-18, 46, 0.35, 0],
  [-26, 45, 0.27, 0],
  [-32, 44, 0.3, 1],
  [17, 44, 0.37, 0],
  [23, 42, 0.32, 0],
  [19, 38, 0.23, 1],
  [-9, 34, 0.29, 0],
  [-13, 37, 0.22, 1],
  [12, 33, 0.23, 0],
  [-35, 39, 0.34, 2],
  [41, 41, 0.19, 2],
  [47, 38, 0.26, 1],
  [-47, 35, 0.29, 0],
  [-58, 33, 0.32, 1],
  [-54, 27, 0.22, 0],
  [-65, 26, 0.21, 2],
  [-65, 12, 0.18, 1],
  [-38, 14, 0.27, 0],
  [-35, 9, 0.2, 1],
  [-29, 17, 0.21, 2],
  [-6, 19, 0.23, 1],
  [-7, 23, 0.22, 0],
  [12, 16, 0.27, 0],
  [12, 10, 0.19, 1],
  [15, 20, 0.21, 1],
  [26, 15, 0.21, 0],
  [41, 14, 0.25, 1],
  [43, 20, 0.24, 0],
  [48, 26, 0.3, 2],
  [52, 21, 0.23, 0],
  [-58, -3, 0.24, 0],
  [-71, -8, 0.28, 1],
  [-78, 1, 0.31, 2],
  [-37, -7, 0.2, 0],
  [-31, -5, 0.26, 0],
  [-5, 1.5, 0.19, 1],
  [10, -7, 0.28, 0],
  [15, -10, 0.21, 1],
  [24, -1, 0.22, 1],
  [36, -2, 0.19, 0],
  [40, -8, 0.24, 1],
  [59, 1, 0.34, 0],
  [66, 5, 0.24, 1],
  [-47, -14, 0.21, 1],
  [-34, -25, 0.19, 1],
  [-15, -23, 0.21, 0],
  [-11, -19, 0.26, 0],
  [-7, -24, 0.19, 1],
  [5, -22, 0.22, 1],
  [6, -26, 0.23, 1],
  [16, -32, 0.23, 0],
  [29, -20, 0.23, 1],
  [38, -19, 0.228, 0],
  [44, -25, 0.21, 1],
  [-56, -37, 0.22, 1],
  [-44, -44, 0.25, 0],
  [-32, -44, 0.18, 1],
  [-21, -43, 0.24, 1],
  [-4, -44, 0.29, 0],
  [7, -41, 0.21, 1],
  [30, -41, 0.2, 1],
];
export function orchard(c: Craft, season: Season, shadows: Shadow[]) {
  const pts: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const rng = random(246);
  const trunk = "#754330",
    branch = "#945333";
  const vec = new T.Vector3();
  function spray(
    m: T.Matrix4,
    point: Point,
    w: number,
    h: number,
    tile: number,
    k: number,
    angle: number,
    tip = 0,
  ) {
    const start = pts.length / 3;
    const tx = tile % 4,
      ty = 3 - Math.floor(tile / 4);
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ] as Site[]) {
      const t = (u - 0.5) * w;
      vec
        .set(
          point[0] + Math.cos(angle) * t,
          point[1] + (v - 0.5) * h,
          point[2] + Math.sin(angle) * t + tip * (v - 0.5),
        )
        .applyMatrix4(m);
      pts.push(vec.x, vec.y, vec.z);
      uv.push((tx + u) / 4, (ty + v) / 4);
      const b = k * (0.74 + 0.43 * v);
      colors.push(b, b, b);
    }
    indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  const trees: Tree[] = [
    ...groves,
    [-14, 31, 0.25, 1],
    [-19, 26, 0.24, 1],
    [-29, 24, 0.24, 0],
    [-33, 7, 0.21, 2],
    [-24, 11, 0.22, 1],
    [-7, 10, 0.22, 1],
    [-40, 4, 0.23, 2],
    [-36, -11, 0.25, 1],
    [7, -3, 0.22, 1],
    [31, 1, 0.24, 1],
    [20, 0, 0.25, 2],
    [38, 3, 0.29, 1],
    [38, 27, 0.24, 1],
    [26, 38, 0.31, 0],
    [53, 5, 0.29, 1],
    [48, -4, 0.27, 1],
    [-78, 16, 0.31, 1],
    [-50, -9, 0.24, 1],
    [7, -28, 0.21, 1],
    [-10, -35, 0.22, 1],
    [46, -32, 0.26, 1],
  ];
  for (let x = 68; x <= 290; x += 6.2) {
    for (const y of [43, 22, -7, -32]) {
      const point: Site = [x + rng() * 4, y + rng() * 9 - 4];
      if (
        Math.abs(point[1] - river(point[0])) < 7.1 ||
        sites.some((site) => earth(site).distanceTo(earth(point)) < 0.34)
      )
        continue;
      trees.push([...point, 0.18 + rng() * 0.16, Math.floor(rng() * 3)]);
    }
  }
  for (let x = 76; x < 285; x += 9.3) {
    const y = 54 + 7 * Math.sin(x * rad * 4.6);
    trees.push([x, y, 0.17 + rng() * 0.119, x % 5 < 2 ? 0 : 1]);
  }
  // clearings に 関係なく 植える 木（名所の 形に そって 置いた 物）
  const forest: Tree[] = [];
  // 北の 森（古墳の まわり）。低い 緯度ほど 本数を ふやして、すき間を 同じに する
  for (const [y, n] of [
    [51, 9],
    [57, 22],
    [63, 17],
  ] as Site[])
    for (let i = 0; i < n; i += c.low ? 2 : 1)
      trees.push([
        (i / n) * 360 - 180 + rng() * 9,
        y + rng() * 4 - 2,
        0.19 + rng() * 0.13,
        [0, 1, 2, 1][Math.floor(rng() * 4)]!,
      ]);
  for (const [k, [x, y, s]] of kofunForest(c.low).entries()) forest.push([x, y, s, k % 4 ? 1 : 0]);
  // 海ぞいの 並木
  for (let x = -174; x < 180; x += c.low ? 18 : 11)
    trees.push([x + rng() * 4, -41.6 + rng() * 1.6, 0.17 + rng() * 0.07, x % 3 ? 1 : 0]);
  for (const [i, [x, y, size, species]] of [...trees, ...forest].entries()) {
    const site: Site = [x, y];
    if (Math.abs(y - river(x)) < 6.6 || (i < trees.length && !isClear(site))) continue;
    // 図書館の 前と 横は あける
    if (Math.hypot(x - LIBRARY_SITE.lon, y - LIBRARY_SITE.lat) < 8) continue;
    const cherry = species === 0,
      conifer = species === 2;
    const tilt = Math.min(72, Math.max(51, 63 + y * 0.31));
    const angle = (rng() - 0.5) * 35;
    const dx = rng() - 0.5;
    c.at(site, angle, 0.005, tilt, size * (cherry ? 1.03 : 1.21));
    const fork: Point = [dx * 0.18, 0.35, 0];
    if (c.low) c.beam([0, -0.045, 0], [dx * 0.18, 0.6, 0], 0.076, trunk);
    else {
      // A taper at the root and an off-axis crotch avoid cylindrical fence posts.
      const m = c.m;
      c.m = m.clone().multiply(new T.Matrix4().makeShear(0, 0, dx * 0.51, 0, 0, 0));
      c.drum(0, -0.025, 0, 0.066, 0.392, trunk, 7, 0.034);
      c.m = m;
      c.beam(fork, [dx * 0.22, 0.71, -0.025], 0.048, trunk);
    }
    const across = c.m.clone().multiply(new T.Matrix4().makeRotationX(Math.PI / 2));
    const n = cherry ? 6 : conifer ? 4 : 5;
    for (let j = 0; j < n; j++) {
      const a = j * 2.4 + dx;
      const span = j === n - 1 ? 0 : conifer ? 0.11 : cherry ? 0.3 : 0.21;
      const end: Point = [
        Math.sin(a) * span + dx * 0.12,
        (conifer ? 0.43 : 0.52) + j * (conifer ? 0.15 : 0.064) + rng() * 0.09,
        Math.cos(a) * span * 0.78,
      ];
      if (j < 3 && !c.low) c.beam(fork, end, 0.044, branch);
      const tile = Math.floor((cherry ? 0 : conifer ? 12 : 6) + rng() * (conifer ? 4 : 6));
      const w = conifer ? 0.73 - j * 0.115 : (cherry ? 0.57 : 0.68) + rng() * 0.15;
      const h = conifer ? 0.57 : w * (cherry ? 0.77 : 1);
      spray(c.m, end, w, h, tile, 0.71 + (j / n) * 0.55, Math.sin(a) * 0.87, -0.15);
      // The third direction closes the canopy when viewed from a pole.
      // Reuse that bough's irregular outline rather than a solid silhouette.
      if (!c.low || j % 2 === 0)
        spray(
          across,
          [end[0], end[2], -end[1]],
          w * 0.98,
          w * 0.95,
          tile,
          0.87 + (j / n) * 0.36,
          0.12,
        );
      if (!c.low || j === 2)
        spray(
          c.m,
          [end[0], end[1] + 0.025, end[2]],
          w * 0.93,
          h * 0.87,
          tile,
          0.92 + (j / n) * 0.35,
          Math.sin(a) * 0.87 + 1.57,
          0.11,
        );
    }
    // Petals among the roots, not a particle cloud obscuring the façade.
    if (cherry && season === "spring" && !c.low) {
      const m = frame(site, 0, 0.008, y);
      for (let i = 0; i < 11; i++) {
        const a = i * 2.4,
          d = rng() * size * 0.43;
        const t = new T.Vector3(Math.cos(a) * d, 0, Math.sin(a) * d);
        c.m = m;
        const s = 0.004 + rng() * 0.006;
        c.face(i % 2 ? "#ffe5ee" : "#ff91be", 1, [
          [t.x - s, 0, t.z],
          [t.x, 0, t.z + s * 0.55],
          [t.x + s, 0, t.z],
          [t.x, 0, t.z - s * 0.55],
        ]);
      }
    }
    shadows.push([site, (size * 14) / Math.cos(y * rad), size * 11, size * 4]);
  }
  // 古墳の 上の 森
  for (const [p, size] of kofunTrees()) {
    const up = new T.Vector3(...p).normalize();
    const m = new T.Matrix4()
      .makeRotationFromQuaternion(
        new T.Quaternion().setFromUnitVectors(
          new T.Vector3(0, 1, 0),
          up.add(new T.Vector3(0, 0, 0.55)).normalize(),
        ),
      )
      .setPosition(...p);
    for (let j = 0; j < (c.low ? 2 : 3); j++)
      spray(
        m,
        [0, size * 0.42, 0],
        size,
        size,
        6 + ((j + pts.length) % 6),
        0.82 + j * 0.1,
        j * 1.05,
      );
  }
  // Low clipped hedging on either side of the entry steps. Plant a clump as
  // overlapping sprays, so the brush line breaks up the angular terrace edge.
  for (const [k, [x, y]] of sites.entries()) {
    // 海の 近くは 線路に かかるので 植えない
    if (y < -38) continue;
    const sides = [-1, 1];
    for (const side of sides) {
      const m = frame(
        [x + (side * (k === districtCount ? 10 : 7)) / Math.cos(y * rad), y - 4.55],
        0,
        0.014,
        59,
      );
      for (let i = 0; i < 3; i++) {
        const w = 0.092 + rng() * 0.037;
        const p: Point = [(i - 1) * 0.047, 0.038, i * 0.031];
        spray(m, p, w, w * 0.9, 6 + i, 0.77 + i * 0.107, 0.45, -0.037);
        if (!c.low) spray(m, p, w, w, 9 + i, 0.99, -0.92, -0.026);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(pts, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  return { geometry, map: boughs(season) };
}
