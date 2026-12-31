import type { Figure, HairStyle, HatStyle, Kigurumi } from "@/lib/store";
import {
  PARTS,
  idsOf,
  lookOf,
  type PartId,
  type PartKind,
  NOT_FOR,
  type PartsFor,
} from "@/three/avatar/catalog";
import { TOPS } from "@/three/avatar/tops";
import type { AvatarLook } from "@/three/face-parts";

export {
  FREE_PRESETS,
  PRESET_THEMES,
  SUIT_PRESETS,
  presetPicture,
  recommendationsFor,
  type AvatarPreset,
  type PresetFigure,
  type PresetTheme,
} from "@/three/preset-looks";

/**
 * おまかせ（tomy さん 2026-12-12「おまかせの服の種類をもう少し増やすか、男女で違いがあるように」）。
 * 服と 小物の 色は 色の 組（PALETTES）から とって、3色までに そろえる。もようと むねの しるしは いっしょに 出さない。
 * 男性・女性で 表を 分ける。変な服（寝巻き・着ぐるみ・アロハ・サンタ）は 4回に 1回くらい。
 * docs/design/12_1日目の流れ.md §1-1-1。
 */
type Look = Partial<AvatarLook>;
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;
const chance = (p: number) => Math.random() < p;

/** 合う 色の 組: 上着・2つ目（もよう・ふち）・下の 服・さし色（小物）。 */
type Palette = readonly [coat: string, second: string, pants: string, accent: string];
const CALM: readonly Palette[] = [
  ["#34507f", "#fffaf2", "#c9b79c", "#e8965a"],
  ["#7c9a6d", "#f2e3c2", "#5a4634", "#f2c14e"],
  ["#c9574f", "#fff3df", "#2a3550", "#f2c14e"],
  ["#f2c14e", "#fff8ea", "#4a6a8a", "#c9574f"],
  ["#2f3344", "#f0dcb4", "#8a8f99", "#c9574f"],
  ["#8c4a3c", "#f0dcb4", "#3a3d44", "#7c9a6d"],
  ["#4b8f8c", "#fff6e2", "#c9b79c", "#f08a5d"],
  ["#fff6e4", "#34507f", "#4a6a8a", "#c9574f"],
  ["#f08a5d", "#fff3df", "#33415f", "#fff3df"],
];
const SWEET: readonly Palette[] = [
  ["#f4b8bd", "#fffaf2", "#8a6440", "#c8604f"],
  ["#dccbf2", "#fffaf2", "#4a4a6e", "#f2a0b8"],
  ["#a9cbe8", "#fffdf7", "#34406b", "#f0a860"],
  ["#cfe3c4", "#fff8ea", "#7a5236", "#e98a9b"],
  ["#f6e3a8", "#fff8ea", "#5f86b3", "#e98a9b"],
  ["#e98a9b", "#fff5ea", "#4a4f63", "#f6c945"],
  ["#fff4ec", "#d8687c", "#34406b", "#d8687c"],
];
const LEATHERS = ["#24201f", "#4a2e20", "#6b3f28"] as const;

/** もようを 付けても 形が 分かる 上着。 */
const PRINTS: readonly PartId<"casualStyle">[] = [
  "tshirt",
  "shirt",
  "hoodie",
  "sweatshirt",
  "polo",
  "blouse",
  "onepiece",
];
const PATTERNS = idsOf("topPattern").filter((id) => id !== "none");
const MARKS = idsOf("topMark").filter((id) => id !== "none");

type Item = "hat" | "bagStyle" | "neckwear";
interface Style {
  tops: readonly PartId<"casualStyle">[];
  bottoms: readonly PartId<"bottomStyle">[];
  shoes: readonly PartId<"shoeType">[];
  hats?: readonly HatStyle[];
  bags?: readonly PartId<"bagStyle">[];
  palettes: readonly Palette[];
}
/** ふだんの 服を 1そろい 作る。小物は 2つまで。 */
function casual(s: Style): Look {
  const [coat, second, pants, accent] = pick(s.palettes);
  const top = pick(s.tops);
  const bottomStyle = pick(s.bottoms);
  const shoeType = pick(s.shoes);
  const dress = ["leather", "loafer", "pumps", "boots"].includes(shoeType);
  const art = Math.random();
  const legs = ["shorts", "flare", "pleat"].includes(bottomStyle) || !!TOPS[top]?.whole;
  const look: Look = {
    outfit: "casual",
    bottomStyle,
    bottom: idsOf("bottomStyle", undefined, "skirts").includes(bottomStyle) ? "skirt" : "pants",
    casualStyle: top,
    coat,
    coat2: second,
    shirt: "#f4f6f8",
    pants: bottomStyle === "jeans" ? "#4f74a3" : pants,
    shoeType,
    shoes: dress ? pick(LEATHERS) : pick(["#f4f4f2", accent, second]),
    topPattern: PRINTS.includes(top) && art < 0.4 ? pick(PATTERNS) : "none",
    topMark: TOPS[top]?.markAt && art > 0.55 ? pick(MARKS) : "none",
    socks: legs && !["sandal", "geta", "rainboots"].includes(shoeType) ? pick(SOCKS) : "none",
    socksColor: pick([second, "#efede6"]),
  };
  const hat = s.hats && chance(0.4) ? pick(s.hats) : "none";
  const bag = s.bags && chance(0.55) ? pick(s.bags) : "none";
  return {
    ...look,
    ...item("hat", hat, accent),
    ...item("bagStyle", bag, pick([accent, "#8a5a3b", "#3a3f4a"])),
    bag: bag !== "none",
  };
}
const SOCKS = ["none", "plain", "knee", "line", "border"] as const;
/** 小物の 色は さし色。かたちと 色が 1つの もの（むぎわら・花かんむり など）は、はじめの 色の まま。 */
const OWN_COLOR: readonly string[] = [
  ..."straw flowerCrown crown bearKnit frogKnit hachimaki chef hardhat towel".split(" "),
  ..."bearBag catBag guitar wings butterflyWings rocketPack shell camera necklace medal".split(" "),
];
function item<K extends Item>(k: K, id: PartId<K>, color: string): Look {
  const look = lookOf(k, id) as Look;
  const key = ({ hat: "hatColor", bagStyle: "bagColor", neckwear: "neckColor" } as const)[k];
  return id === "none" || OWN_COLOR.includes(id) ? look : { ...look, [key]: color };
}

export interface Coord {
  id: string;
  /** どの 体の 形に 出すか（any は 両方。中で 体の 形で 少し 変える）。 */
  figure: Figure | "any";
  /** 変な服（ツッコミが 入る 服）。 */
  funny?: boolean;
  /** 選ばれやすさ。 */
  weight: number;
  make: (f: Figure) => Look;
}
const everyday = (id: string, figure: Figure, weight: number, style: Style): Coord => ({
  id,
  figure,
  weight,
  make: () => casual(style),
});

/** 着ぐるみの 動物は 男女で 少し ちがう。 */
export const KIG_FOR: Record<Figure, readonly Kigurumi[]> = {
  m: ["bear", "shiba", "frog", "penguin", "dino", "tiger", "shark"],
  f: ["cat", "rabbit", "panda", "fox", "elephant", "chick", "sheep"],
};

export const COORDS: Coord[] = [
  // ── 男性 ──
  everyday("m-sweat", "m", 4, {
    tops: ["hoodie", "sweatshirt", "raglan"],
    bottoms: ["jeans", "jogger", "cargo", "wide"],
    shoes: ["sneaker", "hightop", "running"],
    hats: ["cap", "beanie", "headphones"],
    bags: ["backpack", "messenger", "waist"],
    palettes: CALM,
  }),
  everyday("m-tee", "m", 3, {
    tops: ["tshirt", "borderTee", "polo", "checkShirt"],
    bottoms: ["shorts", "jeans", "slim", "wide"],
    shoes: ["sneaker", "slipon", "sandal"],
    hats: ["cap", "bucket", "straw"],
    bags: ["backpack", "tote", "waist"],
    palettes: CALM,
  }),
  everyday("m-jacket", "m", 3, {
    tops: ["bomber", "varsity", "denim", "trackJacket"],
    bottoms: ["slim", "jeans", "cargo"],
    shoes: ["hightop", "sneaker", "boots"],
    hats: ["cap", "newsboy", "beanie"],
    bags: ["backpack", "guitar", "messenger"],
    palettes: CALM,
  }),
  everyday("m-neat", "m", 3, {
    tops: ["jacket", "cardigan", "knitVest", "shirt", "turtleneck"],
    bottoms: ["slim", "wide"],
    shoes: ["loafer", "leather", "slipon"],
    hats: ["fedora", "newsboy"],
    bags: ["laptopBag", "officePack", "tote"],
    palettes: CALM,
  }),
  everyday("m-coat", "m", 2, {
    tops: ["trench", "duffle", "puffer", "raincoat", "knit"],
    bottoms: ["slim", "jeans"],
    shoes: ["boots", "sneaker"],
    hats: ["beanie", "earflap", "bearKnit"],
    bags: ["officePack", "backpack"],
    palettes: CALM,
  }),
  everyday("m-job", "m", 1, {
    tops: ["overalls", "apron", "happi"],
    bottoms: ["slim", "jeans"],
    shoes: ["sneaker", "boots"],
    hats: ["hachimaki", "towel", "hardhat", "bucket"],
    palettes: CALM,
  }),
  {
    id: "m-suit",
    figure: "m",
    weight: 2,
    make: () => ({
      outfit: "suit",
      suitStyle: pick(["single", "single", "double", "three"]),
      suitNeck: "tie",
      suit: pick(["#1c1e24", "#232f52", "#33456e", "#3a3d45"]),
      tie: pick(["#1f3f7a", "#8a1c2b", "#2d5e3a", "#5a3e8a", "#d9773b"]),
      shirt: pick(["#f4f6f8", "#dfefff"]),
      shoeType: "leather",
      shoes: pick(LEATHERS),
    }),
  },
  // ── 女性 ──
  everyday("f-skirt", "f", 4, {
    tops: ["cardigan", "blouse", "borderTee", "sweatshirt", "knit"],
    bottoms: ["flare", "pleat", "long"],
    shoes: ["loafer", "sneaker", "pumps"],
    hats: ["beret", "hairband", "bearKnit"],
    bags: ["pochette", "tote", "bearBag"],
    palettes: SWEET,
  }),
  everyday("f-onepiece", "f", 3, {
    tops: ["onepiece", "pinafore"],
    bottoms: ["flare"],
    shoes: ["pumps", "loafer", "boots"],
    hats: ["straw", "beret", "flowerCrown", "hairband"],
    bags: ["pochette", "bearBag"],
    palettes: SWEET,
  }),
  everyday("f-pants", "f", 3, {
    tops: ["hoodie", "tshirt", "raglan", "shirt", "overalls"],
    bottoms: ["wide", "jeans", "shorts"],
    shoes: ["sneaker", "hightop", "slipon"],
    hats: ["bucket", "cap", "headphones", "catears"],
    bags: ["backpack", "catBag", "wings"],
    palettes: [...SWEET, ...CALM],
  }),
  everyday("f-neat", "f", 2, {
    tops: ["jacket", "knitVest", "turtleneck", "blouse"],
    bottoms: ["tight", "slim", "wide"],
    shoes: ["pumps", "loafer"],
    bags: ["tote", "laptopBag", "officePack"],
    palettes: [...SWEET, ...CALM],
  }),
  everyday("f-coat", "f", 2, {
    tops: ["trench", "duffle", "puffer", "raincoat", "denim"],
    bottoms: ["slim", "pleat", "long"],
    shoes: ["boots", "fluffy", "sneaker"],
    hats: ["beret", "earflap", "bearKnit"],
    bags: ["pochette", "shell"],
    palettes: [...SWEET, ...CALM],
  }),
  {
    id: "f-suit",
    figure: "f",
    weight: 2,
    make: () => ({
      outfit: "suit",
      bottom: pick(["skirt", "skirt", "pants"]),
      suitStyle: pick(["single", "single", "noCollar", "three"]),
      suitNeck: pick(["ribbon", "scarf", "open", "tie"]),
      suit: pick(["#1c1e24", "#232f52", "#33456e", "#3a3d45"]),
      tie: pick(["#3a6fb7", "#8a1c2b", "#d8687c", "#5a3e8a", "#e8a33a"]),
      shirt: pick(["#f4f6f8", "#fff2f7"]),
      shoeType: "leather",
      shoes: "#24201f",
    }),
  },
  // ── 変な服（両方。体の 形で 色や 動物を 少し 変える） ──
  {
    id: "pajama",
    figure: "any",
    funny: true,
    weight: 1,
    make: (f) => ({
      outfit: "pajama",
      pajama:
        f === "f"
          ? pick(["#f7c6d6", "#e6d8f2", "#fff1b8"])
          : pick(["#a9cdeb", "#c9d3dc", "#cfe3c4"]),
    }),
  },
  {
    id: "kigurumi",
    figure: "any",
    funny: true,
    weight: 2,
    make: (f) => ({ outfit: "kigurumi", kigurumi: pick(KIG_FOR[f]) }),
  },
  {
    id: "aloha",
    figure: "any",
    funny: true,
    weight: 1,
    make: (f) => ({
      outfit: "aloha",
      coat:
        f === "f"
          ? pick(["#f28aa6", "#f6c445", "#5fc3c9"])
          : pick(["#2f6fb5", "#d9483b", "#2c8a7a"]),
      pants: pick(["#c9b79c", "#f2efe8", "#4a6a8a"]),
      shoeType: "sandal",
      shoes: "#5b4a3f",
      ...(chance(0.5) ? item("hat", f === "f" ? "flowerCrown" : "straw", "") : {}),
    }),
  },
  {
    id: "santa",
    figure: "any",
    funny: true,
    weight: 1,
    make: (f) => ({
      outfit: "santa",
      bottom: f === "f" ? "skirt" : "pants",
      shoeType: "leather",
      shoes: "#24201f",
    }),
  },
];

/** 前の 服・小物を 残さない ための、何も 付けない 形。 */
const BARE: Look = {
  bottom: "pants",
  bottomStyle: undefined,
  coat2: undefined,
  topPattern: "none",
  topMark: "none",
  suitStyle: undefined,
  suitNeck: undefined,
  socks: "none",
  hat: "none",
  neckwear: "none",
  bagStyle: "none",
  bag: false,
};

/** 上に まとめた 髪・大きい 髪（かぶる ぼうしだと、髪の 形が 見えない）。 */
const TALL_HAIR = new Set<HairStyle>([
  ...idsOf("hairStyle", undefined, "updo"),
  "mohawk",
  "afro",
  "catbuns",
  "swirl",
]);
/** そう いう 髪でも 似合う 物。 */
const OVER_TALL: readonly HatStyle[] = ["none", "headphones", "flowerCrown"];

let lastCoord = "";

/**
 * 体の 形と 髪に 合う コーデを 1つ 選ぶ（同じ コーデは 2回 続けない）。
 * 返すのは 服の ところだけ（顔・髪・体の 形は 変えない）。
 */
export function pickCoord(
  figure: Figure,
  hairStyle: HairStyle,
  rnd: () => number = Math.random,
): { id: string; funny: boolean; patch: Look } {
  const list = COORDS.filter(
    (c) => (c.figure === "any" || c.figure === figure) && c.id !== lastCoord,
  );
  const total = list.reduce((n, c) => n + c.weight, 0);
  let r = rnd() * total;
  let chosen = list[list.length - 1]!;
  for (const c of list) {
    r -= c.weight;
    if (r < 0) {
      chosen = c;
      break;
    }
  }
  lastCoord = chosen.id;
  const patch: Look = { ...BARE, ...chosen.make(figure) };
  if (figure === "m") patch.bottom = "pants";
  // ぼうしが ない ときは、ときどき 首もとの かざり（クロマー・マフラー など）
  if (patch.outfit === "casual" && patch.hat === "none" && rnd() < 0.35) {
    const accent = patch.bagStyle !== "none" ? patch.bagColor : undefined;
    Object.assign(patch, item("neckwear", pick(NECKS), accent ?? pick(["#c83e4d", "#34507f"])));
  }
  if (TALL_HAIR.has(hairStyle) && !OVER_TALL.includes(patch.hat ?? "none")) patch.hat = "none";
  return { id: chosen.id, funny: Boolean(chosen.funny), patch };
}
const NECKS = ["krama", "scarf", "bandana", "bowtie", "camera", "necklace"] as const;

// ── 顔・髪・体 ───────────────────────────────────────

const RAND_SKINS = [
  "#fff0e2",
  "#fde5d0",
  "#fae0c8",
  "#f5d5b8",
  "#f0c9a6",
  "#e8bc96",
  "#ddb086",
  "#d19e72",
  "#c28c62",
  "#ac7750",
  "#8d5d3e",
];
const DARK_HAIRS = ["#1f1a19", "#2e211b", "#4a3326", "#5e4030", "#7a5236"];
const BRIGHT_HAIRS = ["#c9a46c", "#e07a5f", "#f2a0b8", "#9b7fd1", "#5b8fd6", "#6fbf9a"];
const TIPS = ["#f28aa6", "#ffa94d", "#6cc7f0", "#9b7fd1", "#5cc7a2"];
const EYE_COLORS = ["#2d1c16", "#9a5a26", "#3b84c8", "#3d9b5c", "#8463bd", "#d46691"];
const EYES: AvatarLook["eyes"][] = [
  "softRound",
  "softSparkle",
  "softDroopy",
  "softAlmond",
  "softCat",
  "softCool",
  "softShine",
  "round",
  "bright",
  "droopy",
  "gloss",
  "twinkle",
  "jewel",
  "sharp",
  "cat",
  "wink",
  "smile",
];
/** あまり 出さない 物を のぞいた id。おもしろい まゆ（つながりまゆ など）や へんな 口は、自分で 選んだ ときだけ。 */
const but = <K extends PartKind>(k: K, group: string | undefined, not: string) =>
  idsOf(k, undefined, group).filter((id) => ![PARTS[k].none, ...not.split(" ")].includes(id));
const BROWS = but("eyebrow", "basic", "");
const NOSES = but("nose", undefined, "");
const MOUTHS = but("mouth", undefined, "flat pout tongue ohh wavy");
const CHEEKS = but("cheek", undefined, "lines sunburn");
const FACE_MARKS = but("faceMark", undefined, "onigiri noseBandaid paint");
const DAILY_GLASSES = but("glassesStyle", "daily", "");
const FUN_GLASSES = but("glassesStyle", "fun", "mask");
const ACCESSORIES = but("accessory", undefined, "earbuds pencil halo");

/** バランスよく わくわくする ランダムアバターを 作る（服は 体の 形に 合わせた コーデ）。who = はじめに 選んだ 性別。 */
export function buildRandomAvatar(
  mode: "suit" | "free",
  hairs: HairStyle[] = idsOf("hairStyle"),
  who: PartsFor = "any",
): Look {
  const female = who === "any" ? chance(0.5) : who === "f";
  const hidden: readonly HairStyle[] = who === "any" ? [] : (NOT_FOR[who].hairStyle ?? []);
  const allHair = hairs.filter((h) => !hidden.includes(h));
  const figure: Figure = female ? "f" : "m";
  // 髪は 体の 形に 合わせて 選びやすく（5回に 1回は どれでも）
  const short = idsOf("hairStyle", undefined, "short");
  const pool = allHair.filter((h) => short.includes(h) !== female);
  const hairStyle = pick(pool.length > 0 && chance(0.8) ? pool : allHair);
  const work = mode === "suit";
  const coord = work
    ? {
        ...BARE,
        ...COORDS.find((c) => c.id === (female ? "f-suit" : "m-suit"))!.make(figure),
      }
    : pickCoord(figure, hairStyle).patch;
  // 顔まわりの 見せ場は 1つ（ぼうしが あれば、めがねも かざりも 付けない ことが 多い）
  const busy = coord.hat !== "none" || coord.outfit === "kigurumi";
  const extra = busy ? (chance(0.15) ? "glasses" : "none") : pick(["glasses", "acc", "none"]);
  const glasses =
    extra === "glasses" ? pick(work || chance(0.75) ? DAILY_GLASSES : FUN_GLASSES) : "none";
  const cheek = chance(0.85) ? pick(CHEEKS) : "none";
  const tip = !work && chance(0.18);
  return {
    figure,
    height: female ? 152 + Math.round(Math.random() * 16) : 162 + Math.round(Math.random() * 20),
    skin: pick(RAND_SKINS),
    hair: pick(work || chance(0.7) ? DARK_HAIRS : BRIGHT_HAIRS),
    hairStyle,
    hairTip: tip ? pick(["tips", "inner", "mesh"]) : "none",
    hair2: tip ? pick(TIPS) : undefined,
    eyes: pick(EYES),
    eyeMotif: undefined,
    eyeColor: chance(0.35) ? pick(EYE_COLORS) : undefined,
    eyebrow: pick(BROWS),
    nose: pick(NOSES),
    mouth: pick(MOUTHS),
    cheek,
    blush: cheek !== "none",
    faceMark: !work && chance(0.2) ? pick(FACE_MARKS) : "none",
    beard:
      !female && short.includes(hairStyle) && chance(0.12)
        ? pick(["mustache", "goatee", "stubble"])
        : "none",
    ...(lookOf("glassesStyle", glasses) as Look),
    accessory:
      extra === "acc" && (female || chance(0.3))
        ? work || !female
          ? "earrings"
          : pick(ACCESSORIES)
        : "none",
    ...coord,
    ...(work ? { hat: "none" as const } : {}),
  };
}
