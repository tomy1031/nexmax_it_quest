import type { SceneId } from "@/content/schema";

/** 生活の ステージ（ランチ・飲み会・コンビニ・スーパー）の 場面の 名前。 */
const LIFE_SCENES = [
  "restaurant",
  "sample-shop",
  "izakaya",
  "konbini",
  "supermarket",
  "drugstore",
  "kuyakusho",
  "ginko",
  "gomi",
  "clinic",
  "bosai-machi",
  "yubin",
  "home-yubin",
  "kyoto-eki",
  "inari",
  "fudosan",
  "heya-room",
  "kenshin-kaijo",
] as const;

export function isLifeScene(id: SceneId): boolean {
  return (LIFE_SCENES as readonly string[]).includes(id);
}
