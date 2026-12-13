import type { ShotDef } from "@/app/shots";
import { block, FLAT, merge } from "@/factory/kit";
import { PedSignal, Prop } from "@/factory/street-parts";
import { JpProp } from "@/factory/jp-props";
import { Noren } from "@/factory/town-parts";
import { SkyDome } from "@/factory/props";
import {
  CardHolder,
  CoinTray,
  DoorChime,
  Escalator,
  Genkan,
  Getabako,
  NorenDoor,
  OshiboriSet,
  PrioritySign,
  RedLantern,
  TactilePatch,
  UmbrellaStand,
  WomenOnlyFloor,
  WomenOnlySign,
  WoodTag,
  Zabuton,
} from "@/factory/why-parts";
import { lowTableGeo, tatamiGeo } from "@/factory/zashiki";
import { sampleGeometry } from "@/factory/food-samples";
import { sampleMaterial } from "@/factory/noodles";
import { DEFAULT_AVATAR } from "@/lib/store";
import { Chibi } from "@/three/Chibi";
import { npcLook } from "@/three/Crowd";

/**
 * 「日本の なぜ？」の カードの 絵の 撮影台（/factory?shot=why-<id>）。content/whys.json の id ごとに 1つ。
 * scripts/shots.mjs が 撮って public/img/tips/why-<id>.webp に 保存する。
 * 場面の 中と 同じ 物（src/factory/why-parts.tsx）を、近くから 1つだけ 撮る。字は 焼かない（札の 字だけは 物の 一部）。
 */
/** 町の 場所の 写真の 背景（パステルの 空と、明るい 地面）。 */
function BashoBack({ ground = "#b8b6a4" }: { ground?: string }) {
  return (
    <>
      <SkyDome />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color={ground} roughness={1} />
      </mesh>
    </>
  );
}

export const WHY_SHOTS: Record<string, ShotDef> = {
  // 町の 場所（docs/design/12_日本の3D素材.md §7）。日本の 3D 素材（CC0）を 撮る。
  "why-basho-jinja": {
    camera: { pos: [3.2, 2.2, -7.5], look: [0, 2.2, 3.5], fov: 46 },
    light: "day",
    scene: () => (
      <>
        <BashoBack />
        <JpProp url="shrine/torii" position={[0, 0, 0]} rotationY={Math.PI} />
        <JpProp url="shrine/lantern" position={[-2.7, 0, 1.1]} rotationY={Math.PI} scale={0.9} />
        <JpProp url="shrine/lantern" position={[2.7, 0, 1.1]} rotationY={Math.PI} scale={0.9} />
        <JpProp url="shrine/komainu" position={[0, 0, 2.9]} rotationY={Math.PI} scale={0.9} />
        <JpProp url="shrine/hall" position={[0, 0, 5.3 + 5.55]} rotationY={Math.PI} scale={0.9} />
      </>
    ),
  },
  "why-basho-koban": {
    camera: { pos: [5.5, 2.4, 9.5], look: [0, 2.2, 0], fov: 44 },
    light: "day",
    scene: () => (
      <>
        <BashoBack />
        <JpProp url="town/koban" position={[0, 0, 0]} />
      </>
    ),
  },
  "why-basho-konbini": {
    camera: { pos: [12, 4.2, 23], look: [0, 2.0, 0], fov: 44 },
    light: "day",
    scene: () => (
      <>
        <BashoBack />
        <JpProp url="town/konbini" position={[0, 0, 0]} />
      </>
    ),
  },
  "why-basho-basutei": {
    camera: { pos: [2.0, 1.4, 3.4], look: [-0.5, 1.0, 0], fov: 44 },
    light: "day",
    scene: () => (
      <>
        <BashoBack />
        <JpProp url="town/bus-stop" position={[0, 0, 0]} />
        <JpProp url="town/bus-bench" position={[-1.6, 0, -0.4]} />
      </>
    ),
  },
  "why-basho-sento": {
    camera: { pos: [9.0, 3.4, 25.0], look: [-0.8, 4.6, 4.0], fov: 50 },
    light: "day",
    scene: () => (
      <>
        <BashoBack />
        <JpProp url="town/sento" position={[0, 0, 0]} />
        <Noren position={[-1.2, 2.55, 12.95]} text="town.yu" />
      </>
    ),
  },
  "why-basho-shotengai": {
    camera: { pos: [5.5, 2.4, 17.0], look: [0, 3.8, 0], fov: 50 },
    light: "day",
    scene: () => (
      <>
        <BashoBack />
        <JpProp url="town/arcade" position={[0, 0, 0]} />
        <JpProp url="town/kanban1" position={[-5.9, 0, 0]} />
        <JpProp url="town/kanban1" position={[5.9, 0, 0]} />
        <JpProp url="town/kanban2" position={[0, 0, -10]} />
      </>
    ),
  },
  "why-basho-koen": {
    camera: { pos: [5.0, 2.4, 7.0], look: [0, 0.9, 0], fov: 46 },
    light: "day",
    scene: () => (
      <>
        <BashoBack ground="#d8c9a6" />
        <JpProp url="town/park-play" position={[0, 0, 0]} />
        <JpProp url="town/park-bench" position={[-2.2, 0, 3.2]} rotationY={Math.PI / 6} />
        <JpProp url="town/park-clock" position={[-4.2, 0, -1.2]} />
      </>
    ),
  },
  "why-oshibori": {
    camera: { pos: [0.35, 0.42, 0.45], look: [0.05, 0.02, 0], fov: 38 },
    light: "room",
    scene: () => <OshiboriSet position={[0, 0, 0]} />,
  },
  "why-noren": {
    camera: { pos: [0.9, 1.35, 4.0], look: [0, 1.2, 0], fov: 40 },
    light: "day",
    scene: () => <NorenDoor position={[0, 0, 0]} />,
  },
  "why-akachochin": {
    camera: { pos: [0, 0.05, 1.9], look: [0, 0.05, 0], fov: 36 },
    light: "room",
    scene: () => (
      <>
        <RedLantern position={[-0.42, 0.08, 0]} />
        <RedLantern position={[0, 0, 0.1]} />
        <RedLantern position={[0.42, 0.08, 0]} />
      </>
    ),
  },
  "why-okane-zara": {
    camera: { pos: [0.05, 0.32, 0.32], look: [0.02, 0.0, 0], fov: 40 },
    light: "room",
    scene: () => <CoinTray position={[0, 0, 0]} />,
  },
  "why-uku-fork": {
    camera: { pos: [0.36, 0.38, 0.8], look: [0, 0.21, 0.03], fov: 36 },
    light: "room",
    scene: () => <mesh geometry={sampleGeometry("napolitan")} material={sampleMaterial()} />,
  },
  "why-door-chime": {
    camera: { pos: [0, 0.05, 1.5], look: [0, 0, 0], fov: 40 },
    light: "room",
    scene: () => (
      <>
        <DoorChime position={[0, 0.1, 0]} waves />
        <mesh geometry={DOOR_FRAME} material={FLAT} />
      </>
    ),
  },
  "why-genkan": {
    camera: { pos: [0.2, 1.0, 1.5], look: [0.05, 0.1, 0.15], fov: 42 },
    light: "room",
    scene: () => <Genkan position={[0, 0, 0]} />,
  },
  "why-post": {
    camera: { pos: [0.9, 1.0, 2.2], look: [0, 0.65, 0], fov: 38 },
    light: "day",
    scene: () => <Prop url="street/post-box" position={[0, 0, 0]} />,
  },
  "why-jihanki": {
    camera: { pos: [0.6, 1.2, 3.6], look: [0.15, 0.95, 0], fov: 44 },
    light: "day",
    scene: () => (
      <>
        <Prop url="street/vending" position={[-0.55, 0, 0]} />
        <Prop url="street/vending" position={[0.6, 0, 0]} />
      </>
    ),
  },
  "why-gomibako": {
    camera: { pos: [-0.6, 1.0, 2.4], look: [0.1, 0.7, 0], fov: 42 },
    light: "day",
    scene: () => (
      <>
        <Prop url="street/vending" position={[-0.4, 0, -0.1]} />
        <Prop url="street/bin" position={[0.55, 0, 0.1]} />
      </>
    ),
  },
  "why-ao-shingo": {
    camera: { pos: [-0.2, 2.9, 2.2], look: [0, 2.85, 0], fov: 36 },
    light: "day",
    scene: () => <PedSignal position={[0, 0, 0]} light="green" blinkOn />,
  },
  "why-escalator": {
    camera: { pos: [4.6, 4.2, 2.4], look: [0, 1.6, -2.4], fov: 46 },
    light: "underground",
    scene: () => (
      <>
        <Escalator position={[0, 0, 0]} />
        {[1.0, 2.2].map((d, i) => (
          <group key={d} position={[0.24, (d / 5.1) * 3.6 + 0.06, -d]} rotation={[0, Math.PI, 0]}>
            <Chibi config={{ ...npcLook(i ? 8 : 3, i ? "casual" : "suit"), bag: true }} />
          </group>
        ))}
      </>
    ),
  },
  "why-tenji-block": {
    camera: { pos: [1.3, 1.5, 2.1], look: [0, 0, 0.1], fov: 40 },
    light: "underground",
    scene: () => (
      <>
        <mesh geometry={PLATFORM_FLOOR} material={FLAT} />
        <TactilePatch position={[0, 0, 0]} />
      </>
    ),
  },
  "why-josei-senyo": {
    camera: { pos: [0.7, 1.25, 3.4], look: [0, 1.15, 0], fov: 42 },
    light: "underground",
    scene: () => (
      <>
        <WomenOnlySign position={[0, 1.85, 0]} />
        <WomenOnlyFloor position={[0, 0, 0.4]} />
        <group position={[0.2, 0, 0.5]} rotation={[0, -0.3, 0]}>
          <Chibi config={{ ...DEFAULT_AVATAR, outfit: "suit", figure: "f", hairStyle: "bob" }} />
        </group>
      </>
    ),
  },
  "why-yusenseki": {
    camera: { pos: [0.9, 1.4, 2.1], look: [-0.1, 1.15, 0], fov: 46 },
    light: "train",
    scene: () => (
      <>
        <mesh geometry={PRIORITY_SEAT} material={FLAT} />
        <PrioritySign position={[0, 1.6, 0.01]} />
        <group position={[-0.35, 0.02, 0.28]}>
          <Chibi
            config={{ ...DEFAULT_AVATAR, outfit: "casual", hair: "#d8d8d8", height: 152 }}
            motion="sitting"
            seated
          />
        </group>
      </>
    ),
  },
  "why-meishi": {
    camera: { pos: [0.2, 0.25, 0.28], look: [0.02, 0.0, 0.02], fov: 40 },
    light: "room",
    scene: () => (
      <>
        <mesh geometry={DESK_TOP} material={FLAT} />
        <CardHolder position={[0, 0, 0]} />
      </>
    ),
  },
  "why-inemuri": {
    camera: { pos: [1.0, 1.2, 2.5], look: [-0.1, 0.85, 0.1], fov: 42 },
    light: "train",
    scene: () => (
      <>
        <mesh geometry={NIGHT_SEAT} material={FLAT} />
        <group position={[-0.2, 0.26, 0.3]}>
          <Chibi
            config={{ ...DEFAULT_AVATAR, outfit: "suit", hairStyle: "side", height: 172 }}
            motion="sit-sleep"
            seated
          />
        </group>
      </>
    ),
  },
  "why-kasa-tate": {
    camera: { pos: [0.6, 0.95, 1.25], look: [0, 0.6, 0], fov: 40 },
    light: "day",
    scene: () => <UmbrellaStand position={[0, 0, 0]} />,
  },
  // 座敷（docs/design/08_ランチと飲み会.md §3-5）: げた箱と 木の 札、たたみと 座布団
  "why-getabako": {
    camera: { pos: [0.8, 1.0, 2.15], look: [0.05, 0.66, 0], fov: 40 },
    light: "room",
    scene: () => (
      <>
        <Getabako position={[0, 0, 0]} taken={12} />
        <WoodTag position={[0.42, 0.42, 0.42]} rotation={[0, -0.35, 0.15]} num={12} scale={1.6} />
        <mesh geometry={GETA_FLOOR} material={FLAT} />
      </>
    ),
  },
  "why-zabuton": {
    camera: { pos: [1.1, 1.2, 1.65], look: [0, 0.1, -0.05], fov: 40 },
    light: "room",
    scene: () => (
      <>
        <mesh geometry={TATAMI} material={FLAT} />
        <mesh geometry={LOW_TABLE} material={FLAT} />
        <Zabuton position={[-0.35, 0, 0.45]} />
        <Zabuton position={[0.35, 0, 0.45]} rotationY={0.08} />
      </>
    ),
  },
};

/** 撮影台だけの 背景（ガラスの 入口の 上の かべ・ホームの 床・電車の 座席・つくえ）。 */
const DOOR_FRAME = merge([
  block(1.6, 0.2, 0.1, "#d8dde3", { pos: [0, -0.18, -0.06] }),
  block(0.08, 0.9, 0.08, "#b9bec6", { pos: [-0.6, -1.0, 0] }),
  block(0.08, 0.9, 0.08, "#b9bec6", { pos: [0.6, -1.0, 0] }),
]);
const PLATFORM_FLOOR = merge([
  block(2.4, 0.04, 2.8, "#cfcac0", { pos: [0, -0.04, 0] }),
  block(2.4, 0.04, 0.25, "#f2f2ee", { pos: [0, -0.02, 1.5] }),
]);
const PRIORITY_SEAT = merge([
  block(1.6, 0.45, 0.5, "#f08a24", { pos: [0, 0, 0.25] }),
  block(1.6, 0.5, 0.1, "#d97a1c", { pos: [0, 0.45, 0.05] }),
  block(1.8, 2.4, 0.08, "#e6e9ed", { pos: [0, 0, -0.04] }),
]);
const TATAMI = tatamiGeo(2.4, 1.8);
const LOW_TABLE = lowTableGeo(1.4, 0.8, 0, 0.4);
LOW_TABLE.translate(0, 0, -0.35);
const GETA_FLOOR = merge([
  block(2.0, 0.04, 1.4, "#9a6f48", { pos: [0, -0.04, 0.3] }),
  block(0.42, 0.05, 0.5, "#a6a196", { pos: [0.55, 0, 0.55] }),
]);
/** 夜の 電車の 座席と、まっ暗な 窓（寝て いる 人）。 */
const NIGHT_SEAT = merge([
  block(1.6, 0.45, 0.5, "#7d93c4", { pos: [0, 0, 0.25] }),
  block(1.6, 0.5, 0.1, "#6a80b2", { pos: [0, 0.45, 0.05] }),
  block(1.8, 2.4, 0.08, "#e6e9ed", { pos: [0, 0, -0.04] }),
  block(1.2, 0.7, 0.02, "#2c3448", { pos: [0, 1.1, 0.01] }),
]);
const DESK_TOP = merge([block(0.8, 0.03, 0.5, "#c9a77c", { pos: [0, -0.03, 0] })]);
