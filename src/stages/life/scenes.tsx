import type { SceneId } from "@/content/schema";
import { IzakayaScene } from "@/stages/life/IzakayaScene";
import { KonbiniScene } from "@/stages/life/KonbiniScene";
import { RestaurantScene } from "@/stages/life/RestaurantScene";
import { SampleShopScene } from "@/stages/life/SampleShopScene";
import { SupermarketScene } from "@/stages/life/SupermarketScene";
import { DrugstoreScene } from "@/stages/life/DrugstoreScene";
import { KuyakushoScene } from "@/stages/life/KuyakushoScene";
import { GinkoScene } from "@/stages/life/GinkoScene";
import { GomiScene } from "@/stages/life/GomiScene";
import { ClinicScene } from "@/stages/life/ClinicScene";
import { BosaiScene } from "@/stages/life/BosaiScene";

/** 台本の scene の名前 → 3D の場面（生活の ステージ）。 */
export function LifeScene({ id }: { id: SceneId }) {
  switch (id) {
    case "restaurant":
      return <RestaurantScene />;
    case "sample-shop":
      return <SampleShopScene />;
    case "izakaya":
      return <IzakayaScene />;
    case "konbini":
      return <KonbiniScene />;
    case "supermarket":
      return <SupermarketScene />;
    case "drugstore":
      return <DrugstoreScene />;
    case "kuyakusho":
      return <KuyakushoScene />;
    case "ginko":
      return <GinkoScene />;
    case "gomi":
      return <GomiScene />;
    case "clinic":
      return <ClinicScene />;
    case "bosai-machi":
      return <BosaiScene />;
    default:
      return null;
  }
}
