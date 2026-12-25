import { Color, MathUtils, type BufferGeometry } from "three";
import { detailNow, tone, type P2 } from "@/three/avatar/form";
import { both, path2 } from "@/three/avatar/sew";
import {
  TAU,
  armAt,
  arms,
  band,
  bead,
  blouson,
  crew,
  disk,
  front,
  hood,
  leaf,
  limb,
  line,
  loft,
  longSleeve,
  openLoft,
  over,
  patch,
  ribCuff,
  ribHem,
  round,
  scoop,
  shoulder,
  stitch,
  throat,
  trunk,
} from "@/three/avatar/tops-kit";
import { clothOf } from "@/three/avatar/tops-fabric";
import { innerShirt } from "@/three/avatar/tops-jackets";
import type { PartArgs, Piece } from "@/three/avatar/types";

const { smoothstep } = MathUtils;

/** パーカー: 厚い フード（うらは 2つ目の 色）・大きい ポケット・太い ひも。 */
export function hoodie(a: PartArgs): Piece[] {
  const { t, color, skin } = a;
  const deep = tone(color, 0.9);
  const lining = a.color2 ?? tone(color, 1.12);
  const cord = a.color2 ?? "#fbfaf4";
  const cloth = clothOf(a, {
    weave: "fleece",
    rib: [0.24, 0.297, -9, -9],
    ribArm: 0.885,
    // すそと 袖口の リブに、2つ目の 色の 太い 線を 1本
    lines: { c: accent(color, a.color2), body: [0.28], arm: [0.953], w: 0.0056 },
  });
  const at = over(front(t), 0.006);
  const string = (s: 1 | -1, end: number) => {
    const path = path2([
      [s * 0.026, 0.592],
      [s * 0.033, 0.566],
      [s * 0.028, end],
    ]);
    return [
      band(at, path, 0.0042, cord, 4, { kind: "round", fat: 0.0065 }),
      bead(at, [s * 0.028, end - 0.004], 0.0072, cord, 0.004),
    ];
  };
  return [
    ...trunk(
      cloth,
      [
        loft(t, blouson(0.297, scoop(0.64, 0.045, 1.2)), cloth.c, 22),
        ribHem(t, 0.262, 0.297, deep),
        // 大きい カンガルーポケット
        patch(over(front(t), 0.0075), [0, 0.35], [0.082, 0.041], tone(cloth.c, 1.04), {
          fat: 0.0085,
          corner: 5,
          cols: 18,
          bend: (x, y): P2 => [x * (y > 0 ? 1 - 0.36 * Math.min(1, y * 1.15) : 1), y],
        }),
      ],
      [
        throat(t, skin),
        hood(t, color, lining, { front: 0.584 }),
        ...string(1, 0.512),
        ...string(-1, 0.525),
        ...both(() =>
          band(
            over(front(t), 0.0145),
            line([0.079, 0.348], [0.056, 0.387]),
            0.003,
            tone(color, 0.62),
            2,
            {
              kind: "line",
              fat: 0.0008,
            },
          ),
        ),
      ],
    ),
    ...arms(cloth, skin, () => [
      limb([...longSleeve(0.0055), [0.87, 0.005], [0.895, -0.001]], cloth.c),
      ribCuff(deep),
    ]),
  ];
}

/** 服の 色の 上で よく 見える 線の 色（選んだ 2つ目の 色が 服と 近い ときは こい 色か クリーム色）。 */
const accent = (color: string, color2?: string): string => {
  const y = (hex: string) => {
    const c = new Color(hex);
    return 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
  };
  if (color2 && Math.abs(y(color) - y(color2)) > 0.1) return color2;
  return y(color) > 0.42 ? tone(color, 0.62) : "#fff6e6";
};

/** トレーナー: 太い リブ 3か所・えりの 三角の 当て布・すそから のぞく 白い Tシャツ。 */
export function sweatshirt(a: PartArgs): Piece[] {
  const { t, color, skin } = a;
  const under = a.color2 ?? "#fffaf0";
  const deep = tone(color, 0.93);
  const cloth = clothOf(a, {
    weave: "fleece",
    rib: [0.24, 0.303, 0.624, 0.7],
    ribArm: 0.885,
    lines: { c: accent(color, a.color2), body: [0.2845], arm: [0.955], w: 0.0052 },
  });
  const neck = scoop(0.644, 0.016);
  const at = over(front(t), 0.004);
  return [
    ...trunk(
      cloth,
      [
        loft(t, blouson(0.303, neck, 0.004, 0.012), cloth.c, 22),
        ribHem(t, 0.266, 0.303, deep),
        crew(t, neck, deep, 0.0125),
      ],
      [
        throat(t, skin),
        // すそと えりから のぞく 中の シャツ
        loft(
          t,
          [
            [0.262, -0.008, tone(under, 0.6)],
            [0.25, -0.002, tone(under, 0.9)],
            [0.254, 0.002, under],
            [0.275, 0.002, under],
          ],
          under,
          20,
        ),
        leaf(
          at,
          (v) => [-0.022 * v, 0.588 + 0.03 * v],
          (v) => [0.022 * v, 0.588 + 0.03 * v],
          deep,
          3,
          { fat: 0.004 },
        ),
        ...stitch(over(at, 0.002), line([-0.027, 0.619], [0, 0.581]), 5, tone(color, 0.7)),
        ...stitch(over(at, 0.002), line([0, 0.581], [0.027, 0.619]), 5, tone(color, 0.7)),
      ],
    ),
    ...arms(cloth, skin, () => [
      limb([...longSleeve(0.0065), [0.86, 0.0085], [0.895, -0.001]], cloth.c),
      ribCuff(deep, 0.007),
    ]),
  ];
}

/** カーディガン: 太い 編み目・丸い 前の ふち・大きい ボタン・口に 線の ある ポケット。中は 白い シャツ。 */
export function cardigan(a: PartArgs): Piece[] {
  const { t, color, skin, shirt } = a;
  const deep = tone(color, 0.9);
  const trim = a.color2 ?? tone(color, 1.12);
  const cloth = clothOf(a, {
    weave: "knit",
    tile: 1.1,
    rib: [0.24, 0.295, -9, -9],
    ribArm: 0.885,
    lines: { c: trim, arm: [0.95] },
  });
  const at = over(front(t), 0.006);
  const vee = 0.478;
  const open = path2([
    [0.004, vee],
    [0.018, 0.535],
    [0.036, 0.59],
    [0.046, 0.636],
  ]);
  const x = (y: number) => (y < vee ? 0.004 : open(Math.min(1, (y - vee) / (0.636 - vee)))[0]);
  // 前の ふち: すそから 首の 後ろまで
  const edge = path2([
    [0.004, 0.268],
    [0.004, 0.37],
    [0.004, vee - 0.004],
    [0.02, 0.535],
    [0.041, 0.59],
    [0.055, 0.628],
  ]);
  return [
    ...trunk(
      cloth,
      [
        openLoft(t, blouson(0.295, 0.642, 0.004, 0.008), x, x, cloth.c, 22),
        ribHem(t, 0.262, 0.295, deep, 0.002),
        ...both(() =>
          patch(at, [0.084, 0.345], [0.031, 0.031], cloth.c, {
            fat: 0.0065,
            bend: (u, v): P2 => [u, v],
          }),
        ),
      ],
      [
        ...innerShirt(t, shirt, skin, vee - 0.02),
        // 上は シャツの えりの 下へ もぐる
        ...both(() =>
          band(
            over(front(t), (y) => 0.006 - 0.013 * smoothstep(y, 0.585, 0.615)),
            edge,
            0.0115,
            deep,
            9,
            { fat: 0.0085, kind: "round" },
          ),
        ),
        // えりの 後ろ
        loft(
          t,
          [
            [0.614, 0.004, tone(deep, 0.7)],
            [0.618, 0.013, deep],
            [0.634, 0.012, deep],
            [0.64, 0.002, tone(deep, 0.7)],
          ],
          deep,
          14,
          { from: 0.7, to: Math.PI * 2 - 0.7 },
        ),
        ...both(() =>
          band(over(at, 0.004), line([0.054, 0.369], [0.114, 0.369]), 0.0062, trim, 3, {
            fat: 0.0065,
          }),
        ),
        ...[0.45, 0.392, 0.334].map((y) =>
          disk(over(at, 0.0085), [0.001, y], 0.0108, a.color2 ?? "#fff8ea"),
        ),
      ],
    ),
    ...arms(cloth, skin, () => [
      limb([...longSleeve(0.005), [0.86, 0.007], [0.895, -0.001]], cloth.c),
      ribCuff(deep),
    ]),
  ];
}

/** セーター: なわ編みが たてに うき出る・太い 丸えり・リブに 2つ目の 色の 線。 */
export function knit(a: PartArgs): Piece[] {
  const { t, color, skin } = a;
  const trim = a.color2 ?? tone(color, 0.86);
  const deep = tone(color, 0.94);
  const cloth = clothOf(a, {
    weave: "cable",
    rib: [0.24, 0.304, 0.618, 0.7],
    ribArm: 0.88,
    lines: { c: trim, body: [0.285], arm: [0.955], w: 0.0048 },
  });
  const neck = scoop(0.644, 0.013);
  // なわの 所だけ うき出る（正面・45°ごと）
  const rope =
    (l: number, k = 0.0085) =>
    (x: number) =>
      l + k * Math.max(0, Math.cos(8 * x)) ** 1.4;
  return [
    ...trunk(
      cloth,
      [
        loft(
          t,
          [
            [0.3, 0.001],
            [0.314, rope(0.007)],
            [0.35, rope(0.008)],
            [0.42, rope(0.005)],
            [0.5, rope(0.004)],
            [0.562, rope(0.005, 0.007)],
            [0.604, rope(0.006, 0.005)],
            [neck, 0.002],
          ],
          cloth.c,
          32,
        ),
        ribHem(t, 0.264, 0.304, deep, 0.001),
        crew(t, neck, deep, 0.015),
      ],
      [throat(t, skin)],
    ),
    ...arms(cloth, skin, () => [
      limb(
        [
          [0, 0],
          [0.03, -0.004],
          [0.1, 0.001],
          [0.2, rope(0.004, 0.005)],
          [0.4, rope(0.006, 0.005)],
          [0.62, rope(0.007, 0.005)],
          [0.84, rope(0.008, 0.004)],
          [0.89, -0.001],
        ],
        cloth.c,
        12,
      ),
      ribCuff(deep, 0.0075),
    ]),
  ];
}

/** タートルネック: 首を つつむ 折り返しの えり・むねに 太い 帯。 */
export function turtleneck(a: PartArgs): Piece[] {
  const { t, color, skin } = a;
  const trim = a.color2 ?? tone(color, 1.2);
  const cloth = clothOf(a, { weave: "fold", tile: 0.9 });
  const [c, l] = [cloth.c, 0.003];
  const line2 = tone(trim, 0.94);
  const stripe = (y0: number, y1: number, lift: number, col: string) =>
    [
      [y0, lift, c],
      [y0, lift + 0.0006, col],
      [y1, lift + 0.0006, col],
      [y1, lift, c],
    ] as [number, number, string][];
  /** 太い 線 1本を はさんで、細い 線を 上下に 1本ずつ（下 → 上）。そでも 同じ 高さ。 */
  const thin = detailNow() !== "far";
  const lines: [number, number, string][] = [
    ...(thin ? ([[0.4515, 0.4605, line2]] as [number, number, string][]) : []),
    [0.474, 0.52, trim],
    ...(thin ? ([[0.5335, 0.5425, line2]] as [number, number, string][]) : []),
  ];
  return [
    ...trunk(
      cloth,
      [
        loft(
          t,
          [
            [0.278, -0.006, tone(c, 0.6)],
            [0.264, 0.001, tone(c, 0.86)],
            [0.27, 0.0065, c],
            [0.3, 0.0065, c],
            [0.4, l + 0.001, c],
            ...lines.flatMap(([y0, y1, col]) => stripe(y0, y1, l, col)),
            [0.565, l + 0.002, c],
            [0.602, l + 0.0045, c],
            [0.63, 0.003, c],
          ],
          c,
          22,
        ),
        // 折り返した えり（2だん）
        loft(
          t,
          [
            [0.612, 0.002, tone(c, 0.6)],
            [0.61, 0.012, tone(c, 0.92)],
            [0.622, 0.017, c],
            [0.646, 0.0165, c],
            [0.664, 0.0165, tone(c, 1.05)],
            [0.676, 0.011, tone(c, 1.05)],
            [0.678, 0.002, tone(c, 0.8)],
            [0.664, -0.004, tone(c, 0.6)],
          ],
          c,
          20,
        ),
      ],
      [throat(t, skin)],
    ),
    ...arms(cloth, skin, () => [
      limb(
        [
          ...shoulder(0.003).slice(0, 3),
          ...[...lines]
            .reverse()
            .flatMap(([y0, y1, col]) => stripe(armAt(y1), armAt(y0), 0.004, col)),
          [0.8, 0.003, c],
          [0.86, 0.003, c],
        ],
        c,
      ),
      // 折り返した 袖口
      limb(
        [
          [0.845, -0.002, tone(c, 0.6)],
          [0.85, 0.008, c],
          [0.98, 0.0075, c],
          [1.015, 0.003, tone(c, 0.86)],
          [0.98, -0.007, tone(c, 0.6)],
        ],
        c,
      ),
    ]),
  ];
}

/** ニットベスト: 白い シャツの 上に、ひし形もようの ベスト。V の えりに 線。 */
export function knitVest(a: PartArgs): Piece[] {
  const { t, color, skin, shirt } = a;
  const trim = a.color2 ?? "#f2e3c2";
  const deep = tone(color, 0.8);
  const cloth = clothOf(a, { weave: "argyle", tile: 0.95 });
  const at = over(front(t), (y) => 0.007 - 0.014 * smoothstep(y, 0.585, 0.615));
  const vee = 0.505;
  const open = path2([
    [0.001, vee],
    [0.022, 0.55],
    [0.04, 0.596],
    [0.048, 0.636],
  ]);
  const x = (y: number) => (y < vee ? 0 : open(Math.min(1, (y - vee) / (0.636 - vee)))[0]);
  const neck = (w: number, c: string, fat: number, dx = 0) =>
    both(() =>
      band(
        at,
        (v) => {
          const [px, py] = open(v);
          return [px + dx, py - dx * 0.35 - 0.009 * (1 - v) ** 4];
        },
        w,
        c,
        6,
        { fat, kind: "round" },
      ),
    );
  const ring = (y0: number, y1: number, c: string, lift: number) =>
    loft(
      t,
      [
        [y0, lift - 0.004, tone(c, 0.7)],
        [y0 + 0.002, lift, c],
        [y1 - 0.002, lift, c],
        [y1, lift - 0.004, tone(c, 0.7)],
      ],
      c,
      22,
    );
  const white: BufferGeometry[] = innerShirt(t, shirt, skin, vee - 0.02, false);
  return [
    ...trunk(
      cloth,
      [
        openLoft(t, blouson(0.3, 0.64, 0.004, 0.007), x, x, cloth.c, 22, {
          fat: 0.0004,
          seam: false,
        }),
      ],
      [
        ...white,
        ribHem(t, 0.262, 0.3, deep, 0.001),
        ring(0.274, 0.286, trim, 0.0075),
        // そでぐりの リブ（うでの つけ根を 回る）
        ...both(() =>
          band(
            over(round(t), 0.003),
            (v): P2 => [Math.PI / 2 + 0.56 * Math.sin(v * TAU), 0.548 + 0.062 * Math.cos(v * TAU)],
            0.0085,
            deep,
            14,
            { fat: 0.0095, kind: "round", sx: 0.1 },
          ),
        ),
        ...neck(0.0115, deep, 0.0085),
        ...neck(0.003, trim, 0.0105, 0.001),
        ...[0.565, 0.53].map((y) => bead(over(front(t), 0.002), [0, y], 0.004, tone(shirt, 0.82))),
      ],
    ),
    ...arms(
      { c: shirt },
      skin,
      () => [],
      () => [
        limb([...longSleeve(0.003), [0.87, 0.005], [0.91, 0.0]], shirt),
        limb(
          [
            [0.895, 0, tone(shirt, 0.72)],
            [0.905, 0.0035, shirt],
            [1.0, 0.0035, shirt],
            [1.03, -0.002, tone(shirt, 0.84)],
          ],
          shirt,
        ),
      ],
    ),
  ];
}
