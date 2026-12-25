import { Color, MathUtils, Vector3, type BufferGeometry } from "three";
import { HIP } from "@/three/avatar/body";
import { ball, detailNow, grid, join, onBody, tone, tube, type P2 } from "@/three/avatar/form";
import { both, path2 } from "@/three/avatar/sew";
import {
  TAU,
  angleAt,
  armSeat,
  arms,
  badge,
  band,
  bead,
  collar,
  crew,
  disk,
  front,
  gather,
  gatherLift,
  hemRoll,
  limb,
  line,
  loft,
  openLoft,
  over,
  panel,
  patch,
  rear,
  ribbon,
  round,
  scoop,
  shoulder,
  sleeveEnd,
  small,
  stitch,
  surface,
  throat,
  trunk,
  trunkLong,
  turn,
  type Ring,
} from "@/three/avatar/tops-kit";
import { clothOf } from "@/three/avatar/tops-fabric";
import { innerTee } from "@/three/avatar/tops-jackets";
import { ROUND_COLLAR, ROUND_STEPS, chest } from "@/three/avatar/tops-shirts";
import { sides, type PartArgs, type Piece } from "@/three/avatar/types";

const { smoothstep, lerp } = MathUtils;
const GOLD = "#e2b04a";

/** 中の 白い 物の 胴（オーバーオール・エプロン）。 */
const base = (c: string, top: Ring[0], from = 0.27): Ring[] => [
  [from, 0.001, c],
  ...chest(from, top),
];

/** 折り返した ズボンの すそ（ゆかからの 高さ y0〜y1・太さ r）。 */
const turnUp = (y0: number, y1: number, r: number, color: string): BufferGeometry =>
  grid(
    (u, v) => {
      const a = u * TAU;
      const k = [r - 0.012, r + 0.001, r + 0.005, r + 0.005, r - 0.003][Math.round(v * 4)]!;
      const y = [y0 + 0.01, y0, y0 + 0.006, y1 - 0.004, y1][Math.round(v * 4)]!;
      return new Vector3(0.0015 + Math.sin(a) * k, y - HIP, 0.0025 + Math.cos(a) * k * 1.08);
    },
    12,
    4,
    {
      loop: true,
      vs: [0, 0.25, 0.5, 0.75, 1],
      exact: true,
      color: (_, _u, v) => new Color(tone(color, v < 0.1 || v > 0.9 ? 0.62 : 1)),
    },
  );

/** オーバーオールの 足: こしと 同じ 太さから はじまり、すそへ ゆっくり 細く なる。 */
const baggy = (color: string): BufferGeometry =>
  tube(
    (v) => new Vector3(lerp(-0.002, 0.0015, v), lerp(0.02, 0.074 - HIP, v), 0.002),
    (v) => {
      const r =
        lerp(0.0785, 0.0525, smoothstep(v, 0.18, 0.98)) * lerp(0.9, 1, smoothstep(v, 0, 0.3));
      return [r, r * lerp(1.33, 1.07, smoothstep(v, 0.2, 0.85))];
    },
    0,
    12,
    () => new Vector3(0, 0, 1),
    { color, vs: [0, 0.22, 0.42, 0.7, 1], square: 2.15 },
  );

/** オーバーオール: むね当て・かたひもと 金具・しるしの 出る ポケット。ズボンまで つながる。 */
export function overalls(a: PartArgs): Piece[] {
  const { t, color, skin } = a;
  const tee = a.color2 ?? "#ffdf8a";
  const cloth = clothOf(a, { weave: "jersey" }, tee);
  const lit = tone(color, 1.09);
  const gold = "#e6a94e";
  const neck = scoop(0.644, 0.016);
  /** こしの 下の ふち（またの 所が 下がる）。 */
  const hem = (x: number) => 0.2545 - 0.0125 * Math.cos(2 * x);
  /** 前と 後ろの すそは、足の 太さまで 内へ 入れる（段を 作らない）。 */
  const tuck = (x: number) => 0.0015 - 0.0085 * Math.abs(Math.cos(x)) ** 2.6;
  const at = over(front(t), 0.0125);
  const back = over(rear(t), 0.0125);
  // こしの 上の ふち。むね当てと せなか当ては、ここの 点から そのまま 上へ のびる（1まいの 布に 見える）
  const WAIST = 0.388;
  const N = { far: 16, normal: 22, close: 32 }[detailNow()];
  const K = { far: 3, normal: 4, close: 6 }[detailNow()];
  const wide = (K / N) * TAU;
  /** 当て布の はば: こしでは wide、上は top（丸く せまく なる）。 */
  const slope = (top: (y: number) => number, y1: number) => (y: number) =>
    lerp(wide, top(y), smoothstep(y, WAIST, y1) ** 0.72);
  const inner = Array.from({ length: 2 * K - 1 }, (_, i) => (i + 1) / (2 * K));
  const bib = slope((y) => angleAt(t, 0.068 - 0.008 * smoothstep(y, 0.43, 0.54), y), 0.452);
  // かたひも（[角度, 高さ]）: むねの 金具 → 肩の 上 → せなかで ×
  const strap = path2([
    [0.47, 0.518],
    [0.52, 0.555],
    [0.66, 0.588],
    [0.98, 0.612],
    [1.45, 0.622],
    [1.95, 0.617],
    [2.4, 0.595],
    [2.75, 0.552],
    [3.02, 0.495],
    [3.22, 0.43],
  ]);
  const body = trunk(
    cloth,
    [loft(t, base(cloth.c, neck, 0.34).slice(1), cloth.c, 22)],
    [
      throat(t, skin),
      crew(t, neck, tone(tee, 0.95), 0.0088, 14),
      // こしの まわり
      loft(
        t,
        [
          // すそは ズボンの 足へ なめらかに つながる（ふくらませない）
          [(x) => hem(x) + 0.004, (x) => tuck(x) - 0.007, tone(color, 0.8)],
          [hem, (x) => tuck(x) - 0.001, color],
          [(x) => hem(x) + 0.005, tuck, color],
          [0.302, 0.0008, color],
          [0.345, 0.0045, color],
          [WAIST, 0.0085, color],
          [WAIST + 0.004, 0.0085, lit],
          [WAIST + 0.0075, 0.001, tone(color, 0.6)],
        ],
        color,
        22,
        { us: Array.from({ length: N + 1 }, (_, i) => i / N) },
      ),
      panel(
        t,
        [
          [WAIST, 0.0085, color],
          [WAIST + 0.01, 0.0105, color],
          [WAIST + 0.026, 0.012, color],
          [0.45, 0.0125, color],
          [0.532, 0.0125, color],
          [0.545, 0.011, lit],
          [0.548, 0.002, tone(color, 0.6)],
        ],
        bib,
        color,
        0,
        { inner },
      ),
      panel(
        t,
        [
          [WAIST, 0.0085, color],
          [WAIST + 0.012, 0.0105, color],
          [0.425, 0.012, color],
          [0.444, 0.0105, lit],
          [0.447, 0.002, tone(color, 0.6)],
        ],
        slope(() => 0.34, 0.446),
        color,
        0,
        { mid: Math.PI, inner },
      ),
      // 布の さかいは ぬい目 1本
      ...stitch(over(round(t), 0.0092), line([0, WAIST - 0.004], [TAU, WAIST - 0.004]), 36, gold, {
        sx: 0.17,
        lift: 0.001,
      }),
      // むねの ポケットと ぬい目
      patch(at, [0, 0.466], [0.043, 0.036], tone(color, 1.03), {
        fat: 0.0055,
        bend: (x, y): P2 => [x * (1 + 0.05 * y), y < -0.4 ? y - 0.14 * (1 - Math.abs(x)) : y],
      }),
      ...stitch(over(at, 0.0045), line([-0.035, 0.49], [0.035, 0.49]), 7, gold),
      ...stitch(over(at, 0.0008), line([-0.052, 0.534], [0.052, 0.534]), 9, gold),
      ...badge(a, over(at, 0.0045), [0, 0.459], 0.055),
      // かたひも（後ろで ×）
      ...both(() =>
        band(
          over(round(t), (y) => 0.0075 + 0.004 * (1 - smoothstep(y, 0.45, 0.6))),
          strap,
          0.0135,
          lit,
          11,
          { fat: 0.006, sx: 0.105 },
        ),
      ),
      ...both(() =>
        patch(over(at, 0.0035), [0.054, 0.52], [0.0155, 0.0125], gold, {
          fat: 0.0045,
          corner: 3,
          cols: 8,
        }),
      ),
      ...small(() => both(() => bead(over(at, 0.008), [0.054, 0.52], 0.0068, "#fff0c4", 0.001))),
      // わきの ボタン
      ...small(() => both(() => bead(over(round(t), 0.0095), [1.25, 0.366], 0.0078, gold))),
      ...small(() => both(() => bead(over(round(t), 0.0085), [1.25, 0.334], 0.0078, gold))),
      // こしの ポケット
      ...both(() =>
        band(
          over(front(t), 0.0105),
          path2([
            [0.064, 0.372],
            [0.074, 0.344],
            [0.11, 0.33],
          ]),
          0.0026,
          gold,
          5,
          { kind: "line", fat: 0.0018 },
        ),
      ),
      ...small(() =>
        both(() =>
          patch(over(back, -0.0045), [0.062, 0.328], [0.03, 0.03], lit, { fat: 0.006, cols: 8 }),
        ),
      ),
    ],
  );
  // 正座を 後ろから 見ると またの 口が 見えるので、丸い おしりで ふさぐ
  const { sit } = body[1]!;
  sit!.userData.seiza = () => {
    const seat = grid(
      (u, v) => {
        const p = onBody(t, u * TAU, 0.27, -0.02);
        const k = v ** 0.35;
        return new Vector3(p.x * k, 0.27 - 0.036 * (1 - v ** 3), p.z * k);
      },
      14,
      3,
      { loop: true, color },
    );
    return join([sit!.clone(), seat]);
  };
  return [
    ...body,
    ...arms(
      cloth,
      skin,
      () => [
        limb(
          [...shoulder(0.004), [0.3, 0.0065], ...sleeveEnd(0.5, 0.0065, 0.005, cloth.c)],
          cloth.c,
        ),
      ],
      () => [],
      0.34,
    ),
    // ズボン（すそを 折り返す）
    ...sides("leg", () => [
      baggy(color),
      turnUp(0.068, 0.105, 0.059, tone(color, 1.3)),
      // すその 口を ふさぐ（正座を 後ろから 見ても 中が 見えない）
      grid(
        (u, v) => {
          const a = u * TAU;
          return new Vector3(Math.sin(a) * 0.056 * v, 0.079 - HIP, Math.cos(a) * 0.06 * v);
        },
        9,
        1,
        { loop: true, color: tone(color, 0.7) },
      ),
    ]),
  ];
}

/** エプロン: まくった シャツの 上に、丸い むね当てと 大きい ポケット。後ろで ちょうむすび。 */
export function apron(a: PartArgs): Piece[] {
  const { t, color, skin } = a;
  const shirt = a.color2 ?? "#fff6e8";
  const cloth = clothOf(a, { weave: "pin", tile: 0.8 }, shirt, tone(shirt, 0.86));
  const lit = tone(color, 1.09);
  const hem = 0.196;
  const lift = (y: number) => lerp(0.034, 0.0115, smoothstep(y, hem, 0.36));
  // わきへ 行くほど 体に そう（後ろから うらが 見えない）
  const flare = (l: number) => (p: number) => lerp(l, 0.011, smoothstep(Math.abs(p), 0.5, 1.4));
  const list: Ring[] = [
    [hem + 0.008, flare(0.02), tone(color, 0.55)],
    [hem, flare(0.032), tone(color, 0.85)],
    [hem + 0.004, flare(0.0365), color],
    [0.255, flare(0.0255), color],
    [0.315, flare(0.016), color],
    ...[0.37, 0.383, 0.396, 0.41, 0.428, 0.45, 0.53].map((y): Ring => [y, 0.0118, color]),
    [0.545, 0.0105, lit],
    [0.548, 0.002, tone(color, 0.6)],
  ];
  const edge = (y: number) => lerp(1.5, angleAt(t, 0.068, y), smoothstep(y, 0.366, 0.448) ** 0.8);
  const at = over(front(t), 0.012);
  const strap = path2([
    [0.056, 0.537],
    [0.063, 0.572],
    [0.066, 0.598],
    [0.064, 0.612],
  ]);
  return [
    ...trunkLong(
      t,
      cloth,
      [
        loft(
          t,
          [...hemRoll(0.266, 0.002, 0.005, cloth.c), ...chest(0.266, scoop(0.64, 0.01))],
          cloth.c,
          22,
        ),
      ],
      [
        throat(t, skin),
        ...collar(
          t,
          [
            [0, [0.1, 0.64, 0.005], [0.2, 0.604, 0.012]],
            [0.13, [0.26, 0.644, 0.006], [0.52, 0.59, 0.017]],
            [0.34, [0.95, 0.655, 0.007], [1.02, 0.62, 0.018]],
            [0.66, [2, 0.662, 0.007], [2, 0.628, 0.018]],
            [1, [Math.PI, 0.662, 0.007], [Math.PI, 0.63, 0.017]],
          ],
          shirt,
          { fat: 0.006 },
        ),
        panel(t, list, edge, color, 14, { sink: 0.0062 }),
        ...both(() =>
          band(
            over(front(t), (y: number) => 0.0075 - 0.006 * smoothstep(y, 0.585, 0.615)),
            strap,
            0.0115,
            lit,
            5,
            { fat: 0.0065 },
          ),
        ),
        // 後ろの ひもと ちょうむすび
        loft(
          t,
          [
            [0.364, 0.004, tone(lit, 0.62)],
            [0.366, 0.0115, lit],
            [0.386, 0.0115, lit],
            [0.388, 0.004, tone(lit, 0.62)],
          ],
          lit,
          14,
          { from: 1.35, to: TAU - 1.35 },
        ),
        ...ribbon(over(rear(t), 0.011), [0, 0.374], 0.042, lit, { tail: 0.075 }),
        // 大きい ポケット（まん中で 2つに 分かれる）と ペン
        ...(["#4a90d9", "#e8576c"] as const).map((c, i) => {
          const p = at(0.052 + i * 0.017, 0.366, 0.006);
          return ball([p.x, p.y, p.z], [0.0055, 0.026, 0.0055], 6, 4, { e: 0.6, color: c });
        }),
        patch(
          over(front(t), (y) => lift(y) + 0.002),
          [0, 0.31],
          [0.088, 0.044],
          tone(color, 1.03),
          { fat: 0.0075, corner: 6, cols: 18 },
        ),
        band(
          over(front(t), (y) => lift(y) + 0.0085),
          line([-0.083, 0.345], [0.083, 0.345]),
          0.0052,
          shirt,
          8,
          { fat: 0.0045 },
        ),
        ...stitch(
          over(front(t), (y) => lift(y) + 0.0088),
          line([0.012, 0.272], [0.012, 0.336]),
          6,
          shirt,
        ),
        ...stitch(over(at, 0.0004), line([-0.054, 0.53], [0.054, 0.53]), 9, shirt),
        ...badge(a, at, [0, 0.462], 0.085),
        ...(a.mark === "none"
          ? small(() => [
              bead(at, [0.056, 0.533], 0.007, GOLD),
              bead(at, [-0.056, 0.533], 0.007, GOLD),
            ])
          : []),
      ],
      { y: hem, lift: 0.004, color: tone(color, 0.8) },
    ),
    ...arms(
      cloth,
      skin,
      () => [
        limb([...shoulder(0.003), [0.36, 0.005], [0.5, 0.006]], cloth.c),
        limb(
          [
            [0.475, 0.004, tone(cloth.c, 0.68)],
            [0.482, 0.0125, cloth.c],
            [0.57, 0.0125, cloth.c],
            [0.59, 0.007, tone(cloth.c, 0.86)],
            [0.55, -0.002, tone(cloth.c, 0.6)],
          ],
          cloth.c,
        ),
      ],
      () => [],
      0.45,
    ),
  ];
}

/** はっぴ: 太い えり・ぎざぎざの すそ・帯・せなかの 丸い しるし・広い そで。 */
export function happi(a: PartArgs): Piece[] {
  const { t, color, skin, shirt } = a;
  const pale = a.color2 ?? "#fff6e6";
  const navy = tone(color, 0.42);
  const red = "#e2553f";
  const far = detailNow() === "far";
  const cloth = clothOf(a, { weave: "jersey" });
  const hem = 0.226;
  const rings: Ring[] = [
    ...hemRoll(hem, 0.017, 0.0055, cloth.c),
    [0.3, 0.013],
    [0.372, 0.0085],
    [0.44, 0.0095],
    [0.535, 0.008],
    [0.605, 0.012],
    [0.634, 0.007],
  ];
  const lift = surface(rings);
  const at = over(front(t), (y) => lift(y) + 0.002);
  const x = (y: number) => 0.027 + 0.027 * smoothstep(y, 0.37, 0.63);
  const edge = (v: number): P2 => {
    const y = lerp(hem + 0.004, 0.634, v);
    return [x(y) + 0.007, y];
  };
  // すその 三角の もよう: 同じ 大きさの 三角を 同じ 間で ならべ、上と 下を 白い 線で とじる
  const teeth = far ? 10 : 20;
  const [from, to] = [0.3, TAU - 0.3];
  const [y0, y1] = [hem + 0.0165, hem + 0.036];
  const trim = (rows: Ring[], n: number) =>
    loft(t, rows, pale, n, { from, to, us: Array.from({ length: n + 1 }, (_, i) => i / n) });
  const rule = (y: number, w: number) =>
    trim(
      [
        [y - w, lift(y - w) + 0.0032, pale],
        [y + w, lift(y + w) + 0.0032, pale],
      ],
      far ? 8 : 14,
    );
  // 山と 谷は、まわりの 点と そろえる
  const peak = (p: number) => Math.round(((p - from) / (to - from)) * teeth * 2) % 2 === 1;
  const crest = over(rear(t), (y) => lift(y) + 0.0005);
  /** 帯の 浮き: 布の 上 5mm。うでと 当たる 横は うすく、太い えりの 上は 少し 高く。 */
  const obi = (l: number) => (p: number) =>
    l -
    0.0035 * Math.abs(Math.sin(p)) ** 6 +
    0.0075 * (1 - smoothstep(Math.abs(turn(p)), 0.3, 0.75));
  return [
    ...trunk(
      cloth,
      [openLoft(t, rings, x, x, cloth.c, 22, { fat: 0.004 })],
      [
        ...innerTee(t, shirt, skin, 0.62, 0.262),
        trim(
          [
            [y0, lift(y0) + 0.0032, pale],
            [(p) => (peak(p) ? y1 : y0 + 0.0004), (p) => lift(peak(p) ? y1 : y0) + 0.0032, pale],
          ],
          teeth * 2,
        ),
        rule(hem + 0.0125, 0.0024),
        ...(far ? [] : [rule(hem + 0.0415, 0.0019)]),
        // 太い えり（こい 色に、2つ目の 色の もよう）
        ...both(() => band(at, edge, 0.0195, navy, 9, { fat: 0.0085 })),
        ...[1, -1].flatMap((k) =>
          stitch(over(at, 0.0092), (v) => [k * edge(v)[0], edge(v)[1]], far ? 7 : 11, pale, {
            w: 0.0125,
            fill: 0.44,
            lift: 0,
          }),
        ),
        loft(
          t,
          [
            [0.606, 0.011, tone(navy, 0.66)],
            [0.61, 0.021, navy],
            [0.637, 0.0185, navy],
            [0.65, 0.0135, tone(navy, 1.06)],
            [0.652, 0.003, tone(navy, 0.7)],
          ],
          navy,
          14,
          { from: 0.82, to: TAU - 0.82 },
        ),
        // 帯: はば 4.5cm の やわらかい 布。結び目は 横
        loft(
          t,
          [
            [0.344, 0.006, tone(red, 0.62)],
            [0.3465, obi(0.0142), tone(red, 0.92)],
            [0.3675, obi(0.0172), tone(red, 1.07)],
            [0.3895, obi(0.0142), tone(red, 0.96)],
            [0.392, 0.006, tone(red, 0.62)],
          ],
          red,
          18,
        ),
        ...ribbon(over(front(t), 0.0225), [0.064, 0.37], 0.034, tone(red, 1.1), { tail: 0.07 }),
        // せなかの 丸い しるし
        disk(crest, [0, 0.495], 0.069, pale, 0.0035, far ? 9 : 18),
        ...(a.mark === "none"
          ? [
              patch(over(crest, 0.0034), [0, 0.495], [0.053, 0.053], color, {
                fat: 0.0018,
                corner: 2,
                cols: 14,
              }),
              ...Array.from({ length: far ? 0 : 5 }, (_, i) => {
                const g = (i / 5) * TAU;
                return patch(
                  over(crest, 0.005),
                  [Math.sin(g) * 0.024, 0.495 + Math.cos(g) * 0.024],
                  [0.0165, 0.0165],
                  pale,
                  { fat: 0.0022, corner: 2, cols: 5 },
                );
              }),
              bead(over(crest, 0.0065), [0, 0.495], 0.0092, red, 0.0005),
            ]
          : badge(a, over(crest, 0.0028), [0, 0.495], 0.092)),
      ],
    ),
    ...arms(
      cloth,
      skin,
      () => [
        limb(
          [
            [0, 0],
            [0.03, 0],
            [0.1, 0.006],
            [0.22, 0.011],
            [0.42, 0.0155],
            [0.6, 0.0195],
            [0.625, 0.017, tone(cloth.c, 0.8)],
            [0.58, 0.004, tone(cloth.c, 0.5)],
          ],
          cloth.c,
          11,
        ),
      ],
      () => [
        limb(
          [
            [0.545, 0.0165, tone(pale, 0.8)],
            [0.548, 0.0205, pale],
            [0.6, 0.0218, pale],
            [0.603, 0.0185, tone(pale, 0.8)],
          ],
          pale,
          11,
        ),
      ],
      0.42,
    ),
  ];
}

/** ふくらんだ 半そでと、しぼった そで口。 */
const puffSleeve = (c: string, fat = 0.013) =>
  limb(
    [
      [0, 0.001],
      [0.03, 0.004],
      [0.1, fat],
      [0.22, fat * 1.25],
      [0.34, (x) => fat * 1.05 + 0.002 * Math.cos(5 * x)],
      [0.43, 0.001, tone(c, 0.82)],
    ],
    c,
    11,
  );

/** ワンピース: 丸えり・こしの リボン・水玉の ふわっと 広がる すそ・すその 下に 白い フリル。 */
export function onepiece(a: PartArgs): Piece[] {
  const { t, color, skin } = a;
  const pale = a.color2 ?? "#fff5ea";
  const cloth = clothOf(a, { weave: "dots", tile: 1 }, color, pale);
  const at = over(front(t), 0.005);
  const hem = 0.158;
  const skirt = { hem, top: 0.378, wide: 0.05, folds: 11, amp: 0.0085 };
  return [
    ...trunkLong(
      t,
      cloth,
      [
        loft(
          t,
          [
            [0.366, 0.001, tone(cloth.c, 0.8)],
            [0.4, 0.0055],
            [0.47, 0.0045],
            [0.555, 0.005],
            [0.602, 0.0075],
            [scoop(0.64, 0.01), 0.0015],
          ],
          cloth.c,
          22,
        ),
        gather(t, skirt, cloth.c),
      ],
      [
        throat(t, skin),
        ...collar(t, ROUND_COLLAR, pale, { fat: 0.007, us: ROUND_STEPS }),
        gather(
          t,
          { ...skirt, hem: hem - 0.017, top: 0.24, wide: 0.0425, rows: 1 },
          tone(pale, 0.98),
        ),
        // こしの リボン
        loft(
          t,
          [
            [0.362, 0.003, tone(pale, 0.66)],
            [0.366, 0.0115, pale],
            [0.386, 0.0115, pale],
            [0.39, 0.003, tone(pale, 0.66)],
          ],
          pale,
          22,
        ),
        ...ribbon(over(front(t), 0.012), [0.05, 0.376], 0.032, pale, { tail: 0.056 }),
        ...ribbon(over(rear(t), 0.0115), [0, 0.378], 0.05, pale, { tail: 0.085 }),
        ...[0.545, 0.495, 0.445].map((y) => bead(at, [0, y], 0.0072, pale, 0.003)),
      ],
      { y: hem, lift: 0.045, color: pale },
    ),
    ...arms(
      cloth,
      skin,
      () => [puffSleeve(cloth.c)],
      () => [
        limb(
          [
            [0.415, 0.001, tone(pale, 0.7)],
            [0.42, 0.007, pale],
            [0.465, 0.0075, pale],
            [0.475, 0.001, tone(pale, 0.7)],
          ],
          pale,
        ),
      ],
      0.36,
    ),
  ];
}

/** ジャンパースカート: うねの ある 布・太い かたひもと 大きい ボタン。中は 丸えりの ブラウス。 */
export function pinafore(a: PartArgs): Piece[] {
  const { t, color, skin } = a;
  const white = a.color2 ?? "#fff4e6";
  const cloth = clothOf(a, { weave: "cord", tile: 0.9 });
  const c = cloth.c;
  const lit = tone(color, 1.12);
  const at = over(front(t), 0.011);
  const hem = 0.16;
  const skirt = { hem, top: 0.384, wide: 0.044, folds: 9, amp: 0.011, base: 0.0055 };
  const strap = path2([
    [0.056, 0.5],
    [0.062, 0.55],
    [0.069, 0.59],
    [0.069, 0.606],
  ]);
  const bib: Ring[] = [
    [0.37, 0.0085, c],
    [0.42, 0.0105, c],
    [0.505, 0.0105, c],
    [0.52, 0.009, tone(c, 1.06)],
    [0.524, 0.001, tone(c, 0.6)],
  ];
  const wide = (y: number) => angleAt(t, lerp(0.118, 0.072, smoothstep(y, 0.38, 0.5)), y);
  return [
    ...trunkLong(
      t,
      cloth,
      [...[0, Math.PI].map((mid) => panel(t, bib, wide, c, 11, { mid })), gather(t, skirt, c)],
      [
        throat(t, skin),
        loft(
          t,
          base(white, scoop(0.64, 0.01), 0.37)
            .slice(0, 1)
            .concat([
              [0.44, 0.0035],
              [0.555, 0.0045],
              [0.602, 0.0075],
              [scoop(0.64, 0.01), 0.0015],
            ]),
          white,
          20,
        ),
        ...collar(t, ROUND_COLLAR, tone(white, 1.02), { fat: 0.0068, us: ROUND_STEPS }),
        // こしの 帯
        loft(
          t,
          [
            [0.364, 0.005, tone(lit, 0.6)],
            [0.368, 0.0145, lit],
            [0.39, 0.0145, lit],
            [0.394, 0.004, tone(lit, 0.6)],
          ],
          lit,
          22,
        ),
        ...both(() =>
          band(
            over(front(t), (y: number) => 0.0075 - 0.006 * smoothstep(y, 0.555, 0.59)),
            strap,
            0.0155,
            lit,
            5,
            { fat: 0.0045 },
          ),
        ),
        ...both(() => band(over(rear(t), 0.0075), strap, 0.0155, lit, 4, { fat: 0.0045 })),
        ...both(() => disk(over(at, 0.004), [0.057, 0.504], 0.0118, GOLD)),
        ...ribbon(over(front(t), 0.017), [0, 0.6], 0.027, "#d8576c", { tail: 0.045 }),
        ...both(() =>
          patch(
            over(front(t), (y) => gatherLift(skirt)(y) - 0.002),
            [0.078, 0.306],
            [0.029, 0.027],
            lit,
            { fat: 0.0065, cols: 12 },
          ),
        ),
      ],
      { y: hem, lift: 0.045, color },
    ),
    ...arms(
      { c: white },
      skin,
      () => [],
      () => [
        limb(
          [
            [0, 0.001],
            [0.03, 0.003],
            [0.1, 0.0095],
            [0.24, 0.0115],
            [0.42, 0.008],
            [0.62, 0.009],
            [0.79, (x) => 0.014 + 0.002 * Math.cos(5 * x)],
            [0.87, (x) => 0.0115 + 0.002 * Math.cos(5 * x)],
            [0.905, 0, tone(white, 0.8)],
          ],
          white,
          11,
        ),
        limb(
          [
            [0.895, -0.001, tone(white, 0.7)],
            [0.905, 0.0055, tone(white, 1.02)],
            [0.99, 0.0055, tone(white, 1.02)],
            [1.02, 0.001, tone(white, 0.84)],
            [0.98, -0.008, tone(white, 0.6)],
          ],
          white,
        ),
        ...small(() => [bead(armSeat(0.005), [0.6, -0.945], 0.0062, GOLD)]),
      ],
    ),
  ];
}
