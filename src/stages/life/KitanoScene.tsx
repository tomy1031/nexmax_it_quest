import { Suspense, useCallback, useEffect, useMemo } from "react";
import * as THREE from "three";
import { block, box, cyl, FLAT, merge, paint } from "@/factory/kit";
import { Prop, SkyDome } from "@/factory/props";
import { playSfx } from "@/lib/audio";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { Board, Flash } from "@/stages/life/InariScene";
import { useGuideTalking } from "@/stages/life/weekend-draw";
import { HitBox, StoryBoard, TextPanel } from "@/stages/life/weekend-parts";
import { usePlay } from "@/stages/play-store";
import { bud, pool, post, random, type PaintFloor, type Parts } from "@/stages/travel-art/drawing";
import { crown, shade } from "@/stages/travel-art/garden";
import { Detail, Surface } from "@/stages/travel-art/surfaces";
import { Chibi } from "@/three/Chibi";
import { Crowd, Walkers } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WordSpot } from "@/three/WordSpot";
import { Lights, Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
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
  casualStyle: "jacket",
  figure: "m",
  hair: "#3a2c24",
  hairStyle: "center",
  height: 171,
  eyes: "smile",
  coat: "#2f68a8",
  pants: "#454a55",
  hat: "cap",
  hatColor: "#2f68a8",
  bag: false,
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
  const hill = useMemo(() => hillGeometry(), []);
  const town = useMemo(() => townGeometry(), []);
  const floor = useCallback<PaintFloor>((ctx) => paintFloor(ctx), []);

  return (
    <>
      <Lights preset="day" />
      <SkyDome />
      <mesh geometry={hill} material={FLAT} raycast={() => null} />
      <mesh geometry={town} material={FLAT} raycast={() => null} />
      <mesh geometry={brick} material={FLAT} position={BRICK} raycast={() => null} />
      <Detail make={garden} />
      <Surface draw={floor} extent={[-13, -12.4, 13, 13]} y={0.012} />
      <WalkSurface size={[10, 22]} center={[0, -1]} />
      <Suspense fallback={null}>
        <Prop url="kobe/house" position={[11.2, 0, 3.6]} rotationY={-Math.PI / 2} />
        <Prop url="kobe/house" position={[11.0, 0, -7.4]} rotationY={-Math.PI / 2} scale={0.86} />
      </Suspense>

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

const BRICK_C = "#b5604a";
const BRICK_D = "#9c4d3a";
const STONE = "#e9dfce";
const ROOF = "#5d6068";

/** 三角の 屋根（ridge は x の 向き）。pos は のきの 高さの まん中。 */
function gable(w: number, h: number, d: number, pos: V3, color: string) {
  const s = new THREE.Shape([
    new THREE.Vector2(-d / 2, 0),
    new THREE.Vector2(d / 2, 0),
    new THREE.Vector2(0, h),
  ]);
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  return paint(g, color)
    .translate(0, 0, -w / 2)
    .rotateY(Math.PI / 2)
    .translate(...pos);
}

/** れんがの 家（+x を 向く）。とがった 塔の 上に 鳥の 風見が ある。 */
function brickHouse(): THREE.BufferGeometry {
  const p: Parts = [
    block(7.6, 0.6, 9.6, "#cfc4b2", { pos: [0, 0, 0] }),
    block(7.0, 5.4, 9.0, BRICK_C, { pos: [0, 0.6, 0] }),
    gable(8.0, 3.4, 10.0, [0, 6.0, 0], ROOF),
  ];
  // 前の かべの 三角（白い 木の 骨組み）
  for (let i = 0; i < 9; i += 1)
    p.push(box(0.1, 0.16, 9.0, BRICK_D, { pos: [3.52, 1.0 + i * 0.6, 0] }));
  p.push(box(0.14, 0.24, 9.2, STONE, { pos: [3.55, 3.3, 0] }));
  p.push(box(0.14, 0.24, 9.2, STONE, { pos: [3.55, 5.9, 0] }));
  const win = (z: number, y: number, w = 0.95, h = 1.4) => {
    p.push(box(0.12, h + 0.26, w + 0.26, STONE, { pos: [3.55, y, z] }));
    p.push(box(0.14, h, w, "#7fa9bd", { pos: [3.58, y, z] }));
    p.push(box(0.16, h, 0.07, "#ffffff", { pos: [3.6, y, z] }));
    p.push(box(0.16, 0.07, w, "#ffffff", { pos: [3.6, y + 0.15, z] }));
  };
  for (const z of [-3.6, -2.2, 3.7]) {
    win(z, 2.0);
    win(z, 4.6, 0.95, 1.3);
  }
  // 塔（前の 右。四角の れんが ＋ とがった 屋根 ＋ 風見）
  const tz = 1.5;
  p.push(block(2.8, 8.0, 2.8, BRICK_C, { pos: [3.0, 0.6, tz] }));
  for (const s of [-1, 1])
    for (const k of [-1, 1])
      p.push(block(0.26, 8.0, 0.26, STONE, { pos: [3.0 + s * 1.35, 0.6, tz + k * 1.35] }));
  p.push(block(3.2, 0.35, 3.2, STONE, { pos: [3.0, 8.6, tz] }));
  p.push(
    paint(new THREE.ConeGeometry(2.35, 3.9, 4), ROOF)
      .rotateY(Math.PI / 4)
      .translate(3.0, 10.9, tz),
  );
  for (const y of [4.9, 7.3]) {
    p.push(box(0.12, 1.6, 1.3, STONE, { pos: [4.42, y, tz] }));
    p.push(box(0.14, 1.35, 1.05, "#7fa9bd", { pos: [4.45, y, tz] }));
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
  p.push(bud(3.0, wy + 0.86, tz, 0.1, 0.32, 0.46, D));
  p.push(bud(3.0, wy + 1.28, tz + 0.4, 0.08, 0.2, 0.17, D));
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
  p.push(block(0.8, 2.2, 0.8, BRICK_D, { pos: [-1.4, 7.4, -2.6] }));
  p.push(block(1.0, 0.22, 1.0, STONE, { pos: [-1.4, 9.6, -2.6] }));
  return merge(p);
}

/** 丘の 上の 地面・石の かべ・白い さく。 */
function hillGeometry(): THREE.BufferGeometry {
  const p: Parts = [
    block(60, 18, 34, "#93bd74", { pos: [0, -18.05, 5] }),
    block(12, 1.6, 0.5, "#b9ab97", { pos: [0, -1.6, FENCE_Z - 0.1] }),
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
function townGeometry(): THREE.BufferGeometry {
  const p: Parts = [
    // 坂の 緑 → 町の 地面 → 海
    box(150, 1, 26, "#8ab86e", { pos: [0, TOWN_Y + 5.2, -23], rot: [0.52, 0, 0] }),
    box(220, 1, 54, "#d7dbd3", { pos: [0, TOWN_Y - 0.5, -55] }),
    box(700, 1, 420, "#4f9fcb", { pos: [0, TOWN_Y - 1.2, -290] }),
    box(700, 1, 60, "#7fbcdb", { pos: [0, TOWN_Y - 1.15, -470] }),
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
      bud(
        (rnd() - 0.5) * 120,
        TOWN_Y + 0.9,
        -30 - rnd() * 46,
        1.1,
        1.3,
        1.1,
        rnd() > 0.5 ? "#6fa65c" : "#86ba68",
      ),
    );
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
    p.push(box(17 * k, 0.05, 4.4 * k, "#a9d8ea", { pos: [x - 1.5 * k, TOWN_Y - 0.66, z] }));
  }
  // 海の むこうの 山
  for (const [x, w, h] of [
    [-130, 90, 13],
    [-20, 110, 9],
    [120, 100, 15],
  ] as const)
    p.push(bud(x, TOWN_Y - 2, -400, w, h, 14, "#9fc3d2"));
  return merge(p);
}

/** 道の 横の 木・花・石の へい・街灯。 */
function garden(low: boolean): Parts {
  const p: Parts = [];
  for (const [x, z, s] of [
    [-6.4, 6.6, 1.0],
    [6.4, 8.6, 1.1],
    [6.6, -2.4, 0.9],
    [-7.4, -6.6, 1.2],
  ] as const)
    crown(p, x, 2.6 * s + 0.4, z, s, low, true, true);
  const rnd = random(33);
  for (const side of [-1, 1])
    for (let z = -11; z <= 11; z += low ? 0.9 : 0.5) {
      // れんがの 家の 入口の 前は あける
      if (side < 0 && z > 0.6 && z < 3.6) continue;
      p.push(bud(side * 5.5, 0.32, z, 0.42, 0.38, 0.4, rnd() > 0.5 ? "#6fa65c" : "#83b769"));
      if (rnd() > 0.45)
        p.push(
          bud(
            side * (5.2 + rnd() * 0.3),
            0.6,
            z,
            0.1,
            0.09,
            0.1,
            ["#f28fae", "#ffffff", "#f7c948"][Math.floor(rnd() * 3)]!,
          ),
        );
    }
  for (const [x, z] of [
    [-5.0, 5.0],
    [5.0, -4.6],
  ] as const) {
    p.push(post(x, 1.5, z, 0.06, 3.0, "#2e3a40"));
    p.push(post(x, 0.15, z, 0.15, 0.3, "#2e3a40"));
    p.push(bud(x, 3.2, z, 0.2, 0.26, 0.2, "#fff2cf"));
    p.push(post(x, 3.5, z, 0.2, 0.06, "#2e3a40"));
  }
  return p;
}

/** 石だたみの 道と 芝生。 */
function paintFloor(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "#a8d084";
  ctx.fillRect(-13, -12.4, 26, 25.4);
  ctx.fillStyle = "#cfc4b4";
  ctx.fillRect(-5, -12.4, 10, 25.4);
  const rnd = random(5);
  const tones = ["#e6dccc", "#ddd1bf", "#eee6d8", "#d8cdbd"];
  for (let r = 0; r < 58; r += 1)
    for (let c = 0; c < 15; c += 1) {
      ctx.fillStyle = tones[Math.floor(rnd() * 4)]!;
      ctx.fillRect(-4.95 + c * 0.67 + (r % 2) * 0.33 - 0.16, -12.35 + r * 0.44, 0.62, 0.39);
    }
  // れんがの 家の 入口へ
  ctx.fillStyle = "#e6dccc";
  ctx.fillRect(-6, 0.9, 1.2, 2.6);
  for (const [x, z, r] of [
    [-6.4, 6.6, 2.1],
    [6.4, 8.6, 2.2],
    [6.6, -2.4, 1.9],
    [-7.4, -6.6, 2.3],
  ] as const)
    shade(ctx, x, z, r);
  pool(ctx, FUDA_IE[0], FUDA_IE[2], 1.1, 0.8, "#5a4c3c70");
  pool(ctx, FUDA_MINATO[0], FUDA_MINATO[2], 1.1, 0.8, "#5a4c3c70");
  pool(ctx, STORY[0], STORY[2], 2.0, 1.2, "#5a4c3c70");
}
