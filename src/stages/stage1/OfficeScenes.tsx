import { OfficeGreens, type GreenAt } from "@/factory/office-greens";
import { CityView, innerWall, LIFT_FACE, OfficeDesign, PLAIN } from "@/factory/office-design";
import { wainscot, WallPicture } from "@/factory/room-finish";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Billboard } from "@react-three/drei";
import * as THREE from "three";
import charactersJson from "@content/characters.json";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { ListeningBoard3D } from "@/factory/ListeningBoard3D";
import { block, box, FLAT, merge } from "@/factory/kit";
import { mergeAt, podiumMicGeo, Projector } from "@/factory/office-parts";
import { Many, Prop, type Place } from "@/factory/props";
import { JpMany, JpProp } from "@/factory/jp-props";
import { drawRuby, FONT_FAMILY, measureRuby } from "@/factory/text-canvas";
import { playSfx } from "@/lib/audio";
import { useListeningStage } from "@/lib/listening/stage-store";
import { assignSeats, classmateLook, fetchClassmates, type Classmate } from "@/lib/classmates";
import { ContactShadow, WallAoStrip, SunbeamPatch } from "@/factory/wood-texture";
import { DEFAULT_AVATAR, useGame, useSettings, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx, questEvents } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { Chibi } from "@/three/Chibi";
import { Exclaim, npcLook } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";
import { CardHolder, UmbrellaStand } from "@/factory/why-parts";
import { Lights, Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import { useLayout, type Rect } from "@/three/layout";

/**
 * 第2章（会社に 着いてから）。企画メモ「#入社式」と tomy さんの指示（2026-11-23）:
 *   1階の 受付で 名前を 言う（マイク）→ おじぎ → エレベーターで 7階へ（「G」の ボタンが 無い）
 *   → 会場で ヘンディさんに「おはようございます」（ここから Gemini Live）→ 質問に 答える → 席に すわる → ヘンディさんの あいさつ
 * 会社は 実際に 7階（docs/research の 会社の 住所）。受付の 人・会場の 人は 名前の 無い 人（ヘンディさん以外）。
 */

const HENDY = charactersJson.characters[0]!.look as AvatarConfig;
/** 松井社長（入社式で 話す。架空の 人。docs/design/16_社長の話.md）。 */
const MATSUI = charactersJson.characters.find((c) => c.id === "matsui")!.look as AvatarConfig;

/** 受付の 人（名前の 無い 人。会社の 制服の 色）。 */
const RECEPTIONIST: AvatarConfig = {
  ...DEFAULT_AVATAR,
  outfit: "suit",
  figure: "f",
  hairStyle: "bun",
  hair: "#3a2618",
  skin: "#f1c9a5",
  eyes: "lashes",
  suit: "#5b7bb0",
  shirt: "#ffffff",
  tie: "#e9a0b4",
  pants: "#3a4660",
  height: 160,
  bag: false,
  suitStyle: "noCollar",
  suitNeck: "scarf",
  cheek: "round",
  shoeType: "pumps",
  bagStyle: "none",
};

/** だれかが 台本を 待っているか（光の玉を その時だけ 出す）。 */
function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

// ── 1階（受付・エレベーター） ─────────────────────────────

const LOBBY_WALK: Rect[] = [{ minX: -5.6, maxX: 5.6, minZ: -4.6, maxZ: 4.6 }];
const LOBBY_BLOCKS: Rect[] = [
  { minX: -4.6, maxX: -1.8, minZ: -1.0, maxZ: -0.2 }, // 受付の カウンター
  { minX: -5.6, maxX: -1.6, minZ: -2.6, maxZ: -1.0 }, // カウンターの おく
  { minX: 3.9, maxX: 5.6, minZ: 0.2, maxZ: 3.7 }, // 待つ 所（ソファ・低い テーブル・植木）
  { minX: -5.6, maxX: -5.4, minZ: 1.1, maxZ: 4.6 }, // 左の かべの 植木の 仕切り
  { minX: 1.0, maxX: 1.5, minZ: 4.25, maxZ: 4.6 }, // 入口の 傘立て
];
/** 入口の 傘立て（ガラスの 入口の 右の 内がわ）。 */
const UMBRELLA_STAND: [number, number, number] = [1.25, 0, 4.55];
/** 待つ 所の 低い テーブルの 上の 名刺入れ。 */
const CARD_HOLDER: [number, number, number] = [4.25, 0.4, 2.02];
const HALF = Math.PI / 2;
/** 1階と 7階の 会場の かべ（あたたかい 白）。 */
const WALL = "#fffaf0";
/**
 * 受付の カウンター（日本の 3D 素材の 1.8m の 部品を 2つ。はば 1.4m・高さ 0.84m に ちぢめて、受付の 人が 見える ように）。
 * 素材の 正面（+z）は 閉じた 板、うしろ（-z）は 受付の 人の がわの たな。
 */
const COUNTER_SCALE: [number, number, number] = [0.78, 0.8, 0.9];
/** 観葉植物（日本の 3D 素材。高さ 1.32m を 1.15 倍）。 */
const LOBBY_PLANTS: GreenAt[] = [
  { p: [-5.4, 0, -4.4], kind: "tree" },
  { p: [2.6, 0, 4.4] },
  { p: [-2.6, 0, 4.4], r: 1.2 },
  { p: [5.35, 0, 0.55], kind: "leafy" },
  { p: [5.35, 0, -4.35], kind: "palm", s: 0.95 },
  { p: [-5.68, 0, 2.0], r: HALF, kind: "planter" },
  { p: [-5.68, 0, 3.7], r: HALF, kind: "planter" },
];
const LOBBY_ART: Place[] = [
  { p: [5.87, 0, 1.5], r: -HALF },
  { p: [5.87, 0, 2.5], r: -HALF },
  { p: [-5.87, 0.45, 2.0], r: HALF },
  { p: [-5.87, 0.45, 3.7], r: HALF },
];
/** エレベーターの 中（ドアが あいたら 歩ける）。 */
const CAR: Rect = { minX: 1.85, maxX: 2.55, minZ: -6.2, maxZ: -4.3 };
const DOOR_X = 2.2;

// 受付と式場に共通の縦格子。室内の形にまとめ、影のための光源は増やさない。
function oakSlats(x: number, z: number, width: number, height: number, low: boolean) {
  const count = Math.ceil(width / (low ? 0.16 : 0.105));
  const step = width / count;
  return [
    box(width, height, 0.038, "#8a6248", { pos: [x, height / 2, z] }),
    ...Array.from({ length: count }, (_, i) =>
      box(step * 0.71, height, 0.038, i % 3 === 0 ? "#dcae80" : "#e6bd90", {
        pos: [x - width / 2 + step * (i + 0.5), height / 2, z + 0.037],
        surf: null,
      }),
    ),
    box(width, 0.07, 0.07, "#4a7a80", { pos: [x, 0.04, z + 0.04] }),
    box(width, 0.017, 0.072, "#ffd896", { pos: [x, 0.09, z + 0.04] }),
  ];
}

export function OfficeLobbyScene() {
  const low = useSettings((s) => s.quality) === "low";
  useSceneLayout({
    anchors: {
      entrance: { pos: [0, 0, 2.6], yaw: Math.PI },
      "in-elevator": { pos: [DOOR_X, 0, -5.75], yaw: 0 },
    },
    walk: LOBBY_WALK,
    blocks: LOBBY_BLOCKS,
    shots: {
      reception: { pos: [-1.9, 1.45, 1.7], look: [-3.25, 0.55, -1.2], fov: 46 },
      "elevator-panel": { pos: [2.05, 1.3, -5.25], look: [2.94, 1.2, -5.3], fov: 42 },
    },
    camera: { mode: "follow", distance: 4.2, height: 2.6 },
    bounds: { minX: -5.8, maxX: 5.8, minZ: -6.4, maxZ: 4.85, maxY: 3.3 },
    showPlayer: true,
  });

  const [doorOpen, setDoorOpen] = useState(0);
  const [floor, setFloor] = useState(1);
  const [lit, setLit] = useState<string | null>(null);
  const openTarget = useRef(0);

  useEffect(
    () =>
      onFx((id) => {
        if (id === "elevator-open") {
          openTarget.current = 1;
          playSfx("pi");
          useLayout.setState((s) => ({ walk: [...s.walk.filter((r) => r !== CAR), CAR] }));
        }
        if (id === "elevator-go") {
          openTarget.current = 0;
          let f = 1;
          const tick = () => {
            f += 1;
            setFloor(f);
            if (f < 7) window.setTimeout(tick, 340);
            else playSfx("pi");
          };
          window.setTimeout(tick, 600);
        }
      }),
    [],
  );

  // ドアを なめらかに 開け閉め
  const doorRef = useRef(0);
  useFrame((_, dt) => {
    const want = openTarget.current;
    const next =
      doorRef.current +
      Math.sign(want - doorRef.current) * Math.min(dt * 1.6, Math.abs(want - doorRef.current));
    if (Math.abs(next - doorRef.current) > 1e-4) {
      doorRef.current = next;
      setDoorOpen(next);
    }
  });

  const geo = useMemo(
    () =>
      merge([
        ...[-4.46, -1.94].flatMap((x) => oakSlats(x, -2.406, 0.86, 2.6, low)),
        // 受付の笠木と足元の間接光。入口からは真鍮の細い象眼を追って進める。
        box(3.45, 0.08, 0.2, "#3f7078", { pos: [-3.2, 2.62, -2.47] }),
        box(1.54, 0.026, 0.042, "#ffda9b", { pos: [-3.2, 1.68, -2.41] }),
        box(2.79, 0.58, 0.036, "#3f7078", { pos: [-3.2, 0.395, -0.186] }),
        box(2.8, 0.043, 0.05, "#ffd89d", { pos: [-3.2, 0.104, -0.176] }),
        box(2.86, 0.056, 0.13, "#d2a379", { pos: [-3.2, 0.714, -0.215] }),
        ...[-1, 1].flatMap((side) => [
          box(0.026, 0.003, 8, "#eabd73", { pos: [side * 0.733, 0.014, 0.6] }),
          box(0.048, 2.83, 0.113, "#456672", { pos: [side * 1.46, 1.41, 4.95] }),
          box(0.045, 2.79, 0.07, "#6c8c97", { pos: [side * 0.026, 1.4, 4.96] }),
          box(1.38, 0.055, 0.063, "#d5f0eb", { pos: [side * 0.75, 1.06, 4.96] }),
        ]),
        // 片側だけが開くエレベーター。呼び出し板を避けて枠を縁取る。
        ...[DOOR_X, 4.4].flatMap((x) => [
          box(1.34, 0.09, 0.08, "#4a6b74", { pos: [x, 2.24, -4.83] }),
          ...[-1, 1].map((side) =>
            box(0.062, 2.2, 0.08, "#53717a", { pos: [x + side * 0.61, 1.1, -4.83] }),
          ),
        ]),
        ...[-3.2, 0, 3.2].flatMap((x) => [
          box(2.62, 0.075, 0.52, "#c99a6c", { pos: [x, 3.29, 0.29] }),
          box(2.51, 0.041, 0.43, "#fff6e2", { pos: [x, 3.24, 0.29] }),
        ]),
        // 床・天井・かべ
        box(12, 0.1, 10, "#e8e2d6", { pos: [0, -0.05, 0] }),
        box(12, 0.1, 10, "#fffdf7", { pos: [0, 3.4, 0], surf: "ceiling" }),
        box(0.2, 3.4, 10, WALL, { pos: [-6, 1.7, 0] }),
        box(0.2, 3.4, 10, WALL, { pos: [6, 1.7, 0] }),
        // おくの かべ（エレベーターの 所だけ あける）
        box(7.65, 3.4, 0.2, WALL, { pos: [-2.175, 1.7, -5] }),
        box(1.1, 1.2, 0.2, WALL, { pos: [DOOR_X, 2.8, -5] }),
        box(3.25, 3.4, 0.2, WALL, { pos: [4.375, 1.7, -5] }),
        // エレベーターの まわりは 明るい 石の タイル
        box(3.1, 2.62, 0.02, "#e6dccb", { pos: [4.31, 1.31, -4.892], surf: "tile" }),
        box(1.1, 0.42, 0.02, "#e6dccb", { pos: [DOOR_X + 0.01, 2.41, -4.892], surf: "tile" }),
        // 入口の 側（ガラスの 入口の 左右）
        box(4.5, 3.4, 0.2, WALL, { pos: [-3.75, 1.7, 5] }),
        box(4.5, 3.4, 0.2, WALL, { pos: [3.75, 1.7, 5] }),
        box(3, 0.6, 0.2, WALL, { pos: [0, 3.1, 5] }),
        // 床の 帯（入口から 受付へ）
        box(1.6, 0.012, 8, "#567a78", { pos: [0, 0.006, 0.6] }),
        // 受付の うしろの 板
        block(3.4, 2.6, 0.12, "#4d8a8c", { pos: [-3.2, 0, -2.5], surf: "fabric" }),
        // エレベーターの かご（中）
        box(1.6, 0.05, 1.8, "#cfc8bb", { pos: [DOOR_X, 0.02, -5.95] }),
        box(0.08, 2.4, 1.8, "#c8ccd3", { pos: [DOOR_X - 0.8, 1.2, -5.95] }),
        box(0.08, 2.4, 1.8, "#c8ccd3", { pos: [DOOR_X + 0.8, 1.2, -5.95] }),
        box(1.6, 2.4, 0.08, "#c8ccd3", { pos: [DOOR_X, 1.2, -6.85] }),
        box(1.6, 0.06, 1.8, "#f3f5f8", { pos: [DOOR_X, 2.4, -5.95] }),
        // ソファの 横の 台（上に ランプ）
        block(0.5, 0.5, 0.5, "#c9a77c", { pos: [5.2, 0, 3.4] }),
      ]),
    [low],
  );

  const doorGeo = useMemo(
    () => merge([box(0.546, 2.2, 0.05, LIFT_FACE, { surf: "metal", round: 0 })]),
    [],
  );
  useEffect(() => () => doorGeo.dispose(), [doorGeo]);

  const showReception = useWaiting("reception");
  const showElevator = useWaiting("elevator");

  return (
    <>
      <Lights preset="underground" />
      <color attach="background" args={["#d8f0ff"]} />
      <mesh geometry={geo} material={FLAT} />
      <OfficeDesign room="lobby" />
      <ContactShadow position={[-3.2, -0.56]} size={[4.6, 1.95]} opacity={0.56} />
      <ContactShadow position={[5, 2]} size={[2.1, 3.55]} opacity={0.43} />
      <WallAoStrip position={[0, -4.88]} length={11.8} opacity={0.32} />
      <WalkSurface size={[12, 12]} center={[0, -0.6]} />

      {/* ガラスの 入口 */}
      <mesh position={[0, 1.4, 5]}>
        <boxGeometry args={[3, 2.8, 0.05]} />
        <meshStandardMaterial color="#cfe9f7" transparent depthWrite={false} opacity={0.29} />
      </mesh>

      {/* 受付 */}
      <CanvasPanel
        width={1.6}
        height={0.62}
        position={[-3.2, 2.05, -2.43]}
        fontText={t("office.reception")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#1f5a62";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, t("office.reception"), w / 2, h * 0.66, {
            size: h * 0.42,
            color: "#ffffff",
            align: "center",
          });
          ctx.font = `800 ${h * 0.14}px ${FONT_FAMILY}`;
          ctx.fillStyle = "#ffffff";
          ctx.textAlign = "center";
          ctx.fillText("RECEPTION", w / 2, h * 0.9);
        }}
      />
      <Interactable
        id="reception"
        approach={[-3.2, 0.35]}
        marker={[-3.2, 2.0, -1.5]}
        disabled={!showReception}
      >
        <group position={[-3.2, 0.22, -1.3]}>
          <Suspense fallback={null}>
            <Chibi config={RECEPTIONIST} motion="idle" expression="happy" />
          </Suspense>
        </group>
        <mesh position={[-3.2, 0.9, -0.9]}>
          <boxGeometry args={[2.8, 1.8, 1.4]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      {/* 観葉植物・受付の カウンター・ソファは 日本の 3D 素材（docs/design/12_日本の3D素材.md §6 の 4） */}
      <OfficeGreens at={LOBBY_PLANTS} />
      {/* 受付の カウンター */}
      <JpProp url="office/reception-counter" position={[-3.9, 0, -0.6]} scale={COUNTER_SCALE} />
      <JpProp url="office/reception-counter" position={[-2.5, 0, -0.6]} scale={COUNTER_SCALE} />
      {/* 待つ 所（ソファ・ラグ・低い テーブル・ランプ・植木・かべの 絵） */}
      <Prop url="home/rug" position={[4.55, 0, 2]} rotationY={HALF} />
      <JpProp url="office/sofa" position={[5.45, 0, 2]} rotationY={-HALF} />
      <Prop url="home/coffee-table" position={[4.3, 0, 2]} rotationY={HALF} />
      <Prop url="home/mug" position={[4.3, 0.4, 1.75]} rotationY={0.8} />
      <Prop url="office/paper-stack" position={[4.3, 0.4, 2.25]} rotationY={0.3} />
      <Prop url="home/table-lamp" position={[5.2, 0.5, 3.4]} rotationY={-HALF} />
      {/* 日本の なぜ？（入口の 傘立て・テーブルの 上の 名刺入れ） */}
      <UmbrellaStand position={UMBRELLA_STAND} />
      <WhySpot
        why="kasa-tate"
        position={[UMBRELLA_STAND[0], 0.55, UMBRELLA_STAND[2]]}
        size={[0.45, 1.1, 0.45]}
      />
      <CardHolder position={CARD_HOLDER} rotationY={-HALF} />
      <WhySpot
        why="meishi"
        position={[CARD_HOLDER[0], CARD_HOLDER[1] + 0.03, CARD_HOLDER[2]]}
        size={[0.25, 0.1, 0.25]}
        markerUp={0.2}
      />
      <Many url="home/wall-art" at={LOBBY_ART} />
      <WallPicture
        src="tex/art/lobby-art.webp"
        w={2.6}
        h={1.3}
        position={[5.87, 1.75, -1.7]}
        yaw={-HALF}
      />
      {/* 時計の 模型は 高さ 1.9〜2.2m を 持って いる（y は その 上に 足す 分） */}
      <Prop url="station/wall-clock" position={[-1.02, 0.55, -4.88]} />

      {/* フロアの 案内 */}
      <CanvasPanel
        width={1.3}
        height={0.5}
        position={[-1.02, 1.7, -4.87]}
        fontText={t("office.floorGuide")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#1f5a62";
          ctx.fillRect(0, 0, w, h);
          const guide = t("office.floorGuide");
          // 板の はばに おさまる 大きさ
          const size = Math.min(
            h * 0.34,
            (h * 0.34 * w * 0.88) / measureRuby(ctx, guide, { size: h * 0.34, color: "#ffffff" }),
          );
          drawRuby(ctx, guide, w / 2, h * 0.68, {
            size,
            color: "#ffffff",
            align: "center",
          });
        }}
      />

      {/* エレベーター（手前の 1台が 開く） */}
      <mesh
        geometry={doorGeo}
        material={PLAIN}
        position={[DOOR_X - 0.275 - doorOpen * 0.5, 1.1, -4.93]}
      />
      <mesh
        geometry={doorGeo}
        material={PLAIN}
        position={[DOOR_X + 0.275 + doorOpen * 0.5, 1.1, -4.93]}
      />
      <FloorLamp position={[DOOR_X, 2.45, -4.88]} floor={floor} />
      <FloorLamp position={[4.4, 2.45, -4.88]} floor={1} />
      <Interactable
        id="elevator"
        approach={[DOOR_X, -4.0]}
        marker={[3.3, 1.75, -4.8]}
        disabled={!showElevator}
      >
        <mesh position={[3.3, 1.15, -4.88]}>
          <boxGeometry args={[0.16, 0.3, 0.04]} />
          <meshStandardMaterial color="#9aa1ab" metalness={0.4} roughness={0.4} />
        </mesh>
        <mesh position={[3.3, 1.19, -4.855]}>
          <circleGeometry args={[0.035, 16]} />
          <meshBasicMaterial color={doorOpen > 0.1 ? "#ffb347" : "#f4f4f4"} toneMapped={false} />
        </mesh>
        <mesh position={[3.3, 1.1, -4.8]}>
          <boxGeometry args={[0.6, 0.8, 0.3]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* かごの 中の ボタン（右の かべ） */}
      <CarPanel
        floor={floor}
        lit={lit}
        onPress={(label) => {
          if (usePlay.getState().waitingFor !== "floor:7") return;
          playSfx("click");
          if (label === "7") {
            setLit("7");
            questEvents.emit("floor:7");
          } else {
            questEvents.emit("floor:wrong");
          }
        }}
      />
      <Ready />
    </>
  );
}

/** ドアの 上の 階の ランプ。 */
function FloorLamp({ position, floor }: { position: [number, number, number]; floor: number }) {
  return (
    <CanvasPanel
      width={0.4}
      height={0.18}
      position={position}
      deps={[floor]}
      emissive
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#1b1f27";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#ffb347";
        ctx.font = `800 ${h * 0.72}px ${FONT_FAMILY}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(floor), w / 2, h * 0.55);
      }}
    />
  );
}

/** かごの 中の 操作の 板。上から 6・7 / 4・5 / 2・3 / B1・1。「G」は 無い（日本の 1階が 地面の 階）。 */
const CAR_BUTTONS = [
  ["6", "7"],
  ["4", "5"],
  ["2", "3"],
  ["B1", "1"],
];

export function CarPanel({
  floor,
  lit,
  onPress,
  position = [DOOR_X + 0.75, 1.2, -5.3],
  rotation = [0, -Math.PI / 2, 0],
}: {
  floor: number;
  lit: string | null;
  onPress?: (label: string) => void;
  position?: [number, number, number];
  rotation?: [number, number, number];
}) {
  const W = 0.34;
  const H = 0.7;
  const rowTop = 0.3;
  const rowH = (0.92 - rowTop) / CAR_BUTTONS.length;
  return (
    <CanvasPanel
      width={W}
      height={H}
      position={position}
      rotation={rotation}
      deps={[floor, lit]}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#c9ced6";
        ctx.fillRect(0, 0, w, h);
        // 今の 階
        ctx.fillStyle = "#1b1f27";
        ctx.fillRect(w * 0.2, h * 0.05, w * 0.6, h * 0.16);
        ctx.fillStyle = "#ffb347";
        ctx.font = `800 ${h * 0.12}px ${FONT_FAMILY}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(floor), w / 2, h * 0.135);
        CAR_BUTTONS.forEach((row, r) =>
          row.forEach((label, c) => {
            const cx = w * (c === 0 ? 0.32 : 0.68);
            const cy = h * (rowTop + rowH * (r + 0.5));
            ctx.beginPath();
            ctx.arc(cx, cy, w * 0.13, 0, Math.PI * 2);
            ctx.fillStyle = lit === label ? "#ffb347" : "#f4f5f7";
            ctx.fill();
            ctx.lineWidth = w * 0.015;
            ctx.strokeStyle = "#7d848e";
            ctx.stroke();
            ctx.fillStyle = "#1b1f27";
            ctx.font = `800 ${w * (label.length > 1 ? 0.1 : 0.13)}px ${FONT_FAMILY}`;
            ctx.fillText(label, cx, cy + w * 0.005);
          }),
        );
      }}
      onPick={(x, y) => {
        const w = W * 300;
        const h = H * 300;
        CAR_BUTTONS.forEach((row, r) =>
          row.forEach((label, c) => {
            const cx = w * (c === 0 ? 0.32 : 0.68);
            const cy = h * (rowTop + rowH * (r + 0.5));
            if (Math.hypot(x - cx, y - cy) < w * 0.16) onPress?.(label);
          }),
        );
      }}
    />
  );
}

// ── 7階（入社式の 会場） ─────────────────────────────────

/** 列（前 → 後ろ）。同じ 期生の 人が 多くても 座れるように 5列（40席）。 */
const ROWS = [-2.6, -1.35, -0.1, 1.15, 2.4];
const COLS = [-3.2, -2.4, -1.6, -0.8, 0.8, 1.6, 2.4, 3.2];
/** あいている 席（前の 席・後ろの 席）。 */
const SEAT_FRONT: [number, number] = [0.8, ROWS[0]!];
const SEAT_BACK: [number, number] = [0.8, ROWS[4]!];
const HALL_WALK: Rect[] = [{ minX: -4.6, maxX: 4.6, minZ: -4.0, maxZ: 5.4 }];
const HALL_BLOCKS: Rect[] = ROWS.flatMap((z) => [
  { minX: -3.5, maxX: -0.55, minZ: z - 0.28, maxZ: z + 0.28 },
  { minX: 0.55, maxX: 3.5, minZ: z - 0.28, maxZ: z + 0.28 },
]).concat([
  // 右の かべの 植木の 仕切り
  { minX: 4.4, maxX: 4.6, minZ: -2.9, maxZ: 1.1 },
]);
const HALL_MUGS: Place[] = [
  { p: [-1.9, 0.9, 5.95], r: 0.4 },
  { p: [-2.05, 0.9, 6.06], r: 2.2 },
  { p: [-1.75, 0.9, 6.06], r: 3.6 },
];
const HALL_RACKS: Place[] = [{ p: [-4.4, 0, 5.9] }, { p: [-3.85, 0, 5.9], r: 0.6 }];
/** 観葉植物（前の 台の 上に 2つ、すみに 2つ）。 */
const HALL_PLANTS: GreenAt[] = [
  { p: [-2.1, 0.25, -5.4], kind: "leafy", s: 0.9 },
  { p: [2.1, 0.25, -5.4], kind: "leafy", s: 0.9, r: 1.4 },
  { p: [-4.4, 0, -5.5], kind: "palm" },
  { p: [4.4, 0, -5.5], kind: "palm", r: 2 },
  { p: [4.68, 0, -2.0], r: -HALF, kind: "planter" },
  { p: [4.68, 0, 0.2], r: -HALF, kind: "planter" },
];
const HALL_ART: Place[] = [
  { p: [-0.75, 0.1, 6.27], r: Math.PI },
  { p: [-3.4, 0.1, 6.27], r: Math.PI },
  { p: [4.87, 0.5, -0.9], r: -HALF },
];
/** いすの 向き（モデルは +z が 前。π まわして、座る 面が 前の 台＝-z を 向くように）。 */
const CHAIR_YAW = Math.PI;
/**
 * 会場の いす（キャスターの 無い 会議の いす。日本の 3D 素材を まとめて 描く）。
 * 素材の 座面は 高さ 約0.56m。すわる 人（ちびキャラ）に 合う 前の いすの 座面 0.46m に そろえるため 0.83 倍。
 */
const HALL_CHAIR_SCALE = 0.83;
const HALL_CHAIRS: Place[] = ROWS.flatMap((z) =>
  COLS.map((x) => ({
    p: [x, 0, z] as [number, number, number],
    r: CHAIR_YAW,
    s: HALL_CHAIR_SCALE,
  })),
);
const HENDY_START: [number, number, number] = [2.4, 0, 3.9];
/**
 * 着がえの 鏡（右の かべ。入口の ヘンディさんの 近く）。スーツで 来なかった 人は、ここで スーツに 着がえる
 * （tomy さん 2026-12-15。docs/design/12_1日目の流れ.md §1-1-2）。上に「着がえ」の 札（3D の 中にも 置く）。
 */
const KIGAE_Z = 2.5;
const KIGAE_X = 4.86;
/** 話す 台の マイク（話す 人の 方＝-z へ 首を のばす）。 */
const PODIUM_MIC = mergeAt(podiumMicGeo(), [{ p: [-1.08, 1.2, -4.38], r: Math.PI }]);
const HENDY_FRONT: [number, number, number] = [0, 0.25, -4.7];
/** 社長が 話す 間、ヘンディさんが 立つ 所（台の 右の はし）。 */
const HENDY_ASIDE: [number, number, number] = [1.55, 0.25, -4.6];
/** 社長の 話の あと、社長が 立つ 所（台の 左の はし。マイクの 台の 後ろ）。 */
const MATSUI_ASIDE: [number, number, number] = [-1.75, 0.25, -5.1];

/** 7階の 窓の 外の 空（町は CityView の 絵）。 */
function drawHallSky(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#9ed3f3");
  sky.addColorStop(0.6, "#e6f5fa");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  // もこもこの 雲（下が 平ら）
  ctx.fillStyle = "#ffffff";
  for (const [x, y, s] of [
    [0.09, 0.2, 1],
    [0.3, 0.12, 0.7],
    [0.47, 0.22, 1.1],
    [0.69, 0.1, 0.8],
    [0.9, 0.2, 1],
  ] as const)
    for (const [dx, dy, r] of [
      [-1.1, 0.1, 0.55],
      [-0.35, -0.2, 0.8],
      [0.45, -0.05, 0.7],
      [1.15, 0.15, 0.48],
    ] as const) {
      ctx.beginPath();
      ctx.arc(x * w + dx * h * 0.1 * s, y * h + dy * h * 0.1 * s, r * h * 0.1 * s, 0, Math.PI * 2);
      ctx.fill();
    }
}

export function OfficeHallScene() {
  useSceneLayout({
    anchors: {
      door: { pos: [3.5, 0, 5.2], yaw: Math.PI },
      "seat-front": { pos: [SEAT_FRONT[0], 0, SEAT_FRONT[1] + 0.05], yaw: Math.PI },
      "seat-front-stand": { pos: [0.05, 0, SEAT_FRONT[1]], yaw: Math.PI },
      "seat-back": { pos: [SEAT_BACK[0], 0, SEAT_BACK[1] + 0.05], yaw: Math.PI },
      "seat-back-stand": { pos: [0.05, 0, SEAT_BACK[1]], yaw: Math.PI },
    },
    walk: HALL_WALK,
    blocks: HALL_BLOCKS,
    shots: {
      hendy: { pos: [4.45, 1.3, 2.75], look: [2.7, 0.6, 4.25], fov: 50 },
      stage: { pos: [1.3, 1.75, -0.9], look: [0, 1.0, -4.7], fov: 46 },
      // リスニングの 間: 前の 台の ヘンディさんと 大きな 画面が 上の 55% に 入る（下は カード）
      speech: { pos: [0, 2.0, 0.6], look: [0, 0.3, -5.4], fov: 56 },
      // 授業の 受け方（s16-jugyo）: 前の 画面の 5つの 丸と、前の 台の むらさきの 印が 入る
      screen: { pos: [0.7, 1.85, -0.6], look: [0, 1.95, -6], fov: 52 },
      // 着がえの 鏡（スーツで 来なかった ときに 見せる）
      kigae: { pos: [1.7, 1.65, 3.6], look: [KIGAE_X, 1.15, KIGAE_Z], fov: 50 },
      // 前の かべの 時計（着いた 時間。docs/design/21_行き方を調べる.md）
      "hall-clock": {
        pos: [-1.7, 1.95, -2.4],
        look: [HALL_CLOCK[0], HALL_CLOCK[1], HALL_CLOCK[2]],
        fov: 40,
      },
    },
    camera: { mode: "follow", distance: 4.0, height: 2.7 },
    companionSide: -1,
    bounds: { minX: -4.8, maxX: 4.8, minZ: -5.8, maxZ: 7.5, maxY: 3.6 },
    showPlayer: true,
  });

  const [hendyAt, setHendyAt] = useState<"door" | "front">("door");
  // 社長の 話（fx shacho-front で 社長が 前に 出る。hendy-front で ヘンディさんが 前に もどる）
  const [matsuiAt, setMatsuiAt] = useState<"none" | "front" | "aside">("none");
  useEffect(
    () =>
      onFx((id) => {
        if (id === "hendy-front") {
          setHendyAt("front");
          setMatsuiAt((m) => (m === "front" ? "aside" : m));
        }
        if (id === "shacho-front") {
          setHendyAt("front");
          setMatsuiAt("front");
        }
      }),
    [],
  );
  const matsuiTalking = useListeningStage((s) => s.speaking && s.speaker === "matsui");
  const line = usePlay((s) => s.line);
  // リスニングの 声が 鳴っている 間も「話す 動き」
  const listening = useListeningStage((s) => s.id !== null);
  const listenTalking = useListeningStage((s) => s.speaking && s.speaker === "hendy");
  const hendyTalking = line?.who === "hendy" || listenTalking;
  const shachoTalking = line?.who === "matsui" || matsuiTalking;
  const showHendy = useWaiting("hendy");
  const lightWaiting = useWaiting("jugyo-light");
  // 授業の 受け方と 服の きまりの 場面は、前の 画面を 5つの 丸に する
  const sectionId = usePlay((s) => s.sectionId);
  const jugyo = sectionId === "s16-jugyo" || sectionId === "s17-fukuso";
  const [jugyoDone, setJugyoDone] = useState(0);
  useEffect(
    () =>
      onFx((id) => {
        const m = /^jugyo-([1-5])$/.exec(id);
        if (m) setJugyoDone((n) => Math.max(n, Number(m[1])));
        if (id === "jugyo-end") setJugyoDone(5);
      }),
    [],
  );
  const showSeats = useWaiting("seat-front");
  const kigaeWaiting = useWaiting("kigae");
  // おそく 着いた ときは、すわって いる みんなが こちらを 見る（fx hall-stare・hall-stare-end。docs/design/21_行き方を調べる.md）
  const [stare, setStare] = useState(false);
  useEffect(
    () =>
      onFx((id) => {
        if (id === "hall-stare") setStare(true);
        if (id === "hall-stare-end") setStare(false);
      }),
    [],
  );
  // 前の かべの 時計は、前の 日の 夜に 家を 出る 時間を 決めた ときだけ、着いた 時間を 出す（入社式の 会場の 場面の 間）
  const leaveAt = useGame((s) => s.leaveAt);
  const arrive = usePlay((s) => s.vars.arrive);
  const showClock = Boolean(leaveAt && arrive) && sectionId.startsWith("s15-");
  const low = useSettings((s) => s.quality) === "low";

  const geo = useMemo(
    () =>
      merge([
        // 中央はスクリーンと人に譲り、左右の格子と段鼻だけを暖かく照らす。
        ...[-1, 1].flatMap((side) => [
          ...oakSlats(side * 3.26, -5.964, 1.95, 3.32, low),
          box(0.052, 3.3, 0.074, "#8a6248", { pos: [side * 2.205, 1.65, -5.954] }),
          box(0.02, 3.3, 0.055, "#ffdfa6", { pos: [side * 2.153, 1.65, -5.964] }),
          ...[-3.8, -0.5, 2.8].flatMap((z) => [
            box(2.18, 0.055, 0.42, "#c99a6c", { pos: [side * 2.35, 3.3, z] }),
            box(2.12, 0.025, 0.38, "#fff3db", { pos: [side * 2.35, 3.265, z] }),
          ]),
        ]),
        box(4.25, 1.37, 0.011, "#4d8a8c", { pos: [0, 0.95, -5.985] }),
        box(4.6, 0.184, 0.028, "#a9764c", { pos: [0, 0.109, -3.99] }),
        box(4.59, 0.029, 0.039, "#ffda95", { pos: [0, 0.187, -3.986] }),
        box(0.68, 0.64, 0.025, "#3f7f82", { pos: [-1.3, 0.79, -4.268] }),
        box(0.77, 0.042, 0.52, "#edc896", { pos: [-1.3, 1.18, -4.5] }),
        box(10, 0.1, 13, "#d9cbb4", { pos: [0, -0.05, 0] }),
        box(10, 0.1, 13, "#fffdf7", { pos: [0, 3.4, 0], surf: "ceiling" }),
        box(0.2, 3.4, 13, WALL, { pos: [5, 1.7, 0] }),
        ...wainscot("z", 4.9, -5.9, 6.3, -1, {
          h: 1.0,
          face: "#dfb98d",
          rib: "#cfa273",
          cap: "#b98050",
        }),
        box(10, 3.4, 0.2, WALL, { pos: [0, 1.7, -6.1] }),
        // 左の かべ（窓）
        box(0.2, 0.9, 13, WALL, { pos: [-5, 0.45, 0] }),
        box(0.2, 0.7, 13, WALL, { pos: [-5, 3.05, 0] }),
        ...[-4, -1.5, 1, 3.5].map((z) => box(0.22, 1.8, 0.14, "#fffdf6", { pos: [-5, 1.8, z] })),
        // 窓台（木）と、上の わく
        box(0.36, 0.05, 12.8, "#d3a06c", { pos: [-4.9, 0.92, 0], surf: "wood" }),
        box(0.26, 0.06, 12.8, "#fffdf6", { pos: [-4.95, 2.68, 0] }),
        // 入口の かべ（右の おくに ドア）。会場に 入った 時の カメラは かべの 外に いるので、内がわの 面だけ
        innerWall(7.6, 3.4, WALL, [-1.2, 1.7, 6.3]),
        innerWall(1.2, 3.4, WALL, [4.4, 1.7, 6.3]),
        innerWall(1.2, 1.15, WALL, [3.2, 2.825, 6.3]),
        ...[-1, 1].map((s) => innerWall(0.07, 2.25, "#c08a58", [3.2 + s * 0.6, 1.125, 6.29])),
        innerWall(1.27, 0.07, "#c08a58", [3.2, 2.28, 6.29]),
        // 前の 台
        block(4.6, 0.25, 2.0, "#b8865a", { pos: [0, 0, -5.0] }),
        // 話す 台（ヘンディさんが かくれないように 横に）
        block(0.7, 0.95, 0.45, "#c08a58", { pos: [-1.3, 0.25, -4.5] }),
      ]),
    [low],
  );

  // 同じ 学校・期生の メンバー（ログインして 学校と 期生を えらんでいる とき）。いなければ 名前の 無い 人で うめる
  const [mates, setMates] = useState<Classmate[] | null>(null);
  useEffect(() => {
    let alive = true;
    void fetchClassmates().then((list) => alive && setMates(list));
    return () => {
      alive = false;
    };
  }, []);

  const people = useMemo(() => {
    // 座れる 席（後ろの 列から 前へ）。前の 列は 両はしだけ（前に すわる 人は 少ない）。
    const seats: [number, number][] = [];
    for (const z of [...ROWS].reverse()) {
      for (const x of COLS) {
        const target =
          (x === SEAT_FRONT[0] && z === SEAT_FRONT[1]) ||
          (x === SEAT_BACK[0] && z === SEAT_BACK[1]);
        const sparseFront = z === ROWS[0] && x !== -3.2 && x !== 3.2;
        if (!target && !sparseFront) seats.push([x, z]);
      }
    }
    if (mates && mates.length > 0) {
      return assignSeats(seats, mates).map(({ seat, who }) => ({
        pos: [seat[0], 0, seat[1] + 0.05] as [number, number, number],
        look: classmateLook(who, { keepOutfit: true }),
        name: who.name,
      }));
    }
    if (mates === null) return [];
    // 名前の 無い 人（ログインしていない・同じ 期生の 人が いない とき）。前の 4列だけ。
    // 服は 自由に 選べるので、スーツの 人が 多いが、私服や 着ぐるみの 人も 少し いる（tomy さん 2026-12-11）
    return seats
      .filter(([, z]) => z !== ROWS[4])
      .map(([x, z], i) => ({
        pos: [x, 0, z + 0.05] as [number, number, number],
        look: anonymousLook(i),
        name: "",
      }));
  }, [mates]);

  return (
    <>
      <Lights preset="underground" />
      <color attach="background" args={["#dcf2ff"]} />
      <mesh geometry={geo} material={FLAT} />
      <OfficeDesign room="hall" />
      <WallAoStrip position={[0, -4]} length={4.6} depth={0.48} />
      {!low &&
        [-3, -0.5, 2].map((z) => (
          <SunbeamPatch
            key={z}
            position={[-3.04, z]}
            size={[3.5, 2]}
            opacity={0.19}
            rotationY={0.1}
          />
        ))}
      {[-1, 1].map((side) => (
        <ContactShadow key={side} position={[side * 2, 0]} size={[4.6, 8]} opacity={0.33} />
      ))}
      <WalkSurface size={[10, 12]} center={[0, 0.6]} />

      {/* 窓の 大きさと 位置は そのまま。「軽い」は 元の 空色の 板。 */}
      <group position={[-5.15, 1.8, 0]} rotation={[0, Math.PI / 2, 0]}>
        {low ? (
          <mesh>
            <planeGeometry args={[13, 1.8]} />
            <meshBasicMaterial color="#cfe9f8" />
          </mesh>
        ) : (
          <CanvasPanel width={13} height={1.8} ppm={60} emissive draw={drawHallSky} />
        )}
      </group>
      <CityView x={-5.12} w={13} top={2.7} bottom={0.9} />

      {/* 前の 画面（リスニングの 間は、いま 読んでいる 文を 虫食いで 出す。授業の 受け方の 間は 5つの 丸） */}
      {listening ? (
        <ListeningBoard3D width={4.2} height={1.5} position={[0, 2.35, -5.98]} />
      ) : jugyo ? (
        <JugyoBoard done={jugyoDone} />
      ) : (
        <CanvasPanel
          width={4.2}
          height={1.5}
          position={[0, 2.35, -5.98]}
          fontText={t("office.ceremony") + t("office.welcome")}
          draw={(ctx, w, h) => {
            const g = ctx.createLinearGradient(0, 0, w, h);
            g.addColorStop(0, "#173a50");
            g.addColorStop(1, "#146d70");
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, w, h);
            drawRuby(ctx, t("office.ceremony"), w / 2, h * 0.58, {
              size: h * 0.36,
              color: "#ffffff",
              align: "center",
            });
            drawRuby(ctx, t("office.welcome"), w / 2, h * 0.88, {
              size: h * 0.13,
              color: "#ffffff",
              align: "center",
            });
          }}
        />
      )}
      {/* 天井の プロジェクター（前の 画面に うつす）と、話す 台の ノートパソコン・マイク */}
      <Projector position={[0, 2.95, -1.2]} ceiling={3.35} />
      <Prop url="home/laptop" position={[-1.38, 1.2, -4.52]} rotationY={Math.PI} />
      <mesh geometry={PODIUM_MIC} material={FLAT} />
      <OfficeGreens at={HALL_PLANTS} />

      {/* 後ろの かべ: お茶の 台（コーヒーの 機械）・ソファ・コートかけ。右の かべ: 植木の 仕切りと 時計 */}
      <Prop url="office/tea-counter" position={[-2.4, 0, 6.0]} rotationY={Math.PI} />
      <Prop url="office/coffee-machine" position={[-2.9, 0.9, 6.02]} rotationY={Math.PI} />
      <Many url="home/mug" at={HALL_MUGS} />
      <JpProp url="office/bin" position={[-1.35, 0, 6.05]} />
      <JpProp url="office/sofa" position={[0.6, 0, 5.85]} rotationY={Math.PI} />
      <JpMany url="office/coat-rack" at={HALL_RACKS} />
      <Many url="home/wall-art" at={HALL_ART} />
      <WallPicture
        src="ui/bg-area-aoba.webp"
        w={1.5}
        h={0.84}
        position={[4.86, 1.72, 4.9]}
        yaw={-HALF}
      />
      <Prop url="station/wall-clock" position={[4.87, 0.4, -3.6]} rotationY={-HALF} />
      {showClock && arrive && <HallClock time={arrive} />}

      {/* いす（キャスターの 無い いす。tomy さん 2026-11-23）と、すわっている 人 */}
      <JpMany url="office/meeting-chair" at={HALL_CHAIRS} />
      <Suspense fallback={null}>
        {people.map((p, i) => (
          <group key={i} position={p.pos}>
            <TurnToCamera at={p.pos} stare={stare}>
              {listening ? (
                // リスニングの 間は、まわりの 人も 聞こえた 言葉を メモする
                <Chibi
                  config={p.look}
                  motion="writing"
                  seated
                  holding="notebook"
                  phase={i * 0.37}
                />
              ) : (
                <Chibi
                  config={p.look}
                  motion="sitting"
                  phase={i * 0.37}
                  expression={stare ? "surprised" : "normal"}
                />
              )}
            </TurnToCamera>
            {stare && <Exclaim y={1.25} />}
            {p.name && <NameTag name={p.name} />}
          </group>
        ))}
      </Suspense>

      {/* あいている 席 */}
      <Interactable
        id="seat-front"
        approach={[0.05, SEAT_FRONT[1]]}
        marker={[SEAT_FRONT[0], 1.25, SEAT_FRONT[1]]}
        disabled={!showSeats}
      >
        <mesh position={[SEAT_FRONT[0], 0.5, SEAT_FRONT[1]]}>
          <boxGeometry args={[0.6, 1.0, 0.6]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <Interactable
        id="seat-back"
        approach={[0.05, SEAT_BACK[1]]}
        marker={[SEAT_BACK[0], 1.25, SEAT_BACK[1]]}
        disabled={!showSeats}
      >
        <mesh position={[SEAT_BACK[0], 0.5, SEAT_BACK[1]]}>
          <boxGeometry args={[0.6, 1.0, 0.6]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* 授業の 受け方（s16-jugyo）: 水色の 丸・オレンジの ことばの 印・むらさきの「なぜ？」 */}
      {jugyo && (
        <>
          <Interactable
            id="jugyo-light"
            marker={[JUGYO_X[0]!, JUGYO_Y + 0.42, -5.9]}
            disabled={!lightWaiting}
          >
            <mesh position={[JUGYO_X[0]!, JUGYO_Y, -5.9]}>
              <boxGeometry args={[0.6, 0.6, 0.1]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          </Interactable>
          <WordSpot word="nyushashiki" position={[0, JUGYO_TITLE_Y, -5.9]} size={[1.0, 0.34]} />
        </>
      )}
      <WhySpot why="nyushashiki-suit" position={[1.75, 0.95, -4.55]} size={[0.4, 0.4, 0.4]} />

      {/* 着がえの 鏡と「着がえ」の 札（スーツに 着がえる のを 待つ 間だけ 押せる） */}
      <KigaeMirror />
      <Interactable
        id="kigae"
        approach={[4.05, KIGAE_Z]}
        marker={[KIGAE_X - 0.15, 2.45, KIGAE_Z]}
        disabled={!kigaeWaiting}
      >
        <mesh position={[KIGAE_X - 0.2, 1.0, KIGAE_Z]}>
          <boxGeometry args={[0.4, 2.0, 0.9]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* ヘンディさん */}
      <Interactable
        id="hendy"
        approach={[3.0, 4.6]}
        marker={[HENDY_START[0], 1.75, HENDY_START[2]]}
        disabled={!showHendy}
      >
        <group
          position={
            hendyAt === "door" ? HENDY_START : matsuiAt === "front" ? HENDY_ASIDE : HENDY_FRONT
          }
          rotation={[0, hendyAt === "door" ? 0.7 : matsuiAt === "front" ? -0.35 : 0, 0]}
        >
          <Suspense fallback={null}>
            <Chibi config={HENDY} motion={hendyTalking ? "talking" : "idle"} expression="happy" />
          </Suspense>
          <mesh position={[0, 0.6, 0]}>
            <boxGeometry args={[0.7, 1.3, 0.6]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      </Interactable>
      {/* 松井社長（社長の 話の 間だけ 前に 立つ） */}
      {matsuiAt !== "none" && (
        <group
          position={matsuiAt === "front" ? HENDY_FRONT : MATSUI_ASIDE}
          rotation={[0, matsuiAt === "front" ? 0 : 0.3, 0]}
        >
          <Suspense fallback={null}>
            <Chibi config={MATSUI} motion={shachoTalking ? "talking" : "idle"} expression="happy" />
          </Suspense>
        </group>
      )}
      <Ready />
    </>
  );
}

/** 前の かべの 時計の 位置（左の 窓の 近く。木の 格子より 手前に 出す）。 */
const HALL_CLOCK: [number, number, number] = [-3.4, 2.55, -5.86];

/**
 * 前の かべの 時計（数字の 時計。着いた 時間。docs/design/21_行き方を調べる.md）。
 * こい 紺の 地に 白い 数字（字は 数字だけ）。進むのに 要る「何時に 着いたか」を 3D の 中にも 出す（必ず守るルール10）。
 */
function HallClock({ time }: { time: string }) {
  return (
    <group position={HALL_CLOCK}>
      <mesh position={[0, 0, -0.01]}>
        <boxGeometry args={[1.08, 0.5, 0.03]} />
        <meshStandardMaterial color="#c9b79a" />
      </mesh>
      <CanvasPanel
        width={1.0}
        height={0.42}
        ppm={260}
        position={[0, 0, 0.01]}
        emissive
        deps={[time]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#1d2b44";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#ffffff";
          ctx.font = `900 ${h * 0.72}px ${FONT_FAMILY}`;
          ctx.textAlign = "center";
          ctx.fillText(time, w / 2, h * 0.78);
        }}
      />
    </group>
  );
}

/** すわって いる 人の 向き（ふだんは 前。stare の 間は カメラの 方を 向く）。 */
function TurnToCamera({
  at,
  stare,
  children,
}: {
  at: [number, number, number];
  stare: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<THREE.Group>(null);
  useFrame((s, dt) => {
    const g = ref.current;
    if (!g) return;
    const want = stare
      ? Math.atan2(s.camera.position.x - at[0], s.camera.position.z - at[2])
      : Math.PI;
    let diff = want - g.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    g.rotation.y += diff * Math.min(1, dt * 6);
  });
  return (
    <group ref={ref} rotation={[0, Math.PI, 0]}>
      {children}
    </group>
  );
}

/** 着がえの 鏡（木の わくの 立ち鏡）と、上の「着がえ」の 札。 */
function KigaeMirror() {
  const frame = useMemo(
    () =>
      merge([
        box(0.08, 1.8, 0.8, "#b8865a", { pos: [KIGAE_X, 0.95, KIGAE_Z] }),
        box(0.3, 0.06, 0.9, "#8c5d3b", { pos: [KIGAE_X - 0.1, 0.03, KIGAE_Z] }),
      ]),
    [],
  );
  const label = t("office.kigae");
  return (
    <>
      <mesh geometry={frame} material={FLAT} />
      {/* 鏡の 面（うつりこみは 描かず、明るい 水色と 光の すじで 鏡に 見せる。軽さの ため） */}
      <CanvasPanel
        width={0.66}
        height={1.62}
        position={[KIGAE_X - 0.045, 0.98, KIGAE_Z]}
        rotation={[0, -HALF, 0]}
        draw={(ctx, w, h) => {
          const g = ctx.createLinearGradient(0, 0, w, h);
          g.addColorStop(0, "#f4fbff");
          g.addColorStop(0.5, "#cfe6f5");
          g.addColorStop(1, "#e9f5fc");
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "rgba(255,255,255,0.75)";
          ctx.beginPath();
          ctx.moveTo(w * 0.15, h * 0.32);
          ctx.lineTo(w * 0.55, h * 0.12);
          ctx.lineTo(w * 0.62, h * 0.17);
          ctx.lineTo(w * 0.22, h * 0.37);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(w * 0.3, h * 0.45);
          ctx.lineTo(w * 0.8, h * 0.2);
          ctx.lineTo(w * 0.84, h * 0.23);
          ctx.lineTo(w * 0.34, h * 0.48);
          ctx.fill();
        }}
      />
      {/* 「👔 着がえ」の 札（濃い 色の 板に 白い 字。ふりがなも 白） */}
      <CanvasPanel
        width={0.9}
        height={0.34}
        position={[KIGAE_X - 0.02, 2.12, KIGAE_Z]}
        rotation={[0, -HALF, 0]}
        fontText={label}
        transparent
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#2f5fb0";
          ctx.beginPath();
          ctx.roundRect(0, 0, w, h, h * 0.2);
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.font = `800 ${h * 0.46}px ${FONT_FAMILY}`;
          ctx.fillText("👔", w * 0.2, h * 0.58);
          drawRuby(ctx, label, w * 0.6, h * 0.8, {
            size: h * 0.42,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
    </>
  );
}

/**
 * 名前の 無い 人の 見た目（スーツが 多い。5人に 1人くらい 私服、1人は 着ぐるみ、1人は アロハ）。
 * 変な服を 着て 来るのは 名前の 無い 人だけ（docs/design/12_1日目の流れ.md §1-1-1）。
 */
function anonymousLook(i: number): AvatarConfig {
  if (i === 9)
    return {
      ...npcLook(i + 3, "casual", { rookie: true }),
      outfit: "kigurumi",
      kigurumi: "shiba",
      bag: false,
    };
  if (i === 4)
    return {
      ...npcLook(i + 3, "casual", { rookie: true }),
      outfit: "aloha",
      coat: "#2f6fb5",
      pants: "#c9b79c",
      shoeType: "sandal",
      bag: false,
      bagStyle: "none",
    };
  return { ...npcLook(i + 3, i % 5 === 2 ? "casual" : "suit", { rookie: true }), bag: false };
}

// ── 授業の 受け方の 画面（s16-jugyo。docs/design/12_1日目の流れ.md §1-3） ──

const JUGYO_W = 4.2;
const JUGYO_H = 1.5;
const JUGYO_TOP = 2.35 + JUGYO_H / 2;
/** 丸の たての 位置（画面の 上から 64%）と、横の 位置（5つ）。 */
const JUGYO_Y = JUGYO_TOP - JUGYO_H * 0.64;
const JUGYO_X = [0, 1, 2, 3, 4].map((i) => ((i + 0.5) / 5 - 0.5) * JUGYO_W);
/** 「入社式」の 字の たての 位置（画面の 上から 20%）。 */
const JUGYO_TITLE_Y = JUGYO_TOP - JUGYO_H * 0.2;
/** 5つの 丸の 色と 絵（水色＝進む・オレンジ＝ことば・こはく色＝ヒント・止まる・むらさき＝なぜ？。§7-1 の 色の 決まり）。 */
const JUGYO_MARKS: { color: string; icon: string }[] = [
  { color: "#38b6e8", icon: "👆" },
  { color: "#f08a24", icon: "📖" },
  { color: "#c47a14", icon: "💡" },
  { color: "#4f9d69", icon: "✋" },
  { color: "#9b5fc0", icon: "?" },
];

/** 前の 画面: 上に「入社式」、下に 5つの 丸。できた 丸は 色が 付いて ✓ が 出る。全部 そろうと 拍手の 絵。 */
function JugyoBoard({ done }: { done: number }) {
  const title = t("office.ceremony");
  return (
    <CanvasPanel
      width={JUGYO_W}
      height={JUGYO_H}
      position={[0, 2.35, -5.98]}
      fontText={title}
      deps={[done]}
      draw={(ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, "#173a50");
        g.addColorStop(1, "#146d70");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
        drawRuby(ctx, title, w / 2, h * 0.27, {
          size: h * 0.16,
          color: "#ffffff",
          align: "center",
        });
        const r = h * 0.17;
        JUGYO_MARKS.forEach((m, i) => {
          const x = ((i + 0.5) / 5) * w;
          const y = h * 0.64;
          const on = i < done;
          const next = i === done;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fillStyle = on ? m.color : "rgba(255,255,255,0.18)";
          ctx.fill();
          ctx.lineWidth = next ? r * 0.16 : r * 0.08;
          ctx.strokeStyle = next ? "#ffffff" : on ? "#ffffff" : m.color;
          ctx.stroke();
          ctx.fillStyle = "#ffffff";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.font = `800 ${r * 0.95}px ${FONT_FAMILY}`;
          ctx.fillText(m.icon, x, y + r * 0.04);
          if (on) {
            ctx.font = `800 ${r * 0.6}px ${FONT_FAMILY}`;
            ctx.fillText("✓", x + r * 0.78, y - r * 0.78);
          }
        });
        if (done >= 5) {
          ctx.font = `800 ${h * 0.14}px ${FONT_FAMILY}`;
          ctx.textAlign = "right";
          ctx.fillText("👏👏👏", w * 0.97, h * 0.16);
        }
      }}
    />
  );
}

/** 席の メンバーの 名前（頭の 上。いつも こちらを 向く）。名前は カタカナ（ふりがなは 要らない）。 */
export function NameTag({ name }: { name: string }) {
  return (
    <Billboard position={[0, 1.38, 0]}>
      <CanvasPanel
        width={0.62}
        height={0.17}
        fontText={name}
        transparent
        draw={(ctx, w, h) => {
          ctx.font = `800 ${h * 0.56}px ${FONT_FAMILY}`;
          const tw = Math.min(w * 0.96, ctx.measureText(name).width + h * 0.7);
          ctx.fillStyle = "rgba(12, 30, 70, 0.78)";
          ctx.beginPath();
          ctx.roundRect((w - tw) / 2, h * 0.08, tw, h * 0.84, h * 0.42);
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(name, w / 2, h * 0.53, w * 0.9);
        }}
      />
    </Billboard>
  );
}
