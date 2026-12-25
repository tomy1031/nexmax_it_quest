import * as T from "three";
import { Craft, earth, rad, type Point, type Site } from "./craft";
import { PLANET_RADIUS as R } from "./planet-layout";
import { coast } from "./coast";
import { river, type Shadow } from "./quays";
import { airplane, portTower, ship } from "./landmarks";

/**
 * 地球儀の 上（北）と 下（南）。
 * 北 = 大阪の 古墳（かぎの 穴の 形の 大きな お墓）と 森。南 = 大阪湾（海・空港の 島・船・長い つり橋）。
 * 水は 全部 1つの 形に まとめ、water.ts の 材料で ゆっくり 光らせる。
 */

/** 中心から 東へ u・北へ v だけ 動いた 点（球に そわせる。長さは 地球儀の 単位）。 */
export function patch([lon, lat]: Site, turn = 0) {
  const n = earth([lon, lat]).normalize();
  const east = new T.Vector3(Math.cos(lon * rad), 0, -Math.sin(lon * rad));
  const north = new T.Vector3().crossVectors(n, east);
  const q = new T.Quaternion().setFromAxisAngle(n, turn * rad);
  east.applyQuaternion(q);
  north.applyQuaternion(q);
  return (u: number, v: number, h: number): Point =>
    n
      .clone()
      .multiplyScalar(R)
      .addScaledVector(east, u)
      .addScaledVector(north, v)
      .setLength(R + h)
      .toArray();
}

/** 水の 面。角ごとに 色を つける。 */
export class Water {
  private pos: number[] = [];
  private rgb: number[] = [];
  private index: number[] = [];
  private ink = new Map<string, T.Color>();
  private night: boolean;
  constructor(night: boolean) {
    this.night = night;
  }
  color(c: string) {
    let v = this.ink.get(c);
    if (!v) {
      v = new T.Color(c);
      if (this.night) v.multiply(new T.Color(0.16, 0.24, 0.46));
      this.ink.set(c, v);
    }
    return v;
  }
  face(points: Point[], inks: T.Color[]) {
    const s = this.pos.length / 3;
    points.forEach((p, i) => {
      this.pos.push(...p);
      const k = inks[i]!;
      this.rgb.push(k.r, k.g, k.b);
      if (i > 1) this.index.push(s, s + i - 1, s + i);
    });
  }
  build() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.rgb, 3));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    return g;
  }
}

/** 道頓堀川。岸は 濃く、まん中は 明るい。 */
export function riverWater(w: Water, low: boolean) {
  const step = low ? 4 : 2;
  const bands = [
    [-5.7, "#0f5f95"],
    [-4.6, "#1786bd"],
    [-2.2, "#2cabd9"],
    [0, "#4cc6e8"],
    [2.2, "#2cabd9"],
    [4.6, "#1786bd"],
    [5.7, "#0f5f95"],
  ].filter((_, i) => !low || i % 2 === 0 || i === 3) as [number, string][];
  const at = (lon: number, off: number) => {
    const slope = (river(lon + 0.1) - river(lon - 0.1)) * 5;
    return earth([lon, river(lon) + off * Math.hypot(1, slope)], 0.005).toArray() as Point;
  };
  for (let x = -180; x < 180; x += step)
    for (let i = 0; i + 1 < bands.length; i++) {
      const [a, ca] = bands[i]!,
        [b, cb] = bands[i + 1]!;
      const p = w.color(ca),
        q = w.color(cb);
      w.face([at(x, a), at(x + step, a), at(x + step, b), at(x, b)], [p, p, q, q]);
    }
}

/** 大阪湾。岸の 近くは 明るい 色、沖は 深い 青。 */
function sea(c: Craft, w: Water) {
  const step = c.low ? 9 : 4.5;
  const rings: [number, string][] = [
    [0, "#eafffb"],
    [0.02, "#a5efe8"],
    [0.07, "#5fd3de"],
    [0.18, "#33b3d8"],
    [0.4, "#1e8dc6"],
    [0.7, "#1a7ab8"],
    [1, "#1a7ab8"],
  ];
  const at = (lon: number, t: number): Point => {
    const from = coast(lon) - 0.55;
    return earth(
      [lon, from + (-90 - from) * t],
      0.005 + 0.006 * Math.min(1, t * 6),
    ).toArray() as Point;
  };
  // 沖は 面が 広いので、球の 下に しずまないように 細かく 分ける
  const cuts: [number, T.Color][] = [];
  for (let i = 0; i + 1 < rings.length; i++) {
    const [a, ca] = rings[i]!,
      [b, cb] = rings[i + 1]!;
    const n = Math.ceil((b - a) / (c.low ? 0.16 : 0.1));
    for (let j = 0; j < n; j++)
      cuts.push([
        a + ((b - a) * j) / n,
        w
          .color(ca)
          .clone()
          .lerp(w.color(cb), j / n),
      ]);
  }
  cuts.push([1, w.color(rings.at(-1)![1])]);
  for (let x = -180; x < 180; x += step)
    for (let i = 0; i + 1 < cuts.length; i++) {
      const [a, p] = cuts[i]!,
        [b, q] = cuts[i + 1]!;
      w.face([at(x, b), at(x + step, b), at(x + step, a), at(x, a)], [q, q, p, p]);
    }
  // 岸の 石の ふち
  c.m.identity();
  const wall = (lon: number, off: number, h: number) =>
    earth([lon, coast(lon) + off], h).toArray() as Point;
  for (let x = -180; x < 180; x += step) {
    const y = x + step - 0.12;
    c.face("#fff2d9", 1, [
      wall(x, -0.6, 0.028),
      wall(y, -0.6, 0.028),
      wall(y, 0.9, 0.028),
      wall(x, 0.9, 0.028),
    ]);
    c.face("#c9ad94", 0.9, [
      wall(x, -0.6, 0),
      wall(y, -0.6, 0),
      wall(y, -0.6, 0.028),
      wall(x, -0.6, 0.028),
    ]);
  }
}

type Ground = (u: number, v: number, h: number) => Point;
/** ふちの ならび（u,v）を d だけ 外へ 広げる。 */
function grow(line: Site[], d: number): Site[] {
  const n = line.length;
  return line.map(([x, y], i) => {
    const [a, b] = line[(i + n - 1) % n]!,
      [e, f] = line[(i + 1) % n]!;
    const dx = e - a,
      dy = f - b,
      l = Math.hypot(dx, dy) || 1;
    return [x + (dy / l) * d, y - (dx / l) * d];
  });
}
function slab(
  c: Craft,
  g: Ground,
  outer: Site[],
  h0: number,
  inner: Site[],
  h1: number,
  ink: string,
) {
  const n = outer.length;
  for (let i = 0; i < n; i++) {
    const [a, b] = outer[i]!,
      [e, f] = outer[(i + 1) % n]!,
      [p, q] = inner[i]!,
      [r, s] = inner[(i + 1) % n]!;
    // 日は 左上。かげの 側は 暗く
    const light = 0.95 - 0.2 * Math.sin(Math.atan2(f - b, e - a) + 0.7);
    c.face(ink, light, [g(a, b, h0), g(e, f, h0), g(r, s, h1), g(p, q, h1)]);
  }
}
/** ふちで 囲まれた 上の 面（まん中から 広げる。細い 首の 所が あるので 扇に しない）。 */
function lid(c: Craft, g: Ground, line: Site[], h: number, ink: string, light = 1.06) {
  const n = line.length;
  // 左右 対称の 形なので、同じ 高さの 右と 左を つなぐ
  for (let i = 0; i < n / 2 - 1; i++) {
    const a = line[i]!,
      b = line[i + 1]!,
      e = line[n - 2 - i]!,
      f = line[n - 1 - i]!;
    c.face(ink, light, [g(...a, h), g(...b, h), g(...e, h), g(...f, h)]);
  }
}

/** 古墳の ふち。丸い 後ろ（北）と、広がる 前（南）。右半分 → 左半分の 順。 */
function keyhole(): Site[] {
  const right: Site[] = [];
  const r = 0.165,
    cy = 0.13;
  for (let i = 0; i <= 9; i++) {
    const a = (i / 9) * 2.62;
    right.push([Math.max(0.004, Math.sin(a) * r), cy + Math.cos(a) * r]);
  }
  right.push([0.098, -0.075], [0.132, -0.18], [0.172, -0.295], [0.004, -0.3]);
  const left = right.map(([x, y]): Site => [-x, y]).reverse();
  return [...right, ...left].reverse();
}

export const KOFUN: Site = [0, 77];
function kofun(c: Craft, w: Water) {
  const g = patch(KOFUN);
  c.m.identity();
  const mound = keyhole();
  const water = (line: Site[], inner: Site[], ink: string, rim: string) => {
    const p = w.color(rim),
      q = w.color(ink);
    const n = line.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      w.face(
        [
          g(...line[i]!, 0.017),
          g(...line[j]!, 0.017),
          g(...inner[j]!, 0.017),
          g(...inner[i]!, 0.017),
        ],
        [p, p, q, q],
      );
    }
  };
  const o = [0.2, 0.17, 0.135, 0.115, 0.022].map((d) => grow(mound, d));
  // 外の 道 → 外の ほり → 土手 → 内の ほり → 古墳
  slab(c, g, grow(mound, 0.235), 0, grow(mound, 0.225), 0.03, "#e8cfa6");
  slab(c, g, grow(mound, 0.225), 0.03, o[0]!, 0.03, "#ffe9be");
  slab(c, g, o[0]!, 0.03, grow(mound, 0.195), 0.012, "#a68b6e");
  water(grow(mound, 0.197), grow(mound, 0.165), "#2aa3cf", "#1779ab");
  slab(c, g, o[1]!, 0.012, grow(mound, 0.16), 0.034, "#6da23a");
  slab(c, g, grow(mound, 0.16), 0.034, o[2]!, 0.034, "#8cc244");
  slab(c, g, o[2]!, 0.034, grow(mound, 0.128), 0.012, "#5f8f36");
  water(grow(mound, 0.13), o[4]!, "#38b9de", "#1779ab");
  slab(c, g, o[4]!, 0.012, grow(mound, 0.008), 0.045, "#4c8a34");
  slab(c, g, grow(mound, 0.008), 0.045, grow(mound, -0.018), 0.05, "#a4d04c");
  slab(c, g, grow(mound, -0.018), 0.05, grow(mound, -0.05), 0.098, "#3f8a36");
  lid(c, g, grow(mound, -0.05), 0.098, "#76b83e");
}
/** 古墳の 上と 土手に 植える 木（経度・緯度・大きさ・種類）。 */
export function kofunTrees(): [Point, number][] {
  const g = patch(KOFUN);
  const list: [Point, number][] = [];
  // 古墳の 形が 見えるように、上の 木は 小さく 少なめ
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4,
      r = 0.034 * Math.sqrt(i);
    list.push([g(Math.cos(a) * r, 0.13 + Math.sin(a) * r, 0.09), 0.075 + (i % 3) * 0.012]);
  }
  for (const [u, v] of [
    [-0.02, -0.04],
    [0.03, -0.11],
    [-0.05, -0.17],
    [0.07, -0.21],
    [-0.07, -0.23],
  ] as Site[])
    list.push([g(u, v, 0.088), 0.07]);
  return list;
}
/** 古墳の 外の ほりの まわりの 森（経度・緯度・大きさ）。 */
export function kofunForest(low: boolean): [number, number, number][] {
  const g = patch(KOFUN);
  const list: [number, number, number][] = [];
  const around = low ? 24 : 38;
  for (let i = 0; i < around; i++) {
    const a = (i / around) * Math.PI * 2 + 0.05,
      far = 1 + (i % 3) * 0.17;
    const u = Math.sin(a) * 0.5 * far,
      v = -0.02 + Math.cos(a) * 0.63 * far;
    // 南（城の 側）は 道を あける
    if (v < -0.4 && Math.abs(u) < 0.14) continue;
    const [x, y, z] = g(u, v, 0);
    list.push([Math.atan2(x, z) / rad, Math.asin(y / R) / rad, 0.17 + ((i * 7) % 5) * 0.02]);
  }
  return list;
}

/** 宇治の お茶の 畑。丸い うねが ならぶ（京都の 金の お寺の 後ろ）。 */
export const TEA: Site = [172, 71];
function teaField(c: Craft) {
  const g = patch(TEA);
  c.m.identity();
  const n = c.low ? 5 : 9;
  for (let row = -4; row <= 4; row++) {
    const v = row * 0.052,
      half = 0.33 * Math.sqrt(1 - (row / 5.4) ** 2);
    for (let i = 0; i < n; i++) {
      const at = (k: number, off: number, h: number) => {
        const u = -half + (2 * half * k) / n;
        return g(u, v + off + 0.022 * Math.sin(u * 7), h);
      };
      const j = i + 0.94;
      for (const [a, b, ink, light] of [
        [-0.019, -0.012, "#3f9138", 0.86],
        [-0.012, 0.012, "#78c544", 1.08],
        [0.012, 0.019, "#3f9138", 0.7],
      ] as [number, number, string, number][]) {
        const ha = Math.abs(a) > 0.015 ? 0 : 0.03,
          hb = Math.abs(b) > 0.015 ? 0 : 0.03;
        c.face(ink, light, [at(i, a, ha), at(j, a, ha), at(j, b, hb), at(i, b, hb)]);
      }
    }
  }
}

/** 海に うかぶ 空港の 島。滑走路・ターミナル・管制塔・飛行機・岸への 橋。 */
export const AIRPORT: Site = [4, -73];
function airport(c: Craft) {
  const g = patch(AIRPORT, -8);
  c.m.identity();
  const L = 0.44,
    D = 0.17;
  const rect = (x: number, y: number, r: number): Site[] => [
    [x, -y + r],
    [x, y - r],
    [x - r, y],
    [-x + r, y],
    [-x, y - r],
    [-x, -y + r],
    [-x + r, -y],
    [x - r, -y],
  ];
  const deck = 0.034;
  slab(c, g, rect(L + 0.03, D + 0.03, 0.05), 0.002, rect(L, D, 0.05), deck, "#e6cfae");
  const tile = (u: number, v: number, w: number, h: number, ink: string, up = 0.001) => {
    // 球に そうように、横に 長い 面は 分ける
    const n = Math.max(1, Math.ceil(w / 0.12));
    for (let i = 0; i < n; i++) {
      const a = u - w / 2 + (w * i) / n,
        b = a + w / n;
      c.face(ink, 1, [
        g(a, v - h / 2, deck + up),
        g(b, v - h / 2, deck + up),
        g(b, v + h / 2, deck + up),
        g(a, v + h / 2, deck + up),
      ]);
    }
  };
  tile(0, 0, 2 * L - 0.04, 2 * D, "#8cc152", 0);
  for (const k of [-1, 1]) tile(k * (L - 0.025), 0, 0.05, 2 * D - 0.1, "#8cc152", 0);
  tile(0, 0.085, 0.72, 0.13, "#c9d2da", 0.002);
  tile(0, -0.09, 0.8, 0.072, "#4d5866", 0.002);
  for (let i = -5; i <= 5; i++) tile(i * 0.062, -0.09, 0.034, 0.007, "#ffffff", 0.004);
  for (const k of [-1, 1])
    for (const j of [-2, -1, 0, 1, 2])
      tile(k * 0.375, -0.09 + j * 0.0125, 0.034, 0.006, "#ffffff", 0.004);
  for (const v of [-0.13, -0.05])
    for (let i = -6; i <= 6; i++) tile(i * 0.062, v, 0.008, 0.008, "!#ffd85c", 0.005);
  // 丸い 屋根の ターミナル
  const n = c.low ? 5 : 8;
  for (let i = 0; i < 8; i++) {
    const a = -0.25 + i * 0.0625,
      b = a + 0.0625;
    for (let j = 0; j < n; j++) {
      const q = (k: number): Site => [
        0.155 - 0.075 * (k / n),
        deck + 0.02 + 0.045 * Math.sin((k / n) * Math.PI * 0.86),
      ];
      const [v0, h0] = q(j),
        [v1, h1] = q(j + 1);
      c.face(i % 2 ? "#eef5fa" : "#d5e5ef", 0.84 + 0.05 * j, [
        g(a, v0, h0),
        g(b, v0, h0),
        g(b, v1, h1),
        g(a, v1, h1),
      ]);
    }
    c.face(i % 3 ? "#4f93bd" : "!#ffe18a", 1, [
      g(a, 0.078, deck),
      g(b, 0.078, deck),
      g(b, 0.08, deck + 0.036),
      g(a, 0.08, deck + 0.036),
    ]);
  }
  const place = (u: number, v: number, h: number, yaw: number, s: number, draw: () => void) => {
    const p = new T.Vector3(...g(u, v, h));
    const x = new T.Vector3(...g(u + 0.01, v, h)).sub(p).normalize();
    const up = p.clone().normalize();
    const z = new T.Vector3().crossVectors(x, up);
    c.m = new T.Matrix4()
      .makeBasis(x, up, z)
      .setPosition(p)
      .multiply(new T.Matrix4().makeRotationY(yaw * rad))
      .multiply(new T.Matrix4().makeScale(s, s, s));
    draw();
    c.m = new T.Matrix4();
  };
  for (const [u, yaw] of [
    [-0.02, -90],
    [-0.19, -90],
    [0.15, -90],
  ].slice(0, c.low ? 1 : 3) as Site[])
    place(u, 0.022, deck + 0.02, yaw, 0.13, () => airplane(c));
  place(0.24, -0.09, deck + 0.021, 0, 0.15, () => airplane(c));
  place(0.33, 0.11, deck, 0, 0.16, () => {
    c.drum(0, 0, 0, 0.09, 0.62, "#f4f7fa", 8, 0.07);
    c.drum(0, 0.62, 0, 0.14, 0.16, "#4a88b3", 8, 0.18);
    c.drum(0, 0.78, 0, 0.19, 0.05, "#e8432f", 8);
  });
  // 岸への 長い 橋
  const from = AIRPORT[1] + 5,
    to = coast(AIRPORT[0]) + 0.4,
    lon = AIRPORT[0] - 3;
  const span = 12;
  const at = (i: number, off: number, h: number) =>
    earth(
      [
        lon + off / Math.cos((from + ((to - from) * i) / span) * rad),
        from + ((to - from) * i) / span,
      ],
      h,
    ).toArray() as Point;
  for (let i = 0; i < span; i++) {
    c.face("#dfe6ec", 1.02, [
      at(i, -0.9, 0.04),
      at(i, 0.9, 0.04),
      at(i + 1, 0.9, 0.04),
      at(i + 1, -0.9, 0.04),
    ]);
    for (const k of [-0.9, 0.9]) c.beam(at(i, k, 0.046), at(i + 1, k, 0.046), 0.008, "#8fa5b8");
    if (i % 2) c.beam(at(i, 0, 0), at(i, 0, 0.038), 0.02, "#b9c4ce");
  }
}

/** 神戸と 淡路の 間の 長い つり橋。 */
function suspension(c: Craft) {
  const a: Site = [172, coast(172) + 0.2],
    b: Site = [196, -75];
  const p = earth(a),
    q = earth(b);
  const at = (t: number, h: number): Point =>
    p
      .clone()
      .lerp(q, t)
      .setLength(R + h)
      .toArray();
  c.m.identity();
  const n = c.low ? 12 : 22;
  const cable = (t: number) => {
    if (t < 0.22) return 0.045 + (t / 0.22) ** 1.5 * 0.1;
    if (t > 0.78) return 0.045 + ((1 - t) / 0.22) ** 1.5 * 0.1;
    return 0.06 + ((t - 0.5) / 0.28) ** 2 * 0.085;
  };
  for (let i = 0; i < n; i++) {
    const t = i / n,
      u = (i + 1) / n;
    c.beam(at(t, 0.04), at(u, 0.04), 0.03, "#dfe8f0");
    c.beam(at(t, cable(t)), at(u, cable(u)), 0.013, "#8fd0c4");
    if (i) c.beam(at(t, 0.04), at(t, cable(t)), 0.006, "#c5d8e2");
  }
  for (const t of [0.22, 0.78]) {
    c.beam(at(t, 0), at(t, 0.155), 0.03, "#7cc2b4");
  }
  // 橋の 先の 島
  const g = patch([199, -78]);
  const isle = (r: number): Site[] =>
    Array.from({ length: 10 }, (_, i) => {
      const x = (i / 10) * Math.PI * 2;
      return [Math.cos(x) * r * 1.35, Math.sin(x) * r * (1 + 0.14 * Math.sin(x * 3))];
    });
  slab(c, g, isle(0.105), 0, isle(0.09), 0.02, "#ffe3ae");
  slab(c, g, isle(0.09), 0.02, isle(0.06), 0.05, "#6fb24a");
  slab(c, g, isle(0.06), 0.05, isle(0.001), 0.085, "#8fcb52");
}

const ships: [number, number, number, number, "ferry" | "cargo" | "sail"][] = [
  [-52, -64, 0.24, 24, "ferry"],
  [55, -63, 0.25, -18, "cargo"],
  [-24, -62, 0.17, 20, "sail"],
  [92, -68, 0.17, -30, "sail"],
  [128, -63, 0.25, 12, "ferry"],
  [-150, -64, 0.17, 16, "sail"],
  [-112, -65, 0.25, 14, "cargo"],
];

/** 北と 南を 1度に 作る。c は 町の 形、w は 水の 形に 足す。 */
export function poles(c: Craft, w: Water, shadows: Shadow[]) {
  riverWater(w, c.low);
  sea(c, w);
  kofun(c, w);
  teaField(c);
  airport(c);
  suspension(c);
  for (const [lon, lat, s, yaw, kind] of c.low ? ships.slice(0, 5) : ships) {
    c.at([lon, lat], yaw, -0.004, -8, s);
    ship(c, kind);
  }
  // 神戸の 港の 赤い 塔（岸に 立つ）
  c.at([-126, -45], 12, 0.05, 50, 0.52);
  portTower(c);
  shadows.push([[-126, -45], 8, 6, 2]);
}
/** 金の お寺の 前の 池・大阪城の ほりなど、丸い 水。 */
export function pond(c: Craft, w: Water, site: Site, ru: number, rv: number, hole?: Site) {
  const g = patch(site);
  c.m.identity();
  const n = c.low ? 16 : 28;
  const p = (i: number, k: number): Site => {
    const a = (i / n) * Math.PI * 2;
    const wob = hole ? 1 : 1 + 0.1 * Math.sin(a * 3 + 1);
    return [Math.cos(a) * ru * wob * k, Math.sin(a) * rv * wob * k];
  };
  const ring = (k: number) => Array.from({ length: n }, (_, i) => p(i, k));
  slab(c, g, ring(1.1), 0.004, ring(1.04), 0.022, "#c4ab90");
  slab(c, g, ring(1.04), 0.022, ring(0.98), 0.008, "#f1dcbc");
  const edge = w.color("#1779ab"),
    mid = w.color("#46c1e2");
  const inner = hole ? hole[0] : 0.001;
  for (let i = 0; i < n; i++) {
    const a = p(i, 1),
      b = p(i + 1, 1),
      e = p(i + 1, (1 + inner) / 2),
      f = p(i, (1 + inner) / 2),
      x = p(i + 1, inner),
      y = p(i, inner);
    w.face(
      [g(...a, 0.011), g(...b, 0.011), g(...e, 0.011), g(...f, 0.011)],
      [edge, edge, mid, mid],
    );
    w.face(
      [g(...f, 0.011), g(...e, 0.011), g(...x, 0.011), g(...y, 0.011)],
      [mid, mid, hole ? edge : mid, hole ? edge : mid],
    );
  }
}
