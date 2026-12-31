import type { UiKey } from "@/lib/t";

/**
 * アバターの 部品の 一覧。ここが 1つだけの 元（保存の 型 src/lib/store.ts・着がえの 画面・写真の 台本・テストが 読む）。
 * 足し方: ① 下の 表に id ② 文を content/ui.json に「<prefix>.<id>」 ③ 形を 組の ファイルに（README.md）。
 * React・three は import しない（node の 台本も 読む）。
 */

/** 空白で 区切った id の 文 → id の 型。 */
type Words<S extends string> = S extends `${infer A} ${infer B}` ? A | Words<B> : S;

/** groups: 着がえの 画面の 小さい 分け（文は label の 頭 + 名前）。なし（none）は 分けに 入れず、いつも 先頭に 出す。 */
const kind = <const G extends Record<string, string>, const N extends string = never>(
  label: string,
  prefix: string,
  groups: G,
  none?: N,
) => ({ label: label as UiKey, prefix, groups, none });

export const PARTS = {
  hairStyle: kind("avatar.hairStyle", "avatar.hs", {
    short:
      "model spiky side buzz center shichisan allback twoblock mash pixie messy swirl quiff bowl fluffy",
    medium: "bob wavy wolf tucked lob perm clipbob curtain microbob shaggy sidebob",
    long: "long hime longwave headband halfup sidelong",
    updo: "ponytail twin bun braid twinbun sidetail lowpony osage topknot budtail crown lowpuff highpony lowbuns fishtail ringlet messybun",
    unique: "curly mohawk afro wolf swirl twinbun catbuns ringlet fluffy",
  }),
  hairTip: kind("avatar.part.hairTip", "avatar.tip", { all: "tips inner mesh" }, "none"),
  casualStyle: kind("avatar.casualStyle", "avatar.cs", {
    shirts: "tshirt borderTee raglan shirt checkShirt blouse polo",
    knits: "hoodie sweatshirt cardigan knit turtleneck knitVest",
    jackets: "jacket denim bomber varsity trackJacket",
    coats: "puffer trench duffle raincoat",
    special: "overalls apron happi onepiece pinafore",
  }),
  topPattern: kind(
    "avatar.part.topPattern",
    "avatar.pt",
    { all: "stripe border check tartan dot star flower leaf argyle wave sakura" },
    "none",
  ),
  topMark: kind(
    "avatar.part.topMark",
    "avatar.mk",
    {
      all: "heart star sakura onigiri cat shiba coffee code rocket fuji train note game sun lotus elephant cloud",
    },
    "none",
  ),
  suitStyle: kind("avatar.part.suitStyle", "avatar.ss", { all: "single double three noCollar" }),
  suitNeck: kind("avatar.part.suitNeck", "avatar.sn", { all: "tie ribbon open scarf inner" }),
  bottomStyle: kind("avatar.part.bottomStyle", "avatar.bs", {
    pants: "slim jeans wide cargo jogger shorts",
    skirts: "flare pleat tight long",
  }),
  shoeType: kind("avatar.shoes", "avatar.shoe", {
    office: "leather loafer pumps",
    sports: "sneaker hightop running slipon",
    boots: "boots rainboots",
    relax: "sandal geta fluffy",
  }),
  socks: kind("avatar.part.socks", "avatar.sk", { all: "plain knee line border" }, "none"),
  hat: kind(
    "avatar.hat",
    "avatar.hat",
    {
      daily: "cap beanie beret bucket newsboy fedora sunvisor headphones hairband",
      season: "straw flowerCrown earflap bearKnit frogKnit hachimaki",
      fun: "catears crown bigRibbon party witch grad chef towel hardhat",
    },
    "none",
  ),
  glassesStyle: kind(
    "avatar.glasses",
    "avatar.gl",
    {
      daily: "round square boston halfrim thin oval catEye",
      fun: "sunglasses aviator star heart visor goggles mask",
    },
    "none",
  ),
  accessory: kind(
    "avatar.accessory",
    "avatar.acc",
    {
      hair: "flower ribbon starClip sakuraPin hairpins kanzashi butterfly heartClip leafPin scrunchie",
      ear: "earrings hoops earbuds pencil",
      fun: "sprout halo",
    },
    "none",
  ),
  neckwear: kind(
    "avatar.neckwear",
    "avatar.neck",
    {
      cloth: "krama scarf stole bandana bowtie",
      hang: "lanyard necklace camera medal whistle",
      fun: "neckHeadphones pillow",
    },
    "none",
  ),
  bagStyle: kind(
    "avatar.bag",
    "avatar.bag",
    {
      daily: "backpack officePack tote pochette messenger waist laptopBag",
      fun: "bearBag catBag furoshiki guitar wings butterflyWings rocketPack shell",
    },
    "none",
  ),
  kigurumi: kind("avatar.kigurumiKind", "avatar.kig", {
    all: "bear cat rabbit panda frog shiba penguin fox dino elephant chick tiger sheep shark",
  }),
  mouth: kind("avatar.mouth", "avatar.mouth", {
    all: "smile open happy cat flat pout grin soft tiny side tongue tooth ohh wavy lips",
  }),
  nose: kind(
    "avatar.nose",
    "avatar.nose",
    { all: "dot curve triangle button dots side long shine" },
    "none",
  ),
  eyebrow: kind("avatar.eyebrow", "avatar.brow", {
    basic: "soft thick straight gentle arch sharp thin round short strong",
    fun: "tsunagari gokubuto maro hachi inazuma kirekomi",
  }),
  cheek: kind(
    "avatar.blush",
    "avatar.cheek",
    { all: "round oval lines freckles gloss heart wide dots petal sunburn" },
    "none",
  ),
  faceMark: kind(
    "avatar.faceMark",
    "avatar.mark",
    { all: "bandaid star mole tearMole heart sakura paint glitter noseBandaid onigiri" },
    "none",
  ),
  beard: kind("avatar.part.beard", "avatar.beard", { all: "mustache goatee stubble full" }, "none"),
};

export type PartKind = keyof typeof PARTS;
type Row<K extends PartKind> = (typeof PARTS)[K];
/** 種類の id の 型（store.ts の HatStyle など）。 */
export type PartId<K extends PartKind> =
  Words<Row<K>["groups"][keyof Row<K>["groups"]] & string> | Exclude<Row<K>["none"], undefined>;

/** 女の人の 体の 形だけの 部品。 */
export const ONLY_F: { [K in PartKind]?: readonly PartId<K>[] } = {
  casualStyle: ["onepiece", "pinafore"],
  suitStyle: ["noCollar"],
  bottomStyle: ["flare", "pleat", "tight", "long"],
  shoeType: ["pumps"],
};

/** 着がえの 画面で はじめに 選ぶ 物: 男性の 部品・女性の 部品・どちらも（全部）。 */
export type PartsFor = "m" | "f" | "any";
/**
 * 男性・女性を 選んだ ときに、着がえの 画面に ならべない 部品（どちらも では 全部 ならべる）。
 * ならべないだけで、着て いる 物は そのまま 着られる（tomy さん 2026-12-31「性別ごとに パーツを 選べる」）。
 */
export const NOT_FOR: Record<"m" | "f", { [K in PartKind]?: readonly PartId<K>[] }> = {
  m: {
    hairStyle: [
      "pixie",
      "bob",
      "lob",
      "perm",
      "clipbob",
      "microbob",
      "sidebob",
      "long",
      "hime",
      "longwave",
      "headband",
      "halfup",
      "sidelong",
      "twin",
      "bun",
      "braid",
      "twinbun",
      "sidetail",
      "osage",
      "budtail",
      "crown",
      "lowpuff",
      "highpony",
      "lowbuns",
      "catbuns",
      "fishtail",
      "ringlet",
      "messybun",
    ],
    casualStyle: ["blouse", ...ONLY_F.casualStyle!],
    suitStyle: ONLY_F.suitStyle,
    suitNeck: ["ribbon", "scarf"],
    bottomStyle: ONLY_F.bottomStyle,
    shoeType: ONLY_F.shoeType,
    hat: ["flowerCrown", "bigRibbon"],
    accessory: ["flower", "ribbon", "hairpins", "kanzashi", "butterfly", "heartClip", "scrunchie"],
    mouth: ["lips"],
  },
  f: {
    hairStyle: ["spiky", "side", "buzz", "shichisan", "allback", "twoblock", "quiff", "mohawk"],
    beard: ["mustache", "goatee", "stubble", "full"],
  },
};

/** 種類の id 全部（なし が 先頭）。figure を わたすと、その 体の 形で 選べる 物だけ。 */
export function idsOf<K extends PartKind>(k: K, figure?: "m" | "f", group?: string): PartId<K>[] {
  const p = PARTS[k];
  const groups = p.groups as Record<string, string>;
  const words = (group ? [groups[group] ?? ""] : Object.values(groups)).flatMap((s) =>
    s.split(" "),
  );
  const ids = [...new Set([...(p.none ? [p.none as string] : []), ...words])] as PartId<K>[];
  const f = (ONLY_F[k] ?? []) as readonly PartId<K>[];
  return figure === "m" ? ids.filter((id) => !f.includes(id)) : ids;
}
/** 着がえの 画面の 小さい 分け（1つだけの 種類は 空）。 */
export function groupsOf(k: PartKind): { id: string; label: UiKey }[] {
  const ids = Object.keys(PARTS[k].groups);
  if (ids.length < 2) return [];
  const head =
    k === "hairStyle" ? "avatar.hairGroup" : k === "eyebrow" ? "avatar.browGroup" : "avatar.part";
  return ids.map((id) => ({ id, label: `${head}.${id}` as UiKey }));
}
/** 部品の 名前の 文。 */
export const labelOf = <K extends PartKind>(k: K, id: PartId<K>) =>
  `${PARTS[k].prefix}.${id}` as UiKey;
/** 知らない id（新しい 版で 保存した 物など）なら null。 */
export function known<K extends PartKind>(k: K, id: unknown): PartId<K> | null {
  return typeof id === "string" && (ALL[k] as Set<string>).has(id) ? (id as PartId<K>) : null;
}
const ALL = Object.fromEntries(
  (Object.keys(PARTS) as PartKind[]).map((k) => [k, new Set(idsOf(k))]),
) as unknown as { [K in PartKind]: Set<PartId<K>> };

// ── 色 ─────────────────────────────────────────────

/** その 部品が いちばん すてきに 見える はじめの 色 [おもな 色, 2つ目の 色]。学生は あとから 変えられる。 */
export const START: { [K in PartKind]?: Partial<Record<PartId<K>, readonly [string, string?]>> } = {
  casualStyle: {
    hoodie: ["#cfe3c4", "#f6f3ea"],
    cardigan: ["#f4b8bd", "#fffaf2"],
    tshirt: ["#fff6e4", "#e8895c"],
    jacket: ["#3b4f7a", "#f4f1ea"],
    sweatshirt: ["#f2c14e", "#fff8ea"],
    borderTee: ["#fbf6ea", "#34507f"],
    knit: ["#f3e6cf", "#c98f5b"],
    turtleneck: ["#8c4a3c", "#f0dcb4"],
    knitVest: ["#7c9a6d", "#f2e3c2"],
    shirt: ["#a9cbe8", "#fffdf7"],
    checkShirt: ["#c8504b", "#33415f"],
    blouse: ["#fff4ec", "#d8687c"],
    polo: ["#4b8f8c", "#fff6e2"],
    denim: ["#5b83ae", "#e0a55a"],
    bomber: ["#6f7d4f", "#e08a4a"],
    varsity: ["#3f5f9e", "#fff3df"],
    trackJacket: ["#3d8f78", "#fff8ec"],
    puffer: ["#f08a5d", "#4a4f63"],
    trench: ["#dcc098", "#8a6440"],
    duffle: ["#3e5378", "#f0dcb6"],
    overalls: ["#5f86b3", "#ffdf8a"],
    raglan: ["#fff7ea", "#c9574f"],
    raincoat: ["#ffd23f", "#4a8fc0"],
    happi: ["#2f5fa8", "#fff6e6"],
    apron: ["#c96f4a", "#fff6e8"],
    onepiece: ["#e98a9b", "#fff5ea"],
    pinafore: ["#7a4e3c", "#fff4e6"],
  },
  hat: {
    cap: ["#3b6ea5"],
    beanie: ["#d97b4f"],
    beret: ["#b5454a"],
    bucket: ["#d9c39a"],
    headphones: ["#f2f0ea"],
    catears: ["#4a4a55"],
    crown: ["#f6c945"],
    flowerCrown: ["#ff9ebb"],
    straw: ["#efcf8e"],
    newsboy: ["#8a6a4a"],
    fedora: ["#7b6a5c"],
    sunvisor: ["#ffffff"],
    earflap: ["#c9574f"],
    bearKnit: ["#b98254"],
    frogKnit: ["#7fbf6a"],
    hardhat: ["#ffd23f"],
    chef: ["#ffffff"],
    hachimaki: ["#ffffff"],
    grad: ["#2f3344"],
    witch: ["#4b3a6b"],
    party: ["#ff8fa8"],
    towel: ["#ffffff"],
    bigRibbon: ["#e8576c"],
    hairband: ["#f2a65a"],
  },
  bagStyle: {
    backpack: ["#2b2f37"],
    bearBag: ["#b98254"],
    wings: ["#ffffff"],
    laptopBag: ["#5b6472"],
    officePack: ["#3a3f4a"],
    tote: ["#f1e4c8"],
    pochette: ["#c8604f"],
    messenger: ["#6f7d4f"],
    waist: ["#f08a5d"],
    furoshiki: ["#4f7a5c"],
    guitar: ["#3a2f2a"],
    catBag: ["#f0a860"],
    rocketPack: ["#e05a4a"],
    butterflyWings: ["#7fb6f0"],
    shell: ["#6fa05a"],
  },
  neckwear: {
    krama: ["#c83e4d"],
    scarf: ["#d9594c"],
    stole: ["#c98f62"],
    bandana: ["#d6453f"],
    bowtie: ["#c83e4d"],
    lanyard: ["#2f6fb5"],
    necklace: ["#fff2dc"],
    neckHeadphones: ["#f2f0ea"],
    camera: ["#3a3a40"],
    pillow: ["#8fa8d8"],
    medal: ["#d6453f"],
    whistle: ["#3b6ea5"],
  },
  bottomStyle: {
    slim: ["#3a3d44"],
    jeans: ["#4f74a3"],
    wide: ["#c8b08a"],
    cargo: ["#7a7a55"],
    jogger: ["#4a4f63"],
    shorts: ["#b99a6b"],
    flare: ["#34406b"],
    pleat: ["#8a3f4a"],
    tight: ["#3a3d44"],
    long: ["#7d8f74"],
  },
  shoeType: {
    leather: ["#24201f"],
    sneaker: ["#f4f4f2"],
    sandal: ["#5b4a3f"],
    loafer: ["#6b3f28"],
    pumps: ["#2b2526"],
    hightop: ["#c8453f"],
    running: ["#3f8fd0"],
    boots: ["#8a5a36"],
    rainboots: ["#ffcf3f"],
    slipon: ["#3a4a6b"],
    fluffy: ["#f7c6cf"],
    geta: ["#b98452"],
  },
  glassesStyle: {
    round: ["#3a2f2a"],
    square: ["#2a2d35"],
    boston: ["#7a4a2e"],
    halfrim: ["#2f3a5e"],
    thin: ["#9a8f86"],
    oval: ["#8a3f4a"],
    catEye: ["#a8324a"],
    sunglasses: ["#24242a"],
    aviator: ["#c9a45a"],
    star: ["#ffb52e"],
    heart: ["#f0527a"],
    visor: ["#e8edf5"],
    goggles: ["#e0632f"],
    mask: ["#ffffff"],
  },
};

/** 色を 入れる 項目の 名前（おもな 色・2つ目の 色）。 */
const COLOR_FIELD = {
  casualStyle: ["coat", "coat2"],
  hat: ["hatColor"],
  bagStyle: ["bagColor"],
  neckwear: ["neckColor"],
  bottomStyle: ["pants"],
  shoeType: ["shoes"],
  glassesStyle: ["glassesColor"],
} as const satisfies { [K in PartKind]?: readonly string[] };

/** その 部品を 身に つけた 設定（着がえの 画面・写真の 台本・テストが 同じ 物を 使う）。colors = はじめの 色も 入れる。 */
export function lookOf<K extends PartKind>(
  k: K,
  id: PartId<K>,
  colors = true,
): Record<string, unknown> {
  const look: Record<string, unknown> = { [k]: id };
  const start = colors ? (START[k] as Record<string, readonly string[]> | undefined)?.[id] : null;
  const fields = (COLOR_FIELD as Record<string, readonly string[]>)[k] ?? [];
  if (start) fields.forEach((f, i) => start[i] && (look[f] = start[i]));
  if (k === "suitStyle" || k === "suitNeck") look.outfit = "suit";
  if (k === "casualStyle" || k === "topPattern" || k === "topMark") look.outfit = "casual";
  if (k === "kigurumi") look.outfit = "kigurumi";
  if (k === "glassesStyle") look.glasses = id !== "none";
  if (k === "bagStyle") look.bag = id !== "none";
  // 前からの 項目 bottom（ズボン・スカート）は、下の 服の 形と いっしょに 変える
  if (k === "bottomStyle")
    look.bottom = PARTS.bottomStyle.groups.skirts.split(" ").includes(id) ? "skirt" : "pants";
  if ((ONLY_F[k] as readonly string[] | undefined)?.includes(id)) look.figure = "f";
  return look;
}
