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
  "yubinkyoku",
  "veranda",
  "shin-kaisatsu",
  "shin-home",
  "shin-shanai",
  "kyoto-eki",
  "nara-eki",
  "nara-koen",
  "hanami-koen",
  "matsuri-hiroba",
  "hatsumode-jinja",
  "daibutsu",
  "kobe-eki",
  "kitano",
  "nankinmachi",
  "meriken",
  "inari",
  "fudosan",
  "hyakkin",
  "hankoya",
  "panya",
  "heya-room",
  "kenshin-kaijo",
] as const;

export function isLifeScene(id: SceneId): boolean {
  return (LIFE_SCENES as readonly string[]).includes(id);
}
