import { Suspense, useEffect, useMemo, useState } from "react";
import { ArtQuads, type ArtItem } from "@/factory/art";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { block, box, cyl, FLAT, merge } from "@/factory/kit";
import { JpProp } from "@/factory/jp-props";
import { Prop } from "@/factory/props";
import { SunbeamPatch, WallAoStrip, WoodFloor } from "@/factory/wood-texture";
import { onFx } from "@/stages/events";
import { FUDOSAN_LOOK } from "@/stages/life/fudosan-parts";
import { usePlay } from "@/stages/play-store";
import { frontDoor, shoes } from "@/stages/stage1/home-finishes";
import { HomeOutside } from "@/stages/stage1/home-outside";
import { WindowView } from "@/stages/stage1/HomeScene";
import { Chibi } from "@/three/Chibi";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";
import { Lights, Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";

/**
 * 見に 行く 空の 部屋（1K）。docs/design/25_生活のステージ2.md。
 * ステージ1の 家（src/stages/stage1/HomeScene.tsx）と 同じ 間取り・同じ 窓・同じ 玄関。この 部屋を 借りて、4月から 住む。
 * 家具は まだ ない（冷蔵庫と 洗濯機も ない）。台所・おふろ・トイレ・くつばこは はじめから ある。
 *
 * 台本との 約束:
 *   地点: genkan（玄関）／ アップ: window・outlet・wall・staff
 *   押せる 物: heya-window・heya-outlet・heya-wall・heya-door ／ 演出（fx）: tonari（となりの 音が 聞こえる）
 */
const WALL = 2.5;
const LOW = 1.15;
/** 店の 人の 立つ 所（台所の かべに 体が 入らない ように、当たりの 四角より 少し 左）。 */
const STAFF: V3 = [-0.12, 0, 0.9];
const STAFF_BLOCK: Rect = { minX: -0.25, maxX: 0.35, minZ: 0.6, maxZ: 1.2 };
const MIRROR: ArtItem[] = [
  { at: [3.162, 1.3, -1.25], size: [0.36, 0.5], yaw: -Math.PI / 2, crop: [0.1, 0.05, 0.9, 0.6] },
];
const OUTLET: V3 = [0.36, 0.28, -2.785];

const WALK: Rect[] = [
  { minX: -2.95, maxX: 0.35, minZ: -2.55, maxZ: 1.95 },
  { minX: 0.85, maxX: 1.65, minZ: -2.55, maxZ: 1.95 },
  { minX: 0.3, maxX: 0.9, minZ: -1.35, maxZ: -0.65 },
  { minX: 2.15, maxX: 2.95, minZ: -2.55, maxZ: -1.15 },
  { minX: 1.6, maxX: 2.2, minZ: -2.0, maxZ: -1.6 },
  { minX: 2.15, maxX: 2.95, minZ: -0.65, maxZ: 0.25 },
  { minX: 1.6, maxX: 2.2, minZ: -0.4, maxZ: 0.0 },
  { minX: 2.15, maxX: 2.95, minZ: 0.75, maxZ: 1.95 },
  { minX: 1.6, maxX: 2.2, minZ: 0.85, maxZ: 1.9 },
];
const BLOCKS: Rect[] = [
  { minX: 0.6, maxX: 1.15, minZ: 0.3, maxZ: 1.7 }, // 台所
  { minX: 1.95, maxX: 3.2, minZ: -2.8, maxZ: -2.05 }, // おふろ
  { minX: 2.6, maxX: 3.2, minZ: -0.5, maxZ: 0.1 }, // トイレ
  { minX: 2.1, maxX: 3.0, minZ: 0.5, maxZ: 0.85 }, // くつばこ
  STAFF_BLOCK,
];

function shell() {
  return merge([
    box(5.1, 0.1, 5.0, "#e2b270", { pos: [-0.65, -0.052, -0.3] }),
    box(1.3, 0.1, 1.9, "#d8ecec", { pos: [2.55, -0.05, -1.85], surf: "tile" }),
    box(1.3, 0.1, 1.4, "#f4efe4", { pos: [2.55, -0.05, -0.2], surf: "tile" }),
    box(1.45, 0.1, 1.75, "#bdb8ae", { pos: [2.6, -0.11, 1.35] }),
    box(1.3, 0.04, 0.06, "#9f998e", { pos: [2.55, 0.0, 0.52] }),
    // かべ（家と 同じ。おくの かべの 色だけ 白い。住んで から 自分の 部屋に なる）
    box(3.875, WALL, 0.15, "#fffaf0", { pos: [-1.3375, WALL / 2, -2.875] }),
    box(2.675, WALL, 0.15, "#fffaf0", { pos: [1.9375, WALL / 2, -2.875] }),
    box(0.15, WALL, 5.15, "#fdf6ea", { pos: [-3.275, WALL / 2, -0.3] }),
    box(0.15, WALL, 5.15, "#fdf6ea", { pos: [3.275, WALL / 2, -0.3] }),
    box(6.55, 0.32, 0.15, "#faefdb", { pos: [0, 0.16, 2.275] }),
    box(5.1, 0.07, 0.025, "#d9c6a4", { pos: [-0.65, 0.035, -2.79] }),
    box(0.025, 0.07, 5.0, "#d9c6a4", { pos: [-3.19, 0.035, -0.3] }),
    box(0.12, LOW, 1.3, "#fcf4e6", { pos: [0.6, LOW / 2, -2.15] }),
    box(0.12, LOW, 3.55, "#fcf4e6", { pos: [0.6, LOW / 2, 0.475] }),
    box(0.12, LOW, 0.75, "#fbf9f3", { pos: [1.9, LOW / 2, -2.42] }),
    box(0.12, LOW, 1.15, "#fbf9f3", { pos: [1.9, LOW / 2, -1.02] }),
    box(0.12, LOW, 0.4, "#fbf9f3", { pos: [1.9, LOW / 2, 0.3] }),
    box(1.3, LOW, 0.12, "#fbf9f3", { pos: [2.55, LOW / 2, -0.9] }),
    box(1.3, LOW, 0.12, "#fbf9f3", { pos: [2.55, LOW / 2, 0.5] }),
    // 窓の わくと カーテンレール（カーテンは まだ ない）
    box(1.7, 0.08, 0.1, "#ffffff", { pos: [-0.3, 2.12, -2.78] }),
    box(1.7, 0.08, 0.1, "#ffffff", { pos: [-0.3, 0.98, -2.78] }),
    box(0.06, 1.1, 0.08, "#ffffff", { pos: [-1.12, 1.55, -2.76] }),
    box(0.06, 1.1, 0.08, "#ffffff", { pos: [0.52, 1.55, -2.76] }),
    box(0.05, 1.1, 0.06, "#ffffff", { pos: [-0.3, 1.55, -2.77] }),
    cyl(0.02, 1.8, "#c9cfd4", { pos: [-0.3, 2.22, -2.7], rot: [0, 0, Math.PI / 2] }),
    // クローゼット（はじめから ある 物入れ。左の かべ）
    block(0.5, 1.9, 1.0, "#f0d9b6", { pos: [-2.93, 0, 1.35], surf: "wood" }),
    box(0.02, 1.8, 0.015, "#c7b795", { pos: [-2.675, 0.95, 1.35] }),
    box(0.03, 0.12, 0.02, "#9aa4ad", { pos: [-2.665, 0.95, 1.28] }),
    box(0.03, 0.12, 0.02, "#9aa4ad", { pos: [-2.665, 0.95, 1.42] }),
    // エアコン（おくの かべの 左）
    box(0.85, 0.27, 0.2, "#ffffff", { pos: [-2.35, 2.12, -2.69] }),
    box(0.75, 0.02, 0.05, "#c9d1d8", { pos: [-2.35, 2.01, -2.6] }),
    // 洗濯機を 置く 所（白い 受け皿）
    box(0.64, 0.05, 0.6, "#ffffff", { pos: [1.57, 0.026, -2.47] }),
    box(0.54, 0.02, 0.5, "#dfe6ea", { pos: [1.57, 0.05, -2.47] }),
    // おふろ・せんめん台・かがみ・トイレの 紙
    block(1.2, 0.55, 0.72, "#ffffff", { pos: [2.57, 0, -2.42] }),
    box(1.04, 0.02, 0.56, "#d8e8ee", { pos: [2.57, 0.552, -2.42] }),
    block(0.4, 0.75, 0.3, "#ffffff", { pos: [3.0, 0, -1.25] }),
    box(0.03, 0.58, 0.44, "#fffaf0", { pos: [3.18, 1.3, -1.25] }),
    // おふろの かべの タイルと 銀の シャワー
    box(1.245, 1.81, 0.023, "#cfe8e4", { pos: [2.575, 1.455, -2.785], surf: "tile" }),
    box(0.023, 1.81, 1.774, "#d3eae6", { pos: [3.185, 1.455, -1.9], surf: "tile" }),
    cyl(0.012, 0.9, "#c5ced4", { pos: [2.2, 1.35, -2.74] }),
    cyl(0.05, 0.03, "#dfe5e8", { pos: [2.2, 1.8, -2.68], rot: [1.0, 0, 0] }, 14),
    cyl(0.06, 0.1, "#ffffff", { pos: [3.15, 0.7, 0.15], rot: [Math.PI / 2, 0, 0] }),
    // くつばこ（とびら 2まいと 引き手）・自分の くつ・店の 人の くつ・玄関の ドア
    block(0.9, 0.85, 0.32, "#f0d3a8", { pos: [2.55, -0.05, 0.68] }),
    box(0.94, 0.035, 0.36, "#dbb184", { pos: [2.55, 0.815, 0.68] }),
    ...[2.335, 2.765].flatMap((x, i) => [
      box(0.415, 0.722, 0.028, "#e6c08e", { pos: [x, 0.392, 0.85] }),
      box(0.027, 0.155, 0.03, "#c6914a", { pos: [x + (i ? -0.16 : 0.16), 0.54, 0.875] }),
    ]),
    ...shoes([
      [2.45, 1.75, "#fbf5e9"],
      [2.6, 1.75, "#fbf5e9"],
      [2.85, 1.75, "#4d5d74"],
      [2.98, 1.75, "#4d5d74"],
    ]),
    ...frontDoor(),
    // 天井の ふち
    box(6.4, 0.065, 0.04, "#ecd5ae", { pos: [0, 2.44, -2.78] }),
    box(0.05, 0.065, 5, "#ecd5ae", { pos: [-3.18, 2.44, -0.3] }),
    box(0.05, 0.065, 5, "#ecd5ae", { pos: [3.18, 2.44, -0.3] }),
    // 窓だい（木）
    box(1.8, 0.05, 0.16, "#dbb184", { pos: [-0.3, 0.945, -2.72] }),
  ]);
}

/** コンセント（かべの 下。穴が 2つ）。 */
function outletGeometry() {
  const [x, y, z] = OUTLET;
  return merge([
    box(0.13, 0.19, 0.02, "#ffffff", { pos: [x, y, z] }),
    ...[-0.04, 0.04].flatMap((dy) =>
      [-0.018, 0.018].map((dx) =>
        box(0.007, 0.032, 0.004, "#3b4350", { pos: [x + dx, y + dy, z + 0.011] }),
      ),
    ),
  ]);
}

export function HeyaRoomScene() {
  useSceneLayout({
    anchors: { genkan: { pos: [2.45, 0, 1.35], yaw: -Math.PI / 2 } },
    walk: WALK,
    blocks: BLOCKS,
    shots: {
      window: { pos: [-1.35, 1.6, 0.6], look: [-0.3, 1.1, -2.6], fov: 50 },
      outlet: { pos: [-0.25, 0.75, -1.65], look: [0.3, 0.32, -2.8], fov: 40 },
      wall: { pos: [-0.9, 1.7, 1.1], look: [-3.0, 1.05, -1.0], fov: 50 },
      staff: { pos: [-1.75, 1.6, 2.1], look: [-0.05, 1.05, 0.8], fov: 44 },
    },
    camera: { mode: "follow", distance: 3.4, height: 4.4, yaw: 0 },
    showPlayer: true,
  });
  const line = usePlay((s) => s.line);
  const waiting = usePlay((s) => s.waitingFor);
  const [sound, setSound] = useState(false);
  useEffect(
    () =>
      onFx((id) => {
        if (id === "tonari") setSound(true);
      }),
    [],
  );
  const room = useMemo(() => shell(), []);
  const outlet = useMemo(() => outletGeometry(), []);
  useEffect(
    () => () => {
      room.dispose();
      outlet.dispose();
    },
    [room, outlet],
  );
  return (
    <>
      <Lights preset="room" />
      <HomeOutside />
      <mesh geometry={room} material={FLAT} />
      <mesh geometry={outlet} material={FLAT} raycast={() => null} />
      <WoodFloor
        variant="maple"
        size={[3.8, 5.0]}
        position={[-1.3, 0.001, -0.3]}
        repeat={[2.2, 2.6]}
      />
      <WoodFloor
        variant="maple"
        size={[1.3, 5.0]}
        position={[1.25, 0.001, -0.3]}
        repeat={[0.8, 2.6]}
      />
      <WallAoStrip
        position={[-0.65, -2.79]}
        length={5.1}
        depth={0.34}
        rotationY={0}
        opacity={0.36}
      />
      <WallAoStrip
        position={[-3.19, -0.3]}
        length={5.0}
        depth={0.34}
        rotationY={Math.PI / 2}
        opacity={0.34}
      />
      {/* 窓から 入る 日（日当たり） */}
      <SunbeamPatch
        position={[-0.45, -1.15]}
        size={[2.65, 3.1]}
        rotationY={-0.18}
        color="#fff3da"
        opacity={0.24}
      />
      <WalkSurface size={[6.4, 5.0]} center={[0, -0.3]} />
      <WindowView rain={false} />
      <ArtQuads name="home-mirror" items={MIRROR} />
      <Prop url="home/kitchen" position={[0.86, 0, 1.0]} rotationY={Math.PI / 2} scale={0.85} />
      <Prop url="home/toilet" position={[2.95, 0, -0.2]} rotationY={-Math.PI / 2} />
      <JpProp
        url="home/genkan"
        position={[1.9 + 0.51 * 1.25, -0.045, 1.35]}
        rotationY={Math.PI / 2}
        scale={[1.42, 0.3, 1.25]}
      />
      <WordSpot
        word="daidokoro"
        position={[0.98, 0.95, 1.0]}
        rotationY={Math.PI / 2}
        size={[1.1, 0.5]}
        marker={[0.95, 1.5, 1.0]}
      />

      {/* いっしょに 来た 不動産屋の 人 */}
      <group position={STAFF} rotation={[0, -Math.PI / 2 - 0.35, 0]}>
        <Suspense fallback={null}>
          <Chibi
            config={FUDOSAN_LOOK}
            motion={line?.who === "fudosan" ? "talking" : "idle"}
            expression="happy"
          />
        </Suspense>
      </group>

      <Spot
        id="heya-window"
        on={waiting}
        at={[-0.3, 1.55, -2.7]}
        size={[1.7, 1.2, 0.2]}
        go={[-0.5, -1.6]}
      />
      <Spot id="heya-outlet" on={waiting} at={OUTLET} size={[0.4, 0.45, 0.2]} go={[0.05, -2.1]} />
      <Spot
        id="heya-wall"
        on={waiting}
        at={[-3.15, 1.1, -0.9]}
        size={[0.25, 2.0, 1.9]}
        go={[-2.5, -0.9]}
      />
      <Spot
        id="heya-door"
        on={waiting}
        at={[3.13, 1.0, 1.4]}
        size={[0.25, 2.0, 1.0]}
        go={[2.7, 1.35]}
      />

      <WhySpot why="heya-oto" position={[-3.12, 1.35, -2.0]} size={[0.16, 0.5, 0.5]} />
      <WhySpot why="genkan" position={[2.75, 0.08, 1.05]} size={[0.5, 0.2, 0.3]} />
      {sound && <NeighbourSound />}
      <Ready />
    </>
  );
}

/** 自分で 見つける 所（待って いる 間だけ 押せる）。 */
function Spot({
  id,
  on,
  at,
  size,
  go,
}: {
  id: string;
  on: string | null | undefined;
  at: V3;
  size: V3;
  go: [number, number];
}) {
  return (
    <Interactable
      id={id}
      approach={go}
      marker={[at[0], at[1] + 0.3, at[2]]}
      disabled={on !== `click:${id}`}
    >
      <mesh position={at}>
        <boxGeometry args={size} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </Interactable>
  );
}

/** となりの 部屋の 音（かべの 前に 出る 音の しるし）。 */
function NeighbourSound() {
  return (
    <CanvasPanel
      width={1.0}
      height={0.6}
      ppm={300}
      position={[-3.17, 1.35, -0.9]}
      rotation={[0, Math.PI / 2, 0]}
      transparent
      draw={(ctx, w, h) => {
        ctx.textAlign = "center";
        ctx.font = `${h * 0.55}px sans-serif`;
        ctx.fillText("📺", w * 0.24, h * 0.72);
        ctx.strokeStyle = "#2f6e8f";
        ctx.lineCap = "round";
        for (const [i, r] of [0.18, 0.32, 0.46].entries()) {
          ctx.lineWidth = h * (0.06 - i * 0.012);
          ctx.beginPath();
          ctx.arc(w * 0.42, h * 0.5, h * r * 1.05, -0.9, 0.9);
          ctx.stroke();
        }
      }}
    />
  );
}
