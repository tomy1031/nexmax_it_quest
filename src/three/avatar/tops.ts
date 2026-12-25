import type { CasualStyle } from "@/lib/store";
import { handAndCuff, sleeve, type Sleeve } from "@/three/avatar/body";
import type { P2 } from "@/three/avatar/form";
import { neck, shell, soft } from "@/three/avatar/sew";
import { duffle, puffer, raincoat, trench } from "@/three/avatar/tops-coats";
import { bomber, denim, jacket, trackJacket, varsity } from "@/three/avatar/tops-jackets";
import {
  cardigan,
  hoodie,
  knit,
  knitVest,
  sweatshirt,
  turtleneck,
} from "@/three/avatar/tops-knits";
import { apron, happi, onepiece, overalls, pinafore } from "@/three/avatar/tops-special";
import {
  blouse,
  borderTee,
  checkShirt,
  polo,
  raglan,
  shirt,
  tshirt,
} from "@/three/avatar/tops-shirts";
import {
  on,
  sides,
  type HairClear,
  type PartArgs,
  type PartTable,
  type Piece,
} from "@/three/avatar/types";

/** ただの 胴（Tシャツ・着ぐるみ・寝巻き など）。print = もようを 貼る。 */
export const plain = (a: PartArgs, color: string, skin = a.skin, print = true): Piece[] => [
  on(
    "body",
    [
      soft([
        shell(
          a.t,
          () => 0.272,
          0.652,
          () => 0.003,
          color,
          24,
          7,
        ),
      ]),
    ],
    { print },
  ),
  on("body", [soft([neck(a.t, skin)])]),
];

/** 袖（左右）。もようは 布の 所だけに 貼る。 */
export const arms = (kind: Sleeve, color: string, cuff: string, hand: string): Piece[] => [
  ...sides("arm", () => [sleeve(kind, color)], { print: true }),
  ...sides("arm", () => handAndCuff(kind, cuff, hand)),
];

/** フードは 長い 髪が よける。 */
const HOOD = { y: [0.55, 0.66], out: 0.055, back: true } as const satisfies HairClear;
/** 厚い 上着・大きい えり。 */
const THICK = { y: [0.3, 0.665], out: 0.03, back: true } as const satisfies HairClear;
/** ひざ上の コートの すその 高さ・すそと こしの 浮き（tops-coats.ts の coat と 同じ 数字）。 */
const coat = (hem: number, wide: number, waist: number): P2[] => [
  [hem, wide],
  [(hem + 0.35) / 2, (wide + waist) / 2],
  [0.348, waist],
];

/**
 * ふだんの 上着（casualStyle）。1つ = 関数 1つ + この 表の 1行。
 * markAt = むねの しるし（topMark）を 出す 所。clear = 長い 髪が よける 厚み。whole = 下の 服まで つながる 服。
 * cover = スカートを 内がわに おさえる 長い コート。
 */
export const TOPS: PartTable<CasualStyle> = {
  puffer: { make: puffer, clear: THICK },
  trench: { make: trench, clear: THICK, cover: coat(0.186, 0.036, 0.008) },
  duffle: { make: duffle, clear: HOOD, cover: coat(0.186, 0.033, 0.018) },
  raincoat: { make: raincoat, clear: HOOD, cover: coat(0.184, 0.05, 0.022) },
  overalls: { make: overalls, whole: true },
  // すそが スカートより 上に ある 服も、上に 出る 所だけ おさえる
  apron: { make: apron, cover: coat(0.196, 0.032, 0.0115) },
  happi: { make: happi, clear: THICK, cover: coat(0.226, 0.018, 0.0085) },
  onepiece: { make: onepiece, whole: true },
  pinafore: { make: pinafore, whole: true },
  denim: { make: denim, clear: THICK },
  bomber: { make: bomber },
  varsity: { make: varsity, markAt: { x: 0.068, y: 0.488, size: 0.075 } },
  trackJacket: { make: trackJacket },
  borderTee: { make: borderTee },
  raglan: { make: raglan, markAt: { x: 0, y: 0.462, size: 0.09 } },
  shirt: { make: shirt },
  checkShirt: { make: checkShirt },
  blouse: { make: blouse },
  polo: { make: polo },
  sweatshirt: { make: sweatshirt, markAt: { x: 0, y: 0.47, size: 0.09 } },
  knit: { make: knit },
  turtleneck: { make: turtleneck },
  knitVest: { make: knitVest },
  hoodie: { make: hoodie, clear: HOOD, markAt: { x: 0, y: 0.462, size: 0.1 } },
  cardigan: { make: cardigan },
  tshirt: { make: tshirt, markAt: { x: 0, y: 0.47, size: 0.085 } },
  jacket: { make: jacket },
};
