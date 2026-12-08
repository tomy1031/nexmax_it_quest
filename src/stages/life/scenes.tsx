import type { SceneId } from "@/content/schema";
import { RestaurantScene } from "@/stages/life/RestaurantScene";

/** 台本の scene の名前 → 3D の場面（生活の ステージ）。 */
export function LifeScene({ id }: { id: SceneId }) {
  switch (id) {
    case "restaurant":
      return <RestaurantScene />;
    default:
      return null;
  }
}
