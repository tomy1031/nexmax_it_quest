import { useCallback, useEffect, useMemo } from "react";
import * as THREE from "three";
import { Panorama } from "@/factory/art";
import { WaterPlane } from "@/factory/atmosphere";
import { Foliage, type TreeAt } from "@/factory/foliage";
import { block, box, cyl, FLAT, merge, paint, shade as shadeOf } from "@/factory/kit";
import { SkyDome } from "@/factory/props";
import { playSfx } from "@/lib/audio";
import { DEFAULT_AVATAR, useSettings, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { Board, Flash } from "@/stages/life/InariScene";
import { useGuideTalking } from "@/stages/life/weekend-draw";
import { HitBox, StoryBoard, TextPanel } from "@/stages/life/weekend-parts";
import { usePlay } from "@/stages/play-store";
import {
  bud,
  gasLamp,
  lawnPaint,
  pool,
  random,
  type PaintFloor,
  type Parts,
} from "@/stages/travel-art/drawing";
import { shade } from "@/stages/travel-art/garden";
import { Komorebi, SeaGlint, TravelSun } from "@/stages/travel-art/light";
import { shadesOf, type Shade } from "@/stages/travel-art/sun";
import { Detail, Surface } from "@/stages/travel-art/surfaces";
import { Chibi } from "@/three/Chibi";
import { Crowd, Walkers } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WordSpot } from "@/three/WordSpot";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";
import { player } from "@/three/player";

/**
 * 北野の 丘（週末の 神戸。docs/design/13_週ごとの並び.md §16）。
 * 「どうして 丘に 外国人の 家が？」の 理由を、れんがの 家の 札 → 港の 札 → 丘の はしの 海、の 順に さがしてから、案内の 人の 話を 聞く。
 * れんがの 家は 風見鶏の館を もとに した 作り物（屋根の 上の 鳥の 風見・れんがの かべ）。町と 港の 形も 作り物。
 *
 * 台本との 約束:
 *   地点: start・miharashi  アップ: fuda-ie・kazami（屋根の 上の 鳥の 風見）・fuda-minato・miharashi・guide・photo
 *   押せる 物: fuda-ie・fuda-minato・miharashi・guide・photo
 *   演出（fx）: photo
 */

const WALK: Rect = { minX: -4.6, maxX: 4.6, minZ: -11.2, maxZ: 9.2 };
const FENCE_Z = -12;
/** れんがの 家（道の 左）。 */
const BRICK: V3 = [-9.6, 0, 0.6];
const FUDA_IE: V3 = [-3.9, 1.5, 2.2];
const FUDA_MINATO: V3 = [3.9, 1.5, -1.2];
const GUIDE: V3 = [-2.4, 0, -8.6];
const STORY: V3 = [-4.0, 1.95, -9.8];
const PHOTO: [number, number] = [0.6, -10.3];
/** 下の 町の 高さ・海の 高さ。 */
const TOWN_Y = -17;

const GUIDE_LOOK = {
  ...DEFAULT_AVATAR,
  outfit: "casual",
  casualStyle: "trackJacket",
  figure: "f",
  hair: "#3a2c24",
  hairStyle: "wavy",
  height: 162,
  eyes: "softSparkle",
  coat: "#2f68a8",
  pants: "#454a55",
  hat: "cap",
  hatColor: "#2f68a8",
  bag: false,
  coat2: "#fff8ec",
  mouth: "open",
  neckwear: "lanyard",
  neckColor: "#f2c14e",
  bagStyle: "none",
} as AvatarConfig;

export function KitanoScene() {
  useSceneLayout({
    anchors: {
      start: { pos: [0, 0, 8.0], yaw: Math.PI },
      miharashi: { pos: [0.8, 0, -7.0], yaw: Math.PI },
    },
    walk: [WALK],
    blocks: [
      { minX: -5, maxX: -3.0, minZ: 1.4, maxZ: 3.0 },
      { minX: 3.0, maxX: 5, minZ: -2.0, maxZ: -0.4 },
      { minX: -5.6, maxX: -2.0, minZ: -11.2, maxZ: -8.9 },
      { minX: GUIDE[0] - 0.3, maxX: GUIDE[0] + 0.3, minZ: GUIDE[2] - 0.3, maxZ: GUIDE[2] + 0.3 },
    ],
    shots: {
      // 札の むこうに れんがの 家が 見える
      "fuda-ie": { pos: [-1.3, 1.75, 5.0], look: [-4.4, 1.15, 1.4], fov: 54 },
      kazami: { pos: [2.6, 1.5, 9.4], look: [-6.4, 8.6, 2.1], fov: 62 },
      "fuda-minato": { pos: [1.5, 1.6, 1.0], look: [4.0, 1.45, -1.4], fov: 48 },
      miharashi: { pos: [0.6, 2.5, -8.6], look: [2.2, -6.0, -46], fov: 58 },
      guide: { pos: [-0.9, 1.75, -5.0], look: [-3.0, 1.05, -9.2], fov: 52 },
      photo: {
        pos: [PHOTO[0] + 0.7, 1.75, PHOTO[1] + 2.5],
        look: [PHOTO[0] + 0.5, 0.75, PHOTO[1] - 1],
        fov: 56,
      },
    },
    camera: { mode: "follow", distance: 4.6, height: 2.0 },
    bounds: { minX: -5.4, maxX: 5.4, minZ: -11.6, maxZ: 12, maxY: 9 },
    showPlayer: true,
  });

  const waiting = usePlay((s) => s.waitingFor);
  const on = (id: string) => waiting === `click:${id}`;
  const talking = useGuideTalking();
  useEffect(
    () =>
      onFx((id) => {
        if (id !== "photo") return;
        player.yaw = 0;
        playSfx("shutter");
      }),
    [],
  );
  const brick = useMemo(() => brickHouse(), []);
  const houses = useMemo(() => rightHouses(), []);
  const hill = useMemo(() => hillGeometry(), []);
  const low = useSettings((s) => s.quality) === "low";
  const town = useMemo(() => townGeometry(low), [low]);
  useEffect(() => () => town.dispose(), [town]);
  const floor = useCallback<PaintFloor>((ctx) => paintFloor(ctx), []);

  return (
    <>
      <TravelSun at={SUN} color="#ffe2b4" power={3.7} />
      <fog attach="fog" args={["#cde4f4", 34, 260]} />
      <SkyDome />
      {/* 港の 海（日の 下だけ きらきら 光る） */}
      <WaterPlane
        size={[420, 124]}
        position={[0, TOWN_Y - 0.7, -141]}
        deep="#2478b0"
        shallow="#8fd0e6"
        wave={0.35}
        glitter={0.6}
      />
      {!low && (
        <SeaGlint at={[6, TOWN_Y - 0.62, -136]} size={[150, 100]} width={30} strength={0.75} />
      )}
      <mesh geometry={hill} material={FLAT} raycast={() => null} />
      <mesh geometry={town} material={FLAT} raycast={() => null} />
      <mesh geometry={brick} material={FLAT} position={BRICK} raycast={() => null} />
      <mesh geometry={houses} material={FLAT} raycast={() => null} />
      <Detail make={lamps} />
      <Foliage trees={TREES} />
      {/* 港の むこう岸と 山なみ */}
      <Panorama
        name="horizon-port"
        radius={164}
        height={72}
        y={TOWN_Y - 1.4}
        from={-100}
        to={100}
        repeat={2}
      />
      <Surface draw={floor} extent={[-13, -12.4, 13, 13]} y={0.012} dark={0.52} />
      <Komorebi
        extent={[-13, -12.4, 13, 13]}
        shades={SHADES}
        shade="#bbb7da"
        glow="#fff3dc"
        gain={1.1}
      />
      <WalkSurface size={[10, 22]} center={[0, -1]} />

      <Board
        position={[2.6, 1.7, 5.9]}
        rotationY={-0.3}
        size={[1.3, 0.5]}
        text={t("kobe.sign.kitano")}
        bg="#ffffff"
        fg="#2a2523"
        en="Kitano"
        post
      />

      {/* れんがの 家の 札 */}
      <Interactable
        id="fuda-ie"
        approach={[FUDA_IE[0] + 1.5, FUDA_IE[2] + 1.2]}
        marker={[FUDA_IE[0], 2.45, FUDA_IE[2]]}
        disabled={!on("fuda-ie")}
      >
        <TextPanel
          position={FUDA_IE}
          rotationY={0.75}
          size={[2.5, 1.2]}
          title={t("kobe.fuda.ie")}
          titleH={0.32}
          head="#8f3b2f"
          lines={[{ text: t("kobe.fuda.ie1") }, { text: t("kobe.fuda.ie2") }]}
        />
      </Interactable>

      {/* 港の 札 */}
      <Interactable
        id="fuda-minato"
        approach={[FUDA_MINATO[0] - 1.4, FUDA_MINATO[2] + 1.3]}
        marker={[FUDA_MINATO[0], 2.45, FUDA_MINATO[2]]}
        disabled={!on("fuda-minato")}
      >
        <TextPanel
          position={FUDA_MINATO}
          rotationY={-0.75}
          size={[1.9, 1.15]}
          title={t("kobe.fuda.minato")}
          titleH={0.32}
          head="#1f4f8f"
          lines={[{ text: t("kobe.fuda.minato1") }, { text: t("kobe.fuda.minato2") }]}
        />
      </Interactable>
      <WordSpot
        word="minato"
        position={[FUDA_MINATO[0], FUDA_MINATO[1] + 0.4, FUDA_MINATO[2] + 0.04]}
        size={[1.1, 0.3]}
        rotationY={-0.75}
      />

      {/* 丘の はし（白い さく） */}
      <Interactable
        id="miharashi"
        approach={[1.6, FENCE_Z + 1.4]}
        marker={[1.6, 1.7, FENCE_Z + 0.2]}
        disabled={!on("miharashi")}
      >
        <HitBox position={[1.4, 0.8, FENCE_Z]} size={[6.4, 1.7, 0.4]} />
      </Interactable>
      <Board
        position={[4.7, 1.55, FENCE_Z + 0.75]}
        rotationY={-0.3}
        size={[1.5, 0.46]}
        text={t("kobe.sign.miharashi")}
        bg="#ffffff"
        fg="#2a2523"
        post
      />

      {/* 案内の 人（架空）と、話の 板 */}
      <Interactable
        id="guide"
        approach={[GUIDE[0] + 0.9, GUIDE[2] + 1.6]}
        marker={[GUIDE[0], 2.05, GUIDE[2]]}
        disabled={!on("guide")}
      >
        <group position={GUIDE} rotation={[0, 0.35, 0]}>
          <Chibi config={GUIDE_LOOK} motion={talking ? "talking" : "idle"} />
          <HitBox position={[0, 0.8, 0]} size={[0.8, 1.8, 0.7]} />
        </group>
      </Interactable>
      <StoryBoard
        position={STORY}
        rotationY={0.42}
        size={[3.3, 1.35]}
        title={t("kobe.sign.annai")}
      />

      {on("photo") && (
        <Interactable id="photo" approach={PHOTO} marker={[PHOTO[0], 1.2, PHOTO[1]]}>
          <mesh position={[PHOTO[0], 0.03, PHOTO[1]]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.5, 24]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.75} />
          </mesh>
        </Interactable>
      )}

      <Crowd
        people={[
          { pos: [3.9, 0, 2.6], yaw: -1.2, casual: true, holding: "phone" },
          { pos: [3.2, 0, 3.2], yaw: 2.2, casual: true, holding: null },
        ]}
      />
      <Walkers
        people={[
          { from: [2.4, 8.6], to: [2.2, 1.9], speed: 0.8, at: 0.6, casual: true },
          { from: [4.1, -3.6], to: [3.9, -7.6], speed: 0.6, at: 0.3, casual: true },
        ]}
      />
      <Flash />
      <Ready />
    </>
  );
}

// ── 形 ─────────────────────────────

const BRICK_C = "#cc7450";
const BRICK_D = "#ad5c3f";
const STONE = "#e9dfce";
const ROOF = "#66788a";

/** 三角の 屋根（ridge は x の 向き）。pos は のきの 高さの まん中。 */
function gable(w: number, h: number, d: number, pos: V3, color: string) {
  const s = new THREE.Shape([
    new THREE.Vector2(-d / 2, 0),
    new THREE.Vector2(d / 2, 0),
    new THREE.Vector2(0, h),
  ]);
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  return paint(g, color, "kawara")
    .translate(0, 0, -w / 2)
    .rotateY(Math.PI / 2)
    .translate(...pos);
}

/** れんがの 家（+x を 向く）。とがった 塔の 上に 鳥の 風見が ある。 */
function brickHouse(): THREE.BufferGeometry {
  const p: Parts = [
    block(7.6, 0.6, 9.6, "#cfc4b2", { pos: [0, 0, 0], surf: "stone" }),
    block(7.0, 5.4, 9.0, BRICK_C, { pos: [0, 0.6, 0], surf: "brick" }),
    gable(8.0, 3.4, 10.0, [0, 6.0, 0], ROOF),
  ];
  // 角の 白い 石（長い 面を 1段おきに）
  for (const z of [-4.5, 4.5])
    for (let i = 0; i < 9; i += 1) {
      const long = i % 2 ? 0.75 : 0.45;
      p.push(
        box(0.12, 0.54, long, STONE, {
          pos: [3.52, 0.9 + i * 0.6, z - Math.sign(z) * (long / 2 - 0.04)],
          surf: "stone",
        }),
      );
    }
  p.push(box(0.14, 0.24, 9.2, STONE, { pos: [3.55, 3.3, 0] }));
  p.push(box(0.14, 0.24, 9.2, STONE, { pos: [3.55, 5.9, 0] }));
  const win = (z: number, y: number, w = 0.95, h = 1.4) => {
    p.push(box(0.12, h + 0.26, w + 0.26, STONE, { pos: [3.55, y, z] }));
    p.push(box(0.14, h, w, "#8fc3da", { pos: [3.58, y, z] }));
    p.push(
      box(0.145, h * 0.95, 0.12, "#d9f0f8", {
        pos: [3.58, y, z - w * 0.2],
        rot: [0.3, 0, 0],
        surf: null,
      }),
      box(0.36, 0.1, w + 0.34, STONE, { pos: [3.66, y - h / 2 - 0.14, z] }),
    );
    p.push(box(0.16, h, 0.07, "#ffffff", { pos: [3.6, y, z] }));
    p.push(box(0.16, 0.07, w, "#ffffff", { pos: [3.6, y + 0.15, z] }));
  };
  for (const z of [-3.6, -2.2, 3.7]) {
    win(z, 2.0);
    win(z, 4.6, 0.95, 1.3);
  }
  // 塔（前の 右。四角の れんが ＋ とがった 屋根 ＋ 風見）
  const tz = 1.5;
  p.push(block(2.8, 8.0, 2.8, BRICK_C, { pos: [3.0, 0.6, tz], surf: "brick" }));
  for (const s of [-1, 1])
    for (const k of [-1, 1])
      p.push(block(0.26, 8.0, 0.26, STONE, { pos: [3.0 + s * 1.35, 0.6, tz + k * 1.35] }));
  p.push(block(3.2, 0.35, 3.2, STONE, { pos: [3.0, 8.6, tz] }));
  p.push(
    paint(new THREE.ConeGeometry(2.35, 3.9, 4), ROOF, "kawara")
      .rotateY(Math.PI / 4)
      .translate(3.0, 10.9, tz),
  );
  for (const y of [4.9, 7.3]) {
    p.push(box(0.12, 1.6, 1.3, STONE, { pos: [4.42, y, tz] }));
    p.push(box(0.14, 1.35, 1.05, "#8fc3da", { pos: [4.45, y, tz] }));
    p.push(box(0.16, 1.35, 0.07, "#ffffff", { pos: [4.47, y, tz] }));
  }
  // 入口（まるい 上の 戸・段）
  p.push(box(0.14, 2.5, 1.7, STONE, { pos: [4.42, 1.85, tz] }));
  p.push(box(0.18, 2.2, 1.3, "#5e3a28", { pos: [4.45, 1.72, tz] }));
  p.push(block(0.5, 0.4, 2.2, STONE, { pos: [4.75, 0, tz] }));
  p.push(block(0.5, 0.2, 2.6, STONE, { pos: [5.2, 0, tz] }));
  // 風見: ぼう ＋ 矢 ＋ 鳥（箱と 丸で 形だけ）
  const wy = 13.1;
  const D = "#2e3a40";
  p.push(cyl(0.05, 1.3, D, { pos: [3.0, wy, tz] }, 8));
  p.push(box(0.06, 0.06, 1.5, D, { pos: [3.0, wy + 0.1, tz] }));
  p.push(box(0.06, 1.0 * 0.06, 0.5, D, { pos: [3.0, wy + 0.1, tz + 0.9], rot: [0.6, 0, 0] }));
  p.push(bud(3.0, wy + 0.86, tz, 0.1, 0.32, 0.46, D, 0, null));
  p.push(bud(3.0, wy + 1.28, tz + 0.4, 0.08, 0.2, 0.17, D, 0, null));
  p.push(box(0.05, 0.16, 0.12, "#c8493c", { pos: [3.0, wy + 1.53, tz + 0.42] }));
  p.push(box(0.05, 0.07, 0.2, "#d9a441", { pos: [3.0, wy + 1.27, tz + 0.62] }));
  for (let i = 0; i < 3; i += 1)
    p.push(
      box(0.05, 0.62, 0.13, D, {
        pos: [3.0, wy + 1.1 - i * 0.07, tz - 0.42 - i * 0.12],
        rot: [-0.45 - i * 0.35, 0, 0],
      }),
    );
  // えんとつ
  p.push(block(0.8, 2.2, 0.8, BRICK_D, { pos: [-1.4, 7.4, -2.6], surf: "brick" }));
  p.push(block(1.0, 0.22, 1.0, STONE, { pos: [-1.4, 9.6, -2.6] }));
  return merge(p);
}

/** 木の 洋館（横張りの 板の かべ・よろい戸・出窓・花の 箱）。-x を 向く。原点は 家の まん中の 地面。 */
function woodHouse(wall: string, trim: string, roof: string): Parts {
  const p: Parts = [
    block(8.3, 0.7, 8.3, "#cfc4b2", { surf: "stone" }),
    block(7.6, 6.0, 7.6, wall, { pos: [0, 0.7, 0], surf: "siding" }),
    box(7.8, 0.22, 7.8, "#ffffff", { pos: [0, 3.75, 0], surf: null }),
    box(8.4, 0.24, 8.4, "#ffffff", { pos: [0, 6.75, 0], surf: null }),
    paint(new THREE.ConeGeometry(6.5, 2.9, 4), roof, "kawara")
      .rotateY(Math.PI / 4)
      .translate(0, 8.3, 0),
    block(0.9, 2.0, 0.9, BRICK_D, { pos: [1.8, 7.8, 1.6], surf: "brick" }),
  ];
  const x = -3.8;
  for (const [a, b] of [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1],
  ] as const)
    p.push(block(0.24, 6.0, 0.24, "#ffffff", { pos: [a * 3.78, 0.7, b * 3.78], surf: null }));
  const win = (wx: number, y: number, z: number, box1 = true) => {
    p.push(
      box(0.12, 1.75, 1.2, "#ffffff", { pos: [wx, y, z], surf: null }),
      box(0.14, 1.5, 0.96, "#9bcfe4", { pos: [wx - 0.01, y, z] }),
      // 中の レースの カーテン
      box(0.145, 1.5, 0.24, "#fffaf0", { pos: [wx - 0.012, y, z - 0.35], surf: null }),
      box(0.145, 1.5, 0.24, "#fffaf0", { pos: [wx - 0.012, y, z + 0.35], surf: null }),
      box(0.17, 1.5, 0.06, "#ffffff", { pos: [wx - 0.01, y, z], surf: null }),
      box(0.17, 0.06, 0.96, "#ffffff", { pos: [wx - 0.01, y + 0.2, z], surf: null }),
    );
    for (const s of [-1, 1]) {
      p.push(box(0.1, 1.7, 0.44, trim, { pos: [wx - 0.03, y, z + s * 0.84] }));
      for (let i = 0; i < 6; i += 1)
        p.push(
          box(0.04, 0.05, 0.34, shadeOf(trim, 1.2), {
            pos: [wx - 0.09, y - 0.62 + i * 0.25, z + s * 0.84],
            surf: null,
          }),
        );
    }
    if (!box1) return;
    p.push(box(0.34, 0.24, 1.2, "#a5714a", { pos: [wx - 0.22, y - 1.02, z] }));
    for (let i = 0; i < 7; i += 1)
      p.push(
        bud(
          wx - 0.24 - (i % 2) * 0.05,
          y - 0.84 + (i % 3) * 0.04,
          z - 0.48 + i * 0.16,
          0.12,
          0.11,
          0.12,
          ["#ff86a6", "#7fbf66", "#ffffff", "#8fcc70", "#ffcf5c"][i % 5]!,
        ),
      );
  };
  for (const z of [-2.5, 0, 2.5]) win(x, 5.2, z);
  // 1かい: 出窓と 入口の ポーチ
  p.push(
    block(0.8, 2.6, 2.4, wall, { pos: [x - 0.3, 0.7, -2.0], surf: "siding" }),
    box(1.1, 0.16, 2.7, roof, { pos: [x - 0.35, 3.4, -2.0] }),
  );
  win(x - 0.72, 2.2, -2.0);
  win(x, 2.2, 0.4, false);
  p.push(
    box(0.14, 2.4, 1.3, "#ffffff", { pos: [x, 1.95, 2.5], surf: null }),
    box(0.18, 2.2, 1.0, trim, { pos: [x - 0.01, 1.85, 2.5] }),
    box(0.2, 0.7, 0.5, "#ffe9b0", { pos: [x - 0.015, 2.4, 2.5], surf: null }),
    paint(new THREE.SphereGeometry(0.05, 10, 8), "#f2c65a").translate(x - 0.13, 1.75, 2.15),
    box(1.5, 0.14, 2.1, roof, { pos: [x - 0.6, 3.3, 2.5] }),
    block(1.3, 0.35, 2.0, "#d8cfbf", { pos: [x - 0.6, 0, 2.5], surf: "stone" }),
  );
  for (const z of [1.6, 3.4]) p.push(cyl(0.08, 2.9, "#ffffff", { pos: [x - 1.2, 1.8, z] }, 12));
  return p;
}
/** 道の 右の 木の 洋館 2けん。 */
function rightHouses(): THREE.BufferGeometry {
  return merge([
    ...woodHouse("#fff0cf", "#4f9080", "#8f6a5c").map((g) => g.translate(11.2, 0, 3.6)),
    ...woodHouse("#dff0ea", "#5a7fa8", "#66788a").map((g) =>
      g.scale(0.86, 0.86, 0.86).translate(11.0, 0, -7.4),
    ),
  ]);
}

/** 丘の 上の 地面・石の かべ・白い さく。 */
function hillGeometry(): THREE.BufferGeometry {
  const p: Parts = [
    block(60, 18, 34, "#a2d07a", { pos: [0, -18.05, 5], surf: "grass" }),
    block(20, 1.6, 0.5, "#cdbfa9", { pos: [0, -1.55, FENCE_Z - 0.1], surf: "stone" }),
  ];
  // 白い さく
  for (let x = -9.6; x <= 9.6; x += 0.4)
    p.push(block(0.09, 0.95, 0.06, "#ffffff", { pos: [x, 0.05, FENCE_Z + 0.25] }));
  for (const y of [0.32, 0.82])
    p.push(box(19.4, 0.09, 0.07, "#ffffff", { pos: [0, y, FENCE_Z + 0.2] }));
  for (let x = -9.6; x <= 9.7; x += 2.4)
    p.push(block(0.16, 1.15, 0.16, "#ffffff", { pos: [x, 0, FENCE_Z + 0.2] }));
  return merge(p);
}

/** 丘の 下の 町・港・海・船。 */
function townGeometry(low: boolean): THREE.BufferGeometry {
  const p: Parts = [
    // 坂の 緑 → 町の 地面 → 海
    box(150, 1, 26, "#97c878", { pos: [0, TOWN_Y + 5.2, -23], rot: [0.52, 0, 0], surf: "grass" }),
    box(220, 1, 54, "#d7dbd3", { pos: [0, TOWN_Y - 0.5, -55] }),
  ];
  const rnd = random(1868);
  const roofs = ["#c4694f", "#8a8f98", "#5f7f9c", "#a8755a", "#b9b2a6"];
  const walls = ["#f3ece0", "#e4e8ec", "#ead9c4", "#f7f2ea", "#d8e0e6"];
  for (let i = 0; i < 230; i += 1) {
    const x = (rnd() - 0.5) * 130;
    const z = -34 - rnd() * 42;
    const tall = rnd() > 0.82 && z < -44;
    const w = 2.0 + rnd() * 2.2;
    const h = tall ? 6 + rnd() * 5 : 1.8 + rnd() * 2.0;
    p.push(block(w, h, w * 0.9, walls[Math.floor(rnd() * 5)]!, { pos: [x, TOWN_Y, z] }));
    p.push(
      block(w * 1.1, 0.45, w, tall ? "#9aa4b0" : roofs[Math.floor(rnd() * 5)]!, {
        pos: [x, TOWN_Y + h, z],
      }),
    );
  }
  for (let i = 0; i < 90; i += 1)
    p.push(
      paint(
        new THREE.IcosahedronGeometry(1.25, 1),
        rnd() > 0.5 ? "#7dbb66" : "#97cf78",
        "leaf",
      ).translate((rnd() - 0.5) * 120, TOWN_Y + 0.9, -30 - rnd() * 46),
    );
  // 坂の 木立ち（町の 手前の 緑が 1色の 面に 見えない ように）
  for (let i = 0; i < (low ? 8 : 26); i += 1) {
    const [x, z] = [(rnd() - 0.5) * 58, -17.5 - rnd() * 13];
    const k = 1.1 + rnd() * 1.2;
    p.push(
      paint(
        new THREE.IcosahedronGeometry(k, low ? 0 : 1),
        ["#6fae58", "#86c268", "#5c9d50", "#a3d37e"][i % 4]!,
        "leaf",
      )
        .scale(1.25, 0.85, 1)
        .translate(x, TOWN_Y + 5.9 + (z + 23) * 0.57 + k * 0.2, z),
    );
  }
  // 岸から 出た ふ頭と 倉庫・クレーン
  for (const x of [-34, -6, 24]) {
    p.push(box(11, 1, 30, "#c9c6bd", { pos: [x, TOWN_Y - 0.55, -96] }));
    p.push(block(5, 2.6, 16, "#d9a58c", { pos: [x - 2, TOWN_Y, -96] }));
    p.push(box(5.8, 0.5, 16.6, "#8a5a4a", { pos: [x - 2, TOWN_Y + 2.8, -96] }));
    for (const z of [-102, -90]) {
      p.push(block(0.5, 6.4, 0.5, "#e0693f", { pos: [x + 3.6, TOWN_Y, z] }));
      p.push(box(7.5, 0.5, 0.5, "#e0693f", { pos: [x + 6, TOWN_Y + 6.4, z] }));
    }
  }
  // 赤い 塔（港の 目じるし。まん中が 細い 形）
  for (let i = 0; i < 12; i += 1) {
    const u = i / 11;
    const r = 1.1 + Math.abs(u - 0.55) * 2.0;
    p.push(
      cyl(r, 1.15, i % 2 ? "#d8432f" : "#ee6a50", { pos: [9.5, TOWN_Y + 0.6 + i * 1.12, -84] }, 14),
    );
  }
  p.push(cyl(2.2, 1.0, "#ffffff", { pos: [9.5, TOWN_Y + 14, -84] }, 16));
  // 船（大きい 白い 船 2つ・貨物船 1つ）
  for (const [x, z, k, hull] of [
    [6, -118, 1.4, "#ffffff"],
    [-22, -138, 1.7, "#24507e"],
    [44, -150, 1.8, "#b8483a"],
    [-52, -112, 1.1, "#ffffff"],
  ] as const) {
    const y = TOWN_Y - 0.6;
    p.push(box(13 * k, 1.7 * k, 3 * k, hull, { pos: [x, y + 0.7 * k, z] }));
    p.push(
      box(2.2 * k, 1.7 * k, 2.1 * k, hull, {
        pos: [x + 6.5 * k, y + 0.7 * k, z],
        rot: [0, Math.PI / 4, 0],
      }),
    );
    p.push(box(7 * k, 1.3 * k, 2.3 * k, "#f4f6f8", { pos: [x - 1.4 * k, y + 2.1 * k, z] }));
    p.push(box(4.6 * k, 1.0 * k, 2.0 * k, "#dfe7ee", { pos: [x - 1.8 * k, y + 3.2 * k, z] }));
    p.push(cyl(0.55 * k, 1.8 * k, "#e0693f", { pos: [x - 2.4 * k, y + 4.4 * k, z] }, 12));
    p.push(box(17 * k, 0.05, 4.4 * k, "#a9d8ea", { pos: [x - 1.5 * k, TOWN_Y - 0.67, z] }));
  }
  return merge(p);
}

/** 道の 横の 木と、花の 植えこみ。 */
const TREES: readonly TreeAt[] = [
  { kind: "round", p: [-6.6, 0, 7.4], s: 1.15, evergreen: true },
  { kind: "round", p: [6.6, 0, 9.4], s: 1.2 },
  { kind: "maple", p: [6.7, 0, -2.2], s: 1.0 },
  { kind: "round", p: [-7.6, 0, -7.0], s: 1.25 },
  { kind: "cedar", p: [-11.5, 0, -8.6], s: 0.9, far: true },
  { kind: "round", p: [-10.5, 0, 9.6], s: 1.4, far: true },
  { kind: "round", p: [15.5, 0, -1.6], s: 1.5, far: true },
  ...[-1, 1].flatMap((side) =>
    [-10, -7.7, -5.4, -3.1, -0.8, 1.5, 3.8, 6.1, 8.4, 10.7]
      // れんがの 家と 右の 家の 入口の 前は あける
      .filter((z) => !(side < 0 && z > 0.6 && z < 3.6) && !(side > 0 && z === 6.1))
      .map((z, i): TreeAt => ({
        kind: "shrub",
        p: [side * 5.55, 0, z],
        size: [0.85, 0.62, 2.15],
        r: 0,
        evergreen: true,
        bloom: ["#ff9fbd", "#ffffff", "#ffd76a", undefined][(i + (side > 0 ? 1 : 0)) % 4],
      })),
  ),
];
/** 日の 向き（右の 前から。れんがの 家が あたたかく 光る）。 */
const SUN = [5.6, 10, 8.6] as const;
const SHADES: readonly Shade[] = [
  ...shadesOf(TREES.slice(0, 7), SUN),
  [2.6, 9.6, 3.2, 0.95],
  [-2.2, 10.8, 3.0, 0.9],
  [4.6, 5.4, 2.6, 0.8],
  [-1.2, 4.6, 2.4, 0.55],
  [3.6, -3.6, 2.6, 0.85],
  [-3.8, -8.6, 2.8, 0.85],
];

/** ガス灯（花の かごを つる）と、れんがの かべの つた。 */
function lamps(low: boolean): Parts {
  const p: Parts = [...gasLamp(-5.0, 5.0), ...gasLamp(5.0, -4.6)];
  const rnd = random(41);
  const petals = ["#ff86a6", "#ffffff", "#ff6f8f", "#ffcf5c"];
  for (const [x, z] of [
    [-5.0, 5.0],
    [5.0, -4.6],
  ] as const)
    for (const s of [-1, 1]) {
      p.push(box(0.4, 0.03, 0.03, "#34414a", { pos: [x + s * 0.2, 2.28, z], surf: null }));
      p.push(bud(x + s * 0.4, 1.98, z, 0.15, 0.1, 0.15, "#6b4f38"));
      // 葉の かたまりの 上に、小さい 花
      const n = low ? 5 : 17;
      const leaves = low ? 2 : 5;
      for (let i = 0; i < n; i += 1) {
        const a = i * 2.4;
        const leaf = i < leaves;
        const r = leaf ? 0.11 : 0.2 * Math.sqrt((i + 1 - leaves) / (n + 1 - leaves));
        p.push(
          bud(
            x + s * 0.4 + Math.sin(a) * r,
            leaf ? 2.06 : 2.17 - r * r * 1.6,
            z + Math.cos(a) * r,
            leaf ? 0.12 : 0.05,
            leaf ? 0.09 : 0.045,
            leaf ? 0.12 : 0.05,
            leaf ? "#6aa857" : petals[(i + (s > 0 ? 1 : 0)) % 4]!,
          ),
        );
      }
    }
  // つた: 家の 角から 上へ のびる 葉
  const ivy = ["#4f8f4a", "#6bab57", "#86c268", "#5c9d50"];
  for (let i = 0; i < (low ? 0 : 44); i += 1) {
    // 下は 広がり、上は 家の 角に そって のびる（窓には かからない）
    const up = i % 3 ? rnd() * 0.85 : 0;
    const z = BRICK[2] + 4.5 - rnd() * (up > 0.04 ? 0.2 : 1.5);
    p.push(
      bud(
        BRICK[0] + 3.56,
        0.72 + up * 4.6,
        z,
        0.06,
        0.12 + rnd() * 0.1,
        0.11 + rnd() * 0.08,
        ivy[i % 4]!,
        rnd() * 0.6,
      ),
    );
  }
  return p;
}

/** 石だたみの 坂道（大きさの ちがう 石・細長い ふちの 石・水の みぞ）と 芝生。 */
function paintFloor(ctx: CanvasRenderingContext2D) {
  lawnPaint(ctx, [-13, -12.4, 13, 13], 5, 200);
  ctx.fillStyle = "#b5a893";
  ctx.fillRect(-5, -12.4, 10, 25.4);
  const rnd = random(5);
  const tones = ["#ece2d2", "#e0d3c0", "#f3ebde", "#d8cbb8", "#e6d6c6"];
  const stone = (x: number, z: number, w: number, d: number) => {
    ctx.fillStyle = tones[Math.floor(rnd() * 5)]!;
    ctx.beginPath();
    ctx.roundRect(x + 0.018, z + 0.018, w - 0.036, d - 0.036, 0.05);
    ctx.fill();
    ctx.fillStyle = "#ffffff50";
    ctx.fillRect(x + 0.05, z + 0.03, w - 0.1, 0.022);
  };
  for (let r = 0, z = -12.4; z < 13; r += 1) {
    const d = [0.44, 0.36, 0.52][r % 3]!;
    let x = -4.5 - (r % 2) * 0.2;
    while (x < 4.5) {
      const w = [0.42, 0.62, 0.86][Math.floor(rnd() * 3)]!;
      const end = Math.min(4.5, x + w);
      const from = Math.max(-4.5, x);
      if (end - from > 0.12) stone(from, z, end - from, d);
      x += w;
    }
    z += d;
  }
  // すりへって 明るい まん中と、ところどころの こけ
  for (let i = 0; i < 60; i += 1)
    pool(ctx, (rnd() - 0.5) * 4, -12 + rnd() * 25, 1.1, 0.8, "#fffaf03c");
  for (let i = 0; i < 40; i += 1)
    pool(ctx, (i % 2 ? 1 : -1) * (3.6 + rnd() * 0.9), -12 + rnd() * 25, 0.4, 0.3, "#8fae6a70");
  for (const s of [-1, 1]) {
    ctx.fillStyle = "#a5998a";
    ctx.fillRect(s * 4.62 - 0.11, -12.4, 0.22, 25.4);
    ctx.fillStyle = "#8f8579";
    ctx.fillRect(s * 4.62 - 0.05, -12.4, 0.1, 25.4);
    for (let z = -12.4; z < 13; z += 1.1) {
      ctx.fillStyle = tones[Math.floor(rnd() * 3)]!;
      ctx.beginPath();
      ctx.roundRect(s * 4.88 - 0.13, z + 0.015, 0.26, 1.07, 0.03);
      ctx.fill();
    }
  }
  // れんがの 家の 入口へ
  for (let i = 0; i < 6; i += 1)
    stone(-6 + (i % 2) * 0.55, 0.9 + Math.floor(i / 2) * 0.85, 0.55, 0.85);
  for (const t of TREES.slice(0, 4)) shade(ctx, t.p[0], t.p[2], 2.2, true);
  pool(ctx, FUDA_IE[0], FUDA_IE[2], 1.1, 0.8, "#5a4c3c60");
  pool(ctx, FUDA_MINATO[0], FUDA_MINATO[2], 1.1, 0.8, "#5a4c3c60");
  pool(ctx, STORY[0], STORY[2], 2.0, 1.2, "#5a4c3c60");
}
