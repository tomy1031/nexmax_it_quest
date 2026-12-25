import type { PartKind } from "@/three/avatar/catalog";

/**
 * 部品の カードの 絵の 名前（public/img/avatar/<頭>-<id>.webp）。撮るのは scripts/avatar_thumbs.mjs。
 * ここに ない 種類（まゆ・目・鼻・口・ほっぺ・ひげ・もよう）は、今の 自分の 顔と 服の 色で その場で 描く。
 * React・three は import しない（node の 台本も 読む）。
 */
export const PICTURE = {
  hairStyle: "hair",
  hairTip: "tip",
  casualStyle: "casual",
  topMark: "mk",
  suitStyle: "ss",
  suitNeck: "sn",
  bottomStyle: "bs",
  shoeType: "shoe",
  socks: "sk",
  hat: "hat",
  glassesStyle: "glasses",
  accessory: "acc",
  neckwear: "neck",
  bagStyle: "bag",
  kigurumi: "kig",
} as const satisfies Partial<Record<PartKind, string>>;
export type PictureKind = keyof typeof PICTURE;

export const partPicture = (k: PictureKind, id: string) => `${PICTURE[k]}-${id}`;

/** カードの 絵に かける 自分の 色（CSS の 名前。AvatarPanel が 値を 入れる）。 */
export const DYE = {
  hair: "--av-hair",
  suit: "--av-suit",
  coat: "--av-coat",
  pajama: "--av-pajama",
};
