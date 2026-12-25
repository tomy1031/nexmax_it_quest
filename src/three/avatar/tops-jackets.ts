import { MathUtils, type BufferGeometry } from "three";
import { sheet, tone, type P2, type P3, type Torso } from "@/three/avatar/form";
import { both, path2 } from "@/three/avatar/sew";
import {
  TAU,
  armSeat,
  arms,
  badge,
  band,
  bead,
  blouson,
  collar,
  crew,
  disk,
  facing,
  front,
  hemRoll,
  leaf,
  limb,
  line,
  loft,
  longSleeve,
  onArm,
  openLoft,
  over,
  patch,
  rear,
  ribCuff,
  ribHem,
  scoop,
  shirtCuff,
  sleeveEnd,
  small,
  stitch,
  surface,
  throat,
  trunk,
  wing,
  zipper,
  type CollarKey,
  type Seat,
} from "@/three/avatar/tops-kit";
import { clothOf } from "@/three/avatar/tops-fabric";
import { chest } from "@/three/avatar/tops-shirts";
import type { PartArgs, Piece } from "@/three/avatar/types";

const { smoothstep, lerp } = MathUtils;

/** 角の 丸い ほし（せなかの ワッペン）。 */
const STAR = Array.from({ length: 30 }, (_, i): P2 => {
  // 先は 3点で 丸め、間は まっすぐ
  const [k, j] = [Math.floor(i / 3), i % 3];
  const a = ((k + (j - 1) * (k % 2 ? 0.16 : 0.2)) / 10) * TAU;
  const r = (k % 2 ? 0.032 : 0.056) * (j === 1 ? 1 : k % 2 ? 1.06 : 0.9);
  return [Math.sin(a) * r, Math.cos(a) * r];
});

/** 中の シャツの えり（左右 1まいずつ・先の 丸い 形）。折り山と 外の ふち: [角度, 高さ, 浮き]。上着の えりより 上に のる。 */
const OPEN_TOP: P3[] = [
  [0.42, 0.645, 0.004],
  [0.45, 0.647, 0.004],
  [0.5, 0.649, 0.004],
  [0.6, 0.652, 0.005],
  [0.76, 0.656, 0.006],
  [1, 0.659, 0.006],
  [1.5, 0.661, 0.006],
  [2.2, 0.662, 0.006],
  [Math.PI, 0.662, 0.006],
];
const SHUT_TOP: P3[] = [
  [0.1, 0.641, 0.003],
  [0.14, 0.642, 0.003],
  [0.21, 0.643, 0.004],
  [0.33, 0.646, 0.004],
  [0.55, 0.651, 0.005],
  [0.9, 0.657, 0.006],
  ...OPEN_TOP.slice(6),
];
const OPEN: P3[] = [
  [0.36, 0.606, 0.016],
  [0.38, 0.592, 0.019],
  [0.47, 0.583, 0.021],
  [0.62, 0.588, 0.0215],
  [0.82, 0.604, 0.0215],
  [1.08, 0.618, 0.0185],
  [1.5, 0.627, 0.0162],
  [2.2, 0.631, 0.0155],
  [Math.PI, 0.633, 0.0155],
];
/** tuck: 前の 先だけ 上着の えりの 上に のり、横と 後ろは 上着の えりの 中に 立つ。 */
const TUCK: P3[] = [
  [0.35, 0.611, 0.018],
  [0.36, 0.6, 0.022],
  [0.43, 0.5935, 0.0245],
  [0.55, 0.6, 0.0245],
  [0.7, 0.618, 0.0205],
  [0.92, 0.638, 0.015],
  [1.3, 0.651, 0.0105],
  [2.1, 0.657, 0.0095],
  [Math.PI, 0.658, 0.0095],
];
const SHUT: P3[] = [
  [0.16, 0.612, 0.012],
  [0.2, 0.6, 0.015],
  [0.31, 0.592, 0.0175],
  [0.48, 0.591, 0.019],
  [0.72, 0.602, 0.019],
  [1.05, 0.618, 0.0175],
  [1.5, 0.627, 0.0155],
  [2.2, 0.632, 0.0145],
  [Math.PI, 0.634, 0.015],
];

/** 上着の 中の 白い シャツ（V の 中だけ）と 小さい えり。open = 首の ボタンを はずした 形。 */
export function innerShirt(
  t: Torso,
  white: string,
  skin: string,
  low: number,
  open = true,
  tuck = false,
) {
  const at = front(t);
  return [
    throat(t, skin),
    leaf(
      at,
      (v) => [-(0.012 + 0.05 * v), low + (0.632 - low) * v],
      (v) => [0.012 + 0.05 * v, low + (0.632 - low) * v],
      tone(white, 0.95),
      4,
      { fat: 0.002 },
    ),
    ...(open
      ? [
          leaf(
            at,
            (v) => [-(0.001 + 0.033 * v), 0.592 + 0.052 * v],
            (v) => [0.001 + 0.033 * v, 0.592 + 0.052 * v],
            skin,
            3,
            { fat: 0.0035 },
          ),
        ]
      : []),
    // 上着の えりとの あいだに はだが 見えない ように する
    ...(tuck
      ? [
          loft(
            t,
            [
              [0.6, 0.003, tone(white, 0.86)],
              [0.652, 0.004, white],
            ],
            white,
            12,
            { from: 0.62, to: TAU - 0.62 },
          ),
        ]
      : []),
    ...collar(t, wing(open ? OPEN_TOP : SHUT_TOP, tuck ? TUCK : open ? OPEN : SHUT), white, {
      fat: 0.0055,
    }),
  ];
}

/** ジャケットの 上の えり（先と 外の ふちが 丸い。かたの 手前で とじる）。 */
const JACKET: CollarKey[] = wing(
  [
    [0.6, 0.603, 0.011],
    [0.62, 0.606, 0.012],
    [0.67, 0.611, 0.012],
    [0.78, 0.621, 0.012],
    [0.98, 0.632, 0.012],
    [1.4, 0.643, 0.0115],
    [2.1, 0.65, 0.0115],
    [2.6, 0.652, 0.0115],
    [Math.PI, 0.652, 0.0115],
  ],
  [
    [0.7, 0.588, 0.0125],
    [0.73, 0.5805, 0.013],
    [0.81, 0.577, 0.0135],
    [0.93, 0.584, 0.014],
    [1.08, 0.6, 0.0135],
    [1.5, 0.615, 0.0115],
    [2.05, 0.619, 0.0115],
    [2.6, 0.618, 0.0115],
    [Math.PI, 0.617, 0.0115],
  ],
);

/** ジャケット: うねの ある 布（コーデュロイ）・太い 丸えり・大きい ポケット・ひじの 当て布。 */
export function jacket(a: PartArgs): Piece[] {
  const { t, color, skin, shirt } = a;
  const cloth = clothOf(a, { weave: "cord", tile: 0.9 });
  const horn = "#7a4a2c";
  const at: Seat = over(front(t), 0.0085);
  const vee = 0.462;
  const hem = (x: number) => 0.262 + 0.014 * facing(x, 0.5);
  const fold = path2([
    [-0.006, vee],
    [0.017, 0.52],
    [0.034, 0.572],
    [0.041, 0.606],
  ]);
  const edge = path2([
    [0.002, vee - 0.008],
    [0.052, 0.507],
    [0.078, 0.548],
    [0.082, 0.58],
  ]);
  const lapel = () =>
    leaf(at, fold, edge, tone(color, 1.06), 6, { fat: 0.0095, fold: true, cap: true });
  const body = openLoft(
    t,
    [...hemRoll(hem, 0.007, 0.006, cloth.c), ...chest(0.262, 0.636, 0.0065, 0.004)],
    (y) => (y < vee ? -0.012 : fold(Math.min(1, (y - vee) / 0.144))[0]),
    (y) => (y < vee ? -0.006 : fold(Math.min(1, (y - vee) / 0.144))[0]),
    cloth.c,
    22,
    { over: 0.004 },
  );
  return [
    ...trunk(
      cloth,
      [
        body,
        ...both(() =>
          patch(at, [0.085, 0.332], [0.034, 0.036], cloth.c, {
            fat: 0.0075,
            bend: (x, y) => [x * (1 - 0.06 * y), y],
          }),
        ),
      ],
      [
        ...innerShirt(t, a.color2 ?? shirt, skin, vee - 0.01, true, true),
        ...both(lapel),
        ...collar(t, JACKET, tone(color, 1.06), { fat: 0.0085 }),
        disk(over(at, 0.004), [0.004, vee - 0.022], 0.0115, horn),
        disk(over(at, 0.003), [0.004, vee - 0.088], 0.0115, horn),
        ...both(() =>
          patch(at, [0.085, 0.362], [0.037, 0.0105], tone(color, 1.06), { fat: 0.0105, corner: 3 }),
        ),
      ],
    ),
    ...arms(
      cloth,
      skin,
      () => [limb([...longSleeve(0.003), ...sleeveEnd(0.965, 0.002, 0.004, cloth.c)], cloth.c, 9)],
      () => [
        shirtCuff(a.color2 ?? shirt),
        // ひじの 当て布
        patch((x, y, l) => onArm(2.75 + x, -y, 0.004 + l), [0, -0.55], [0.62, 0.115], horn, {
          fat: 0.0055,
          corner: 2.6,
          cols: 12,
        }),
      ],
    ),
  ];
}

/** 上着の 中の 白い Tシャツ（前だけ）。 */
export function innerTee(
  t: Torso,
  white: string,
  skin: string,
  half = 0.8,
  hem = 0.262,
): BufferGeometry[] {
  const neck = scoop(0.641, 0.016);
  return [
    throat(t, skin),
    crew(t, neck, tone(white, 0.97), 0.0072, 13),
    loft(
      t,
      [
        [hem + 0.008, -0.004, tone(white, 0.7)],
        [hem, 0.002, tone(white, 0.92)],
        [Math.max(0.34, hem + 0.02), 0.004, white],
        [0.52, 0.003, white],
        [0.6, 0.003, white],
        [neck, 0.0015, white],
      ],
      white,
      8,
      { from: -half, to: half },
    ),
  ];
}

/** デニムジャケット: 金の ぬい目・とがった ふたの ポケット・こしの 帯。前を 少し 開ける。 */
export function denim(a: PartArgs): Piece[] {
  const { t, color, skin, shirt } = a;
  const gold = a.color2 ?? "#e0a55a";
  const cloth = clothOf(a, { weave: "denim" });
  const lit = tone(color, 1.09);
  const body = blouson(0.306, 0.638, 0.007, 0.0045);
  const at = over(front(t), (y) => surface(body)(y) + 0.0015);
  const vee = 0.53;
  const open = path2([
    [0, vee],
    [0.02, 0.572],
    [0.036, 0.606],
    [0.042, 0.636],
  ]);
  const x = (y: number) => (y < vee ? -0.013 : open(Math.min(1, (y - vee) / (0.636 - vee)))[0]);
  const yoke =
    (l: number) =>
    (v: number): P2 => [lerp(0.03, 0.118, v), l - 0.004 * v];
  return [
    ...trunk(
      cloth,
      [
        openLoft(t, body, x, x, cloth.c, 22, { over: 0.003 }),
        ...collar(
          t,
          [
            [0, [0.42, 0.628, 0.011], [0.44, 0.59, 0.015]],
            [0.13, [0.6, 0.636, 0.011], [0.86, 0.58, 0.015]],
            [0.36, [1.1, 0.648, 0.011], [1.25, 0.613, 0.015]],
            [0.68, [2.1, 0.656, 0.011], [2.1, 0.618, 0.015]],
            [1, [Math.PI, 0.657, 0.011], [Math.PI, 0.62, 0.015]],
          ],
          tone(cloth.c, 1.05),
          { fat: 0.0075 },
        ),
      ],
      [
        ...innerTee(t, shirt, skin, 0.5, 0.5),
        // こしの 帯
        ribHem(t, 0.27, 0.306, lit, 0.0055),
        ...stitch(over(front(t), 0.0125), line([-0.13, 0.279], [0.13, 0.279]), 17, gold),
        // 前あわせ
        band(over(at, 0.002), line([0, 0.3], [0, vee + 0.004]), 0.0135, lit, 7, { fat: 0.005 }),
        ...stitch(over(at, 0.0075), line([0.0098, 0.31], [0.0098, vee]), 12, gold),
        ...[0.51, 0.455, 0.4, 0.345, 0.288].map((y) =>
          bead(over(at, 0.004), [0, y], 0.0072, "#dba852", 0.0048),
        ),
        // ポケットの ふたと、下へ すぼまる ぬい目
        ...both(() =>
          patch(at, [0.072, 0.482], [0.028, 0.017], lit, {
            fat: 0.0075,
            corner: 6,
            bend: (u, v): P2 => [u, v < 0 ? v * (1.25 - 0.62 * Math.abs(u)) : v],
          }),
        ),
        ...both(() => bead(over(at, 0.005), [0.072, 0.473], 0.0058, "#dba852", 0.0045)),
        ...[1, -1].flatMap((s) => [
          ...stitch(at, (v) => [s * lerp(0.05, 0.036, v), lerp(0.462, 0.312, v)], 9, gold),
          ...stitch(at, (v) => [s * lerp(0.094, 0.074, v), lerp(0.462, 0.312, v)], 9, gold),
          ...stitch(over(at, 0.0008), (v) => [s * yoke(0.518)(v)[0], yoke(0.518)(v)[1]], 7, gold),
        ]),
        ...stitch(over(rear(t), 0.0095), line([-0.115, 0.52], [0.115, 0.52]), 15, gold),
        ...[1, -1].flatMap((s) =>
          stitch(over(rear(t), 0.0095), line([s * 0.05, 0.512], [s * 0.036, 0.312]), 12, gold),
        ),
      ],
    ),
    ...arms(
      cloth,
      skin,
      () => [limb([...longSleeve(0.004), [0.86, 0.006], [0.9, 0.001]], cloth.c)],
      () => [
        limb(
          [
            [0.862, 0.001, tone(lit, 0.62)],
            [0.87, 0.0085, lit],
            [0.985, 0.008, lit],
            [1.005, 0.003, tone(lit, 0.84)],
            [0.97, -0.007, tone(lit, 0.55)],
          ],
          lit,
        ),
        ...stitch(armSeat(0.0068), line([-0.6, -0.885], [3.6, -0.885]), 10, gold, { sx: 0.045 }),
        ...small(() => [bead(armSeat(0.007), [0.7, -0.935], 0.006, "#dba852")]),
      ],
    ),
  ];
}

/** ブルゾン: 風で ふくらんだ 形・太い リブ・えりから のぞく 明るい うら布。 */
export function bomber(a: PartArgs): Piece[] {
  const { t, color, skin, shirt } = a;
  const pop = a.color2 ?? "#e08a4a";
  const deep = tone(color, 0.82);
  const cloth = clothOf(a, {
    weave: "plain",
    gloss: 0.32,
    rib: [0.24, 0.302, -9, -9],
    ribArm: 0.885,
  });
  const at = over(front(t), 0.011);
  const vee = 0.545;
  const open = path2([
    [0.002, vee],
    [0.02, 0.585],
    [0.036, 0.625],
  ]);
  const x = (y: number) => (y < vee ? 0.0015 : open(Math.min(1, (y - vee) / (0.625 - vee)))[0]);
  return [
    ...trunk(
      cloth,
      [
        openLoft(
          t,
          [
            [0.3, 0.002],
            [0.312, 0.017],
            [0.35, 0.021],
            [0.42, 0.014],
            [0.5, 0.0095],
            [0.565, 0.0105],
            [0.606, 0.0125],
            [0.628, 0.007],
          ],
          x,
          x,
          cloth.c,
          22,
          { fat: 0.004 },
        ),
        ribHem(t, 0.262, 0.302, deep, 0.003),
      ],
      [
        ...innerTee(t, shirt, skin, 0.5, 0.5),
        // 開いた 前から 見える うら布
        ...both(() =>
          leaf(
            over(at, -0.002),
            open,
            (v) => [
              open(v)[0] + 0.02 * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.08)),
              open(v)[1] - 0.004,
            ],
            pop,
            4,
            {
              fat: 0.007,
              fold: true,
            },
          ),
        ),
        ...zipper(over(front(t), 0.013), 0.268, vee, deep, pop),
        // 立った リブの えり
        loft(
          t,
          [
            [0.612, 0.009, tone(deep, 0.66)],
            [0.616, 0.018, deep],
            [0.636, 0.0185, tone(deep, 1.08)],
            [0.654, 0.0155, deep],
            [0.66, 0.007, tone(deep, 0.86)],
            [0.646, 0.001, tone(deep, 0.6)],
          ],
          deep,
          18,
          { from: 0.56, to: TAU - 0.56 },
        ),
        // ななめの ポケット
        ...both(() =>
          band(
            over(front(t), 0.0165),
            line([0.112, 0.352], [0.076, 0.402]),
            0.0072,
            tone(color, 1.12),
            3,
            { fat: 0.005, ends: true },
          ),
        ),
      ],
    ),
    ...arms(
      cloth,
      skin,
      () => [
        limb(
          [
            [0, 0],
            [0.03, -0.002],
            [0.1, 0.004],
            [0.22, 0.0085],
            [0.4, 0.008],
            [0.52, 0.0075],
            [0.62, 0.0125],
            [0.7, 0.0085],
            [0.82, 0.014],
            [0.875, 0.01],
            [0.9, -0.001],
          ],
          cloth.c,
          10,
        ),
        ribCuff(deep, 0.007),
      ],
      (s) =>
        s === 1
          ? small(() => [
              patch(armSeat(0.0075), [1.45, -0.38], [0.42, 0.085], tone(color, 1.1), {
                fat: 0.0045,
                cols: 12,
              }),
              band(armSeat(0.012), line([1.62, -0.31], [1.62, -0.44]), 0.09, pop, 2, {
                kind: "flat",
                fat: 0.002,
                sx: 1,
              }),
            ])
          : [],
    ),
  ];
}

/** スタジャン: 毛の 胴と つやの ある 明るい そで・2本線の リブ・せなかに 大きい しるし。 */
export function varsity(a: PartArgs): Piece[] {
  const { t, color, skin, shirt } = a;
  const pale = a.color2 ?? "#fff3df";
  const cloth = clothOf(a, {
    weave: "wool",
    rib: [0.24, 0.306, 0.61, 0.7],
    lines: { c: pale, body: [0.277, 0.292] },
  });
  const leather = clothOf(
    a,
    { weave: "plain", gloss: 0.35, ribArm: 0.885, lines: { c: pale, arm: [0.93, 0.975] } },
    pale,
    color,
  );
  const at = over(front(t), 0.0085);
  const x = (y: number) => -0.006 + 0.036 * smoothstep(y, 0.58, 0.64);
  return [
    ...trunk(
      cloth,
      [
        openLoft(t, blouson(0.306, 0.636, 0.0065, 0.009), x, x, cloth.c, 22, {
          fat: 0.004,
          over: 0.0025,
        }),
        ribHem(t, 0.262, 0.306, cloth.c, 0.003),
        // えりの リブ
        loft(
          t,
          [
            [0.612, 0.006, tone(cloth.c, 0.66)],
            [0.616, 0.0145, cloth.c],
            [0.636, 0.0155, cloth.c],
            [0.65, 0.012, cloth.c],
            [0.654, 0.004, tone(cloth.c, 0.8)],
            [0.64, -0.002, tone(cloth.c, 0.6)],
          ],
          cloth.c,
          18,
          { from: 0.36, to: TAU - 0.36 },
        ),
      ],
      [
        ...innerTee(t, shirt, skin, 0.42, 0.55),
        ...small(() => [
          loft(
            t,
            [
              [0.6285, 0.012, pale],
              [0.629, 0.0172, pale],
              [0.6365, 0.0172, pale],
              [0.637, 0.012, pale],
            ],
            pale,
            16,
            { from: 0.38, to: TAU - 0.38 },
          ),
        ]),
        ...[0.58, 0.52, 0.46, 0.4, 0.34].map((y) => bead(at, [0.0065, y], 0.0084, pale, 0.0078)),
        // ポケットの 口
        ...both(() =>
          band(at, line([0.108, 0.345], [0.078, 0.4]), 0.0078, pale, 3, {
            fat: 0.0062,
            ends: true,
          }),
        ),
        // せなかの しるし（選んで いなければ 大きい ほし）
        ...(a.mark === "none"
          ? [
              sheet(STAR, (px, py) => over(rear(t), 0.009)(px, py + 0.475, 0.003), {
                color: pale,
                split: 1,
              }),
            ]
          : badge(a, over(rear(t), 0.0095), [0, 0.475], 0.115)),
      ],
    ),
    ...arms(leather, skin, () => [
      limb([...longSleeve(0.0055), [0.86, 0.0085], [0.895, -0.001]], leather.c),
      ribCuff(color, 0.007),
    ]),
  ];
}

/** ジャージ: 立った えり・うでの 2本線・むねの ななめの 切りかえ。 */
export function trackJacket(a: PartArgs): Piece[] {
  const { t, color, skin } = a;
  const white = a.color2 ?? "#fff8ec";
  const deep = tone(color, 0.8);
  const cloth = clothOf(a, {
    weave: "plain",
    gloss: 0.26,
    rib: [0.24, 0.296, -9, -9],
    ribArm: 0.89,
  });
  // 肩の 切りかえ: むねの まん中へ 下がる 線
  const seam = (x: number) => 0.52 - 0.035 * facing(x, 1.3) - 0.02 * facing(x - Math.PI, 1.2);
  const cut = (d: number) => (x: number) => seam(x) + d;
  const zip = over(
    front(t),
    surface([
      [0.262, 0.0065],
      [0.292, 0.0065],
      [0.306, 0.012],
      [0.341, 0.0135],
      [0.4, 0.0085],
      [0.48, 0.0055],
      [0.6, 0.0095],
      [0.614, 0.0145],
      [0.65, 0.016],
    ]),
  );
  return [
    ...trunk(
      cloth,
      [
        loft(
          t,
          [
            ...blouson(0.296, 0.64, 0.0045, 0.009).slice(0, 4),
            [seam, 0.0045],
            [seam, 0.0045, tone(cloth.c, 0.8)],
            [0.565, 0.0065, tone(cloth.c, 0.8)],
            [0.604, 0.009, tone(cloth.c, 0.8)],
            [0.64, 0.003, tone(cloth.c, 0.8)],
          ],
          cloth.c,
          24,
        ),
        ribHem(t, 0.262, 0.296, tone(cloth.c, 0.86), 0.001),
      ],
      [
        throat(t, skin),
        ...[0, 0.014].map((d) =>
          loft(
            t,
            [
              [cut(d - 0.0035), 0.0035, tone(white, 0.8)],
              [cut(d - 0.003), 0.0078, white],
              [cut(d + 0.003), 0.0078, white],
              [cut(d + 0.0035), 0.0035, tone(white, 0.8)],
            ],
            white,
            24,
          ),
        ),
        // 立った えり
        loft(
          t,
          [
            [0.608, 0.004, tone(color, 0.62)],
            [0.613, 0.0125, color],
            [0.642, 0.0145, color],
            [0.657, 0.0145, tone(color, 1.05)],
            [0.664, 0.01, tone(white, 0.98)],
            [0.66, 0.003, white],
            [0.63, -0.002, tone(white, 0.7)],
          ],
          color,
          20,
          { from: 0.13, to: TAU - 0.13 },
        ),
        leaf(
          over(front(t), 0.001),
          line([-0.016, 0.598], [-0.014, 0.65]),
          line([0.016, 0.598], [0.014, 0.65]),
          tone(white, 0.72),
          2,
          { fat: 0.002 },
        ),
        ...zipper(zip, 0.266, 0.628, deep, white),
        ...both(() =>
          band(over(front(t), 0.0115), line([0.104, 0.338], [0.08, 0.39]), 0.0042, white, 3, {
            fat: 0.004,
            ends: true,
          }),
        ),
      ],
    ),
    ...arms(
      cloth,
      skin,
      () => [
        limb([...longSleeve(0.005), [0.86, 0.007], [0.895, -0.001]], cloth.c),
        ribCuff(tone(cloth.c, 0.86), 0.006),
      ],
      () => [
        // うでの 外がわの 2本線
        ...[1.3, 1.78].map((x) =>
          band(armSeat(0.0048), line([x, -0.12], [x, -0.875]), 0.11, white, 6, {
            fat: 0.0035,
            kind: "flat",
          }),
        ),
      ],
    ),
  ];
}
