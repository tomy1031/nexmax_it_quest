import type { SceneId } from "@/content/schema";

/** 自社開発 IDO の ステージの 場面の 名前（docs/design/19_案件の構成.md §23）。 */
const IDO_SCENES = ["osaka-castle"] as const;

export function isIdoScene(id: SceneId): boolean {
  return (IDO_SCENES as readonly string[]).includes(id);
}
