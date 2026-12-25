import { Craft, random, type Point, type Site, rad } from "./craft";
import type { AreaTheme } from "@/three/town-layout";
import { Vector3, Quaternion, Matrix4 } from "three";
import { AREA_GLOBE_COORDS, PLANET_RADIUS } from "./planet-layout";

const ivory = "#fff1d5",
  plaster = "#f7fbff",
  pine = "#1f564e",
  gold = "!#ffbf43",
  lamp = "!#ffe18a",
  dark = "#24334c";
const stones = ["#c9b198", "#b89e87", "#a78f7d", "#d6c1a6", "#b3a395", "#c4a58a"];
const minus = (p: Point, q: Point): Point => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
/** Cut stone / basalt retaining wall. The back of the footing is buried. */
export function terrace(c: Craft, w = 1.035, d = 0.78) {
  // Cast each footing corner onto the planet. The step follows the actual
  // slope, avoiding floating plinths at oblique angles.
  const inv = c.m.clone().invert();
  const center = new Vector3().setFromMatrixPosition(c.m);
  const towardSlope = new Quaternion().setFromUnitVectors(
    new Vector3(0, 1, 0).transformDirection(c.m),
    center.clone().normalize(),
  );
  // Split the slope between the front steps and the planted apron.
  towardSlope.slerp(new Quaternion(), 0.42);
  const base = (x: number, z: number): Point =>
    new Vector3(x * 1.09, 0, z * 1.1)
      .applyMatrix4(c.m)
      .sub(center)
      .applyQuaternion(towardSlope)
      .add(center)
      .setLength(PLANET_RADIUS - 0.008)
      .applyMatrix4(inv)
      .toArray();
  const a = w * 0.48,
    b = d * 0.47,
    r = 0.077;
  const corners: Site[] = [
    [-a + r, b],
    [a - r, b],
    [a, b - r],
    [a, -b + r],
    [a - r, -b],
    [-a + r, -b],
    [-a, -b + r],
    [-a, b - r],
  ];
  const mix = (p: Point, q: Point, t: number): Point => [
    p[0] * (1 - t) + q[0] * t,
    p[1] * (1 - t) + q[1] * t,
    p[2] * (1 - t) + q[2] * t,
  ];
  // 石の 色と 目地は、置いた 所ごとに 少し ちがう
  const pick = random(Math.round(center.x * 7919 + center.y * 6101 + center.z * 4447) + 99991);
  for (const [i, [x, z]] of corners.entries()) {
    const [u, v] = corners[(i + 1) % 8]!;
    const f = base(x, z),
      g = base(u, v);
    // 地面の ほうが 高い 角は、石がきが 上へ つき出ない ように 土に うめる
    f[1] = Math.min(f[1], -0.05);
    g[1] = Math.min(g[1], -0.05);
    const l: Point = [x, -0.023, z],
      r: Point = [u, -0.023, v];
    // 角の 面 ごとの 明るさ（前・右前・右・うしろ・左・左前）
    const sun = [0.98, 0.84, 0.72, 0.6, 0.6, 0.7, 0.88, 1.02][i]!;
    if (c.low) {
      if (i > 2 && i < 6) {
        c.face("#a98f7c", sun, [f, g, r, l], 0.62);
        continue;
      }
      // 下の 半分は 暗い 石、上の 半分は 明るい 石
      const p = mix(f, l, 0.5),
        q = mix(g, r, 0.5);
      c.face("#8f7a6d", sun, [f, g, q, p], 0.62);
      c.face("#c3a78d", sun, [p, q, r, l], 0.86);
      continue;
    }
    // 目地。横の 面は 少し ねじれて いるので、石より 前に 出ない ように 内がわへ 下げる
    const inner = ([X, Y, Z]: Point): Point => [X * 0.9, Y, Z * 0.9];
    c.face("#75645b", sun, [inner(f), inner(g), inner(r), inner(l)], 0.6);
    // うしろは 斜面に うまって 見えない
    if (i === 3 || i === 4 || i === 5) continue;
    const len = Math.hypot(u - x, v - z);
    const high = Math.max(Math.hypot(...minus(f, l)), Math.hypot(...minus(g, r)));
    const rows = Math.max(1, Math.min(4, Math.round(high / 0.085)));
    const n = Math.max(1, Math.round(len / 0.15));
    for (let j = 0; j < rows; j++) {
      const lo = (j + 0.05) / rows,
        hi = (j + 0.94) / rows;
      const shift = n > 1 && j % 2 ? 0.5 : 0;
      for (let k = 0; k < n + (shift ? 1 : 0); k++) {
        const s = Math.max(0, (k - shift + 0.035) / n),
          e = Math.min(1, (k - shift + 0.965) / n);
        const tile = [
          mix(mix(f, l, lo), mix(g, r, lo), s),
          mix(mix(f, l, lo), mix(g, r, lo), e),
          mix(mix(f, l, hi), mix(g, r, hi), e),
          mix(mix(f, l, hi), mix(g, r, hi), s),
        ];
        for (const p of tile) {
          p[0] *= 1.011;
          p[2] *= 1.011;
          p[1] += 0.004;
        }
        // 下の 段ほど 暗い（地面の 近くは 日が 当たらない）
        const deep = 0.8 + (0.24 * (j + 0.5)) / rows;
        c.face(stones[Math.floor(pick() * stones.length)]!, sun * deep, tile, 0.86);
      }
    }
    // 上から たれる つた。前の まん中は 階段が あるので 両はしだけ
    if (high < 0.1 || len < 0.2) continue;
    const vines = i === 0 ? [0.03, 0.1, 0.17, 0.83, 0.9, 0.97] : [0.1, 0.2, 0.3, 0.62, 0.72];
    for (const at of vines) {
      if (pick() < 0.25) continue;
      const wide = (0.045 + pick() * 0.03) / len;
      const drop = 1 - 0.3 - pick() * 0.4;
      const leaf = [
        mix(mix(f, l, drop), mix(g, r, drop), at),
        mix(mix(f, l, drop + 0.16), mix(g, r, drop + 0.16), Math.min(1, at + wide)),
        mix(l, r, Math.min(1, at + wide * 0.8)),
        mix(l, r, Math.max(0, at - wide * 0.8)),
        mix(mix(f, l, drop + 0.2), mix(g, r, drop + 0.2), Math.max(0, at - wide)),
      ];
      for (const p of leaf) {
        p[0] *= 1.026;
        p[2] *= 1.026;
        p[1] += 0.006;
      }
      c.face(pick() < 0.5 ? "#4f8f3a" : "#6aaa45", sun, leaf, 0.8);
    }
  }
  // 石がきの 上の ふち。少し 前へ 出して、下に 細い かげを 落とす
  if (!c.low) c.box(0, -0.041, 0, 2 * a + 0.004, 0.016, 2 * b + 0.004, "#5f5049", 0.8, 0.077);
  c.box(0, -0.016, 0, 2 * a + 0.018, 0.041, 2 * b + 0.018, "#ffe6c4", 0.8, 0.077);
  if (!c.low)
    for (let i = -3; i <= 3; i++) c.pane(i * w * 0.108, -0.016, b + 0.011, 0.007, 0.038, "#af856e");
}
export function steps(c: Craft, z = 0.3, w = 0.48) {
  for (let i = 0; i < 3; i++)
    c.box(
      0,
      0.036 - i * 0.012,
      z + i * 0.045,
      w + i * 0.06,
      0.036,
      0.105,
      i === 0 ? "#d5ad8f" : ivory,
    );
}
export function glass(
  c: Craft,
  y: number,
  w: number,
  h: number,
  z: number,
  n: number,
  floor: number,
  side = 0,
) {
  const at = (
    u: number,
    off: number,
    height: number,
    width: number,
    len: number,
    col: string,
    base = 1.3,
  ) => {
    const p = side ? side * (z + off) : z + off;
    c.pane(side ? p : u, height, side ? u : p, width, len, col, side, base);
  };
  at(0, 0, y, w, h, dark);
  const dx = (w - 0.02) / n;
  for (let i = 0; i < n; i++) {
    const u = (i - (n - 1) * 0.5) * dx;
    const lit = (floor * 7 + i * 3 + side * 5 + 100) % (c.night ? 4 : 9) < (c.night ? 3 : 2);
    const col = lit ? lamp : (i + floor) % 2 ? "#68b2d6" : "#5293c2";
    at(u, 0.004, y - 0.006, dx * 0.86, h * 0.81, col, lit ? 1.33 : 1.63);
    if (!c.low) {
      at(u, 0.006, y + h * 0.195, dx * 0.86, h * 0.052, lit ? "#fff8b4" : "#bbE8ee");
      at(u - dx * 0.46, 0.007, y, dx * 0.075, h, "#c7d0d7");
    }
  }
}
export function entrance(c: Craft, z: number, h = 0.28, roof = pine) {
  c.box(0, h / 2, z, 0.4, h, 0.04, "#583f3a");
  for (const side of [-1, 1]) {
    c.pane(0.082 * side, h * 0.52, z + 0.021, 0.139, h * 0.85, lamp);
    c.pane(0.023 * side, h * 0.45, z + 0.025, 0.012, h * 0.29, "#b26737");
    c.box(0.203 * side, h * 0.49, z + 0.03, 0.029, h, 0.04, "#d5a873");
  }
  c.box(0, h + 0.014, z + 0.048, 0.49, 0.038, 0.16, roof);
  c.box(0, h + 0.039, z + 0.048, 0.51, 0.014, 0.17, "#fae7c4");
  c.box(0, h - 0.001, z + 0.131, 0.49, 0.021, 0.009, gold);
  steps(c, z + 0.067);
}
export function roofDeck(c: Craft, h: number, w: number, d: number, color: string) {
  c.box(0, h, 0, w + 0.072, 0.046, d + 0.06, color, 0.86, 0.025);
  c.box(0, h + 0.028, 0, w + 0.065, 0.015, d + 0.06, plaster, 0.83, 0.024);
  c.box(0, h + 0.041, 0, w - 0.045, 0.015, d - 0.051, "#74849b");
  c.box(-w * 0.15, h + 0.083, -d * 0.15, w * 0.46, 0.087, d * 0.41, ivory);
  c.box(-w * 0.15, h + 0.133, -d * 0.15, w * 0.49, 0.022, d * 0.44, color);
  if (!c.low) {
    for (let i = 0; i < 2; i++) {
      const x = w * 0.3,
        z = d * (i * 0.29 - 0.17);
      c.box(x, h + 0.08, z, 0.124, 0.07, 0.124, plaster);
      c.drum(x, h + 0.115, z, 0.044, 0.012, "#55758a", 8);
    }
  }
}
export function office(c: Craft, n: number, trim = "#4c7291", style = 0) {
  const w = style === 1 ? 0.71 : style === 2 ? 0.785 : 0.86,
    d = 0.56;
  const wall =
    style === 1 ? "#d7ebff" : style === 2 ? "#eb9872" : style === 3 ? "#a6d7ce" : "#ffedc9";
  const H = 0.36 + n * 0.206;
  c.box(0, 0.165, 0, w - 0.055, 0.334, d - 0.064, "#69859b");
  c.box(0, 0.18, 0.211, w - 0.075, 0.265, 0.09, "#374561");
  entrance(c, 0.262, 0.28, trim);
  for (const side of [-1, 1]) {
    c.box(side * (w / 2 - 0.04), 0.16, 0.232, 0.06, 0.32, 0.091, ivory);
    c.pane(side * w * 0.36, 0.184, 0.258, 0.077, 0.169, "!#ffc070");
  }
  c.box(0, H / 2 + 0.16, 0, w, H - 0.315, d, wall, 0.81, 0.027);
  for (let i = 0; i < n; i++) {
    const y = 0.444 + i * 0.206;
    c.box(
      0,
      y - 0.096,
      0,
      w + 0.026,
      0.033,
      d + 0.024,
      i === 0
        ? trim
        : style === 1
          ? "#daeafb"
          : style === 2
            ? "#a25638"
            : style === 3
              ? "#377e85"
              : "#b69a7e",
    );
    glass(c, y, w - 0.075, 0.163, d * 0.5 + 0.003, style ? 4 : 5, i);
    for (const side of [-1, 1]) glass(c, y, d - 0.076, 0.163, w * 0.5 + 0.003, 3, i + 1, side);
  }
  if (style === 1) {
    c.box(-w * 0.32, H * 0.5, 0.3, 0.062, H, 0.084, plaster);
    c.box(w * 0.44, H * 0.5, 0.29, 0.047, H, 0.084, plaster);
  }
  if (style === 2) {
    for (const k of [-1, 1]) c.box(k * w * 0.42, H / 2, 0.296, 0.061, H, 0.072, "#d67849");
  }
  if (!c.low) {
    for (const k of [-1, 1]) {
      glass(c, 0.181, d - 0.15, 0.203, (w - 0.055) / 2 + 0.001, 3, 4, k);
      c.box(k * (w / 2 + 0.021), 0.076, 0.136, 0.094, 0.09, 0.219, "#ad6841");
      c.box(k * (w / 2 + 0.021), 0.138, 0.136, 0.092, 0.086, 0.203, "#67913d", 0.59, 0.028);
    }
  }
  if (style === 3) eaves(c, H, w + 0.12, d + 0.07, 0.153, "#447796", "#235268", 0.005);
  else roofDeck(c, H, w, d, trim);
}
// Splayed corners, heavy dark soffit, folded ridge and an optional gilded finial.
export function eaves(
  c: Craft,
  y: number,
  w: number,
  d: number,
  h: number,
  color: string,
  edging: string,
  flare = 0.045,
) {
  const rim: Point[] = [
    [-w / 2, y + flare, d / 2],
    [0, y, d / 2],
    [w / 2, y + flare, d / 2],
    [w / 2, y, 0],
    [w / 2, y + flare, -d / 2],
    [0, y, -d / 2],
    [-w / 2, y + flare, -d / 2],
    [-w / 2, y, 0],
  ];
  const crown = (i: number): Point => [
    Math.sign(rim[i]![0]) * w * 0.21,
    y + h,
    Math.sign(rim[i]![2]) * 0.017,
  ];
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8,
      a = rim[i]!,
      b = rim[j]!;
    c.face(dark, 0.71, [a, b, [0, y - 0.018, 0]]);
    c.face(
      color,
      [1.11, 0.97, 0.75, 0.64, 0.72, 0.78, 0.97, 1.14][i]!,
      [a, b, crown(j), crown(i)],
      0.8,
    );
    c.beam(a, b, 0.019, edging);
    if (i % 2 === 0 && !c.low) c.beam(a, crown(i), 0.018, edging);
  }
  c.box(0, y + h, 0, w * 0.49, 0.027, 0.05, edging);
}
function gable(c: Craft, y: number, z: number, w: number, h: number, trim: string) {
  c.face(ivory, 1.07, [
    [-w / 2, y, z],
    [w / 2, y, z],
    [0, y + h, z],
  ]);
  for (const k of [-1, 1])
    c.beam([k * w * 0.53, y, z + 0.012], [0, y + h + 0.01, z + 0.012], 0.023, trim);
  c.pane(0, y + 0.04, z + 0.004, 0.039, 0.046, "#45302b");
}
export function keep(c: Craft) {
  terrace(c, 1.24, 0.9);
  c.frustum(0, 0, 0, 1.15, 0.84, 0.93, 0.67, 0.212, "#a58b84", 0.7);
  for (let i = 0; i < 3; i++)
    for (let j = -4; j <= 4; j++) {
      const w = 0.113 - i * 0.008;
      c.pane(
        (j + (i % 2) * 0.32) * w,
        0.034 + 0.066 * i,
        0.421 - 0.026 * i,
        w - 0.007,
        0.058,
        (i + j) % 3 ? "#c6aea5" : "#ad9796",
      );
    }
  for (let i = 0; i < 4; i++) {
    const y = 0.211 + 0.184 * i,
      w = 0.92 - i * 0.152,
      d = 0.63 - i * 0.097;
    c.box(0, y + 0.075, 0, w, 0.17, d, i === 3 ? "#163f38" : ivory);
    c.box(0, y + 0.01, 0, w + 0.025, 0.02, d + 0.024, i === 3 ? gold : plaster);
    const n = 7 - 2 * Math.min(2, i);
    for (let j = 0; j < n; j++) {
      const x = (j - (n - 1) * 0.5) * 0.107;
      c.pane(x, y + 0.082, d / 2 + 0.002, 0.049, 0.082, i === 3 ? gold : "#303549");
      c.pane(x, y + 0.08, d / 2 + 0.006, 0.008, 0.083, i === 3 ? dark : "#7a6451");
    }
    for (const k of [-1, 1])
      for (const j of [-1, 0, 1])
        c.pane(k * (w / 2 + 0.003), y + 0.079, j * 0.079, 0.036, 0.063, dark, k);
    eaves(
      c,
      y + 0.163,
      w + 0.207,
      d + 0.185,
      0.12,
      i === 3 ? "#37b5a5" : "#258777",
      i === 3 ? gold : "#135a55",
    );
    if (i < 3) {
      const z = d / 2 + 0.102;
      const offset = i === 0 ? 0.21 : 0;
      gable(c, y + 0.151, z, 0.31, 0.107, gold);
      if (offset)
        for (const k of [-1, 1]) {
          c.beam([k * 0.25, y + 0.146, z], [k * 0.357, y + 0.223, z], 0.021, ivory);
          c.beam([k * 0.357, y + 0.223, z], [k * 0.477, y + 0.163, z], 0.021, ivory);
        }
    }
    for (const k of [-1, 1]) {
      c.box(k * (w / 2 + 0.1), y + 0.203, d / 2 + 0.092, 0.044, 0.042, 0.041, gold);
      if (i === 3) c.beam([k * 0.12, y + 0.28, 0], [k * 0.153, y + 0.363, 0], 0.035, gold);
    }
  }
}
export function shop(c: Craft, awning: string, wall: string, roof = "#345470", striped = true) {
  c.box(0, 0.323, 0, 0.81, 0.633, 0.557, wall, 0.83, 0.032);
  c.box(0, 0.174, 0.283, 0.764, 0.321, 0.031, "#6c4133");
  for (const side of [-1, 1]) {
    c.pane(side * 0.253, 0.183, 0.301, 0.196, 0.218, lamp);
    c.pane(side * 0.253, 0.173, 0.305, 0.018, 0.217, "#ad5d38");
    c.box(side * 0.382, 0.164, 0.31, 0.033, 0.318, 0.074, "#d99051");
  }
  c.pane(0, 0.156, 0.301, 0.186, 0.276, "#262d41");
  c.pane(0, 0.18, 0.305, 0.154, 0.202, "!#ffba56");
  steps(c, 0.312, 0.274);
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.117;
    const color = striped && i % 2 === 0 ? ivory : awning;
    c.face(color, 1, [
      [x - 0.059, 0.31, 0.434],
      [x + 0.059, 0.31, 0.434],
      [x + 0.059, 0.41, 0.264],
      [x - 0.059, 0.41, 0.264],
    ]);
    c.pane(x, 0.282, 0.435, 0.117, 0.061, color);
  }
  glass(c, 0.506, 0.66, 0.145, 0.282, 4, 1);
  for (const k of [-1, 1]) glass(c, 0.432, 0.413, 0.29, 0.407, 3, 1, k);
  if (striped) eaves(c, 0.623, 0.927, 0.681, 0.168, roof, "#302f44", 0.005);
  else roofDeck(c, 0.624, 0.807, 0.562, roof);
}
export function pagoda(c: Craft, levels = 4) {
  for (let i = 0; i < levels; i++) {
    const w = 0.66 - i * 0.073;
    const y = 0.033 + i * 0.193;
    c.box(0, y + 0.09, 0, w, 0.186, w * 0.87, "#bc3622");
    glass(c, y + 0.099, w * 0.85, 0.104, w * 0.435 + 0.002, 4, i + 1);
    c.box(0, y + 0.014, 0, w + 0.14, 0.034, w, "#ef5929");
    eaves(c, y + 0.164, w + 0.313, w + 0.21, 0.14, "#37526c", "#1a303f");
  }
  c.drum(0, levels * 0.193 + 0.065, 0, 0.03, 0.31, gold, 6, 0.007);
  for (let j = 0; j < 4; j++)
    c.drum(0, levels * 0.193 + 0.133 + j * 0.038, 0, 0.06 - j * 0.009, 0.011, gold, 8);
}
export function torii(c: Craft) {
  for (const k of [-1, 1]) {
    c.drum(k * 0.285, 0, 0.346, 0.048, 0.526, "#f03918", 8, 0.034);
    c.drum(k * 0.285, 0, 0.346, 0.065, 0.08, dark, 8);
  }
  c.box(0, 0.408, 0.346, 0.866, 0.044, 0.052, "#f5481b");
  c.box(0, 0.516, 0.346, 0.93, 0.058, 0.084, "#db2919");
  c.box(0, 0.558, 0.346, 0.985, 0.038, 0.119, dark);
  c.pane(0, 0.455, 0.391, 0.078, 0.131, gold);
}
export function wheel(c: Craft) {
  c.box(0, 0.05, 0, 0.726, 0.105, 0.48, ivory);
  for (const k of [-1, 1]) {
    c.beam([k * 0.297, 0.06, 0.026], [0, 0.63, 0.026], 0.056, "#e03f23");
    c.beam([k * 0.297, 0.06, -0.143], [0, 0.63, -0.143], 0.045, "#bc3328");
  }
  const n = c.low ? 12 : 16;
  const p = (i: number, r: number, z: number): Point => [
    Math.sin((i * 2 * Math.PI) / n) * r,
    0.63 + Math.cos((i * 2 * Math.PI) / n) * r,
    z,
  ];
  for (let i = 0; i < n; i++) {
    c.beam(p(i, 0.51, 0), p(i + 1, 0.51, 0), 0.027, "#fc583f");
    if (!c.low) c.beam(p(i, 0.41, 0), p(i + 1, 0.41, 0), 0.015, ivory);
    c.beam(p(i, 0.045, 0), p(i, 0.51, 0), 0.012, ivory);
    const [x, y, z] = p(i, 0.52, 0.041);
    c.box(x, y - 0.04, z, 0.103, 0.126, 0.114, i % 2 ? "#f94a36" : "#ff9432", 0.83, 0.016);
    c.pane(x, y - 0.026, z + 0.059, 0.077, 0.056, "#bbe8ff");
    c.pane(x, y - 0.06, z + 0.061, 0.097, 0.012, ivory);
  }
  c.box(0, 0.63, 0.085, 0.147, 0.147, 0.086, gold, 0.86, 0.047);
}
/** Tsutenkaku's open-legged silhouette and stepped, lit observation gallery. */
export function tower(c: Craft) {
  const silver = "#f1eee8";
  for (const k of [-1, 1]) {
    for (const l of [-1, 1]) {
      const point = (i: number): Point => [
        k * (0.191 - i * 0.027),
        0.218 + i * 0.127,
        l * (0.155 - i * 0.022),
      ];
      c.beam([k * 0.263, 0, l * 0.178], point(0), 0.066, silver);
      c.beam(point(0), point(5), 0.044, silver);
      for (let i = 0; i < 5; i++) {
        const [x, y, z] = point(i + 1);
        if (l === 1) c.beam(point(i), [-x, y, z], 0.019, "#d1d8e2");
        if (!c.low) c.beam(point(i), [x, y, -z], 0.017, "#9aaab8");
      }
    }
  }
  c.box(0, 0.211, 0, 0.603, 0.064, 0.472, silver);
  c.box(0, 0.252, 0, 0.464, 0.052, 0.388, "#5c7a8e");
  for (const [y, r, color] of [
    [0.84, 0.174, "#586982"],
    [0.88, 0.205, silver],
    [0.913, 0.195, gold],
    [0.95, 0.24, "#514152"],
    [0.988, 0.256, silver],
    [1.033, 0.21, "#4780a5"],
    [1.072, 0.246, silver],
    [1.106, 0.179, silver],
  ] as [number, number, string][])
    c.drum(0, y, 0, r, 0.045, color, 10);
  c.drum(0, 1.15, 0, 0.019, 0.16, "#dbc189", 8, 0.01);
  c.drum(0, 1.308, 0, 0.028, 0.031, gold, 6);
}
function civic(c: Craft) {
  c.box(0, 0.306, 0, 0.893, 0.58, 0.58, "#b76845");
  glass(c, 0.363, 0.773, 0.352, 0.291, 5, 1);
  c.box(0, 0.573, 0, 1, 0.055, 0.711, ivory);
  steps(c, 0.333, 0.73);
  for (let i = -2; i <= 2; i++) {
    c.drum(i * 0.189, 0.052, 0.33, 0.037, 0.493, ivory, 6, 0.029);
    c.box(i * 0.189, 0.523, 0.33, 0.099, 0.042, 0.106, plaster);
  }
  gable(c, 0.602, 0.357, 0.98, 0.204, "#b5997e");
  c.drum(0, 0.578, 0, 0.195, 0.18, ivory, 10);
  c.drum(0, 0.754, 0, 0.218, 0.129, "#388b88", 10, 0.15);
  c.drum(0, 0.881, 0, 0.15, 0.062, "#54a49a", 10, 0.029);
  c.drum(0, 0.943, 0, 0.025, 0.065, gold, 6);
}

/** 図書館（押すと /library）。本の 背の ような 色の まどと、屋根の 上の 開いた 本。 */
export function library(c: Craft) {
  c.box(0, 0.25, 0, 0.84, 0.46, 0.52, "#f6e3bb", 0.84, 0.03);
  c.box(0, 0.5, 0, 0.94, 0.05, 0.62, "#27517b");
  steps(c, 0.3, 0.6);
  const spines = ["#d8432f", "#2f7fc4", "#2f9a6a", "#f0a020", "#7a55b8", "#d8432f"];
  for (const [i, ink] of spines.entries())
    c.pane((i - 2.5) * 0.125, 0.25 + (i % 2) * 0.015, 0.265, 0.085, 0.31 + (i % 2) * 0.03, ink);
  // 開いた 本（赤い 表紙と 白い ページ）。正面を 向く
  for (const k of [-1, 1]) {
    const page = (ink: string, z: number, grow: number) => {
      const pts: [number, number, number][] = [
        [0, 0.57 - grow, z],
        [(0.34 + grow) * k, 0.65 - grow, z],
        [(0.34 + grow) * k, 0.99 + grow, z],
        [0, 0.91 + grow, z],
      ];
      c.face(ink, 1, k > 0 ? pts : pts.reverse());
    };
    page("#d8432f", 0.05, 0.035);
    page("#fffdf4", 0.065, 0);
    for (let i = 0; i < 3; i++)
      c.beam(
        [0.06 * k, 0.83 - i * 0.075, 0.07],
        [0.28 * k, 0.885 - i * 0.075, 0.07],
        0.014,
        "#8b9bb0",
      );
  }
}

/** 建物の 形（札の 絵 public/img/ui/district-<形>.webp と 同じ）。 */
export type DistrictLook =
  | "day1"
  | "day1pm"
  | "week1"
  | "week1end"
  | "week2"
  | "weekend2"
  | "week3"
  | "later"
  | "request"
  | "aoba"
  | "deliver"
  | "ido";
/** エリアごとの 建物の 形（src/app/stage-order.ts の AREA_DEFS の iconImg と 合わせる）。 */
export const districtLookOf: Record<AreaTheme, DistrictLook> = {
  join: "day1",
  tickets: "day1pm",
  protect: "later",
  request: "request",
  ses: "week1end",
  aoba: "aoba",
  deliver: "deliver",
  ido: "ido",
  marine: "day1pm",
  town1: "week1",
  town2: "week3",
  town3: "weekend2",
  town4: "week2",
  town5: "weekend2",
};
/** 形ごとの [大きさ, 札の 高さ]。 */
const lookSize: Record<DistrictLook, [number, number]> = {
  day1: [0.515, 0.93],
  day1pm: [0.504, 1.22],
  week1: [0.51, 0.83],
  week1end: [0.53, 0.97],
  week2: [0.55, 1],
  weekend2: [0.55, 1.14],
  week3: [0.52, 1],
  later: [0.515, 1.08],
  request: [0.515, 1.0],
  aoba: [0.515, 0.96],
  deliver: [0.515, 0.98],
  ido: [0.53, 1.06],
};
/** 場所ごとの 向き（yaw）。前の 8つの 場所の 向きは そのまま。 */
const districtYaw: Record<AreaTheme, number> = {
  join: 3,
  tickets: 49,
  protect: 47,
  request: 18,
  ses: 24,
  aoba: -32,
  deliver: -34,
  ido: 8,
  marine: -28,
  town1: -24,
  town2: -20,
  town3: 16,
  town4: 14,
  town5: 12,
};
export const districtLayout = Object.fromEntries(
  (Object.keys(districtYaw) as AreaTheme[]).map((id) => {
    const [size, height] = lookSize[districtLookOf[id]];
    return [id, [size, districtYaw[id], height]];
  }),
) as Record<AreaTheme, [number, number, number]>;
export function districtAnchor(id: AreaTheme) {
  const { lon, lat } = AREA_GLOBE_COORDS[id];
  const [size, yaw, height] = districtLayout[id];
  const site: Site = [lon, lat];
  const tilt = Math.max(52, Math.min(67, 61 + lat * 0.25));
  const lift = Math.max(0.03, Math.sin((tilt - lat) * rad) * size * 0.083);
  return { site, size, yaw, height, tilt, lift };
}
export function district(c: Craft, id: AreaTheme) {
  const { site, size, yaw, tilt, lift } = districtAnchor(id);
  c.at(site, yaw, lift, tilt, size);
  terrace(c);
  districtFront(c, id);
}
export function districtFront(c: Craft, id: AreaTheme) {
  switch (districtLookOf[id]) {
    case "day1":
      office(c, 2, "#425472");
      break;
    case "day1pm":
      office(c, 3, "#40799b", 1);
      break;
    case "week1":
      shop(c, "#ef3829", "#ffd58a", "#c75435");
      c.drum(0.32, 0, 0.42, 0.019, 0.142, "#936141", 6);
      c.drum(0.32, 0.141, 0.42, 0.133, 0.021, ivory, 8);
      break;
    case "week1end":
      shop(c, "#d03025", "#ffb958", "#27517b", false);
      c.box(0, 0.64, 0.334, 0.876, 0.185, 0.1, "#e94429");
      for (let i = -2; i <= 2; i++)
        c.pane(i * 0.139, 0.645, 0.387, 0.074, 0.105, i % 2 ? gold : ivory);
      for (const k of [-1, 1]) c.drum(0.441 * k, 0.426, 0.299, 0.087, 0.172, "!#ff6330", 8);
      break;
    case "week2":
      civic(c);
      break;
    case "weekend2":
      c.m.multiply(new Matrix4().makeTranslation(0, 0, -0.144));
      pagoda(c, 3);
      c.m.multiply(new Matrix4().makeTranslation(0, 0, 0.255));
      torii(c);
      break;
    case "week3":
      shop(c, "#198b90", "#fff2bd", "#427194", false);
      c.box(0, 0.701, 0.22, 0.318, 0.305, 0.056, ivory);
      c.pane(0, 0.701, 0.252, 0.218, 0.081, "#e7474b");
      c.pane(0, 0.701, 0.253, 0.081, 0.218, "#e7474b");
      break;
    case "later":
      office(c, 1, "#258685", 2);
      c.drum(0.219, 0.669, 0, 0.105, 0.19, "#ef5c35", 8, 0.084);
      c.drum(0.219, 0.86, 0, 0.11, 0.093, lamp, 8, 0.059);
      c.drum(0.219, 0.955, 0, 0.016, 0.163, "#2f5464", 6);
      break;
    case "request":
      office(c, 1, "#57a89f");
      c.box(-0.07, 0.62, 0.295, 0.23, 0.25, 0.055, "#f7d469");
      for (const dy of [-0.045, 0, 0.045]) c.pane(-0.08, 0.61 + dy, 0.325, 0.12, 0.018, "#c78c28");
      c.box(0.08, 0.56, 0.318, 0.16, 0.16, 0.05, "#e6b447", 0.86, 0.045);
      c.pane(0.08, 0.56, 0.346, 0.11, 0.11, ivory);
      c.beam([0.08, 0.56, 0.352], [0.08, 0.6, 0.352], 0.016, "#7b5a24");
      c.beam([0.08, 0.56, 0.352], [0.115, 0.56, 0.352], 0.016, "#7b5a24");
      break;
    case "aoba":
      office(c, 2, "#3f5368");
      c.box(0, 0.355, 0.325, 0.28, 0.095, 0.045, ivory);
      c.beam([-0.01, 0.34, 0.354], [-0.075, 0.405, 0.354], 0.036, "#5fa84e");
      c.beam([0.005, 0.34, 0.356], [0.08, 0.41, 0.356], 0.042, "#79bf5e");
      break;
    case "deliver":
      office(c, 1, "#3b7b82", 3);
      c.box(-0.24, 0.135, 0.285, 0.24, 0.21, 0.06, "#4d6473");
      c.pane(-0.24, 0.12, 0.318, 0.19, 0.16, "#2c3945");
      c.box(-0.31, 0.055, 0.36, 0.085, 0.08, 0.085, "#d8a15d");
      c.box(-0.22, 0.05, 0.37, 0.075, 0.07, 0.075, "#c98f4b");
      c.box(-0.27, 0.125, 0.362, 0.07, 0.065, 0.07, "#e2b06d");
      break;
    case "ido":
      c.box(0, 0.19, 0, 0.76, 0.34, 0.56, ivory, 0.84, 0.02);
      entrance(c, 0.28, 0.26, "#8c623e");
      eaves(c, 0.35, 0.96, 0.74, 0.14, "#5fb59c", "#357868");
      c.box(0, 0.53, 0, 0.5, 0.19, 0.38, ivory);
      glass(c, 0.53, 0.38, 0.1, 0.193, 3, 2);
      eaves(c, 0.62, 0.7, 0.54, 0.14, "#5fb59c", "#357868");
      c.box(0.24, 0.13, 0.37, 0.13, 0.22, 0.036, "#7ab4d9", 0.86, 0.015);
      c.pane(0.24, 0.135, 0.391, 0.098, 0.165, "#dff3ff");
      break;
  }
}

/** Street arcade with a folded glazed train shed and clock over the main doors. */
export function station(c: Craft) {
  terrace(c, 1.42, 0.78);
  c.box(0, 0.236, 0, 1.32, 0.43, 0.5, "#e2ae75", 0.81, 0.044);
  glass(c, 0.236, 1.22, 0.361, 0.254, 8, 2);
  for (const i of [-3, -2, -1, 1, 2, 3]) c.box(i * 0.194, 0.222, 0.269, 0.044, 0.453, 0.086, ivory);
  for (const side of [-1, 1]) {
    c.box(side * 0.647, 0.458, 0, 0.071, 0.23, 0.49, "#af563c");
    c.box(side * 0.647, 0.587, 0, 0.138, 0.058, 0.57, ivory);
  }
  const n = 10;
  const point = (i: number, z: number): Point => [
    0.64 * Math.cos((i * Math.PI) / n),
    0.451 + 0.241 * Math.sin((i * Math.PI) / n),
    z,
  ];
  for (let i = 0; i < n; i++) {
    c.face(i % 2 ? "#5d92b4" : "#86bad5", 1, [
      point(i, 0.268),
      point(i + 1, 0.268),
      point(i + 1, -0.268),
      point(i, -0.268),
    ]);
    c.face("#305c7a", 0.97, [point(i, 0.269), point(i + 1, 0.269), [0, 0.44, 0.269]]);
    c.beam(point(i, 0.273), point(i + 1, 0.273), 0.034, ivory);
    if (!c.low) c.beam(point(i, 0.268), point(i, -0.268), 0.015, ivory);
  }
  entrance(c, 0.329, 0.29, pine);
  c.box(0, 0.447, 0.301, 0.319, 0.327, 0.098, "#ad5131");
  c.box(0, 0.61, 0.301, 0.36, 0.042, 0.146, ivory);
  c.pane(0, 0.464, 0.352, 0.211, 0.211, lamp);
  c.beam([0, 0.46, 0.36], [0, 0.542, 0.36], 0.023, dark);
  c.beam([0, 0.46, 0.36], [0.064, 0.435, 0.36], 0.023, dark);
}
