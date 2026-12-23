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
import { YubinScene } from "@/stages/life/YubinScene";
import { ShinHomeScene, ShinKaisatsuScene, ShinShanaiScene } from "@/stages/life/ShinkansenScene";
import { VerandaScene } from "@/stages/life/VerandaScene";
import { YubinkyokuScene } from "@/stages/life/YubinkyokuScene";
import { HomeScene } from "@/stages/stage1/HomeScene";
import { KyotoEkiScene } from "@/stages/life/KyotoEkiScene";
import { InariScene } from "@/stages/life/InariScene";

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
    // 不在票と 再配達（前半は 郵便受け、後半は ステージ1の 家を 夜に して 使い回す）
    case "yubin":
      return <YubinScene />;
    case "home-yubin":
      return <HomeScene yubin />;
    // 郵便局の 中（国際郵便）
    case "yubinkyoku":
      return <YubinkyokuScene />;
    // 自分の 部屋の ベランダ（台風の 準備）
    case "veranda":
      return <VerandaScene />;
    // 新幹線（東京へ 出張）
    case "shin-kaisatsu":
      return <ShinKaisatsuScene />;
    case "shin-home":
      return <ShinHomeScene />;
    case "shin-shanai":
      return <ShinShanaiScene />;
    // 週末の 京都（京都駅 → 伏見稲荷大社）
    case "kyoto-eki":
      return <KyotoEkiScene />;
    case "inari":
      return <InariScene />;
    default:
      return null;
  }
}
