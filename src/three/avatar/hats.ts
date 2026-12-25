import { Color, Euler, MathUtils, Matrix4, Quaternion, Vector3, type BufferGeometry } from "three";
import type { HatStyle } from "@/lib/store";
import {
  SKULL,
  atHeight,
  ball,
  curve,
  cuts,
  detailNow,
  dirOf,
  fineCuts,
  grid,
  onLump,
  place,
  sheet,
  spline,
  tone,
  tube,
  type GridOptions,
  type Lump,
  type P2,
  type P3,
  type Paint,
} from "@/three/avatar/form";
import { rimAt } from "@/three/avatar/hair/fit";
import { fabric, woven, type Fabric } from "@/three/avatar/hat-fabric";
import { star } from "@/three/avatar/outline";
import {
  on,
  type HairPress,
  type PartArgs,
  type PartDef,
  type PartTable,
} from "@/three/avatar/types";

/**
 * ぼうし（hat）。頭の まん中が 原点（てっぺん 0.218・横 0.226・前 0.202）。
 * ふちの 高さ RIM（前・横・後ろ）から 上を つつむ。髪は press の ふちより 上で 平らに なるので、
 * 内がわは 頭の 表から 0.016 より 外に 作る。上が あいて いる 物（ヘッドホン など）は press を 書かず、髪の 上に のせる。
 */
const { smoothstep, lerp } = MathUtils;
const RAD = Math.PI / 180;
const TAU = Math.PI * 2;
const CREAM = "#fff6e6";
/** 着ぐるみの フードの 形（まん丸）。 */
export const HOOD: Lump = {
  w: 0.264,
  front: 0.232,
  back: 0.25,
  top: 0.266,
  low: -0.236,
  midF: -0.02,
  midB: 0,
  plan: 2.08,
  up: 2.06,
  down: 2.1,
};

/** 着がえの 画面・顔の 大写しでは、外がわの 線に なる 所を 細かく 分ける（まわり・たて）。ほかの くわしさでは 変えない。 */
const round = (n: number) => (detailNow() === "close" ? Math.max(n, 29) : n);
const tall = (n: number) => (detailNow() === "close" ? Math.round(n * 1.3) : n);
type Lift = (v: number, phi: number) => number;
/** ふちの 高さ（角度ごと）。 */
const rimY = (rim: P3, phi: number) => rimAt({ rim, lift: 0 }, phi);
/** 同じ 数で 何度も 聞かれる 式を 1回で すませる。 */
const once = <T>(f: (n: number) => T) => {
  const m = new Map<number, T>();
  return (n: number) => {
    if (!m.has(n)) m.set(n, f(n));
    return m.get(n)!;
  };
};

/** ふちの 所の、真上からの 角度。 */
const edgeOf = (rim: P3) =>
  once((phi) => {
    const p = atHeight(SKULL, phi, rimY(rim, phi));
    return Math.acos(p.y / p.length());
  });
/** 頭を つつむ 布: ふち（v = 0）から てっぺん（v = 1）まで、頭の 表から lift だけ 外。 */
function dome(
  rim: P3,
  lift: Lift,
  color: Paint,
  cols: number,
  rows: number,
  o: GridOptions = {},
): BufferGeometry {
  const start = edgeOf(rim);
  return grid(
    (u, v) => {
      const phi = u * TAU;
      return onLump(SKULL, dirOf(phi, start(phi) * (1 - v)), lift(v, phi));
    },
    round(cols),
    tall(rows),
    { loop: true, color, rim: 0.012, rims: "v0", ...o },
  );
}
/** ふちに そう 帯（折り返し・リボン・ゴム）: 高さ y0〜y1（ふちから）・浮き lift・ふくらみ fat。 */
function band(
  rim: P3,
  [y0, y1]: P2,
  lift: number,
  fat: number,
  color: Paint,
  cols = 24,
  rows = 3,
  o: GridOptions = {},
) {
  return grid(
    (u, v) => {
      const phi = u * TAU;
      const y = rimY(rim, phi) + lerp(y0, y1, 0.5 - 0.5 * Math.cos(v * Math.PI));
      return atHeight(SKULL, phi, y, lift + fat * Math.sin(v * Math.PI));
    },
    round(cols),
    tall(rows),
    { loop: true, color, rim: 0.014, rims: "v0", ...o },
  );
}
/** ぐるっと 回る つば: ふちの 少し 内がわから 外へ（k = 0〜1）。reach(角度) = 長さ・drop(k, 角度) = 下がり。 */
function brim(
  rim: P3,
  lift: number,
  reach: (phi: number) => number,
  drop: (k: number, phi: number) => number,
  color: Paint,
  o: { cols?: number; thick?: number; y?: number } = {},
) {
  const th = (o.thick ?? 0.012) / 2;
  const from = once((phi) => atHeight(SKULL, phi, rimY(rim, phi) + (o.y ?? 0.004), lift));
  // 上の 面 → 丸い ふち → 下の 面
  const vs =
    detailNow() === "close"
      ? [0, 0.2, 0.38, 0.45, 0.485, 0.505, 0.55, 1]
      : [0, 0.28, 0.46, 0.5, 0.56, 1];
  return grid(
    (u, v) => {
      const phi = u * TAU;
      const p = from(phi).clone();
      const k = v < 0.5 ? v / 0.5 : (1 - v) / 0.5;
      const out = new Vector3(p.x, 0, p.z).normalize();
      const soft = th * Math.sqrt(Math.max(0, 1 - Math.max(0, (k - 0.8) / 0.2) ** 2));
      return p
        .addScaledVector(out, reach(phi) * k)
        .setY(p.y - drop(k, phi) + (v < 0.5 ? soft : -soft));
    },
    detailNow() === "close" ? 42 : (o.cols ?? 28),
    vs.length - 1,
    { loop: true, flip: true, color, vs, exact: detailNow() !== "far" },
  );
}
/** 前の つば（キャップ・サンバイザー）の 色: 上・ぬい目・裏。 */
type VisorColor = [top: string, line: string, under: string];
/**
 * 前の つば: base = 根もと（頭の ふち）。左右の こめかみ（half 度）から はじまって 前へ 丸く 出る。
 * はしは 細く なって 頭に そって 消える。まん中が 高く、左右が 下がる。tilt = 前へ 下がる かたむき。
 */
function visor(
  base: (phi: number) => Vector3,
  half: number,
  long: number,
  tilt: number,
  [top, line, under]: VisorColor,
  thick = 0.013,
) {
  const at = once((phi) => base(phi));
  const end = at(half * RAD);
  const far = at(0).z + long;
  const th = thick / 2;
  const [c, d, e] = [top, line, under].map((x) => new Color(x)) as [Color, Color, Color];
  const close = detailNow() === "close";
  // ふちに そう ぬい目
  const sew = 0.8;
  const ks = [0, close ? 0.35 : 0.45, sew - 0.045, sew - 0.015, sew + 0.015, sew + 0.045, 0.94];
  const vs = [...ks.map((k) => k / 2), 0.5, 0.53, 1];
  return grid(
    (u, v) => {
      const s = u * 2 - 1;
      const p = at(s * half * RAD).clone();
      const k = v < 0.5 ? v * 2 : (1 - v) * 2;
      const t = (s * Math.PI) / 2;
      const x = end.x * Math.sin(t) - p.x;
      const z = end.z + (far - end.z) * Math.max(0, Math.cos(t)) ** 0.92 - p.z;
      const go = Math.hypot(x, z);
      const soft =
        Math.min(th, go * 0.3) *
        Math.sqrt(1 - Math.max(0, (k - 0.9) / 0.1) ** 2) *
        (v < 0.5 ? 1 : -1);
      const drop = tilt * go * k * (0.8 + 0.2 * k) * (1 + 0.5 * s * s);
      return p.add(new Vector3(x * k, soft - drop, z * k));
    },
    close ? 26 : 16,
    vs.length - 1,
    {
      flip: true,
      vs,
      exact: detailNow() !== "far",
      color: (_, _u, v) => (v > 0.505 ? e : Math.abs(v * 2 - sew) < 0.02 ? d : c).clone(),
    },
  );
}
/** 玉の 上に ちらした 点（毛玉の こぶ）。 */
const dotsOn = (n: number) =>
  Array.from({ length: n }, (_, i) => {
    const y = 1 - (2 * i + 1) / n;
    const w = i * 2.39996;
    return new Vector3(Math.cos(w), 0, Math.sin(w)).multiplyScalar(Math.sqrt(1 - y * y)).setY(y);
  });
/** もこもこの 玉: 小さい こぶが あつまった 毛玉。 */
export function pom(at: P3, r: number, color: string, cols = 10, rows = 6) {
  const close = detailNow() === "close" && r > 0.03;
  const dots = dotsOn(close ? 26 : 14);
  const wide = close ? 0.42 : 0.62;
  const [light, dark] = [new Color(tone(color, 1.06)), new Color(tone(color, 0.84))];
  // こぶの まん中 1 → さかい 0
  const bump = (p: Vector3) => {
    const d = p.clone().normalize();
    const near = Math.max(...dots.map((q) => q.dot(d)));
    return Math.sqrt(Math.max(0, 1 - (Math.acos(Math.min(1, near)) / wide) ** 2));
  };
  const c = new Vector3(...at);
  return woven("plush", [
    ball(at, [r, r, r], close ? 13 : cols, close ? 9 : rows, {
      bend: (p) => p.multiplyScalar(0.92 + 0.11 * bump(p)),
      color: (p) => dark.clone().lerp(light, 0.25 + 0.75 * bump(p.clone().sub(c))),
    }),
  ])[0]!;
}
/** 頭の 表の 1点（角度・高さ）に はる 紙: x は 横、y は 上（頭の 丸みに そう）。 */
function patch(phi: number, y0: number, lift: number) {
  const c = atHeight(SKULL, phi, y0);
  const side = new Vector3(Math.cos(phi), 0, -Math.sin(phi));
  const up = c.clone().normalize().cross(side);
  return (x: number, y: number) =>
    onLump(SKULL, c.clone().addScaledVector(side, x).addScaledVector(up, y), lift);
}
/** 頭の 表の 1点に 形を 置く（z が 外・y が 上）。 */
function stick(geos: BufferGeometry[], phi: number, y: number, lift: number) {
  const p = atHeight(SKULL, phi, y, lift);
  const z = p.clone().normalize();
  const x = new Vector3(Math.cos(phi), 0, -Math.sin(phi));
  const m = new Matrix4().makeBasis(x, z.clone().cross(x), z).setPosition(p);
  return geos.map((g) => place(g, m));
}
/** n まいの 布の はぎ目: 目の 所だけ 細く 3本 ならべる 分け方と、はぎ目からの 近さ（1 = 目の 上）。 */
const panels = (n: number, mids: number[], close: number[]) => {
  if (detailNow() === "far") mids = [];
  if (detailNow() === "close") mids = close;
  const e = 0.045;
  const us = Array.from({ length: n }, (_, i) =>
    [0, e, ...mids, 1 - e].map((k) => (i + k) / n),
  ).flat();
  return {
    us: [...us, 1],
    seam: (u: number) => (Math.abs(u * n - Math.round(u * n)) < 1e-4 ? 1 : 0),
  };
};
const seamPaint = (color: string, seam: (u: number) => number, dark = 0.72): Paint => {
  const [c, d] = [new Color(color), new Color(tone(color, dark))];
  return (_, u) => (seam(u) ? d : c).clone();
};

/** ふちの 輪を 上へ つみ上げる 形: rows = [ふちからの 高さ, 太さ（ふちを 1）, 横の ずれ, 前後の ずれ]。上ほど 水平に なる。 */
function pot(
  rim: P3,
  lift: number,
  rows: [h: number, s: number, x?: number, z?: number][],
  color: Paint,
  cols: number,
  o: GridOptions & {
    bump?: (phi: number, v: number) => number;
    /** てっぺんの 高さ（頭の まん中から）と、そこまでの 高さ（帯は ぼうしの 形と 同じ 数を 書く）。 */
    top?: number;
    high?: number;
    /** 分ける 段の 数（書かなければ rows の 数）。 */
    steps?: number;
  } = {},
) {
  const from = once((phi) => atHeight(SKULL, phi, rimY(rim, phi), lift));
  const high = o.high ?? Math.max(...rows.map((r) => r[0]));
  const level = (o.top ?? 0.254) - high;
  const n = rows.length - 1;
  const lines = ([0, 1, 2, 3] as const).map((k) =>
    curve(rows.map((r, i): P2 => [i / n, r[k] ?? 0])),
  ) as [Row, Row, Row, Row];
  return grid(
    (u, v) => {
      const phi = u * TAU;
      const [h, w, x, z] = lines.map((f) => f(v)) as [number, number, number, number];
      const p = from(phi);
      const s = w * (1 + (o.bump?.(phi, v) ?? 0));
      return new Vector3(
        p.x * s + x,
        lerp(p.y, level, smoothstep(h / high, 0, 0.85)) + h,
        p.z * s + z,
      );
    },
    o.exact ? cols : round(cols),
    o.exact ? (o.steps ?? n) : tall(o.steps ?? n),
    { loop: true, color, rim: 0.012, rims: "v0", ...o },
  );
}
type Row = (v: number) => number;
/** 髪の 厚みの 上限。結んだ 髪などの 1か所だけ 高い 所では 上がらず、全体が ふくらむ 髪では 大きく なる。 */
const fullness = new WeakMap<PartArgs["onHair"], number>();
function thickest(a: PartArgs): number {
  const known = fullness.get(a.onHair);
  if (known !== undefined) return known;
  const p = new Vector3();
  const out = [0, 50, 100, 260, 310]
    .map(
      (deg) =>
        p.setFromMatrixPosition(a.onHair(deg, 0.15)).length() -
        atHeight(SKULL, deg * RAD, 0.15).length(),
    )
    .sort((x, y) => x - y);
  const most = Math.max(0.06, out[2]! * 1.5 + 0.01);
  fullness.set(a.onHair, most);
  return most;
}
/** 髪（着ぐるみなら フード）の 上の 場所。 */
function overHair(a: PartArgs, phi: number, y: number, lift: number, hood = true): Vector3 {
  const skull = atHeight(SKULL, phi, y);
  const p = new Vector3().setFromMatrixPosition(a.onHair(phi / RAD, y));
  // 着ぐるみ: フードの 上（build.ts が あとで 0.034 上げる 分を 引く）
  if (p.lengthSq() < 1e-6 && hood)
    return onLump(HOOD, skull, lift - 0.006).sub(new Vector3(0, 0.034, 0));
  const r = skull.length();
  const out = p.lengthSq() < 1e-6 ? 0.008 : MathUtils.clamp(p.length() - r, 0, thickest(a));
  return skull.multiplyScalar((r + out + lift) / r);
}
/** 髪の 束の みぞに 落ちず、束の とんがりにも つられない ように ならす。loop = 輪。 */
function evenOut(raw: number[], times: number, loop: boolean): (x: number) => number {
  const n = raw.length;
  const near = (list: number[], i: number) =>
    list[loop ? (i + n * 4) % n : MathUtils.clamp(i, 0, n - 1)]!;
  let out = raw;
  for (let k = 0; k < times; k += 1) {
    const soft = out.map((r, i) => (near(out, i - 1) + 2 * r + near(out, i + 1)) / 4);
    // さいごの 1回は ならすだけ
    out = k < times - 1 ? soft.map((r, i) => Math.max(r, lerp(r, raw[i]!, 0.5))) : soft;
  }
  return (x) => {
    const i = Math.floor(x);
    const f = x - i;
    const [a, b, c, d] = [-1, 0, 1, 2].map((k) => near(out, i + k)) as [
      number,
      number,
      number,
      number,
    ];
    return (
      0.5 *
      (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3)
    );
  };
}
/** 髪の 上を ぐるっと まわる 帯の 道（まん中の 高さ rim）。 */
function ringOver(a: PartArgs, rim: P3, lift: number, n = 28) {
  const raw = Array.from({ length: n }, (_, i) =>
    overHair(a, (i / n) * TAU, rimY(rim, (i / n) * TAU), 0).length(),
  );
  const wide = evenOut(raw, 4, true);
  return (phi: number) => {
    const p = atHeight(SKULL, phi, rimY(rim, phi));
    return p.multiplyScalar((wide(((((phi / TAU) % 1) + 1) % 1) * n) + lift) / p.length());
  };
}
/** 頭の 左右を またぐ 帯の 道（カチューシャ・ヘッドホン）。t = 0（自分の 左の 下）〜1（右の 下）、end = 下の はしの 高さ。 */
function archOver(a: PartArgs, end: number, lift: number, z = 0, n = 18) {
  const e = atHeight(SKULL, Math.PI / 2, end);
  const low = Math.acos(e.y / e.length());
  const raw = Array.from({ length: n + 1 }, (_, i) => {
    const al = lerp(low, -low, i / n);
    const d = new Vector3(Math.sin(al), Math.cos(al), z).normalize();
    const s = onLump(SKULL, d);
    const r = overHair(a, Math.atan2(d.x, d.z), Math.min(s.y, 0.2165), 0, false).length();
    return { skull: s.length(), out: r - s.length() };
  });
  // 結んだ 髪の 所だけ 外へ とび出さない ように、ふつうの 厚みで 止める
  const usual = raw.map((r) => r.out).sort((x, y) => x - y)[Math.floor(n / 2)]! + 0.014;
  const wide = evenOut(
    raw.map((r) => r.skull + Math.min(r.out, usual)),
    6,
    false,
  );
  return (t: number) => {
    const al = lerp(low, -low, t);
    return new Vector3(Math.sin(al), Math.cos(al), z)
      .normalize()
      .multiplyScalar(wide(MathUtils.clamp(t, 0, 1) * n) + lift);
  };
}
/** 布の リボン: 左右の 輪・結び目・（たれ）。まん中が 原点で、前を 向く。 */
function bow(w: number, h: number, color: string, tails = 0, more = 1): BufferGeometry[] {
  const [c, dark] = [new Color(color), new Color(tone(color, 0.7))];
  const n = Math.round(10 * more);
  const loop = (s: 1 | -1) =>
    ball([0, 0, 0], [w / 2, h / 2, h * 0.24], n, Math.round(6 * more), {
      // 結び目へ しぼみ、外は 丸く ふくらむ。まん中は 少し へこむ
      bend: (p) => {
        const k = p.x / (w / 2);
        const out = smoothstep(k, -1, 0.35);
        const x = s * (0.012 + (k * 0.5 + 0.5) * w);
        const y = p.y * lerp(0.3, 1, out) + h * 0.1 * out;
        const dent = Math.exp(-((p.y / (h * 0.2)) ** 2)) * h * 0.1 * out * (p.z > 0 ? 1 : 0);
        return new Vector3(x, y, p.z * lerp(0.7, 1.05, out) - dent - 0.012 * k);
      },
      color: (p) => {
        const k = Math.abs(p.x) / w;
        return dark.clone().lerp(c, smoothstep(k, 0.12, 0.62));
      },
    });
  // たれ: 下へ 広がり、先が 山の 形に 切れて いる
  const tail = (s: 1 | -1) =>
    ball([0, 0, 0], [h * 0.17, tails / 2, 0.0075], 6, 5, {
      e: 0.8,
      bend: (p) => {
        const t = 0.5 - p.y / tails;
        const x = p.x * lerp(0.45, 1.25, t);
        return new Vector3(
          s * (h * 0.08 + tails * 0.42 * t) + x,
          -tails * t * 0.95 + 0.9 * Math.abs(x) * smoothstep(t, 0.6, 1) * -1,
          p.z - h * 0.1 - 0.03 * Math.sin(t * Math.PI),
        );
      },
      color: (p) => dark.clone().lerp(c, 0.35 + 0.5 * smoothstep(-p.y, 0, tails)),
    });
  return [
    loop(1),
    loop(-1),
    ball([0, 0.002, h * 0.06], [h * 0.17, h * 0.2, h * 0.2], 8, 5, {
      e: 0.75,
      color: tone(color, 1.06),
    }),
    ...(tails ? [tail(1), tail(-1)] : []),
  ];
}
/** 形を まとめて 置く: 場所・向き（x・y・z の 回転）。 */
export function put(geos: BufferGeometry[], at: Vector3 | P3, turn: P3 = [0, 0, 0], size = 1) {
  const m = new Matrix4().compose(
    Array.isArray(at) ? new Vector3(...at) : at,
    new Quaternion().setFromEuler(new Euler(...turn, "YXZ")),
    new Vector3(size, size, size),
  );
  return geos.map((g) => place(g, m));
}
/** 頭の 表に 立てる: 上（y）が 外を 向き、前（z）が 正面の ほうを 向く。 */
export function stand(geos: BufferGeometry[], p: Vector3, up: Vector3, spin = 0) {
  const y = up.clone().normalize();
  const x = y
    .clone()
    .cross(new Vector3(Math.sin(spin), 0, Math.cos(spin)))
    .normalize();
  const m = new Matrix4().makeBasis(x, y, x.clone().cross(y)).setPosition(p);
  return geos.map((g) => place(g, m));
}

/** 1つに まとめて、布の 材質で 出す。 */
const hat = (
  make: (a: PartArgs) => [kind: Fabric, geos: BufferGeometry[]][],
  press?: HairPress,
): PartDef => ({
  press,
  make: (a) => [
    on(
      "head",
      make(a).flatMap(([kind, geos]) => woven(kind, geos)),
      { mat: fabric() },
    ),
  ],
});
/** ふちより 13mm 下まで 髪を おさえる。more = もっと 下から（うすい ふちの ぼうし。長い 髪が 上へ 出ない）。 */
const under = (rim: P3, more = 0): HairPress => ({
  rim: [rim[0] - 0.013, rim[1] - 0.012 - more, rim[2] - 0.01 - more],
  lift: 0.012,
});

// ── ふだん ──────────────────────────────────────────

const CAP: P3 = [0.09, 0.045, -0.005];
/** 頭の ふちに 付く 前の つば。 */
const bill = (rim: P3, color: string, half: number, long: number, tilt: number) =>
  visor((phi) => atHeight(SKULL, phi, rimY(rim, phi) + 0.012, 0.014), half, long, tilt, [
    color,
    tone(color, 1.2),
    tone(color, 0.5),
  ]);
/** 野球の ぼうし: 6まい はぎ・丸い つば・前に 星の ワッペン。 */
const cap = hat((a) => {
  const close = detailNow() === "close";
  const { us, seam } = panels(6, [0.35, 0.65], [0.26, 0.5, 0.74]);
  const deep = tone(a.color, 0.77);
  const puff: Lift = (v, phi) =>
    0.018 +
    0.02 * Math.sin(Math.min(1, v * 1.2) * Math.PI * 0.5) +
    0.008 * smoothstep(Math.cos(phi), 0.2, 1) * Math.sin(v * Math.PI) +
    0.006 * Math.sqrt(Math.abs(Math.sin(phi * 3))) * Math.sin(Math.PI * Math.min(1, v + 0.12));
  // ワッペンを はる 所: 布の 3mm 上
  const start = edgeOf(CAP);
  const paper = patch(0, 0.15, 0);
  const onCap = (x: number, y: number) => {
    const p = paper(x, y).normalize();
    const phi = Math.atan2(p.x, p.z);
    const v = 1 - Math.acos(p.y) / start(phi);
    return onLump(SKULL, p, puff(v, 0.2) + 0.0035);
  };
  return [
    [
      "plain",
      [
        dome(CAP, puff, seamPaint(a.color, seam), 0, 0, {
          us,
          vs: close ? cuts(8) : fineCuts(cuts(5)),
          exact: true,
        }),
        bill(CAP, deep, 64, 0.155, 0.46),
        ball([0, 0.2585, 0], [0.016, 0.009, 0.016], 8, 3, { color: deep }),
        sheet(star(0.046, 0.56), onCap, { color: CREAM, thick: 0.007, split: close ? 1 : 0 }),
      ],
    ],
  ];
}, under(CAP));

const KNIT: P3 = [0.086, 0.036, -0.01];
/** 編んだ 頭の 部分（上が ふんわり）。 */
const knitTop = (color: Paint, slouch = 0.022, rows = 5, o: GridOptions = {}) =>
  dome(
    [KNIT[0] + 0.03, KNIT[1] + 0.03, KNIT[2] + 0.03],
    (v) => 0.02 + slouch * smoothstep(v, 0.1, 0.8),
    color,
    22,
    rows,
    { rim: 0, ...o },
  );
/** 太い うねの 折り返し。 */
const cuff = (color: Paint, high = 0.058, fat = 0.0135) =>
  band(KNIT, [-0.004, high], 0.02, fat, color);
const beanie = hat(
  (a) => [
    ["knit", [knitTop(a.color)]],
    ["rib", [cuff(tone(a.color, 1.06))]],
    ["plush", [pom([0, 0.29, -0.012], 0.055, CREAM)]],
  ],
  under(KNIT),
);

const BERET: P3 = [0.112, 0.082, 0.03];
/** ベレー帽: ふっくら 丸い 布が 横へ たれる。 */
const beret = hat((a) => {
  return [
    [
      "plush",
      [
        pot(
          BERET,
          0.017,
          [
            [0.012, 1.0],
            [0.018, 1.15, 0.012, -0.004],
            [0.042, 1.3, 0.024, -0.01],
            [0.078, 1.32, 0.032, -0.014],
            [0.112, 1.16, 0.032, -0.014],
            [0.137, 0.8, 0.022, -0.01],
            [0.146, 0.4, 0.01, -0.005],
            [0.146, 0, 0.002, 0],
          ],
          (p) => new Color(a.color).multiplyScalar(lerp(0.82, 1, smoothstep(p.y, 0.06, 0.2))),
          23,
          {
            top: 0.268,
            steps: 10,
            bump: (phi, v) => 0.08 * Math.max(0, Math.cos(phi - 1.4)) * Math.sin(v * Math.PI),
          },
        ),
        tube(
          (v) => new Vector3(0.002 + 0.008 * v * v, 0.262 + 0.034 * v, 0),
          (v) => [0.0085 - 0.001 * v, 0.0085 - 0.001 * v],
          2,
          5,
          () => new Vector3(0, 0, 1),
          { color: a.color },
        ),
        ball([0.0105, 0.297, 0], [0.0105, 0.009, 0.0105], 6, 3, { color: a.color }),
      ],
    ],
    ["plain", [band(BERET, [-0.006, 0.02], 0.015, 0.006, tone(a.color, 0.74), 22, 2)]],
  ];
}, under(BERET));

const BUCKET: P3 = [0.112, 0.07, 0.035];
/** バケットハット: つばが 下を 向く・ぬい目の 線・横の 金具。 */
const bucket = hat(
  (a) => {
    const deep = tone(a.color, 0.8);
    const [c, d] = [new Color(a.color), new Color(deep)];
    const line = (_p: Vector3, _u: number, v: number) => (LINES.includes(v) ? d : c).clone();
    const LINES = [0.24, 0.4];
    const vs = [0, 0.215, 0.24, 0.265, 0.375, 0.4, 0.425, 0.49, 0.54, 1];
    const top: [number, number][] = [
      [0, 1],
      [0.06, 0.98],
      [0.118, 0.935],
      [0.138, 0.8],
      [0.143, 0.45],
      [0.144, 0],
    ];
    return [
      [
        "plain",
        [
          pot(BUCKET, 0.02, top, a.color, 23, { rim: 0 }),
          grid(
            (u, v) => {
              const phi = u * TAU;
              const k = v < 0.5 ? v / 0.5 : (1 - v) / 0.5;
              const p = atHeight(SKULL, phi, rimY(BUCKET, phi) + 0.006, 0.018);
              const out = new Vector3(p.x, 0, p.z).normalize();
              const th = v < 0.5 ? 0.006 : -0.006;
              const wave = 0.004 * Math.sin(phi * 3 + 0.6) * k;
              return p
                .addScaledVector(out, 0.066 * k + 0.004)
                .setY(
                  p.y -
                    0.048 * k ** 1.15 +
                    th * Math.sqrt(1 - Math.max(0, (k - 0.9) / 0.1) ** 2) +
                    wave,
                );
            },
            detailNow() === "close" ? 40 : 25,
            vs.length - 1,
            { loop: true, flip: true, color: line, vs, exact: detailNow() !== "far" },
          ),
          // 横の 金具
          ...[52, 66, -52, -66].map((deg) => {
            const p = atHeight(SKULL, deg * RAD, rimY(BUCKET, deg * RAD) + 0.045, 0.0);
            const out = new Vector3(p.x, 0, p.z).normalize();
            const at = atHeight(SKULL, deg * RAD, rimY(BUCKET, deg * RAD), 0.02).multiplyScalar(
              0.985,
            );
            return stand(
              [ball([0, 0, 0], [0.0085, 0.0045, 0.0085], 6, 2, { color: "#fff3d0" })],
              new Vector3(at.x, p.y, at.z),
              out,
            )[0]!;
          }),
        ],
      ],
    ];
  },
  under([0.1, 0.05, 0.02]),
);

const NEWS: P3 = [0.1, 0.055, 0.02];
/** キャスケット: 8まい はぎの ふくらんだ 布・小さい つば・てっぺんの くるみボタン。 */
const newsboy = hat(
  (a) => {
    const { us, seam } = panels(8, [0.5], [0.24, 0.5, 0.76]);
    const deep = tone(a.color, 0.78);
    return [
      [
        "plush",
        [
          pot(
            NEWS,
            0.018,
            [
              [0.014, 1],
              [0.028, 1.06, 0, 0.004],
              [0.056, 1.1, 0, 0.002],
              [0.09, 1.07, 0, -0.004],
              [0.124, 0.92, 0, -0.008],
              [0.148, 0.62, 0, -0.008],
              [0.158, 0.24, 0, -0.004],
              [0.158, 0, 0, 0],
            ],
            seamPaint(a.color, seam, 0.66),
            0,
            {
              us,
              exact: true,
              steps: detailNow() === "close" ? 10 : 7,
              bump: (phi, v) =>
                0.05 * (Math.sqrt(Math.abs(Math.sin(phi * 4))) - 0.7) * Math.sin(v * Math.PI),
            },
          ),
        ],
      ],
      [
        "plain",
        [
          band(NEWS, [-0.005, 0.024], 0.016, 0.006, deep, 22, 1),
          bill(NEWS, deep, 56, 0.118, 0.36),
          ball([0, 0.256, 0], [0.02, 0.012, 0.02], 8, 3, { color: deep }),
        ],
      ],
    ];
  },
  under(NEWS, 0.022),
);

const FEDORA: P3 = [0.104, 0.07, 0.035];
/** 中おれぼうし: てっぺんの くぼみ・こい 帯・横に 小さい 羽。 */
const fedora = hat((a) => {
  const dark = tone(a.color, 0.42);
  // 段ごとの 高さと 太さ
  const rows: P2[] = [
    [0, 1],
    [0.05, 0.98],
    [0.105, 0.91],
    [0.15, 0.82],
    [0.171, 0.7],
    [0.163, 0.46],
    [0.142, 0.2],
    [0.138, 0],
  ];
  const [high, wide] = [0, 1].map((k) => curve(rows.map((q, i): P2 => [i / 7, q[k]!]))) as [
    Row,
    Row,
  ];
  const crown = grid(
    (u, v) => {
      const phi = u * TAU;
      const p = atHeight(SKULL, phi, rimY(FEDORA, phi), 0.02);
      const [h, s] = [high(v), wide(v)];
      const up = smoothstep(h, 0.05, 0.15);
      // 前の 左右を つまむ
      const pinch =
        1 -
        0.26 * up * Math.exp(-(((Math.abs(phi > Math.PI ? phi - TAU : phi) - 0.72) / 0.34) ** 2));
      return new Vector3(
        p.x * s * pinch,
        lerp(p.y, 0.104, smoothstep(h, 0, 0.13)) +
          h -
          0.014 * up * smoothstep(-p.z, -0.05, 0.2) -
          // てっぺんの まん中の 折り目（前から 見て V に へこむ）
          0.034 * smoothstep(v, 0.45, 0.62) * Math.exp(-(((p.x * s) / 0.05) ** 2)),
        p.z * s * lerp(1, 0.97, up),
      );
    },
    round(24),
    tall(7),
    { loop: true, color: a.color },
  );
  const feather = (len: number, lean: number, color: string) =>
    ball([0, len / 2, 0], [len * 0.17, len / 2, 0.006], 6, 5, {
      color,
      bend: (p) =>
        new Vector3(p.x * (1 - 0.35 * (p.y / len)) + lean * (p.y / len + 0.5) ** 2, p.y, p.z),
    });
  return [
    ["plush", [crown]],
    [
      "plain",
      [
        brim(
          FEDORA,
          0.018,
          (phi) => 0.066 + 0.01 * Math.cos(phi) ** 2,
          (k, phi) =>
            // 前は 下がり、横と 後ろは 上へ そる
            lerp(-0.014, 0.02, smoothstep(Math.cos(phi), -0.1, 0.75)) * k * k,
          (_, _u, v) => new Color(v > 0.55 ? tone(a.color, 0.76) : a.color),
          { cols: 26, thick: 0.013 },
        ),
        pot(
          FEDORA,
          0.0265,
          [
            [0.004, 1],
            [0.042, 0.985],
            [0.047, 0.95],
          ],
          dark,
          24,
          { rim: 0, high: 0.169, top: 0.273 },
        ),
        ...put(
          [
            feather(0.085, 0.012, "#f3e2b8"),
            ...put([feather(0.066, 0.014, "#d9663f")], [0.012, 0, 0.004], [0, 0, -0.3]),
          ],
          atHeight(SKULL, 66 * RAD, 0.085, 0.034),
          [-0.12, 66 * RAD, -0.35],
        ),
      ],
    ],
  ];
}, under(FEDORA));

/** サンバイザー: 上が あいて 髪が 見える。つばの 裏は 色ちがい。 */
const sunvisor = hat((a) => {
  const rim: P3 = [0.112, 0.075, 0.03];
  const ring = ringOver(a, rim, 0.002);
  const deep = tone(a.color, 0.84);
  const strap = grid(
    (u, v) => {
      const p = ring(u * TAU);
      const b = v * Math.PI;
      const k = 1 + (0.013 * Math.sin(b) ** 0.7) / Math.hypot(p.x, p.z);
      return new Vector3(p.x * k, p.y - 0.023 * Math.cos(b), p.z * k);
    },
    round(30),
    5,
    { loop: true, color: a.color, rim: 0.016 },
  );
  const back = ring(Math.PI);
  return [
    [
      "plain",
      [
        strap,
        visor(
          (phi) => {
            const p = ring(phi);
            return p.setY(p.y + 0.002);
          },
          64,
          0.155,
          0.46,
          [tone(a.color, 0.96), "#c4e2da", "#5fb8a8"],
          0.014,
        ),
        // 後ろの とめ具
        ball([back.x, back.y, back.z - 0.01], [0.03, 0.016, 0.008], 8, 4, { e: 0.6, color: deep }),
      ],
    ],
  ];
});

/** ヘッドホン: 厚い パッドの 帯と、大きい 丸い 耳あて。 */
const headphones = hat((a) => {
  const dark = "#3a3d47";
  const arch = archOver(a, -0.012, 0.003);
  const side = Math.max(arch(0).x, 0.243);
  /** 上から 見て まん丸の 厚い 円ばん（wide 半径・high 厚み・e 角の 立ち方）。 */
  const cup = (at: P3, [wide, high]: P2, rows: number, e: number, color: string) =>
    grid(
      (u, v) => {
        const [w, b] = [u * TAU, (v - 0.5) * Math.PI];
        const q = Math.max(0, Math.cos(b)) ** e * wide;
        const y = Math.sign(b) * Math.abs(Math.sin(b)) ** e * high;
        return new Vector3(at[0] + Math.sin(w) * q, at[1] + y, at[2] + Math.cos(w) * q);
      },
      detailNow() === "close" ? 17 : 13,
      rows,
      { loop: true, color },
    );
  const cups = ([1, -1] as const).flatMap((s) => {
    const turn: P3 = [0, 0, -s * (Math.PI / 2)];
    return put(
      [
        // 上（y）が 外。やわらかい パッド → 本体 → まん中の 丸い ふた
        cup([0, -0.012, 0], [0.066, 0.024], 4, 0.8, dark),
        cup([0, 0.014, 0], [0.06, 0.025], 5, 0.72, a.color),
        cup([0, 0.033, 0], [0.036, 0.0085], 2, 1, "#ffb86b"),
      ],
      [s * side, -0.05, -0.008],
      turn,
    );
  });
  // はしは 丸く 細く なる
  const strap = (r: P2, lift: number, from: number, color: string, sides: number, rows: number) =>
    tube(
      (v) => {
        const p = arch(lerp(from, 1 - from, v));
        return p.addScaledVector(p.clone().normalize(), lift);
      },
      (v) => {
        const k = from ? Math.sqrt(Math.max(0.02, 1 - (2 * Math.abs(v - 0.5)) ** 8)) : 1;
        return [r[0] * k, r[1] * k];
      },
      detailNow() === "close" ? Math.round(rows * 1.6) : rows,
      sides,
      (p) => p.clone().normalize(),
      { color, square: 3 },
    );
  return [
    [
      "plain",
      [
        strap([0.021, 0.0095], 0.014, 0.0, a.color, 8, 14),
        // 頭の 上の パッド
        strap([0.025, 0.011], 0.003, 0.2, dark, 6, 8),
        ...cups,
      ],
    ],
  ];
});

/** ヘアバンド: 太い やわらかい 布。前で 小さく 結ぶ。 */
const hairband = hat((a) => {
  const rim: P3 = [0.13, 0.075, 0.0];
  const ring = ringOver(a, rim, 0.003);
  const [c, d] = [new Color(a.color), new Color(tone(a.color, 0.8))];
  const cloth = grid(
    (u, v) => {
      const phi = u * TAU;
      const p = ring(phi);
      const near = Math.exp(-(((phi > Math.PI ? phi - TAU : phi) / 0.3) ** 2));
      const high = 0.035 * (1 - 0.35 * near);
      const b = v * Math.PI;
      // 布の しわ 1本
      const crease = 0.0055 * Math.exp(-(((v - 0.55 - 0.1 * Math.sin(phi * 2)) / 0.1) ** 2));
      // まん中は ふっくら、上下の ふちは 髪に 少し めりこむ
      const k = 1 + (0.03 * Math.sin(b) ** 0.75 - 0.009 - crease) / p.length();
      return new Vector3(p.x * k, p.y * k - high * Math.cos(b), p.z * k);
    },
    round(28),
    tall(6),
    {
      loop: true,
      rim: 0.016,
      rims: "v0",
      color: (_, u, v) =>
        c.clone().lerp(d, 0.8 * Math.exp(-(((v - 0.55 - 0.1 * Math.sin(u * TAU * 2)) / 0.1) ** 2))),
    },
  );
  const f = ring(0);
  return [
    [
      "terry",
      [cloth, ...put(bow(0.088, 0.112, a.color), [0, f.y + 0.01, f.z + 0.03], [-0.2, 0, 0.06])],
    ],
  ];
});

// ── 季節 ────────────────────────────────────────────

const STRAW: P3 = [0.104, 0.075, 0.045];
/** むぎわらぼうし: 編み目・赤い リボン・少し 波打つ 広い つば。 */
const straw = hat((a) => {
  const ribbon = "#d9534f";
  const p = atHeight(SKULL, -62 * RAD, 0.1, 0.044);
  return [
    [
      "straw",
      [
        pot(
          STRAW,
          0.02,
          [
            [0, 1],
            [0.06, 0.98],
            [0.11, 0.9],
            [0.142, 0.67],
            [0.152, 0.36],
            [0.153, 0],
          ],
          a.color,
          24,
          { rim: 0 },
        ),
        brim(
          STRAW,
          0.018,
          () => 0.1,
          (k, phi) =>
            0.03 * k ** 1.6 - 0.011 * k * Math.sin(phi * 4 + 0.9) - 0.012 * k * Math.cos(phi),
          (_, _u, v) => new Color(v > 0.5 ? tone(a.color, 0.84) : a.color),
          { cols: 31, thick: 0.013 },
        ),
      ],
    ],
    [
      "plain",
      [
        pot(
          STRAW,
          0.026,
          [
            [0.004, 1.0],
            [0.042, 0.997],
            [0.047, 0.955],
          ],
          ribbon,
          24,
          { rim: 0, high: 0.153 },
        ),
        ...put(bow(0.056, 0.062, ribbon, 0.05, 0.75), [p.x, 0.122, p.z], [0.05, -62 * RAD, 0]),
      ],
    ],
  ];
}, under(STRAW));

/** 花びら 5まいの 花（前が z・うらも ある）: 花びらは 1まいずつ 丸く、さかいが へこむ。まん中は 丸い 玉。 */
function blossom(r: number, color: string, core = "#ffc93c", seen = true): BufferGeometry[] {
  const [c, d] = [new Color(color), new Color(tone(color, 0.7))];
  // 後ろの 花（seen = false）は、大写しでも ふつうの 細かさ
  const d0 = detailNow() === "close" && !seen ? "normal" : detailNow();
  const per = d0 === "close" ? 6 : d0 === "normal" ? 4 : 3;
  // さいごの 2つは うらがわ
  const ks = d0 === "close" ? [0, 0.38, 0.72, 1, 0] : [0, 0.55, 1, 0];
  const n = ks.length - 1;
  const top = ks.indexOf(1);
  /** 花びらの まん中からの ずれ（-1〜1。1 = となりとの さかい）。 */
  const off = (u: number) => (((u * 5 + 0.5) % 1) - 0.5) * 2;
  const edge = (t: number) => {
    const w = (t * Math.PI) / 5;
    return 0.6 * Math.cos(w) + Math.sqrt(Math.max(0, 0.4 ** 2 - (0.6 * Math.sin(w)) ** 2));
  };
  return [
    grid(
      (u, v) => {
        const [a, i, t] = [u * TAU, Math.round(v * n), off(u)];
        const k = ks[i]!;
        const q = r * k * lerp(1, edge(t), Math.min(1, k * 1.6));
        const up = r * (0.06 + 0.3 * Math.sin(k * 2.1) * (1 - 0.6 * Math.abs(t) ** 2.5));
        return new Vector3(Math.sin(a) * q, Math.cos(a) * q, i > top ? up * k - r * 0.13 : up);
      },
      5 * per,
      n,
      {
        loop: true,
        flip: true,
        exact: true,
        color: (_, u, v) => {
          const [i, t] = [Math.round(v * n), Math.abs(off(u))];
          if (i > top) return d.clone();
          const k = ks[i]!;
          return d.clone().lerp(c, smoothstep(k, 0.05, 0.62) * (1 - 0.42 * t ** 3 * (1 - 0.3 * k)));
        },
      },
    ),
    ball([0, 0, r * 0.24], [r * 0.25, r * 0.25, r * 0.17], 6, 3, { color: core }),
  ];
}
/** 葉（根もとが 原点・y へ のびる。うらも ある）。まん中の すじが 明るい。 */
const leaf = (len: number, color: string) => {
  const [c, d] = [new Color(color), new Color(tone(color, 1.3))];
  return grid(
    (u, v) => {
      const w = len * 0.27 * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.08)) ** 0.75;
      const j = Math.round(u * 4) % 4;
      const s = [0, 1, 0, -1][j]!;
      return new Vector3(
        s * w,
        v * len,
        0.3 * w * Math.abs(s) + 0.16 * len * v * v + (j === 2 ? -0.06 * len : 0),
      );
    },
    4,
    3,
    { loop: true, exact: true, color: (_, u) => (Math.round(u * 4) % 4 === 0 ? d : c).clone() },
  );
};
/** 花かんむり: 大きい 花 3つと 中くらいの 花 4つを 交互に、間に 小さい つぼみ。葉は 花の 下から 2まいずつ 出る。 */
const flowerCrown = hat((a) => {
  const ring = ringOver(a, [0.128, 0.09, 0.03], 0.006);
  /** 輪の deg 度の 所に、外（少し 上）へ 向けて 置く。 */
  const lay = (deg: number, geos: BufferGeometry[], out: number, turn = 0, up = 0) => {
    const p = ring(deg * RAD);
    const d = new Vector3(p.x, p.y * 0.55, p.z).normalize();
    p.addScaledVector(d, out).setY(p.y + up);
    return put(geos, p, [-Math.asin(d.y), Math.atan2(d.x, d.z), turn]);
  };
  const [white, yellow] = ["#fff8ea", "#ffdc78"];
  const flowers: [deg: number, r: number, color: string, core?: string][] = [
    [-6, 0.062, a.color],
    [42, 0.047, white],
    [90, 0.058, a.color],
    [140, 0.047, yellow, "#f0913a"],
    [-52, 0.047, yellow, "#f0913a"],
    [-100, 0.06, white],
    [-154, 0.048, a.color],
  ];
  const far = detailNow() === "far";
  return [
    [
      "plain",
      [
        tube(
          (v) => ring(v * TAU),
          () => [0.0085, 0.0085],
          22,
          5,
          (p) => p.clone().normalize(),
          { color: "#6fae5c" },
        ),
        ...flowers.flatMap(([deg, r, color, core], i) => [
          ...lay(
            deg,
            blossom(r, color, core, Math.abs(deg) < 95),
            0.012,
            deg * 0.7,
            i % 2 ? -0.004 : 0.004,
          ),
          // 花より 外へ 出る 葉 2まい
          ...([1, -1] as const).flatMap((s) =>
            lay(deg, [leaf(r + 0.036, i % 2 ? "#6fae5c" : "#8cc56e")], 0.004, -s * (1.5 + 0.2 * s)),
          ),
        ]),
        // つぼみ
        ...(far ? [] : [18, 66, -29, -76, 115, -127, 180]).flatMap((deg, i) =>
          lay(
            deg,
            [
              ball([0, 0.004, 0.008], [0.0155, 0.0185, 0.0145], 5, 4, {
                color: [white, yellow, a.color][i % 3],
              }),
            ],
            0.008,
            0,
            i % 2 ? 0.014 : -0.012,
          ),
        ),
      ],
    ],
  ];
});

/** みみつき ニット: 白い もこもこの うら地・もようの 帯・ひもの 先の ポンポン。 */
const earflap = hat(
  (a) => {
    const [c, w] = [new Color(a.color), new Color(CREAM)];
    // 白い 線と、白い 上（はしに 点を 2つずつ 置いて にじませない）
    const vs = [0, 0.22, 0.235, 0.33, 0.345, 0.5, 0.515, 0.75, 1];
    const inBand = (v: number) => (v > 0.23 && v < 0.34) || v > 0.51;
    /** 顔の 横の 面。x = 前後（＋が 前）・y = 高さ・out = 頭の 表からの 浮き。 */
    const flapAt = (s: 1 | -1, x: number, y: number, out: number) =>
      atHeight(SKULL, s * (92 * RAD - x / 0.215), y, out);
    // 耳と ほおを つつむ 舌の 形（上は ふちの 下に かくれる。下は 丸い）
    const LOW = -0.118;
    const line = (w: number): P2 => {
      const [x, y] = [Math.sin(w), Math.cos(w)];
      const n = y > 0 ? 4 : 2.3;
      const k = (Math.abs(x) ** n + Math.abs(y) ** n) ** (-1 / n);
      return [0.062 * x * k, -0.02 + (y > 0 ? 0.09 : -0.02 - LOW) * y * k];
    };
    const flaps = ([1, -1] as const).map((s) =>
      grid(
        (u, v) => {
          // まん中 → ふち → 裏。ふちまで 編んだ 布で、ふっくら 1.5cm より 厚い
          const k = Math.min(1, v * 1.25);
          const [x, y] = line(-s * u * TAU);
          const cy = -0.03;
          const h = cy + (y - cy) * k;
          // 上は 白い ふちの 下へ 入る
          const fat = 0.034 * (1 - 0.75 * smoothstep(h, -0.02, 0.045));
          const out = v > 0.8 ? 0.004 : 0.016 + fat * Math.sqrt(Math.max(0, 1 - k ** 3));
          return flapAt(s, x * k, h, out);
        },
        detailNow() === "close" ? 18 : 14,
        5,
        { loop: true, vs: [0, 0.42, 0.68, 0.8, 1], exact: true, color: a.color },
      ),
    );
    const fur = ([1, -1] as const).map((s) =>
      tube(
        (t) => {
          const [x, y] = line(lerp(0.22, 0.78, t) * TAU);
          return flapAt(s, x * 1.02, y - 0.002, 0.0135);
        },
        () => [0.0088, 0.0088],
        detailNow() === "close" ? 11 : 8,
        5,
        (p) => new Vector3(p.x, 0, p.z).normalize(),
        { color: CREAM },
      ),
    );
    // 三つ編みの ひも: 布の 先の まん中から
    const cords = ([1, -1] as const).map((s) => {
      const p = flapAt(s, 0, LOW + 0.004, 0.018);
      const q = new Vector3(s * 0.222, -0.232, 0.03);
      const twists = 6;
      return tube(
        (v) =>
          p
            .clone()
            .lerp(q, v)
            .add(new Vector3(s * 0.012 * Math.sin(v * Math.PI), 0, 0)),
        (v) => {
          const k = 0.0052 + 0.0028 * Math.abs(Math.sin(v * Math.PI * twists));
          return [k, k];
        },
        detailNow() === "close" ? 10 : 4,
        5,
        () => new Vector3(0, 0, 1),
        { color: CREAM },
      );
    });
    return [
      [
        "knit",
        [
          knitTop((_, _u, v) => (inBand(v) ? w : c).clone(), 0.024, 0, { vs, exact: true }),
          ...flaps,
          ...cords,
        ],
      ],
      [
        "plush",
        [
          band(KNIT, [-0.006, 0.04], 0.02, 0.018, CREAM, 23, 3),
          ...fur,
          pom([0, 0.292, -0.01], 0.05, CREAM, 9, 6),
          pom([0.222, -0.246, 0.03], 0.026, CREAM, 7, 5),
          pom([-0.222, -0.246, 0.03], 0.026, CREAM, 7, 5),
        ],
      ],
    ];
  },
  { rim: [0.072, -0.085, -0.02], lift: 0.012 },
);

/** 丸い 耳（中の 色つき）。上（y）へ 立つ。 */
export const roundEar = (r: number, color: string, inner: string): BufferGeometry[] => [
  ball([0, r * 0.45, 0], [r, r * 0.96, r * 0.5], 11, 6, { color }),
  ball([0, r * 0.48, r * 0.34], [r * 0.62, r * 0.6, r * 0.24], 9, 3, { color: inner }),
];
/** 頭の 左右に 立てる: al = 真上からの 角度・phi = 前後の 向き。 */
const twoEars = (al: number, lift: number, make: (s: 1 | -1) => BufferGeometry[], phi = 92) =>
  ([1, -1] as const).flatMap((s) => {
    const d = dirOf(s * phi * RAD, al * RAD);
    return stand(make(s), onLump(SKULL, d, lift), d.clone().setY(d.y + 0.25));
  });
/** 頭の 表の 小さい 玉（目・鼻・ほっぺ）。x・y0 = 正面から 見た 場所。 */
const dot = (x: number, y: number, lift: number, r: P3, color: string, cols = 6, rows = 3) =>
  stick([ball([0, 0, 0], r, cols, rows, { color })], Math.asin(x / 0.19), y, lift)[0]!;
/** くまの ニット: 丸い 耳・鼻と 目。 */
const bearKnit = hat(
  (a) => [
    ["knit", [knitTop(a.color, 0.02)]],
    ["rib", [cuff(tone(a.color, 0.84), 0.036, 0.011)]],
    ["plush", twoEars(47, 0.026, () => roundEar(0.056, a.color, tone(a.color, 1.5)))],
    [
      "plain",
      [
        dot(0, 0.138, 0.033, [0.044, 0.031, 0.017], "#fbe9cf", 11, 4),
        dot(0, 0.15, 0.0505, [0.0155, 0.011, 0.008], "#3b2a24"),
        dot(0.068, 0.153, 0.037, [0.0105, 0.0135, 0.007], "#3b2a24"),
        dot(-0.068, 0.153, 0.037, [0.0105, 0.0135, 0.007], "#3b2a24"),
        dot(0.092, 0.128, 0.035, [0.0175, 0.0115, 0.006], "#ff9f8e"),
        dot(-0.092, 0.128, 0.035, [0.0175, 0.0115, 0.006], "#ff9f8e"),
      ],
    ],
  ],
  under(KNIT),
);
/** かえるの ニット: 上に 飛び出した 目・ほっぺ。 */
const frogKnit = hat(
  (a) => [
    ["knit", [knitTop(a.color, 0.02)]],
    ["rib", [cuff(tone(a.color, 0.84), 0.036, 0.011)]],
    [
      "plush",
      twoEars(
        33,
        0.022,
        () => [ball([0, 0.022, 0], [0.054, 0.05, 0.047], 11, 6, { color: a.color })],
        80,
      ),
    ],
    [
      "plain",
      [
        ...twoEars(
          33,
          0.022,
          () => [
            ball([0, 0.026, 0.026], [0.037, 0.036, 0.029], 10, 5, { color: "#fffdf6" }),
            ball([0, 0.026, 0.047], [0.018, 0.022, 0.011], 7, 3, { color: "#2d2622" }),
            ball([-0.006, 0.034, 0.056], [0.006, 0.006, 0.004], 5, 2, { color: "#ffffff" }),
          ],
          80,
        ),
        dot(0.095, 0.132, 0.034, [0.019, 0.0125, 0.006], "#ff9c94"),
        dot(-0.095, 0.132, 0.034, [0.019, 0.0125, 0.006], "#ff9c94"),
        // にっこり した 口
        tube(
          (v) => {
            const x = lerp(-0.055, 0.055, v);
            return patch(0, 0.142, 0.0345)(x, 0.017 * (x / 0.055) ** 2);
          },
          () => [0.0042, 0.0042],
          6,
          4,
          (p) => p.clone().normalize(),
          { color: tone(a.color, 0.42) },
        ),
      ],
    ],
  ],
  under(KNIT),
);

/** はちまき: 2色の 布を ねじって 頭に まき、おでこの 横で 結ぶ。 */
const hachimaki = hat((a) => {
  const ring = ringOver(a, [0.112, 0.066, 0.012], 0);
  const c = new Color(a.color);
  // もう 1本の 布: 明るい 色には 赤、こい 色には 白
  const b = new Color(c.getHSL({ h: 0, s: 0, l: 0 }).l > 0.62 ? "#e8574e" : "#fff6ec");
  const turns = 8;
  const rope = grid(
    (u, v) => {
      const phi = u * TAU;
      const w = v * TAU;
      const p = ring(phi);
      const out = new Vector3(p.x, 0, p.z).normalize();
      const r = 0.025 * (0.7 + 0.3 * Math.abs(Math.cos(w)) ** 0.6);
      const t = w + turns * phi;
      // 髪に 半分 めりこませて、横への はみ出しを 1cm ほどに おさえる
      return p.addScaledVector(out, r * 0.7 * Math.cos(t) - 0.002).setY(p.y + r * Math.sin(t));
    },
    detailNow() === "close" ? 66 : 43,
    6,
    {
      loop: true,
      exact: detailNow() !== "far",
      // 面の 線を ねじれに そわせる（2本の 布の さかいが はっきり する）
      vs: [0.262, 0.5, 0.738, 0.762, 1, 1.238, 1.262],
      color: (_, _u, v) => (v < 0.75 || v > 1.25 ? b : c).clone(),
    },
  );
  const deg = 34;
  const k = ring(deg * RAD);
  k.addScaledVector(new Vector3(k.x, 0, k.z).normalize(), 0.012);
  const end = (turn: number, len: number, cloth: Color) =>
    put(
      [
        ball([0, len / 2, 0], [0.027, len / 2, 0.011], 7, 6, {
          bend: (p) => {
            const t = p.y / len + 0.5;
            return new Vector3(p.x * lerp(0.5, 1.2, t), p.y, p.z + 0.018 * t * t);
          },
          color: () => cloth.clone(),
        }),
      ],
      k,
      [-0.15, deg * RAD, turn],
    );
  return [
    [
      "plain",
      [
        rope,
        ball([k.x, k.y, k.z], [0.032, 0.034, 0.028], 9, 5, { color: a.color }),
        ...end(0.62, 0.105, c),
        ...end(-0.72, 0.1, b),
      ],
    ],
  ];
});

// ── しごと・あそび ──────────────────────────────────

/** ねこみみ: カチューシャと、ふわふわの 耳。 */
const catears = hat((a) => {
  const arch = archOver(a, 0.012, 0.001);
  const ear = (s: 1 | -1) => {
    const p = arch(s === 1 ? 0.31 : 0.69);
    const up = p.clone().normalize();
    up.y += 0.35;
    const shape = (k: number, z: number, color: Paint, h: number) =>
      ball([0, 0, 0], [0.05 * k, h, 0.021 * k], 11, 7, {
        // 下は 広く、先は 丸く とがる
        bend: (q) => {
          const t = q.y / h;
          const w = t < 0 ? 1 : 1 - 0.72 * t ** 1.4;
          return new Vector3(q.x * w * 1.12, q.y * (t < 0 ? 0.35 : 1), q.z * w + z + 0.008 * t);
        },
        color,
      });
    const [dark, c] = [new Color(tone(a.color, 0.8)), new Color(a.color)];
    return stand(
      [
        shape(1.12, 0, (q) => dark.clone().lerp(c, smoothstep(q.y, 0, 0.07)), 0.104),
        ...put([shape(0.7, 0, "#ffb3bd", 0.067)], [0, 0.008, 0.0145]),
      ],
      p.addScaledVector(up, 0.004),
      up,
    );
  };
  return [
    [
      "plain",
      [
        tube(
          // 下の はしは 細く なって、髪の 中へ 入る
          (v) => {
            const p = arch(v);
            return p.addScaledVector(
              p.clone().normalize(),
              -0.02 * smoothstep(Math.abs(v - 0.5), 0.36, 0.5),
            );
          },
          (v) => [0.0125 * Math.min(1, 0.4 + 5 * Math.min(v, 1 - v)), 0.0062],
          round(18),
          6,
          (p) => p.clone().normalize(),
          { color: tone(a.color, 0.86) },
        ),
      ],
    ],
    ["plush", [...ear(1), ...ear(-1)]],
  ];
});

/** 王かん: ふっくらした 金の 5つの 山・玉・赤い 布。少し かたむけて のせる。 */
const crown = hat((a) => {
  const top = overHair(a, 0, 0.2165, 0).y;
  const deep = tone(a.color, 0.74);
  const N = 5;
  const wall = (v: number, phi: number) =>
    0.036 + 0.05 * v * Math.abs(Math.cos((N / 2) * phi)) ** 1.5;
  const r0 = 0.088;
  const base = grid(
    (u, v) => {
      const phi = u * TAU;
      const k = Math.min(1, v * 1.25);
      const y = v < 0.8 ? wall(1, phi) * k : wall(1, phi);
      const r = r0 + 0.016 * (y / 0.086) - (v > 0.8 ? 0.012 * (v - 0.8) * 5 : 0);
      return new Vector3(Math.sin(phi) * r, y, Math.cos(phi) * r);
    },
    detailNow() === "close" ? 45 : 30,
    3,
    {
      loop: true,
      exact: true,
      vs: [0, 0.4, 0.8, 1],
      color: (p) => new Color(deep).lerp(new Color(a.color), smoothstep(p.y, 0, 0.05)),
      rim: 0.03,
      rims: "v1",
    },
  );
  const pt = (i: number, y: number, r: number) => {
    const phi = (i / N) * TAU;
    return [Math.sin(phi) * r, y, Math.cos(phi) * r] as P3;
  };
  const gems = ["#ff6f7d", "#6cc6f5", "#8fd77f", "#ffb54d", "#c79bf2"];
  const ringOf = (y: number, r: number, fat: number) =>
    tube(
      (v) => new Vector3(Math.sin(v * TAU) * r, y, Math.cos(v * TAU) * r),
      () => [fat, fat * 0.8],
      round(18),
      5,
      (p) => new Vector3(p.x, 0, p.z).normalize(),
      { color: a.color },
    );
  const list = [
    base,
    ringOf(0.006, r0 + 0.004, 0.01),
    ...Array.from({ length: N }, (_, i) =>
      ball(pt(i, 0.092, 0.105), [0.0135, 0.0135, 0.0135], 6, 4, { color: a.color }),
    ),
    ...Array.from(
      { length: N },
      (_, i) =>
        put(
          [ball([0, 0, 0], [0.0135, 0.0165, 0.0075], 7, 2, { color: gems[i]! })],
          pt(i, 0.038, 0.095),
          [0, (i / N) * TAU, 0],
        )[0]!,
    ),
  ];
  const lay = (g: BufferGeometry[]) => put(g, [0.03, top - 0.03, 0.012], [0.12, 0, -0.16], 1.22);
  return [
    ["gloss", lay(list)],
    ["plush", lay([ball([0, 0.026, 0], [0.082, 0.05, 0.082], 11, 5, { color: "#d8434e" })])],
  ];
});

/** 大きい リボン: 頭の 後ろの 上。前からも 左右の 輪が 見える。 */
const bigRibbon = hat((a) => {
  const p = overHair(a, Math.PI, 0.196, 0);
  return [
    [
      "plain",
      put(bow(0.158, 0.172, a.color, 0.25, 1.2), [0, p.y + 0.052, p.z - 0.022], [0.42, 0, 0]),
    ],
  ];
});

/** パーティーの ぼうし: しまの 三角・先の ポンポン・ふちの フリル。 */
const party = hat((a) => {
  const top = overHair(a, 0, 0.2165, 0).y;
  const cream = new Color(CREAM);
  const c = new Color(a.color);
  const n = 3;
  const vs = [
    0,
    ...Array.from({ length: n * 2 - 1 }, (_, i) => (i + 1) / (n * 2)).flatMap((v) => [
      v - 0.006,
      v + 0.006,
    ]),
    1,
  ];
  const cone = grid(
    (u, v) => {
      const phi = u * TAU;
      const r = lerp(0.082, 0.007, v) + 0.006 * Math.sin(v * Math.PI);
      return new Vector3(Math.sin(phi) * r, 0.19 * v, Math.cos(phi) * r);
    },
    detailNow() === "close" ? 26 : 16,
    1,
    {
      loop: true,
      vs,
      exact: detailNow() !== "far",
      color: (_, _u, v) => (Math.floor(v * n * 2) % 2 ? cream : c).clone(),
      rim: 0.008,
      rims: "v0",
    },
  );
  const frill = grid(
    (u, v) => {
      const phi = u * TAU;
      const r = 0.079 + 0.032 * Math.sin(v * Math.PI * 0.9 + 0.1);
      return new Vector3(
        Math.sin(phi) * r,
        0.022 - 0.04 * v + 0.009 * Math.cos(phi * 14) * v,
        Math.cos(phi) * r,
      );
    },
    28,
    2,
    {
      loop: true,
      exact: true,
      flip: true,
      color: (_, u) => new Color(CREAM).multiplyScalar(0.9 + 0.1 * Math.cos(u * TAU * 14)),
    },
  );
  const lay = (g: BufferGeometry[]) => put(g, [0.045, top - 0.008, 0.018], [0.12, 0, -0.24], 1.08);
  return [
    ["plain", lay([cone, frill])],
    [
      "gloss",
      lay(
        ([0, Math.PI] as const).flatMap((y) =>
          put(
            [
              sheet(
                star(0.047, 0.56),
                (x, h) => new Vector3(x, h, 0.013 * (1 - Math.hypot(x, h) / 0.05)),
                { color: "#ffd23f", thick: 0.008 },
              ),
            ],
            [0, 0.215, 0],
            [0, y, 0],
          ),
        ),
      ),
    ],
  ];
});

const WITCH: P3 = [0.106, 0.08, 0.055];
/** まじょの ぼうし: 先が 折れた 三角・広い つば・帯と 金の 金具。 */
const witch = hat((a) => {
  const deep = tone(a.color, 0.8);
  const belt = "#c78bea";
  // ふちから 先まで 1本の 曲がった 道。先は 2回 ゆるく 折れる
  const path = spline([
    [0, 0.074, 0],
    [0, 0.142, -0.004],
    [0.006, 0.206, -0.01],
    [0.03, 0.262, -0.016],
    [0.07, 0.304, -0.02],
    [0.082, 0.352, -0.02],
    [0.118, 0.388, -0.016],
    [0.164, 0.386, -0.01],
  ]);
  const wide = curve([
    [0, 1],
    [1 / 7, 0.87],
    [2 / 7, 0.62],
    [3 / 7, 0.41],
    [4 / 7, 0.27],
    [5 / 7, 0.17],
    [6 / 7, 0.09],
    [0.97, 0.045],
    [1, 0],
  ]);
  const cone = grid(
    (u, v) => {
      const phi = u * TAU;
      const p = atHeight(SKULL, phi, rimY(WITCH, phi), 0.02);
      const c = path(v);
      const d = path(Math.min(1, v + 0.02))
        .sub(path(Math.max(0, v - 0.02)))
        .normalize();
      const z = new Vector3(0, 0, 1).addScaledVector(d, -d.z).normalize();
      const x = z.clone().cross(d).negate();
      // 下は 頭の 形、上へ 行くほど 丸い 筒
      const k = smoothstep(v, 0.04, 0.36);
      const [s, r] = [wide(v), 0.215 * wide(v)];
      const low = new Vector3(p.x * s + c.x, p.y + (c.y - 0.074), p.z * s + c.z);
      const high = c.addScaledVector(x, Math.sin(phi) * r).addScaledVector(z, Math.cos(phi) * r);
      const q = low.lerp(high, k);
      // 下の 方は 頭より 外に（おさえた 髪が 布から 出ない）
      const most = onLump(SKULL, q.clone().normalize(), 0.0185).length();
      return q.length() < most && c.y < 0.24 ? q.setLength(most) : q;
    },
    round(23),
    detailNow() === "close" ? 13 : 12,
    {
      loop: true,
      // 折れた 所は 少し 暗い
      color: (_, _u, v) =>
        new Color(
          tone(
            a.color,
            1 - 0.16 * Math.max(...[0.5, 0.74].map((k) => Math.exp(-(((v - k) / 0.05) ** 2)))),
          ),
        ),
    },
  );
  const front = atHeight(SKULL, 0, 0.128, 0.034);
  const buckle = (w: number, h: number, r: number) =>
    tube(
      (v) => {
        const t = v * TAU;
        const q = (n: number) => Math.sign(n) * Math.abs(n) ** 0.45;
        return new Vector3(q(Math.sin(t)) * w, q(Math.cos(t)) * h, 0);
      },
      () => [r, r],
      12,
      4,
      () => new Vector3(0, 0, 1),
      { color: "#ffd04a" },
    );
  return [
    [
      "plush",
      [
        cone,
        brim(
          WITCH,
          0.018,
          () => 0.108,
          (k, phi) => 0.016 * k + 0.012 * k * Math.sin(phi * 3 + 0.5),
          (_, _u, v) => new Color(v > 0.5 ? deep : a.color),
          { cols: 28, thick: 0.014 },
        ),
      ],
    ],
    [
      "plain",
      [
        pot(
          WITCH,
          0.027,
          [
            [0.006, 1.0],
            [0.05, 0.955],
            [0.055, 0.9],
          ],
          belt,
          23,
          { rim: 0, high: 0.18, top: 0.27 },
        ),
      ],
    ],
    ["gloss", put([buckle(0.033, 0.03, 0.0066)], [0, 0.142, front.z + 0.006], [-0.16, 0, 0])],
  ];
}, under(WITCH));

const GRAD: P3 = [0.096, 0.062, 0.03];
/** 卒業の ぼうし: 四角い 板と、金の ふさ。 */
const grad = hat(
  (a) => {
    const gold = "#f5c04a";
    const deep = tone(a.color, 0.86);
    const H = 0.198;
    const turn = 22 * RAD;
    const spin = (x: number, y: number, z: number): P3 => [
      x * Math.cos(turn) + z * Math.sin(turn),
      y,
      z * Math.cos(turn) - x * Math.sin(turn),
    ];
    const lay = (g: BufferGeometry[]) => put(g, [0, 0.257, -0.004], [0.17, 0, -0.06]);
    // 角の 丸い 四角（少し 回して のせる）
    const board = grid(
      (u, v) => {
        const w = u * TAU;
        const q = (n: number) => Math.sign(n) * Math.abs(n) ** 0.32;
        const k = [0, 0.94, 1, 1, 0.94, 0][Math.round(v * 5)]!;
        const y = [0.0085, 0.0085, 0.004, -0.004, -0.0085, -0.0085][Math.round(v * 5)]!;
        const [x, z] = [q(Math.sin(w)) * H * k, q(Math.cos(w)) * H * k];
        return new Vector3(...spin(x, y - 0.16 * (x * x + z * z), z));
      },
      detailNow() === "close" ? 40 : 24,
      5,
      {
        loop: true,
        flip: true,
        exact: true,
        color: (_, _u, v) => new Color(v < 0.5 ? tone(a.color, 1.12) : deep),
      },
    );
    const c = H * 0.99;
    const cord = spline([
      spin(0, 0.016, 0),
      spin(c * 0.5, 0.013, c * 0.36),
      spin(c, 0.004, c * 0.66),
      spin(c + 0.008, -0.024, c * 0.68),
      spin(c + 0.008, -0.085, c * 0.68),
    ]);
    const end = cord(1);
    return [
      [
        "plain",
        [
          dome(GRAD, (v) => 0.018 + 0.006 * v, a.color, 24, 4),
          ...lay([
            board,
            ball([0, 0.012, 0], [0.017, 0.01, 0.017], 8, 3, { color: gold }),
            tube(
              cord,
              () => [0.0058, 0.0058],
              10,
              4,
              () => new Vector3(-0.4, 0, 0.9),
              { color: gold },
            ),
            ball([end.x, end.y, end.z], [0.0145, 0.013, 0.0145], 7, 4, { color: tone(gold, 0.86) }),
            // ふさ: 下へ 広がる
            grid(
              (u, v) => {
                const w = u * TAU;
                const r = lerp(0.012, 0.024, v ** 0.7) * (1 + 0.12 * Math.cos(w * 6));
                return new Vector3(
                  end.x + Math.sin(w) * r,
                  end.y - 0.006 - 0.066 * v,
                  end.z + Math.cos(w) * r,
                );
              },
              12,
              2,
              {
                loop: true,
                flip: true,
                rim: 0.012,
                rims: "v1",
                color: (_, u) =>
                  new Color(gold).multiplyScalar(0.86 + 0.14 * Math.cos(u * TAU * 6)),
              },
            ),
          ]),
        ],
      ],
    ];
  },
  under(GRAD, 0.022),
);

const CHEF: P3 = [0.094, 0.06, 0.025];
/** コックさんの ぼうし: 太い 帯の 上に、ひだの よった ふくらんだ 布。 */
const chef = hat((a) => {
  const [c, d] = [new Color(a.color), new Color(a.color).multiply(new Color("#cfd3e0"))];
  // ひだ（前から 6本ほど 見える）
  const n = 12;
  const close = detailNow() === "close";
  const puff = pot(
    CHEF,
    0.018,
    [
      [0.044, 0.97],
      [0.066, 1.08, 0.002, 0],
      [0.1, 1.21, 0.006, -0.004],
      [0.142, 1.27, 0.012, -0.008],
      [0.186, 1.19, 0.016, -0.01],
      [0.222, 0.94, 0.016, -0.01],
      [0.242, 0.58, 0.014, -0.008],
      [0.25, 0.26, 0.012, -0.006],
      [0.25, 0, 0.01, -0.006],
    ],
    (_, u, v) =>
      c
        .clone()
        .lerp(
          d,
          0.75 *
            (0.5 - 0.5 * Math.cos(u * TAU * n)) *
            (1 - 0.65 * Math.sin(Math.min(1, v * 1.3) * Math.PI) ** 0.6),
        ),
    close ? n * 4 : n * 2,
    {
      exact: true,
      steps: close ? 10 : 8,
      rim: 0,
      top: 0.336,
      // ひだは 帯の 上で 深く、てっぺんへ 消える
      bump: (phi, v) =>
        0.04 * (Math.cos(phi * n) - 0.2) * (1 - smoothstep(v, 0.35, 0.8)) +
        0.02 * Math.sin(phi * 2 + 1) * Math.sin(v * Math.PI),
    },
  );
  return [
    ["plush", [puff]],
    [
      "plain",
      [
        pot(
          CHEF,
          0.02,
          [
            [0, 1],
            [0.012, 1.012],
            [0.054, 1.006],
            [0.064, 0.97],
          ],
          a.color,
          23,
          { high: 0.25, top: 0.336 },
        ),
      ],
    ],
  ];
}, under(CHEF));

const TOWEL: P3 = [0.08, 0.026, -0.018];
/** タオル: 頭に まいた 白い タオル。前で ななめに 重なり、しわが 3本。左の 後ろで 結んで、たれが 2まい。 */
const towel = hat(
  (a) => {
    const c = new Color(a.color).multiply(new Color("#fdf3e0"));
    const shade = c.clone().multiply(new Color("#d3c9c4"));
    const blue = new Color("#6aa7dc");
    const hex = `#${c.getHexString()}`;
    const cloth = dome(
      TOWEL,
      (v, phi) =>
        0.018 +
        0.014 * smoothstep(v, 0, 0.5) +
        0.004 * Math.sin(phi * 5 + 5 * v) * Math.sin(v * Math.PI),
      (_, u, v) =>
        c
          .clone()
          .lerp(shade, 0.5 * (0.5 - 0.5 * Math.sin(u * TAU * 5 + 5 * v)) * Math.sin(v * Math.PI)),
      20,
      4,
      { rim: 0 },
    );
    const close = detailNow() === "close";
    /** まいた 帯: skew = ななめの 度合い・fold = しわの 数。はしは 丸く ふくらむ。 */
    const wrap = (
      skew: number,
      [low, high]: P2,
      lift: number,
      fold: number,
      paint: (v: number, crease: number) => Color,
      vs: number[],
    ) => {
      // しわの 谷（0〜1）
      const crease = (v: number, phi: number) =>
        fold ? Math.abs(Math.cos((v * fold + 0.16 * Math.sin(phi * 2 + 1)) * Math.PI)) ** 6 : 0;
      return grid(
        (u, v) => {
          const phi = u * TAU;
          const y = rimY(TOWEL, phi) + lerp(low, high, v) + skew * Math.sin(phi);
          return atHeight(
            SKULL,
            phi,
            y,
            lift +
              0.02 * Math.sin(Math.PI * v) ** 0.55 -
              0.006 * crease(v, phi) * Math.sin(Math.PI * v),
          );
        },
        22,
        vs.length - 1,
        {
          loop: true,
          rim: 0.014,
          rims: "v0",
          vs,
          exact: false,
          color: (_, u, v) => paint(v, crease(v, u * TAU)),
        },
      );
    };
    const soft = (v: number, k: number) => c.clone().lerp(shade, 0.75 * k * Math.sin(Math.PI * v));
    const phi = 122 * RAD;
    const k = atHeight(SKULL, phi, 0.032, 0.04);
    const tail = (turn: number, len: number) =>
      put(
        [
          ball([0, len / 2, 0], [0.036, len / 2, 0.0115], 8, close ? 9 : 6, {
            e: 0.8,
            bend: (p) => {
              const t = p.y / len + 0.5;
              return new Vector3(p.x * lerp(0.3, 1.15, t), p.y, p.z - 0.03 * t * t);
            },
            color: (p) =>
              (p.y > len * 0.72 && p.y < len * 0.85 ? blue : c)
                .clone()
                .lerp(shade, 0.5 * (1 - smoothstep(p.y, 0, len * 0.5))),
          }),
        ],
        k,
        [0, 16 * RAD, turn],
      );
    return [
      [
        "terry",
        [
          cloth,
          // 下の 1まい（しわ 3本）と、前で ななめに 重なる 上の 1まい（ふちに 青い 線）
          wrap(
            0.026,
            [-0.008, 0.074],
            0.018,
            3,
            soft,
            close ? cuts(9) : [0, 0.16, 0.33, 0.5, 0.66, 0.84, 1],
          ),
          wrap(
            -0.04,
            [0.012, 0.074],
            0.026,
            0,
            (v) => (v > 0.2 && v < 0.36 ? blue : c).clone(),
            [0, 0.08, 0.195, 0.205, 0.355, 0.365, 0.68, 1],
          ),
          ball([k.x, k.y, k.z], [0.036, 0.038, 0.036], 10, 6, { color: hex }),
          ...tail(-1.35, 0.135),
          ...tail(-2.15, 0.15),
        ],
      ],
    ];
  },
  under(TOWEL, 0.022),
);

const HARD: P3 = [0.094, 0.05, 0.008];
/** ヘルメット: 現場の 安全ぼう。上の 3本の すじ・前の ひさし・緑の 線・あごひも。 */
const hardhat = hat((a) => {
  const green = new Color("#3f9a63");
  const c = new Color(a.color);
  const lift = (v: number) => 0.026 + 0.016 * Math.sin(Math.min(1, v * 1.15) * Math.PI * 0.5);
  const vs = [0, 0.13, 0.14, 0.24, 0.25, 0.5, 0.75, 1];
  const shell = dome(
    HARD,
    lift,
    (_, _u, v) => (v > 0.135 && v < 0.245 ? green : c).clone(),
    24,
    0,
    { vs, exact: detailNow() !== "far" },
  );
  // 前から 後ろへ 走る すじ
  const ridge = (x: number, w: number, h: number) =>
    tube(
      (v) => {
        const al = lerp(-46, 52, v) * RAD;
        const d = new Vector3(x, Math.cos(al), -Math.sin(al)).normalize();
        return onLump(SKULL, d, 0.0385 - 0.012 * (2 * Math.abs(v - 0.5)) ** 4);
      },
      (v) => {
        const k = Math.sqrt(Math.max(0, 1 - (2 * Math.abs(v - 0.5)) ** 6));
        return [w * (0.4 + 0.6 * k), h * k + 0.001];
      },
      8,
      5,
      (p) => p.clone().normalize(),
      { color: tone(a.color, 1.03) },
    );
  const strap = tube(
    (v) => {
      const w = lerp(-1, 1, v) * 104 * RAD;
      const d = new Vector3(Math.sin(w), -Math.cos(w), 0.16 + 0.12 * Math.cos(w)).normalize();
      return onLump(SKULL, d, 0.004);
    },
    () => [0.0085, 0.004],
    14,
    4,
    (p) => p.clone().normalize(),
    { color: "#b4b8c4" },
  );
  return [
    [
      "gloss",
      [
        shell,
        ridge(0, 0.019, 0.013),
        ridge(0.32, 0.0105, 0.009),
        ridge(-0.32, 0.0105, 0.009),
        brim(
          HARD,
          0.02,
          (phi) => 0.017 + 0.052 * smoothstep(Math.cos(phi), 0.35, 1),
          (k, phi) => 0.006 * k + 0.012 * k * smoothstep(Math.cos(phi), 0.35, 1),
          (_, _u, v) => new Color(v > 0.5 ? tone(a.color, 0.8) : a.color),
          { cols: 27, thick: 0.013, y: 0.006 },
        ),
      ],
    ],
    ["plain", [strap]],
  ];
}, under(HARD));

export const HATS: PartTable<HatStyle> = {
  cap,
  beanie,
  beret,
  bucket,
  newsboy,
  fedora,
  sunvisor,
  headphones,
  hairband,
  straw,
  flowerCrown,
  earflap,
  bearKnit,
  frogKnit,
  hachimaki,
  catears,
  crown,
  bigRibbon,
  party,
  witch,
  grad,
  chef,
  towel,
  hardhat,
};
