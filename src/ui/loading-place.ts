import { usePlay } from "@/stages/play-store";

/** 読みこみ中の 窓に 見せる 行き先の 景色（public/img/ui/loading/<名前>.webp）。 */
export type LoadingPlace = "sakura" | "eki" | "kaisha" | "shiro" | "matsuri" | "mado";

/** 場面の id（src/three の 場面）から 景色を 決める。上から 先に 合った 物。 */
const PLACES: readonly [RegExp, LoadingPlace][] = [
  [/^(train|shin-shanai)/, "mado"],
  [/(eki|tennoji|hommachi|awaza|kaisatsu|platform)/, "eki"],
  [/(castle|inari|daibutsu|jinja|nara|fudosan|kitano|meriken)/, "shiro"],
  [/(matsuri|izakaya|night|nankinmachi|restaurant)/, "matsuri"],
  [/(office|meeting|neon|shokudo|kaijo|mg-site|bosai)/, "kaisha"],
];

/** いま 行く 所の 景色。場面が まだ 分からない とき（ステージに 入る 前）は、ステージなら 会社、ほかは 桜の 通り。 */
export function loadingPlace(): LoadingPlace {
  const { scene } = usePlay.getState();
  if (!window.location.pathname.includes("/stage/")) return "sakura";
  if (!scene) return "kaisha";
  return PLACES.find(([re]) => re.test(scene))?.[1] ?? "sakura";
}
