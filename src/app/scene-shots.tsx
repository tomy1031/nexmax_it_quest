import type { ShotDef } from "@/app/shots";
import { DEFAULT_AVATAR } from "@/lib/store";
import { BosaiScene } from "@/stages/life/BosaiScene";
import { GomiScene } from "@/stages/life/GomiScene";
import { KonbiniScene } from "@/stages/life/KonbiniScene";
import { SampleShopScene } from "@/stages/life/SampleShopScene";
import { YubinScene } from "@/stages/life/YubinScene";
import { HomeScene } from "@/stages/stage1/HomeScene";
import { Stage1Scene } from "@/stages/stage1/scenes";
import { MeetingRoomScene } from "@/stages/stage2/MeetingRoomScene";
import { OfficeFloorScene } from "@/stages/stage2/OfficeFloorScene";
import { Chibi } from "@/three/Chibi";

/**
 * 見本（開発用）: 生活の 場面を 好きな 所から 見る（日本の 3D 素材の 置きかえを 写真で 確かめる。docs/design/12_日本の3D素材.md §9）。
 * /factory?shot=scene-view&scene=gomi&cam=x,y,z&look=x,y,z&fov=50&me=x,z
 * scene: gomi・yubin・bosai・home・home-rain・home-yubin・meeting（ステージ2の ミーティングルーム）・
 * office（ステージ2の オフィスの 席）・sample（食品サンプルの 店）・konbini（コンビニ）。冬は &season=winter（こたつ）。
 * 帰りの 通勤の 夜の 駅（ネオンモールの 広告を 確かめる）: awaza-night・hommachi-night・hommachi-midosuji-night・tennoji-night。
 * 店の 演出（料理が 来る・台の 上の 商品）まで 見る ときは shop-view（src/app/food-shots.tsx）。
 * me: ちびキャラ（大きさを くらべる）を 立たせる 所。画質「軽い」は 設定（localStorage）で 切りかえる。
 */
const q = () => new URLSearchParams(typeof location === "undefined" ? "" : location.search);
const vec = (v: string | null, d: [number, number, number]): [number, number, number] => {
  const a = (v ?? "").split(",").map(Number);
  return a.length === 3 && a.every((n) => Number.isFinite(n)) ? (a as [number, number, number]) : d;
};

function Scene({ id }: { id: string }) {
  switch (id) {
    case "yubin":
      return <YubinScene />;
    case "bosai":
      return <BosaiScene />;
    case "home":
      return <HomeScene />;
    case "home-rain":
      return <HomeScene rain />;
    case "home-night":
      return <HomeScene night />;
    case "home-yubin":
      return <HomeScene yubin />;
    case "meeting":
      return <MeetingRoomScene />;
    case "sample":
      return <SampleShopScene />;
    case "konbini":
      return <KonbiniScene />;
    case "office":
      return <OfficeFloorScene />;
    case "awaza-night":
    case "hommachi-night":
    case "hommachi-midosuji-night":
    case "tennoji-night":
      return <Stage1Scene id={id} />;
    default:
      return <GomiScene />;
  }
}

export const SCENE_SHOTS: Record<string, ShotDef> = {
  "scene-view": {
    get camera() {
      const p = q();
      return {
        pos: vec(p.get("cam"), [0, 4, 9]),
        look: vec(p.get("look"), [0, 1.2, 0]),
        fov: Number(p.get("fov") ?? 50),
      };
    },
    scene: () => {
      const p = q();
      const me = (p.get("me") ?? "").split(",").map(Number);
      return (
        <>
          <Scene id={p.get("scene") ?? "gomi"} />
          {me.length === 2 && me.every(Number.isFinite) && (
            <group position={[me[0]!, 0, me[1]!]}>
              <Chibi config={DEFAULT_AVATAR} />
            </group>
          )}
        </>
      );
    },
  },
};
