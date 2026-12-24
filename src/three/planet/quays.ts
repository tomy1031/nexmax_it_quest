import * as T from "three";
import { Craft, earth, rad, random, type Point, type Site } from "./craft";
import type { Season } from "@/lib/season";
import { AREA_GLOBE_COORDS } from "./planet-layout";

// Periodic banks keep the opposite side of the globe as carefully composed as the entrance.
export function river(longitude: number) {
  const x = ((((longitude + 180) % 360) + 360) % 360) - 180;
  const bend = (center: number, width: number) => Math.exp(-(((x - center) / width) ** 2));
  return (
    -23 +
    17 * bend(-13, 24) +
    9 * bend(59, 20) -
    6 * bend(-67, 20) -
    6 * bend(28, 17) +
    4 * bend(-93, 12) -
    4 * bend(-151, 17) +
    5 * bend(151, 12) -
    4 * bend(111, 12)
  );
}
const routes: Site[][] = [
  [
    [-192, 7],
    [-173, 7],
    [-153, 5],
    [-128, 16],
    [-118, 9],
    [-98, 6],
    [-75, 12],
    [-58, 6],
    [-48, -2],
    [-34, 2],
    [-20, 4],
    [-6, 6],
    [5, 3],
    [18, 5],
    [35, 7],
    [50, 3],
    [72, 8],
    [92, 13],
    [114, 6],
    [130, 4],
    [154, -2],
    [168, 7],
    [187, 7],
  ],
  [
    [-41, -38],
    [-40, -27],
    [-40, -21],
    [-40, -12],
    [-48, -2],
    [-43, 14],
    [-28, 31],
    [-17, 36],
    [6, 30],
    [18, 23],
    [22, 14],
    [18, 5],
  ],
  [
    [5, 3],
    [5, -4],
    [-1, -10],
    [-7, -16],
    [-7, -22],
    [6, -29],
    [15, -37],
  ],
  [
    [-192, -35],
    [-171, -35],
    [-145, -33],
    [-117, -38],
    [-92, -35],
    [-71, -40],
    [-47, -37],
    [-35, -40],
    [-13, -36],
    [15, -37],
    [43, -37],
    [55, -32],
    [81, -37],
    [109, -37],
    [133, -36],
    [168, -35],
    [190, -35],
  ],
  [
    [-40, -21],
    [-29, -22],
    [-18, -19],
    [-7, -22],
  ],
  [
    [-75, 12],
    [-82, 0],
    [-84, -13],
    [-88, -22],
    [-92, -35],
  ],
  [
    [-128, 16],
    [-122, 25],
    [-100, 34],
    [-80, 28],
    [-75, 12],
  ],
  [
    [-118, 9],
    [-120, -5],
    [-119, -18],
    [-117, -38],
  ],
  [
    [-173, 7],
    [-160, 22],
    [-139, 26],
    [-128, 16],
  ],
  [
    [-173, 7],
    [-179, -7],
    [-179, -22],
    [-171, -35],
  ],
  [
    [168, 7],
    [175, 19],
    [165, 37],
    [129, 31],
    [118, 22],
    [114, 6],
  ],
  [
    [130, 4],
    [139, -10],
    [141, -25],
    [133, -36],
  ],
  [
    [72, 8],
    [64, 20],
    [74, 36],
    [107, 31],
    [118, 22],
  ],
  [
    [92, 13],
    [90, -2],
    [89, -16],
    [81, -37],
  ],
  [
    [50, 3],
    [50, -8],
    [51, -16],
    [55, -32],
  ],
];
const districts = Object.values(AREA_GLOBE_COORDS).map(({ lon, lat }): Site => [lon, lat]);
/** sites の 先頭から ここまでが エリアの 建物。その 次が 天守（広場を 大きく する）。 */
export const districtCount = districts.length;
export const sites: Site[] = [
  ...districts,
  [2, 43],
  [-49, 19],
  [32, 25],
  [-24, -27],
  [20, -39],
  [-129, 26],
  [125, 21],
  [-100, -11],
  [137, 39],
];
const walks: Site[][] = [
  // 町の 生活2・3（2026-12-16 に 足した 場所）から 町の 生活1の 道へ
  [
    [-155, 22],
    [-151, 14],
    [-153, 5],
  ],
  [
    [-178, 32],
    [-174, 22],
    [-176, 12],
  ],
  // 町の 生活4から、南北の 道へ
  [
    [-146, 46],
    [-141, 36],
    [-139, 26],
  ],
  // 季節の 行事から、町の 生活1の 道へ
  [
    [-166, -43],
    [-160, -34],
    [-157, -22],
    [-152, -10],
  ],
  [
    [28, -10],
    [19, -6],
    [18, 5],
  ],
  [
    [-17, 18],
    [-5, 14],
    [5, 3],
  ],
  [
    [-62, -14],
    [-54, -10],
    [-48, -2],
  ],
  [
    [-100, 24],
    [-107, 14],
    [-98, 6],
  ],
  [
    [-152, -10],
    [-146, -5],
    [-153, 5],
  ],
  [
    [163, 16],
    [153, 10],
    [154, -2],
  ],
  [
    [110, -8],
    [102, -1],
    [114, 6],
  ],
  [
    [73, 22],
    [76, 17],
    [72, 8],
  ],
  [
    [2, 43],
    [-3, 37],
    [6, 30],
  ],
  [
    [-24, -27],
    [-32, -28],
    [-40, -21],
  ],
  [
    [32, 25],
    [29, 16],
    [35, 7],
  ],
  [
    [20, -39],
    [17, -36],
    [15, -37],
  ],
  [
    [-100, -11],
    [-101, -1],
    [-98, 6],
  ],
  [
    [125, 21],
    [117, 16],
    [114, 6],
  ],
];
export type Shadow = [Site, number, number, number?];
/** Bake the whole route atlas, the light pools, masonry and contact shadows once.
 * Units on the canvas are degrees east / north. Repeat the date line for all stamps. */
export function terrain(low: boolean, night: boolean, season: Season, shadows: Shadow[]) {
  const paper = document.createElement("canvas");
  paper.width = low ? 2048 : 3072;
  paper.height = paper.width / 2;
  const ctx = paper.getContext("2d")!;
  const rng = random(6842);
  const s = paper.width / 360;
  ctx.translate(paper.width / 2, paper.height / 2);
  ctx.scale(s, -s);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const hill = ctx.createLinearGradient(0, 65, 0, -80);
  const winter = season === "winter";
  [
    winter ? "#f8ffff" : "#c6df5b",
    winter ? "#c5e9de" : "#a9d636",
    winter ? "#90c7b7" : "#62ae38",
    winter ? "#437e89" : "#296842",
    "#134d41",
  ].forEach((c, i) => hill.addColorStop(i / 4, c));
  ctx.fillStyle = hill;
  ctx.fillRect(-180, -90, 360, 180);
  function spot([x, y]: Site, w: number, h: number, inner: string, outer: string, offset = 0) {
    ctx.save();
    ctx.translate(x + offset, y - offset * 0.48);
    ctx.scale(w, h);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, inner);
    g.addColorStop(0.46, inner);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  for (let i = 0; i < 410; i++)
    spot(
      [rng() * 360 - 180, rng() * 140 - 60],
      2 + 6 * rng(),
      2 + 4 * rng(),
      i % 2 ? "#18884142" : "#fff35160",
      "#fff50000",
    );
  for (let i = 0; i < (low ? 2500 : 5200); i++) {
    const x = rng() * 360 - 180,
      y = rng() * 115 - 53;
    ctx.fillStyle = i % 4 ? "#f7ff924d" : "#44794660";
    ctx.fillRect(x, y, rng() * 0.62 + 0.08, 0.17);
  }
  function lane(path: Site[], width: number, c: string, dash?: number[]) {
    ctx.lineWidth = width;
    ctx.strokeStyle = c;
    ctx.setLineDash(dash ?? []);
    ctx.beginPath();
    path.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const soften = (path: Site[]) =>
    new T.CatmullRomCurve3(path.map(([x, y]) => new T.Vector3(x, y, 0)))
      .getPoints(path.length * 8)
      .map((v): Site => [v.x, v.y]);
  const roads = routes.map(soften);
  for (const pts of walks.map(soften)) {
    lane(pts, 4.5, "#728237");
    lane(pts, 4.2, "#ffdda2");
    lane(pts, 3.6, "#ffe9be");
    lane(pts, 3.7, "#cc97594a", [0.12, 1]);
  }
  for (const pts of roads) {
    lane(pts, 8.6, "#4960239c");
    lane(pts, 8.1, "#d0ad84");
    lane(pts, 7.7, "#fff3d9");
    lane(pts, 7.4, "#c19d86", [0.15, 1.8]);
  }
  for (const [width, ink] of [
    [5.8, "#706175"],
    [5.4, "#fff4db"],
    [5, "#8b8090"],
    [4.2, "#938999"],
  ] as [number, string][])
    for (const pts of roads) lane(pts, width, ink);
  for (const pts of roads) lane(pts, 0.26, "#fff2d7", [1.65, 1.5]);
  // Curved Dotonbori. Deep edge lay-ins, broken sky reflections and ripple light.
  const water = Array.from({ length: 381 }, (_, i): Site => [i - 190, river(i - 190)]);
  lane(water, 15.6, "#527043");
  lane(water, 15, "#ffd5aa");
  lane(water, 14.5, "#fff3df");
  lane(water, 14.4, "#b9987b", [0.15, 1.6]);
  lane(water, 11.9, "#4b5a74");
  lane(water, 11.2, "#156898");
  lane(water, 10.4, "#1485b9");
  lane(water, 9.4, "#169ecc");
  lane(water, 7.6, "#23afd9");
  lane(water, 5.5, "#39b8df");
  for (let i = 0; i < (low ? 620 : 1100); i++) {
    const x = rng() * 360 - 180,
      y = river(x) + rng() * 9 - 4.5;
    const len = 0.2 + rng() ** 2 * 1.5;
    lane(
      [
        [x, y],
        [x + len, y + river(x + len) - river(x) + 0.11],
      ],
      0.08 + rng() * 0.14,
      i % 3 ? "#c1ffff90" : "#004b984d",
    );
  }
  for (const [i, site] of sites.entries()) {
    const r = i < districtCount ? 10 : i === districtCount ? 12 : 7.5;
    const [x, y] = site,
      stretch = 1 / Math.cos(y * rad);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(stretch, 1);
    const circle = (size: number, c: string) => {
      ctx.beginPath();
      ctx.arc(0, 0, size, 0, 2 * Math.PI);
      ctx.fillStyle = c;
      ctx.fill();
    };
    circle(r + 0.75, "#4b793599");
    circle(r + 0.36, "#997963");
    circle(r, "#fff3da");
    circle(r - 0.72, "#dca16d");
    circle(r - 1, "#f9d9a8");
    ctx.clip();
    ctx.fillStyle = "#c2825e70";
    for (let iy = -r; iy < r; iy += 1.6) {
      ctx.fillRect(-r, iy, 2 * r, 0.09);
      for (let ix = -r; ix < r; ix += 2.5) ctx.fillRect(ix, iy, 0.085, 1.6);
    }
    ctx.restore();
  }
  for (const [point, w, h, offset = 1] of shadows) {
    spot(point, w * 1.4, h * 1.35, "#31572662", "#18274500", offset * 1.8);
    spot(point, w, h, "#42253671", "#29263400", offset * 0.24);
  }
  // Wildflowers, varied by season, along the verge rather than random spots on asphalt.
  for (let i = 0; i < 155; i++) {
    const x = rng() * 360 - 180,
      y = river(x) + (i % 2 ? 1 : -1) * (8.6 + rng() * 1.12);
    if (roads.some((road) => road.some(([u, v]) => (u - x) ** 2 + (v - y) ** 2 < 27))) continue;
    for (let j = 0; j < 8; j++) {
      const a = rng() * 6.28,
        r = rng() * 1.2;
      const px = x + Math.sin(a) * r,
        py = y + Math.cos(a) * r;
      ctx.beginPath();
      ctx.arc(px, py, 0.19 + rng() * 0.16, 0, 6.29);
      ctx.fillStyle =
        j % 3 ? (winter ? "#e6faff" : "#fff8e3") : season === "spring" ? "#fc8fae" : "#ffc539";
      ctx.fill();
    }
  }
  const map = new T.CanvasTexture(paper);
  map.offset.x = 0.25;
  map.wrapS = T.RepeatWrapping;
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = low ? 1 : 2;
  if (night) {
    ctx.fillStyle = "#243369a6";
    ctx.fillRect(-180, -90, 360, 180);
  }
  return map;
}
/** Dimensioned quays, pedestrian railings, bays and gently arched bridges. */
export function waterfront(c: Craft) {
  c.m.identity();
  const p = (lon: number, lat: number, h: number): Point => earth([lon, lat], h).toArray();
  const step = c.low ? 5 : 2.5;
  for (const dir of [-1, 1]) {
    for (let x = -180; x < 180; x += step) {
      const shore = (t: number, off: number, h: number) => {
        const slope = (river(t + 0.1) - river(t - 0.1)) * 5;
        return p(t, river(t) + dir * (5.75 + off) * Math.hypot(1, slope), h);
      };
      const x1 = x + step - 0.055;
      c.face(
        "#b7a196",
        0.85,
        [shore(x, -0.1, 0), shore(x1, -0.1, 0), shore(x1, 0, 0.035), shore(x, 0, 0.035)],
        0.55,
      );
      c.face("#fff2d9", 1, [
        shore(x, 0, 0.035),
        shore(x1, 0, 0.035),
        shore(x1, 1, 0.035),
        shore(x, 1, 0.035),
      ]);
      c.face("#bca491", 0.8, [
        shore(x, 1, 0.035),
        shore(x1, 1, 0.035),
        shore(x1, 1, 0),
        shore(x, 1, 0),
      ]);
    }
  }
  for (const [x, slope] of [
    [-40, 0],
    [-1, -1],
    [51, 0.4],
    [-88, -0.17],
    [-119, 0],
    [-179, 0],
    [141, 0],
    [89, 0],
  ] as Site[]) {
    const red = x === -1 || x === 141;
    const span = red ? 0.267 : 0.262;
    c.at([x, river(x)], Math.atan(slope) / rad, 0.016, river(x));
    // Lean the parapet toward the riverbank. The deck ends still lie on the
    // road; the camber and rails stand proud even in a near top-down view.
    if (red)
      c.m.multiply(new T.Matrix4().set(1, -0.68, 0, 0, 0, 1, 0, 0, 0, -0.15, 1, 0, 0, 0, 0, 1));
    const h = (t: number) => (red ? 0.072 : 0.033) * (1 - t * t);
    if (red) c.m.scale(new T.Vector3(0.78, 1, 1));
    const n = c.low ? 6 : 10;
    for (let i = 0; i < n; i++) {
      const a = -1 + (2 * i) / n,
        b = a + 2 / n;
      for (const [w, y, color] of [
        [0.116, 0, red ? "#b22b19" : "#dfb790"],
        [0.087, 0.003, red ? "#e2ae70" : "#897b87"],
      ] as [number, number, string][]) {
        c.face(color, 1.02, [
          [-w, h(a) + y, a * span],
          [w, h(a) + y, a * span],
          [w, h(b) + y, b * span],
          [-w, h(b) + y, b * span],
        ]);
      }
      if (red)
        c.beam([-0.092, h(a) + 0.004, a * span], [0.092, h(a) + 0.004, a * span], 0.005, "#bf7847");
      else if (i % 2 === 0)
        c.beam([0, h(a) + 0.004, a * span], [0, h(b) + 0.004, b * span], 0.007, "#fff3d8");
      for (const sign of [-1, 1]) {
        const v = sign * 0.107;
        const color = red ? "#ff3820" : "#fff2d6";
        c.face(
          red ? "#a51f29" : "#776171",
          1,
          [
            [v, h(a) - 0.036, a * span],
            [v, h(b) - 0.036, b * span],
            [v, h(b), b * span],
            [v, h(a), a * span],
          ],
          0.55,
        );
        c.beam(
          [v, h(a) + 0.055, a * span],
          [v, h(b) + 0.055, b * span],
          red ? 0.019 : 0.014,
          color,
        );
        if (red && !c.low)
          c.beam([v, h(a) + 0.028, a * span], [v, h(b) + 0.028, b * span], 0.009, color);
        if (red || i % 2 === 0) c.box(v, h(a) + 0.025, a * span, 0.017, 0.069, 0.017, color);
      }
    }
    if (red)
      for (const side of [-1, 1]) {
        c.box(0, -0.007, side * span, 0.262, 0.032, 0.086, "#ead4b8");
      }
    if (red)
      for (const a of [-1, 1])
        for (const b of [-1, 1]) {
          c.box(a * 0.107, 0.026, b * span, 0.025, 0.105, 0.025, "#a11e25");
          c.drum(a * 0.107, 0.076, b * span, 0.018, 0.024, "!#ffbc39", 6, 0.01);
        }
  }
}
