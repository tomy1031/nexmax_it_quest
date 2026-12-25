import type { BufferGeometry, Vector3 } from "three";
import type { TopMark } from "@/lib/store";
import { detailNow, sheet, type P2 } from "@/three/avatar/form";

/**
 * むねの しるし（topMark）。クリーム色の ふちが ついた ワッペン。形だけで 作る（絵を 読まない・描く 回数は ふえない）。
 * 紙の 大きさは だいたい ±0.5。at(x, y, 重ねる だんの 数) が 服の 上の 場所に する。
 */
type At = (x: number, y: number, layer?: number) => Vector3;

// ── 切り紙の 道具 ────────────────────────────────────

/** 点を ならべる 式 → 輪かく。 */
const outline = (n: number, f: (a: number) => P2): P2[] =>
  Array.from({ length: n }, (_, i) => f((i / n) * Math.PI * 2));
/** まる・だ円（turn = かたむき）。 */
const oval = (x: number, y: number, rx: number, ry: number, n = 16, turn = 0): P2[] =>
  outline(n, (a) => {
    const [u, v] = [Math.sin(a) * rx, Math.cos(a) * ry];
    return [
      x + u * Math.cos(turn) - v * Math.sin(turn),
      y + u * Math.sin(turn) + v * Math.cos(turn),
    ];
  });
/** 角を 丸める。 */
export const round = (points: P2[], r: number, n = 3): P2[] =>
  points.flatMap((p, i) => {
    const q = [points.at(i - 1)!, points[(i + 1) % points.length]!].map((o): P2 => {
      const d = Math.hypot(o[0] - p[0], o[1] - p[1]);
      const k = Math.min(0.48, r / d);
      return [p[0] + (o[0] - p[0]) * k, p[1] + (o[1] - p[1]) * k];
    }) as [P2, P2];
    return Array.from({ length: n + 1 }, (_, j): P2 => {
      const t = j / n;
      const mix = (k: 0 | 1) => q[0][k] * (1 - t) ** 2 + 2 * p[k] * t * (1 - t) + q[1][k] * t ** 2;
      return [mix(0), mix(1)];
    });
  });
/** 角の 丸い 四角（x・y = まん中）。 */
const box = (x: number, y: number, w: number, h: number, r: number): P2[] =>
  round(
    [
      [x - w / 2, y - h / 2],
      [x + w / 2, y - h / 2],
      [x + w / 2, y + h / 2],
      [x - w / 2, y + h / 2],
    ],
    r,
  );
/** 太さの ある 線（はしは 丸い）。 */
const line = (points: P2[], w: number): P2[] => {
  const n = points.length - 1;
  const dir = (i: number): P2 => {
    const [a, b] = [points[Math.max(0, i - 1)]!, points[Math.min(n, i + 1)]!];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
  };
  const side = (i: number, s: number): P2 => {
    const [dx, dy] = dir(i);
    return [points[i]![0] - dy * w * s, points[i]![1] + dx * w * s];
  };
  const cap = (i: number, s: number): P2[] =>
    [-45, 0, 45].map((deg) => {
      const [dx, dy] = dir(i);
      const a = (deg * Math.PI) / 180;
      const [c, k] = [Math.cos(a) * s * w, Math.sin(a) * s * w];
      return [points[i]![0] + dx * c + dy * k, points[i]![1] + dy * c - dx * k];
    });
  return [
    ...points.map((_, i) => side(i, 1)),
    ...cap(n, 1),
    ...points.map((_, i) => side(n - i, -1)),
    ...cap(0, -1),
  ];
};
const move = (p: P2[], x: number, y: number, turn = 0, k = 1): P2[] =>
  p.map(([u, v]) => [
    x + k * (u * Math.cos(turn) - v * Math.sin(turn)),
    y + k * (u * Math.sin(turn) + v * Math.cos(turn)),
  ]);
const flip = (p: P2[]): P2[] => p.map(([x, y]): P2 => [-x, y]).reverse();
/** 外へ d だけ 太らせる。 */
const grow = (p: P2[], d: number): P2[] => {
  const area = p.reduce((s, [x, y], i) => {
    const [u, v] = p[(i + 1) % p.length]!;
    return s + x * v - u * y;
  }, 0);
  const s = Math.sign(area) * d;
  return p.map((q, i) => {
    const [a, b] = [p.at(i - 1)!, p[(i + 1) % p.length]!];
    const n = (o: P2, r: P2): P2 => {
      const l = Math.hypot(r[0] - o[0], r[1] - o[1]) || 1;
      return [(r[1] - o[1]) / l, -(r[0] - o[0]) / l];
    };
    const [e, f] = [n(a, q), n(q, b)];
    const [mx, my] = [e[0] + f[0], e[1] + f[1]];
    const k = 2 / Math.max(0.9, mx * mx + my * my);
    return [q[0] + mx * k * s, q[1] + my * k * s];
  });
};

/** 切り紙 1まい: [形, 色, だん]。だんが 2より 下の 形には、クリーム色の ふちが つく（1.5 = 1 の 上に かさなる）。 */
type Cut = [P2[], string, number?];
const RIM = "#fffaf0";
const width = (p: P2[], k: 0 | 1) => {
  const list = p.map((q) => q[k]);
  return Math.max(...list) - Math.min(...list);
};
/** ほとんど まっすぐな 所の 点を はぶく（d = ずれて よい 長さ）。 */
function thin(p: P2[], d: number): P2[] {
  const keep = (a: number, b: number): number[] => {
    const [s, e] = [p[a]!, p[b % p.length]!];
    const l = Math.hypot(e[0] - s[0], e[1] - s[1]);
    let [far, at] = [d, -1];
    for (let i = a + 1; i < b; i += 1) {
      const [x, y] = [p[i]![0] - s[0], p[i]![1] - s[1]];
      const h = l ? Math.abs(x * (e[1] - s[1]) - y * (e[0] - s[0])) / l : Math.hypot(x, y);
      if (h > far) [far, at] = [h, i];
    }
    return at < 0 ? [a] : [...keep(a, at), ...keep(at, b)];
  };
  const half = p.length >> 1;
  const out = [...keep(0, half), ...keep(half, p.length)].map((i) => p[i]!);
  return out.length > 2 ? out : p;
}
const paste =
  (cuts: Cut[], rim = RIM) =>
  (at: At): BufferGeometry[] => {
    const far = detailNow() === "far";
    const put = (p: P2[], color: string, layer: number) =>
      sheet(thin(p, far ? 0.018 : 0.0025), (x, y) => at(x, y, layer), {
        color,
        split: width(p, 0) > (far ? 0.52 : 0.34) ? 1 : 0,
      });
    // 遠くの 人では、小さい かざり（目・ほっぺ）を はぶく
    const shown = far
      ? cuts.filter(([p, , l = 1]) => l < 2 || Math.max(width(p, 0), width(p, 1)) > 0.2)
      : cuts;
    return shown.flatMap(([p, color, layer = 1]) => [
      ...(layer < 2 ? [put(grow(p, 0.042), rim, 0)] : []),
      put(p, color, layer),
    ]);
  };
/** 小さい 顔: 点の 目・口・ほっぺ。 */
const smile = (y: number, wide: number, color: string, cheek?: string, l = 3): Cut[] => [
  [oval(-wide, y, 0.034, 0.042, 10), color, l],
  [oval(wide, y, 0.034, 0.042, 10), color, l],
  [
    line(
      [
        [-0.045, y - 0.05],
        [0, y - 0.078],
        [0.045, y - 0.05],
      ],
      0.013,
    ),
    color,
    l,
  ],
  ...(cheek
    ? ([
        [oval(-wide - 0.085, y - 0.055, 0.045, 0.03, 10), cheek, l],
        [oval(wide + 0.085, y - 0.055, 0.045, 0.03, 10), cheek, l],
      ] as Cut[])
    : []),
];
const both = (p: P2[], color: string, l?: number): Cut[] => [
  [p, color, l],
  [flip(p), color, l],
];

// ── 絵がら ──────────────────────────────────────────

const heart = paste([
  [
    outline(44, (a) => [
      0.0285 * 16 * Math.sin(a) ** 3,
      0.0285 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) +
        0.05,
    ]),
    "#f0586f",
  ],
  [oval(-0.23, 0.22, 0.085, 0.052, 10, 0.6), "#ffc9d0", 2],
  [oval(-0.325, 0.085, 0.028, 0.032, 8), "#ffc9d0", 2],
]);
const star = paste([
  [
    round(
      outline(10, () => [0, 0]).map((_, i): P2 => {
        const a = (i / 10) * Math.PI * 2;
        const r = i % 2 ? 0.27 : 0.5;
        return [Math.sin(a) * r, Math.cos(a) * r - 0.03];
      }),
      0.1,
      2,
    ),
    "#ffc53a",
  ],
  ...smile(0.03, 0.1, "#7a4a22", "#ff9d5c", 2),
]);
const petal: P2[] = round(
  [
    [0, 0.05],
    [0.17, 0.22],
    [0.155, 0.4],
    [0.06, 0.47],
    [0, 0.395],
    [-0.06, 0.47],
    [-0.155, 0.4],
    [-0.17, 0.22],
  ],
  0.06,
  1,
);
const five = Array.from({ length: 5 }, (_, i) => (i / 5) * Math.PI * 2);
const sakura = paste([
  ...five.map((a): Cut => [move(petal, 0, -0.02, a), "#ffb3c9"]),
  ...five.map((a): Cut => [move(oval(0, 0.16, 0.05, 0.1, 8), 0, -0.02, a), "#f77fa3", 2]),
  [oval(0, -0.02, 0.066, 0.066, 10), "#ffe27a", 3],
]);
const onigiri = paste(
  [
    [
      round(
        [
          [0, 0.56],
          [0.52, -0.42],
          [-0.52, -0.42],
        ],
        0.36,
        5,
      ),
      "#fffdf7",
    ],
    [box(0, -0.29, 0.34, 0.27, 0.05), "#34433c", 2],
    ...smile(0.02, 0.115, "#4a3b36", "#ffb3ae", 2),
  ],
  "#b9c7bb",
);
const cat = paste([
  ...both(
    round(
      [
        [0.08, 0.2],
        [0.36, 0.47],
        [0.43, 0.02],
      ],
      0.07,
      2,
    ),
    "#4b4656",
  ),
  [oval(0, -0.06, 0.45, 0.36, 24), "#4b4656"],
  ...both(
    round(
      [
        [0.2, 0.23],
        [0.33, 0.36],
        [0.365, 0.14],
      ],
      0.04,
      1,
    ),
    "#ff9fb0",
    2,
  ),
  ...both(oval(0.185, -0.02, 0.085, 0.1, 12), "#ffe07a", 2),
  ...both(oval(0.18, -0.02, 0.034, 0.078, 8), "#2b2733", 3),
  [oval(0, -0.13, 0.036, 0.025, 8), "#ff9fb0", 2],
  [
    line(
      [
        [-0.085, -0.185],
        [-0.04, -0.215],
        [0, -0.175],
        [0.04, -0.215],
        [0.085, -0.185],
      ],
      0.012,
    ),
    "#fff3e4",
    2,
  ],
  ...both(
    line(
      [
        [0.3, -0.15],
        [0.5, -0.12],
      ],
      0.012,
    ),
    "#fff3e4",
    2,
  ),
  ...both(
    line(
      [
        [0.3, -0.21],
        [0.48, -0.25],
      ],
      0.012,
    ),
    "#fff3e4",
    2,
  ),
]);
const shiba = paste([
  ...both(
    round(
      [
        [0.09, 0.22],
        [0.33, 0.49],
        [0.43, 0.06],
      ],
      0.08,
      2,
    ),
    "#ea9c4a",
  ),
  [
    outline(26, (a) => [Math.sin(a) * (0.44 - 0.02 * Math.cos(a)), Math.cos(a) * 0.37 - 0.05]),
    "#ea9c4a",
  ],
  ...both(
    round(
      [
        [0.2, 0.24],
        [0.315, 0.38],
        [0.355, 0.17],
      ],
      0.04,
      1,
    ),
    "#8a5230",
    2,
  ),
  // 白い ほっぺと 口の まわり
  [
    round(
      [
        [0, 0.03],
        [0.14, -0.05],
        [0.36, -0.02],
        [0.3, -0.27],
        [0.13, -0.385],
        [-0.13, -0.385],
        [-0.3, -0.27],
        [-0.36, -0.02],
        [-0.14, -0.05],
      ],
      0.1,
      2,
    ),
    "#fff6e6",
    2,
  ],
  ...both(oval(0.15, 0.165, 0.05, 0.032, 8), "#fff6e6", 2),
  ...both(oval(0.17, 0.05, 0.038, 0.046, 10), "#3a2a24", 3),
  [oval(0, -0.09, 0.062, 0.044, 10), "#3a2a24", 3],
  [
    line(
      [
        [-0.105, -0.17],
        [-0.055, -0.21],
        [0, -0.155],
        [0.055, -0.21],
        [0.105, -0.17],
      ],
      0.014,
    ),
    "#3a2a24",
    3,
  ],
  [oval(0, -0.255, 0.045, 0.052, 8), "#f27d86", 3],
]);
const wisp = (x: number): P2[] =>
  line(
    [0, 1, 2, 3, 4, 5].map((i): P2 => [x + Math.sin(i * 1.25) * 0.032, 0.2 + i * 0.05]),
    0.02,
  );
const coffee = paste([
  [
    line(
      outline(12, (a) => [0.31 + Math.sin(a) * 0.115, -0.1 + Math.cos(a) * 0.115]),
      0.036,
    ),
    "#3d8f8a",
  ],
  [oval(0, -0.42, 0.44, 0.065, 20), "#ffd9a0"],
  [
    round(
      [
        [-0.31, 0.1],
        [-0.29, -0.2],
        [-0.17, -0.39],
        [0.17, -0.39],
        [0.29, -0.2],
        [0.31, 0.1],
      ],
      0.1,
      2,
    ),
    "#4aa59f",
    1.5,
  ],
  [oval(0, 0.1, 0.31, 0.075, 20), "#f7fbf6", 2],
  [oval(0, 0.093, 0.26, 0.053, 18), "#7b4a2f", 3],
  [
    outline(18, (a) => [
      0.0085 * 16 * Math.sin(a) ** 3,
      0.0085 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) -
        0.16,
    ]),
    "#fff6e6",
    3,
  ],
  [wisp(-0.12), "#c79b7a"],
  [wisp(0.1), "#c79b7a"],
]);
const code = paste([
  [box(0, 0, 0.98, 0.78, 0.13), "#33416b"],
  [
    round(
      [
        [-0.49, 0.39],
        [-0.49, 0.22],
        [0.49, 0.22],
        [0.49, 0.39],
      ],
      0.13,
      2,
    ).map(([x, y]): P2 => [x, Math.max(y, 0.235)]),
    "#5f74ad",
    2,
  ],
  [oval(-0.37, 0.312, 0.032, 0.032, 8), "#ff8f87", 3],
  [oval(-0.27, 0.312, 0.032, 0.032, 8), "#ffd76a", 3],
  [oval(-0.17, 0.312, 0.032, 0.032, 8), "#86dba0", 3],
  ...[-1, 1].map((s): Cut => [
    line(
      [
        [s * 0.2, 0.09],
        [s * 0.355, -0.075],
        [s * 0.2, -0.24],
      ],
      0.036,
    ),
    "#86e0c8",
    2,
  ]),
  [
    line(
      [
        [-0.065, -0.25],
        [0.065, 0.1],
      ],
      0.036,
    ),
    "#ffd76a",
    2,
  ],
]);
const tilt = (p: P2[]) => move(p, 0, 0.01, -0.62);
const rocket = paste([
  [tilt(oval(0, -0.43, 0.09, 0.15, 12)), "#ff8a3c"],
  ...[-1, 1].map((s): Cut => [
    tilt(
      round(
        [
          [s * 0.12, -0.02],
          [s * 0.31, -0.2],
          [s * 0.29, -0.37],
          [s * 0.1, -0.26],
        ],
        0.06,
        2,
      ),
    ),
    "#e8504f",
  ]),
  [
    tilt([
      ...Array.from({ length: 9 }, (_, i): P2 => {
        const k = i / 8;
        return [0.2 * Math.cos((k * Math.PI) / 2) ** 0.72, -0.05 + 0.55 * k ** 1.15];
      }),
      ...Array.from({ length: 8 }, (_, i): P2 => {
        const k = 1 - (i + 1) / 8;
        return [-0.2 * Math.cos((k * Math.PI) / 2) ** 0.72, -0.05 + 0.55 * k ** 1.15];
      }),
      [-0.185, -0.2],
      [-0.12, -0.32],
      [0.12, -0.32],
      [0.185, -0.2],
    ]),
    "#e6edf7",
    1.5,
  ],
  [
    tilt([
      ...Array.from({ length: 6 }, (_, i): P2 => {
        const k = 0.52 + (i / 5) * 0.48;
        return [0.2 * Math.cos((k * Math.PI) / 2) ** 0.72, -0.05 + 0.55 * k ** 1.15];
      }),
      ...Array.from({ length: 5 }, (_, i): P2 => {
        const k = 1 - ((i + 1) / 5) * 0.48;
        return [-0.2 * Math.cos((k * Math.PI) / 2) ** 0.72, -0.05 + 0.55 * k ** 1.15];
      }),
    ]),
    "#e8504f",
    2,
  ],
  [tilt(oval(0, 0.03, 0.105, 0.105, 14)), "#5e6f92", 2],
  [tilt(oval(0, 0.03, 0.074, 0.074, 12)), "#8fd8f5", 3],
  [tilt(oval(0, -0.4, 0.048, 0.085, 10)), "#ffdf6a", 2],
  [oval(-0.34, 0.27, 0.036, 0.036, 8), "#ffc53a"],
  [oval(0.36, -0.2, 0.028, 0.028, 8), "#ffc53a"],
]);
const ridge = (y: number) => 0.075 + 0.43 * (Math.max(0, 0.34 - y) / 0.72) ** 1.45;
const slope = (y0: number, y1: number, n: number, s: number): P2[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const y = y0 + ((y1 - y0) * i) / n;
    return [s * ridge(y), y];
  });
const fuji = paste([
  [oval(0.17, 0.24, 0.23, 0.23, 22), "#f2574b"],
  [[...slope(-0.38, 0.34, 6, 1), ...slope(0.34, -0.38, 6, -1)], "#4f7fc0", 1.5],
  [
    [
      ...slope(0.06, 0.34, 3, 1),
      ...slope(0.34, 0.06, 3, -1),
      [-0.11, 0.1],
      [-0.06, 0.02],
      [0, 0.1],
      [0.065, 0.01],
      [0.115, 0.1],
    ],
    "#ffffff",
    2,
  ],
  [
    [
      ...[-0.5, -0.3, -0.1, 0.1, 0.3, 0.5].map((x, i): P2 => [x, -0.255 + (i % 2 ? 0.035 : -0.01)]),
      [0.47, -0.4],
      [-0.47, -0.4],
    ],
    "#bfe3ee",
    2,
  ],
]);
const train = paste([
  ...both(
    line(
      [
        [0.16, -0.34],
        [0.27, -0.46],
      ],
      0.026,
    ),
    "#6b625e",
  ),
  [box(0, 0.05, 0.72, 0.82, 0.19), "#4fb477", 1.5],
  [box(0, 0.14, 0.56, 0.32, 0.09), "#2f4660", 2],
  [
    round(
      [
        [-0.2, 0.28],
        [-0.06, 0.28],
        [-0.16, 0.0],
        [-0.26, 0.0],
        [-0.26, 0.2],
      ],
      0.04,
      1,
    ),
    "#86bcd8",
    3,
  ],
  [box(0, 0.385, 0.26, 0.075, 0.034), "#ffd76a", 2],
  [box(0, -0.115, 0.72, 0.085, 0.01), "#fff6e2", 2],
  ...both(oval(0.235, -0.235, 0.058, 0.058, 12), "#fff0a8", 2),
  [box(0, -0.285, 0.2, 0.05, 0.02), "#2f7a50", 2],
]);
const note = paste([
  [
    [
      [-0.21, 0.31],
      [0.34, 0.45],
      [0.34, 0.27],
      [-0.21, 0.13],
    ],
    "#5a72c9",
  ],
  [box(-0.175, 0.0, 0.07, 0.62, 0.02), "#5a72c9"],
  [box(0.305, 0.12, 0.07, 0.64, 0.02), "#5a72c9"],
  [oval(-0.265, -0.31, 0.145, 0.108, 16, 0.3), "#5a72c9"],
  [oval(0.215, -0.19, 0.145, 0.108, 16, 0.3), "#5a72c9"],
  [oval(-0.3, -0.275, 0.05, 0.028, 8, 0.5), "#b9c8f5", 2],
  [oval(0.18, -0.155, 0.05, 0.028, 8, 0.5), "#b9c8f5", 2],
]);
const game = paste([
  [
    round(
      [
        [-0.36, 0.25],
        [0.36, 0.25],
        [0.5, -0.02],
        [0.47, -0.34],
        [0.32, -0.33],
        [0.19, -0.14],
        [-0.19, -0.14],
        [-0.32, -0.33],
        [-0.47, -0.34],
        [-0.5, -0.02],
      ],
      0.12,
      2,
    ),
    "#8a7fd6",
  ],
  [box(-0.25, 0.06, 0.22, 0.075, 0.02), "#fff6e6", 2],
  [box(-0.25, 0.06, 0.075, 0.22, 0.02), "#fff6e6", 2],
  [oval(0.25, 0.135, 0.044, 0.044, 10), "#ffd76a", 2],
  [oval(0.25, -0.015, 0.044, 0.044, 10), "#7fe0c0", 2],
  [oval(0.175, 0.06, 0.044, 0.044, 10), "#8fd0ff", 2],
  [oval(0.325, 0.06, 0.044, 0.044, 10), "#ff8f9f", 2],
  [box(-0.055, 0.06, 0.06, 0.032, 0.015), "#5d53a8", 2],
  [box(0.055, 0.06, 0.06, 0.032, 0.015), "#5d53a8", 2],
]);
const sun = paste([
  ...Array.from({ length: 8 }, (_, i): Cut => [
    move(
      round(
        [
          [-0.095, 0.33],
          [0, 0.52],
          [0.095, 0.33],
        ],
        0.05,
        1,
      ),
      0,
      0,
      (i / 8) * Math.PI * 2,
    ),
    "#ff9d3d",
  ]),
  [oval(0, 0, 0.31, 0.31, 26), "#ffcb3f"],
  ...smile(0.045, 0.11, "#7a4a22", "#ff9660", 2),
]);
const lotusPetal = (long: number, wide: number): P2[] =>
  Array.from({ length: 12 }, (_, i) => {
    const k = i / 12;
    const s = k < 0.5 ? k * 2 : 2 - k * 2;
    const w = wide * Math.sin(Math.PI * s ** 0.8) ** 0.85;
    return [(k < 0.5 ? 1 : -1) * w, long * s];
  });
const lotus = paste([
  [oval(0, -0.33, 0.44, 0.095, 20), "#58a86e"],
  ...both(move(lotusPetal(0.56, 0.12), -0.04, -0.28, 1.12), "#f783ad"),
  ...both(move(lotusPetal(0.66, 0.145), -0.02, -0.29, 0.62), "#ff9fc2", 1.5),
  [move(lotusPetal(0.75, 0.165), 0, -0.3), "#ffbdd6", 2],
  ...both(move(lotusPetal(0.42, 0.115), 0.0, -0.31, 0.82), "#ffd3e3", 3),
  [move(lotusPetal(0.36, 0.115), 0, -0.32), "#ffe6ef", 4],
]);
const elephant = paste([
  [box(-0.3, -0.27, 0.15, 0.3, 0.06), "#7f9cc4"],
  [box(0.02, -0.27, 0.15, 0.3, 0.06), "#7f9cc4"],
  [oval(-0.14, -0.03, 0.33, 0.27, 24), "#8fadd6", 1.5],
  [oval(0.2, 0.12, 0.215, 0.22, 20), "#8fadd6", 1.5],
  // 上へ あげた はな
  [
    line(
      [
        [0.3, 0.05],
        [0.4, -0.06],
        [0.47, -0.02],
        [0.47, 0.12],
        [0.43, 0.24],
      ],
      0.056,
    ),
    "#8fadd6",
    1.5,
  ],
  [
    line(
      [
        [-0.44, 0.02],
        [-0.5, -0.08],
        [-0.49, -0.17],
      ],
      0.02,
    ),
    "#7f9cc4",
  ],
  [oval(0.05, 0.13, 0.155, 0.19, 18, 0.15), "#6f8cb8", 2],
  [oval(0.05, 0.12, 0.105, 0.135, 14, 0.15), "#ffb9c4", 3],
  [oval(0.275, 0.17, 0.028, 0.036, 8), "#33384d", 2],
  [oval(0.3, 0.075, 0.038, 0.026, 8), "#ff9fae", 2],
]);
const cloud = paste(
  [
    [oval(-0.27, -0.09, 0.2, 0.18, 18), "#ffffff"],
    [oval(0.28, -0.08, 0.19, 0.17, 18), "#ffffff"],
    [oval(-0.07, 0.09, 0.25, 0.25, 22), "#ffffff"],
    [oval(0.16, 0.05, 0.18, 0.18, 18), "#ffffff"],
    [box(0, -0.15, 0.72, 0.22, 0.1), "#ffffff"],
    ...smile(0.0, 0.11, "#4f7ea6", "#ffb9c4", 2),
  ],
  "#74b9e8",
);

export const MARKS: Partial<Record<TopMark, (at: At) => BufferGeometry[]>> = {
  heart,
  star,
  sakura,
  onigiri,
  cat,
  shiba,
  coffee,
  code,
  rocket,
  fuji,
  train,
  note,
  game,
  sun,
  lotus,
  elephant,
  cloud,
};
