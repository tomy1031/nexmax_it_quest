import { Color, MathUtils, Matrix4, Vector3, type BufferGeometry } from "three";
import type { BagStyle } from "@/lib/store";
import {
  ball,
  curve,
  cuts,
  detailNow,
  disc,
  fine,
  grid,
  mirror,
  place,
  sheet,
  spline,
  tone,
  tube,
  type P2,
  type P3,
  type Paint,
} from "@/three/avatar/form";
import { bodyFace } from "@/three/avatar/bag-fit";
import { band, both, path2 } from "@/three/avatar/sew";
import {
  on,
  type HairClear,
  type PartArgs,
  type PartTable,
  type Piece,
} from "@/three/avatar/types";

const { smoothstep, lerp } = MathUtils;
const TAU = Math.PI * 2;

// ── ひも ────────────────────────────────────────────
// 体の 表の [角度, 高さ] を なぞる。角度は 正面が 0・自分の 左が ＋。肩の 上は 角度 π/2・高さ .631。

/** 肩が 厚い 服 = フードの 服。 */
const hooded = ({ over }: PartArgs) => over(Math.PI / 2, 0.625) > 0.0175;
/** ひもの 下の 服の 厚み。フードの 服では、フードの ふちで 下へ もぐる。 */
function under(args: PartArgs, a: number, y: number): number {
  const { over } = args;
  const o = over(a, y);
  if (y < 0.48 || !hooded(args)) return o;
  const deep = Math.cos(a) > 0 ? smoothstep(y, 0.582, 0.606) : smoothstep(y, 0.49, 0.545);
  return lerp(Math.min(o, over(0.62, 0.5) + 0.004), 0, deep);
}
/** 着て いる 服の 表から、面の 向きに 浮かせた 点（肩の 上では 上へ 浮く）。 */
function cling(a: PartArgs, turn: number, y: number, lift: number): Vector3 {
  const [p, n] = bodyFace(a.t, turn, y);
  return p.addScaledVector(n, under(a, turn, y) + lift);
}
/** せなか（着て いる 服の 表）の z。袋は これより 後ろに 置く。 */
const rear = ({ t, over }: PartArgs, y: number) => -t.b(y) - over(Math.PI, y);
/** 体に そう ひも。w = はばの 半分・thick = 厚み。 */
function webbing(
  a: PartArgs,
  points: P2[],
  w: number | ((k: number) => number),
  thick: number,
  color: string,
  n = 13,
) {
  const at = path2(points);
  return band((k, up) => cling(a, ...at(k), 0.003 + up), w, thick, n, color, true);
}
/**
 * リュックの 肩ひも: 袋の 上 → 肩の 上 → 胸の 前を まっすぐ 下へ → わきの 下で すぐ 後ろへ → 袋の 横。前は 厚い クッション、下は 細い ひもと 金具。
 * thin = 羽の ように 間から せなかが 見える 物（下の はしも、せなかの まん中まで 行く）。
 */
function shoulders(
  a: PartArgs,
  color: string,
  o: { w?: number; buckle?: string; thin?: boolean } = {},
) {
  const w = o.w ?? 0.0165;
  const path: P2[] = [
    [3.0, 0.49],
    [2.64, 0.562],
    [2.14, 0.61],
    [1.57, 0.624],
    [1.05, 0.608],
    [0.76, 0.565],
    [0.66, 0.518],
    [0.69, 0.472],
    [0.94, 0.434],
    [1.35, 0.416],
    ...((o.thin
      ? [
          [2.0, 0.42],
          [2.6, 0.438],
          [3.02, 0.455],
        ]
      : [
          [2.0, 0.412],
          [2.64, 0.41],
        ]) as P2[]),
  ];
  const last = path.length - 1;
  const width = (k: number) => lerp(w, 0.007, smoothstep(k * last, 6.1, 6.9));
  return both(() => webbing(a, path, width, 0.0095, color, 20)).concat(
    both(() => {
      const p = cling(a, 0.665, 0.488, 0.01);
      return ball([p.x, p.y, p.z], [0.0125, 0.0085, 0.005], 7, 3, {
        e: 0.6,
        color: o.buckle ?? "#e9d2a0",
      });
    }),
  );
}
/**
 * ななめがけの 道すじ: いちばん 低い 所（角度 a・高さ y）→ 背中 → 左の 肩 → むね → 低い 所 の 1本の 輪。
 * 前から 見て まっすぐ ななめに 見える 高さに する。
 */
function around([a, y]: P2) {
  const [turn, top] = [Math.PI / 2, 0.626];
  /** arc = 肩までの 角度・k = 低い 所からの 割合。 */
  const high = (k: number, arc: number) =>
    lerp(y, top, ((1 - Math.cos(k * Math.PI)) / 2) ** (arc / Math.PI));
  const [back, front] = [a - turn + TAU, turn - a];
  const steps = [0.2, 0.4, 0.6, 0.8];
  const loop: P2[] = [
    [a, y],
    ...steps.map((k): P2 => [a - back * k, high(k, back)]),
    [a - back, top],
    ...steps.map((k): P2 => [turn - TAU - front * k, high(1 - k, front)]),
    [a - TAU, y],
  ];
  // 前後に 1点ずつ つづきを 足して、つなぎ目を なめらかに する
  const next = ([b, h]: P2, k: number): P2 => [b + k * TAU, h];
  const at = path2([next(loop[9]!, 1), ...loop, next(loop[1]!, -1)]);
  return (k: number) => at((1 + 10 * k) / 12);
}
const sling = (a: PartArgs, low: P2, w: number, thick: number, color: string) => {
  const at = around(low);
  return band((k, up) => cling(a, ...at(k), 0.003 + up), w, thick, 30, color, true);
};
/** ななめがけの ひもの 上の 点（k = 0 こし → 0.5 肩 → 1 こし）。 */
const onSling = (a: PartArgs, low: P2, k: number, lift: number) =>
  cling(a, ...around(low)(k), lift);
/** 肩の 当て布: ひもを つつむ 1まいの クッション（はしは 丸く しずむ）。 */
const pad = (a: PartArgs, low: P2, [k0, k1]: P2, w: number, color: string) => {
  const at = around(low);
  const soft = (k: number) => Math.min(1, 4.2 * k, 4.2 * (1 - k)) ** 0.5;
  return band(
    (k, up) => cling(a, ...at(lerp(k0, k1, k)), 0.0035 + up * Math.max(0.05, soft(k))),
    (k) => w * lerp(0.62, 1, soft(k)),
    0.0125,
    12,
    color,
    true,
  );
};

// ── 袋 ──────────────────────────────────────────────

/** 角の 丸い 箱（まん中・半分の 大きさ・角の 立ち方 e。小さいほど 四角い）。後ろ（−z）が 見える 面。 */
interface Box {
  c: P3;
  r: P3;
  e: number;
  /** 上へ 行くほど 細く する 割合。 */
  slim?: number;
}
const narrow = (b: Box, y: number) => 1 - (b.slim ?? 0) * smoothstep(y, -0.2 * b.r[1], b.r[1]);
/** 箱の 後ろの 面の 点（箱の まん中から m。x は 後ろから 見て 右が ＋）。 */
function onBox(b: Box, x: number, y: number, lift = 0): Vector3 {
  const k = 2 / b.e;
  const s = Math.abs(x / (b.r[0] * narrow(b, y))) ** k + Math.abs(y / b.r[1]) ** k;
  return new Vector3(
    b.c[0] - x,
    b.c[1] + y,
    b.c[2] - b.r[2] * Math.max(0, 1 - s) ** (1 / k) - lift,
  );
}
const box = (b: Box, color: Paint, cols = 14, rows = 7) =>
  ball(b.c, b.r, cols, rows, {
    e: b.e,
    color,
    bend: (p) => new Vector3(p.x * narrow(b, p.y), p.y, p.z),
  });
/** 箱の 面を なぞる 線（ファスナー・ぬい目・帯）。 */
const line = (
  b: Box,
  points: P2[],
  w: number | ((k: number) => number),
  color: string,
  n = 8,
  thick = 0.004,
  flat = false,
) => {
  const at = path2(points);
  return band((k, up) => onBox(b, ...at(k), 0.0012 + up), w, thick, n, color, flat);
};
/** 持ち手（上の 小さい 輪）。 */
const grip = (x: number, y: number, z: number, high: number, r: number, color: string) =>
  tube(
    (v) => {
      const a = v * Math.PI;
      return new Vector3(-Math.cos(a) * x, y + Math.sin(a) * high, z);
    },
    () => [r, r],
    6,
    5,
    () => new Vector3(0, 0, 1),
    { color },
  );
/** 小さい 丸。 */
const bead = (p: Vector3, r: P3, color: string, cols = 6, rows = 4) =>
  ball([p.x, p.y, p.z], r, cols, rows, { color });

/** リュック: 丸い 袋・下の 革・大きい ポケット・横に 水とう。 */
function backpack(a: PartArgs): Piece[] {
  const { color } = a;
  const b: Box = {
    c: [0, 0.445, rear(a, 0.45) - 0.055],
    r: [0.12, 0.137, 0.062],
    e: 0.66,
    slim: 0.12,
  };
  const hide = "#c98d56";
  const [main, base] = [new Color(color), new Color(hide)];
  const pocket: Box = { c: [0, 0.405, b.c[2] - 0.046], r: [0.085, 0.056, 0.032], e: 0.62 };
  const lit = tone(color, 1.16);
  return [
    on("body", [
      box(b, (p) => (p.y < 0.352 ? base : main), 14, 9),
      box(pocket, lit, 10, 5),
      // 前の 大きい ファスナーと、ポケットの ファスナー
      line(
        b,
        [
          [-0.098, 0.0],
          [-0.09, 0.07],
          [-0.052, 0.108],
          [0, 0.116],
          [0.052, 0.108],
          [0.09, 0.07],
          [0.098, 0.0],
        ],
        0.0042,
        "#fff0d2",
        10,
      ),
      line(
        pocket,
        [
          [-0.066, 0.022],
          [0, 0.034],
          [0.066, 0.022],
        ],
        0.0036,
        "#fff0d2",
        5,
      ),
      bead(onBox(pocket, 0.05, 0.012, 0.004), [0.0055, 0.0115, 0.004], hide, 5, 3),
      grip(0.028, 0.574, b.c[2] + 0.012, 0.03, 0.0066, hide),
      // 水とう
      ball([0.131, 0.395, b.c[2] + 0.018], [0.024, 0.052, 0.024], 8, 4, {
        e: 0.6,
        color: "#eef4f4",
      }),
      ball([0.131, 0.452, b.c[2] + 0.018], [0.0175, 0.014, 0.0175], 8, 3, { e: 0.6, color: hide }),
      ...shoulders(a, tone(color, 0.8)),
    ]),
  ];
}

/** 後ろから 見た 顔や しるしを はる 所（x は 見る 人の 右が ＋）。 */
const face =
  (b: Box, x0 = 0, y0 = 0, lift = 0.0015) =>
  (x: number, y: number) =>
    onBox(b, x0 + x, y0 + y, lift);

/** 立てた 筒。rows = 下から [高さ, 横の 半分, 奥行きの 半分, 色]。同じ 高さを 2回 書くと 色が くっきり 分かれる。 */
function lathe(rows: [number, number, number, string][], cols: number, e = 1): BufferGeometry {
  const last = rows.length - 1;
  const col = rows.map((r) => new Color(r[3]));
  const pw = (v: number) => Math.sign(v) * Math.abs(v) ** e;
  return grid(
    (u, v) => {
      const [y, w, d] = rows[Math.round(v * last)]!;
      return new Vector3(pw(Math.sin(u * TAU)) * w, y, pw(Math.cos(u * TAU)) * d);
    },
    0,
    0,
    {
      loop: true,
      exact: true,
      us: cuts(fine(cols)),
      vs: rows.map((_, i) => i / last),
      color: (_, __, v) => col[Math.round(v * last)]!,
    },
  );
}
/** 動かして、後ろから 見て 時計回りに turn だけ かたむける。 */
const lean = (g: BufferGeometry, [x, y, z]: P3, turn: number) =>
  place(g, new Matrix4().makeRotationZ(turn).setPosition(x, y, z));

/** 通勤リュック: 四角くて うすい。前の 板が 1まい 重なり、たての ファスナーと 革の しるし。 */
function officePack(a: PartArgs): Piece[] {
  const { color } = a;
  const b: Box = { c: [0, 0.445, rear(a, 0.45) - 0.047], r: [0.108, 0.142, 0.05], e: 0.4 };
  const front: Box = { c: [0, 0.425, b.c[2] - 0.036], r: [0.092, 0.107, 0.022], e: 0.34 };
  const hide = "#c08a58";
  const zip = "#d9dde2";
  return [
    on("body", [
      box(b, color, 16, 7),
      box(front, tone(color, 1.14), 14, 5),
      // 上の 口の ファスナー（かどを 回って 横まで）
      line(
        b,
        [
          [-0.101, 0.04],
          [-0.099, 0.108],
          [-0.07, 0.124],
          [0, 0.126],
          [0.07, 0.124],
          [0.099, 0.108],
          [0.101, 0.04],
        ],
        0.0026,
        zip,
        10,
        0.003,
      ),
      // 前の 板の たての ファスナーと 引き手
      line(
        front,
        [
          [0.052, 0.082],
          [0.052, 0],
          [0.052, -0.05],
        ],
        0.0026,
        zip,
        3,
        0.003,
      ),
      bead(onBox(front, 0.052, -0.058, 0.003), [0.005, 0.012, 0.0035], hide, 5, 3),
      // 横の 線と 革の しるし
      line(
        front,
        [
          [-0.082, 0.052],
          [0, 0.052],
          [0.044, 0.052],
        ],
        0.0014,
        tone(color, 0.6),
        4,
        0.0012,
      ),
      sheet(
        [
          [-0.066, 0.008],
          [-0.03, 0.008],
          [-0.03, 0.026],
          [-0.066, 0.026],
        ],
        face(front, 0, 0, 0.003),
        { color: hide, thick: 0.003 },
      ),
      grip(0.03, 0.581, b.c[2] + 0.006, 0.022, 0.006, tone(color, 0.7)),
      ...shoulders(a, tone(color, 0.78), { buckle: zip }),
    ]),
  ];
}

/** ラップトップバッグ: うすく 横長。持ち手 2本と ななめの ひも。 */
function laptopBag(a: PartArgs): Piece[] {
  const { color } = a;
  const b: Box = { c: [0, 0.385, rear(a, 0.4) - 0.037], r: [0.134, 0.09, 0.033], e: 0.34 };
  const pocket: Box = { c: [0, 0.366, b.c[2] - 0.026], r: [0.114, 0.06, 0.016], e: 0.32 };
  const hide = "#c08a58";
  const low: P2 = [-1.75, 0.392];
  return [
    on("body", [
      box(b, color, 14, 5),
      box(pocket, tone(color, 1.15), 12, 5),
      line(
        b,
        [
          [-0.122, 0.062],
          [0, 0.066],
          [0.122, 0.062],
        ],
        0.0028,
        "#dfe3e8",
        6,
        0.003,
      ),
      bead(onBox(b, 0.092, 0.058, 0.004), [0.005, 0.012, 0.0035], hide, 5, 3),
      line(
        pocket,
        [
          [-0.1, 0.034],
          [0, 0.036],
          [0.1, 0.034],
        ],
        0.0016,
        tone(color, 0.6),
        5,
        0.0014,
      ),
      sheet(
        [
          [-0.022, -0.012],
          [0.022, -0.012],
          [0.022, 0.01],
          [-0.022, 0.01],
        ],
        face(pocket, 0, 0, 0.0025),
        { color: hide, thick: 0.003 },
      ),
      grip(0.04, 0.468, b.c[2] - 0.012, 0.04, 0.0066, hide),
      grip(0.04, 0.468, b.c[2] + 0.014, 0.034, 0.0066, hide),
      sling(a, low, 0.0115, 0.006, tone(color, 0.74)),
      // フードの 服では、当て布は フードの 下に かくれる
      ...(hooded(a) ? [] : [pad(a, low, [0.41, 0.66], 0.0185, tone(color, 0.92))]),
    ]),
  ];
}

/** トートバッグ: 布の 四角い 袋。持ち手 2本を 左の 肩に かけ、うでの 外がわ・ひじの 後ろに 下げる。口から ノートと 紙が のぞく。 */
function tote(a: PartArgs): Piece[] {
  const { color } = a;
  const hide = "#a8693d";
  const foot = "#5b7a99";
  const inside = tone(color, 0.55);
  // 厚い 上着では、うでも 太いので 少し 外へ
  const out = Math.max(0, under(a, 1.2, 0.5) - 0.006) * 0.8;
  const turn = -0.5;
  const c = new Vector3(0.212 + out, 0.347, -0.08);
  const bag = lathe(
    [
      [-0.094, 0.02, 0.006, foot],
      [-0.0925, 0.07, 0.028, foot],
      [-0.084, 0.08, 0.036, foot],
      [-0.046, 0.0855, 0.039, foot],
      [-0.046, 0.086, 0.0395, color],
      [0.02, 0.09, 0.037, color],
      [0.088, 0.094, 0.032, color],
      [0.094, 0.092, 0.0295, tone(color, 1.05)],
      [0.088, 0.088, 0.027, inside],
      [0.05, 0.05, 0.01, inside],
    ],
    18,
    0.5,
  );
  const deep = curve([
    [-0.046, 0.0395],
    [0.02, 0.037],
    [0.088, 0.032],
  ]);
  const m = new Matrix4().makeRotationY(turn).setPosition(c);
  const flip = new Matrix4().makeRotationY(Math.PI);
  /** 持ち手の ぬいつけて ある 所（外の 面と 内の 面）。 */
  const tabs = () =>
    [-0.045, 0.045].map((x) =>
      band(
        (k, up) => new Vector3(-x, lerp(0.002, 0.09, k), -0.972 * deep(lerp(0.002, 0.09, k)) - up),
        0.0095,
        0.0035,
        3,
        hide,
        true,
      ),
    );
  /** 肩に かかる 持ち手 1本。face = 袋の 面（1 前・-1 後ろ）。 */
  const handle = (face: 1 | -1) => {
    const end = (x: number): P3 =>
      new Vector3(x, 0.082, face * 0.036).applyMatrix4(m).toArray() as P3;
    const [inner, outer] = [end(-0.045), end(0.045)];
    const d = face * 0.0085;
    const at = spline([
      inner,
      [0.166 + out, 0.505, -0.07 + d * 1.6],
      [0.132 + out * 0.6, 0.588, -0.048 + d],
      [0.098, 0.631 + out * 0.6, -0.016 + d],
      [0.142 + out * 0.7, 0.616 + out * 0.4, -0.006 + d],
      [0.187 + out, 0.55, -0.012 + d * 1.3],
      outer,
    ]);
    return tube(
      at,
      () => [0.0088, 0.0036],
      14,
      4,
      (p) => new Vector3(p.x - 0.09, Math.max(0, p.y - 0.56) * 1.4, p.z * 0.3),
      { color: hide },
    );
  };
  return [
    on("body", [
      ...[
        bag,
        ball([0.022, 0.085, 0.006], [0.046, 0.042, 0.008], 8, 3, { e: 0.2, color: "#7fb0a0" }),
        ball([-0.04, 0.08, -0.006], [0.032, 0.035, 0.005], 8, 3, { e: 0.2, color: "#fffdf6" }),
        ...tabs(),
        ...tabs().map((g) => place(g, flip)),
      ].map((g) => place(g, m)),
      handle(1),
      handle(-1),
    ]),
  ];
}

/** ポシェット: こしの 前に くる 小さい 丸い かばん。ふたに 花の ボタン、下に ふさ。 */
function pochette(a: PartArgs): Piece[] {
  const { color } = a;
  const [turn, y] = [-0.56, 0.35];
  const hide = tone(color, 0.72);
  const at = cling(a, turn, y, 0.026);
  const m = new Matrix4().makeRotationY(Math.PI + turn).setPosition(at);
  const b: Box = { c: [0, 0, 0], r: [0.062, 0.052, 0.027], e: 0.72 };
  const lid: Box = { c: [0, 0.008, -0.004], r: [0.064, 0.048, 0.03], e: 0.72 };
  const gold = "#f2cf7a";
  return [
    on("body", [
      ...[
        box(b, hide, 12, 5),
        // ふた（下の ふちが 丸い）
        disc((x, v) => onBox(lid, x, v + 0.008, 0), [0.059, 0.04], tone(color, 1.04), {
          round: 18,
          rings: 4,
        }),
        ...[0, 1, 2, 3, 4].map((i) => {
          const q = (i / 5) * TAU;
          return bead(
            onBox(lid, Math.sin(q) * 0.0105, -0.012 + Math.cos(q) * 0.0105, 0.002),
            [0.0078, 0.0078, 0.0045],
            "#fff6e2",
            5,
            3,
          );
        }),
        bead(onBox(lid, 0, -0.012, 0.005), [0.006, 0.006, 0.0045], gold, 5, 3),
        // ふさ
        bead(onBox(b, 0.045, -0.03, 0.004), [0.006, 0.006, 0.005], gold, 5, 3),
        tube(
          (v) => new Vector3(-0.045, -0.034 - v * 0.034, -0.022),
          (v) => [lerp(0.0035, 0.0095, v), lerp(0.0035, 0.007, v)],
          2,
          6,
          () => new Vector3(0, 0, 1),
          { color: gold },
        ),
      ].map((g) => place(g, m)),
      sling(a, [turn - 0.02, y + 0.034], 0.0062, 0.0055, hide),
    ]),
  ];
}

/** メッセンジャー: 背中に ななめに せおう 大きい ふたの かばん。太い ひもに バックル。 */
function messenger(a: PartArgs): Piece[] {
  const { color } = a;
  const c: P3 = [0, 0.435, rear(a, 0.43) - 0.05];
  const b: Box = { c: [0, 0, 0], r: [0.142, 0.1, 0.05], e: 0.5 };
  const lid: Box = { c: [0, 0.008, -0.005], r: [0.146, 0.1, 0.054], e: 0.5 };
  const web = "#3f4438";
  const cream = "#f3ead2";
  // ふたの 形（下の かどが 丸い）。上の ふちは 袋の 上へ 回りこむ
  const edge: P2[] = [
    [-0.133, 0.055],
    [-0.13, -0.02],
    [-0.1, -0.052],
    [0, -0.058],
    [0.1, -0.052],
    [0.13, -0.02],
    [0.133, 0.055],
  ];
  const cut = path2(edge);
  const flapOf = grid(
    (u, v) => {
      const [x, low] = cut(u);
      const y = lerp(low, 0.098, v);
      // 上の かどは 袋の 丸みに そう
      const k = 2 / lid.e;
      const most = lid.r[0] * Math.max(0, 1 - (y / lid.r[1]) ** k) ** (1 / k) * 0.94;
      // 左右の はしは 袋の 中へ 入れる
      const tuck = lerp(-0.009, 0.002, smoothstep(Math.min(u, 1 - u), 0, 0.07));
      return onBox(lid, MathUtils.clamp(x, -most, most), y, tuck);
    },
    0,
    0,
    { us: cuts(14), vs: cuts(5), color: tone(color, 1.1), flip: true },
  );
  return [
    on("body", [
      ...[
        box(b, color, 14, 7),
        flapOf,
        line(lid, edge, 0.0034, cream, 14, 0.0045),
        ...[-0.066, 0.066].flatMap((x) => [
          line(
            lid,
            [
              [x, 0.086],
              [x, 0.01],
              [x, -0.076],
            ],
            0.0105,
            web,
            5,
            0.005,
            true,
          ),
          bead(onBox(lid, x, -0.03, 0.006), [0.0155, 0.0105, 0.0045], "#e2c17c", 6, 3),
        ]),
        // 缶の しるし
        ball([0.094, 0.034, -0.052], [0.015, 0.015, 0.006], 9, 3, { color: "#f08a5d" }),
      ].map((g) => lean(g, c, -0.2)),
      sling(a, [-1.7, 0.384], 0.0165, 0.008, web),
      ...(() => {
        const p = onSling(a, [-1.7, 0.384], 0.68, 0.012);
        return [ball([p.x, p.y, p.z], [0.022, 0.017, 0.007], 8, 3, { e: 0.6, color: "#e2c17c" })];
      })(),
    ]),
  ];
}

/** ウエストポーチ: おなかの 前の ふくらんだ 袋。前に 小さい 袋、後ろに とめ具。 */
function waist(a: PartArgs): Piece[] {
  const { color } = a;
  const y = 0.345;
  const deep = a.t.f(y) + a.over(0, y);
  // 前に つける ので、後ろ向きの 箱を 半回転する
  const turn = new Matrix4().makeRotationY(Math.PI).setPosition(0, y, deep + 0.018);
  const b: Box = { c: [0, 0, 0], r: [0.092, 0.046, 0.036], e: 0.72 };
  const pocket: Box = { c: [0, -0.012, -0.025], r: [0.062, 0.026, 0.021], e: 0.66 };
  const belt = tone(color, 0.62);
  const cream = "#fff3dc";
  const clip = cling(a, Math.PI, y + 0.002, 0.01);
  return [
    on("body", [
      ...[
        box(b, color, 14, 7),
        box(pocket, tone(color, 1.14), 10, 5),
        line(
          b,
          [
            [-0.074, 0.012],
            [-0.04, 0.025],
            [0, 0.029],
            [0.04, 0.025],
            [0.074, 0.012],
          ],
          0.0032,
          cream,
          7,
        ),
        line(
          pocket,
          [
            [-0.046, 0.009],
            [0, 0.0145],
            [0.046, 0.009],
          ],
          0.0026,
          cream,
          4,
        ),
        bead(onBox(b, 0.072, 0.008, 0.005), [0.0048, 0.0125, 0.0045], "#5fa8a0", 5, 3),
      ].map((g) => place(g, turn)),
      webbing(
        a,
        [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => [(i / 8) * TAU, y + 0.004]),
        0.0125,
        0.007,
        belt,
        22,
      ),
      ball([clip.x, clip.y, clip.z], [0.026, 0.0175, 0.007], 8, 3, { e: 0.5, color: "#4a4f58" }),
    ]),
  ];
}

/** 布の はし（結び目の 耳）。from → to へ 広がって とがる。 */
const ear = (from: P3, to: P3, w: number, color: string, out = new Vector3(0, 0, -1)) => {
  const [p, q] = [new Vector3(...from), new Vector3(...to)];
  return tube(
    (v) =>
      p
        .clone()
        .lerp(q, v)
        .addScaledVector(new Vector3(0, 1, 0), 0.012 * Math.sin(v * Math.PI)),
    (v) => [w * [0.35, 0.95, 1, 0.12][Math.round(v * 3)]!, 0.0075 * (1 - 0.6 * v)],
    3,
    6,
    () => out,
    { exact: true, vs: [0, 1 / 3, 2 / 3, 1], color },
  );
};
/** ふろしき: 丸く ふくらむ 布の 包み。上で 結んで、布の はしが 肩から むねへ 回って また 結ばれる。 */
function furoshiki(a: PartArgs): Piece[] {
  const { color } = a;
  const b: Box = { c: [0, 0.415, rear(a, 0.42) - 0.062], r: [0.13, 0.112, 0.074], e: 0.9 };
  const dark = new Color(tone(color, 0.72));
  const lit = new Color(tone(color, 1.04));
  const knot = "#f4ead0";
  // 結び目へ 集まる しわ
  const body = ball(b.c, b.r, 20, 8, {
    e: b.e,
    bend: (p) => {
      const k = smoothstep(p.y, -0.01, 0.1);
      const a = Math.atan2(p.x, p.z);
      const s = 1 + 0.05 * k * Math.cos(5 * a);
      return new Vector3(p.x * s * (1 - 0.18 * k), p.y + 0.02 * k ** 3, p.z * s);
    },
    color: (p) => {
      const k = smoothstep(p.y, b.c[1] + 0.02, b.c[1] + 0.11);
      const a = Math.atan2(p.x - b.c[0], p.z - b.c[2]);
      return lit.clone().lerp(dark, k * (0.5 - 0.5 * Math.cos(5 * a)));
    },
  });
  const dots: P2[] = [
    [0, -0.012],
    [-0.066, 0.022],
    [0.066, 0.022],
    [-0.05, -0.052],
    [0.05, -0.052],
    [0, -0.083],
    [0, 0.052],
    [-0.106, -0.022],
    [0.106, -0.022],
  ];
  const top: P3 = [0, 0.545, b.c[2] - 0.012];
  const p = onSling(a, [-2.0, 0.405], 0.69, 0.014);
  const front = new Vector3(0, 0.25, 1);
  return [
    on("body", [
      body,
      ...dots.map(([x, y], i) =>
        disc(face(b, x, y, 0.0035), [i > 6 ? 0.011 : 0.0165, 0.0165], knot, {
          round: 10,
          rings: 1,
        }),
      ),
      ball(top, [0.026, 0.021, 0.02], 8, 5, { color: tone(color, 0.92) }),
      ear([0.012, top[1], top[2]], [0.088, top[1] + 0.026, top[2] - 0.012], 0.027, color),
      ear([-0.012, top[1], top[2]], [-0.088, top[1] + 0.02, top[2] - 0.012], 0.027, color),
      sling(a, [-2.0, 0.405], 0.019, 0.011, color),
      ball([p.x, p.y, p.z], [0.021, 0.019, 0.014], 8, 5, { color: tone(color, 0.92) }),
      ear([p.x + 0.008, p.y, p.z], [p.x + 0.05, p.y - 0.045, p.z + 0.006], 0.02, color, front),
      ear([p.x - 0.008, p.y, p.z], [p.x - 0.038, p.y - 0.055, p.z + 0.008], 0.02, color, front),
    ]),
  ];
}

/** ギターケース: 丸い 胴・くびれ・長い 首の 形。ななめに せおい、首の 先が 肩の 上に のぞく。 */
function guitar(a: PartArgs): Piece[] {
  const { color } = a;
  const wide: [number, number, number][] = [
    [-0.153, 0, 0],
    [-0.152, 0.02, 0.012],
    [-0.147, 0.07, 0.034],
    [-0.12, 0.103, 0.042],
    [-0.075, 0.112, 0.044],
    [-0.035, 0.094, 0.044],
    [0, 0.077, 0.043],
    [0.034, 0.084, 0.043],
    [0.062, 0.079, 0.041],
    [0.086, 0.05, 0.034],
    [0.105, 0.036, 0.029],
    [0.19, 0.031, 0.026],
    [0.21, 0.039, 0.026],
    [0.262, 0.041, 0.024],
    [0.274, 0.02, 0.012],
    [0.275, 0, 0],
  ];
  const e = 0.62;
  const [w, d] = [1, 2].map((i) => path2(wide.map((r) => [r[0], r[i]!]))) as [
    (v: number) => P2,
    (v: number) => P2,
  ];
  /** ケースの 後ろの 面（v = 下からの 割合・k = 横 −1〜1）。 */
  const skin = (v: number, k: number, lift: number) => {
    const [y, half] = w(v);
    return new Vector3(-half * k, y, -d(v)[1] * (1 - Math.abs(k) ** (2 / e)) ** (e / 2) - lift);
  };
  const piping = "#f0d9b0";
  const c: P3 = [-0.034, 0.425, rear(a, 0.42) - 0.048];
  const n = wide.length - 1;
  const patch = tone(color, 1.3);
  return [
    on("body", [
      ...[
        lathe(
          wide.map(([y, a, z]) => [y, a, z, color]),
          12,
          e,
        ),
        // ふちどり: 左右の ファスナー
        ...[-1, 1].map((s) =>
          band(
            (k, up) => skin(lerp(1.9, 13.3, k) / n, s * 0.86, 0.001 + up),
            0.0032,
            0.0045,
            22,
            piping,
          ),
        ),
        // 前の ポケットと 首の ベルト
        disc((x, y) => skin((4 + y * 34) / n, x * 13.5, 0.003), [0.058, 0.05], patch, {
          round: 16,
          rings: 2,
          bend: (a) => 0.92 + 0.08 * Math.cos(4 * a + Math.PI),
        }),
        band(
          (k, up) =>
            skin((4 + 0.55 + 0.25 * Math.sin(k * Math.PI)) / n, lerp(-0.6, 0.6, k), 0.004 + up),
          0.0024,
          0.003,
          6,
          piping,
        ),
        band(
          (k, up) => skin(10.45 / n, lerp(-0.99, 0.99, k), 0.001 + up),
          0.009,
          0.005,
          5,
          piping,
          true,
        ),
      ].map((g) => lean(g, c, -0.62)),
      // しるし: 星
      lean(
        sheet(
          Array.from({ length: 10 }, (_, i) => {
            const q = (i / 10) * TAU;
            const r = i % 2 ? 0.0085 : 0.018;
            return [Math.sin(q) * r, Math.cos(q) * r];
          }),
          (x, y) => skin((7.4 + y * 30) / n, x * 12.2, 0.0035),
          { color: "#ffd45e", thick: 0.004 },
        ),
        c,
        -0.62,
      ),
      ...shoulders(a, tone(color, 0.82), { w: 0.013 }),
    ]),
  ];
}

/** ねこと くまの 目（白い 光つき）。 */
const eyes = (b: Box, gap: number, y: number, [w, h]: P2, ink: string) =>
  [-1, 1].flatMap((s) => [
    bead(onBox(b, s * gap, y, 0), [w, h, 0.005], ink, 7, 3),
    bead(
      onBox(b, s * gap + w * 0.32, y + h * 0.36, 0.004),
      [w * 0.34, h * 0.3, 0.002],
      "#ffffff",
      4,
      2,
    ),
  ]);
/** ねこの リュック: まるい 顔・耳・ひげ・しまもよう。横から しっぽが くるんと 出る。 */
function catBag(a: PartArgs): Piece[] {
  const { color } = a;
  const b: Box = { c: [0, 0.428, rear(a, 0.43) - 0.058], r: [0.132, 0.112, 0.066], e: 0.8 };
  const [dark, cream] = [tone(color, 0.72), "#fff3df"];
  const muzzle: Box = { c: [0, 0.4, b.c[2] - 0.052], r: [0.044, 0.028, 0.02], e: 0.95 };
  const tail = spline([
    [0.09, 0.345, b.c[2] - 0.01],
    [0.15, 0.335, b.c[2] - 0.016],
    [0.185, 0.38, b.c[2] - 0.02],
    [0.168, 0.43, b.c[2] - 0.022],
    [0.188, 0.468, b.c[2] - 0.022],
  ]);
  const [plain, tip] = [new Color(color), new Color(dark)];
  return [
    on("body", [
      box(b, color, 16, 8),
      ...both(() =>
        tube(
          (v) => new Vector3(0.078 + 0.018 * v, 0.505 + 0.078 * v, b.c[2] + 0.004),
          (v) => [
            [0.046, 0.034, 0.018, 0.003][Math.round(v * 3)]!,
            [0.03, 0.024, 0.014, 0.003][Math.round(v * 3)]!,
          ],
          3,
          7,
          () => new Vector3(0, 0, -1),
          { exact: true, vs: [0, 0.4, 0.8, 1].map((_, i) => i / 3), color },
        ),
      ),
      // 耳の 中
      ...both(() =>
        sheet(
          [
            [0.02, 0.016],
            [-0.018, 0.016],
            [-0.006, 0.05],
          ],
          (x, y) => {
            const v = y / 0.078;
            return new Vector3(
              0.078 + 0.018 * v - x,
              0.505 + y,
              b.c[2] + 0.003 - lerp(0.03, 0.014, v),
            );
          },
          { color: "#ffb8a8", thick: 0.003 },
        ),
      ),
      box(muzzle, cream, 8, 4),
      bead(onBox(muzzle, 0, 0.012, 0), [0.009, 0.0062, 0.005], "#e8727a", 6, 3),
      ...eyes(b, 0.052, 0.032, [0.0095, 0.0125], "#3c2a24"),
      ...[-1, 1].map((s) =>
        line(
          muzzle,
          [
            [0, 0.004],
            [s * 0.005, -0.006],
            [s * 0.015, -0.007],
            [s * 0.021, 0],
          ],
          0.0019,
          "#3c2a24",
          5,
          0.003,
        ),
      ),
      // しまもよう・ひげ
      ...[-0.026, 0, 0.026].map((x) =>
        line(
          b,
          [
            [x, 0.092],
            [x * 0.94, 0.072],
            [x * 0.88, x ? 0.058 : 0.05],
          ],
          (k) => lerp(0.0072, 0.003, k),
          dark,
          3,
          0.003,
          true,
        ),
      ),
      ...[-1, 1].flatMap((s) =>
        [0.004, -0.02].map((y) =>
          line(
            b,
            [
              [s * 0.07, y - 0.004],
              [s * 0.092, y],
              [s * 0.114, y + 0.002],
            ],
            0.0017,
            "#fffaf0",
            3,
            0.004,
          ),
        ),
      ),
      tube(
        tail,
        (v) => [0.0165 * (v > 0.98 ? 0.35 : 1), 0.0165 * (v > 0.98 ? 0.35 : 1)],
        8,
        6,
        () => new Vector3(0, 0, -1),
        {
          color: (_, __, v) => (v > 0.76 || (v > 0.42 && v < 0.56) ? tip : plain),
        },
      ),
      ...shoulders(a, dark),
    ]),
  ];
}
/** くまの リュック: 小さい くまが 背中に すわって いる。足の うらと おなかが 見える。 */
function bearBag(a: PartArgs): Piece[] {
  const { color } = a;
  const z = rear(a, 0.42) - 0.05;
  const [cream, ink] = ["#ffe6c2", "#3c2a24"];
  const head: Box = { c: [0, 0.503, z - 0.006], r: [0.092, 0.073, 0.06], e: 0.9 };
  const body: Box = { c: [0, 0.382, z], r: [0.083, 0.082, 0.056], e: 0.95 };
  const nose: Box = { c: [0, 0.488, head.c[2] - 0.05], r: [0.034, 0.024, 0.02], e: 1 };
  const out = new Vector3(0, 0, -1);
  return [
    on("body", [
      box(body, color, 10, 6),
      box(head, color, 12, 7),
      disc((x, y) => onBox(body, x, y - 0.006, 0.0025), [0.05, 0.052], cream, {
        round: 12,
        rings: 2,
      }),
      box(nose, cream, 8, 4),
      bead(onBox(nose, 0, 0.0095, 0), [0.0105, 0.0072, 0.005], ink, 6, 3),
      line(
        nose,
        [
          [0, 0.002],
          [0, -0.008],
        ],
        0.0018,
        ink,
        1,
        0.0025,
      ),
      ...eyes(head, 0.043, 0.006, [0.0085, 0.0105], ink),
      ...both(() => ball([0.07, 0.563, z], [0.029, 0.029, 0.018], 7, 4, { color })),
      ...[-1, 1].map((s) =>
        disc((x, y) => new Vector3(-s * 0.071 - x, 0.563 + y, z - 0.0185), [0.017, 0.017], cream, {
          round: 7,
          rings: 1,
        }),
      ),
      // うで と 足（足の うらが こちらを 向く）
      ...both(() =>
        tube(
          spline([
            [0.062, 0.44, z],
            [0.1, 0.415, z - 0.016],
            [0.104, 0.372, z - 0.034],
          ]),
          (v) => (v > 0.98 || v < 0.02 ? [0.01, 0.01] : [0.023, 0.022]),
          4,
          6,
          () => out,
          { color },
        ),
      ),
      ...both(() => ball([0.057, 0.316, z - 0.038], [0.034, 0.034, 0.036], 8, 5, { color })),
      ...[-1, 1].map((s) =>
        disc(
          (x, y) => new Vector3(-s * 0.057 - x, 0.315 + y, z - 0.0755 + 6 * (x * x + y * y)),
          [0.019, 0.017],
          cream,
          { round: 7, rings: 1 },
        ),
      ),
      // 首の リボン
      ...both(() =>
        ball([0.03, 0.441, z - 0.058], [0.027, 0.017, 0.012], 6, 3, {
          color: "#d9534f",
          bend: (p) => new Vector3(p.x, p.y * lerp(0.45, 1.15, smoothstep(p.x, -0.027, 0.02)), p.z),
        }),
      ),
      ball([0, 0.441, z - 0.064], [0.0095, 0.0105, 0.009], 5, 3, { color: "#b93f3c" }),
      ...shoulders(a, tone(color, 0.74)),
    ]),
  ];
}

/** 天使の 羽: 上は 丸い 弧、そこから 先の 丸い 太い 羽が おうぎの 形に 2段 たれる。根もとは うすい 水色。 */
function wings(a: PartArgs): Piece[] {
  const { color } = a;
  const z = rear(a, 0.5) - 0.018;
  const lit = new Color(color);
  const cool = lit.clone().multiply(new Color("#bcd8f0"));
  /** せなかから はなれるほど 後ろへ。 */
  const at3 = ([x, y]: P2, lift: number): P3 => [x, y, z - 0.36 * x - lift];
  const cutsOf = detailNow() === "far" ? [0, 0.3, 0.75, 1] : [0, 0.22, 0.52, 0.76, 0.92, 1];
  /** 羽 1まい（from → to・w = 横の 半分・lift = 重なりの 順番）。先は 丸い。 */
  const feather = (from: P2, to: P2, w: number, lift: number) => {
    const mid: P2 = [lerp(from[0], to[0], 0.55), lerp(from[1], to[1], 0.55) + 0.01];
    const size = curve([
      [0, 0.5],
      [0.3, 0.86],
      [0.6, 1],
      [0.78, 0.94],
      [0.92, 0.66],
      [1, 0.08],
    ]);
    return tube(
      spline([at3(from, lift), at3(mid, lift + 0.006), at3(to, lift)]),
      (v) => [w * size(v), 0.0115 * size(v)],
      0,
      detailNow() === "close" ? 6 : 4,
      () => new Vector3(-0.34, 0, -1),
      {
        exact: true,
        vs: cutsOf,
        color: (_, __, v) => cool.clone().lerp(lit, smoothstep(v, 0.12, 0.8)),
      },
    );
  };
  const ridge = spline([
    at3([0.012, 0.478], 0.03),
    at3([0.034, 0.548], 0.034),
    at3([0.092, 0.594], 0.032),
    at3([0.165, 0.606], 0.024),
    at3([0.222, 0.598], 0.014),
  ]);
  return [
    on("body", [
      ...both(() => feather([0.13, 0.592], [0.345, 0.612], 0.034, 0)),
      ...both(() => feather([0.12, 0.574], [0.342, 0.543], 0.036, 0.004)),
      ...both(() => feather([0.1, 0.552], [0.305, 0.472], 0.036, 0.008)),
      ...both(() => feather([0.075, 0.528], [0.242, 0.41], 0.035, 0.012)),
      ...both(() => feather([0.045, 0.505], [0.162, 0.372], 0.033, 0.016)),
      ...both(() => feather([0.085, 0.585], [0.246, 0.576], 0.031, 0.021)),
      ...both(() => feather([0.066, 0.558], [0.212, 0.507], 0.031, 0.024)),
      ...both(() => feather([0.04, 0.528], [0.148, 0.444], 0.03, 0.027)),
      ...both(() =>
        tube(
          ridge,
          (v) => [lerp(0.024, 0.014, v), lerp(0.017, 0.01, v)],
          7,
          6,
          () => new Vector3(-0.34, 0, -1),
          { color },
        ),
      ),
      ...shoulders(a, tone(color, 0.9), { w: 0.0105, buckle: "#f2cf7a", thin: true }),
    ]),
  ];
}

/** ちょうの 羽: 大きい 上の 羽と 丸い 下の 羽。ふちは こい 色、まん中へ 明るく、白い 点が ならぶ。 */
function butterflyWings(a: PartArgs): Piece[] {
  const { color } = a;
  const z = rear(a, 0.46) - 0.024;
  const [rim, glow, main] = [tone(color, 0.36), new Color(tone(color, 1.5)), new Color(color)];
  const dark = new Color(rim);
  /** 1まい: from〜to = 開く 角度・r = 長さ・wave = ふちの 波。表と うらが ふちで つながる。 */
  const wing = (from: number, to: number, r: number, root: P2, wave: number) => {
    const at = (s: number, k: number, lift: number) => {
      const a = lerp(from, to, s);
      const R =
        r * Math.max(0, Math.sin(Math.PI * s)) ** 0.34 * (1 + wave * Math.cos(s * TAU * 2.5)) * k;
      const x = root[0] + Math.cos(a) * R;
      return new Vector3(
        x,
        root[1] + Math.sin(a) * R,
        z - 0.42 * x - 0.02 * Math.sin(k * Math.PI) - lift,
      );
    };
    const sheetOf = (back: boolean) =>
      grid((u, v) => at(u, v, (back ? 0.006 : -0.004) * (1 - v ** 4)), 0, 0, {
        exact: true,
        us: cuts(fine(12)),
        vs: back ? [0, 0.4, 0.78, 0.781, 1] : [0, 0.78, 0.781, 1],
        flip: back,
        color: (_, u, v) =>
          v > 0.78 || u < 0.03 || u > 0.97
            ? dark
            : glow.clone().lerp(main, smoothstep(v, 0.1, 0.7)),
      });
    /** ふちの 白い 点（後ろと、前から 見える 所にも）。 */
    const dots = [0.3, 0.42, 0.54, 0.66].flatMap((s) =>
      [1, -1].map((side) => {
        const p = at(s, 0.885, side > 0 ? 0.0045 : -0.0035);
        return disc(
          (x, y) => new Vector3(p.x - side * x, p.y + y, p.z + side * 0.42 * x),
          [0.008, 0.008],
          "#fffdf6",
          { round: 7, rings: 1 },
        );
      }),
    );
    return [sheetOf(true), sheetOf(false), ...dots];
  };
  const upper = () => wing(-0.12, 1.32, 0.31, [0.012, 0.462], 0.05);
  const lower = () => wing(-1.42, 0.02, 0.215, [0.012, 0.448], -0.04);
  const half = () => [...upper(), ...lower()];
  return [
    on("body", [
      ...half(),
      ...half().map(mirror),
      ball([0, 0.46, z - 0.014], [0.018, 0.064, 0.022], 7, 5, { color: rim }),
      ...shoulders(a, rim, { w: 0.0095, buckle: "#fff0b8", thin: true }),
    ]),
  ];
}

/** ロケット: 2本の 丸い ロケット。窓・羽・ほのお。 */
function rocketPack(a: PartArgs): Piece[] {
  const { color } = a;
  const z = rear(a, 0.45) - 0.062;
  const [white, steel] = ["#fff8ea", "#8f98a6"];
  const one = (x: number) => {
    const body = lathe(
      [
        [0.296, 0.02, 0.02, steel],
        [0.29, 0.036, 0.036, steel],
        [0.318, 0.027, 0.027, steel],
        [0.318, 0.036, 0.036, white],
        [0.362, 0.052, 0.052, white],
        [0.43, 0.058, 0.058, white],
        [0.488, 0.054, 0.054, white],
        [0.488, 0.0555, 0.0555, color],
        [0.528, 0.044, 0.044, color],
        [0.562, 0.024, 0.024, color],
        [0.574, 0.0, 0.0, color],
      ],
      11,
    );
    const flame = (r: number, end: number, paint: string, lift: number) =>
      lathe(
        [
          [end, 0.0, 0.0, paint],
          [lerp(end, 0.3, 0.6), r, r, paint],
          [0.302, r * 0.6, r * 0.6, paint],
        ],
        7,
      ).translate(0, 0, -lift);
    // 羽: a = 向き（0 が 後ろ）。両がわの 面と ふちを 作る
    const fin = (a: number) => {
      const n = new Vector3(Math.cos(a), 0, -Math.sin(a));
      const shape: P2[] = [
        [0.036, 0.405],
        [0.066, 0.372],
        [0.088, 0.325],
        [0.092, 0.278],
        [0.066, 0.302],
        [0.03, 0.32],
      ];
      return [1, -1].map((s) =>
        sheet(
          shape.map(([r, y]) => [s * r, y]),
          (x, y) =>
            new Vector3(-Math.sin(a) * s * x, y, -Math.cos(a) * s * x).addScaledVector(
              n,
              s * 0.009,
            ),
          { color, thick: s > 0 ? 0.018 : 0 },
        ),
      );
    };
    return [
      body,
      flame(0.03, 0.222, "#ff9a3c", 0),
      flame(0.019, 0.248, "#ffe27a", 0.014),
      // まん中へ 向く 羽は 無し（となりと ぶつかる）
      ...[-0.42, 1.3].flatMap((q) => fin(x > 0 ? -q : q)),
      // 丸い 窓
      ball([0, 0.436, -0.053], [0.0265, 0.0265, 0.0095], 10, 3, { color }),
      ball([0, 0.436, -0.059], [0.0185, 0.0185, 0.007], 9, 3, { color: "#8fd3f0" }),
      ball([0.006, 0.443, -0.0645], [0.005, 0.0055, 0.002], 5, 3, { color: "#ffffff" }),
    ].map((g) => g.translate(x, 0, z));
  };
  return [
    on("body", [
      ...one(0.066),
      ...one(-0.066),
      // 2本を つなぐ 板
      ball([0, 0.452, z + 0.02], [0.075, 0.016, 0.024], 8, 3, { e: 0.5, color: steel }),
      ball([0, 0.37, z + 0.02], [0.075, 0.013, 0.024], 8, 3, { e: 0.5, color: steel }),
      ...shoulders(a, "#5b6472"),
    ]),
  ];
}

/** かめの こうら: ふくらんだ 丸い こうらに 六角の 板が 7まい。下から しっぽ。 */
function shell(a: PartArgs): Piece[] {
  const { color } = a;
  const c: P3 = [0, 0.43, rear(a, 0.43) - 0.022];
  const r: P3 = [0.142, 0.15, 0.086];
  const [gap, rim] = [tone(color, 0.62), "#f3dfae"];
  /** まるい 面の 点（まん中から ρ ラジアン）。x は 見る 人の 右。 */
  const dome = (x: number, y: number, lift: number) => {
    const rho = Math.hypot(x, y);
    const k = rho ? Math.sin(rho) / rho : 1;
    const q = new Vector3(-x * k, y * k, -Math.cos(rho));
    const n = new Vector3(q.x / r[0], q.y / r[1], q.z / r[2]).normalize();
    return new Vector3(c[0] + q.x * r[0], c[1] + q.y * r[1], c[2] + q.z * r[2]).addScaledVector(
      n,
      lift,
    );
  };
  const plate = (x0: number, y0: number, size: number, paint: string) => {
    const hex = (k: number, lift: number) =>
      Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * TAU;
        return dome(x0 + Math.sin(a) * size * k, y0 + Math.cos(a) * size * k, lift);
      });
    const rows = [hex(1, -0.002), hex(0.94, 0.007), hex(0.7, 0.0105), hex(0, 0.0125)];
    return grid((u, v) => rows[Math.round(v * 3)]![Math.round(u * 6) % 6]!.clone(), 0, 0, {
      loop: true,
      exact: true,
      flip: true,
      us: cuts(6),
      vs: cuts(3),
      color: paint,
    });
  };
  return [
    on("body", [
      ball(c, r, 14, 7, { color: gap }),
      plate(0, 0, 0.5, tone(color, 1.12)),
      ...Array.from({ length: 6 }, (_, i) => {
        const a = ((i + 0.5) / 6) * TAU;
        return plate(
          Math.sin(a) * 0.93,
          Math.cos(a) * 0.93,
          0.47,
          i % 2 ? color : tone(color, 1.05),
        );
      }),
      // ふち
      tube(
        (v) =>
          new Vector3(Math.cos(v * TAU) * 0.143, c[1] + Math.sin(v * TAU) * 0.151, c[2] - 0.008),
        () => [0.018, 0.0165],
        18,
        5,
        (p) => new Vector3(p.x, p.y - c[1], 0).normalize(),
        { color: rim },
      ),
      ear([0, 0.292, c[2] - 0.012], [0, 0.252, c[2] - 0.04], 0.015, "#a9cf8c"),
      ...shoulders(a, "#b98a55"),
    ]),
  ];
}

/** 背中の 物に、長い 髪が 当たらない ように する（髪は 背中と 袋の 間に 入る）。 */
const BACK = (low: number, high: number, half: number): HairClear => ({
  y: [low, high],
  out: 0.012,
  back: true,
  under: half,
});

/** かばん・せなかの 物（bagStyle）。clear = 長い 髪が よける 高さと 厚み（せなかの 物は 必ず 書く）。 */
export const BAGS: PartTable<BagStyle> = {
  backpack: { make: backpack, clear: BACK(0.31, 0.585, 0.125) },
  officePack: { make: officePack, clear: BACK(0.31, 0.585, 0.115) },
  laptopBag: { make: laptopBag, clear: BACK(0.3, 0.5, 0.14) },
  tote: { make: tote },
  pochette: { make: pochette },
  messenger: { make: messenger, clear: BACK(0.33, 0.54, 0.15) },
  waist: { make: waist },
  furoshiki: { make: furoshiki, clear: BACK(0.31, 0.56, 0.13) },
  guitar: { make: guitar, clear: BACK(0.3, 0.55, 0.13) },
  catBag: { make: catBag, clear: BACK(0.32, 0.58, 0.14) },
  bearBag: { make: bearBag, clear: BACK(0.3, 0.59, 0.11) },
  wings: { make: wings, clear: BACK(0.36, 0.58, 0.24) },
  butterflyWings: { make: butterflyWings, clear: BACK(0.3, 0.56, 0.24) },
  rocketPack: { make: rocketPack, clear: BACK(0.3, 0.57, 0.13) },
  shell: { make: shell, clear: BACK(0.3, 0.58, 0.15) },
};
