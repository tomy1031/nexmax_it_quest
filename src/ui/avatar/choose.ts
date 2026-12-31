import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import type { UiKey } from "@/lib/t";
import {
  NOT_FOR,
  PARTS,
  START,
  idsOf,
  lookOf,
  type PartId,
  type PartKind,
  type PartsFor,
} from "@/three/avatar/catalog";
import { BOTTOMS } from "@/three/avatar/bottoms";
import { TOPS } from "@/three/avatar/tops";
import {
  bagStyleOf,
  bottomStyleOf,
  casualStyleOf,
  glassesStyleOf,
  shoeTypeOf,
  suitNeckOf,
  wear,
  type WornKind,
} from "@/three/avatar/wear";

/**
 * 着がえの 画面の 決まり: いまの 服で 選べる 物・変えられる 色・部品を 選んだ ときに 変わる 所。
 * 部品の 一覧は src/three/avatar/catalog.ts、着方の 決まりは src/three/avatar/wear.ts から 読む（ここに 書き写さない）。
 */
type Look = AvatarConfig;

// ── 選べる 物 ───────────────────────────────────────

/** 小物の 種類 → wear.ts の 名前。 */
const WORN: Partial<Record<PartKind, WornKind>> = {
  hat: "hat",
  glassesStyle: "glasses",
  accessory: "accessory",
  neckwear: "neckwear",
  bagStyle: "bag",
  shoeType: "shoe",
};
/**
 * いまの 服と 体の 形で 選べる id（着ぐるみに のせられない ぼうし などは 出さない）。
 * who = はじめに 選んだ 男性・女性・どちらも。まだ 選んで いなければ、体の 形だけで 分ける。
 */
export function choicesOf<K extends PartKind>(
  k: K,
  look: Look,
  group?: string,
  who?: PartsFor,
): PartId<K>[] {
  const kind = WORN[k];
  const { none } = PARTS[k];
  const hidden = (who && who !== "any" ? (NOT_FOR[who][k] ?? []) : []) as readonly PartId<K>[];
  // 着て いる 物は、ならべない 部品でも 出す（選んで いる 印が 消えない）
  const all = idsOf(k, who === "any" ? undefined : look.figure, group).filter(
    (id) => !hidden.includes(id) || look[k as keyof Look] === id,
  );
  // 女性を 選んだ 人には、みじかい 髪を 後ろに ならべる
  if (k === "hairStyle" && who === "f" && !group) {
    const short: readonly string[] = idsOf("hairStyle", undefined, "short");
    all.sort((a, b) => Number(short.includes(a)) - Number(short.includes(b)));
  }
  // 「なし」は いつも 先頭（スーツの 首もとの「なし」は open）
  if (k === "suitNeck") all.sort((a, b) => Number(b === "open") - Number(a === "open"));
  // えりなしの 上着は、「まるい 首」が「なし」と 同じ 形に なる
  if (k === "suitNeck" && look.suitStyle === "noCollar") return all.filter((id) => id !== "inner");
  if (!kind) return all;
  const seen = all.filter(
    (id) =>
      id === none || wear({ ...look, ...lookOf(k, id, false) }).parts.some((p) => p.kind === kind),
  );
  // 「なし」だけに なる 種類は、その 服では 使えない
  return seen.some((id) => id !== none) ? seen : [];
}
const topOf = (look: Look) => TOPS[casualStyleOf(look)];
/** 上着の しるしが 出る 服か・下の 服と 分かれて いるか・くつしたが 見えるか。 */
export const hasMark = (look: Look): boolean => !!topOf(look)?.markAt;
export const hasBottom = (look: Look): boolean => !topOf(look)?.whole;
export const hasSocks = (look: Look): boolean =>
  !hasBottom(look) || !!BOTTOMS[bottomStyleOf(look)]?.bare;
/** 前を 開けて、中の シャツが 見える 上着（形と 合って いるかは tests/avatar-choose.test.ts が 見る）。 */
export const OPEN_TOPS: readonly PartId<"casualStyle">[] = [
  "checkShirt",
  "cardigan",
  "knitVest",
  "denim",
  "bomber",
  "varsity",
  "trench",
  "happi",
];
/** せなかに 見せ場が ある 服（選ぶと、くるっと 後ろも 見せる）。 */
export const SHOW_BACK: readonly string[] = ["happi", "varsity"];
/** スーツに 合う くつ（入社式でも 安心）。 */
export const DRESS_SHOES: readonly string[] = ["leather", "loafer", "pumps"];
/** 体の 前に 来る かばん（ほかは 後ろから 見せる）。 */
export const FRONT_BAGS: readonly string[] = ["none", "pochette", "waist"];

// ── 色 ─────────────────────────────────────────────

export type ColorKey =
  | "hair"
  | "hair2"
  | "eyeColor"
  | "suit"
  | "tie"
  | "shirt"
  | "coat"
  | "coat2"
  | "pants"
  | "pajama"
  | "shoes"
  | "socksColor"
  | "bagColor"
  | "hatColor"
  | "neckColor"
  | "glassesColor";

export const SKINS = [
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
  "#6d4631",
];
/** 黒 → 茶 → 金 → 白 → 明るい 色 の 順。 */
export const HAIRS = [
  "#1f1a19",
  "#2e211b",
  "#3b2a24",
  "#4a3326",
  "#5e4030",
  "#7a5236",
  "#9a7452",
  "#b07a4a",
  "#c9a46c",
  "#f0c36a",
  "#e8d29a",
  "#ece8e2",
  "#a3a3a3",
  "#9c3d2c",
  "#c43c5a",
  "#e07a5f",
  "#f2a0b8",
  "#9b7fd1",
  "#2c3e70",
  "#5b8fd6",
  "#7fc8e8",
  "#6fbf9a",
];
const HAIR_TIPS = [
  "#f28aa6",
  "#ff6f7d",
  "#ffa94d",
  "#f0c36a",
  "#a8d86a",
  "#5cc7a2",
  "#6cc7f0",
  "#5b8fd6",
  "#9b7fd1",
  "#e6d8f2",
  "#ece8e2",
  "#c9a46c",
];
const EYES = [
  "#2d1c16",
  "#5c3524",
  "#9a5a26",
  "#c48d36",
  "#3b84c8",
  "#2c9994",
  "#3d9b5c",
  "#8463bd",
  "#d46691",
  "#b83c4c",
];
const SUITS_OK = ["#1c1e24", "#232f52", "#33456e", "#3a3d45", "#5b616c"];
/** 入社式には 明るすぎる スーツの 色（止めないで、1文 添える）。 */
export const SUITS_LOUD: readonly string[] = ["#b8312f", "#e8e8e8", "#3f7f4f"];
const TIES = [
  "#1f3f7a",
  "#8a1c2b",
  "#2d5e3a",
  "#5a3e8a",
  "#c9a227",
  "#222222",
  "#e85c7a",
  "#3a8fb7",
  "#d9773b",
];
const SHIRTS = ["#f4f6f8", "#dfefff", "#fff2f7", "#e8f6ea", "#fdf3dc", "#ece6f7"];
const COATS = [
  "#fff6e4",
  "#f4c7c3",
  "#e98a9b",
  "#c83e4d",
  "#e8965a",
  "#f2c14e",
  "#cfe3c4",
  "#6fbf9a",
  "#4e7d4e",
  "#c7dbef",
  "#3b6ea5",
  "#2c3e70",
  "#e6d8f2",
  "#d8c3a5",
  "#8a5a3b",
  "#2b2b2b",
];
const SECOND = [
  "#fffaf2",
  "#f0dcb4",
  "#f2c14e",
  "#e8895c",
  "#c9574f",
  "#e98aa8",
  "#b79be0",
  "#6cb4e4",
  "#34507f",
  "#5cbf9a",
  "#4f7a5c",
  "#8a6440",
  "#4a4f63",
];
const PANTS = [
  "#3a3d44",
  "#20232a",
  "#2a3550",
  "#4a6a8a",
  "#7d9cc0",
  "#c9b79c",
  "#6b5a45",
  "#5a6b4a",
  "#7d8f74",
  "#8a3a3a",
  "#e8a3b0",
  "#f2efe8",
];
/** アロハシャツの 地の 色（花の 模様が のる）。 */
const ALOHAS = ["#2f6fb5", "#d9483b", "#2c8a7a", "#f28aa6", "#f6c445", "#5fc3c9", "#24201f"];
const PAJAMAS = ["#a9cdeb", "#f4c7c3", "#cfe3c4", "#e6d8f2", "#f6e3a8", "#f2f2f2", "#9fb8d8"];
const LEATHER = ["#24201f", "#4a2e20", "#2a2f3a", "#6b4430", "#8a5a3b"];
const SHOES = [
  "#f4f4f2",
  "#24201f",
  "#d94b4b",
  "#3b6ea5",
  "#e8c547",
  "#f6a6b8",
  "#7fc8a0",
  "#8a5a3b",
];
const SOCKS = [
  "#efede6",
  "#2b303c",
  "#c9574f",
  "#5f9ecb",
  "#f2c14e",
  "#e98aa8",
  "#6fbf9a",
  "#9b7fd1",
];
const ITEMS = [
  "#ffffff",
  "#2a2d35",
  "#8a5a3b",
  "#c83e4d",
  "#e8965a",
  "#f0c36a",
  "#f4c7c3",
  "#6fbf9a",
  "#3b6ea5",
  "#2c3e70",
  "#9b7fd1",
];

/** 変えられる 色 1つ。 */
export interface ColorSlot {
  key: ColorKey;
  label: UiKey;
  colors: readonly string[];
  /** 選んで いない ときに 見えて いる 色。 */
  now?: string;
}
const slot = (key: ColorKey, label: UiKey, colors: readonly string[], now?: string): ColorSlot => ({
  key,
  label,
  colors,
  now,
});
/** はじめの 色が ならびに 無ければ、先頭に 足す。 */
const withStart = (colors: readonly string[], start?: string) =>
  !start || colors.includes(start) ? colors : [start, ...colors];

const suitSlot = slot("suit", "avatar.suitColor", [...SUITS_OK, ...SUITS_LOUD]);
const shirtSlot = slot("shirt", "avatar.shirt", SHIRTS);
const tieSlot = (look: Look) =>
  slot(
    "tie",
    ({ ribbon: "avatar.ribbon", scarf: "avatar.sn.scarf" } as Record<string, UiKey>)[
      suitNeckOf(look)
    ] ?? "avatar.tie",
    TIES,
  );
function coatSlots(look: Look): ColorSlot[] {
  const start = START.casualStyle?.[casualStyleOf(look)];
  const print = (look.topPattern ?? "none") !== "none";
  return [
    slot("coat", "avatar.coat", withStart(COATS, start?.[0])),
    slot(
      "coat2",
      print ? "avatar.patternColor" : "avatar.coat2",
      withStart(SECOND, start?.[1]),
      start?.[1] ?? "#fff8ea",
    ),
  ];
}
function itemSlot(
  k: "hat" | "glassesStyle" | "neckwear" | "bagStyle" | "bottomStyle" | "shoeType",
  key: ColorKey,
  label: UiKey,
  id: string,
  colors: readonly string[],
): ColorSlot[] {
  if (id === "none") return [];
  const start = (START[k] as Record<string, readonly string[]> | undefined)?.[id]?.[0];
  return [slot(key, label, withStart(colors, start), start)];
}

/** その 種類の カードの 下に 出す 色（変えられる 物だけ。もようを 選ぶと、もようの 色が 先に 出る）。 */
export function slotsOf(kind: PartKind | "outfit" | "eyes", look: Look): ColorSlot[] {
  switch (kind) {
    case "eyes":
      return [slot("eyeColor", "avatar.eyeColor", EYES)];
    case "hairTip":
      return (look.hairTip ?? "none") === "none"
        ? []
        : [slot("hair2", "avatar.hair2", HAIR_TIPS, look.hair)];
    // スーツと ふだんの 服の 色は、となりの「形」「上着」で 選ぶ
    case "outfit":
      if (look.outfit === "pajama")
        return [slot("pajama", "avatar.pajamaColor", PAJAMAS, "#a9cdeb")];
      if (look.outfit === "aloha")
        return [
          slot("coat", "avatar.alohaColor", ALOHAS),
          slot("pants", "avatar.shorts", withStart(PANTS, "#c9b79c")),
        ];
      return [];
    case "casualStyle":
      return [...coatSlots(look), ...(OPEN_TOPS.includes(casualStyleOf(look)) ? [shirtSlot] : [])];
    case "topPattern": {
      const [coat, second] = coatSlots(look);
      return (look.topPattern ?? "none") === "none" ? [] : [second!, coat!];
    }
    case "suitStyle":
      return [suitSlot, shirtSlot];
    case "suitNeck":
      return ["open", "inner"].includes(suitNeckOf(look))
        ? [shirtSlot]
        : [tieSlot(look), shirtSlot];
    case "bottomStyle":
      return itemSlot("bottomStyle", "pants", "avatar.bottomColor", bottomStyleOf(look), PANTS);
    case "shoeType": {
      const id = shoeTypeOf(look);
      const colors = DRESS_SHOES.includes(id) ? LEATHER : SHOES;
      return itemSlot("shoeType", "shoes", "avatar.shoeColor", id, colors);
    }
    case "socks":
      return (look.socks ?? "none") === "none"
        ? []
        : [slot("socksColor", "avatar.socksColor", SOCKS, "#efede6")];
    case "hat":
      return itemSlot("hat", "hatColor", "avatar.hatColor", look.hat ?? "none", ITEMS);
    case "glassesStyle":
      return itemSlot(
        "glassesStyle",
        "glassesColor",
        "avatar.glassesColor",
        glassesStyleOf(look),
        ITEMS,
      );
    case "neckwear":
      return itemSlot("neckwear", "neckColor", "avatar.neckColor", look.neckwear ?? "none", ITEMS);
    case "bagStyle":
      return itemSlot("bagStyle", "bagColor", "avatar.bagColor", bagStyleOf(look), ITEMS);
    default:
      return [];
  }
}

// ── はじめに 選ぶ（男性・女性・どちらも） ─────────────────

/**
 * 男性・女性を 選んだ ときに 変わる 所。体の 形と、その 性別では ならべない 髪・ひげだけを 変える
 * （顔・色・服は そのまま。「もどす」で 前の 見た目に もどれる）。どちらも は 何も 変えない。
 */
export function pickWho(who: PartsFor, look: Look): Partial<Look> {
  if (who === "any") return {};
  const patch: Partial<Look> = {};
  if (look.figure !== who) {
    patch.figure = who;
    // はじめの 髪の ままの 人は、女性らしい はじめの 髪に する
    if (who === "f" && look.hairStyle === DEFAULT_AVATAR.hairStyle) patch.hairStyle = "bob";
  }
  if (who === "m") patch.bottom = "pants";
  const hidden = NOT_FOR[who];
  if (hidden.hairStyle?.includes(look.hairStyle))
    patch.hairStyle = who === "f" ? "bob" : DEFAULT_AVATAR.hairStyle;
  if (look.beard && hidden.beard?.includes(look.beard)) patch.beard = "none";
  return patch;
}

// ── 選ぶ ───────────────────────────────────────────

/** 色の 持ち主。mine = 学生が 自分で 選んだ 色、given = おすすめ・おまかせが 付けた 色。 */
export interface Owned {
  mine: ReadonlySet<string>;
  given: Partial<Look>;
  /** はじめに 着て いた 物（開いた 時の 自分か、おすすめ）。同じ 部品に もどると、色も もどる。 */
  home?: Partial<Look>;
  /** 自分の はだと 髪の 色（開いた 時の 色か、自分で 選んだ 色）。おすすめの 色では 変わらない。 */
  self?: Partial<Pick<Look, "skin" | "hair">>;
}
export const NOBODY: Owned = { mine: new Set(), given: {} };

const COLOR_KEYS: readonly ColorKey[] = [
  "coat",
  "coat2",
  "pants",
  "shoes",
  "hatColor",
  "bagColor",
  "neckColor",
  "glassesColor",
];
/** だれも 変えて いない 色（はじめの 設定と、それぞれの 部品の はじめの 色）。 */
let stock: Map<ColorKey, Set<string>> | null = null;
function stockOf(key: ColorKey): Set<string> {
  if (!stock) {
    stock = new Map(COLOR_KEYS.map((k) => [k, new Set([DEFAULT_AVATAR[k] ?? ""])]));
    for (const kind of Object.keys(START) as PartKind[])
      for (const id of idsOf(kind))
        for (const [k, c] of Object.entries(lookOf(kind, id)))
          stock.get(k as ColorKey)?.add(c as string);
    for (const c of ALOHAS) stock.get("coat")!.add(c);
  }
  return stock.get(key)!;
}
const isMine = (key: ColorKey, look: Look, own: Owned): boolean => {
  const c = look[key];
  if (own.mine.has(key)) return true;
  return c !== undefined && c !== own.given[key] && !stockOf(key).has(c);
};

/**
 * 部品を 選んだ ときに 変わる 所。色は、学生が 選んだ 物なら そのまま、まだなら その 部品の はじめの 色
 * （はじめに 着て いた 部品に もどった ときは、その 時の 色）。
 */
export function pickPart<K extends PartKind>(
  k: K,
  id: PartId<K>,
  look: Look,
  own: Owned = NOBODY,
): Partial<Look> {
  const patch = lookOf(k, id) as Partial<Look>;
  const { home } = own;
  if (home?.[k as keyof Look] === id)
    for (const key of COLOR_KEYS) if (key in patch && home[key]) patch[key] = home[key];
  // 着て いる 物を もう一度 選んでも、色は 変えない
  const same = !(k in patch) || look[k as keyof Look] === id;
  for (const key of COLOR_KEYS)
    if (key in patch && (same || isMine(key, look, own))) delete patch[key];
  if (k === "cheek") patch.blush = id !== "none";
  // 髪と 同じ 色の ままだと、選んでも 変わらない
  if (k === "hairTip" && id !== "none" && (look.hair2 ?? look.hair) === look.hair)
    patch.hair2 = HAIR_TIPS[0];
  return patch;
}

/** 服の 種類を 選んだ ときに 変わる 所。アロハは 明るい 地の 色と サンダル、サンタは 黒い ブーツに そろえる。 */
export function pickOutfit(o: Look["outfit"], look: Look, own: Owned = NOBODY): Partial<Look> {
  if (o === look.outfit) return { outfit: o };
  if (o === "casual" && look.outfit === "aloha")
    // アロハの 地の 色と サンダルは、アロハの 間だけ
    return {
      ...pickPart(
        "casualStyle",
        casualStyleOf(look),
        { ...look, casualStyle: undefined, outfit: o },
        own,
      ),
      shoeType: "sneaker",
      shoes: "#f4f4f2",
    };
  if (o === "aloha")
    return {
      outfit: o,
      coat: ALOHAS.includes(look.coat) || isMine("coat", look, own) ? look.coat : ALOHAS[0]!,
      shoeType: "sandal",
      shoes: "#5b4a3f",
    };
  if (o === "santa") return { outfit: o, shoeType: "leather", shoes: "#24201f" };
  if (o === "suit" && !DRESS_SHOES.includes(shoeTypeOf(look)))
    return { outfit: o, shoeType: "leather", shoes: "#24201f" };
  return { outfit: o };
}
