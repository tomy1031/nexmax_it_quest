import { Color, MathUtils } from "three";
import { ball, detailNow, tone, type P2 } from "@/three/avatar/form";
import { both, path2 } from "@/three/avatar/sew";
import {
  TAU,
  armSeat,
  arms,
  band,
  bead,
  collar,
  disk,
  facing,
  front,
  hemRoll,
  hood,
  leaf,
  limb,
  line,
  loft,
  longSleeve,
  openLoft,
  over,
  panel,
  patch,
  rear,
  ribCuff,
  shoulder,
  small,
  stitch,
  surface,
  throat,
  trunk,
  trunkLong,
  wing,
  zipper,
  type CollarKey,
  type Ring,
  type Seat,
} from "@/three/avatar/tops-kit";
import { clothOf } from "@/three/avatar/tops-fabric";
import type { PartArgs, Piece } from "@/three/avatar/types";

const { smoothstep, lerp } = MathUtils;

/** ダウンジャケット: 空気の 入った まるい 段・ふくらんだ えり。うらと ファスナーは 2つ目の 色。 */
export function puffer(a: PartArgs): Piece[] {
  const { t, skin } = a;
  const dark = a.color2 ?? "#4a4f63";
  const cloth = clothOf(a, { weave: "plain", gloss: 0.42 });
  const c = cloth.c;
  const groove = tone(c, 0.7);
  /** 段: ys の 間が 1つずつ ふくらむ。 */
  const tiers = (ys: number[], lift: (y: number) => number, fat: number): Ring[] =>
    ys.slice(0, -1).flatMap((y, i): Ring[] => {
      const h = ys[i + 1]! - y;
      return [
        [y, lift(y), groove],
        [y + h * 0.2, lift(y) + fat * 0.82, c],
        [y + h * 0.55, lift(y) + fat * 1.05, tone(c, 1.03)],
        [y + h * 0.86, lift(y) + fat * 0.72, c],
      ];
    });
  const rows = tiers([0.266, 0.336, 0.406, 0.474, 0.54, 0.602], () => 0.005, 0.0155);
  const body: Ring[] = [
    [0.284, -0.008, tone(c, 0.5)],
    ...rows,
    [0.602, 0.008, groove],
    [0.622, 0.009, c],
  ];
  const neck: Ring[] = [
    [0.604, 0.009, groove],
    [0.612, 0.023, c],
    [0.628, 0.0245, tone(c, 1.04)],
    [0.638, 0.018, groove],
    [0.648, 0.0255, tone(c, 1.04)],
    [0.662, 0.0235, c],
    [0.668, 0.014, tone(c, 0.9)],
  ];
  const zip = over(
    front(t),
    (y) =>
      0.0115 +
      0.009 * smoothstep(y, 0.268, 0.285) +
      0.0025 * smoothstep(y, 0.6, 0.62) -
      0.006 * smoothstep(y, 0.64, 0.66),
  );
  return [
    ...trunk(
      cloth,
      [
        loft(t, body, c, 22),
        // ふくらんだ えり（2だん）
        loft(t, neck, c, 18, { from: 0.1, to: TAU - 0.1 }),
      ],
      [
        throat(t, skin),
        // えりの うら
        loft(
          t,
          [
            [0.62, -0.002, tone(dark, 0.7)],
            [0.652, 0.007, dark],
            [0.668, 0.0145, dark],
          ],
          dark,
          16,
          { flip: true },
        ),
        band(over(front(t), 0.006), line([0, 0.612], [0, 0.664]), 0.0135, dark, 4, { fat: 0.0095 }),
        ...zipper(zip, 0.272, 0.658, dark, "#f6f1e4"),
        ...both(() =>
          band(over(front(t), 0.0185), line([0.112, 0.35], [0.078, 0.392]), 0.0058, dark, 3, {
            fat: 0.0045,
            ends: true,
          }),
        ),
      ],
    ),
    ...arms(
      cloth,
      skin,
      () => [
        limb(
          [
            [0, 0, c],
            [0.03, 0.001, c],
            [0.1, 0.0095, c],
            [0.2, 0.0115, c],
            ...[0.3, 0.49, 0.68].flatMap((s): Ring[] => [
              [s, 0.0025, groove],
              [s + 0.045, 0.0135, c],
              [s + 0.14, 0.0135, c],
            ]),
            [0.87, 0.002, groove],
          ],
          c,
          10,
        ),
      ],
      () => [ribCuff(dark, 0.006)],
    ),
  ];
}

/** コートの 胴の 輪（下 → 上）。hem = すその 高さ・wide = すその 広がり・waist = こしの 浮き・up = 上の 浮き。 */
const coat = (
  hem: Ring[0],
  y: number,
  wide: number,
  waist: number,
  up: number,
  c: string,
  top = 0.636,
): Ring[] => [
  ...hemRoll(hem, wide, 0.006, c),
  [lerp(y, 0.35, 0.5), lerp(wide, waist, 0.5)],
  [0.348, waist],
  [0.43, lerp(waist, up, 0.7)],
  [0.525, up + 0.0005],
  [0.605, up + 0.004],
  [top, up - 0.001],
];
/** 大きい えり: 外の ふちは 肩の 線の 手前で 丸く とじる。 */
const COLLAR: CollarKey[] = wing(
  [
    [0.52, 0.622, 0.015],
    [0.54, 0.624, 0.015],
    [0.6, 0.628, 0.015],
    [0.74, 0.635, 0.0145],
    [1, 0.643, 0.014],
    [1.5, 0.65, 0.014],
    [2.1, 0.655, 0.014],
    [2.6, 0.657, 0.014],
    [Math.PI, 0.657, 0.014],
  ],
  [
    [0.6, 0.594, 0.0175],
    [0.62, 0.582, 0.0185],
    [0.69, 0.5755, 0.0195],
    [0.82, 0.58, 0.02],
    [1.02, 0.598, 0.0195],
    [1.5, 0.614, 0.019],
    [2.05, 0.615, 0.019],
    [2.6, 0.613, 0.0185],
    [Math.PI, 0.612, 0.018],
  ],
);
/** コートの 中の シャツの 小さい えり: V の 中に おさまり、横と 後ろは コートの えりの 中に 立つ。 */
const INNER: CollarKey[] = wing(
  [
    [0.07, 0.641, 0.004],
    [0.1, 0.642, 0.004],
    [0.16, 0.644, 0.004],
    [0.26, 0.647, 0.005],
    [0.42, 0.651, 0.006],
    [0.7, 0.657, 0.006],
    [1.3, 0.662, 0.007],
    [2.1, 0.664, 0.007],
    [Math.PI, 0.664, 0.007],
  ],
  [
    [0.1, 0.622, 0.008],
    [0.12, 0.611, 0.0095],
    [0.18, 0.604, 0.0105],
    [0.28, 0.606, 0.011],
    [0.4, 0.62, 0.0105],
    [0.6, 0.638, 0.0095],
    [1.15, 0.654, 0.009],
    [2.1, 0.66, 0.009],
    [Math.PI, 0.66, 0.009],
  ],
);
/** 大きい ポケットの ふくろと ふた。 */
const pouch = (at: Seat, x: number, y: number, w: number, h: number, c: string) =>
  patch(at, [x, y], [w, h], c, {
    fat: 0.007,
    cols: 11,
    bend: (u, v): P2 => [u * (1 - 0.05 * v), v],
  });
const lid = (at: Seat, x: number, y: number, w: number, h: number, c: string) =>
  patch(over(at, 0.003), [x, y + h * 0.88], [w * 1.09, h * 0.39], c, {
    fat: 0.008,
    corner: 2.8,
    cols: 11,
  });

/** トレンチコート: 大きい えり・ボタン 2列・こしの ベルト・肩の かけ布。 */
export function trench(a: PartArgs): Piece[] {
  const { t, color, skin, shirt } = a;
  const brown = a.color2 ?? "#8a6440";
  const cloth = clothOf(a, { weave: "jersey" });
  const lit = tone(color, 1.05);
  const hem = 0.186;
  const rings = coat(hem, hem, 0.036, 0.008, 0.0085, cloth.c);
  const lift = surface(rings);
  const at: Seat = over(front(t), (y) => lift(y) + 0.0045);
  const vee = 0.515;
  const fold = path2([
    [-0.012, vee],
    [0.014, 0.56],
    [0.034, 0.598],
    [0.045, 0.63],
  ]);
  const edge = path2([
    [0.01, vee - 0.012],
    [0.058, 0.527],
    [0.081, 0.552],
    [0.0775, 0.58],
  ]);
  const x = (y: number) => (y < vee ? -0.034 : lerp(-0.034, 0.05, smoothstep(y, vee, 0.6)));
  return [
    ...trunkLong(
      t,
      cloth,
      [
        openLoft(t, rings, x, x, cloth.c, 23, { over: 0.0035 }),
        // 背中と 肩の かけ布
        panel(
          t,
          [
            [(p) => 0.508 - 0.012 * facing(p - Math.PI, 0.9), 0.004, tone(cloth.c, 0.6)],
            [(p) => 0.51 - 0.012 * facing(p - Math.PI, 0.9), 0.016, cloth.c],
            [0.56, 0.0175, cloth.c],
            [0.61, 0.0165, cloth.c],
          ],
          () => 1.18,
          cloth.c,
          12,
          { mid: Math.PI },
        ),
      ],
      [
        throat(t, skin),
        leaf(
          over(front(t), 0.004),
          (v) => [-0.05 * v - 0.004, lerp(0.505, 0.63, v)],
          (v) => [0.05 * v + 0.004, lerp(0.505, 0.63, v)],
          tone(shirt, 0.95),
          3,
          { fat: 0.002 },
        ),
        // コートの えりとの あいだに はだが 見えない ように する
        loft(
          t,
          [
            [0.6, 0.003, tone(shirt, 0.86)],
            [0.655, 0.004, shirt],
          ],
          shirt,
          12,
          { from: 0.4, to: TAU - 0.4 },
        ),
        ...small(() => collar(t, INNER, shirt, { fat: 0.0045 })),
        ...both(() => leaf(at, fold, edge, lit, 5, { fat: 0.0095, fold: true, cap: true })),
        ...collar(t, COLLAR, lit, { fat: 0.0085 }),
        // ベルトと 金具
        loft(
          t,
          [
            [0.341, 0.006, tone(brown, 0.6)],
            [0.344, 0.0185, brown],
            [0.373, 0.0185, tone(brown, 1.06)],
            [0.376, 0.006, tone(brown, 0.6)],
          ],
          brown,
          20,
        ),
        patch(over(front(t), 0.0165), [0, 0.3585], [0.022, 0.021], "#e2b765", {
          fat: 0.0065,
          corner: 5,
          cols: 12,
        }),
        ...small(() => [
          patch(over(front(t), 0.021), [0, 0.3585], [0.0125, 0.0115], tone(brown, 0.8), {
            fat: 0.003,
            corner: 5,
            cols: 8,
          }),
        ]),
        band(over(front(t), 0.018), line([0.018, 0.352], [0.05, 0.312]), 0.0105, brown, 3, {
          fat: 0.007,
        }),
        ...[-0.036, 0.036].flatMap((bx) =>
          [0.478, 0.418, 0.288].map((y) => disk(at, [bx, y], 0.0098, brown, 0.0055, 8)),
        ),
        ...both(() =>
          band(
            over(front(t), (y) => lift(y) + 0.002),
            line([0.104, 0.262], [0.082, 0.312]),
            0.0068,
            lit,
            3,
            { fat: 0.007, ends: true },
          ),
        ),
        ...stitch(
          over(rear(t), (y) => lift(y) + 0.0025),
          line([0, 0.33], [0, 0.2]),
          7,
          tone(color, 0.6),
        ),
      ],
      { y: hem, lift: 0.036, color },
    ),
    ...arms(
      cloth,
      skin,
      () => [
        limb(
          [
            ...longSleeve(0.006),
            [0.9, 0.008],
            [0.975, 0.0085],
            [0.985, 0.004, tone(cloth.c, 0.8)],
            [0.95, -0.006, tone(cloth.c, 0.55)],
          ],
          cloth.c,
        ),
      ],
      () => [
        limb(
          [
            [0.845, 0.004, tone(brown, 0.62)],
            [0.85, 0.0125, brown],
            [0.89, 0.0125, brown],
            [0.895, 0.004, tone(brown, 0.62)],
          ],
          brown,
        ),
        // 肩の 小さい 布と ボタン（そでの 上だけ。大きく 写る ときだけ）
        ...(detailNow() === "close"
          ? [
              patch(armSeat(0.0035), [Math.PI / 2, -0.205], [0.36, 0.07], lit, {
                fat: 0.0055,
                cols: 10,
              }),
              bead(armSeat(0.0085), [Math.PI / 2, -0.245], 0.006, brown, 0.001),
            ]
          : []),
      ],
    ),
  ];
}

/** ダッフルコート: 木の トグル 3つと ひも・フード・肩の 当て布・大きい ポケット。 */
export function duffle(a: PartArgs): Piece[] {
  const { t, color, skin } = a;
  const wood = a.color2 ?? "#f0dcb6";
  const cloth = clothOf(a, { weave: "wool" });
  const lit = tone(color, 1.07);
  const hem = 0.186;
  const rings = coat(hem, hem, 0.033, 0.018, 0.0105, cloth.c, 0.63);
  const lift = surface(rings);
  const at: Seat = over(front(t), (y) => lift(y) + 0.004);
  const x = (y: number) => lerp(-0.03, 0.02, smoothstep(y, 0.58, 0.64));
  const toggle = (y: number) => {
    const p = at(0, y, 0.013);
    return [
      // ひもの 輪と 皮の 当て
      ...[-1, 1].flatMap((s) => [
        ...small(() =>
          [1, -1].map((k) =>
            band(
              at,
              path2([
                [s * 0.004, y + k * 0.0045],
                [s * 0.03, y + k * 0.0075],
                [s * 0.05, y],
              ]),
              0.0032,
              "#8a5a36",
              3,
              { kind: "round", fat: 0.0055 },
            ),
          ),
        ),
        patch(at, [s * 0.055, y], [0.0125, 0.0135], "#8a5a36", { fat: 0.0045, corner: 3, cols: 6 }),
      ]),
      ball([p.x, p.y, p.z], [0.0265, 0.0085, 0.0085], 6, 4, {
        e: 0.8,
        color: (q) =>
          new Color(wood).multiplyScalar(0.78 + 0.24 * smoothstep(q.z, p.z - 0.004, p.z + 0.006)),
      }),
    ];
  };
  return [
    ...trunkLong(
      t,
      cloth,
      [
        openLoft(t, rings, x, x, cloth.c, 23, { over: 0.0035 }),
        // 肩の 当て布
        ...[0, Math.PI].map((mid) =>
          panel(
            t,
            [
              [(p) => 0.548 - 0.012 * facing(p - mid, 0.8), 0.005, tone(cloth.c, 0.6)],
              [(p) => 0.55 - 0.012 * facing(p - mid, 0.8), 0.0175, tone(cloth.c, 1.06)],
              [0.585, 0.0185, tone(cloth.c, 1.06)],
              [0.62, 0.0155, tone(cloth.c, 1.06)],
            ],
            () => 1.3,
            cloth.c,
            9,
            { mid },
          ),
        ),
        ...both(() => pouch(at, 0.088, 0.268, 0.036, 0.034, cloth.c)),
      ],
      [
        throat(t, skin),
        hood(t, color, tone(wood, 1), { front: 0.592, base: 0.012, big: 0.14 }),
        ...[0.516, 0.432, 0.348].flatMap(toggle),
        ...both(() => lid(at, 0.088, 0.268, 0.036, 0.034, lit)),
      ],
      { y: hem, lift: 0.033, color },
    ),
    ...arms(
      cloth,
      skin,
      () => [
        limb(
          [
            ...longSleeve(0.007),
            [0.9, 0.009],
            [0.975, 0.0095],
            [0.985, 0.005, tone(cloth.c, 0.8)],
            [0.95, -0.006, tone(cloth.c, 0.55)],
          ],
          cloth.c,
        ),
      ],
      () => [
        patch(armSeat(0.0085), [1.1, -0.865], [0.62, 0.042], lit, { fat: 0.005, cols: 8 }),
        ...small(() => [bead(armSeat(0.0125), [0.75, -0.865], 0.0065, wood)]),
      ],
    ),
  ];
}

/** レインコート: つやつやの 布・広がる すそ・大きい スナップ・フードと すその うらが 2つ目の 色。 */
export function raincoat(a: PartArgs): Piece[] {
  const { t, color, skin } = a;
  const pop = a.color2 ?? "#4a8fc0";
  const hem = 0.184;
  const cloth = clothOf(a, {
    weave: "plain",
    gloss: 1,
    lines: { c: pop, body: [hem + 0.021], w: 0.0058 },
  });
  const lit = tone(color, 1.04);
  const rings = coat(hem, hem, 0.05, 0.022, 0.0095, cloth.c, 0.63);
  const lift = surface(rings);
  const at: Seat = over(front(t), (y) => lift(y) + 0.002);
  const x = (y: number) => lerp(-0.008, 0.022, smoothstep(y, 0.58, 0.64));
  return [
    ...trunkLong(
      t,
      cloth,
      [
        openLoft(t, rings, x, x, cloth.c, 24, { over: 0.003 }),
        band(at, line([0, 0.205], [0, 0.592]), 0.0165, lit, 8, { fat: 0.0065 }),
        ...both(() => pouch(at, 0.09, 0.282, 0.037, 0.034, cloth.c)),
        ...both(() => lid(at, 0.09, 0.282, 0.037, 0.034, lit)),
      ],
      [
        throat(t, skin),
        hood(t, color, pop, { front: 0.59, base: 0.01, big: 0.15 }),
        ...[0.548, 0.464, 0.38, 0.296].map((y) =>
          disk(over(at, 0.006), [0, y], 0.0125, pop, 0.0065),
        ),
        ...both(() => bead(over(at, 0.01), [0.09, 0.308], 0.0062, pop, 0.0025)),
      ],
      { y: hem, lift: 0.05, color },
    ),
    ...arms(
      cloth,
      skin,
      () => [limb([...shoulder(0.004), [0.4, 0.0085], [0.6, 0.0105], [0.86, 0.0125]], cloth.c)],
      () => [
        // 折り返した 袖口（うらの 色）
        limb(
          [
            [0.835, 0.006, tone(pop, 0.7)],
            [0.84, 0.0175, pop],
            [0.925, 0.0185, pop],
            [0.945, 0.0135, tone(pop, 0.86)],
            [0.9, -0.004, tone(color, 0.5)],
          ],
          pop,
        ),
      ],
    ),
  ];
}
