import { BufferGeometry, Float32BufferAttribute, MathUtils, Vector3 } from "three";
import {
  JOINT,
  ball,
  curve,
  detailNow,
  grid,
  smoothNormals,
  spline,
  tube,
  type P2,
  type Paint,
} from "@/three/avatar/form";

/**
 * うで・手・足（どの 服も 使う）。形は いつも 自分の 左がわだけを 書く（右は types.ts の sides が うつす）。
 * うでは 肩が 原点、足は 股が 原点。下へ のびる。
 */
const { smoothstep, lerp } = MathUtils;
const FORWARD = () => new Vector3(0, 0, 1);

/** うでの まん中の 線（0 = 肩・1 = 手首）。 */
export const ARM = spline([
  [-0.02, 0.013, 0],
  [0.007, -0.05, -0.002],
  [0.013, -0.13, 0.0],
  [0.0, -0.226, 0.013],
]);
/** ふつうの 袖の 太さ。 */
const SLEEVE = curve([
  [0, 0.036],
  [0.3, 0.0425],
  [0.7, 0.0405],
  [1, 0.037],
]);
/** 袖: 肩から end（0〜1）まで。wide = 太さの 倍率（数字か 式）。 */
export function sleeveTo(
  end: number,
  color: Paint,
  wide: number | ((t: number) => number) = 1,
): BufferGeometry {
  return tube(
    (v) => ARM(v * end),
    (v) => {
      const t = v * end;
      const r =
        SLEEVE(t) *
        (typeof wide === "number" ? wide : wide(t)) *
        Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, t / 0.17)) ** 2));
      return [r * 0.98, r * 1.06];
    },
    0,
    10,
    FORWARD,
    { color, vs: [0, 0.03, 0.09, 0.18, 0.36, 0.56, 0.78, 0.96, 1], rim: 0.02, rims: "v1" },
  );
}
/** 袖口の 輪: 手首（at = 1）から 上へ y0〜y1（m）。r = 半径・fat = ふくらみ。 */
export function cuffRing(
  [y0, y1]: P2,
  r: number,
  fat: number,
  color: Paint,
  at = 1,
): BufferGeometry {
  const p = ARM(at);
  return grid(
    (u, v) => {
      const a = u * Math.PI * 2;
      const k = r + fat * Math.sin(v * Math.PI) - 0.004 * v;
      return new Vector3(
        p.x + Math.sin(a) * k,
        p.y + lerp(y0, y1, v),
        p.z + Math.cos(a) * k * 1.06,
      );
    },
    10,
    fat ? 2 : 1,
    { loop: true, color, rim: 0.012, rims: "v0" },
  );
}
/** 手: まるい ミトンと 小さい 親指。 */
export function hand(skin: string): BufferGeometry[] {
  const w = ARM(1);
  return [
    ball([w.x, w.y - 0.029, w.z + 0.002], [0.034, 0.0385, 0.038], 12, 7, {
      color: skin,
      bend: (p) => new Vector3(p.x * (1 - 0.1 * smoothstep(p.y, 0, 0.033)), p.y, p.z),
    }),
    ball([w.x - 0.021, w.y - 0.026, w.z + 0.03], [0.0132, 0.0198, 0.0132], 6, 4, { color: skin }),
  ];
}
/** はだの うで（半そで の 下）。 */
export const bareArm = (skin: string, from = 0.3) =>
  tube(
    (v) => ARM(lerp(from, 1, v)),
    () => [0.031, 0.032],
    3,
    12,
    FORWARD,
    { color: skin },
  );

export type Sleeve = "suit" | "knit" | "plain" | "short";
/** よく 使う 袖 4つ。布の 所（もようを 貼る 所）だけ。 */
export const sleeve = (kind: Sleeve, color: string): BufferGeometry =>
  sleeveTo(
    { suit: 0.985, knit: 0.95, plain: 0.97, short: 0.52 }[kind],
    color,
    kind === "knit" ? 1.07 : 1,
  );
/** その 袖の 先（袖口と 手）。 */
export function handAndCuff(kind: Sleeve, cuff: string, skin: string): BufferGeometry[] {
  const w = ARM(1);
  const parts = hand(skin);
  if (kind === "suit")
    parts.push(
      cuffRing([-0.007, 0.01], 0.0345, 0, cuff),
      // 袖口の 小さい ボタン 2つ
      ...[0.017, 0.031].map((d) =>
        ball([w.x + 0.027, w.y + d, w.z - 0.0275], [0.0045, 0.0045, 0.003], 5, 2, {
          color: "#e9c48e",
        }),
      ),
    );
  if (kind === "knit") parts.push(cuffRing([-0.009, 0.024], 0.0325, 0.005, cuff));
  if (kind === "short") parts.push(bareArm(skin));
  return parts;
}

/** 股の 高さ（足の 部品では、ゆかが y = -HIP）。 */
export const HIP = JOINT.hip[1];
/** ズボンの 足: end = すその 高さ（ゆかからの m）・w0 = ももの 太さ・w1 = すその 太さ。 */
export const trouser = (end: number, w0: number, w1: number, color: Paint): BufferGeometry =>
  tube(
    (v) => new Vector3(lerp(-0.004, 0.0015, v), lerp(0.045, end - HIP, v), 0.002),
    (v) => {
      const r = lerp(w0, w1, v ** 0.8) + 0.004 * smoothstep(v, 0.75, 1);
      return [r, r * lerp(1.42, 1.07, smoothstep(v, 0.1, 0.8))];
    },
    0,
    12,
    FORWARD,
    { color, vs: [0, 0.4, 0.72, 0.93, 0.985, 1], rim: 0.02, rims: "v1", square: 2.15 },
  );
/** はだの 足・タイツ。両はしは 丸く とじる（正座で ひざに なる・足首が あいて 見えない）。 */
export const bareLeg = (color: string): BufferGeometry => {
  const [top, low] = [0.056, -HIP + 0.034];
  return tube(
    (v) => new Vector3(-0.004 * (1 - v), lerp(top, low, v), 0.002),
    (v) => {
      const y = lerp(top, low, v);
      const k = LEG_X(MathUtils.clamp((0.02 - y) / (HIP - 0.03), 0, 1));
      const end = Math.max((y - 0.02) / 0.036, (low + 0.016 - y) / 0.016, 0);
      const r = k * Math.sqrt(Math.max(0, 1 - end * end));
      return [r, r * 1.06];
    },
    0,
    14,
    FORWARD,
    { color, vs: [0, 0.03, 0.12, 0.36, 0.65, 0.95, 0.985, 1] },
  );
};
const LEG_X = (v: number) => lerp(0.05, 0.0365, v ** 0.8);
/** はだの 足の 太さ（ゆかからの 高さ y の 所。くつした・ブーツが 合わせる）。 */
export const legWidth = (y: number) =>
  LEG_X(MathUtils.clamp((0.02 - (y - HIP)) / (0.02 + HIP - 0.05), 0, 1));
/** はだしの 足。 */
export const foot = (color: string): BufferGeometry =>
  ball([0, -HIP + 0.026, 0.016], [0.042, 0.027, 0.068], 14, 8, { e: 0.85, color });

// ── 正座 ────────────────────────────────────────────
// 立った 足を ひざで 半分に 折る（ももは 前へ、すねは その 下を 後ろへ）。股が 原点で、座る 面が y = -SEIZA_HIP。

/** 正座の 股の 高さ（座る 面から）。 */
export const SEIZA_HIP = 0.15;
/** ひざの うら（ももと すねが 重なる 面の 高さと、折り目の z）・そこから 足の まん中の 線までの 長さ。 */
const FOLD = { y: -0.068, z: 0.125, r: 0.04 };
/** 立った 足で、ひざの 丸みに なる 高さ（上・下）と、足首。 */
export const [KNEE, CALF, HEEL] = [-0.126, -0.154, -0.262];
/** ズボンの つけ根の 高さ（ここで とじる）。 */
const RUMP = 0.046;
/** 折る 所に 足す 点の 高さ（上 → 下）。turns = ひざの 丸みを 分ける 数。 */
const foldCuts = (): number[] => {
  const [turns, thigh, shin] = {
    far: [4, [-0.075], []],
    normal: [5, [0.026, -0.065], []],
    close: [6, [0.036, 0.018, -0.07], []],
  }[detailNow()] as [number, number[], number[]];
  const knee = Array.from({ length: turns + 1 }, (_, i) => lerp(KNEE, CALF, i / turns));
  return [...thigh, ...knee, ...shin];
};

/** 形を 水平の 面で 切って 点を 足す（形も 色も 変わらない）。heights は 上から 下へ。 */
function sliceAt(src: BufferGeometry, heights: number[]): BufferGeometry {
  const sets = Object.entries(src.attributes).map(([name, a]) => ({
    name,
    size: a.itemSize,
    list: Array.from(a.array),
  }));
  const pos = sets.find((s) => s.name === "position")!.list;
  const yOf = (i: number) => pos[i * 3 + 1]!;
  const made = new Map<string, number>();
  const cut = (a: number, b: number, h: number): number => {
    const [i, j] = a < b ? [a, b] : [b, a];
    const key = `${i},${j},${h}`;
    const hit = made.get(key);
    if (hit !== undefined) return hit;
    const k = (h - yOf(i)) / (yOf(j) - yOf(i));
    const n = pos.length / 3;
    for (const { size, list } of sets)
      for (let c = 0; c < size; c += 1)
        list.push(lerp(list[i * size + c]!, list[j * size + c]!, k));
    made.set(key, n);
    return n;
  };
  const from = src.index!.array;
  const idx: number[] = [];
  /** まわりの 点を、高さの 帯ごとに 切り分ける。 */
  const split = (ring: number[]): number[][] => {
    const bands: number[][] = [];
    const ys = ring.map(yOf);
    const hs = heights.filter((h) => h < Math.max(...ys) - 1e-5 && h > Math.min(...ys) + 1e-5);
    if (!hs.length) return [];
    // 切る 点を ふちに 足して から、帯ごとに 拾う
    const full = ring.flatMap((a, k) => {
      const b = ring[(k + 1) % ring.length]!;
      const on = hs.filter((h) => (yOf(a) - h) * (yOf(b) - h) < 0);
      return [a, ...(yOf(a) > yOf(b) ? on : on.reverse()).map((h) => cut(a, b, h))];
    });
    [Infinity, ...hs].forEach((top, k) => {
      const low = hs[k] ?? -Infinity;
      bands.push(full.filter((v) => yOf(v) <= top + 1e-6 && yOf(v) >= low - 1e-6));
    });
    return bands;
  };
  for (let i = 0; i < from.length; i += 3) {
    const tri = [from[i]!, from[i + 1]!, from[i + 2]!];
    // grid の 四角（つづいた 2まい）は まとめて 切る（ななめの 線に 点を 作らない）
    const pair = i + 3 < from.length ? [from[i + 3]!, from[i + 4]!, from[i + 5]!] : [];
    const k = tri.findIndex((v) => !pair.includes(v));
    const extra = pair.filter((v) => !tri.includes(v));
    const quad = extra.length === 1 && k >= 0;
    const ring = quad ? [tri[k]!, tri[(k + 1) % 3]!, extra[0]!, tri[(k + 2) % 3]!] : tri;
    const bands = split(ring);
    if (!bands.length) idx.push(...tri, ...(quad ? pair : []));
    for (const b of bands)
      for (let n = 1; n < b.length - 1; n += 1) idx.push(b[0]!, b[n]!, b[n + 1]!);
    if (quad) i += 3;
  }
  const g = new BufferGeometry();
  for (const { name, size, list } of sets)
    g.setAttribute(name, new Float32BufferAttribute(list, size));
  g.setIndex(idx);
  return g;
}
/** 立った 足 → 正座の 足（左右 どちらも 同じ 式）。snug = 上に 布が かぶさる とき（布から 出ない 太さに おさえる）。 */
export function foldLeg(src: BufferGeometry, snug: boolean): BufferGeometry {
  const g = sliceAt(src, foldCuts());
  const pos = g.getAttribute("position");
  /** 厚みを most までに おさえる（重なりの 順は 変わらない）。 */
  const press = (v: number, most: number) => v / (1 + Math.abs(v / most) ** 8) ** (1 / 8);
  const under = FOLD.y + SEIZA_HIP;
  const print = g.getAttribute("printAt") as typeof pos | undefined;
  const knee = FOLD.z - (snug ? 0.014 : 0);
  for (let i = 0; i < pos.count; i += 1) {
    // 足首より 先の すそは 足首で そろえ（ふさいだ 口より 先へ 出ない）、つけ根は 丸く とじて おしりに する
    const y = MathUtils.clamp(pos.getY(i), HEEL, RUMP - 0.0006);
    const round = y > 0 ? Math.sqrt(1 - (y / RUMP) ** 2) : 1;
    const [x, d] = [pos.getX(i) * round, pos.getZ(i) * round];
    // 折り目から 見た 向き（0 = 上・π = 下）と、足の まん中の 線
    const turn = MathUtils.clamp((KNEE - y) / (KNEE - CALF), 0, 1) * Math.PI;
    const [up, fore] = [Math.cos(turn), Math.sin(turn)];
    pos.setX(i, x);
    let cy = FOLD.y + FOLD.r * up;
    let cz = knee + FOLD.r * fore;
    /** 表（前）と うらの 厚みの 上限。ももと すねは、折り目の 面で ぴったり 合う。 */
    let [out, back] = [snug ? 0.044 : 1, FOLD.r];
    if (y > KNEE) {
      const k = Math.max(0, y / KNEE);
      // おしりは 後ろへ 丸く、かかとの 上に のる
      cz = y > 0 ? -2.2 * y : lerp(0, knee, k);
      cy = y > 0 ? (-0.02 * y) / RUMP : lerp(0, cy, smoothstep(k, 0, 1));
      back = cy - FOLD.y;
    } else if (y < CALF) {
      const k = (CALF - y) / (CALF - HEEL);
      cz = lerp(knee, -0.06, k);
      // 広い すそは 足の 先に そわせる
      pos.setX(i, press(x, lerp(0.1, 0.056, Math.min(1, k))));
    }
    if (up < 0) out = Math.min(out, under / Math.max(0.05, -up) - FOLD.r);
    const thick = d < 0 ? press(d, back + 0.006) : press(d > 0.045 ? lerp(0.045, d, 0.66) : d, out);
    pos.setY(i, cy + thick * up);
    pos.setZ(i, cz + thick * fore);
    // もようは、曲がった 表の 長さで 貼る（ひざで のびない）
    if (print && y < 0)
      print.setY(i, y > CALF ? -cz - 0.09 * turn : cz - 2 * knee - 0.09 * Math.PI);
  }
  return smoothNormals(g);
}
/** 正座の 足の 先（自分の 左）: 甲を 下に ねかせ、かかとが 高く、つま先は 後ろで 少し 内へ 向く。 */
export const foldedFoot = (color: string): BufferGeometry => {
  const [w, h, l] = [0.043, 0.037, 0.074];
  return ball([-0.004, h - SEIZA_HIP, -0.104], [w, h, l], 12, 6, {
    e: 0.9,
    color,
    bend: (p) => {
      const toe = smoothstep(-p.z / l, -0.4, 1);
      return new Vector3(
        p.x * (1 + 0.1 * Math.sin(toe * Math.PI)) - 0.012 * toe,
        lerp(p.y, p.y * 0.68 - 0.32 * h, toe),
        p.z,
      );
    },
  });
};
