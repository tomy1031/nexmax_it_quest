import type { SceneId } from "@/content/schema";

/** 生活の ステージ（ランチ・飲み会）の 場面の 名前。 */
const LIFE_SCENES = ["restaurant", "sample-shop", "izakaya", "konbini"] as const;

export function isLifeScene(id: SceneId): boolean {
  return (LIFE_SCENES as readonly string[]).includes(id);
}
