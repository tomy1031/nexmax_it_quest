import { Color, MathUtils, Ray, Vector3, type BufferGeometry } from "three";
import { SEIZA_HIP } from "@/three/avatar/body";
import {
  JOINT,
  TORSO_SIZE,
  ball,
  cuts,
  fine,
  frontOf,
  grid,
  join,
  mirror,
  onBody,
  shadeBy,
  smoothNormals,
  spline,
  type P2,
  type Paint,
  type Torso,
} from "@/three/avatar/form";

/** 服を ぬう 道具（体の 式の 上に 紙を はる ように 置く）。上着・下の 服・かばんが いっしょに 使う。 */
const { smoothstep, lerp } = MathUtils;

/** 正面の 服の 上に 置く 1まい。左の ふちと 右の ふち（下→上）で 決める。 */
export function flap(
  t: Torso,
  left: (v: number) => P2,
  right: (v: number) => P2,
  lift: (u: number, v: number) => number,
  color: Paint,
  nu: number,
  nv: number,
  rim = 0.007,
  rims?: string,
): BufferGeometry {
  return grid(
    (u, v) => {
      const [ax, ay] = left(v);
      const [bx, by] = right(v);
      return frontOf(t, lerp(ax, bx, u), lerp(ay, by, u), lift(u, v));
    },
    nu,
    nv,
    {
      color,
      rim,
      rims,
      us: cuts(nu, rim && nu > 1 ? 0.12 : 0),
      vs: cuts(nv, rim && nv > 2 ? 0.05 : 0),
    },
  );
}

export const path2 = (points: P2[]) => {
  const s = spline(points.map(([x, y]) => [x, y, 0]));
  return (v: number): P2 => {
    const p = s(v);
    return [p.x, p.y];
  };
};

/** 左右 両方を 作る（右がわは うつす）。 */
export const both = (make: () => BufferGeometry) => [make(), mirror(make())];

/** 胴を つつむ 1まい。hem は 角度ごとの すその 高さ。 */
export function shell(
  t: Torso,
  hem: (a: number) => number,
  top: number | ((a: number) => number),
  lift: (y: number, a: number) => number,
  color: Paint,
  cols: number,
  rows: number,
  rim = 0.014,
): BufferGeometry {
  return grid(
    (u, v) => {
      const a = u * Math.PI * 2;
      const y = lerp(hem(a), typeof top === "number" ? top : top(a), v);
      return onBody(t, a, y, lift(y, a));
    },
    cols,
    rows,
    { loop: true, color, rim, vs: [...cuts(rows, 0.03).slice(0, -2), 1 - 0.45 / rows, 1] },
  );
}

export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** 首（はだ）。えりの 中に 立つ 短い 筒。 */
export const neck = (t: Torso, skin: string) =>
  grid(
    (u, v) => onBody(t, u * Math.PI * 2, lerp(0.612, 0.66, v), -0.014).setY(lerp(0.612, 0.7, v)),
    12,
    1,
    { loop: true, color: skin },
  );

/** ボタン 1つ。 */
export function button(t: Torso, x: number, y: number, r: number, color: string, lift = 0.004) {
  const p = frontOf(t, x, y, lift);
  return ball([p.x, p.y, p.z], [r, r, r * 0.55], 10, 3, { color });
}

/** シャツの えり: 首を ぐるっと 回って、前で とがった はしに なる。open = えりの 開いた 形。 */
export function shirtCollar(t: Torso, color: string, open: boolean, stand = 0.669) {
  // 下の ふち: [u, 角度, 高さ]。2つ目が とがった はし
  const low: [number, number, number][] = open
    ? [
        [0, 0.47, 0.634],
        [0.16, 0.54, 0.597],
        [0.34, 0.9, 0.632],
        [0.7, 2, 0.638],
        [1, Math.PI, 0.64],
      ]
    : [
        [0, 0.17, 0.633],
        [0.16, 0.42, 0.601],
        [0.34, 0.82, 0.632],
        [0.7, 2, 0.638],
        [1, Math.PI, 0.64],
      ];
  const start = open ? 0.44 : 0.1;
  return both(() =>
    grid(
      (u, v) => {
        const i = Math.max(
          1,
          low.findIndex((p) => p[0] >= u - 1e-6),
        );
        const [p, q] = [low[i - 1]!, low[i]!];
        const k = (u - p[0]) / (q[0] - p[0]);
        const front = 1 - smoothstep(u, 0, 0.5);
        const up = onBody(t, lerp(start, Math.PI, u), 0.65, 0.004);
        up.y = stand - (open ? 0.008 : 0.011) * front;
        const dn = onBody(
          t,
          lerp(p[1], q[1], k),
          lerp(p[2], q[2], k),
          lerp(0.004, open ? 0.0125 : 0.0085, front ** 1.4),
        );
        const m = up.clone().lerp(dn, v);
        // ふっくら 折れた 形
        const bulge = 0.0045 * Math.sin(Math.min(1, v * 1.3) * Math.PI);
        const r = Math.hypot(m.x, m.z) || 1;
        m.x += (m.x / r) * bulge;
        m.z += (m.z / r) * bulge;
        return m;
      },
      0,
      0,
      {
        color,
        us: [0, 0.08, 0.16, 0.24, 0.34, 0.5, 0.7, 0.86, 1],
        vs: [0, 0.35, 0.93, 1],
        flip: true,
        rim: 0.006,
        rims: "u0v1",
      },
    ),
  );
}

/** あごの 下・わきの やわらかい かげ（暖かく、うすく）。 */
const chinShade = (p: Vector3) =>
  1 - 0.13 * smoothstep(p.y, 0.6, 0.665) - 0.08 * (1 - smoothstep(p.y, 0.262, 0.31));

// ── ふだんの 服 ──────────────────────────────────────

/** 胴の 形を まとめて、あごの 下と すそに やわらかい 陰を つける（上着は みんな これを 通す）。 */
export const soft = (geos: BufferGeometry[]) => shadeBy(join(geos), chinShade, 1.3);

/**
 * 面の 上に はった 帯。at = 線の 点（k = 0〜1・up = 浮かせる 長さ）・w = はばの 半分・thick = 厚み。
 * flat = 平らな 帯（革・布）。無ければ 丸い ひも。
 */
export const band = (
  at: (k: number, up: number) => Vector3,
  w: number | ((k: number) => number),
  thick: number,
  n: number,
  color: string,
  flat = false,
) => {
  const [rows, ups] = flat
    ? [
        [-1, -0.86, 0.86, 1],
        [0, 1, 1, 0],
      ]
    : [
        [-1, 0, 1],
        [0.1, 1, 0.1],
      ];
  return grid(
    (k, v) => {
      const i = Math.round(v * (rows!.length - 1));
      const p = at(k, thick * ups![i]!);
      const n0 = at(k, 1).sub(at(k, 0));
      const d = at(Math.min(1, k + 0.02), 0).sub(at(Math.max(0, k - 0.02), 0));
      const s = n0.cross(d).normalize();
      return p.addScaledVector(s, rows![i]! * (typeof w === "number" ? w : w(k)));
    },
    0,
    0,
    {
      exact: true,
      us: Array.from({ length: fine(n) + 1 }, (_, i) => i / fine(n)),
      vs: rows!.map((_, i) => i / (rows!.length - 1)),
      color,
    },
  );
};

/** いすに 座った ときの ひざの 上の 布。 */
export interface Lap {
  /** 立った 形で 折りはじめる 高さと、すその 高さ。 */
  top: number;
  hem: number;
  /** ひざの 先の z・いすの 上に 広がる 横の 半分。 */
  knee: number;
  side: number;
  /** 立った 形の 布の 浮き（体の 表から）。これを 引いた 残りが ひだに なる。 */
  out: (y: number) => number;
  /** 表から 内がわへ ずらす 長さ（中に かさなる 布）。 */
  inner?: number;
}
/**
 * 布の 道すじ: こし → ひざの 先 → すそ の [体からの 長さ, 高さ]。前・横・後ろで 点の 数を そろえる。
 * 横と 後ろも 上着の すそより 外へ 丸く ふくらむので、上着との さかいが ひとつづきの 線に なる。
 */
const lapPaths = (t: Torso, { top, knee, side }: Lap) => {
  const [f, w, b] = [t.f(0.34), t.w(0.34), t.b(0.34)];
  const y = Math.min(top, 0.352);
  const puff = (r: number, far: number): P2[] => [
    [r - 0.004, y],
    [lerp(r, far, 0.5), y - 0.006],
    [lerp(r, far, 0.8), y - 0.021],
    [lerp(r, far, 0.94), 0.305],
    [far, 0.276],
    [far + 0.002, 0.246],
  ];
  const lap: P2[] = [
    [f - 0.004, y],
    [lerp(f, knee, 0.55), y + 0.001],
    [knee - 0.011, y - 0.004],
    [knee, y - 0.021],
    [knee + 0.004, 0.295],
    [knee + 0.003, 0.254],
  ];
  return [path2(lap), path2(puff(w, side)), path2(puff(b, b + 0.034))] as const;
};
/** 座った ときの 布の 表の 点（a = 正面から 回る 角度・k = 0 こし → 1 すそ）。 */
const lapFace = (t: Torso, o: Lap) => {
  const [front, side, back] = lapPaths(t, o);
  return (a: number, k: number): Vector3 => {
    const [s, c] = [Math.sin(a), Math.cos(a)];
    const [p, q] = [c > 0 ? front(k) : back(k), side(k)];
    const n = lerp(2.35, 3, k);
    const r = ((Math.abs(s) / q[0]) ** n + (Math.abs(c) / p[0]) ** n) ** (-1 / n);
    const f = c > 0 ? smoothstep(c, 0.1, 0.72) : smoothstep(-c, 0.1, 0.72);
    const x = s * r;
    // 2本の 足の 間は 少し しずみ、足の 所は すそが 上がる
    const mid = c > 0 ? f * Math.exp(-((x / 0.026) ** 2)) : 0;
    const leg = c > 0 ? f * Math.exp(-(((Math.abs(x) - 0.064) / 0.034) ** 2)) : 0;
    const y =
      lerp(q[1], p[1], f) -
      0.009 * mid * smoothstep(k, 0.05, 0.45) +
      0.011 * leg * smoothstep(k, 0.7, 1);
    return new Vector3(x, y, c * r - 0.007 * mid * smoothstep(k, 0.4, 0.8));
  };
};
/** 座った ときの すその 口を ふさぐ うち布。 */
export const lapLid = (t: Torso, o: Lap, color: Paint): BufferGeometry => {
  const at = lapFace(t, o);
  return grid(
    (u, v) => {
      const p = at(u * Math.PI * 2, 0.95);
      return new Vector3(p.x * v, p.y, lerp(0.02, p.z, v));
    },
    24,
    0,
    { loop: true, color, vs: [0, 0.975] },
  );
};
/**
 * スカートで いすに 座った 形: ももの 上に かぶさり、ひざの 先で 下へ たれて、前の 口が とじる。
 * 立った 形の 点を、角度と 高さから 新しい 場所へ うつす（点の 数は 同じ なので、もようも ずれない）。
 */
export function lapDown(src: BufferGeometry, t: Torso, o: Lap): BufferGeometry {
  const at = lapFace(t, o);
  const g = src.clone();
  const pos = g.getAttribute("position");
  const p = new Vector3();
  for (let i = 0; i < pos.count; i += 1) {
    p.fromBufferAttribute(pos, i);
    if (p.y >= o.top) continue;
    const a = Math.atan2(p.x, p.z);
    const body = onBody(t, a, Math.max(0.262, p.y));
    const fold = Math.hypot(p.x, p.z) - Math.hypot(body.x, body.z) - o.out(p.y) - (o.inner ?? 0);
    const k = Math.min(1, (o.top - p.y) / (o.top - o.hem));
    const j = Math.max(0.01, k);
    const du = at(a + 0.02, j).sub(at(a - 0.02, j));
    const dv = at(a, Math.min(1, j + 0.02)).sub(at(a, j - 0.01));
    const n = dv.cross(du).normalize();
    const q = at(a, k).addScaledVector(n, fold);
    p.lerp(q, smoothstep(k, 0, 0.14));
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  smoothNormals(g);
  g.computeBoundingSphere();
  return g;
}
/** スカートで 座る とき: 上着の すその 横と 後ろを、スカートの 布の 内がわに 入れる（厚い 上着でも 布から 出ない）。 */
export function tuckIn(src: BufferGeometry, t: Torso): BufferGeometry {
  const g = src.clone();
  const pos = g.getAttribute("position");
  for (let i = 0; i < pos.count; i += 1) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const r = Math.hypot(x, z);
    const k = (1 - smoothstep(y, 0.322, 0.346)) * (1 - smoothstep(z / (r || 1), 0.45, 0.8));
    if (!k) continue;
    const body = onBody(t, Math.atan2(x, z), Math.max(0.262, y), 0.008);
    const most = Math.hypot(body.x, body.z);
    if (r > most) pos.setXYZ(i, x * lerp(1, most / r, k), y, z * lerp(1, most / r, k));
  }
  smoothNormals(g);
  g.computeBoundingSphere();
  return g;
}
/** 正座の 座る 面の 高さ（体の 部品の 座標）。 */
const SEAT = JOINT.hip[1] - SEIZA_HIP / TORSO_SIZE;
/**
 * いすに 座った 形 → 正座の 形。ひざの 上が 前へ なだらかに 下がる。
 * lap = ひざを つつむ 布（スカート・長い コート）: 前へ 丸く ふくらみ、すそは 座る 面の 近くまで 下りて 広がる。
 * 足の ある 前と 後ろは 少し 上がり（すねと 足の 先が のぞく）、横は 座る 面に つく。
 */
export function kneel(src: BufferGeometry, lap: boolean): BufferGeometry {
  const g = src.clone();
  const pos = g.getAttribute("position");
  const [knee, hem] = [0.34, 0.25];
  for (let i = 0; i < pos.count; i += 1) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    if (y > 0.42) continue;
    const slope = 0.022 * smoothstep(z, 0.1, 0.17) * (1 - smoothstep(y, 0.38, 0.42));
    if (!lap) {
      // こしまでの 上着の 前の すそは、ももの 上と 外がわの 丸みに そわせる
      const side = 0.03 * smoothstep(Math.abs(x), 0.07, 0.14) * smoothstep(z, 0.03, 0.12);
      pos.setXYZ(
        i,
        x,
        y - slope - side * (1 - smoothstep(y, 0.37, 0.41)),
        z - 0.02 * smoothstep(z, 0.125, 0.172) * (y < 0.4 ? 1 : 0),
      );
      continue;
    }
    const c = z / (Math.hypot(x, z) || 1);
    const [f, b] = [smoothstep(c, 0.2, 0.85), smoothstep(-c, 0.2, 0.85)];
    // いすの 形で 足ごとに 上がって いる すそ（lapFace）を ならす
    const leg = Math.exp(-(((Math.abs(x) - 0.064) / 0.034) ** 2));
    const k = Math.max(
      0,
      (knee - y + 0.009 * f * leg * smoothstep(0.31 - y, 0, 0.04)) / (knee - hem),
    );
    const low = SEAT + 0.03 + f * 0.018 + b * 0.022;
    const out = 0.036 * smoothstep(z, 0.11, 0.18) * (1 - 0.9 * smoothstep(z, 0.186, 0.25));
    // 四すみは 丸く 内へ、すそへ 行くほど 外へ
    const corner = 1 - 0.05 * Math.sin(2 * Math.atan2(x, z + (z > 0 ? out : 0))) ** 2;
    pos.setXYZ(
      i,
      x * (1 + 0.07 * k) * corner,
      k ? lerp(knee - slope, low, k) : y - slope,
      (z < 0 ? z * (1 + 0.06 * k) : z + out) * corner,
    );
  }
  smoothNormals(g);
  g.computeBoundingSphere();
  return g;
}
/** すその 開いた 服の うら: 前の 布の 少し 内がわに、後ろを 向いた 暗い 色の 布を 1まい 置く（おじぎを 後ろから 見ても 向こうが すけない）。 */
export function inside(src: BufferGeometry): BufferGeometry | null {
  const [pos, col, idx] = [src.getAttribute("position"), src.getAttribute("color"), src.index!];
  const p = [new Vector3(), new Vector3(), new Vector3()] as const;
  const hit = new Vector3();
  let low = Infinity;
  for (let i = 0; i < pos.count; i += 1) low = Math.min(low, pos.getY(i));
  // こしで 終わる 服（オーバーオールの むね当て など）は 要らない
  if (low > 0.24) return null;
  /** 角度 a・高さ y の いちばん 外の 面（無ければ 中心）と、その 色。 */
  const outer = (a: number, y: number) => {
    const from = new Vector3(Math.sin(a) * 0.5, y, Math.cos(a) * 0.5);
    const ray = new Ray(from, new Vector3(-Math.sin(a), 0, -Math.cos(a)));
    const best = { r: 0, color: new Color() };
    for (let i = 0; i < idx.count; i += 3) {
      p.forEach((q, k) => q.fromBufferAttribute(pos, idx.getX(i + k)));
      if (Math.min(p[0].y, p[1].y, p[2].y) > y || Math.max(p[0].y, p[1].y, p[2].y) < y) continue;
      if (!ray.intersectTriangle(...p, false, hit)) continue;
      const r = 0.5 - hit.distanceTo(from);
      if (r > best.r)
        Object.assign(best, { r, color: best.color.fromBufferAttribute(col, idx.getX(i)) });
    }
    return best;
  };
  const n = 12;
  const ups = [0.006, 0.02, 0.04];
  const cols = Array.from({ length: n + 1 }, (_, i) => {
    const a = lerp(-1.75, 1.75, i / n);
    const y = low + (ups.find((d) => outer(a, low + d).r > 0) ?? ups[2]!);
    return [y, low + 0.085, low + 0.17].map((h) => ({ a, y: h, ...outer(a, h) }));
  });
  const tint = cols[3]![2]!.color.multiplyScalar(0.62);
  return grid(
    (u, v) => {
      const { a, y, r } = cols[Math.round(u * n)]![Math.round(v * 2)]!;
      const k = Math.max(0.02, r - 0.005);
      return new Vector3(Math.sin(a) * k, y, Math.cos(a) * k);
    },
    n,
    2,
    { exact: true, flip: true, color: () => tint },
  );
}
