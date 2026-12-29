import type {
  AvatarConfig,
  BagStyle,
  BottomStyle,
  CasualStyle,
  CheekStyle,
  FaceShape,
  Figure,
  GlassesStyle,
  HairStyle,
  HairTip,
  ShoeType,
  SocksStyle,
  SuitNeck,
  TopMark,
  TopPattern,
} from "@/lib/store";
import { START, idsOf, known } from "@/three/avatar/catalog";
import { wornFaceShape } from "@/three/avatar/head";

/**
 * 保存した 設定 → いま 身に つけて いる 物。古い 保存データの 読みかえと、
 * 「スーツでは かばんを 出さない」などの 着方の 決まりは、全部 ここに 書く。形は 作らない。
 */

/** くつの形（tomy さん 2026-11-23「靴もかわぐつ、スニーカー、サンダルを選べるように」）。 */
export function shoeTypeOf(cfg: AvatarConfig): ShoeType {
  const own = known("shoeType", cfg.shoeType);
  if (own) return own;
  if (cfg.outfit === "suit" || cfg.outfit === "santa") return "leather";
  return cfg.outfit === "aloha" ? "sandal" : "sneaker";
}
/** めがねの形（古い保存データの glasses: boolean とも互換）。 */
export function glassesStyleOf(cfg: AvatarConfig): GlassesStyle {
  if (cfg.glassesStyle) return known("glassesStyle", cfg.glassesStyle) ?? "none";
  return cfg.glasses ? "round" : "none";
}
/** バッグの形（古い保存データの bag: boolean とも互換）。 */
export function bagStyleOf(cfg: AvatarConfig): BagStyle {
  if (cfg.bagStyle) return known("bagStyle", cfg.bagStyle) ?? "none";
  return cfg.bag === false ? "none" : "backpack";
}
/** ほっぺの形（古い保存データの blush: boolean とも互換）。 */
export function cheekOf(cfg: AvatarConfig): CheekStyle {
  if (cfg.cheek) return known("cheek", cfg.cheek) ?? "none";
  return cfg.blush === false ? "none" : "round";
}
/** ふだんの服の 上着の形（f だけの 服を 男の人の 体で 読んだら、Tシャツ）。 */
export function casualStyleOf(cfg: AvatarConfig): CasualStyle {
  const id = known("casualStyle", cfg.casualStyle) ?? "hoodie";
  return idsOf("casualStyle", cfg.figure).includes(id) ? id : "tshirt";
}
const SKIRTS: readonly BottomStyle[] = ["flare", "pleat", "tight", "long"];
/** 下の服（男性はズボン。女性はスカートかズボン）。 */
export function bottomOf(cfg: AvatarConfig): "pants" | "skirt" {
  if (cfg.figure !== "f" || cfg.outfit === "kigurumi") return "pants";
  if (cfg.bottom) return cfg.bottom;
  if (cfg.bottomStyle && cfg.outfit === "casual")
    return SKIRTS.includes(cfg.bottomStyle) ? "skirt" : "pants";
  return cfg.outfit === "suit" || cfg.outfit === "santa" ? "skirt" : "pants";
}
/** 下の 服の 形。bottom（ズボン・スカート）と 合わない 形は 使わない。スーツは まっすぐな ズボンか タイトスカート。 */
export function bottomStyleOf(cfg: AvatarConfig): BottomStyle {
  const skirt = bottomOf(cfg) === "skirt";
  if (cfg.outfit === "aloha") return "shorts";
  if (cfg.outfit === "casual") {
    const own = known("bottomStyle", cfg.bottomStyle);
    if (own && SKIRTS.includes(own) === skirt) return own;
  }
  if (!skirt) return "slim";
  return cfg.outfit === "suit" ? "tight" : "flare";
}
/** スーツの 首もと。選んで いない 人は 前と 同じ: 男の人は ネクタイ。女の人は、首もとの かざりが あるか
 * ネクタイの 色が 上着と 同じ なら えりを 開き、ちがう 色なら その 色の 小さい スカーフ。 */
export function suitNeckOf(cfg: AvatarConfig): SuitNeck {
  const own = known("suitNeck", cfg.suitNeck);
  // えりなしの 上着は「なし」が もう 丸い 首
  if (own === "inner" && cfg.suitStyle === "noCollar") return "open";
  if (own) return own;
  if (cfg.figure !== "f") return "tie";
  if (cfg.neckwear && cfg.neckwear !== "none") return "open";
  return cfg.tie.toLowerCase() === cfg.suit.toLowerCase() ? "open" : "scarf";
}

/** サンタの 服の 赤と、スカートの ときの 白い タイツ（tomy さん 2026-12-12「変な服」）。 */
export const SANTA_RED = "#d33b3b";
const SANTA_TIGHTS = "#f6f1e8";
const SUIT_TIGHTS = "#3b302c";
/** 着ぐるみの 体と 手足の 色（足の うらにも 使う）。 */
export const KIG_BODY: Partial<Record<string, readonly [main: string, limb?: string]>> = {
  bear: ["#a4714b"],
  cat: ["#f4ece2"],
  rabbit: ["#f4e9e3"],
  panda: ["#f1ede8", "#3a3b45"],
  frog: ["#7ccb7e"],
  shiba: ["#cf9c64"],
  penguin: ["#4d6484"],
  fox: ["#e8763c"],
  dino: ["#86cf8a"],
  elephant: ["#a9bfdc"],
  chick: ["#ffdc62"],
  tiger: ["#f8b04a"],
  sheep: ["#f3e9da"],
  shark: ["#7fa6c6"],
};
/**
 * くつしたの 色（座敷で くつを ぬいだ とき。docs/design/08_ランチと飲み会.md §3-5）。
 * スーツの スカートは 足と 同じ ストッキングの 色。スーツは こい 紺。ふだんの 服は 白。
 * 寝巻きは はだし（はだの 色）。着ぐるみは 足の 色。
 */
export function socksColorOf(cfg: AvatarConfig): string {
  if (cfg.outfit === "pajama" || cfg.outfit === "aloha" || cfg.outfit === "yukata") return cfg.skin;
  if (cfg.outfit === "kigurumi") {
    const [main, limb] = KIG_BODY[cfg.kigurumi ?? "bear"] ?? KIG_BODY.bear!;
    return limb ?? main;
  }
  const skirt = bottomOf(cfg) === "skirt";
  if (cfg.outfit === "suit") return skirt ? SUIT_TIGHTS : "#2b303c";
  if (cfg.outfit === "santa") return skirt ? SANTA_TIGHTS : SANTA_RED;
  if (cfg.socks === "none") return cfg.skin;
  return cfg.socksColor ?? "#efede6";
}

/** 形の 種類（組の 表 1つに 1つ）。 */
export type WornKind =
  | "top"
  | "suit"
  | "costume"
  | "kigurumi"
  | "bottom"
  | "shoe"
  | "bag"
  | "neckwear"
  | "hat"
  | "glasses"
  | "accessory";
export interface WornPart {
  kind: WornKind;
  id: string;
  color: string;
  color2?: string;
}
/** 身に つけて いる 物の まとめ（これが 同じ なら 形も 同じ。形を ためる 鍵に なる）。 */
export interface Worn {
  parts: WornPart[];
  figure: Figure;
  skin: string;
  shirt: string;
  tie: string;
  face: FaceShape;
  neck: SuitNeck;
  /** はだの 見える 足の 色（はだか タイツ）。 */
  legs: string;
  socks: SocksStyle;
  socksColor: string;
  pattern: TopPattern;
  mark: TopMark;
  /** 着ぐるみは 髪を かくす。 */
  hair: HairStyle | null;
  hairColor: string;
  tip: HairTip;
  hair2: string;
}

/** 前からの 4つの 服は、2つ目の 色を 選んで いなければ 前と 同じ 色の 決め方を する。 */
const OLD_TOPS: readonly CasualStyle[] = ["hoodie", "cardigan", "tshirt", "jacket"];
const SHOE_COLOR = "#f4f4f2";
/** 着ぐるみの フードの 上に のせられる 物。 */
const OVER_HOOD = ["crown", "flowerCrown", "headphones"];

const OUTFITS: readonly string[] = [
  "suit",
  "casual",
  "kigurumi",
  "pajama",
  "aloha",
  "santa",
  "yukata",
];
export function wear(cfg: AvatarConfig): Worn {
  const outfit = OUTFITS.includes(cfg.outfit) ? cfg.outfit : "casual";
  const kig = outfit === "kigurumi";
  const casual = outfit === "casual";
  const parts: WornPart[] = [];
  const add = (kind: WornKind, id: string | null | undefined, color: string, color2?: string) => {
    if (id && id !== "none") parts.push({ kind, id, color, color2 });
  };
  const skirt = bottomOf(cfg) === "skirt";
  // スーツに ちょうネクタイ: ふつうの ネクタイは シャツと 同じ 色に して、前立てに 見せる（ボタンは neckwear.ts）
  const bow = outfit === "suit" && cfg.neckwear === "bowtie";

  // 上着・下の 服
  if (outfit === "suit")
    add("suit", known("suitStyle", cfg.suitStyle) ?? "single", cfg.suit, cfg.coat2);
  else if (casual) {
    const id = casualStyleOf(cfg);
    add(
      "top",
      id,
      cfg.coat,
      cfg.coat2 ?? (OLD_TOPS.includes(id) ? undefined : START.casualStyle?.[id]?.[1]),
    );
  } else if (kig) add("kigurumi", known("kigurumi", cfg.kigurumi) ?? "bear", "#ffffff");
  else
    add("costume", outfit, outfit === "pajama" ? (cfg.pajama ?? "#a9cdeb") : cfg.coat, cfg.pants);
  if (!kig && outfit !== "yukata") {
    const pants =
      outfit === "suit"
        ? cfg.suit
        : outfit === "santa"
          ? SANTA_RED
          : outfit === "pajama"
            ? (cfg.pajama ?? "#a9cdeb")
            : cfg.pants;
    add("bottom", outfit === "pajama" ? "slim" : bottomStyleOf(cfg), pants);
  }
  // くつ（寝巻きは はだし・着ぐるみは 着ぐるみの 足）
  if (!kig && outfit !== "pajama") {
    const st = shoeTypeOf(cfg);
    // 前から: スカートの 革ぐつは パンプスの 形
    const id = st === "leather" && skirt ? "pumps" : st;
    add("shoe", id, cfg.shoes ?? START.shoeType?.[st]?.[0] ?? SHOE_COLOR);
  }
  // 小物
  if (!kig) add("neckwear", known("neckwear", cfg.neckwear), cfg.neckColor ?? "#c83e4d");
  if (casual || outfit === "aloha" || outfit === "santa" || outfit === "yukata")
    add("bag", bagStyleOf(cfg), cfg.bagColor ?? "#2b2f37");
  add("glasses", glassesStyleOf(cfg), cfg.glassesColor ?? "#2a2d35");
  const hat = known("hat", cfg.hat);
  // サンタの ぼうしは 服の ほうで 出す
  if (outfit !== "santa" && (!kig || OVER_HOOD.includes(hat ?? "")))
    add("hat", hat, cfg.hatColor ?? "#3b6ea5");
  if (!kig && outfit !== "pajama") add("accessory", known("accessory", cfg.accessory), "#ffffff");

  return {
    parts,
    figure: cfg.figure === "f" ? "f" : "m",
    skin: cfg.skin,
    shirt: cfg.shirt,
    tie: bow ? cfg.shirt : cfg.tie,
    face: wornFaceShape(cfg),
    neck: bow ? "tie" : suitNeckOf(cfg),
    legs: skirt && (outfit === "suit" || outfit === "santa") ? socksColorOf(cfg) : cfg.skin,
    socks: casual ? (known("socks", cfg.socks) ?? "none") : "none",
    socksColor: cfg.socksColor ?? "#efede6",
    pattern: casual ? (known("topPattern", cfg.topPattern) ?? "none") : "none",
    mark: casual ? (known("topMark", cfg.topMark) ?? "none") : "none",
    hair: kig ? null : (known("hairStyle", cfg.hairStyle) ?? "model"),
    hairColor: cfg.hair,
    tip: known("hairTip", cfg.hairTip) ?? "none",
    hair2: cfg.hair2 ?? cfg.hair,
  };
}
