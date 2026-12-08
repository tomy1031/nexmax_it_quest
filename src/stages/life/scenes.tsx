import type { SceneId } from "@/content/schema";
import { IzakayaScene } from "@/stages/life/IzakayaScene";
import { RestaurantScene } from "@/stages/life/RestaurantScene";
import { SampleShopScene } from "@/stages/life/SampleShopScene";

/** 台本の scene の名前 → 3D の場面（生活の ステージ）。 */
export function LifeScene({ id }: { id: SceneId }) {
  switch (id) {
    case "restaurant":
      return <RestaurantScene />;
    case "sample-shop":
      return <SampleShopScene />;
    case "izakaya":
      return <IzakayaScene />;
    default:
      return null;
  }
}
