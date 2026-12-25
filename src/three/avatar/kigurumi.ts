import { Color, MathUtils, Vector3, type BufferGeometry } from "three";
import type { Kigurumi } from "@/lib/store";
import { HIP } from "@/three/avatar/body";
import {
  SKULL,
  atHeight,
  ball,
  curve,
  detailNow,
  dirOf,
  disc,
  frontOf,
  grid,
  onBody,
  onLump,
  reach,
  spline,
  tone,
  tube,
  type P2,
  type P3,
  type Paint,
  type Torso,
} from "@/three/avatar/form";
import { fabric, woven, type Fabric } from "@/three/avatar/hat-fabric";
import { HOOD, put, stand } from "@/three/avatar/hats";
import { hairMaterial, hairPaint } from "@/three/avatar/materials";
import { soft } from "@/three/avatar/sew";
import { on, sides, type PartArgs, type PartTable, type Piece } from "@/three/avatar/types";

/**
 * 着ぐるみ（kigurumi）。まん丸の フード・ふとい 体・動物の 手足は みんなで 使い、1ぴきずつ ちがう のは
 * LOOKS の 表（色と、フード・体・うでに 付ける 物）。髪は かくれるが、フードの 中から 前髪が 少し 見える。
 * 体は ふつうの 服の 胴（TORSO）では なく、着ぐるみだけの 丸い 胴（ROUND）。
 */
const { smoothstep, lerp, clamp } = MathUtils;
const RAD = Math.PI / 180;
const TAU = Math.PI * 2;
const DARK = "#33272a";
const PINK = "#ffb3bd";
type Geos = BufferGeometry[];

/** 着ぐるみの 胴（高さ・横・前・後ろ）。下は 股で 丸く とじる。 */
const ROWS: [number, number, number, number][] = [
  [0.186, 0.09, 0.075, 0.08],
  [0.2, 0.14, 0.116, 0.12],
  [0.24, 0.18, 0.154, 0.156],
  [0.32, 0.195, 0.172, 0.17],
  [0.39, 0.191, 0.169, 0.166],
  [0.46, 0.178, 0.156, 0.153],
  [0.53, 0.16, 0.138, 0.137],
  // 首は 太く して、フードの 下へ そのまま つながる
  [0.59, 0.143, 0.124, 0.126],
  [0.66, 0.122, 0.11, 0.112],
];
const ROUND: Torso = {
  w: curve(ROWS.map((r) => [r[0], r[1]])),
  f: curve(ROWS.map((r) => [r[0], r[2]])),
  b: curve(ROWS.map((r) => [r[0], r[3]])),
};

// ── フード ──────────────────────────────────────────

/** 顔の あき（上・横・下の 角度）。目・ほっぺ・口が 全部 見える 大きさ。 */
const OPEN: P3 = [42, 62, 58];
const openAt = (a: number) => {
  const up = Math.cos(a);
  return lerp(OPEN[1], up > 0 ? OPEN[0] : OPEN[2], up * up) * RAD;
};
/** 正面から 開いた 角度 w の、a の 向き（0 = 上・＋ = 自分の 左）。 */
const faceDir = (a: number, w: number) =>
  new Vector3(Math.sin(a) * Math.sin(w), Math.cos(a) * Math.sin(w), Math.cos(w));
/** まん丸の フード。ふちは 顔に そって 中へ 入る。bump = 表の でこぼこ。 */
function hood(color: Paint, bump?: (d: Vector3) => number, cols = 30, rows = 12) {
  return grid(
    (u, v) => {
      const a = u * TAU;
      const d = faceDir(
        a,
        lerp(openAt(a), Math.PI, v < 0.1 ? v * 0.7 : lerp(0.07, 1, (v - 0.1) / 0.9)),
      );
      const [phi, al] = [Math.atan2(d.x, d.z), Math.acos(clamp(d.y, -1, 1))];
      const inn = reach(SKULL, phi, al) + 0.003;
      const out = reach(HOOD, phi, al) + (bump?.(d) ?? 0);
      return d.multiplyScalar(lerp(inn, out, Math.sin((Math.min(1, v / 0.2) * Math.PI) / 2)));
    },
    cols,
    rows,
    { loop: true, color },
  );
}
/** 顔の まわりの 厚い もこもこの ふち。 */
const boa = (color: Paint, r = 0.021, bumps = 0) =>
  tube(
    (v) => {
      const a = -v * TAU;
      return onLump(SKULL, faceDir(a, openAt(a) + 0.035), 0.012);
    },
    (v) => {
      const k = 1 + (bumps ? 0.2 * Math.cos(v * TAU * bumps) : 0);
      return [r * k, r * k];
    },
    bumps ? bumps * 3 : 28,
    5,
    (p) => p.clone().normalize(),
    { color },
  );
/** フードの 上の 点（phi = 前後左右の 角度・al = 真上からの 角度、度）。 */
const onHood = (phi: number, al: number, lift = 0) =>
  onLump(HOOD, dirOf(phi * RAD, al * RAD), lift);
/** フードの 1点に はる 紙: x = 横・y = 上。 */
function hoodPatch(phi: number, al: number, lift = 0.004) {
  const c = onHood(phi, al);
  const side = new Vector3(Math.cos(phi * RAD), 0, -Math.sin(phi * RAD));
  const up = c.clone().normalize().cross(side);
  return (x: number, y: number) =>
    onLump(HOOD, c.clone().addScaledVector(side, x).addScaledVector(up, y), lift);
}
/** フードの 1点に 置く（y が 上・z が 外）。 */
const onFace = (geos: Geos, phi: number, al: number, lift = 0) => {
  const d = dirOf(phi * RAD, al * RAD);
  return put(geos, onHood(phi, al, lift), [-(90 - al) * RAD, Math.atan2(d.x, d.z), 0]);
};
/** フードの 1点に 立てる（y が 外）。 */
const sprout = (geos: Geos, phi: number, al: number, lift = 0, lean = 0.2) => {
  const p = onHood(phi, al, lift);
  const up = p.clone().normalize();
  up.y += lean;
  return stand(geos, p, up);
};
const lr = (make: (s: 1 | -1) => Geos) => [...make(1), ...make(-1)];
/** 前の 目 2つ。 */
const eyes = (phi = 24, al = 40, r = 0.017, color = DARK) =>
  lr((s) =>
    onFace(
      [
        ball([0, 0, 0], [r * 0.85, r, r * 0.6], 8, 5, { color }),
        ball([-r * 0.25, r * 0.35, r * 0.5], [r * 0.3, r * 0.3, r * 0.2], 5, 3, {
          color: "#ffffff",
        }),
      ],
      s * phi,
      al,
      0.003,
    ),
  );
/** 鼻と 口もとの ふくらみ（あきの すぐ 上）。 */
const muzzle = (color: string, w = 0.05, nose = DARK, al = 46) => [
  ...onFace([ball([0, 0, 0], [w, w * 0.62, 0.02], 12, 6, { color })], 0, al, 0),
  ...onFace([ball([0, 0, 0], [0.0165, 0.012, 0.011], 8, 5, { color: nose })], 0, al - 4.5, 0.0205),
];
const blush = (phi = 38, al = 50, color = "#ff9d94") =>
  lr((s) => onFace([ball([0, 0, 0], [0.02, 0.013, 0.005], 8, 3, { color })], s * phi, al, 0.002));
/** 前髪: フードの 中から のぞく 3つの 束。 */
function bangs(): Geos {
  const tuft = (deg: number, w: number, end: number, lean: number) =>
    grid(
      (u, v) => {
        const s = u * 2 - 1;
        const wide = w * Math.sqrt(Math.max(0, 1 - Math.max(0, (v - 0.25) / 0.75) ** 2));
        const x = s * wide + lean * v * v;
        return atHeight(
          SKULL,
          deg * RAD + x / 0.19,
          lerp(0.158, end, v),
          0.003 + 0.017 * (1 - s * s) ** 0.6 * (1 - 0.35 * v),
        );
      },
      4,
      5,
      { color: (_, u) => hairPaint(lerp(1, 0.78, Math.abs(u * 2 - 1) ** 3), 1), flip: true },
    );
  return [
    tuft(-24, 0.043, 0.062, 0.022),
    tuft(27, 0.04, 0.07, -0.016),
    tuft(4, 0.044, 0.05, 0.026),
  ];
}

// ── 耳・角 ──────────────────────────────────────────

const roundEar = (r: number, color: string, inner: string): Geos => [
  ball([0, r * 0.45, 0], [r, r * 0.98, r * 0.52], 14, 8, { color }),
  ball([0, r * 0.5, r * 0.36], [r * 0.62, r * 0.6, r * 0.25], 10, 5, { color: inner }),
];
/** 先の 丸い 三角の 耳。tipColor = 先の 色。 */
function pointEar(w: number, h: number, color: string, inner: string, tipColor = color): Geos {
  const [c, t] = [new Color(color), new Color(tipColor)];
  const one = (k: number, z: number, paint: Paint) =>
    ball([0, 0, 0], [w * k, h * k, w * 0.42 * k], 14, 9, {
      bend: (q) => {
        const f = q.y / (h * k);
        const n = f < 0 ? 1 : 1 - 0.7 * f ** 1.35;
        return new Vector3(q.x * n * 1.1, q.y * (f < 0 ? 0.35 : 1), q.z * n + z + 0.01 * f);
      },
      color: paint,
    });
  return [
    one(1, 0, (q) => c.clone().lerp(t, smoothstep(q.y / h, 0.35, 0.6))),
    one(0.66, w * 0.19, inner),
  ];
}
const ears = (phi: number, al: number, make: (s: 1 | -1) => Geos, lift = -0.006, lean = 0.3) =>
  lr((s) => sprout(make(s), s * phi, al, lift, lean));

// ── 体・手足 ────────────────────────────────────────

/** 胴の 1点に 布を はる（正面）。 */
const tummy = (
  color: Paint,
  [rx, ry]: P2 = [0.108, 0.13],
  y0 = 0.372 + 0.4 * Math.max(0, ry - 0.14),
) =>
  disc(
    (x, y) =>
      frontOf(ROUND, x, y0 + y, 0.004 + 0.008 * (1 - Math.min(1, (x / rx) ** 2 + (y / ry) ** 2))),
    [rx, ry],
    color,
    { round: 20, rings: 3 },
  );
/** 丸い 胴。 */
const barrel = (color: Paint, bump?: (a: number, v: number) => number, cols = 26, rows = 9) =>
  grid(
    (u, v) => {
      const a = u * TAU;
      const y = lerp(0.186, 0.66, v ** 1.15);
      return onBody(ROUND, a, y, bump?.(a, v) ?? 0);
    },
    cols,
    rows,
    { loop: true, color },
  );
/** うでの 線（ふつうの うでより 少し 外。手の 高さは 同じ）。 */
const LIMB = spline([
  [-0.026, 0.02, 0],
  [0.018, -0.052, 0],
  [0.039, -0.135, 0.008],
  [0.037, -0.214, 0.026],
]);
const FORWARD = () => new Vector3(0, 0, 1);
/** ふとい うで。手首は しぼる。 */
const arm = (color: Paint, vs?: number[]) =>
  tube(
    LIMB,
    (v) => {
      const r =
        (lerp(0.06, 0.058, v) - 0.013 * smoothstep(v, 0.78, 0.94)) *
        Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, v / 0.16)) ** 2));
      return [r, r * 1.05];
    },
    6,
    10,
    FORWARD,
    { color, vs, exact: !!vs },
  );
/** 肉球: まん中の 大きい 1つと 指 3つ。z が 外。 */
const beans = (r: number, color: string): Geos => [
  ball([0, -r * 0.35, 0], [r, r * 0.82, r * 0.34], 8, 3, { color }),
  ...[-1, 0, 1].map((k) =>
    ball([k * r * 0.95, r * (k ? 0.72 : 1.1), 0], [r * 0.4, r * 0.46, r * 0.26], 5, 2, { color }),
  ),
];
/** 動物の 手: まるい 手・小さい 親指・前に 肉球。 */
function paw(color: string, pad?: string): Geos {
  const w = LIMB(1);
  return [
    ball([w.x, w.y - 0.018, w.z + 0.004], [0.046, 0.047, 0.045], 11, 7, { color }),
    ball([w.x - 0.034, w.y - 0.004, w.z + 0.026], [0.017, 0.021, 0.017], 6, 4, { color }),
    ...(pad ? put(beans(0.0165, pad), [w.x + 0.004, w.y - 0.02, w.z + 0.0475]) : []),
  ];
}
/** ひれ・羽の うで: 平たくて 先が 丸い。 */
const flipper = (color: Paint, wide = 0.067) =>
  tube(
    spline([
      [-0.026, 0.022, 0],
      [0.02, -0.05, 0],
      [0.05, -0.14, 0.006],
      [0.07, -0.236, 0.016],
    ]),
    (v) => {
      const end = Math.sqrt(Math.max(0, 1 - Math.max(0, (v - 0.55) / 0.45) ** 2.2));
      const top = Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, v / 0.16)) ** 2));
      const r = lerp(0.056, wide, smoothstep(v, 0.1, 0.6)) * end * top;
      return [lerp(0.056, 0.028, smoothstep(v, 0, 0.7)) * end * top, r];
    },
    9,
    11,
    FORWARD,
    { color },
  );
const Y0 = -HIP;
/** 短くて ふとい 足。足首は しぼる。上と 下は 丸く とじる（座った ときの ひざ・すねの はし）。 */
const leg = (color: Paint, vs?: number[]) =>
  tube(
    (v) => new Vector3(lerp(0, 0.004, v), lerp(0.045, Y0 + 0.026, v), 0.002),
    (v) => {
      const end = Math.sqrt(Math.max(0, 1 - Math.max(0, (v - 0.8) / 0.2, 1 - v / 0.16) ** 2));
      const r =
        (lerp(0.08, 0.074, v) + 0.01 * Math.sin(v * Math.PI) - 0.012 * smoothstep(v, 0.62, 0.8)) *
        end;
      return [r, r * lerp(1.12, 1.05, v)];
    },
    6,
    13,
    FORWARD,
    { color, vs: vs ?? [0, 0.05, 0.16, 0.42, 0.64, 0.8, 0.93, 1], exact: !!vs },
  );
/** 動物の 足: 大きくて 丸い。指 3つ・うらに 肉球。 */
function foot(color: string, pad?: string, toe = color): Geos {
  const r: P3 = [0.064, 0.05, 0.088];
  const at: P3 = [0.003, Y0 + 0.037, 0.024];
  return [
    ball(at, r, 13, 7, {
      e: 0.92,
      color,
      bend: (p) => {
        // かかとは 細く、つま先は 大きい。甲は 前へ 下がる
        const z = p.z / r[2];
        const h = 1 - 0.24 * smoothstep(z, -0.1, 0.95);
        const x = p.x * (0.86 + 0.18 * smoothstep(z, -0.7, 0.55));
        return new Vector3(x, p.y > 0 ? p.y * h : (p.y * (at[1] - Y0 - 0.004)) / r[1], p.z);
      },
    }),
    ...[-1, 0, 1].map((k) =>
      ball([k * 0.032 + 0.005, Y0 + 0.024, 0.1 - Math.abs(k) * 0.009], [0.019, 0.02, 0.018], 6, 4, {
        color: toe,
      }),
    ),
    ...(pad ? put(beans(0.024, pad), [0.003, Y0 + 0.009, 0.03], [Math.PI / 2, 0, 0]) : []),
  ];
}
/** しっぽ: 点を 通る 管。先は 丸い。 */
const tail = (
  points: P3[],
  r: (v: number) => number,
  color: Paint,
  rows = 10,
  cols = 9,
  vs?: number[],
) =>
  tube(
    spline(points),
    (v) => {
      const k = r(v) * Math.sqrt(Math.max(0, 1 - Math.max(0, (v - 0.88) / 0.12) ** 2));
      return [k, k];
    },
    rows,
    cols,
    () => new Vector3(1, 0, 0),
    { color, vs, exact: !!vs },
  );
const stub = (color: string, r = 0.052) =>
  ball([0, 0.3, -0.172], [r, r * 0.94, r * 0.9], 11, 8, { color });
/** ふとい 線（しま・口）: 表に ぴったり はる、両はしが 細い 紙（横から 見て とび出さない）。 */
const streak = (at: (v: number) => Vector3, w: number, color: string, rows = 6) => {
  const line = (v: number) => {
    const p = at(v);
    const out = new Vector3(p.x, p.y < 0.3 || p.y > 0.55 ? p.y : 0, p.z).normalize();
    return {
      p,
      out,
      side: at(Math.min(1, v + 0.02))
        .sub(at(Math.max(0, v - 0.02)))
        .normalize()
        .cross(out),
    };
  };
  return grid(
    (u, v) => {
      const { p, out, side } = line(v);
      const k = Math.sqrt(Math.max(0, 1 - (2 * v - 1) ** 2));
      const s = u * 2 - 1;
      return p
        .addScaledVector(side, s * w * k)
        .addScaledVector(out, 0.0012 * k * (1 - Math.abs(s)));
    },
    2,
    rows,
    { color },
  );
};

// ── 1ぴきずつ ───────────────────────────────────────

/** 胴の まん中の たての 線（turn = 0 前・π 後ろ）: 高さ low〜high・半分の はば w。 */
const strip = (turn: number, [low, high]: P2, w: number, lift: number, color: string, rows = 8) =>
  grid(
    (u, v) => {
      const y = lerp(low, high, v);
      return onBody(ROUND, turn + ((u * 2 - 1) * w) / 0.16, y, lift);
    },
    1,
    rows,
    { color },
  );
/** せなかの ファスナー（布の 帯・金具の 線・つまみ）と、前の ぬい目。おなかの 布の 上には 出さない。 */
function seams(main: string, belly?: P2): Geos {
  if (detailNow() === "far") return [];
  const mid = 0.372 + 0.4 * Math.max(0, (belly?.[1] ?? 0) - 0.14);
  const line = tone(main, 0.84);
  const [low, high] = belly ? [mid - belly[1] - 0.004, mid + belly[1] + 0.004] : [0.4, 0.4];
  const top = onBody(ROUND, Math.PI, 0.604, 0.009);
  return [
    strip(0, [0.2, low], 0.0024, 0.0022, line, 3),
    strip(0, [high, 0.65], 0.0024, 0.0022, line, 4),
    strip(Math.PI, [0.33, 0.62], 0.0105, 0.0022, tone(main, 0.8)),
    strip(Math.PI, [0.334, 0.62], 0.0036, 0.0034, "#f4e3b4"),
    ball([top.x, top.y - 0.012, top.z], [0.008, 0.016, 0.005], 6, 4, { color: "#f0cd72" }),
  ];
}

type Dressed = [kind: Fabric, geos: Geos][];
interface Look {
  main: string;
  /** 顔の まわりの ふち（書かなければ main の 明るい 色）。false = 自分で 作る。 */
  trim?: string | false;
  belly?: string;
  tummy?: P2;
  /** うでと 足の 色（ちがう ときだけ）。 */
  limb?: string;
  /** 手・足の 先の 色と 肉球の 色。 */
  hand?: string;
  foot?: string;
  pad?: string;
  toe?: string;
  /** うでが ひれ・羽。 */
  wing?: string;
  /** うで・足の しま。 */
  bands?: string;
  head: () => Geos;
  body?: () => Geos;
  /** 布で ない 物（目・歯・すず）は plain。 */
  shiny?: () => { head?: Geos; body?: Geos };
  /** 足に 付ける 物。 */
  leg?: () => Geos;
  /** フード・胴の 形を 自分で 作る。 */
  hood?: () => Geos;
  barrel?: () => Geos;
}
/** しまの 分け方（はしに 点を 2つずつ。遠くでは 1つ）。 */
const bandCuts = () =>
  detailNow() === "far"
    ? [0, 0.16, 0.32, 0.44, 0.64, 0.76, 0.92, 1]
    : [0, 0.05, 0.16, 0.3, 0.32, 0.44, 0.46, 0.62, 0.64, 0.76, 0.78, 0.87, 0.94, 1];
const banded = (main: string, band: string): Paint => {
  const [c, b] = [new Color(main), new Color(band)];
  return (_, _u, v) => ((v > 0.31 && v < 0.45) || (v > 0.63 && v < 0.77) ? b : c).clone();
};
/** 背中の とげ（丸い 三角の 板）。 */
const plate = (h: number, w: number, color: string) =>
  ball([0, 0, 0], [0.013, h, w], 8, 6, {
    color,
    bend: (q) => {
      const f = Math.max(0, q.y / h);
      return new Vector3(
        q.x,
        q.y > 0 ? q.y : q.y * 0.3,
        q.z * (1 - 0.62 * f ** 1.2) - 0.18 * h * f,
      );
    },
  });
/** 胴の 背中の まん中に 立てる（y が 後ろ）。 */
const spine = (geos: Geos, y: number) =>
  put(geos, onBody(ROUND, Math.PI, y, -0.006), [-Math.PI / 2, 0, 0]);

/** ひつじの 毛の 玉: 半分だけの 丸。ふちは 少し こい 色。 */
const puff = (at: Vector3, r: number, color = "#f6eddf") => {
  const [c, d] = [new Color(color), new Color(tone(color, 0.84))];
  const n = at.clone().normalize();
  const g = grid(
    (u, v) => {
      const [a, w] = [u * TAU, v * 1.7];
      return new Vector3(
        Math.cos(a) * Math.sin(w) * r,
        Math.cos(w) * r * 0.76,
        Math.sin(a) * Math.sin(w) * r,
      );
    },
    detailNow() === "close" ? 11 : 9,
    2,
    {
      loop: true,
      exact: detailNow() === "close",
      color: (_, _u, v) => d.clone().lerp(c, smoothstep(1 - v, 0, 0.5)),
    },
  );
  // 面が 少なくても、丸い 玉に 見える 向き
  const [pos, way, q] = [g.getAttribute("position"), g.getAttribute("normal"), new Vector3()];
  for (let i = 0; i < pos.count; i += 1) {
    q.fromBufferAttribute(pos, i);
    q.set(q.x, q.y / 0.52, q.z).normalize();
    way.setXYZ(i, q.x, q.y, q.z);
  }
  return stand([g], at, n)[0]!;
};
/** 玉を まんべんなく ならべる 向き（n こ の i ばんめ）。 */
const spread = (i: number, n: number) => {
  const y = 1 - (2 * i + 1) / n;
  const a = i * 2.39996;
  const r = Math.sqrt(1 - y * y);
  return new Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
};
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** 三毛の ぶち（フード）。 */
const spot = (phi: number, al: number, r: P2, color: string) =>
  disc(hoodPatch(phi, al, 0.0045), r, color, {
    round: 15,
    rings: 2,
    bend: (a) => 1 + 0.08 * Math.sin(a * 2 + 1),
  });
const back = (a0: number, y0: number, r: P2, color: string) =>
  disc((x, y) => onBody(ROUND, a0 + x / 0.16, y0 + y, 0.005), r, color, { round: 15, rings: 2 });

const LOOKS: Partial<Record<Kigurumi, Look>> = {
  bear: {
    main: "#a4714b",
    trim: "#bf8d63",
    belly: "#f7e0bd",
    pad: "#f2b9a0",
    head: () => [
      ...ears(90, 41, () => roundEar(0.072, "#a4714b", "#f0c9a0")),
      ...muzzle("#f7e0bd", 0.058),
    ],
    body: () => [stub("#a4714b")],
    shiny: () => ({ head: eyes(26, 41) }),
  },
  // 三毛ねこ: 茶と 黒の ぶち・赤い 首輪の 金の すず
  cat: {
    main: "#f4ece2",
    trim: "#fffaf2",
    pad: PINK,
    head: () => [
      ...ears(86, 38, (s) =>
        s === 1 ? pointEar(0.07, 0.115, "#f0a24e", PINK) : pointEar(0.07, 0.115, "#5d4a48", PINK),
      ),
      spot(56, 38, [0.105, 0.1], "#f0a24e"),
      spot(-52, 40, [0.09, 0.085], "#5d4a48"),
      spot(172, 62, [0.12, 0.1], "#f0a24e"),
      ...onFace(
        [ball([0, 0, 0], [0.0135, 0.0095, 0.009], 8, 4, { color: "#f08c98" })],
        0,
        43,
        0.003,
      ),
    ],
    body: () => [
      back(2.5, 0.4, [0.075, 0.08], "#5d4a48"),
      back(-1.75, 0.3, [0.07, 0.075], "#f0a24e"),
      back(0.62, 0.32, [0.062, 0.068], "#f0a24e"),
      tail(
        [
          [0, 0.27, -0.15],
          [0.03, 0.25, -0.215],
          [0.085, 0.3, -0.25],
          [0.09, 0.39, -0.235],
          [0.06, 0.44, -0.225],
        ],
        () => 0.029,
        (_, _u, v) => new Color(v > 0.62 ? "#f0a24e" : "#f4ece2"),
        11,
        9,
        [0, 0.12, 0.24, 0.36, 0.48, 0.61, 0.63, 0.74, 0.85, 0.92, 0.97, 1],
      ),
      // 首輪
      tube(
        (v) => onBody(ROUND, v * TAU, 0.585 - 0.012 * Math.cos(v * TAU), 0.012),
        () => [0.013, 0.009],
        20,
        5,
        (p) => new Vector3(p.x, 0, p.z).normalize(),
        { color: "#e0524c" },
      ),
    ],
    shiny: () => {
      const p = frontOf(ROUND, 0, 0.55, 0.026);
      return {
        head: eyes(22, 39),
        body: [
          ball([p.x, p.y, p.z], [0.03, 0.029, 0.028], 11, 6, { color: "#ffcf4a" }),
          tube(
            (v) =>
              new Vector3(
                p.x + Math.sin(v * TAU) * 0.0302,
                p.y + 0.002,
                p.z + Math.cos(v * TAU) * 0.0285,
              ),
            () => [0.003, 0.003],
            12,
            3,
            (q) => q.clone().sub(p).normalize(),
            { color: "#d99a28" },
          ),
          ball([p.x, p.y - 0.011, p.z + 0.0255], [0.0055, 0.0055, 0.004], 6, 3, {
            color: "#7a4d1c",
          }),
        ],
      };
    },
  },
  // うさぎ: 長い 耳（片方は おれる）・もも色の おなか
  rabbit: {
    main: "#f4e9e3",
    trim: "#fffaf5",
    belly: "#ffd3da",
    pad: "#ff9fb0",
    head: () => [
      ...lr((s) =>
        sprout(
          [
            [1, 0, "#f4e9e3"],
            [0.6, 0.017, PINK],
          ].map(([k, z, color]) =>
            tube(
              // 自分の 右の 耳は 先が 横へ おれる
              s === 1
                ? spline([
                    [0, -0.02, z as number],
                    [s * 0.008, 0.07, z as number],
                    [s * 0.026, 0.15, z as number],
                    [s * 0.04, 0.215, (z as number) - 0.006],
                  ])
                : spline([
                    [0, -0.02, z as number],
                    [-0.008, 0.075, z as number],
                    [-0.036, 0.137, z as number],
                    [-0.084, 0.142, z as number],
                    [-0.118, 0.088, z as number],
                  ]),
              (v) => {
                const r =
                  (k as number) *
                  (0.03 + 0.02 * Math.sin(v * Math.PI * 0.85)) *
                  Math.sqrt(Math.max(0, 1 - Math.max(0, (v - 0.72) / 0.28) ** 2.2));
                return [r, r * 0.42];
              },
              9,
              9,
              () => new Vector3(0, 0.2, 1).normalize(),
              { color: color as string },
            ),
          ),
          s * 78,
          23,
          -0.004,
          0.8,
        ),
      ),
      ...onFace([ball([0, 0, 0], [0.0145, 0.01, 0.009], 8, 4, { color: "#f58a9b" })], 0, 43, 0.003),
      ...blush(33, 47, "#ffb0b6"),
    ],
    body: () => [
      ball([0, 0.3, -0.185], [0.066, 0.062, 0.06], 13, 9, {
        color: "#ffffff",
        bend: (p) => p.multiplyScalar(1 + 0.07 * Math.sin(p.x * 150) * Math.sin(p.y * 160)),
      }),
    ],
    shiny: () => ({ head: eyes(22, 39, 0.0165, "#5a3036") }),
  },
  // パンダ: 目の まわり・耳・手足が 黒い。肩の 黒い 布は なめらかな 1まい
  panda: {
    main: "#f1ede8",
    trim: "#ffffff",
    limb: "#3a3b45",
    pad: "#f3b4bb",
    head: () => [
      ...ears(90, 41, () => roundEar(0.07, "#3a3b45", "#5a5b67")),
      ...lr((s) =>
        onFace(
          put(
            [ball([0, 0, 0], [0.028, 0.036, 0.007], 12, 5, { color: "#3a3b45" })],
            [0, 0, 0],
            [0, 0, -s * 0.5],
          ),
          s * 26,
          42,
          0.001,
        ),
      ),
      ...muzzle("#ffffff", 0.044),
    ],
    body: () => [stub("#3a3b45")],
    barrel: () => [
      barrel("#f1ede8"),
      grid(
        (u, v) => {
          const a = u * TAU;
          return onBody(
            ROUND,
            a,
            lerp(0.478 - 0.02 * Math.cos(a) ** 2, 0.655, v),
            0.007 * Math.sin(Math.min(1, v * 4 + 0.25) * Math.PI * 0.5),
          );
        },
        28,
        5,
        { loop: true, color: "#3a3b45", rim: 0.01, rims: "v0" },
      ),
    ],
    shiny: () => ({ head: eyes(25.5, 41, 0.0135, "#17151a") }),
  },
  // かえる: 上に とび出した 目・大きい 口・水かき
  frog: {
    main: "#7ccb7e",
    trim: "#a5dd97",
    belly: "#fbf5cf",
    pad: "#fbe08a",
    foot: "#8fd884",
    toe: "#a5e08f",
    head: () => [
      ...ears(
        58,
        28,
        () => [ball([0, 0.024, 0], [0.071, 0.066, 0.062], 15, 10, { color: "#7ccb7e" })],
        -0.004,
        0.6,
      ),
      ...blush(36, 48, "#ffa59a"),
      streak(
        (v) => hoodPatch(0, 46, 0.003)(lerp(-0.052, 0.052, v), 0.016 * (2 * v - 1) ** 2),
        0.0055,
        "#3f7f4c",
        8,
      ),
      spot(158, 40, [0.05, 0.046], "#5fb268"),
      spot(-150, 62, [0.062, 0.056], "#5fb268"),
      spot(176, 80, [0.036, 0.034], "#5fb268"),
    ],
    // 背中の 水玉
    body: () => [
      back(2.75, 0.45, [0.034, 0.032], "#5fb268"),
      back(-2.8, 0.36, [0.042, 0.039], "#5fb268"),
      back(2.55, 0.31, [0.028, 0.026], "#5fb268"),
    ],
    shiny: () => ({
      head: ears(
        58,
        28,
        () => [
          ball([0, 0.03, 0.036], [0.048, 0.047, 0.036], 13, 7, { color: "#fffdf4" }),
          ball([0, 0.03, 0.061], [0.024, 0.029, 0.014], 10, 5, { color: DARK }),
          ball([-0.009, 0.042, 0.072], [0.0085, 0.0085, 0.005], 6, 3, { color: "#ffffff" }),
        ],
        -0.004,
        0.6,
      ),
    }),
  },
  // しば犬: 白い ほほ・まるい まゆ・くるんと 巻いた しっぽ
  shiba: {
    main: "#cf9c64",
    trim: "#fff3dc",
    belly: "#fff3dc",
    tummy: [0.112, 0.15],
    hand: "#fff3dc",
    pad: "#8a5d4c",
    head: () => [
      ...ears(84, 38, () => pointEar(0.066, 0.1, "#cf9c64", "#fff3dc")),
      ...muzzle("#fff3dc", 0.056),
      ...lr((s) =>
        onFace(
          [ball([0, 0, 0], [0.019, 0.013, 0.007], 9, 4, { color: "#fff3dc" })],
          s * 27,
          31,
          0.001,
        ),
      ),
    ],
    body: () => {
      const p = onBody(ROUND, Math.PI, 0.35, 0.04);
      return [
        tube(
          (v) => {
            const w = lerp(-1.7, 3.6, v);
            const r = lerp(0.066, 0.034, v);
            return new Vector3(0.012 * v, p.y + Math.sin(w) * r, p.z - 0.004 - Math.cos(w) * r);
          },
          (v) => {
            const k =
              0.043 *
              (0.72 + 0.28 * Math.sin(Math.min(1, v * 1.6) * Math.PI * 0.5)) *
              Math.sqrt(Math.max(0, 1 - Math.max(0, (v - 0.84) / 0.16) ** 2));
            return [k, k];
          },
          12,
          9,
          () => new Vector3(1, 0, 0),
          {
            color: (_, _u, v) =>
              new Color("#cf9c64").lerp(new Color("#fff3dc"), smoothstep(v, 0.55, 0.72)),
          },
        ),
      ];
    },
    shiny: () => ({ head: eyes(25, 41) }),
  },
  // ペンギン: 黄色い くちばしの ひさし・羽の うで・大きい 白い おなか
  penguin: {
    main: "#4d6484",
    trim: "#fffdf6",
    belly: "#fffdf6",
    tummy: [0.132, 0.165],
    wing: "#4d6484",
    foot: "#ffae42",
    toe: "#ffbf5e",
    head: () => [
      ...onFace(
        put(
          [
            ball([0, 0, 0.03], [0.062, 0.021, 0.07], 14, 7, {
              color: "#ffbb45",
              // 先が 丸い ひさし（まん中が 高い）
              bend: (p) =>
                new Vector3(
                  p.x * (1 - 0.35 * smoothstep(p.z, 0, 0.07)),
                  p.y + 0.012 * (1 - (p.x / 0.062) ** 2) - 0.1 * Math.max(0, p.z),
                  p.z,
                ),
            }),
          ],
          [0, 0, 0],
          [0.55, 0, 0],
        ),
        0,
        47,
        -0.012,
      ),
      // 首の 横の 黄色
      ...lr((k) => [spot(k * 84, 112, [0.042, 0.062], "#ffc94f")]),
      // 目の まわりの 白い 丸
      ...lr((s) =>
        onFace(
          [ball([0, 0, 0], [0.033, 0.037, 0.006], 12, 4, { color: "#fffdf6" })],
          s * 33,
          42,
          0.0005,
        ),
      ),
      ...blush(52, 53, "#ffb09f"),
    ],
    body: () => [ball([0, 0.235, -0.15], [0.05, 0.02, 0.055], 10, 6, { color: "#4d6484" })],
    shiny: () => ({ head: eyes(31, 41.5, 0.0175) }),
  },
  // きつね: 先の 黒い 大きい 耳・白い 先の 大きい しっぽ
  fox: {
    main: "#e8763c",
    trim: "#fff6ea",
    belly: "#fff6ea",
    tummy: [0.1, 0.14],
    hand: "#5b4039",
    pad: "#f4b8a4",
    head: () => [
      ...ears(80, 36, () => pointEar(0.082, 0.14, "#e8763c", "#fff6ea", "#5b4039")),
      ...muzzle("#fff6ea", 0.05),
    ],
    body: () => [
      ball([0, 0, 0], [0.088, 0.19, 0.088], 14, 12, {
        bend: (q) => {
          // 下から 上へ ふくらみ、先が 横へ まがる
          const t = q.y / 0.38 + 0.5;
          const k = lerp(0.42, 1.12, smoothstep(t, 0, 0.62)) * (1 - 0.25 * smoothstep(t, 0.75, 1));
          return new Vector3(
            q.x * k + 0.11 * t * t,
            0.2 + t * 0.34,
            q.z * k - 0.17 - 0.16 * Math.sin(t * 2.1),
          );
        },
        color: (p) => new Color("#e8763c").lerp(new Color("#fff6ea"), smoothstep(p.y, 0.395, 0.42)),
      }),
    ],
    shiny: () => ({ head: eyes(24, 41) }),
  },
  // きょうりゅう: 頭から 背中の とげ・ふとい しっぽ
  dino: {
    main: "#86cf8a",
    trim: "#b4e4a2",
    belly: "#fff3c4",
    pad: "#fff3c4",
    toe: "#fff3c4",
    head: () => [
      // とげ: 前から 後ろへ
      ...[
        [0, 30, 0.055],
        [0, 4, 0.075],
        [180, 24, 0.082],
        [180, 52, 0.076],
        [180, 79, 0.066],
      ].flatMap(([phi, al, h]) => {
        const p = onHood(phi!, al!, -0.008);
        return stand([plate(h!, h! * 0.72, "#ffb648")], p, p.clone());
      }),
      // 鼻の あな・ほっぺ
      ...lr((s) =>
        onFace(
          [ball([0, 0, 0], [0.0075, 0.0055, 0.004], 7, 3, { color: "#4e9060" })],
          s * 6.5,
          45,
          0.002,
        ),
      ),
      ...blush(41, 49, "#ffab9b"),
    ],
    body: () => [
      ball([0, 0, 0], [0.09, 0.09, 0.185], 14, 11, {
        bend: (q) => {
          const t = 0.5 - q.z / 0.37;
          const k = lerp(1.18, 0.34, t);
          return new Vector3(q.x * k, 0.255 + q.y * k - 0.1 * t + 0.11 * t * t, -0.075 - t * 0.3);
        },
        color: "#86cf8a",
      }),
      ...spine([plate(0.06, 0.044, "#ffb648")], 0.52),
      ...spine([plate(0.062, 0.046, "#ffb648")], 0.425),
      ...put([plate(0.054, 0.04, "#ffb648")], [0, 0.345, -0.205], [-0.7, 0, 0]),
      ...put([plate(0.042, 0.032, "#ffb648")], [0, 0.285, -0.288], [-0.5, 0, 0]),
      // おなかの 線
      ...[0.31, 0.37, 0.43].map((y) =>
        streak(
          (v) =>
            frontOf(
              ROUND,
              lerp(-0.075, 0.075, v) * (1 - 2.2 * Math.abs(y - 0.37)),
              y - 0.008 * Math.sin(v * Math.PI),
              0.0125,
            ),
          0.004,
          "#e8d08e",
          7,
        ),
      ),
    ],
    shiny: () => ({
      head: [
        ...eyes(30, 38, 0.021),
        // 小さい 歯
        ...[-30, -11, 11, 30].map((deg) => {
          const d = faceDir(deg * RAD, openAt(deg * RAD) - 0.03);
          return stand(
            [ball([0, 0, 0], [0.013, 0.02, 0.0085], 7, 5, { color: "#ffffff" })],
            onLump(SKULL, d, 0.027),
            d.clone().setY(d.y - 2.4),
          )[0]!;
        }),
      ],
    }),
  },
  // ぞう: 大きい 耳・上へ まいた 鼻
  elephant: {
    main: "#a9bfdc",
    trim: "#c6d6ea",
    belly: "#e6eefa",
    pad: "#ffc4cc",
    toe: "#fff6ea",
    head: () => [
      ...lr((s) => {
        const p = onHood(s * 98, 66, -0.012);
        return put(
          [
            [1, 0, "#a9bfdc"],
            [0.74, 0.0135, "#ffc4cc"],
          ].map(([k, z, color]) =>
            ball([0, 0, 0], [0.105 * (k as number), 0.118 * (k as number), 0.02], 16, 9, {
              color: color as string,
              bend: (q) =>
                new Vector3(
                  s * (0.085 + (k === 1 ? 0 : 0.012) + q.x * (1 + 0.16 * (q.y / 0.118))),
                  q.y - 0.02 - 0.2 * Math.max(0, q.x),
                  q.z + (z as number) + 0.35 * (q.x + 0.09) ** 2 * 1.2,
                ),
            }),
          ),
          p,
          [0, s * 0.55, s * 0.1],
        );
      }),
      // 鼻: 前へ のびて 上へ まく
      (() => {
        const p = onHood(0, 45, -0.008);
        return tube(
          spline([
            [0, p.y, p.z],
            [0, p.y + 0.006, p.z + 0.05],
            [0, p.y + 0.03, p.z + 0.088],
            [0.004, p.y + 0.076, p.z + 0.094],
            [0.012, p.y + 0.105, p.z + 0.072],
          ]),
          (v) => {
            const r = lerp(0.036, 0.0195, v) * (1 + 0.05 * Math.cos(v * 44)) * (v > 0.99 ? 0.6 : 1);
            return [r, r];
          },
          14,
          10,
          () => new Vector3(1, 0, 0),
          {
            color: (_, _u, v) =>
              new Color(v > 0.985 ? "#ffb9c3" : "#a9bfdc").multiplyScalar(
                v > 0.985 ? 1 : 0.94 + 0.06 * Math.cos(v * 44),
              ),
            rim: 0.012,
            rims: "v1",
          },
        );
      })(),
      ...blush(37, 48, "#ffb7b7"),
    ],
    body: () => [
      tail(
        [
          [0, 0.31, -0.145],
          [0.004, 0.28, -0.19],
          [0.014, 0.225, -0.205],
          [0.02, 0.175, -0.2],
        ],
        (v) => lerp(0.0125, 0.008, v),
        "#a9bfdc",
        6,
        6,
      ),
      ball([0.021, 0.165, -0.2], [0.018, 0.026, 0.018], 8, 6, { color: "#7f93b3" }),
    ],
    shiny: () => ({ head: eyes(24, 40) }),
  },
  // ひよこ: 頭の 毛 3本・小さい くちばし・羽の うで
  chick: {
    main: "#ffdc62",
    trim: "#ffe88f",
    belly: "#fff3c0",
    tummy: [0.12, 0.14],
    wing: "#ffd34a",
    foot: "#ff9f45",
    toe: "#ffb25e",
    head: () => [
      ...(
        [
          [0, 0.1, 0],
          [0.055, 0.078, 0.012],
          [-0.055, 0.078, 0.012],
        ] as const
      ).map(([x, h, z]) => {
        const p = onHood(0, 0, -0.012);
        return tube(
          spline([
            [p.x + x * 0.2, p.y, p.z],
            [p.x + x * 0.6, p.y + h * 0.55, p.z + z],
            [p.x + x * 1.25, p.y + h, p.z + 0.012 + z],
          ]),
          (v) => {
            const r =
              (0.0125 + 0.011 * v) * Math.sqrt(Math.max(0, 1 - Math.max(0, (v - 0.7) / 0.3) ** 2));
            return [r, r];
          },
          7,
          7,
          () => new Vector3(0, 0, 1),
          { color: "#ffc93c" },
        );
      }),
      ...onFace(
        [
          ball([0, 0.004, 0.016], [0.046, 0.019, 0.046], 11, 6, {
            color: "#ff9f45",
            bend: (p) =>
              new Vector3(
                p.x * (1 - 0.45 * smoothstep(p.z, 0, 0.046)),
                p.y + 0.007 * (1 - (p.x / 0.046) ** 2),
                p.z,
              ),
          }),
          ball([0, -0.014, 0.01], [0.034, 0.011, 0.034], 9, 4, { color: "#e98434" }),
        ],
        0,
        45,
        0,
      ),
      ...blush(38, 47, "#ffae7c"),
    ],
    body: () => [
      ball([0, 0.27, -0.165], [0.05, 0.032, 0.05], 10, 7, {
        color: "#ffd34a",
        bend: (p) => new Vector3(p.x, p.y - 0.5 * Math.min(0, p.z), p.z),
      }),
    ],
    shiny: () => ({ head: eyes(25, 40, 0.0185) }),
  },
  // とら: 丸い しま・丸い 耳・しまの しっぽ
  tiger: {
    main: "#f8b04a",
    trim: "#fff6e6",
    belly: "#fff6e6",
    pad: "#f2a08e",
    bands: "#5b4138",
    head: () => [
      ...ears(90, 41, () => [
        ball([0, 0.03, 0], [0.067, 0.066, 0.036], 14, 8, { color: "#5b4138" }),
        ball([0, 0.031, 0.022], [0.045, 0.044, 0.02], 10, 5, { color: "#fff6e6" }),
      ]),
      ...muzzle("#fff6e6", 0.055, "#e8808a"),
      // ひたいの しま
      ...[
        [30, 0.05],
        [21, 0.042],
        [12, 0.032],
      ].map(([al, w]) =>
        streak((v) => hoodPatch(0, al!, 0.0008)(lerp(-w!, w!, v), 0), 0.0085, "#5b4138", 6),
      ),
      // 横と 後ろの しま
      ...lr((s) =>
        [62, 82, 102].map((al, i) =>
          streak((v) => onHood(s * lerp(74, 122 - i * 4, v), al, 0.0008), 0.0115, "#5b4138", 6),
        ),
      ),
      ...[48, 68].map((al) =>
        streak((v) => onHood(lerp(158, 202, v), al, 0.0008), 0.0115, "#5b4138", 6),
      ),
    ],
    body: () => [
      ...lr((s) =>
        [0.3, 0.375, 0.45].map((y, i) =>
          streak(
            (v) =>
              onBody(
                ROUND,
                s * lerp(1.28, 2.25 - i * 0.1, v),
                y + 0.008 * Math.sin(v * Math.PI),
                0.0008,
              ),
            0.0115,
            "#5b4138",
            6,
          ),
        ),
      ),
      tail(
        [
          [0, 0.28, -0.145],
          [-0.02, 0.245, -0.215],
          [-0.07, 0.27, -0.262],
          [-0.1, 0.35, -0.262],
          [-0.085, 0.42, -0.25],
        ],
        () => 0.03,
        (_, _u, v) =>
          new Color(
            [0.29, 0.51, 0.73].some((c) => v > c && v < c + 0.115) || v > 0.92
              ? "#5b4138"
              : "#f8b04a",
          ),
        0,
        9,
        detailNow() === "far"
          ? [0, 0.14, 0.3, 0.4, 0.52, 0.62, 0.74, 0.84, 0.93, 1]
          : [
              0, 0.14, 0.28, 0.3, 0.4, 0.42, 0.5, 0.52, 0.62, 0.64, 0.72, 0.74, 0.84, 0.86, 0.91,
              0.93, 0.975, 1,
            ],
      ),
    ],
    shiny: () => ({ head: eyes(26, 41) }),
  },
  // ひつじ: もこもこの 毛・くるっと まいた 角・たれた 耳
  sheep: {
    main: "#f3e9da",
    trim: false,
    hand: "#f3cfae",
    foot: "#8a6a58",
    toe: "#8a6a58",
    pad: "#ffb8b4",
    hood: () => [
      hood("#eee3d3", undefined, 20, 7),
      ...range(32).flatMap((i) => {
        const d = spread(i, 32);
        const a = Math.atan2(d.x, d.y);
        // 顔の あきには 置かない
        if (Math.acos(clamp(d.z, -1, 1)) < openAt(a) + 0.12) return [];
        return [puff(onLump(HOOD, d, -0.03), 0.1 + 0.006 * Math.sin(i * 5))];
      }),
      ...range(13).map((i) => {
        const a = (i / 13) * TAU;
        return puff(onLump(SKULL, faceDir(a, openAt(a) + 0.06), 0.006), 0.054, "#fbf4e8");
      }),
    ],
    barrel: () => [
      barrel("#eee3d3", undefined, 18, 7),
      ...[0.245, 0.345, 0.445, 0.545].flatMap((y, k) => {
        const n = [9, 9, 8, 8][k]!;
        return range(n).map((i) => {
          const a = ((i + (k % 2) / 2) / n) * TAU;
          const p = onBody(ROUND, a, y, -0.02);
          const q = puff(new Vector3(p.x, 0, p.z), 0.074);
          return q.translate(0, y, 0);
        });
      }),
    ],
    head: () => [
      // 角
      ...lr((s) => {
        const p = onHood(s * 80, 48, 0.004);
        const close = detailNow() === "close";
        // うすい 線 6本。ふとさは なめらかに 細く なる
        return [
          tube(
            (v) => {
              const w = lerp(1.9, -4.1, v);
              const r = lerp(0.066, 0.022, v);
              return new Vector3(
                p.x + s * (0.02 + 0.06 * v),
                p.y - 0.034 + Math.sin(w) * r,
                p.z + Math.cos(w) * r,
              );
            },
            (v) => {
              const end = Math.sqrt(Math.max(0, 1 - Math.max(0, (v - 0.9) / 0.1) ** 2));
              const r = lerp(0.04, 0.015, v ** 0.8) * end;
              return [r, r];
            },
            close ? 26 : 13,
            close ? 11 : 7,
            () => new Vector3(1, 0, 0),
            {
              exact: close,
              color: (_, _u, v) =>
                new Color("#d9b27c").multiplyScalar(
                  close ? 0.93 + 0.07 * Math.cos(v * TAU * 6.5) : 0.95,
                ),
            },
          ),
        ];
      }),
      // たれた 耳
      ...lr((s) =>
        put(
          [ball([s * 0.045, 0, 0], [0.05, 0.026, 0.016], 11, 7, { color: "#f3cfae" })],
          onHood(s * 96, 77, 0.004),
          [0, 0, -s * 0.55],
        ),
      ),
    ],
    body: () => [stub("#f8f0e3", 0.05)],
    // ももから すねまで、毛の 玉 2だん
    leg: () =>
      detailNow() === "far"
        ? []
        : [-0.075, -0.155].flatMap((y, k) =>
            range(6).map((i) => {
              const a = ((i + k / 2) / 6) * TAU;
              const p = new Vector3(Math.sin(a) * 0.066, 0, Math.cos(a) * 0.07);
              return puff(p, 0.05).translate(0.002, y, 0.002);
            }),
          ),
  },
  // さめ: フードの 口に 丸い 歯・背びれ・尾びれ
  shark: {
    main: "#7fa6c6",
    trim: "#f39a9b",
    belly: "#fbfdff",
    tummy: [0.128, 0.162],
    wing: "#7fa6c6",
    foot: "#7fa6c6",
    toe: "#8fb4d1",
    head: () => [
      // 頭の ひれ
      ...stand(
        [
          ball([0, 0, 0], [0.05, 0.122, 0.088], 12, 9, {
            color: "#7296b8",
            bend: (q) => {
              // 下が 厚くて、先は 丸い。後ろへ 少し 流れる
              const f = Math.max(0, q.y / 0.122);
              return new Vector3(
                q.x * (1 - 0.5 * f),
                q.y > 0 ? q.y : q.y * 0.3,
                q.z * (1 - 0.5 * f ** 1.3) - 0.04 * f * f,
              );
            },
          }),
        ],
        onHood(180, 5, -0.02),
        onHood(0, 6),
      ),
      // えら
      ...lr((s) =>
        [0, 1, 2].map((i) =>
          streak((v) => onHood(s * (90 + i * 11), lerp(84, 104, v), 0.002), 0.0055, "#5b7d9e", 5),
        ),
      ),
    ],
    body: () => [
      // 尾びれ
      ball([0, 0, 0], [0.05, 0.05, 0.1], 11, 7, {
        color: "#7fa6c6",
        bend: (q) =>
          new Vector3(
            q.x * lerp(0.35, 1, q.z / 0.2 + 0.5),
            0.265 + q.y * lerp(0.4, 1, q.z / 0.2 + 0.5),
            q.z - 0.19,
          ),
      }),
      ...(
        [
          [0.12, 0.95],
          [0.085, 2.3],
        ] as const
      ).map(
        ([len, turn]) =>
          put(
            [
              ball([0, len * 0.45, 0], [0.014, len * 0.6, 0.038], 8, 7, {
                color: "#7296b8",
                bend: (q) =>
                  new Vector3(
                    q.x,
                    q.y,
                    q.z * (1 - 0.45 * (q.y / len)) - 0.25 * (q.y / len) ** 2 * len,
                  ),
              }),
            ],
            [0, 0.268, -0.268],
            [-turn, 0, 0],
          )[0]!,
      ),
    ],
    shiny: () => ({
      head: [
        ...eyes(44, 47, 0.0205),
        // 歯: 上に 7本・下に 5本
        ...[-54, -36, -18, 0, 18, 36, 54, 148, 164, 180, 196, 212].map((deg) => {
          const up = deg < 90;
          const w = openAt(deg * RAD);
          const d = faceDir(deg * RAD, w - 0.02);
          const inn = faceDir(deg * RAD, w - 0.6).sub(d);
          const k = up ? 1 : 0.78;
          return stand(
            [
              ball([0, 0.008 * k, 0], [0.0215 * k, 0.03 * k, 0.012 * k], 8, 6, {
                color: "#ffffff",
                bend: (q) => new Vector3(q.x * (1 - 0.5 * Math.max(0, q.y / 0.03)), q.y, q.z),
              }),
            ],
            onLump(SKULL, d, 0.024),
            inn,
          )[0]!;
        }),
      ],
    }),
  },
};

const wearIt =
  (look: Look) =>
  (a: PartArgs): Piece[] => {
    const { main } = look;
    const limb = look.limb ?? main;
    const hand = look.hand ?? limb;
    const mat = fabric();
    const shiny = look.shiny?.() ?? {};
    const dress = (list: Dressed) => list.flatMap(([kind, geos]) => woven(kind, geos));
    const tint = look.bands ? banded(limb, look.bands) : limb;
    const vs = look.bands ? bandCuts() : undefined;
    return [
      on(
        "body",
        dress([
          [
            "plush",
            [
              soft(look.barrel?.() ?? [barrel(main)]),
              ...(look.belly ? [tummy(look.belly, look.tummy)] : []),
              // 毛の 玉で かくれる ひつじには 要らない
              ...(look.barrel
                ? []
                : seams(main, look.belly ? (look.tummy ?? [0.108, 0.13]) : undefined)),
              ...(look.body?.() ?? []),
            ],
          ],
          ["plain", shiny.body ?? []],
        ]),
        { mat },
      ),
      on(
        "head",
        dress([
          [
            "plush",
            [
              ...(look.hood?.() ?? [hood(main)]),
              ...(look.trim === false ? [] : [boa(look.trim ?? tone(main, 1.12))]),
              ...look.head(),
            ],
          ],
          ["plain", shiny.head ?? []],
        ]),
        { mat },
      ),
      on("head", bangs(), { mat: hairMaterial(a.hairColor, a.hair2) }),
      ...sides(
        "arm",
        () =>
          woven(
            "plush",
            look.wing ? [flipper(look.wing)] : [arm(tint, vs), ...paw(hand, look.pad)],
          ),
        { mat },
      ),
      ...sides("leg", () => [leg(tint, vs), ...(look.leg?.() ?? [])]),
      ...sides("leg", () => foot(look.foot ?? hand, look.pad, look.toe), { off: true }),
    ];
  };
export const KIGURUMI: PartTable<Kigurumi> = Object.fromEntries(
  Object.entries(LOOKS).map(([id, look]) => [id, { make: wearIt(look!) }]),
);
