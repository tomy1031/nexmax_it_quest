import type { AvatarConfig } from "@/lib/store";

/**
 * 顔の 設定の 型。目・まゆ・鼻・口・ほっぺ・しるしは 全部 プログラムの 線と 面で 描く（avatar/face/*.ts・brows.ts）。
 * 絵の ファイルは もう 読まない（前は public/img/face/ の 13枚を 読んで いた）。
 */

/** もようの 目（目の 形は avatar/face/eyes.ts の MOTIF_EYES）。 */
export const MOTIFS = [
  "blossom",
  "crescent",
  "bolt",
  "fox",
  "honey",
  "pixel",
  "moon",
  "spiral",
] as const;
export type EyeMotif = (typeof MOTIFS)[number];
/** elegant は 動画の 主人公だけの 切れ長の 目（src/three/elegant-eye.ts。着がえの 画面では 選べない）。 */
export type AvatarLook = AvatarConfig & {
  eyeMotif?: EyeMotif | "classic" | "elegant";
  /** 目じりと 口の 横の 笑いじわ（年を とった 登場人物・お年寄りだけ。学生は 選べない）。 */
  wrinkle?: boolean;
};
