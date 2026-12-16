import type { SceneId } from "@/content/schema";

/** 受託の 本編（%client%）の 場面の 名前（docs/design/19_案件の構成.md §18）。 */
const JUTA_SCENES = ["mg-site"] as const;

export function isJutaScene(id: SceneId): boolean {
  return (JUTA_SCENES as readonly string[]).includes(id);
}
