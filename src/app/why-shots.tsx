import type { ShotDef } from "@/app/shots";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { BagAt, Basket, Sticker } from "@/stages/life/SupermarketScene";
import {
  BENTO_Z,
  bentoGeometry,
  DELI_DECK_Y,
  SACKER_X,
  SACKER_Y,
  sackerGeometry,
} from "@/stages/life/supermarket-parts";
import { CLIP_POS, COUNTER_Y as CLINIC_COUNTER_Y } from "@/stages/life/clinic-parts";
import { CallBoard, HakkenFace, Ticket } from "@/stages/life/KuyakushoScene";
import { CALL_POS, HAKKEN_POS, hakkenGeometry, TEAL } from "@/stages/life/kuyakusho-parts";
import { drawRuby } from "@/factory/text-canvas";
import { t } from "@/lib/t";
import { Passbook } from "@/stages/life/GinkoScene";
import { inkanGeometry } from "@/stages/life/ginko-parts";
import { BagInside, Net } from "@/stages/life/GomiScene";
import {
  BAG_MAT,
  bagGeometry,
  BIN_Z,
  binGeometry,
  BINS,
  crowGeometry,
  DAI_Y,
  daiGeometry,
  itemGeometry as gomiItemGeometry,
} from "@/stages/life/gomi-parts";
import { block, box, cyl, FLAT, merge } from "@/factory/kit";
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
        <group position={[-0.3, 0.24, 0.34]}>
          <Chibi
            config={{
              ...DEFAULT_AVATAR,
              ...{ outfit: "casual", casualStyle: "cardigan", figure: "f", bottom: "pants" },
              ...{ hair: "#d8d8d8", hairStyle: "bun", glasses: true, height: 152 },
              ...{ coat: "#b98fae", pants: "#5b5468", bag: false, bagStyle: "none" },
            }}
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
  // 生活の ステージの 物（docs/design/08_ランチと飲み会.md §5）。場面と 同じ 部品を、場面の 中の 並びの まま 撮る。
  "why-hangaku-sticker": {
    camera: { pos: [0.2, 0.62, 0.78], look: [0, 0.05, 0], fov: 40 },
    light: "room",
    scene: () => (
      // 売り場の 前（-x）を カメラ（+z）に 向ける
      <group rotation={[0, Math.PI / 2, 0]}>
        <group position={[-5.3, -DELI_DECK_Y, -BENTO_Z]}>
          <mesh geometry={DELI_DECK} material={FLAT} />
          {[-0.27, 0, 0.27].map((dz, i) => (
            <group key={dz}>
              <mesh
                geometry={BENTO}
                material={FLAT}
                position={[5.3, DELI_DECK_Y, BENTO_Z + dz]}
                rotation={[0, -Math.PI / 2, 0]}
              />
              <Sticker pos={[5.22, DELI_DECK_Y + 0.105, BENTO_Z + dz]} half={i < 2} />
            </group>
          ))}
        </group>
      </group>
    ),
  },
  "why-sacker-dai": {
    camera: { pos: [-0.5, 1.65, 2.0], look: [0.45, 0.85, 0], fov: 46 },
    light: "room",
    scene: () => (
      <>
        {/* 台の 前（+x）を カメラ（+z）に 向ける */}
        <group rotation={[0, -Math.PI / 2, 0]}>
          <group position={[-SACKER_X, 0, -2.6]}>
            <mesh geometry={SACKER} material={FLAT} />
            <Basket
              pos={[SACKER_X + 0.12, SACKER_Y, 2.35]}
              yaw={Math.PI / 2}
              items={["meat", "eggs"]}
            />
            <BagAt pos={[SACKER_X + 0.05, SACKER_Y, 2.8]} yaw={Math.PI / 2} />
          </group>
        </group>
        {/* 自分で 袋に 入れる 客（台の はし） */}
        <group position={[1.15, 0, 0.25]} rotation={[0, -Math.PI / 2 - 0.3, 0]}>
          <Chibi config={npcLook(5, "casual")} />
        </group>
      </>
    ),
  },
  "why-monshinhyo": {
    camera: { pos: [0.12, 0.42, 0.6], look: [0.03, 0.12, -0.02], fov: 40 },
    light: "room",
    scene: () => (
      <group position={[-CLIP_POS[0], -CLIP_POS[1], -CLIP_POS[2]]}>
        <mesh geometry={CLINIC_COUNTER} material={FLAT} />
        <CanvasPanel
          width={0.17}
          height={0.22}
          ppm={3000}
          position={[CLIP_POS[0] + 0.12, CLIP_POS[1] + 0.14 + 0.0008, CLIP_POS[2] - 0.01 + 0.0025]}
          rotation={[-0.2, 0, 0]}
          draw={drawMonshin}
        />
      </group>
    ),
  },
  "why-bangofuda": {
    camera: { pos: [-0.4, 1.5, 2.05], look: [0.42, 1.4, -0.3], fov: 46 },
    light: "room",
    scene: () => (
      <group position={[-HAKKEN_POS[0], 0, -HAKKEN_POS[2]]}>
        <mesh geometry={HAKKEN} material={FLAT} />
        <HakkenFace />
        <Ticket />
        <CanvasPanel
          width={0.5}
          height={0.24}
          position={[HAKKEN_POS[0], 2.0, HAKKEN_POS[2] - 0.1]}
          doubleSide
          fontText={t("yakusho.hakken")}
          draw={(ctx, w, h) => {
            ctx.fillStyle = TEAL;
            ctx.fillRect(0, 0, w, h);
            drawRuby(ctx, t("yakusho.hakken"), w / 2, h * 0.8, {
              size: h * 0.44,
              color: "#ffffff",
              align: "center",
            });
          }}
        />
        {/* 呼び出しの 画面（場面では 窓口の 上。機械の 右の 後ろに 寄せて、小さく する） */}
        <group position={[HAKKEN_POS[0] + 1.05, 1.65, HAKKEN_POS[2] - 0.45]} scale={0.7}>
          <group position={[-CALL_POS[0], -CALL_POS[1], -CALL_POS[2]]}>
            <CallBoard calls={5} still />
          </group>
        </group>
      </group>
    ),
  },
  "why-inkan": {
    camera: { pos: [0.08, 0.46, 0.38], look: [0.04, 0.0, -0.05], fov: 40 },
    light: "room",
    scene: () => (
      <>
        <mesh geometry={BANK_COUNTER} material={FLAT} />
        {/* 通帳（ひらいて 台に ねかせる） */}
        <group position={[-0.06, 0.006, -0.08]} rotation={[-Math.PI / 2, 0, 0.08]}>
          <mesh position={[0, 0.11, -0.004]} rotation={[Math.PI / 2, 0, 0]}>
            <boxGeometry args={[0.35, 0.004, 0.23]} />
            <meshStandardMaterial color="#2f7d5b" />
          </mesh>
          <Passbook />
        </group>
        {/* はんこを おした 紙（赤い まるが サインの 代わり） */}
        <CanvasPanel
          width={0.16}
          height={0.11}
          ppm={3000}
          position={[0.0, 0.004, 0.07]}
          rotation={[-Math.PI / 2, 0, -0.08]}
          draw={drawStamped}
        />
        <mesh geometry={INKAN} material={FLAT} position={[0.15, 0, 0.0]} />
      </>
    ),
  },
  "why-fukuro-mieru": {
    camera: { pos: [0.15, 0.9, 1.3], look: [0.02, 0.3, 0], fov: 40 },
    light: "day",
    scene: () => (
      <>
        <mesh geometry={GOMI_FLOOR} material={FLAT} />
        <mesh geometry={GOMI_MAT} material={FLAT} />
        <mesh geometry={GOMI_WALL} material={FLAT} />
        <group position={[-0.24, 0.02, 0]}>
          <mesh geometry={GOMI_BAG} material={BAG_MAT} />
          <BagInside kind="futsu" />
        </group>
        <group position={[0.28, 0.02, 0.06]} rotation={[0, -0.4, 0]}>
          <mesh geometry={GOMI_BAG} material={BAG_MAT} />
          <BagInside kind="pura" />
        </group>
      </>
    ),
  },
  "why-cap": {
    camera: { pos: [0, 1.5, 1.05], look: [0, DAI_Y + 0.04, -0.02], fov: 42 },
    light: "day",
    scene: () => (
      <>
        <mesh geometry={GOMI_DAI} material={FLAT} />
        {(
          [
            ["pet", -0.45],
            ["bottle", -0.12],
            ["cap", 0.15],
            ["label", 0.4],
          ] as const
        ).map(([id, x]) => (
          <mesh
            key={id}
            geometry={GOMI_ITEMS[id]}
            material={FLAT}
            position={[x, DAI_Y, 0]}
            scale={1.35}
          />
        ))}
      </>
    ),
  },
  "why-asa": {
    camera: { pos: [0.33, 0.95, 1.85], look: [0.33, 0.3, 0], fov: 42 },
    light: "day",
    scene: () => (
      <>
        <mesh geometry={GOMI_FLOOR} material={FLAT} />
        <mesh geometry={GOMI_MAT} material={FLAT} />
        {/* ネットを かけた 袋（カラスが 食べられない） */}
        <group position={[-BINS[0]!.x, 0, -BIN_Z]}>
          <Net on />
        </group>
        {[-0.2, 0.2].map((x) => (
          <group key={x} position={[x, 0.02, 0]} scale={0.62}>
            <mesh geometry={GOMI_BAG} material={BAG_MAT} />
            <BagInside kind={x < 0 ? "futsu" : "pura"} />
          </group>
        ))}
        <mesh
          geometry={CROW}
          material={FLAT}
          position={[0.85, 0, 0.15]}
          rotation={[0, -Math.PI / 2 - 0.3, 0.1]}
        />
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
  block(1.6, 0.45, 0.5, "#f08a24", { pos: [0, 0, 0.25], surf: "fabric" }),
  block(1.6, 0.5, 0.1, "#d97a1c", { pos: [0, 0.45, 0.05], surf: "fabric" }),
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

/** 生活の ステージの 物（場面と 同じ 形を 作る）。 */
const BENTO = bentoGeometry();
const SACKER = sackerGeometry();
const HAKKEN = hakkenGeometry();
const INKAN = inkanGeometry();
const GOMI_MAT = binGeometry("futsu", BINS[0]!.color);
const GOMI_BAG = bagGeometry();
const GOMI_DAI = daiGeometry();
const CROW = crowGeometry();
const GOMI_ITEMS = {
  pet: gomiItemGeometry("pet"),
  bottle: gomiItemGeometry("bottle"),
  cap: gomiItemGeometry("cap"),
  label: gomiItemGeometry("label"),
};
/** おべんとうの 台（場面の 総菜の ケースの 下の 段）。 */
const DELI_DECK = merge([
  box(0.95, 0.02, 1.0, "#e6eef3", { pos: [5.5, DELI_DECK_Y - 0.01, BENTO_Z] }),
  box(0.012, 0.14, 1.0, "#e8a13a", { pos: [5.0 - 0.004, DELI_DECK_Y - 0.08, BENTO_Z] }),
]);
/** 病院の 受付の カウンターと、問診票の クリップボード（clinic-parts.ts の reception と 同じ 形）。 */
const CLINIC_COUNTER = (() => {
  const [x, y, z] = CLIP_POS;
  const parts: THREE.BufferGeometry[] = [
    box(0.9, 0.05, 0.6, "#fbf7ef", { pos: [x, CLINIC_COUNTER_Y - 0.02, z] }),
  ];
  for (let i = 0; i < 3; i += 1)
    parts.push(
      box(0.2, 0.28, 0.015, "#b98a5e", {
        pos: [x - 0.12 + i * 0.12, y + 0.15, z - 0.08 + i * 0.03],
        rot: [-0.2, 0, 0],
      }),
      box(0.17, 0.22, 0.004, "#ffffff", {
        pos: [x - 0.12 + i * 0.12, y + 0.14, z - 0.07 + i * 0.03],
        rot: [-0.2, 0, 0],
      }),
    );
  // クリップの 金具と、ボールペン
  parts.push(
    box(0.08, 0.025, 0.02, "#9aa3ad", {
      pos: [x + 0.12, y + 0.275, z - 0.005],
      rot: [-0.2, 0, 0],
    }),
    cyl(0.006, 0.15, "#2d6aa3", {
      pos: [x + 0.2, y + 0.006, z + 0.08],
      rot: [0, 0.5, Math.PI / 2],
    }),
  );
  return merge(parts);
})();
/** ごみ置き場の 床（コンクリート）。 */
const GOMI_FLOOR = merge([block(4.0, 0.03, 2.4, "#dcdcd6", { pos: [0.3, -0.03, 0] })]);
/** ごみ置き場の 横の ブロック塀（袋の 後ろ）。 */
const GOMI_WALL = merge([block(3.0, 1.8, 0.14, "#d5d3cb", { pos: [0, 0, -0.55] })]);
/** 銀行の 窓口の 台。 */
const BANK_COUNTER = merge([block(0.8, 0.03, 0.5, "#efe8da", { pos: [0, -0.03, 0] })]);

/** 問診票（字は 書かない。体の 絵に 赤い まる・チェックの 箱・線）。 */
function drawMonshin(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#7fcfc3";
  ctx.fillRect(w * 0.06, h * 0.05, w * 0.88, h * 0.07);
  // 体の 絵（どこが いたいか）
  ctx.strokeStyle = "#6b7785";
  ctx.lineWidth = w * 0.012;
  ctx.beginPath();
  ctx.arc(w * 0.24, h * 0.22, w * 0.06, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(w * 0.15, h * 0.28, w * 0.18, h * 0.24, w * 0.05);
  ctx.stroke();
  ctx.strokeStyle = "#d9534f";
  ctx.lineWidth = w * 0.016;
  ctx.beginPath();
  ctx.arc(w * 0.24, h * 0.4, w * 0.05, 0, Math.PI * 2);
  ctx.stroke();
  // チェックの 箱（いくつかに 赤い チェック）
  for (let r = 0; r < 4; r += 1) {
    const y = h * (0.2 + r * 0.09);
    ctx.strokeStyle = "#6b7785";
    ctx.lineWidth = w * 0.008;
    ctx.strokeRect(w * 0.45, y - h * 0.025, w * 0.05, w * 0.05);
    ctx.fillStyle = "#c9d3de";
    ctx.fillRect(w * 0.54, y - h * 0.005, w * (0.3 - (r % 2) * 0.08), h * 0.012);
    if (r !== 2) {
      ctx.strokeStyle = "#d9534f";
      ctx.lineWidth = w * 0.014;
      ctx.beginPath();
      ctx.moveTo(w * 0.455, y - h * 0.005);
      ctx.lineTo(w * 0.475, y + h * 0.015);
      ctx.lineTo(w * 0.51, y - h * 0.04);
      ctx.stroke();
    }
  }
  // 下の 書く 線
  ctx.fillStyle = "#c9d3de";
  for (let r = 0; r < 4; r += 1) ctx.fillRect(w * 0.1, h * (0.62 + r * 0.08), w * 0.8, h * 0.008);
  ctx.fillStyle = "#3b4350";
  ctx.fillRect(w * 0.1, h * 0.6, w * 0.45, h * 0.01);
}

/** はんこを おした 紙（字は 書かない。線と、名前の 所の 赤い まる）。 */
function drawStamped(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#c9d3de";
  for (let r = 0; r < 4; r += 1) ctx.fillRect(w * 0.08, h * (0.18 + r * 0.14), w * 0.5, h * 0.015);
  ctx.strokeStyle = "#9aa3ad";
  ctx.lineWidth = w * 0.008;
  ctx.strokeRect(w * 0.64, h * 0.42, w * 0.28, h * 0.42);
  ctx.strokeStyle = "#d9382e";
  ctx.lineWidth = w * 0.018;
  ctx.beginPath();
  ctx.arc(w * 0.78, h * 0.63, h * 0.14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "rgba(217, 56, 46, 0.55)";
  ctx.beginPath();
  ctx.arc(w * 0.78, h * 0.63, h * 0.08, 0, Math.PI * 2);
  ctx.fill();
}
