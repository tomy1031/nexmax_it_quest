import type { UiKey } from "@/lib/t";
import type { AvatarConfig } from "@/lib/store";
import type { AvatarLook, EyeMotif } from "@/three/face-parts";

type EyeStyle = AvatarConfig["eyes"];

/**
 * 目の 選択肢の 表。目を 足す ときは ここに 1行 足す（形は avatar/face/eyes.ts の EYES・MOTIF_EYES）。
 * - id: 着がえの ボタンの 名前（テストの data-testid も これ）。保存するのは eyes と motif だけ。
 * - group: 並べる 見出し。null は 着がえの 画面に 出さない（ほかの 目と 見分けが 付かないもの。
 *   保存した 人の 目は そのまま 描け、着がえでは その 人にだけ 先頭に 出す。tomy さん 2026-11-25・2026-12-22）。
 */
export interface EyeDesign {
  id: string;
  eyes: EyeStyle;
  motif?: EyeMotif | "classic";
  label: UiKey;
  group: EyeGroup | null;
}
export type EyeGroup = "soft" | "cute" | "kira" | "cool" | "mood";
export const EYE_GROUPS: readonly { id: EyeGroup; label: UiKey }[] = [
  { id: "soft", label: "avatar.eyeGroup.soft" },
  { id: "cute", label: "avatar.eyeGroup.cute" },
  { id: "kira", label: "avatar.eyeGroup.kira" },
  { id: "cool", label: "avatar.eyeGroup.cool" },
  { id: "mood", label: "avatar.eyeGroup.mood" },
];

const d = (
  group: EyeGroup | null,
  id: string,
  label: UiKey,
  eyes = id as EyeStyle,
  motif?: EyeDesign["motif"],
): EyeDesign => ({ id, eyes, motif, label, group });

export const EYE_DESIGNS: readonly EyeDesign[] = [
  // つやの ある 8種類（似た 形が となりに ならない 順）
  d("soft", "softRound", "avatar.eyes.softRound"),
  d("soft", "softSmall", "avatar.eyes.softSmall"),
  d("soft", "softSparkle", "avatar.eyes.softSparkle"),
  d("soft", "softAlmond", "avatar.eyes.softAlmond"),
  d("soft", "softDroopy", "avatar.eyes.softDroopy"),
  d("soft", "softShine", "avatar.eyes.softShine"),
  d("soft", "softCat", "avatar.eyes.softCat"),
  d("soft", "softCool", "avatar.eyes.softCool"),
  d("cute", "round", "avatar.eyes.round"),
  d("cute", "dot", "avatar.eyes.dot"),
  d("cute", "bright", "avatar.eyes.bright"),
  d("cute", "droopy", "avatar.eyes.droopy"),
  d("cute", "gloss", "avatar.eyes.gloss"),
  d("cute", "sparkle", "avatar.eyes.lashes"),
  d("kira", "twinkle", "avatar.eyes.twinkle"),
  d("kira", "jewel", "avatar.eyes.jewel"),
  d("kira", "heart", "avatar.eyes.heart"),
  d("kira", "star", "avatar.eyes.star"),
  d("kira", "blossom", "avatar.eyes.blossom", "gloss", "blossom"),
  d("kira", "moon", "avatar.eyes.moon", "jewel", "moon"),
  d("kira", "bolt", "avatar.eyes.bolt", "bright", "bolt"),
  d("kira", "teary", "avatar.eyes.teary"),
  d("cool", "sharp", "avatar.eyes.sharp"),
  d("cool", "cat", "avatar.eyes.cat"),
  d("cool", "cool", "avatar.eyes.cool"),
  d("cool", "sleepy", "avatar.eyes.sleepy"),
  d("mood", "smile", "avatar.eyes.smile"),
  d("mood", "laugh", "avatar.eyes.laugh"),
  d("mood", "wink", "avatar.eyes.wink"),
  d("mood", "peace", "avatar.eyes.peace"),
  d("mood", "wide", "avatar.eyes.wide"),
  d("mood", "jito", "avatar.eyes.jito"),
  d("mood", "starry", "avatar.eyes.starry"),
  d("mood", "spiral", "avatar.eyes.spiral", "roly", "spiral"),
  d("mood", "pixel", "avatar.eyes.pixel", "round", "pixel"),
  // ここから 下は 保存した 人だけ（まる・つやつや・ほうせき・ねこ目 などと ほとんど 同じ）
  d(null, "small", "avatar.eyes.small"),
  d(null, "calm", "avatar.eyes.calm"),
  d(null, "flick", "avatar.eyes.flick"),
  d(null, "egg", "avatar.eyes.egg"),
  d(null, "lashes", "avatar.eyes.lashes"),
  d(null, "roly", "avatar.eyes.roly"),
  d(null, "wing", "avatar.eyes.wing"),
  d(null, "classic-round", "avatar.eyes.round", "round", "classic"),
  d(null, "classic-bright", "avatar.eyes.bright", "bright", "classic"),
  d(null, "classic-sharp", "avatar.eyes.sharp", "sharp", "classic"),
  d(null, "classic-droopy", "avatar.eyes.droopy", "droopy", "classic"),
  d(null, "crescent", "avatar.eyes.cool", "jito", "crescent"),
  d(null, "fox", "avatar.eyes.cat", "cat", "fox"),
  d(null, "honey", "avatar.eyes.jewel", "droopy", "honey"),
];

const SIMPLE = ["round", "bright", "sharp", "droopy"];
/** いまの アバターの 目が 表の どれか。motif の 無い 古い 保存は、その 形の 目に する。 */
export function eyeDesignOf(cfg: Pick<AvatarLook, "eyes" | "eyeMotif">): EyeDesign {
  const eyes = cfg.eyes ?? "round";
  // 「今までの 絵」は、まる・ぱっちり・きりっ・たれ目 だけに ある。ほかの 形では ふつうの 絵と 同じ
  const motif = cfg.eyeMotif === "classic" && !SIMPLE.includes(eyes) ? undefined : cfg.eyeMotif;
  return (
    EYE_DESIGNS.find((e) => (motif && motif !== "classic" ? e.motif === motif : false)) ??
    EYE_DESIGNS.find((e) => e.eyes === eyes && e.motif === motif) ??
    EYE_DESIGNS[0]!
  );
}
