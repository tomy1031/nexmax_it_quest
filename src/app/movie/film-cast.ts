import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import type { ChibiBuild } from "@/three/Chibi";
import type { AvatarLook } from "@/three/face-parts";

/**
 * オープニングの 動画の 主人公 2人（docs/design/24_オープニングの動画.md）。
 * 女の子と 男の子を いつも 同じ 大きさ・同じ 長さで 出す。future は 2032年の 自分（同じ 顔・同じ 色の リュック）。
 */
export type Hero = "f" | "m";

const BASE: AvatarLook = {
  ...DEFAULT_AVATAR,
  outfit: "casual",
  blush: true,
  cheek: "round",
  eyes: "gloss",
  eyeMotif: "elegant",
  mouth: "soft",
  eyebrow: "soft",
  glasses: false,
  bag: true,
  bagStyle: "backpack",
  shoeType: "sneaker",
  shoes: "#f4f4f2",
};

/** 未来の 2人の 体の 割合。頭を 少し 小さく・足を 長く して、大人に なった 姿に する（tomy さん「より 魅力的に」「ちょっと やせすぎ。顔だけ」2026-12-22）。 */
export const GROWN: ChibiBuild = { head: 0.84, leg: 1.46, arm: 1.14, wide: 0.92 };

export const HEROES: Record<Hero, { now: AvatarLook; future: AvatarLook; accent: string }> = {
  f: {
    accent: "#ff8a6b",
    now: {
      ...BASE,
      figure: "f",
      height: 160,
      skin: "#fbdfc8",
      hair: "#3f2a22",
      hairStyle: "twin",
      casualStyle: "hoodie",
      coat: "#ff9d80",
      pants: "#3d4f78",
      bottom: "pants",
      bagColor: "#e8573f",
    },
    future: {
      ...BASE,
      figure: "f",
      height: 174,
      skin: "#fbdfc8",
      hair: "#5b3a2a",
      hairStyle: "longwave",
      faceShape: "oval",
      accessory: "earrings",
      casualStyle: "jacket",
      coat: "#fff6ea",
      shirt: "#ff8f7a",
      pants: "#2b3350",
      bottom: "pants",
      neckwear: "lanyard",
      neckColor: "#e8573f",
      mouth: "smile",
      bagColor: "#e8573f",
    },
  },
  m: {
    accent: "#38b6d8",
    now: {
      ...BASE,
      figure: "m",
      height: 164,
      skin: "#f7d8bd",
      hair: "#2c2422",
      hairStyle: "messy",
      casualStyle: "hoodie",
      coat: "#58c3d8",
      pants: "#4a5470",
      bagColor: "#1f86b8",
    },
    future: {
      ...BASE,
      figure: "m",
      height: 180,
      skin: "#f7d8bd",
      hair: "#3b2a22",
      hairStyle: "center",
      faceShape: "oval",
      casualStyle: "jacket",
      coat: "#24345c",
      shirt: "#ffffff",
      pants: "#55606e",
      neckwear: "lanyard",
      neckColor: "#1f86b8",
      bagColor: "#1f86b8",
    },
  },
};

/** 動画の お客さん（架空の 人。町の 店の 人）。 */
export const FILM_CLIENT: AvatarConfig = {
  ...DEFAULT_AVATAR,
  outfit: "casual",
  casualStyle: "cardigan",
  figure: "f",
  height: 158,
  skin: "#f3cfb2",
  hair: "#8d8682",
  hairStyle: "bun",
  eyes: "calm",
  glasses: true,
  glassesStyle: "round",
  glassesColor: "#7a5a3b",
  coat: "#b7d6a5",
  pants: "#6a5a52",
  bag: false,
  bagStyle: "none",
};
