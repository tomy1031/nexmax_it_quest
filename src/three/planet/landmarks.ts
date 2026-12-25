import * as T from "three";
import { Craft, type Point } from "./craft";
import { eaves, glass, roofDeck, shop, steps, terrace, wheel } from "./facades";
import type { SignKey, Signs } from "./signs";

/**
 * 大阪・関西の 名所の 模型（docs/design/14_地球儀の配置.md「大阪・関西らしさを 強く する」）。
 * 形は 名所と わかる 特ちょうだけを 大きく 作る。実在の 会社の 名前・ロゴ・キャラクターは 使わない。
 */
const ivory = "#fff1d5",
  white = "#f7fbff",
  dark = "#24334c",
  gold = "!#ffc23f",
  lamp = "!#ffe18a";

/** 今の 置き場所を 動かして 描き、元に もどす。 */
export function shifted(c: Craft, x: number, y: number, z: number, s: number, draw: () => void) {
  const before = c.m;
  c.m = before
    .clone()
    .multiply(new T.Matrix4().makeTranslation(x, y, z))
    .multiply(new T.Matrix4().makeScale(s, s, s));
  draw();
  c.m = before;
}

/** 赤い 提灯の 列。 */
function lanterns(c: Craft, a: Point, b: Point, n: number, r = 0.045) {
  c.beam(a, b, 0.01, "#4a3038");
  if (c.low) n = 3;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const p = a.map((v, k) => v + (b[k]! - v) * t) as Point;
    c.drum(p[0], p[1] - r * 2.3, p[2], r, r * 1.9, i % 2 ? "!#ffe9c2" : "!#ff5a3c", c.low ? 4 : 6);
    if (!c.low) c.box(p[0], p[1] - r * 0.3, p[2], r * 1.1, r * 0.4, r * 1.1, "#33242b");
  }
}

/** 道頓堀の 走る 人の 大看板。ビルの 正面が まるごと 看板。 */
export function runnerSign(c: Craft, s: Signs) {
  terrace(c, 1.02, 0.7);
  c.box(0, 0.15, 0, 0.84, 0.3, 0.46, "#fff1d5", 0.84, 0.02);
  c.pane(0, 0.13, 0.236, 0.76, 0.2, "#33415f");
  for (let i = -2; i <= 2; i++) c.pane(i * 0.148, 0.125, 0.24, 0.12, 0.17, lamp);
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.12;
    c.face(i % 2 ? "#e8372c" : ivory, 1.02, [
      [x - 0.06, 0.24, 0.35],
      [x + 0.06, 0.24, 0.35],
      [x + 0.06, 0.31, 0.225],
      [x - 0.06, 0.31, 0.225],
    ]);
  }
  c.box(0, 0.91, 0, 0.92, 1.24, 0.32, "#0c3b86", 0.9, 0.02);
  s.add(c, "runner", 0, 0.91, 0.172, 0.8, 1.14);
  // 光る わく
  for (const k of [-1, 1]) {
    c.box(k * 0.425, 0.91, 0.17, 0.036, 1.22, 0.032, "!#ffd85c");
    c.box(0, 0.91 + k * 0.595, 0.17, 0.886, 0.036, 0.032, "!#ffd85c");
  }
  for (const k of [-0.3, 0, 0.3]) c.box(k, 1.56, -0.02, 0.05, 0.07, 0.05, "#6b7c92");
  c.box(0, 1.6, -0.02, 0.8, 0.022, 0.06, "!#ff6a4a");
  lanterns(c, [-0.44, 0.33, 0.37], [0.44, 0.33, 0.37], 7, 0.036);
}

/** 屋根の 上に 大きな たこが いる たこ焼き屋。 */
export function octopusShop(c: Craft, s: Signs) {
  terrace(c);
  shop(c, "#e53e24", "#ffe2bb", "#2f4a6b", true);
  s.add(c, "noren", 0, 0.5, 0.44, 0.78, 0.29);
  const ink = "#f04a30";
  shifted(c, 0, 0.72, 0.1, 1, () => {
    c.ball(0, 0.36, 0, 0.27, ink, 1.06, c.low ? 8 : 12);
    c.drum(0, 0.44, 0, 0.268, 0.034, white, 12, 0.258);
    for (const k of [-1, 1]) {
      c.ball(k * 0.1, 0.35, 0.235, 0.066, "#ffffff", 1.1, 8);
      c.ball(k * 0.095, 0.345, 0.285, 0.034, "#1b1f33", 1.1, 6);
      c.beam([k * 0.24, 0.47, 0.06], [k * 0.36, 0.56, 0.08], 0.036, white);
    }
    c.drum(0, 0.2, 0.25, 0.056, 0.06, "#ff8a63", 8, 0.05);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      const p = (r: number, y: number): Point => [Math.sin(a) * r, y, Math.cos(a) * r];
      c.beam(p(0.16, 0.16), p(0.36, 0.03), 0.09, ink);
      if (!c.low) c.beam(p(0.36, 0.03), p(0.47, 0.12), 0.07, "#ff6a47");
    }
  });
}

/** 屋上に 大きな 看板が ある 食べ物の 店。 */
export function signShop(c: Craft, s: Signs, sign: SignKey, awning: string, wall: string) {
  terrace(c);
  shop(c, awning, wall, "#46506a", false);
  c.box(0, 0.93, 0.13, 0.84, 0.6, 0.08, "#2b2f45", 0.9, 0.015);
  s.add(c, sign, 0, 0.93, 0.176, 0.77, 0.53);
  for (const k of [-1, 1]) c.box(k * 0.41, 0.93, 0.18, 0.026, 0.6, 0.026, "!#ffd85c");
  lanterns(c, [-0.42, 0.6, 0.34], [0.42, 0.6, 0.34], 6, 0.048);
}

/** 通天閣。足の アーチ・細く なる 鉄の 塔・たての 看板・丸い 展望台・先の 灯り。 */
export function tsutenkaku(c: Craft, s: Signs) {
  const steel = "#eef1f4",
    truss = "#9fb0c4";
  terrace(c, 0.95, 0.8);
  c.box(0, 0.055, 0, 0.66, 0.11, 0.5, "#8b5b45");
  c.pane(0, 0.06, 0.252, 0.5, 0.08, lamp);
  const levels = c.low ? 4 : 6;
  const at = (i: number, k: number, l: number): Point => {
    const t = i / levels;
    const w = 0.27 - 0.155 * t ** 0.8;
    return [k * w, 0.1 + t * 0.98, l * w * 0.86];
  };
  for (const k of [-1, 1])
    for (const l of [-1, 1]) {
      for (let i = 0; i < levels; i++) c.beam(at(i, k, l), at(i + 1, k, l), 0.05, steel);
    }
  for (let i = 0; i < levels; i++) {
    c.beam(at(i + 1, -1, 1), at(i + 1, 1, 1), 0.026, steel);
    for (const k of [-1, 1]) c.beam(at(i + 1, k, 1), at(i + 1, k, -1), 0.022, truss);
    if (i === 0) continue;
    c.beam(at(i, -1, 1), at(i + 1, 1, 1), 0.017, truss);
    c.beam(at(i, 1, 1), at(i + 1, -1, 1), 0.017, truss);
    if (!c.low) for (const k of [-1, 1]) c.beam(at(i, k, 1), at(i + 1, k, -1), 0.016, truss);
  }
  // 足の アーチ
  c.box(0, 0.262, 0, 0.62, 0.055, 0.5, "#f7d9a0", 0.86, 0.02);
  c.box(0, 0.262, 0.252, 0.56, 0.024, 0.01, "!#ff7a3c");
  // 正面と 横の たて看板
  c.box(0, 0.7, 0.2, 0.2, 0.72, 0.06, "#14264d", 0.95);
  s.add(c, "shinsekai", 0, 0.7, 0.232, 0.176, 0.69);
  for (const k of [-1, 1]) {
    c.box(k * 0.108, 0.7, 0.225, 0.018, 0.74, 0.02, k > 0 ? "!#ff5a86" : "!#4fe3ff");
    c.box(k * 0.19, 0.66, 0.01, 0.026, 0.62, 0.05, k > 0 ? "!#ffb13c" : "!#7be86a");
  }
  // 展望台と 先の 灯り
  for (const [y, r, h, ink] of [
    [1.07, 0.17, 0.04, "#7e8ea3"],
    [1.11, 0.25, 0.03, steel],
    [1.14, 0.235, 0.085, "#386a93"],
    [1.162, 0.24, 0.035, lamp],
    [1.225, 0.27, 0.035, steel],
    [1.26, 0.2, 0.075, "#d8412f"],
    [1.335, 0.225, 0.025, steel],
    [1.36, 0.14, 0.06, "#f3c14b"],
  ] as [number, number, number, string][])
    c.drum(0, y, 0, r, h, ink, c.low ? 10 : 14);
  c.drum(0, 1.42, 0, 0.07, 0.09, "!#8ef0ff", 8, 0.055);
  c.drum(0, 1.51, 0, 0.028, 0.2, steel, 6, 0.008);
  c.ball(0, 1.72, 0, 0.03, "!#ff5a4a", 1, 6);
}

/** 梅田の 空中庭園の ビル。2本の ガラスの 塔を、丸い 穴の ある 屋上が つなぐ。 */
export function skyGarden(c: Craft) {
  terrace(c, 1.1, 0.74);
  c.box(0, 0.05, 0, 0.94, 0.1, 0.5, ivory);
  const w = 0.31,
    d = 0.4,
    top = 1.16;
  for (const k of [-1, 1]) {
    shifted(c, k * 0.31, 0, 0, 1, () => {
      c.box(0, top / 2, 0, w, top, d, "#b8d8ea", 0.84, 0.015);
      for (let i = 0; i < 6; i++) {
        const y = 0.2 + i * 0.165;
        glass(c, y, w - 0.03, 0.135, d / 2 + 0.002, 3, i + k);
        glass(c, y, d - 0.04, 0.135, w / 2 + 0.002, 3, i, k);
      }
      c.box(k * (w / 2 - 0.02), top / 2, d / 2, 0.034, top, 0.03, "#8fb0c8");
    });
  }
  // 間に うかぶ エスカレーターと 橋
  c.beam([-0.16, 0.62, 0.06], [0.16, 0.95, 0.06], 0.036, "#dbe9f3");
  c.beam([0.16, 0.62, -0.08], [-0.16, 0.95, -0.08], 0.036, "#c0d3e2");
  c.box(0, 0.52, 0, 0.34, 0.04, 0.12, "#dbe9f3");
  // 屋上: 四角い 板の まん中に 丸い 穴
  const n = c.low ? 12 : 20,
    W = 0.5,
    D = 0.27,
    r = 0.15;
  const edge = (i: number): [number, number] => {
    const a = (i / n) * Math.PI * 2,
      s = Math.sin(a),
      q = Math.cos(a);
    const m = Math.min(W / Math.max(1e-6, Math.abs(s)), D / Math.max(1e-6, Math.abs(q)));
    return [s * m, q * m];
  };
  const hole = (i: number): [number, number] => {
    const a = (i / n) * Math.PI * 2;
    return [Math.sin(a) * r, Math.cos(a) * r];
  };
  for (let i = 0; i < n; i++) {
    const [a, b] = edge(i),
      [e, f] = edge(i + 1),
      [g, h] = hole(i),
      [k, l] = hole(i + 1);
    for (const [y, ink, light] of [
      [top + 0.13, "#eef4f8", 1.08],
      [top, "#5d7c96", 0.7],
    ] as [number, string, number][])
      c.face(ink, light, [
        [a, y, b],
        [e, y, f],
        [k, y, l],
        [g, y, h],
      ]);
    c.face("#cfe0ec", b > 0 ? 1.02 : 0.78, [
      [a, top, b],
      [e, top, f],
      [e, top + 0.13, f],
      [a, top + 0.13, b],
    ]);
    c.face("#7fa3bd", 0.8, [
      [g, top, h],
      [k, top, l],
      [k, top + 0.13, l],
      [g, top + 0.13, h],
    ]);
    c.beam([g, top + 0.15, h], [k, top + 0.15, l], 0.03, "!#ffd98a");
  }
  c.pane(0, top + 0.065, D + 0.004, 0.9, 0.055, "#4d86ad");
}

/** あべのの 高い ビル。段に なった 高い ガラスの 塔。 */
export function glassTower(c: Craft) {
  terrace(c);
  for (const [w, d, y, h, rows] of [
    [0.76, 0.56, 0, 0.52, 3],
    [0.62, 0.47, 0.52, 0.48, 3],
    [0.46, 0.38, 1, 0.5, 3],
  ] as [number, number, number, number, number][]) {
    c.box(0, y + h / 2, 0, w, h, d, "#a9cfe6", 0.88, 0.012);
    for (let i = 0; i < rows; i++) {
      const v = y + ((i + 0.5) * h) / rows;
      glass(c, v, w - 0.04, h / rows - 0.03, d / 2 + 0.002, Math.round(w * 7), i + rows);
      for (const k of [-1, 1]) glass(c, v, d - 0.04, h / rows - 0.03, w / 2 + 0.002, 3, i + 1, k);
    }
    c.box(0, y + h, 0, w + 0.025, 0.022, d + 0.025, white);
  }
  c.pane(0, 0.1, 0.29, 0.4, 0.16, lamp);
  c.box(0, 1.53, 0, 0.3, 0.05, 0.22, "#7ea2bb");
  for (const k of [-1, 1]) c.box(k * 0.12, 1.6, 0, 0.012, 0.12, 0.012, "!#ff6a4a");
}

/** 梅田の 赤い 観覧車。ビルの 屋上に のって いる。 */
export function rooftopWheel(c: Craft) {
  terrace(c, 1.08, 0.8);
  c.box(0, 0.22, 0, 0.92, 0.44, 0.54, "#e2382f", 0.82, 0.02);
  glass(c, 0.27, 0.8, 0.2, 0.272, 6, 2);
  c.pane(0, 0.09, 0.273, 0.8, 0.12, lamp);
  for (const k of [-1, 1]) glass(c, 0.23, 0.44, 0.28, 0.462, 3, 1, k);
  c.box(0, 0.44, 0, 0.96, 0.03, 0.58, ivory);
  shifted(c, 0, 0.41, 0.02, 0.94, () => wheel(c));
}

/** 商店街。丸い ガラスの 屋根の 下に 店が ならび、入口に 大きな 看板。 */
export function arcade(c: Craft, s: Signs) {
  terrace(c, 1.24, 0.92);
  const d = 0.4,
    r = 0.33,
    base = 0.44;
  for (const k of [-1, 1]) {
    c.box(k * 0.45, 0.24, 0, 0.26, 0.48, 0.78, k > 0 ? "#ffd9a6" : "#f3b98f", 0.84);
    c.box(k * 0.45, 0.5, 0, 0.3, 0.045, 0.82, "#4c7b74");
    c.pane(k * 0.45, 0.16, 0.393, 0.2, 0.22, lamp);
    c.pane(k * 0.45, 0.37, 0.393, 0.2, 0.1, "#5b9cc4");
    c.face(k > 0 ? "#e8483a" : "#2a9d8f", 1, [
      [k * 0.45 - 0.13, 0.25, 0.5],
      [k * 0.45 + 0.13, 0.25, 0.5],
      [k * 0.45 + 0.13, 0.31, 0.39],
      [k * 0.45 - 0.13, 0.31, 0.39],
    ]);
  }
  c.pane(0, 0.2, -0.36, 0.64, 0.4, "#ffcf83");
  const n = c.low ? 6 : 10;
  const p = (i: number, z: number): Point => [
    Math.cos((i / n) * Math.PI) * r,
    base + Math.sin((i / n) * Math.PI) * 0.24,
    z,
  ];
  for (let i = 0; i < n; i++) {
    c.face(i % 2 ? "#a8dcf0" : "#d3f1fb", 0.8 + 0.3 * Math.sin(((i + 0.5) / n) * Math.PI), [
      p(i, d),
      p(i + 1, d),
      p(i + 1, -d),
      p(i, -d),
    ]);
    for (const z of c.low ? [d] : [d, 0, -d]) c.beam(p(i, z), p(i + 1, z), 0.028, "#f8fbff");
  }
  c.box(0, 0.47, 0.42, 0.78, 0.23, 0.045, "#8f2a22", 0.95, 0.01);
  s.add(c, "banner", 0, 0.47, 0.446, 0.74, 0.19);
  lanterns(c, [-0.32, 0.36, 0.42], [0.32, 0.36, 0.42], 5, 0.04);
}

/** だんじり（大阪・岸和田の 祭りの 車）。 */
export function danjiri(c: Craft) {
  for (const k of [-1, 1])
    for (const z of [-0.26, 0.26]) {
      c.box(k * 0.2, 0.08, z, 0.06, 0.16, 0.16, "#5a3522", 0.9, 0.05);
    }
  c.box(0, 0.2, 0, 0.42, 0.12, 0.86, "#a8602f");
  c.box(0, 0.36, 0, 0.36, 0.22, 0.72, "#c98343");
  c.pane(0, 0.36, 0.365, 0.28, 0.16, gold);
  for (const k of [-1, 1]) c.pane(k * 0.185, 0.36, 0, 0.6, 0.15, "!#ffb43a", k);
  // 前と 後ろの 2つの 屋根。むねと ふちは 金
  for (const [y, z, w, d] of [
    [0.48, -0.2, 0.6, 0.5],
    [0.56, 0.2, 0.66, 0.54],
  ] as [number, number, number, number][])
    shifted(c, 0, y, z, 1, () => {
      c.box(0, -0.01, 0, w, 0.03, d, "!#f2b63c");
      c.frustum(0, 0.005, 0, w * 1.02, d * 1.02, w * 0.5, 0.05, 0.17, "#7d4126", 0.9);
      c.box(0, 0.185, 0, w * 0.6, 0.035, 0.075, "!#f2b63c");
      if (!c.low)
        for (const k of [-1, 1]) c.drum(k * w * 0.4, -0.13, d * 0.42, 0.035, 0.09, "!#ff5a3c", 6);
    });
  for (const k of [-1, 1]) c.beam([k * 0.14, 0.2, 0.43], [k * 0.12, 0.17, 1], 0.03, "#f8efe0");
  // 引く 人たち
  for (let i = 0; i < (c.low ? 2 : 6); i++) {
    const x = (i % 2 ? 1 : -1) * 0.13,
      z = 0.6 + Math.floor(i / 2) * 0.17;
    c.box(x * 1.7, 0.1, z, 0.08, 0.2, 0.07, i % 3 ? "#2b5fb0" : "#d8392e");
    c.ball(x * 1.7, 0.25, z, 0.05, "#ffcfa6", 1, 6);
  }
}

/** 神戸の 港の 赤い 塔。まん中が 細い、つづみの 形。 */
export function portTower(c: Craft) {
  terrace(c, 0.9, 0.78);
  // 広場: 石だたみ・花だん・海がわの 手すり
  const cols = c.low ? 0 : 8,
    lines = 7;
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < lines; j++) {
      if ((i + j) % 2) continue;
      const x = -0.38 + (0.76 * i) / cols,
        z = -0.31 + (0.62 * j) / lines,
        w = 0.76 / cols,
        d = 0.62 / lines;
      c.face("#d9a98a", 1.05, [
        [x, 0.008, z + d],
        [x + w, 0.008, z + d],
        [x + w, 0.008, z],
        [x, 0.008, z],
      ]);
    }
  for (const k of c.low ? [] : [-1, 1]) {
    c.box(k * 0.33, 0.03, 0.26, 0.15, 0.05, 0.1, "#9a6a4d");
    c.box(k * 0.33, 0.066, 0.26, 0.13, 0.035, 0.08, "#57a043", 0.8, 0.02);
    for (const dx of [-0.04, 0, 0.04])
      c.box(k * 0.33 + dx, 0.09, 0.265, 0.022, 0.018, 0.022, dx ? "#ff8fb8" : "#fff0a8");
    c.beam([k * 0.21, 0.085, 0.345], [k * 0.4, 0.085, 0.345], 0.012, white);
    for (const x of [0.21, 0.305, 0.4]) c.box(k * x, 0.045, 0.345, 0.014, 0.08, 0.014, white);
  }
  c.drum(0, 0, 0, 0.3, 0.1, white, 12, 0.28);
  c.pane(0, 0.06, 0.29, 0.26, 0.06, lamp);
  const n = c.low ? 10 : 16,
    H = 1.12;
  const p = (i: number, t: number, turn: number): Point => {
    const a = (i / n) * Math.PI * 2 + turn * (t - 0.5) * 1.7;
    const r = 0.092 + 0.115 * (2 * t - 1) ** 2;
    return [Math.sin(a) * r, 0.1 + t * H, Math.cos(a) * r];
  };
  c.drum(0, 0.1, 0, 0.07, H, "#fbe3d6", 8);
  const cut = c.low ? 4 : 6;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < cut; j++)
      for (const turn of c.low ? [1] : [1, -1])
        c.beam(
          p(i, j / cut, turn),
          p(i, (j + 1) / cut, turn),
          turn > 0 ? 0.021 : 0.015,
          turn > 0 ? "#ee3a2e" : "#c92c28",
        );
  for (const [y, r, h, ink] of [
    [1.2, 0.235, 0.035, white],
    [1.235, 0.225, 0.09, "#406d90"],
    [1.255, 0.23, 0.035, lamp],
    [1.325, 0.25, 0.03, white],
    [1.355, 0.2, 0.05, "#ee3a2e"],
  ] as [number, number, number, string][])
    c.drum(0, y, 0, r, h, ink, 12);
  c.drum(0, 1.405, 0, 0.02, 0.2, white, 6, 0.006);
}

/** 京都の 金の お寺。1階は 木と 白い かべ、2階と 3階は 金。 */
export function goldenHall(c: Craft) {
  c.box(0, 0.02, 0, 0.98, 0.06, 0.8, "#c9b79e", 0.8, 0.05);
  c.box(0, 0.15, 0, 0.72, 0.22, 0.54, ivory);
  for (let i = -3; i <= 3; i++) c.box(i * 0.113, 0.15, 0.276, 0.024, 0.22, 0.024, "#7a4a2c");
  for (const i of [-2, 0, 2]) c.pane(i * 0.113, 0.14, 0.274, 0.18, 0.15, "#5b4334");
  c.box(0, 0.27, 0, 0.84, 0.028, 0.66, "#8a5a34");
  c.box(0, 0.4, 0, 0.7, 0.22, 0.52, "!#f8bf33");
  for (let i = -2; i <= 2; i++) c.pane(i * 0.13, 0.4, 0.263, 0.09, 0.13, "#c07f16");
  for (const k of [-1, 1]) {
    c.beam([-0.4, 0.33, k * 0.32], [0.4, 0.33, k * 0.32], 0.016, "#ffd766");
    c.pane(k * 0.353, 0.4, 0, 0.36, 0.12, "#d99a22", k);
  }
  eaves(c, 0.51, 0.98, 0.8, 0.12, "#a27b4c", "!#ffd45c", 0.04);
  c.box(0, 0.68, 0, 0.44, 0.18, 0.36, "!#ffcb3d");
  for (const i of [-1, 1]) c.pane(i * 0.11, 0.68, 0.183, 0.1, 0.12, "#b87714");
  eaves(c, 0.77, 0.7, 0.6, 0.18, "#a27b4c", "!#ffd45c", 0.05);
  c.beam([0, 0.95, 0], [0, 1.09, 0], 0.03, gold);
  c.beam([-0.07, 1.12, 0], [0.07, 1.05, 0], 0.03, gold);
}

/** 奈良の 大仏の お寺。横に 長い 大きな 二重の 屋根。 */
export function greatTemple(c: Craft) {
  c.box(0, 0.03, 0, 1.36, 0.08, 0.86, "#d8c5a6", 0.8, 0.03);
  steps(c, 0.44, 0.5);
  c.box(0, 0.23, 0, 1.06, 0.34, 0.56, "#fff6e4");
  for (let i = -4; i <= 4; i++) c.box(i * 0.127, 0.23, 0.286, 0.034, 0.34, 0.03, "#8d4a2c");
  c.box(0, 0.33, 0.29, 1.06, 0.03, 0.03, "#8d4a2c");
  c.pane(0, 0.18, 0.304, 0.2, 0.22, "#4a2a20");
  eaves(c, 0.4, 1.42, 0.92, 0.17, "#4f5f70", "#33404f", 0.05);
  c.box(0, 0.6, 0, 0.8, 0.15, 0.42, "#fff6e4");
  for (let i = -3; i <= 3; i++) c.box(i * 0.12, 0.6, 0.214, 0.026, 0.15, 0.02, "#8d4a2c");
  eaves(c, 0.67, 1.14, 0.72, 0.27, "#4f5f70", "#33404f", 0.06);
  for (const k of [-1, 1]) c.beam([k * 0.25, 0.94, 0], [k * 0.29, 1.05, 0], 0.045, gold);
}

/** 奈良の 鹿。 */
export function deer(c: Craft) {
  const fur = "#c98548";
  c.box(0, 0.34, 0, 0.24, 0.24, 0.56, fur, 0.8, 0.06);
  c.box(0, 0.33, -0.29, 0.12, 0.14, 0.05, "#fffaf0");
  for (const x of [-0.08, 0.08])
    for (const z of [-0.2, 0.2]) c.box(x, 0.12, z, 0.05, 0.24, 0.05, "#a9683a");
  c.beam([0, 0.42, 0.24], [0, 0.66, 0.36], 0.12, fur);
  c.box(0, 0.72, 0.42, 0.14, 0.14, 0.24, fur, 0.85, 0.04);
  c.box(0, 0.69, 0.55, 0.05, 0.05, 0.03, "#2b2430");
  for (const k of [-1, 1]) {
    c.beam([k * 0.05, 0.78, 0.36], [k * 0.13, 0.98, 0.32], 0.03, "#7a5232");
    c.beam([k * 0.1, 0.9, 0.34], [k * 0.19, 0.95, 0.4], 0.024, "#7a5232");
    for (const z of [-0.12, 0.08]) c.box(k * 0.122, 0.4, z, 0.01, 0.05, 0.05, "#fff3da");
  }
}

/** 京都の 赤い 鳥居 1つ（ならべて 道に する）。 */
export function gate(c: Craft) {
  const red = "#f0431f";
  for (const k of [-1, 1]) {
    c.box(k * 0.36, 0.4, 0, 0.1, 0.8, 0.1, red);
    c.box(k * 0.36, 0.05, 0, 0.125, 0.12, 0.125, dark);
  }
  c.box(0, 0.68, 0, 0.92, 0.07, 0.07, red);
  c.box(0, 0.83, 0, 1.04, 0.08, 0.13, "#dc3218");
  c.box(0, 0.872, 0, 1.1, 0.018, 0.14, dark);
  c.box(0, 0.892, 0, 1.12, 0.026, 0.15, "#ff5a33");
}

/** 神戸の 異人館。れんがの かべ・急な 屋根・風見鶏。 */
export function brickHouse(c: Craft) {
  terrace(c);
  c.box(0, 0.24, 0, 0.7, 0.48, 0.5, "#b4553c", 0.82, 0.01);
  c.box(0, 0.245, 0, 0.72, 0.026, 0.52, ivory);
  for (const x of [-0.23, 0.23]) {
    c.pane(x, 0.13, 0.253, 0.13, 0.15, lamp);
    c.pane(x, 0.36, 0.253, 0.13, 0.14, "#8fd0ec");
  }
  c.box(0, 0.13, 0.256, 0.14, 0.24, 0.02, "#2d6b5c");
  eaves(c, 0.48, 0.86, 0.66, 0.27, "#3f5f63", "#27454b", 0.01);
  c.box(0.26, 0.42, 0.16, 0.24, 0.84, 0.24, "#c0624a");
  c.pane(0.26, 0.62, 0.283, 0.1, 0.16, lamp);
  c.frustum(0.26, 0.84, 0.16, 0.32, 0.32, 0.02, 0.02, 0.22, "#3f5f63");
  c.beam([0.26, 1.04, 0.16], [0.26, 1.18, 0.16], 0.014, dark);
  c.box(0.27, 1.18, 0.16, 0.12, 0.07, 0.02, gold);
  roofDeck(c, 0.004, 0.2, 0.1, "#a88b72");
}

/** 旅客機（機首は +x）。空港と、空を 飛ぶ 1機で 使う。 */
export function airplane(c: Craft) {
  const n = c.low ? 8 : 12;
  const ring = (x: number, r: number, i: number): Point => [
    x,
    Math.cos((i / n) * Math.PI * 2) * r,
    Math.sin((i / n) * Math.PI * 2) * r,
  ];
  const body: [number, number][] = [
    [0.52, 0.012],
    [0.47, 0.05],
    [0.36, 0.076],
    [-0.28, 0.076],
    [-0.52, 0.022],
  ];
  for (let j = 0; j + 1 < body.length; j++)
    for (let i = 0; i < n; i++) {
      const [a, r] = body[j]!,
        [b, q] = body[j + 1]!;
      const up = Math.cos(((i + 0.5) / n) * Math.PI * 2);
      c.face(up < -0.35 ? "#cfdbe6" : "#ffffff", 0.88 + up * 0.16, [
        ring(a, r, i),
        ring(a, r, i + 1),
        ring(b, q, i + 1),
        ring(b, q, i),
      ]);
    }
  for (const k of [-1, 1]) {
    for (const [x0, x1, x2, x3, reach, y0, y1, ink] of [
      [0.13, -0.1, -0.22, -0.13, 0.54, -0.03, 0.03, "#e6eef5"],
      [-0.38, -0.48, -0.53, -0.47, 0.2, 0.02, 0.04, "#e6eef5"],
    ] as [number, number, number, number, number, number, number, string][])
      for (const lift of [0, 0.014])
        c.face(ink, lift ? 1.05 : 0.72, [
          [x0, y0 + lift, k * 0.05],
          [x1, y0 + lift, k * 0.05],
          [x2, y1 + lift, k * reach],
          [x3, y1 + lift, k * reach],
        ]);
    c.box(0.06, -0.075, k * 0.23, 0.13, 0.055, 0.055, "#d8412f", 0.9, 0.02);
    c.pane(0.06, 0.018, k * 0.078, 0.6, 0.02, "#3a6fa0");
    c.face("#d8412f", k > 0 ? 1.04 : 0.86, [
      [-0.32, 0.06, k * 0.012],
      [-0.5, 0.03, k * 0.012],
      [-0.56, 0.24, k * 0.008],
      [-0.46, 0.24, k * 0.008],
    ]);
  }
  c.box(0.455, 0.032, 0, 0.05, 0.022, 0.06, "#294a70");
}

/** 船。kind: 客船・貨物船・帆の 船。 */
export function ship(c: Craft, kind: "ferry" | "cargo" | "sail") {
  if (kind === "sail") {
    c.frustum(0, 0, 0, 0.42, 0.1, 0.54, 0.17, 0.08, "#ffffff", 0.7, 0.04);
    c.beam([0, 0.06, 0], [0, 0.72, 0], 0.018, "#8a5a3a");
    for (const k of [-1, 1])
      c.face(k > 0 ? "#fff8ea" : "#ff7f5c", 1.05, [
        [k * 0.02, 0.12, 0],
        [k * 0.28, 0.13, 0.03],
        [k * 0.02, k > 0 ? 0.7 : 0.6, 0],
      ]);
    return;
  }
  const cargo = kind === "cargo";
  c.frustum(0, 0, 0, 1.02, 0.24, 1.2, 0.32, 0.14, cargo ? "#b8362c" : "#1d4f94", 0.7, 0.09);
  c.box(0, 0.146, 0, 1.17, 0.02, 0.3, white, 0.9, 0.09);
  if (cargo) {
    const inks = ["#e8892c", "#2f8f86", "#3d72b8", "#d9a92f", "#c6473c"];
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 2; j++)
        c.box(
          0.36 - i * 0.18,
          0.21 + j * 0.1,
          0,
          0.16,
          0.094,
          0.25 - j * 0.02,
          inks[(i * 2 + j * 3) % 5]!,
        );
    c.box(-0.44, 0.28, 0, 0.16, 0.26, 0.26, white);
    c.pane(-0.355, 0.36, 0, 0.2, 0.05, dark, 1);
    c.box(-0.5, 0.45, 0, 0.07, 0.1, 0.08, "#d8412f");
  } else {
    c.box(-0.04, 0.2, 0, 0.86, 0.1, 0.26, white, 0.9, 0.05);
    c.box(-0.06, 0.29, 0, 0.66, 0.08, 0.22, white, 0.9, 0.05);
    for (const [y, w] of [
      [0.205, 0.76],
      [0.292, 0.58],
    ] as [number, number][])
      for (const z of [0.133 - (y > 0.25 ? 0.02 : 0), -0.133 + (y > 0.25 ? 0.02 : 0)])
        c.pane(-0.05, y, z, w, 0.036, "#3c78a8");
    c.box(0.2, 0.36, 0, 0.12, 0.07, 0.16, white);
    c.drum(-0.2, 0.33, 0, 0.055, 0.12, "#e8892c", 8);
  }
}
