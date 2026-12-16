import type { SceneId } from "@/content/schema";

/**
 * SES の ステージの 場面の 名前（スキルシートと 面接: docs/design/12_スキルシートと面接.md §10・
 * はじめての 日: docs/design/13_はじめての日.md §11）。ここに ある 場面では、入館証を 持って いれば 首に かける（Player）。
 */
const SES_SCENES = ["neon-tower", "neon-meeting", "neon-lobby", "neon-office"] as const;

export function isSesScene(id: SceneId): boolean {
  return (SES_SCENES as readonly string[]).includes(id);
}
