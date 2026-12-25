import { Color, MathUtils, type BufferGeometry } from "three";
import { grid, onBody, tone } from "@/three/avatar/form";
import { both } from "@/three/avatar/sew";
import {
  armSeat,
  arms,
  band,
  bead,
  collar,
  crew,
  disk,
  front,
  hemRoll,
  leaf,
  limb,
  line,
  loft,
  longSleeve,
  openLoft,
  over,
  patch,
  ribbon,
  scoop,
  shoulder,
  sleeveEnd,
  small,
  stitch,
  throat,
  trunk,
  type CollarKey,
  type Ring,
} from "@/three/avatar/tops-kit";
import { clothOf } from "@/three/avatar/tops-fabric";
import type { PartArgs, Piece } from "@/three/avatar/types";

const { smoothstep, lerp } = MathUtils;

/** 体の 布の 上の ほう（すその ふちの 上から 肩・首まで）。wide = すその 広がり。 */
export const chest = (from: number, top: Ring[0], lift = 0.003, wide = 0.0045): Ring[] => [
  [from + 0.055, lift + wide * 0.7],
  [0.4, lift + wide * 0.2],
  [0.49, lift],
  [0.56, lift + 0.002],
  [0.602, lift + 0.0035],
  [top, 0.0015],
];

/** Tシャツ: 厚い 丸首と そで口が 2つ目の 色。しるしが ない ときは むねの ポケット。 */
export function tshirt(a: PartArgs): Piece[] {
  const { t, color, skin } = a;
  const trim = a.color2 ?? tone(color, 0.88);
  const cloth = clothOf(a, { weave: "jersey" });
  const at = front(t);
  const neck = scoop(0.643, 0.017);
  const rest: BufferGeometry[] = [throat(t, skin), crew(t, neck, trim, 0.0095)];
  if (a.mark === "none")
    rest.push(
      patch(at, [0.062, 0.478], [0.03, 0.03], color, {
        fat: 0.006,
        bend: (x, y) => [x, y < -0.4 ? y - 0.22 * (1 - Math.abs(x)) : y],
        shade: tone(color, 0.7),
      }),
      band(at, line([0.033, 0.5], [0.091, 0.5]), 0.0055, trim, 3, { fat: 0.009 }),
    );
  rest.push(
    ...stitch(at, line([-0.12, 0.286], [0.12, 0.286]), 20, tone(color, 0.8), { lift: 0.0112 }),
  );
  return [
    ...trunk(
      cloth,
      [loft(t, [...hemRoll(0.268, 0.004, 0.0065, cloth.c), ...chest(0.268, neck)], cloth.c)],
      rest,
    ),
    ...arms(
      cloth,
      skin,
      () => [limb([...shoulder(0.004), [0.3, 0.0065], [0.44, 0.0075]], cloth.c)],
      () => [
        limb(
          [
            [0.405, 0.009, tone(trim, 0.72)],
            [0.41, 0.0135, trim],
            [0.49, 0.0145, trim],
            [0.505, 0.012, trim],
            [0.5, 0.002, tone(trim, 0.66)],
          ],
          trim,
        ),
      ],
      0.34,
    ),
  ];
}

/** 閉じた シャツの えりの 形（シャツ・ポロシャツ）。wide = 首もとの 開き。 */
const shirtKeys = (wide = 0): CollarKey[] => [
  [0, [0.1 + wide, 0.64, 0.004], [0.2 + wide, 0.606, 0.008]],
  [0.13, [0.26 + wide, 0.644, 0.005], [0.5 + wide, 0.592, 0.01]],
  [0.34, [0.95, 0.655, 0.006], [1.02, 0.62, 0.01]],
  [0.66, [2, 0.662, 0.007], [2, 0.628, 0.01]],
  [1, [Math.PI, 0.662, 0.007], [Math.PI, 0.63, 0.01]],
];

/** ボーダーシャツ: 太い しま・広い えりぐり・かたの 金ボタン。 */
export function borderTee(a: PartArgs): Piece[] {
  const { t, color, skin } = a;
  const cloth = clothOf(a, { weave: "stripes", tile: 0.92, upTo: 0.578 });
  const neck = scoop(0.638, 0.01);
  const at = over(front(t), 0.008);
  return [
    ...trunk(
      cloth,
      [loft(t, [...hemRoll(0.266, 0.004, 0.0065, cloth.c), ...chest(0.266, neck)], cloth.c)],
      [
        throat(t, skin),
        crew(t, neck, tone(color, 0.97), 0.0075),
        ...[0.045, 0.061, 0.077].map((x) =>
          bead(at, [x, 0.615 - (x - 0.045) * 0.35], 0.0062, "#e2b04a"),
        ),
      ],
    ),
    ...arms(
      cloth,
      skin,
      () => [limb([...longSleeve(0.0035), [0.9, 0.003]], cloth.c)],
      () => [
        limb(
          [
            [0.87, 0.001, tone(color, 0.74)],
            [0.88, 0.0065, color],
            [0.965, 0.0065, color],
            [0.985, 0.002, tone(color, 0.82)],
            [0.955, -0.007, tone(color, 0.6)],
          ],
          color,
        ),
      ],
    ),
  ];
}

/** ラグランT: 首から わきへ ななめに、そでの 色が ちがう。七分そで。 */
export function raglan(a: PartArgs): Piece[] {
  const { t, color, skin } = a;
  const other = a.color2 ?? tone(color, 0.7);
  const cloth = clothOf(a, { weave: "jersey" });
  const neck = scoop(0.644, 0.017);
  const [y0, y1] = [0.475, 0.636];
  /** そでの 布が 体に かぶる 所（前と 後ろの ふち）。 */
  const edge = (y: number) => lerp(1.32, 0.86, ((y - y0) / (y1 - y0)) ** 0.8);
  const yoke = () =>
    grid(
      (u, v) => {
        const y = lerp(y0, y1, v);
        const e = edge(y);
        const side = Math.min(u, 1 - u);
        return onBody(t, lerp(e, Math.PI - e, u), y, side < 0.001 ? 0.002 : 0.0092);
      },
      0,
      0,
      {
        us: [0, 0.0005, 0.12, 0.3, 0.5, 0.7, 0.88, 0.9995, 1],
        vs: [0, 0.2, 0.4, 0.6, 0.8, 1],
        color: (_, u) => new Color(Math.min(u, 1 - u) < 0.0002 ? tone(other, 0.6) : other),
      },
    );
  return [
    ...trunk(
      cloth,
      [loft(t, [...hemRoll(0.266, 0.004, 0.0065, cloth.c), ...chest(0.266, neck)], cloth.c)],
      [
        throat(t, skin),
        crew(t, neck, other, 0.0095),
        ...both(yoke),
        // 短い 前あきと ボタン
        band(over(front(t), 0.004), line([0, 0.562], [0, 0.614]), 0.0115, tone(color, 0.95), 3, {
          fat: 0.0055,
        }),
        ...[0.6, 0.576].map((y) => bead(over(front(t), 0.004), [0, y], 0.0058, other, 0.006)),
      ],
    ),
    ...arms(
      { c: other },
      skin,
      () => [],
      () => [
        limb([...longSleeve(0.0045).slice(0, 7), ...sleeveEnd(0.79, 0.006, 0.0045, other)], other),
      ],
      0.6,
    ),
  ];
}

/** ポロシャツ: えりと そで口に 2本の 線・短い 前あき。 */
export function polo(a: PartArgs): Piece[] {
  const { t, color, skin } = a;
  const trim = a.color2 ?? tone(color, 1.3);
  const cloth = clothOf(a, { weave: "pique", tile: 0.9 });
  const at = over(front(t), 0.004);
  const ring = (s0: number, s1: number, l: number, c: string) =>
    limb(
      [
        [s0, l - 0.004, tone(c, 0.8)],
        [s0 + 0.004, l, c],
        [s1 - 0.004, l, c],
        [s1, l - 0.004, tone(c, 0.8)],
      ],
      c,
    );
  return [
    ...trunk(
      cloth,
      [
        loft(
          t,
          [...hemRoll(0.268, 0.004, 0.0065, cloth.c), ...chest(0.268, scoop(0.64, 0.02))],
          cloth.c,
        ),
        ...collar(t, shirtKeys(0.06), cloth.c, {
          fat: 0.0065,
          edge: a.pattern === "none" ? trim : undefined,
        }),
      ],
      [
        throat(t, skin),
        // むねもとの 小さい V
        leaf(
          at,
          (v) => [-0.024 * v, 0.584 + 0.058 * v],
          (v) => [0.024 * v, 0.584 + 0.058 * v],
          skin,
          3,
          {
            fat: 0.0035,
          },
        ),
        band(at, line([0, 0.505], [0, 0.592]), 0.0145, tone(color, 1.07), 3, { fat: 0.0055 }),
        band(at, line([-0.0145, 0.5065], [0.0145, 0.5065]), 0.0035, tone(color, 0.8), 1, {
          fat: 0.007,
        }),
        ...[0.571, 0.532].map((y) => disk(over(at, 0.0055), [0, y], 0.0078, trim)),
      ],
    ),
    ...arms(
      cloth,
      skin,
      () => [
        limb(
          [...shoulder(0.004), [0.3, 0.0065], ...sleeveEnd(0.5, 0.0065, 0.005, cloth.c)],
          cloth.c,
        ),
      ],
      () => [ring(0.4, 0.425, 0.0112, trim), ring(0.447, 0.47, 0.0118, trim)],
      0.34,
    ),
  ];
}

/** シャツ: 細い しま・白い えりと そで口・むねの ポケット・丸い すそ。 */
export function shirt(a: PartArgs): Piece[] {
  const { t, color, skin } = a;
  const white = a.color2 ?? "#fffdf7";
  const cloth = clothOf(a, { weave: "pin", tile: 0.8 }, color, tone(color, 0.78));
  const at = over(front(t), 0.005);
  // 前と 後ろが 長く、わきが 短い
  const hem = (x: number) => 0.27 - 0.011 * Math.cos(2 * x);
  return [
    ...trunk(
      cloth,
      [
        loft(
          t,
          [...hemRoll(hem, 0.004, 0.0055, cloth.c), ...chest(0.27, scoop(0.64, 0.01))],
          cloth.c,
        ),
        patch(at, [0.064, 0.482], [0.03, 0.032], cloth.c, {
          fat: 0.006,
          bend: (x, y) => [x, y < -0.4 ? y - 0.24 * (1 - Math.abs(x)) : y],
          shade: tone(color, 0.6),
        }),
        // 前あわせ
        band(at, line([0, 0.262], [0, 0.608]), 0.0135, cloth.c, 8, { fat: 0.005 }),
      ],
      [
        throat(t, skin),
        ...collar(t, shirtKeys(), white, { fat: 0.0065 }),
        band(over(at, 0.0015), line([0.034, 0.505], [0.094, 0.505]), 0.0052, tone(color, 0.8), 3, {
          fat: 0.0065,
        }),
        ...[0.57, 0.505, 0.44, 0.375, 0.31].map((y) => bead(at, [0, y], 0.0066, white, 0.0056)),
      ],
    ),
    ...arms(
      cloth,
      skin,
      () => [limb([...longSleeve(0.0035), [0.85, 0.006], [0.89, 0.001]], cloth.c)],
      () => [
        limb(
          [
            [0.862, 0, tone(white, 0.72)],
            [0.87, 0.0065, white],
            [0.995, 0.006, white],
            [1.02, 0.001, tone(white, 0.84)],
            [0.98, -0.008, tone(white, 0.62)],
          ],
          white,
        ),
        ...small(() => [bead(armSeat(0.005), [0.5, -0.935], 0.0062, tone(color, 0.8))]),
      ],
    ),
  ];
}

/** チェックの シャツ: 前を 開けて 白い Tシャツを 見せる。そでは まくる。 */
export function checkShirt(a: PartArgs): Piece[] {
  const { t, color, skin, shirt: white } = a;
  const cloth = clothOf(a, { weave: "flannel", tile: 0.85 });
  const at = over(front(t), 0.004);
  const neck = scoop(0.641, 0.016);
  const open = (y: number) => 0.044 + 0.006 * smoothstep(y, 0.5, 0.62);
  const hem = (x: number) => 0.268 - 0.008 * Math.cos(2 * x);
  return [
    ...trunk(
      cloth,
      [
        openLoft(
          t,
          [...hemRoll(hem, 0.009, 0.005, cloth.c), ...chest(0.262, 0.636, 0.0085, 0.004)],
          open,
          open,
          cloth.c,
          22,
          {
            fat: 0.0055,
          },
        ),
        ...collar(
          t,
          [
            [0, [0.5, 0.632, 0.01], [0.56, 0.598, 0.013]],
            [0.13, [0.62, 0.64, 0.01], [0.92, 0.582, 0.013]],
            [0.36, [1.1, 0.65, 0.01], [1.25, 0.615, 0.013]],
            [0.68, [2.1, 0.658, 0.01], [2.1, 0.62, 0.013]],
            [1, [Math.PI, 0.659, 0.01], [Math.PI, 0.622, 0.013]],
          ],
          cloth.c,
          { fat: 0.0065 },
        ),
        patch(over(front(t), 0.0125), [0.088, 0.485], [0.027, 0.03], cloth.c, {
          fat: 0.006,
          shade: tone(color, 0.5),
        }),
      ],
      [
        throat(t, skin),
        crew(t, neck, tone(white, 0.97), 0.0075),
        // 中の Tシャツ
        loft(
          t,
          [
            [0.262, -0.004, tone(white, 0.7)],
            [0.254, 0.002, tone(white, 0.92)],
            [0.32, 0.004, white],
            [0.42, 0.003, white],
            [0.54, 0.003, white],
            [0.6, 0.003, white],
            [neck, 0.0015, white],
          ],
          white,
          8,
          { from: -0.75, to: 0.75 },
        ),
        ...[0.52, 0.45, 0.38, 0.31].map((y) =>
          bead(at, [open(y) + 0.011, y], 0.0055, "#fff6e4", 0.0125),
        ),
      ],
    ),
    ...arms(
      cloth,
      skin,
      () => [
        limb([...shoulder(0.003), [0.36, 0.005], [0.5, 0.006]], cloth.c),
        // まくった そで（2だん）
        limb(
          [
            [0.455, 0.004, tone(cloth.c, 0.62)],
            [0.462, 0.0125, cloth.c],
            [0.53, 0.0135, cloth.c],
            [0.55, 0.0105, tone(cloth.c, 0.8)],
            [0.556, 0.0145, cloth.c],
            [0.615, 0.0135, cloth.c],
            [0.625, 0.008, tone(cloth.c, 0.85)],
            [0.58, -0.002, tone(cloth.c, 0.55)],
          ],
          cloth.c,
        ),
      ],
      () => [],
      0.45,
    ),
  ];
}

/** 大きい 丸えり（ブラウス・ワンピース・ジャンパースカート）。 */
export const ROUND_COLLAR: CollarKey[] = [
  [0, [0.05, 0.637, 0.005], [0.08, 0.612, 0.011]],
  [0.07, [0.12, 0.639, 0.005], [0.13, 0.585, 0.013]],
  [0.15, [0.25, 0.64, 0.005], [0.33, 0.566, 0.014]],
  [0.25, [0.45, 0.643, 0.006], [0.62, 0.564, 0.015]],
  [0.35, [0.75, 0.648, 0.006], [0.88, 0.578, 0.017]],
  [0.48, [1.2, 0.654, 0.007], [1.2, 0.598, 0.018]],
  [0.66, [1.9, 0.658, 0.007], [2, 0.6, 0.018]],
  [0.82, [2.55, 0.66, 0.007], [2.55, 0.584, 0.018]],
  [1, [Math.PI, 0.66, 0.007], [Math.PI, 0.578, 0.017]],
];
export const ROUND_STEPS = [0.035, 0.07, 0.11, 0.16, 0.22, 0.29, 0.37, 0.48, 0.66, 0.82, 1];

/** ブラウス: 大きい 丸えりと リボン・ふくらんだ そで・しぼった そで口。 */
export function blouse(a: PartArgs): Piece[] {
  const { t, color, skin } = a;
  const trim = a.color2 ?? tone(color, 0.7);
  const cloth = clothOf(a, { weave: "plain", gloss: 0.12 });
  const at = over(front(t), 0.005);
  return [
    ...trunk(
      cloth,
      [
        loft(
          t,
          [
            ...hemRoll(
              (x) => 0.268 + 0.003 * Math.cos(12 * x),
              (x) => 0.009 + 0.004 * Math.cos(12 * x),
              0.0055,
              cloth.c,
            ),
            [0.31, (x) => 0.009 + 0.003 * Math.cos(12 * x)],
            [0.38, 0.006],
            [0.47, 0.004],
            [0.555, 0.005],
            [0.6, 0.007],
            [scoop(0.64, 0.01), 0.0015],
          ],
          cloth.c,
          24,
        ),
      ],
      [
        throat(t, skin),
        ...collar(t, ROUND_COLLAR, tone(color, 1.03), { fat: 0.007, edge: trim, us: ROUND_STEPS }),
        ...ribbon(over(front(t), 0.016), [0, 0.602], 0.034, trim, { tail: 0.062 }),
        band(at, line([0, 0.272], [0, 0.54]), 0.009, tone(color, 0.97), 5, { fat: 0.004 }),
        ...[0.5, 0.43, 0.36].map((y) => bead(at, [0, y], 0.0058, trim, 0.0055)),
      ],
    ),
    ...arms(
      cloth,
      skin,
      () => [
        limb(
          [
            [0, 0],
            [0.03, 0.001],
            [0.1, 0.007],
            [0.22, 0.0095],
            [0.42, 0.006],
            [0.62, 0.0085],
            [0.78, (x) => 0.0145 + 0.0025 * Math.cos(5 * x)],
            [0.87, (x) => 0.0125 + 0.002 * Math.cos(5 * x)],
            [0.91, -0.002],
          ],
          cloth.c,
          11,
        ),
      ],
      () => [
        limb(
          [
            [0.9, -0.003, tone(trim, 0.7)],
            [0.905, 0.0035, trim],
            [0.945, 0.0035, trim],
            [0.95, 0, tone(color, 0.8)],
            [0.985, 0.0055, color],
            [1.03, (x) => 0.0085 + 0.0025 * Math.cos(5 * x), tone(color, 1.03)],
            [1.0, -0.006, tone(color, 0.66)],
          ],
          color,
        ),
      ],
    ),
  ];
}
