import charactersJson from "@content/characters.json";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import type { Line } from "@/stages/play-store";

/**
 * 面接の 日に 出る 人の 見た目（docs/design/12_スキルシートと面接.md §3）。
 * 見た目は content/characters.json の look を 使う。まだ 無い id の ときは、仕様の 見た目に 近い 仮の 見た目で 出す
 * （止まらない ように。人物の データは 別の 作業で 足す）。
 */

type Look = Partial<AvatarConfig>;
const LOOKS = (charactersJson as unknown as { characters: { id: string; look?: Look }[] })
  .characters;

function lookOf(id: string): Look | undefined {
  return LOOKS.find((c) => c.id === id)?.look;
}

/** 仕様の 見た目に 近い 仮の 見た目（characters.json に まだ 無い とき だけ）。 */
const FALLBACK: Record<
  "okuda-suit" | "risa" | "kimura" | "neon-reception" | "neon-stranger",
  Look
> = {
  // 奥田さん: くせの ある 黒い 髪・黒ぶちの 四角い めがね・紺の スーツ
  "okuda-suit": {
    outfit: "suit",
    figure: "m",
    skin: "#f1c9a5",
    hair: "#1f1a17",
    hairStyle: "perm",
    glasses: true,
    glassesStyle: "square",
    glassesColor: "#1f1f24",
    height: 172,
    eyes: "calm",
    suit: "#26314f",
    shirt: "#ffffff",
    tie: "#3b5a8c",
    pants: "#26314f",
  },
  // りささん: 紺の スーツ・低い 位置で 結んだ 長い 黒い 髪・まっすぐの 前髪・めがね 無し
  risa: {
    outfit: "suit",
    figure: "f",
    bottom: "skirt",
    skin: "#f5d5b8",
    hair: "#1d1715",
    hairStyle: "lowpony",
    glasses: false,
    height: 160,
    eyes: "lashes",
    suit: "#26314f",
    shirt: "#ffffff",
    tie: "#9cc4e8",
    pants: "#26314f",
  },
  // 木村さん（架空の 人）: グレーの スーツ・めがね・40代
  kimura: {
    outfit: "suit",
    figure: "m",
    skin: "#eec39c",
    hair: "#3a3330",
    hairStyle: "side",
    glasses: true,
    glassesStyle: "square",
    glassesColor: "#4a4a52",
    height: 174,
    eyes: "calm",
    suit: "#6b707c",
    shirt: "#f4f6f8",
    tie: "#2f5d50",
    pants: "#5d626d",
  },
  // ネオンモールの 受付の 人（架空。ミントの 制服。docs/design/13_はじめての日.md §3）
  "neon-reception": {
    outfit: "suit",
    figure: "f",
    bottom: "skirt",
    skin: "#f3d2b6",
    hair: "#2b211c",
    hairStyle: "bun",
    glasses: false,
    height: 160,
    eyes: "lashes",
    suit: "#5fb3a5",
    shirt: "#ffffff",
    tie: "#ffab96",
    pants: "#5fb3a5",
  },
  // ゲートの 知らない 人（架空。ほかの 会社の 人。悪い 人に しない。§3）
  "neon-stranger": {
    outfit: "suit",
    figure: "m",
    skin: "#eec7a3",
    hair: "#3a2c24",
    hairStyle: "side",
    glasses: false,
    height: 170,
    eyes: "calm",
    suit: "#4a5568",
    shirt: "#f4f6f8",
    tie: "#b5653f",
    pants: "#4a5568",
  },
};

function build(look: Look): AvatarConfig {
  return { ...DEFAULT_AVATAR, ...look, bag: false, bagStyle: "none" } as AvatarConfig;
}

/** 面接の 日の 奥田さん（スーツ）。okuda-suit が 無ければ、ふだんの 奥田さんの 顔と 髪に スーツを 着せる。 */
export function okudaSuitLook(): AvatarConfig {
  const suit = lookOf("okuda-suit");
  if (suit) return build(suit);
  const plain = lookOf("okuda");
  const f = FALLBACK["okuda-suit"];
  if (plain)
    return build({
      ...plain,
      outfit: "suit",
      suit: f.suit,
      shirt: f.shirt,
      tie: f.tie,
      pants: f.pants,
    });
  return build(f);
}

/**
 * お客さまの 会社（SES の 現場）の 奥田さん（濃い 緑の ジャケットの ビジネスカジュアル）。
 * SES の 現場は 最低限 ビジネスカジュアル（tomy さん 2026-12-15。docs/design/13_はじめての日.md §13）。パーカーは 着ない。
 * okuda-biz が 無ければ、ふだんの 奥田さんの 顔と 髪に ジャケットを 着せる。
 */
export function okudaLook(): AvatarConfig {
  const biz = lookOf("okuda-biz");
  if (biz) return build(biz);
  const plain = lookOf("okuda");
  return build({
    ...(plain ?? FALLBACK["okuda-suit"]),
    outfit: "casual",
    casualStyle: "jacket",
    coat: "#2E4034",
    shoeType: "leather",
  });
}

/** ネオンモールの 1階の 受付の 人（content/characters.json の neon-reception）。 */
export function neonReceptionLook(): AvatarConfig {
  return build(lookOf("neon-reception") ?? FALLBACK["neon-reception"]);
}

/** ゲートで 困って いる 知らない 人（content/characters.json の neon-stranger）。 */
export function neonStrangerLook(): AvatarConfig {
  return build(lookOf("neon-stranger") ?? FALLBACK["neon-stranger"]);
}

export function risaLook(): AvatarConfig {
  return build(lookOf("risa") ?? FALLBACK.risa);
}

/** 松井社長（オフィスの エレベーターの 前。帰社日）。 */
export function matsuiLook(): AvatarConfig {
  return build(lookOf("matsui") ?? FALLBACK["okuda-suit"]);
}

export function kimuraLook(): AvatarConfig {
  return build(lookOf("kimura") ?? FALLBACK.kimura);
}

/** ネオンモールの 原田部長（木村さんの 上の 人。架空。docs/design/24_レクチャーの時間.md §12-3）。 */
export function haradaLook(): AvatarConfig {
  return build(lookOf("harada") ?? FALLBACK.kimura);
}

/** ネオンモールの 森さん（木村さんの チームの 若い 人。架空。社員食堂。docs/design/19_案件の構成.md §2）。 */
export function moriLook(): AvatarConfig {
  return build(
    lookOf("mori") ?? { ...FALLBACK["neon-reception"], outfit: "casual", casualStyle: "cardigan" },
  );
}

/** いま 話して いる 人か（台本の 話す 人の id。奥田さんは okuda でも okuda-suit でも よい）。 */
export function speaking(line: Line | null, who: "okuda" | "risa" | "kimura" | "harada"): boolean {
  if (!line) return false;
  // 話す 人の id は 別の 作業で 足す ので、文字列として くらべる
  const id: string = line.who;
  if (who === "okuda") return id === "okuda" || id === "okuda-suit";
  return id === who;
}
