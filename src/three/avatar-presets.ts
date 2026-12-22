import type {
  AvatarConfig,
  BagStyle,
  CheekStyle,
  EyebrowStyle,
  FaceMark,
  Figure,
  GlassesStyle,
  HairStyle,
  HatStyle,
  Kigurumi,
  MouthStyle,
  NeckwearStyle,
  NoseStyle,
} from "@/lib/store";
import type { UiKey } from "@/lib/t";

export interface AvatarPreset {
  id: string;
  label: UiKey;
  /** カードの アクセント色（テーマカラー）。 */
  accent: string;
  patch: Partial<AvatarConfig>;
}

/** 自由に着がえるときの おすすめコーデ（カンボジアの学生が わくわくする いろいろな個性）。 */
export const FREE_PRESETS: AvatarPreset[] = [
  {
    id: "krama",
    label: "avatar.preset.krama",
    accent: "#c83e4d",
    patch: {
      outfit: "casual",
      casualStyle: "cardigan",
      figure: "f",
      bottom: "skirt",
      skin: "#f5d5b8",
      hair: "#2e211b",
      hairStyle: "longwave",
      eyes: "jewel",
      eyeColor: undefined,
      eyebrow: "soft",
      nose: "curve",
      mouth: "open",
      cheek: "round",
      blush: true,
      faceMark: "none",
      hat: "flowerCrown",
      hatColor: "#fff3c4",
      glasses: false,
      glassesStyle: "none",
      accessory: "flower",
      neckwear: "krama",
      neckColor: "#c83e4d",
      coat: "#f4efe6",
      pants: "#2a3550",
      shirt: "#ffffff",
      bag: true,
      bagStyle: "backpack",
      bagColor: "#8a5a3b",
      shoeType: "sneaker",
      shoes: "#f4f4f2",
    },
  },
  {
    id: "engineer",
    label: "avatar.preset.engineer",
    accent: "#2196f3",
    patch: {
      outfit: "casual",
      casualStyle: "jacket",
      figure: "m",
      bottom: "pants",
      skin: "#f0c9a6",
      hair: "#1f1a19",
      hairStyle: "twoblock",
      eyes: "cool",
      eyeColor: "#3b84c8",
      eyebrow: "sharp",
      nose: "triangle",
      mouth: "grin",
      cheek: "none",
      blush: false,
      faceMark: "none",
      hat: "headphones",
      hatColor: "#2c3e70",
      glasses: true,
      glassesStyle: "visor",
      glassesColor: "#1f293d",
      accessory: "none",
      neckwear: "lanyard",
      neckColor: "#1f8fff",
      coat: "#2b3648",
      pants: "#20232a",
      shirt: "#f4f6f8",
      bag: true,
      bagStyle: "laptopBag",
      bagColor: "#2b2f37",
      shoeType: "sneaker",
      shoes: "#3b6ea5",
    },
  },
  {
    id: "pastel",
    label: "avatar.preset.pastel",
    accent: "#f28cb1",
    patch: {
      outfit: "casual",
      casualStyle: "cardigan",
      figure: "f",
      bottom: "skirt",
      skin: "#fde5d0",
      hair: "#f2a0b8",
      hairStyle: "bob",
      eyes: "droopy",
      eyeColor: "#8463bd",
      eyebrow: "gentle",
      nose: "dot",
      mouth: "cat",
      cheek: "heart",
      blush: true,
      faceMark: "star",
      hat: "beret",
      hatColor: "#f4c7c3",
      glasses: false,
      glassesStyle: "none",
      accessory: "earrings",
      neckwear: "bowtie",
      neckColor: "#e85c7a",
      coat: "#e6d8f2",
      pants: "#f2efe8",
      shirt: "#ffffff",
      bag: true,
      bagStyle: "wings",
      bagColor: "#ffffff",
      shoeType: "sneaker",
      shoes: "#f6a6b8",
    },
  },
  {
    id: "campus",
    label: "avatar.preset.campus",
    accent: "#f09c42",
    patch: {
      outfit: "casual",
      casualStyle: "hoodie",
      figure: "m",
      bottom: "pants",
      skin: "#e8bc96",
      hair: "#5e4030",
      hairStyle: "mash",
      eyes: "wink",
      eyeColor: "#9a5a26",
      eyebrow: "thick",
      nose: "button",
      mouth: "happy",
      cheek: "freckles",
      blush: true,
      faceMark: "bandaid",
      hat: "cap",
      hatColor: "#e8965a",
      glasses: true,
      glassesStyle: "round",
      glassesColor: "#4a3326",
      accessory: "none",
      neckwear: "none",
      coat: "#cfe3c4",
      pants: "#4a6a8a",
      bag: true,
      bagStyle: "backpack",
      bagColor: "#3b6ea5",
      shoeType: "sneaker",
      shoes: "#f4f4f2",
    },
  },
  {
    id: "frog",
    label: "avatar.preset.frog",
    accent: "#58b86d",
    patch: {
      outfit: "kigurumi",
      kigurumi: "frog",
      eyes: "wide",
      eyeColor: undefined,
      eyebrow: "soft",
      nose: "dot",
      mouth: "cat",
      cheek: "lines",
      blush: true,
      faceMark: "none",
      hat: "none",
      glasses: false,
      glassesStyle: "none",
    },
  },
  {
    id: "panda",
    label: "avatar.preset.panda",
    accent: "#525866",
    patch: {
      outfit: "kigurumi",
      kigurumi: "panda",
      eyes: "teary",
      eyeColor: undefined,
      eyebrow: "gentle",
      nose: "button",
      mouth: "open",
      cheek: "round",
      blush: true,
      faceMark: "none",
      hat: "none",
      glasses: true,
      glassesStyle: "round",
      glassesColor: "#2a2d35",
    },
  },
  {
    id: "shiba",
    label: "avatar.preset.shiba",
    accent: "#d9923b",
    patch: {
      outfit: "kigurumi",
      kigurumi: "shiba",
      eyes: "laugh",
      eyeColor: undefined,
      eyebrow: "soft",
      nose: "triangle",
      mouth: "happy",
      cheek: "oval",
      blush: true,
      faceMark: "none",
      hat: "headphones",
      hatColor: "#e85c7a",
      glasses: false,
      glassesStyle: "none",
    },
  },
  {
    id: "suitFresh",
    label: "avatar.preset.suitFresh",
    accent: "#232f52",
    patch: {
      outfit: "suit",
      figure: "m",
      bottom: "pants",
      hairStyle: "side",
      eyes: "bright",
      eyebrow: "straight",
      nose: "dot",
      mouth: "smile",
      cheek: "round",
      blush: true,
      faceMark: "none",
      hat: "none",
      glasses: false,
      glassesStyle: "none",
      accessory: "none",
      neckwear: "lanyard",
      neckColor: "#1f3f7a",
      suit: "#232f52",
      shirt: "#f4f6f8",
      tie: "#1f3f7a",
      shoeType: "leather",
      shoes: "#24201f",
    },
  },
];

/** 入社式（スーツ必須モード）の おすすめスーツコーデ。 */
export const SUIT_PRESETS: AvatarPreset[] = [
  {
    id: "suitFresh",
    label: "avatar.preset.suitFresh",
    accent: "#232f52",
    patch: {
      outfit: "suit",
      figure: "m",
      bottom: "pants",
      hairStyle: "side",
      eyes: "bright",
      eyebrow: "straight",
      nose: "dot",
      mouth: "smile",
      cheek: "round",
      blush: true,
      faceMark: "none",
      hat: "none",
      glasses: false,
      glassesStyle: "none",
      accessory: "none",
      neckwear: "none",
      suit: "#232f52",
      shirt: "#f4f6f8",
      tie: "#1f3f7a",
      shoeType: "leather",
      shoes: "#24201f",
    },
  },
  {
    id: "suitRibbon",
    label: "avatar.preset.suitRibbon",
    accent: "#8a1c2b",
    patch: {
      outfit: "suit",
      figure: "f",
      bottom: "skirt",
      hairStyle: "halfup",
      eyes: "sparkle",
      eyebrow: "soft",
      nose: "curve",
      mouth: "soft",
      cheek: "oval",
      blush: true,
      faceMark: "none",
      hat: "none",
      glasses: false,
      glassesStyle: "none",
      accessory: "earrings",
      neckwear: "none",
      suit: "#1c1e24",
      shirt: "#fff2f7",
      tie: "#8a1c2b",
      shoeType: "leather",
      shoes: "#24201f",
    },
  },
  {
    id: "suitCool",
    label: "avatar.preset.suitCool",
    accent: "#3a3d45",
    patch: {
      outfit: "suit",
      figure: "f",
      bottom: "pants",
      hairStyle: "lob",
      eyes: "sharp",
      eyebrow: "arch",
      nose: "dot",
      mouth: "smile",
      cheek: "round",
      blush: true,
      faceMark: "none",
      hat: "none",
      glasses: false,
      glassesStyle: "none",
      accessory: "none",
      neckwear: "lanyard",
      neckColor: "#232f52",
      suit: "#3a3d45",
      shirt: "#dfefff",
      tie: "#3a8fb7",
      shoeType: "leather",
      shoes: "#24201f",
    },
  },
  {
    id: "suitGlasses",
    label: "avatar.preset.suitGlasses",
    accent: "#2d5e3a",
    patch: {
      outfit: "suit",
      figure: "m",
      bottom: "pants",
      hairStyle: "twoblock",
      eyes: "calm",
      eyebrow: "thick",
      nose: "triangle",
      mouth: "open",
      cheek: "none",
      blush: false,
      faceMark: "none",
      hat: "none",
      glasses: true,
      glassesStyle: "square",
      glassesColor: "#2a2d35",
      accessory: "none",
      neckwear: "none",
      suit: "#1c1e24",
      shirt: "#f4f6f8",
      tie: "#2d5e3a",
      shoeType: "leather",
      shoes: "#4a2e20",
    },
  },
];

export type PresetFigure = "all" | Figure;

/** しぼりこみは一覧だけ。着ぐるみなど、体を決めないコーデはどちらにも残す。 */
export function recommendationsFor(figure: PresetFigure, today = false): AvatarPreset[] {
  const presets = today
    ? [...SUIT_PRESETS, ...FREE_PRESETS.filter((p) => !SUIT_PRESETS.some((s) => s.id === p.id))]
    : [...FREE_PRESETS, ...SUIT_PRESETS.filter((p) => !FREE_PRESETS.some((f) => f.id === p.id))];
  return figure === "all"
    ? presets
    : presets.filter((p) => !p.patch.figure || p.patch.figure === figure);
}

export type HairGroup = "all" | "short" | "medium" | "long" | "updo" | "unique";

export const HAIR_GROUPS: { id: HairGroup; label: UiKey; styles?: HairStyle[] }[] = [
  { id: "all", label: "avatar.hairGroup.all" },
  {
    id: "short",
    label: "avatar.hairGroup.short",
    styles: [
      "model",
      "spiky",
      "side",
      "buzz",
      "center",
      "shichisan",
      "allback",
      "twoblock",
      "mash",
      "pixie",
      "messy",
      "swirl",
    ],
  },
  {
    id: "medium",
    label: "avatar.hairGroup.medium",
    styles: ["bob", "wavy", "wolf", "tucked", "lob", "perm", "clipbob"],
  },
  {
    id: "long",
    label: "avatar.hairGroup.long",
    styles: ["long", "hime", "longwave", "headband", "halfup"],
  },
  {
    id: "updo",
    label: "avatar.hairGroup.updo",
    styles: [
      "ponytail",
      "twin",
      "bun",
      "braid",
      "twinbun",
      "sidetail",
      "lowpony",
      "osage",
      "topknot",
      "budtail",
      "crown",
      "lowpuff",
    ],
  },
  {
    id: "unique",
    label: "avatar.hairGroup.unique",
    styles: ["curly", "mohawk", "afro", "wolf", "swirl", "twinbun"],
  },
];

const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]!;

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
];
const RAND_HAIRS = [
  "#1f1a19",
  "#2e211b",
  "#4a3326",
  "#5e4030",
  "#7a5236",
  "#c9a46c",
  "#f2a0b8",
  "#9b7fd1",
  "#5b8fd6",
  "#6fbf9a",
];
const RAND_EYE_COLORS: (string | undefined)[] = [
  undefined,
  undefined,
  "#2d1c16",
  "#9a5a26",
  "#3b84c8",
  "#3d9b5c",
  "#8463bd",
  "#d46691",
];
const RAND_EYES: AvatarConfig["eyes"][] = [
  "round",
  "sparkle",
  "bright",
  "jewel",
  "droopy",
  "cat",
  "sharp",
  "cool",
  "gloss",
  "teary",
  "heart",
  "star",
  "starry",
  "jito",
  "wide",
  "wink",
  "smile",
  "laugh",
];
// おもしろい まゆ（つながりまゆ など）は、自分で 選んだ ときだけ
const RAND_BROWS: EyebrowStyle[] = ["soft", "thick", "straight", "gentle", "arch", "sharp"];
const RAND_NOSES: NoseStyle[] = ["dot", "curve", "triangle", "button", "side"];
const RAND_MOUTHS: MouthStyle[] = ["smile", "open", "happy", "cat", "grin", "soft"];
const RAND_CHEEKS: CheekStyle[] = ["round", "oval", "lines", "freckles", "gloss", "heart", "none"];
const RAND_MARKS: FaceMark[] = ["none", "none", "none", "bandaid", "star", "mole"];
const RAND_GLASSES: GlassesStyle[] = [
  "none",
  "none",
  "none",
  "round",
  "square",
  "sunglasses",
  "star",
  "visor",
];
const RAND_COLORS = [
  "#3b6ea5",
  "#e8965a",
  "#f4c7c3",
  "#cfe3c4",
  "#c7dbef",
  "#e6d8f2",
  "#f6e3a8",
  "#c83e4d",
  "#2c3e70",
  "#6fbf9a",
];

/**
 * おまかせの コーデ（tomy さん 2026-12-12「おまかせの服の種類をもう少し増やすか、男女で違いがあるように」）。
 * 男性・女性で 表を 分ける。変な服（寝巻き・着ぐるみ・アロハ・サンタ）は 4回に 1回くらい。
 * docs/design/12_1日目の流れ.md §1-1-1。
 */
export interface Coord {
  id: string;
  /** どの 体の 形に 出すか（any は 両方。中で 体の 形で 少し 変える）。 */
  figure: "m" | "f" | "any";
  /** 変な服（ツッコミが 入る 服）。 */
  funny?: boolean;
  /** 選ばれやすさ。 */
  weight: number;
  make: (f: "m" | "f") => Partial<AvatarConfig>;
}

const SHIRTS_LIGHT = ["#f4f6f8", "#dfefff", "#fff2f7", "#fdf3dc"];

export const COORDS: Coord[] = [
  // ── 男性 ──
  {
    id: "m-hoodie",
    figure: "m",
    weight: 3,
    make: () => ({
      outfit: "casual",
      casualStyle: "hoodie",
      coat: pick(["#8a8f99", "#2c3e70", "#6b7a4f", "#e8965a", "#3b6ea5"]),
      pants: pick(["#2a3550", "#4a6a8a", "#3a3d44"]),
      shoeType: "sneaker",
      shoes: pick(["#f4f4f2", "#24201f", "#3b6ea5"]),
      bagStyle: pick<BagStyle>(["backpack", "laptopBag", "none"]),
      hat: pick<HatStyle>(["none", "none", "cap", "beanie", "headphones"]),
    }),
  },
  {
    id: "m-tee",
    figure: "m",
    weight: 2,
    make: () => ({
      outfit: "casual",
      casualStyle: "tshirt",
      coat: pick(["#f4f4f2", "#24201f", "#e8c547", "#6fbf9a", "#c83e4d"]),
      pants: pick(["#c9b79c", "#6b5a45", "#2a3550"]),
      shoeType: "sneaker",
      shoes: pick(["#f4f4f2", "#24201f", "#e8c547"]),
      bagStyle: pick<BagStyle>(["backpack", "none"]),
      hat: pick<HatStyle>(["none", "cap", "bucket", "headphones"]),
    }),
  },
  {
    id: "m-jacket",
    figure: "m",
    weight: 2,
    make: () => ({
      outfit: "casual",
      casualStyle: "jacket",
      coat: pick(["#2c3e70", "#4e5a3a", "#24201f", "#7d8ea8"]),
      shirt: pick(SHIRTS_LIGHT),
      pants: pick(["#3a3d44", "#2a3550", "#c9b79c"]),
      shoeType: pick<"sneaker" | "leather">(["sneaker", "leather"]),
      shoes: pick(["#24201f", "#4a2e20", "#f4f4f2"]),
      bagStyle: pick<BagStyle>(["laptopBag", "backpack"]),
      hat: "none",
    }),
  },
  {
    id: "m-cardigan",
    figure: "m",
    weight: 1,
    make: () => ({
      outfit: "casual",
      casualStyle: "cardigan",
      coat: pick(["#8a8f99", "#7a5236", "#2c3e70", "#cfe3c4"]),
      shirt: pick(SHIRTS_LIGHT),
      pants: pick(["#c9b79c", "#3a3d44", "#6b5a45"]),
      shoeType: "leather",
      shoes: pick(["#4a2e20", "#24201f"]),
      bagStyle: "laptopBag",
      hat: "none",
    }),
  },
  {
    id: "m-suit",
    figure: "m",
    weight: 2,
    make: () => ({
      outfit: "suit",
      suit: pick(["#1c1e24", "#232f52", "#3a3d45"]),
      tie: pick(["#1f3f7a", "#8a1c2b", "#2d5e3a", "#5a3e8a"]),
      shirt: pick(["#f4f6f8", "#dfefff"]),
      shoeType: "leather",
      shoes: "#24201f",
      bagStyle: "none",
      hat: "none",
      neckwear: "none",
    }),
  },
  // ── 女性 ──
  {
    id: "f-cardigan-skirt",
    figure: "f",
    weight: 3,
    make: () => ({
      outfit: "casual",
      casualStyle: "cardigan",
      bottom: "skirt",
      coat: pick(["#f4c7c3", "#e6d8f2", "#f6e3a8", "#cfe3c4", "#f4efe6"]),
      shirt: pick(SHIRTS_LIGHT),
      pants: pick(["#2a3550", "#c9b79c", "#7d8ea8", "#6b5a45"]),
      shoeType: pick<"sneaker" | "leather">(["leather", "sneaker"]),
      shoes: pick(["#f6a6b8", "#f4f4f2", "#8a5a3b"]),
      bagStyle: pick<BagStyle>(["bearBag", "none", "backpack"]),
      hat: pick<HatStyle>(["none", "none", "beret"]),
    }),
  },
  {
    id: "f-jacket-pants",
    figure: "f",
    weight: 2,
    make: () => ({
      outfit: "casual",
      casualStyle: "jacket",
      bottom: "pants",
      coat: pick(["#e9dcc6", "#f4efe6", "#7d8ea8", "#c7dbef"]),
      shirt: pick(SHIRTS_LIGHT),
      pants: pick(["#3a3d44", "#f2efe8", "#2a3550"]),
      shoeType: "leather",
      shoes: pick(["#24201f", "#8a5a3b", "#f6a6b8"]),
      bagStyle: pick<BagStyle>(["laptopBag", "none"]),
      hat: "none",
    }),
  },
  {
    id: "f-hoodie-skirt",
    figure: "f",
    weight: 2,
    make: () => ({
      outfit: "casual",
      casualStyle: "hoodie",
      bottom: "skirt",
      coat: pick(["#e6d8f2", "#c7dbef", "#f4c7c3", "#6fbf9a"]),
      pants: pick(["#2a3550", "#3a3d44", "#c9b79c"]),
      shoeType: "sneaker",
      shoes: pick(["#f4f4f2", "#f6a6b8"]),
      bagStyle: pick<BagStyle>(["backpack", "bearBag", "wings"]),
      hat: pick<HatStyle>(["none", "beret", "flowerCrown", "catears"]),
    }),
  },
  {
    id: "f-tee-pants",
    figure: "f",
    weight: 1,
    make: () => ({
      outfit: "casual",
      casualStyle: "tshirt",
      bottom: "pants",
      coat: pick(["#f4f4f2", "#f6e3a8", "#f4c7c3", "#24201f"]),
      pants: pick(["#4a6a8a", "#c9b79c", "#2a3550"]),
      shoeType: "sneaker",
      shoes: pick(["#f4f4f2", "#24201f"]),
      bagStyle: pick<BagStyle>(["backpack", "none"]),
      hat: pick<HatStyle>(["none", "bucket", "cap"]),
    }),
  },
  {
    id: "f-suit",
    figure: "f",
    weight: 2,
    make: () => ({
      outfit: "suit",
      bottom: pick<"skirt" | "pants">(["skirt", "skirt", "pants"]),
      suit: pick(["#1c1e24", "#232f52", "#3a3d45"]),
      tie: pick(["#1f3f7a", "#8a1c2b", "#e85c7a", "#5a3e8a"]),
      shirt: pick(["#f4f6f8", "#fff2f7"]),
      shoeType: "leather",
      shoes: "#24201f",
      bagStyle: "none",
      hat: "none",
      neckwear: "none",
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
      hat: "none",
      bagStyle: "none",
    }),
  },
  {
    id: "kigurumi",
    figure: "any",
    funny: true,
    weight: 1,
    make: (f) => ({
      outfit: "kigurumi",
      kigurumi:
        f === "f"
          ? pick<Kigurumi>(["cat", "rabbit", "panda"])
          : pick<Kigurumi>(["bear", "shiba", "frog"]),
      hat: "none",
      bagStyle: "none",
    }),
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
      bottom: "pants",
      shoeType: "sandal",
      shoes: pick(["#5b4a3f", "#3b6ea5", "#e8965a"]),
      bagStyle: "none",
      hat: "none",
      accessory: f === "f" ? "flower" : "none",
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
      bagStyle: "none",
      hat: "none",
    }),
  },
];

/** 上に まとめた 髪（ぼうしを かぶせると 髪が かくれる・つきぬける）。 */
const TALL_HAIR = new Set<HairStyle>([
  "ponytail",
  "twin",
  "bun",
  "twinbun",
  "topknot",
  "sidetail",
  "budtail",
  "crown",
  "lowpuff",
  "osage",
  "mohawk",
  "afro",
]);

let lastCoord = "";

/**
 * 体の 形と 髪に 合う コーデを 1つ 選ぶ（同じ コーデは 2回 続けない）。
 * 返すのは 服の ところだけ（顔・髪・体の 形は 変えない）。
 */
export function pickCoord(
  figure: "m" | "f",
  hairStyle: HairStyle,
  rnd: () => number = Math.random,
): { id: string; funny: boolean; patch: Partial<AvatarConfig> } {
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
  const patch: Partial<AvatarConfig> = {
    bottom: "pants",
    hat: "none",
    neckwear: "none",
    bagStyle: "none",
    ...chosen.make(figure),
  };
  if (figure === "m") patch.bottom = "pants";
  // ふだんの 服には ときどき 首もとの かざり（クロマー・マフラー・ちょうネクタイ）
  if (patch.outfit === "casual" && rnd() < 0.3)
    patch.neckwear = pick<NeckwearStyle>(["krama", "scarf", "bowtie"]);
  // 上に まとめた 髪には、王冠・花かんむり・ヘッドホン 以外の ぼうしを かぶせない
  if (
    TALL_HAIR.has(hairStyle) &&
    patch.hat &&
    !["none", "headphones", "flowerCrown"].includes(patch.hat)
  )
    patch.hat = "none";
  patch.bag = patch.bagStyle !== "none";
  patch.hatColor = pick(RAND_COLORS);
  patch.bagColor = pick(["#2b2f37", "#8a5a3b", "#f4c7c3", "#ffffff", "#3b6ea5"]);
  return { id: chosen.id, funny: Boolean(chosen.funny), patch };
}

const HAIR_M = new Set<HairStyle>(HAIR_GROUPS.find((g) => g.id === "short")?.styles ?? []);
const HAIR_F = new Set<HairStyle>([
  ...(HAIR_GROUPS.find((g) => g.id === "medium")?.styles ?? []),
  ...(HAIR_GROUPS.find((g) => g.id === "long")?.styles ?? []),
  ...(HAIR_GROUPS.find((g) => g.id === "updo")?.styles ?? []),
]);

/** バランスよく わくわくする ランダムアバターを作る（服は 体の 形に 合わせた コーデ）。 */
export function buildRandomAvatar(
  mode: "suit" | "free",
  allHair: HairStyle[],
): Partial<AvatarConfig> {
  const female = Math.random() < 0.5;
  const figure = female ? "f" : "m";
  // 髪は 体の 形に 合わせて 選びやすく（5回に 1回は どれでも）
  const pool = allHair.filter((h) => (female ? HAIR_F : HAIR_M).has(h));
  const hairStyle = pick(pool.length > 0 && Math.random() < 0.8 ? pool : allHair);
  const coord =
    mode === "suit"
      ? COORDS.find((c) => c.id === (female ? "f-suit" : "m-suit"))!.make(figure)
      : pickCoord(figure, hairStyle).patch;
  const gl =
    mode === "suit" ? pick<GlassesStyle>(["none", "none", "round", "square"]) : pick(RAND_GLASSES);
  const cheek = pick(RAND_CHEEKS);
  return {
    figure,
    bottom: "pants",
    height: female ? 152 + Math.round(Math.random() * 16) : 162 + Math.round(Math.random() * 20),
    skin: pick(RAND_SKINS),
    hair: pick(RAND_HAIRS),
    hairStyle,
    eyes: pick(RAND_EYES),
    eyeColor: pick(RAND_EYE_COLORS),
    eyebrow: pick(RAND_BROWS),
    nose: pick(RAND_NOSES),
    mouth: pick(RAND_MOUTHS),
    cheek,
    blush: cheek !== "none",
    faceMark: mode === "suit" ? "none" : pick(RAND_MARKS),
    hat: "none",
    hatColor: pick(RAND_COLORS),
    glasses: gl !== "none",
    glassesStyle: gl,
    glassesColor: pick(["#2a2d35", "#4a3326", "#c9a227", "#3b6ea5", "#e85c7a"]),
    accessory:
      mode === "suit" || !female
        ? pick(["none", "none", "earrings"] as const)
        : pick(["none", "flower", "ribbon", "starClip", "earrings", "sprout"] as const),
    neckwear: "none",
    neckColor: pick(["#c83e4d", "#2c3e70", "#6fbf9a", "#9b7fd1", "#e8965a"]),
    bagStyle: "none",
    bag: false,
    bagColor: pick(["#2b2f37", "#8a5a3b", "#f4c7c3", "#ffffff", "#3b6ea5"]),
    suit: pick(["#1c1e24", "#232f52", "#3a3d45", "#5b616c"]),
    tie: pick(["#1f3f7a", "#8a1c2b", "#2d5e3a", "#5a3e8a", "#c9a227", "#e85c7a"]),
    shirt: pick(SHIRTS_LIGHT),
    coat: pick(RAND_COLORS),
    pants: pick(["#3a3d44", "#2a3550", "#6b5a45", "#4a6a8a", "#c9b79c", "#f2efe8"]),
    kigurumi: pick(
      female ? (["cat", "rabbit", "panda"] as const) : (["bear", "shiba", "frog"] as const),
    ),
    ...coord,
    ...(mode === "suit" ? { hat: "none" as const } : {}),
  };
}
