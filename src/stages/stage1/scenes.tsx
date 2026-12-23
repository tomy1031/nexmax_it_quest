import type { SceneId } from "@/content/schema";
import { HomeScene } from "@/stages/stage1/HomeScene";
import { StreetScene } from "@/stages/stage1/StreetScene";
import { ConcourseScene } from "@/stages/stage1/ConcourseScene";
import { PlatformScene } from "@/stages/stage1/PlatformScene";
import { TrainScene } from "@/stages/stage1/TrainScene";
import { HommachiScene } from "@/stages/stage1/HommachiScene";
import { AwazaGateScene } from "@/stages/stage1/AwazaGateScene";
import { OfficeHallScene, OfficeLobbyScene } from "@/stages/stage1/OfficeScenes";

/** 台本の scene の名前 → 3D の場面（帰りの 電車の 夜の 場面も ここ。生活の ステージでも 駅は ステージ1の 部品）。 */
export function Stage1Scene({ id }: { id: SceneId }) {
  switch (id) {
    case "home":
      return <HomeScene />;
    // 入社式の 前の 日の 夜（行き方を 調べる。docs/design/21_行き方を調べる.md）
    case "home-night":
      return <HomeScene night />;
    case "street":
      return <StreetScene />;
    case "tennoji-concourse":
      return <ConcourseScene />;
    case "tennoji-platform":
      return <PlatformScene placeId="tennoji" />;
    case "train-midosuji":
      return <TrainScene line="midosuji" crowded />;
    case "hommachi":
      return <HommachiScene />;
    case "hommachi-chuo":
      return <PlatformScene placeId="hommachi-chuo" />;
    case "train-chuo":
      return <TrainScene line="chuo" crowded={false} />;
    case "awaza":
      return <PlatformScene placeId="awaza" />;
    // 帰りの 電車（飲み会の あと）。朝の 駅と 電車を 夜に して 使い回す
    case "awaza-night":
      return <PlatformScene placeId="awaza-night" />;
    case "train-chuo-night":
      return <TrainScene line="chuo" crowded={false} night />;
    case "hommachi-night":
      return <HommachiScene night />;
    case "hommachi-midosuji-night":
      return <PlatformScene placeId="hommachi-midosuji-night" />;
    // 最終の 電車を 待つ ところ（なかもず 行きが 出た あと）。まちがえた 電車の やり直しは、ここから 始める
    case "hommachi-midosuji-last":
      return <PlatformScene placeId="hommachi-midosuji-last" />;
    case "train-midosuji-night":
      return <TrainScene line="midosuji" crowded={false} night />;
    case "tennoji-night":
      return <PlatformScene placeId="tennoji-night" />;
    // 雨の 朝（電車が おくれる）。朝の 家・道・ホームを 雨に して 使い回す。阿波座の 改札は 新しい 場面
    case "home-rain":
      return <HomeScene rain />;
    case "street-rain":
      return <StreetScene rain />;
    case "tennoji-rain":
      return <PlatformScene placeId="tennoji-ame" />;
    case "awaza-gate":
      return <AwazaGateScene />;
    case "office-lobby":
      return <OfficeLobbyScene />;
    case "office-hall":
      return <OfficeHallScene />;
  }
}
