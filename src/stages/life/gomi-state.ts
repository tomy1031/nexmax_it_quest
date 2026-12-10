import type { BinId } from "@/stages/life/gomi-parts";

/**
 * ごみの ステージの 見た目の 状態（台本の fx で 変わる）。画面に よらない 計算だけ（tests/gomi.test.ts で 見る）。
 * docs/design/08_ランチと飲み会.md §5-4。
 */

/** 分別の 台に 出す 物（ペットボトルは キャップ・ラベル・ボトルに 分かれる）。 */
export const ITEMS = [
  "pet",
  "cap",
  "label",
  "bottle",
  "bento",
  "can",
  "bin",
  "pack",
  "nama",
  "denchi",
] as const;
export type ItemId = (typeof ITEMS)[number];

/** 物の 正しい かご（大阪市の 分け方。docs/research/日本の生活.md「ごみ出しと 分別」）。電池は かごに 入れない。 */
export const ITEM_BIN: Partial<Record<ItemId, BinId>> = {
  cap: "pura",
  label: "pura",
  bottle: "shigen",
  bento: "pura",
  can: "shigen",
  bin: "shigen",
  pack: "koshi",
  nama: "futsu",
};

/** 物の 場所。hidden = 袋の 中・かばんの 中。 */
export type ItemPlace = "hidden" | "table" | "held" | "aside" | BinId;

/** 普通ごみの 袋の 場所。spot = 部屋から 持って きて 入口に 置いた／carry = 持って 歩く／down = ごみ置き場の 前に 置いた。 */
export type BagPlace = "spot" | "carry" | "down" | "dai" | "okiba";

export interface GomiState {
  bag: BagPlace;
  items: Record<ItemId, ItemPlace>;
  phone: boolean;
  net: boolean;
  crow: boolean;
  bye: boolean;
}

export function initialGomi(): GomiState {
  const items = Object.fromEntries(ITEMS.map((id) => [id, "hidden"])) as Record<ItemId, ItemPlace>;
  return { bag: "spot", items, phone: false, net: false, crow: false, bye: false };
}

/** 台の 上に 出す 物（ペットボトルは 分ける 前の 形）。 */
const ON_TABLE: ItemId[] = ["pet", "bento", "can", "bin", "pack", "nama", "denchi"];

/** 台本の fx を 1つ 当てる（知らない fx は そのまま）。 */
export function applyGomiFx(s: GomiState, id: string): GomiState {
  const items = { ...s.items };
  const set = (patch: Partial<GomiState>) => ({ ...s, ...patch, items });
  switch (id) {
    case "phone":
      return set({ phone: true });
    case "phone-off":
      return set({ phone: false });
    case "hold-bag":
      return set({ bag: "carry" });
    case "bag-down":
      return set({ bag: s.bag === "spot" || s.bag === "carry" ? "down" : s.bag });
    case "open-bag":
      for (const it of ON_TABLE) if (items[it] === "hidden") items[it] = "table";
      return set({ bag: "dai" });
    case "split-pet":
      items.pet = "hidden";
      items.cap = "aside";
      items.label = "aside";
      items.bottle = "aside";
      return set({});
    case "pocket-denchi":
      items.denchi = "hidden";
      return set({});
    case "put-bag":
      return set({ bag: "okiba" });
    case "net":
      return set({ net: true });
    case "crow":
      return set({ crow: true });
    case "done":
      return set({ bye: true });
  }
  if (id.startsWith("hold-")) {
    const it = id.slice(5) as ItemId;
    if ((ITEMS as readonly string[]).includes(it)) {
      // 前に 持って いた 物は 台に もどす（ふつうは 入れて から 次を 持つ）
      for (const k of ITEMS)
        if (items[k] === "held")
          items[k] = k === "cap" || k === "label" || k === "bottle" ? "aside" : "table";
      items[it] = "held";
    }
    return set({});
  }
  if (id.startsWith("drop-")) {
    const it = id.slice(5) as ItemId;
    const bin = ITEM_BIN[it];
    if (bin) items[it] = bin;
    return set({});
  }
  return s;
}

/** 復習で とちゅうの 場面から 始める ときの 見た目（その 時点で すんで いる fx）。 */
export const GOMI_DONE_AT: Record<string, string[]> = {
  "s02-aisatsu": ["hold-bag"],
  "s03-bunbetsu": ["hold-bag", "bag-down", "open-bag"],
  "s04-asa": [
    "hold-bag",
    "bag-down",
    "open-bag",
    "split-pet",
    "drop-cap",
    "drop-label",
    "drop-bottle",
    "drop-bento",
    "drop-can",
    "drop-bin",
    "drop-pack",
    "drop-nama",
    "pocket-denchi",
  ],
};
