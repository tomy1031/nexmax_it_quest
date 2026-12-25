import { DEFAULT_AVATAR, type AvatarConfig, type BagStyle, type CasualStyle } from "@/lib/store";
import type { AvatarLook } from "@/three/face-parts";

/**
 * 名前の 無い 人（通行人・客・会場の 人）の 見た目。番号から 決まるので、いつも 同じ 人が 出る。
 * 日本の 町の 人: 会社員・学生・店の 客・お年寄り。はでな 小物は つけない（主役は 学生の アバター）。
 * 短い ズボンと サンダルは 使わない（会社の 中の 場面でも この 表を 使う）。
 */
export type Season = "spring" | "summer" | "winter";
type Age = "young" | "adult" | "old";
type Face = Partial<AvatarLook> & { age: Age };

// 日本の 町・駅を 歩く 人の、自然で 明るい はだの 色
const SKINS = ["#fce6d4", "#f7dac2", "#f3cfb2", "#ecc2a0", "#f9e0cb", "#e6b894"];
const HAIRS = ["#2e211b", "#4a3326", "#3a2820", "#6b4a36", "#1f1a1c", "#5e4030"];
const GRAYS = ["#8a8a86", "#a9a7a2", "#6f6c69"];

/** スーツの 男の人（若い 人・中堅・ベテラン・お年寄り）。 */
const SUIT_M: readonly Face[] = [
  { age: "young", hairStyle: "twoblock", eyes: "round", suit: "#232f52", tie: "#3f6fb0" },
  {
    age: "adult",
    hairStyle: "shichisan",
    eyes: "calm",
    eyebrow: "straight",
    glassesStyle: "square",
    faceShape: "oval",
    suit: "#5b616c",
    tie: "#7a2c3b",
  },
  { age: "adult", hairStyle: "side", eyes: "softRound", mouth: "soft", suit: "#33415f" },
  {
    age: "old",
    hairStyle: "allback",
    eyes: "calm",
    eyebrow: "thick",
    beard: "mustache",
    suitStyle: "double",
    suit: "#3c3f49",
    tie: "#8a6a2c",
  },
  {
    age: "young",
    hairStyle: "center",
    eyes: "softCool",
    faceShape: "softTaper",
    suit: "#3d5a86",
    tie: "#26314f",
  },
  {
    age: "adult",
    hairStyle: "buzz",
    eyes: "small",
    eyebrow: "thick",
    mouth: "open",
    suit: "#6a5647",
    tie: "#2d5e3a",
  },
  {
    age: "adult",
    hairStyle: "mash",
    eyes: "softSmall",
    glassesStyle: "halfrim",
    suit: "#1f2430",
    tie: "#5a7f9c",
  },
  {
    age: "old",
    hairStyle: "shichisan",
    eyes: "softDroopy",
    eyebrow: "gentle",
    glassesStyle: "thin",
    suitStyle: "three",
    suit: "#5a5148",
    tie: "#7a1c2b",
  },
  { age: "young", hairStyle: "spiky", eyes: "smile", mouth: "grin", suit: "#2b3a4a" },
  {
    age: "adult",
    hairStyle: "quiff",
    eyes: "softAlmond",
    eyebrow: "strong",
    faceShape: "oval",
    suitStyle: "three",
    suit: "#2c3a5e",
    tie: "#a04a3c",
  },
];

/** スーツの 女の人。ズボンの 人も いる。 */
const SUIT_F: readonly Face[] = [
  { age: "young", hairStyle: "lowpony", eyes: "round", suitNeck: "open", suit: "#1f2430" },
  {
    age: "adult",
    hairStyle: "lob",
    eyes: "lashes",
    suitNeck: "scarf",
    tie: "#e7a9a0",
    suit: "#33415f",
  },
  {
    age: "adult",
    hairStyle: "tucked",
    eyes: "softAlmond",
    glassesStyle: "oval",
    suitNeck: "open",
    bottom: "pants",
    faceShape: "oval",
    suit: "#6b707c",
  },
  {
    age: "adult",
    hairStyle: "microbob",
    eyes: "softCat",
    suitStyle: "noCollar",
    suitNeck: "ribbon",
    tie: "#6a5648",
    suit: "#c9ae8c",
  },
  {
    age: "old",
    hairStyle: "perm",
    eyes: "softDroopy",
    eyebrow: "gentle",
    suitStyle: "noCollar",
    suitNeck: "scarf",
    neckwear: "none",
    tie: "#d9c6e4",
    suit: "#6d4a5e",
  },
  {
    age: "young",
    hairStyle: "halfup",
    eyes: "softSparkle",
    suitNeck: "open",
    bottom: "pants",
    suit: "#3d5a86",
  },
  {
    age: "adult",
    hairStyle: "lowbuns",
    eyes: "calm",
    eyebrow: "arch",
    faceShape: "softTaper",
    suitNeck: "scarf",
    tie: "#9cc4d8",
    suit: "#4a5a58",
  },
];

/** ふだんの 服の 男の人。 */
const DAY_M: readonly Face[] = [
  { age: "young", hairStyle: "messy", eyes: "round", pants: "#4f74a3", bottomStyle: "jeans" },
  {
    age: "adult",
    hairStyle: "side",
    eyes: "softRound",
    glassesStyle: "boston",
    pants: "#5a4f45",
    bottomStyle: "slim",
  },
  {
    age: "old",
    hairStyle: "allback",
    eyes: "softDroopy",
    eyebrow: "thick",
    pants: "#6e6353",
    bottomStyle: "slim",
    shoeType: "loafer",
  },
  {
    age: "young",
    hairStyle: "curtain",
    eyes: "softCool",
    faceShape: "softTaper",
    pants: "#3a3d44",
    bottomStyle: "wide",
  },
  {
    age: "adult",
    hairStyle: "buzz",
    eyes: "small",
    eyebrow: "thick",
    beard: "stubble",
    pants: "#7a7a55",
    bottomStyle: "cargo",
  },
  {
    age: "young",
    hairStyle: "fluffy",
    eyes: "smile",
    mouth: "open",
    cheek: "freckles",
    pants: "#c8b08a",
    bottomStyle: "wide",
  },
  {
    age: "old",
    hairStyle: "buzz",
    eyes: "smile",
    eyebrow: "gentle",
    glassesStyle: "thin",
    beard: "goatee",
    pants: "#4f5560",
    bottomStyle: "slim",
  },
  {
    age: "adult",
    hairStyle: "wavy",
    eyes: "softAlmond",
    faceShape: "oval",
    pants: "#34507f",
    bottomStyle: "jeans",
  },
];

/** ふだんの 服の 女の人。 */
const DAY_F: readonly Face[] = [
  {
    age: "young",
    hairStyle: "bob",
    eyes: "sparkle",
    accessory: "hairpins",
    pants: "#34406b",
    bottomStyle: "flare",
  },
  { age: "adult", hairStyle: "longwave", eyes: "lashes", pants: "#7d8f74", bottomStyle: "long" },
  {
    age: "old",
    hairStyle: "perm",
    eyes: "smile",
    eyebrow: "gentle",
    glassesStyle: "oval",
    pants: "#6b5a6e",
    bottomStyle: "slim",
    shoeType: "slipon",
  },
  {
    age: "young",
    hairStyle: "highpony",
    eyes: "round",
    cheek: "freckles",
    pants: "#5b7fae",
    bottomStyle: "jeans",
  },
  {
    age: "adult",
    hairStyle: "lob",
    eyes: "softDroopy",
    faceShape: "oval",
    pants: "#c8b08a",
    bottomStyle: "wide",
  },
  {
    age: "young",
    hairStyle: "braid",
    eyes: "softCat",
    glassesStyle: "round",
    pants: "#8a3f4a",
    bottomStyle: "pleat",
    shoeType: "loafer",
  },
  {
    age: "old",
    hairStyle: "bun",
    eyes: "softSmall",
    eyebrow: "thin",
    pants: "#55606b",
    bottomStyle: "long",
    shoeType: "loafer",
  },
  { age: "adult", hairStyle: "pixie", eyes: "softAlmond", pants: "#3a3d44", bottomStyle: "slim" },
];

/** 高校生（紺の 上着の 制服）。 */
const SCHOOL: Partial<AvatarLook> = {
  casualStyle: "jacket",
  coat: "#2c3a5e",
  coat2: "#ffffff",
  shoeType: "loafer",
  shoes: "#4a2f22",
  socks: "plain",
};

/** 上着: 形・おもな 色・2つ目の 色。 */
type Top = readonly [CasualStyle, string, string?];
const TOPS: Record<Season, Record<Age, readonly Top[]>> = {
  spring: {
    young: [
      ["hoodie", "#8fb0d8"],
      ["checkShirt", "#6f9a78", "#2f4a58"],
      ["sweatshirt", "#e3b65a", "#fff8ea"],
      ["denim", "#5b83ae", "#e0a55a"],
      ["varsity", "#7a4a52", "#f4e6cf"],
    ],
    adult: [
      ["shirt", "#a9c4dc", "#fffdf7"],
      ["cardigan", "#8b9a86"],
      ["trench", "#d8bd94", "#8a6440"],
      ["jacket", "#4a5a78"],
      ["knit", "#c98f6b", "#f3e6cf"],
    ],
    old: [
      ["knitVest", "#8a7a5c", "#efe2c4"],
      ["cardigan", "#8c7a9a"],
      ["jacket", "#7d8a6a"],
    ],
  },
  summer: {
    young: [
      ["borderTee", "#fbf6ea", "#34507f"],
      ["raglan", "#fff7ea", "#4b8f8c"],
      ["tshirt", "#f0a15e"],
      ["polo", "#6fa8c8", "#fff6e2"],
    ],
    adult: [
      ["polo", "#4b8f8c", "#fff6e2"],
      ["shirt", "#f2ead8", "#ffffff"],
      ["tshirt", "#8fa6c0"],
    ],
    old: [
      ["checkShirt", "#8fb09a", "#4d6f7c"],
      ["polo", "#c9b48e", "#fff6e2"],
    ],
  },
  winter: {
    young: [
      ["duffle", "#3e5378", "#f0dcb6"],
      ["puffer", "#d9714f", "#4a4f63"],
      ["bomber", "#6f7d4f", "#e08a4a"],
    ],
    adult: [
      ["trench", "#4d5468", "#2f3444"],
      ["duffle", "#b98d5c", "#f3e4c6"],
      ["puffer", "#54708c", "#33425a"],
    ],
    old: [
      ["puffer", "#7a6078", "#4c3d50"],
      ["knit", "#7c8a70", "#e6dcc0"],
    ],
  },
};
/** 女の人だけの 上着（ときどき）。冬は コートの まま。 */
const TOPS_F: Record<Season, Partial<Record<Age, Top>>> = {
  spring: {
    young: ["blouse", "#fff4ec", "#d8687c"],
    adult: ["onepiece", "#6f8fb0", "#fff5ea"],
    old: ["blouse", "#e4d3e6", "#8c6a94"],
  },
  summer: {
    young: ["pinafore", "#6f9ab8", "#fffaf0"],
    adult: ["onepiece", "#e8a06f", "#fff5ea"],
    old: ["blouse", "#d3e2ea", "#5f7f95"],
  },
  winter: {},
};

const at = <T>(list: readonly T[], i: number): T => list[i % list.length]!;

/** 3人に 1人は 女の人（場面が 番号で 人を 選んで いるので、この 決まりは 変えない）。 */
const isWoman = (i: number) => i % 3 === 1;
/** 同じ 体の 形の 人の 中で 何番目か。 */
const orderOf = (i: number) => (isWoman(i) ? (i - 1) / 3 : i - Math.floor((i + 2) / 3));

const personOf = (i: number, outfit: "suit" | "casual", rookie = false) => {
  const all = outfit === "suit" ? (isWoman(i) ? SUIT_F : SUIT_M) : isWoman(i) ? DAY_F : DAY_M;
  return rookie ? all.filter((p) => p.age !== "old" && !p.beard) : all;
};

/** 番号の 人の 見た目。rookie = 入社式の 会場・同期（お年寄りは 出さない）。 */
export function npcLook(
  i: number,
  outfit: "suit" | "casual",
  { season = "spring", rookie = false }: { season?: Season; rookie?: boolean } = {},
): AvatarLook {
  const woman = isWoman(i);
  const k = orderOf(i);
  const table = personOf(i, outfit, rookie);
  // 一回りした あとは、髪型と 服の 組を 1つ ずらす（同じ 人が 2人 いる ように 見せない）
  const round = Math.floor(k / table.length);
  const { age, ...person } = at(table, k);
  const old = age === "old";
  const look: AvatarLook = {
    ...DEFAULT_AVATAR,
    outfit,
    figure: woman ? "f" : "m",
    height: 156 + ((i * 7) % 26),
    skin: at(SKINS, i),
    hair: old ? at(GRAYS, k + round) : at(HAIRS, k * 5 + round),
    eyebrow: "soft",
    cheek: old ? "oval" : "round",
    wrinkle: old,
    shirt: outfit === "suit" && !old && k % 4 === 2 ? "#dbe7f2" : "#ffffff",
    // かばんは bag だけで 決める（場面が bag: false で 外せる ように、種類は 入れない）
    bag: i % 4 !== 2,
    bagStyle: undefined,
    bagColor: at(["#2b2f37", "#7a5236", "#3f6f8f", "#8a4a44"], k),
    ...person,
    glasses: !!person.glassesStyle,
  };
  if (outfit === "suit") {
    if (round % 2) look.suit = at(["#35537d", "#4b505a", "#232f52"], k);
    // 5人に 1人は 社員証を 下げて いる
    if (k % 5 === 1) Object.assign(look, { neckwear: "lanyard", neckColor: "#2f6fb5" });
    return look;
  }
  const own = woman && (k + round) % 2 === 1 ? TOPS_F[season][age] : undefined;
  const [casualStyle, coat, coat2] = own ?? at(TOPS[season][age], k + round);
  const warm = season === "winter" && k % 2 === 0;
  return {
    ...look,
    casualStyle,
    coat,
    coat2,
    ...(warm ? { neckwear: "scarf", neckColor: at(["#b5524a", "#e2c98f", "#4f6f8f"], k / 2) } : {}),
  };
}

const BAGS: Record<Age, readonly [BagStyle, string][]> = {
  young: [
    ["backpack", "#3f6f8f"],
    ["messenger", "#6f7d4f"],
    ["tote", "#f1e4c8"],
  ],
  adult: [
    ["tote", "#c9a878"],
    ["pochette", "#8a4a44"],
    ["laptopBag", "#5b6472"],
  ],
  old: [
    ["tote", "#8c7a9a"],
    ["pochette", "#7a5236"],
  ],
};

/**
 * 道・駅・電車の 人の 見た目。私服の 人は かばん・ぼうしも 人ごとに 決まり、若い 人の 一部は 高校生の 制服。
 * 建物の 中で 座る 人には 使わない。
 */
export function streetLook(i: number, outfit: "suit" | "casual"): AvatarLook {
  const look = npcLook(i, outfit);
  if (outfit === "suit") return look;
  const k = orderOf(i);
  const { age } = at(personOf(i, outfit), k);
  const woman = isWoman(i);
  const [bagStyle, bagColor] = at(BAGS[age], k + Math.floor(i / 7));
  const bag = look.bag ? { bagStyle, bagColor } : {};
  if (age === "young" && k % 5 === 3)
    return {
      ...look,
      ...SCHOOL,
      ...bag,
      bottomStyle: woman ? "pleat" : "slim",
      pants: woman ? "#5a6276" : "#6b707c",
    };
  const hat: Partial<AvatarConfig> =
    k % 5 !== 2 || look.accessory !== "none"
      ? {}
      : age === "old"
        ? { hat: woman ? "bucket" : "newsboy", hatColor: woman ? "#c9b0a4" : "#7b6a5c" }
        : { hat: woman ? "beret" : "cap", hatColor: woman ? "#8a4a44" : "#3b5a7a" };
  return { ...look, ...bag, ...hat };
}
