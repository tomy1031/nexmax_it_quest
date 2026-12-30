import type { AvatarConfig } from "@/lib/store";
import type { UiKey } from "@/lib/t";
import { PARTS, known, type PartKind, type PartsFor } from "@/three/avatar/catalog";
import {
  bagStyleOf,
  casualStyleOf,
  cheekOf,
  glassesStyleOf,
  shoeTypeOf,
} from "@/three/avatar-parts";
import { bottomStyleOf, suitNeckOf } from "@/three/avatar/wear";
import { choicesOf, hasBottom, hasMark, hasSocks } from "@/ui/avatar/choose";
import type { Show } from "@/ui/avatar/mirror";
import type { ViewId } from "@/ui/avatar/stage-view";

/**
 * 着がえの 画面の 種類（顔・髪・服・小物）と 小さい 種類の 表。
 * 小さい 種類は、いまの 服で 選べる 物だけ 出す（when。スーツの 間は、上着や もようを 出さない）。
 */
type Look = AvatarConfig;

export type Category = "presets" | "face" | "hair" | "outfit" | "items";

export interface Tab {
  /** data-testid="avatar-tab-<id>" と、カメラの 寄り方（stage-view.ts の VIEWS）。 */
  id: ViewId;
  cat: Category;
  label: UiKey;
  /** カードが catalog.ts の 部品 そのまま の 種類。 */
  kind?: PartKind;
  /** カードの data-testid の 前の 部分。 */
  testid?: string;
  /** 選んだ あとの 動き（書いて いない 物は その場で はずむ）。 */
  show?: Show;
  when?: (look: Look) => boolean;
}

const casual = (l: Look) => l.outfit === "casual";
const suit = (l: Look) => l.outfit === "suit";
const usable = (k: PartKind) => (l: Look) => choicesOf(k, l).length > 0;

export const TABS: readonly Tab[] = [
  { id: "presets", cat: "presets", label: "avatar.cat.presets", show: "turn" },
  // 顔
  { id: "faceShape", cat: "face", label: "avatar.faceShape", testid: "avatar-face-shape" },
  { id: "skin", cat: "face", label: "avatar.skin" },
  { id: "eyes", cat: "face", label: "avatar.eyes", testid: "avatar-eyes" },
  { id: "eyebrow", cat: "face", label: "avatar.eyebrow", kind: "eyebrow", testid: "avatar-brow" },
  { id: "nose", cat: "face", label: "avatar.nose", kind: "nose", testid: "avatar-nose" },
  { id: "mouth", cat: "face", label: "avatar.mouth", kind: "mouth", testid: "avatar-mouth" },
  { id: "cheek", cat: "face", label: "avatar.blush", kind: "cheek", testid: "avatar-cheek" },
  {
    id: "faceMark",
    cat: "face",
    label: "avatar.faceMark",
    kind: "faceMark",
    testid: "avatar-mark",
  },
  { id: "beard", cat: "face", label: "avatar.part.beard", kind: "beard", testid: "avatar-beard" },
  // 髪
  {
    id: "hairStyle",
    cat: "hair",
    label: "avatar.hairStyle",
    kind: "hairStyle",
    testid: "avatar-hair",
    show: "sway",
  },
  { id: "hair", cat: "hair", label: "avatar.hair" },
  {
    id: "hairTip",
    cat: "hair",
    label: "avatar.part.hairTip",
    kind: "hairTip",
    testid: "avatar-tip",
  },
  // 服
  {
    id: "outfit",
    cat: "outfit",
    label: "avatar.outfitKind",
    testid: "avatar-outfit",
    show: "turn",
  },
  {
    id: "casualStyle",
    cat: "outfit",
    label: "avatar.coat",
    kind: "casualStyle",
    testid: "avatar-casual",
    show: "turn",
    when: casual,
  },
  {
    id: "topPattern",
    cat: "outfit",
    label: "avatar.part.topPattern",
    kind: "topPattern",
    testid: "avatar-pattern",
    show: "sway",
    when: casual,
  },
  {
    id: "topMark",
    cat: "outfit",
    label: "avatar.mark",
    kind: "topMark",
    testid: "avatar-chest",
    when: (l) => casual(l) && hasMark(l),
  },
  {
    id: "suitStyle",
    cat: "outfit",
    label: "avatar.suitShape",
    kind: "suitStyle",
    testid: "avatar-suit",
    show: "turn",
    when: suit,
  },
  {
    id: "suitNeck",
    cat: "outfit",
    label: "avatar.neckwear",
    kind: "suitNeck",
    testid: "avatar-suitneck",
    show: "sway",
    when: suit,
  },
  {
    id: "kigurumi",
    cat: "outfit",
    label: "avatar.kigurumiKind",
    kind: "kigurumi",
    testid: "avatar-kigurumi",
    show: "peek",
    when: (l) => l.outfit === "kigurumi",
  },
  {
    id: "bottomStyle",
    cat: "outfit",
    label: "avatar.part.bottomStyle",
    kind: "bottomStyle",
    testid: "avatar-bottom",
    show: "turn",
    when: (l) => casual(l) && hasBottom(l),
  },
  {
    id: "shoes",
    cat: "outfit",
    label: "avatar.shoes",
    kind: "shoeType",
    testid: "avatar-shoe",
    show: "sway",
    when: usable("shoeType"),
  },
  {
    id: "socks",
    cat: "outfit",
    label: "avatar.part.socks",
    kind: "socks",
    testid: "avatar-socks",
    show: "sway",
    when: (l) => casual(l) && hasSocks(l),
  },
  { id: "figure", cat: "outfit", label: "avatar.figure", testid: "avatar-figure", show: "sway" },
  // 小物
  {
    id: "hat",
    cat: "items",
    label: "avatar.hat",
    kind: "hat",
    testid: "avatar-hat",
    show: "sway",
    when: usable("hat"),
  },
  {
    id: "glasses",
    cat: "items",
    label: "avatar.glasses",
    kind: "glassesStyle",
    testid: "avatar-glasses",
    when: usable("glassesStyle"),
  },
  {
    id: "accessory",
    cat: "items",
    label: "avatar.accessory",
    kind: "accessory",
    testid: "avatar-acc",
    show: "sway",
    when: usable("accessory"),
  },
  {
    id: "neckwear",
    cat: "items",
    label: "avatar.neckwear",
    kind: "neckwear",
    testid: "avatar-neck",
    show: "sway",
    when: usable("neckwear"),
  },
  {
    id: "bag",
    cat: "items",
    label: "avatar.bag",
    kind: "bagStyle",
    testid: "avatar-bag",
    show: "sway",
    when: usable("bagStyle"),
  },
];
export const tabOf = (id: ViewId): Tab => TABS.find((x) => x.id === id) ?? TABS[0]!;
/** who = はじめに 選んだ 男性・女性・どちらも。選べる 物が「なし」だけの 種類（女性の ひげ など）は 出さない。 */
export const tabsOf = (cat: Category, look: Look, who?: PartsFor): Tab[] =>
  TABS.filter(
    (x) =>
      x.cat === cat &&
      (x.when?.(look) ?? true) &&
      (!x.kind || !who || choicesOf(x.kind, look, undefined, who).length > 1),
  );

/** いま 身に つけて いる id（カードの 緑の 輪・小さい 種類の 絵）。 */
export function wornId(k: PartKind, l: Look): string {
  switch (k) {
    case "casualStyle":
      return casualStyleOf(l);
    case "bottomStyle":
      return bottomStyleOf(l);
    case "shoeType":
      return shoeTypeOf(l);
    case "glassesStyle":
      return glassesStyleOf(l);
    case "bagStyle":
      return bagStyleOf(l);
    case "cheek":
      return cheekOf(l);
    case "suitNeck":
      return suitNeckOf(l);
    default:
      return known(k, l[k]) ?? FIRST[k] ?? PARTS[k].none ?? "";
  }
}
/** 選んで いない ときの 形（wear.ts と 同じ）。 */
const FIRST: Partial<Record<PartKind, string>> = {
  hairStyle: "model",
  suitStyle: "single",
  kigurumi: "bear",
  mouth: "smile",
  eyebrow: "soft",
  nose: "dot",
};
/** いま 着て いる 物（書いて いない 種類も、見えて いる id で うめる）。アロハの 間の coat は、上着の 色では ない。 */
export const homeOf = (l: Look): Partial<Look> => ({
  ...l,
  ...Object.fromEntries((Object.keys(PARTS) as PartKind[]).map((k) => [k, wornId(k, l)])),
  ...(l.outfit === "aloha" && { casualStyle: undefined }),
});
