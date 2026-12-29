import { OfficeGreens, type GreenAt } from "@/factory/office-greens";
import { LifeFinish } from "./LifeFinish";
import { useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import charactersJson from "@content/characters.json";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { SERVED, ServedFood } from "@/factory/jp-food";
import { JpMany, JpProp } from "@/factory/jp-props";
import { ArtQuads, type ArtItem } from "@/factory/art";
import { block, box, cyl, FLAT, merge, paint } from "@/factory/kit";
import { Many, Prop } from "@/factory/props";
import { drawRuby, FONT_FAMILY } from "@/factory/text-canvas";
import { ContactShadow, SunbeamPatch, WallAoStrip, WoodFloor } from "@/factory/wood-texture";
import { foodById, menuFoods } from "@/lib/foods";
import { DEFAULT_AVATAR, useSettings, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { DiningLights, ShopLight } from "@/stages/life/ShopLight";
import { DINING_CHOCHIN, DINING_LIGHT } from "@/stages/life/shop-light-plans";
import { RestaurantBoard } from "@/stages/life/RestaurantBoard";
import { usePlay } from "@/stages/play-store";
import { Chibi } from "@/three/Chibi";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";

/**
 * さくら食堂（docs/design/08_ランチと飲み会.md §2）。2人がけの テーブル・かべの メニューの 札・出口の 近くの レジ。
 * 席: ヘンディさん（左）と 自分（右）が 向かい合う。店員は 入口の 近くに 立ち、fx: waiter-come で テーブルの 横へ 来る。
 * 進むのに 要る 物（メニュー・料理・レジ）は 3D の 中に 置く（VR でも 困らない。必ず守るルール10）。
 * 店の 飾りの 一部（のれん・いす・おくの カウンター）と、3D の 料理が ある 料理（からあげ・とんかつ・焼き魚の 定食・
 * 天ぷらうどん・月見うどん）は、日本の 3D 素材（docs/design/12_日本の3D素材.md §10）。ほかの 料理は 絵の 板で 出す。
 */

const LOOKS = charactersJson.characters as unknown as { id: string; look: AvatarConfig }[];
const HENDY = { ...DEFAULT_AVATAR, ...LOOKS.find((c) => c.id === "hendy")!.look, bag: false };
/** 店員（名前の 無い 人）。白い シャツと こん色の エプロンの 色。 */
const WAITER: AvatarConfig = {
  ...DEFAULT_AVATAR,
  outfit: "casual",
  figure: "f",
  hair: "#2b2019",
  hairStyle: "lowbuns",
  height: 160,
  eyes: "softCat",
  suit: "#2f4a6b",
  shirt: "#ffffff",
  tie: "#2f4a6b",
  pants: "#2c2f36",
  bag: false,
  casualStyle: "apron",
  coat: "#2f4a6b",
  coat2: "#ffffff",
  bagStyle: "none",
} as AvatarConfig;

const TABLE: Rect = { minX: -0.5, maxX: 0.5, minZ: -1.1, maxZ: -0.1 };
const TABLE_Z = -0.6;

// 台の高さはそのままに、木地・漆の縁・接地影を同じメッシュにまとめる。
function tray(x: number, y: number, z: number) {
  return [
    block(0.355, 0.003, 0.455, "#925431", { pos: [x, y + 0.001, z] }),
    block(0.34, 0.016, 0.44, "#593229", { pos: [x, y + 0.004, z] }),
    block(0.318, 0.003, 0.418, "#94603f", { pos: [x, y + 0.0171, z] }),
    ...[-1, 1].flatMap((d) => [
      block(0.009, 0.01, 0.438, "#482721", { pos: [x + d * 0.165, y + 0.02, z] }),
      block(0.321, 0.01, 0.009, "#482721", { pos: [x, y + 0.02, z + d * 0.214] }),
    ]),
  ];
}
function MyTray() {
  const geo = useMemo(() => merge(tray(0, 0, 0)), []);
  return <mesh geometry={geo} material={FLAT} raycast={() => null} />;
}

/** 水の グラス（丸い 筒。中に 水の 面と、ふちの 光）。 */
function waterGlass(x: number, y: number, z: number): THREE.BufferGeometry[] {
  const at = (dy: number): V3 => [x, y + dy, z];
  return [
    cyl(0.036, 0.085, "#bfe6f7", { pos: at(0.0425) }, 14),
    cyl(0.038, 0.03, "#e9f7fd", { pos: at(0.1) }, 14),
    cyl(0.033, 0.002, "#a6d9ef", { pos: at(0.116) }, 14),
    box(0.006, 0.07, 0.004, "#ffffff", { pos: [x - 0.02, y + 0.055, z + 0.032] }),
    block(0.022, 0.016, 0.022, "#ffffff", { pos: [x + 0.01, y + 0.112, z], rot: [0, 0.5, 0] }),
  ];
}
/** しょうゆ さし（丸い 体に 赤い ふた）。 */
function soyBottle(x: number, y: number, z: number): THREE.BufferGeometry[] {
  return [
    cyl(0.032, 0.05, "#6b3a22", { pos: [x, y + 0.027, z] }, 14),
    cyl(0.026, 0.022, "#d9ecf2", { pos: [x, y + 0.062, z] }, 14),
    cyl(0.02, 0.022, "#d9463a", { pos: [x, y + 0.083, z] }, 12),
    cyl(0.006, 0.026, "#d9463a", { pos: [x + 0.02, y + 0.088, z], rot: [0, 0, -1.1] }, 6),
  ];
}
/** おくの 台所の 物（カウンターの 上。前に おいて ある 物の うしろ）。 */
function kitchenThings(): THREE.BufferGeometry[] {
  const y = 0.95;
  const z = -3.3;
  return [
    // 重ねた 皿と 汁わん
    ...Array.from({ length: 6 }, (_, i) =>
      cyl(
        0.11,
        0.012,
        i % 2 ? "#fffaf0" : "#cfe3ee",
        { pos: [-1.66, y + 0.008 + i * 0.016, z] },
        16,
      ),
    ),
    ...[0, 1, 2].map((i) =>
      cyl(0.06 + i * 0.004, 0.034, "#c04a3a", { pos: [-0.86, y + 0.02 + i * 0.036, z] }, 14),
    ),
    ...[0, 1].map((i) =>
      cyl(0.06 + i * 0.004, 0.034, "#3f3a44", { pos: [-0.7, y + 0.02 + i * 0.036, z] }, 14),
    ),
    // 赤い なべ（ふたと 取っ手）
    cyl(0.13, 0.13, "#d9563f", { pos: [0.62, y + 0.066, z] }, 18),
    cyl(0.135, 0.016, "#f0a08a", { pos: [0.62, y + 0.138, z] }, 18),
    cyl(0.02, 0.03, "#fff3dc", { pos: [0.62, y + 0.16, z] }, 10),
    ...[-1, 1].map((s) => box(0.05, 0.02, 0.05, "#fff3dc", { pos: [0.62 + s * 0.15, y + 0.1, z] })),
  ];
}
/** 赤い ちょうちん（紙の 横の すじ・黒い 口・ひも）。 */
function chochin(x: number, y: number, z: number, low: boolean): THREE.BufferGeometry[] {
  return [
    paint(new THREE.SphereGeometry(0.13, low ? 10 : 14, low ? 7 : 10), "#ee5a45")
      .scale(1, 1.16, 1)
      .translate(x, y, z),
    ...(low ? [0] : [-0.075, 0, 0.075]).map((dy) =>
      cyl(Math.sqrt(1 - (dy / 0.151) ** 2) * 0.1325, 0.006, "#c93f31", { pos: [x, y + dy, z] }, 12),
    ),
    ...[-0.15, 0.15].map((dy) => cyl(0.062, 0.03, "#4a3230", { pos: [x, y + dy, z] }, 10)),
    box(0.008, 0.2, 0.008, "#5b4030", { pos: [x, y + 0.26, z], round: 0 }),
  ];
}
/** 湯気は通常画質の温かい汁物だけ。高さを抑え、顔と選択肢には重ねない。 */
function Steam({ setMeal }: { setMeal: boolean }) {
  const group = useRef<THREE.Group>(null);
  const path = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0.006, 0.033, 0.01),
        new THREE.Vector3(-0.004, 0.068, -0.005),
        new THREE.Vector3(0, 0.105, 0.008),
      ]),
    [],
  );
  useFrame(({ clock }) => {
    if (group.current) group.current.rotation.y = Math.sin(clock.elapsedTime * 1.4) * 0.66;
  });
  return (
    <group ref={group} position={setMeal ? [0.1, 0.076, -0.065] : [0, 0.083, 0]}>
      {[-1, 1].map((d) => (
        <mesh
          key={d}
          position={[0, 0, d * 0.017]}
          scale={[1, d === 1 ? 0.85 : 1, 1]}
          raycast={() => null}
        >
          <tubeGeometry args={[path, 9, 0.0035, 4, false]} />
          <meshBasicMaterial transparent opacity={0.29} color="#fffcdf" depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}
/** 左の かべの 窓の 外の 町。 */
const WINDOW: ArtItem[] = [
  { at: [-3.94, 1.85, -1.3], size: [1.82, 1], yaw: Math.PI / 2, crop: [0, 0.12, 1, 0.92] },
];
const HENDY_SEAT = { pos: [-1.0, 0, TABLE_Z] as V3, yaw: Math.PI / 2 };
const MY_SEAT = { pos: [1.0, 0, TABLE_Z] as V3, yaw: -Math.PI / 2 };
// 入口から 入って すぐ 前に 立つ（自分の 頭に かくれない ように、少し 右の おく）。
// テーブルでは、ネクマックスと 重ならない おくの 側に 立つ
const WAITER_DOOR: V3 = [2.9, 0, 0.1];
const WAITER_TABLE: V3 = [0, 0, -1.75];
const REGISTER: V3 = [-2.9, 0, 2.5];
/** おくの かべの はり紙（メニューの 札の 右）。押すと ことばの カードが 出る（word = content/words.json の id）。 */
const NOTICE_X = 2.36;
const NOTICE_W = 1.0;
const NOTICES = [
  { key: "food.noticeOsusume", word: "osusume", y: 1.75, bg: "#b8462f" },
  { key: "food.noticeWater", word: "muryo", y: 1.35, bg: "#2f4a6b" },
] as const;

const WALK: Rect[] = [{ minX: -3.7, maxX: 3.7, minZ: -3.2, maxZ: 3.2 }];
const BLOCKS: Rect[] = [
  TABLE,
  { minX: -1.25, maxX: -0.75, minZ: -0.85, maxZ: -0.35 },
  { minX: 0.75, maxX: 1.25, minZ: -0.85, maxZ: -0.35 },
  // レジの 台
  { minX: -3.95, maxX: -1.85, minZ: 2.1, maxZ: 2.95 },
  // 左の かべの 長いすの 席（2つ）
  { minX: -4, maxX: -1.9, minZ: -3.4, maxZ: 0.75 },
  // おくの カウンター
  { minX: -1.9, maxX: 2.05, minZ: -3.5, maxZ: -2.65 },
  // 右の おくの テーブル
  { minX: 1.9, maxX: 3.9, minZ: -2.75, maxZ: -1.75 },
];
/** 天井から 下げる 明かりの 場所（テーブルの 上）。 */
const LAMPS: [number, number][] = [
  [0, TABLE_Z],
  [-2.95, -2.3],
  [-2.95, -0.3],
  [2.9, -2.25],
];

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

/** 植木（おくの すみ・入口の 両がわ）。 */
const GREENS: GreenAt[] = [
  { p: [3.62, 0, -3.05], s: 1.05, kind: "leafy" },
  { p: [3.6, 0, 3], s: 0.8, kind: "palm" },
  { p: [0.9, 0, 3.1], s: 0.7, kind: "leafy" },
];

export function RestaurantScene() {
  const low = useSettings((s) => s.quality) === "low";
  const steam =
    !low &&
    typeof window !== "undefined" &&
    !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  useSceneLayout({
    anchors: {
      // 入口から 少し 入った 所から 始める（入口の すぐ 前だと、カメラが 手前の かべに 当たって
      // 上から 見下ろす 形に なる。居酒屋・サンプルの 店・コンビニと 同じ 直し方）
      door: { pos: [2.3, 0, 1.2], yaw: Math.PI },
      "my-seat": { pos: MY_SEAT.pos, yaw: MY_SEAT.yaw },
      "my-seat-stand": { pos: [1.7, 0, TABLE_Z], yaw: -Math.PI / 2 },
    },
    walk: WALK,
    blocks: BLOCKS,
    shots: {
      // 学生は 店員の 手前に 立つので、ななめ 横から 見る（自分の 頭が 店員の 顔を かくさないように）
      waiter: { pos: [0.9, 1.6, 1.5], look: [2.75, 1.0, 0.4], fov: 50 },
      hendy: { pos: [0.9, 1.3, 0.4], look: [-1.0, 0.8, TABLE_Z], fov: 50 },
      "talk-view": { pos: [0.6, 1.7, 2.2], look: [-0.4, 0.9, -0.8], fov: 55 },
    },
    camera: { mode: "follow", distance: 3.6, height: 2.4 },
    bounds: { minX: -3.85, maxX: 3.85, minZ: -3.3, maxZ: 3.35, maxY: 2.85 },
    showPlayer: true,
  });

  const line = usePlay((s) => s.line);
  const foodId = usePlay((s) => s.vars.foodid);
  const food = foodId ? foodById(foodId) : undefined;
  const dish = food ? SERVED[food.id] : undefined;

  // 店員: 入口の 近く → fx: waiter-come で テーブルの 横へ。料理: fx: food-on-table で テーブルに 出る
  const [atTable, setAtTable] = useState(() => usePlay.getState().sectionId !== "s01-enter");
  const [served, setServed] = useState(() => usePlay.getState().sectionId === "s04-pay");
  // 注文が すんだら メニューを 片づける（料理の じゃまに ならない ように）
  const menuGone = usePlay((s) => s.sectionId === "s03-eat" || s.sectionId === "s04-pay");
  useEffect(
    () =>
      onFx((id) => {
        if (id === "waiter-come") setAtTable(true);
        if (id === "food-on-table") setServed(true);
      }),
    [],
  );

  const showWaiter = useWaiting("waiter");
  const showSeat = useWaiting("my-seat");
  const showMenu = useWaiting("menu");
  const showRegister = useWaiting("register");
  const names = useMemo(() => menuFoods("basic").map((f) => f.name), []);

  const geo = useMemo(
    () =>
      merge([
        // 床の下地（表面は WoodFloor のハニーオーク木目フローリング）・天井・かべ
        box(8, 0.1, 7, "#daa962", { pos: [0, -0.052, 0] }),
        box(8, 0.1, 7, "#fff9ea", { pos: [0, 3.0, 0] }),
        box(8, 3.0, 0.2, "#fdf1e0", { pos: [0, 1.5, -3.6] }),
        box(0.2, 3.0, 7, "#fdf1e0", { pos: [4.1, 1.5, 0] }),
        box(0.2, 3.0, 7, "#fdf1e0", { pos: [-4.1, 1.5, 0] }),
        box(8, 3.0, 0.2, "#fdf1e0", { pos: [0, 1.5, 3.6] }),
        // かべの 下の さわやかな セージミント腰壁と 細い 縁取り
        box(8, 0.9, 0.05, "#b9dcba", { pos: [0, 0.45, -3.47] }),
        box(8, 0.9, 0.05, "#b9dcba", { pos: [0, 0.45, 3.47] }),
        box(0.05, 0.9, 7, "#b9dcba", { pos: [3.97, 0.45, 0] }),
        box(0.05, 0.9, 7, "#b9dcba", { pos: [-3.97, 0.45, 0] }),
        box(8, 0.06, 0.07, "#9cc9a0", { pos: [0, 0.93, -3.46] }),
        box(8, 0.06, 0.07, "#9cc9a0", { pos: [0, 0.93, 3.46] }),
        box(0.07, 0.06, 7, "#9cc9a0", { pos: [3.96, 0.93, 0] }),
        box(0.07, 0.06, 7, "#9cc9a0", { pos: [-3.96, 0.93, 0] }),
        // 天井の 木の はり（3本）
        ...[-2.2, 0, 2.2].map((z) => box(8, 0.16, 0.18, "#c08a56", { pos: [0, 2.87, z] })),
        // 左の かべの 窓枠（ガラスの 所は 外の 町の 絵）
        box(0.06, 0.07, 1.94, "#c08a56", { pos: [-3.96, 2.38, -1.3] }),
        box(0.06, 0.07, 1.94, "#c08a56", { pos: [-3.96, 1.32, -1.3] }),
        ...[-2.24, -1.3, -0.36].map((z) =>
          box(0.06, 1.0, 0.06, "#c08a56", { pos: [-3.96, 1.85, z] }),
        ),
        // 2人がけの テーブル（あたたかい 木の 天板と 4本の 足）
        block(1.0, 0.06, 1.0, "#d8954c", { pos: [0, 0.68, TABLE_Z] }),
        ...[-0.42, 0.42].flatMap((x) =>
          [-0.42, 0.42].map((z) =>
            block(0.07, 0.68, 0.07, "#c08a56", { pos: [x, 0, TABLE_Z + z] }),
          ),
        ),
        // お水（2つ）と おしぼり（2つ）
        ...waterGlass(-0.3, 0.74, TABLE_Z + 0.34),
        ...waterGlass(0.3, 0.74, TABLE_Z + 0.34),
        ...soyBottle(0.13, 0.74, TABLE_Z - 0.38),
        // かべの 下の 板の たての 線（右・左・おく）
        ...Array.from({ length: 24 }, (_, i) => -3.3 + i * 0.29).flatMap((z) =>
          [-1, 1].map((s) => box(0.012, 0.84, 0.014, "#9cc9a0", { pos: [s * 3.943, 0.46, z] })),
        ),
        ...Array.from({ length: 27 }, (_, i) =>
          box(0.014, 0.84, 0.012, "#9cc9a0", { pos: [-3.8 + i * 0.29, 0.46, -3.443] }),
        ),
        // おくの カウンターの 上の 台所の 物（重ねた 皿・汁わん・赤い なべ）
        ...kitchenThings(),
        block(0.08, 0.03, 0.18, "#ffffff", { pos: [-0.32, 0.74, TABLE_Z - 0.32] }),
        block(0.08, 0.03, 0.18, "#ffffff", { pos: [0.32, 0.74, TABLE_Z - 0.32] }),
        // ヘンディさんの おぼん（料理は 日本の 素材の とんかつ定食）
        ...tray(-0.27, 0.74, TABLE_Z),
        // テーブルの 上の 明かり（紙の かさ。天井から 下げる）
        ...LAMPS.flatMap(([x, z]) => [
          cyl(0.008, 0.45, "#5b4030", { pos: [x, 2.72, z] }),
          cyl(0.17, 0.2, "#fff1cf", { pos: [x, 2.42, z] }, 10),
          ...[-0.094, 0.094].map((dy) =>
            cyl(0.174, 0.015, "#97522a", { pos: [x, 2.42 + dy, z] }, 10),
          ),
          cyl(0.1, 0.03, "#a9774a", { pos: [x, 2.53, z] }, 10),
        ]),
        // おくの かべの 赤い ちょうちん（字の 無い 飾り。店の 名前の 板の 両がわ）
        ...DINING_CHOCHIN.flatMap(([x, y, z]) => chochin(x, y, z, low)),
        // 入口: 木の 引き戸（のれんは 日本の 素材）
        box(1.5, 2.15, 0.05, "#ead9b6", { pos: [2.3, 1.08, 3.48] }),
        ...[1.55, 2.3, 3.05].map((x) => box(0.06, 2.15, 0.07, "#a9774a", { pos: [x, 1.08, 3.46] })),
        ...Array.from({ length: 12 }, (_, i) =>
          box(0.018, 2.07, 0.05, "#aa7146", { pos: [1.61 + 0.125 * i, 1.08, 3.443] }),
        ),
        box(1.5, 0.06, 0.07, "#a9774a", { pos: [2.3, 1.1, 3.46] }),
      ]),
    [low],
  );

  const waiterAt = atTable ? WAITER_TABLE : WAITER_DOOR;

  return (
    <>
      <DiningLights lamp={[0, 2.15, -0.6]} />
      <color attach="background" args={["#fff2da"]} />
      <mesh geometry={geo} material={FLAT} />
      <LifeFinish kind="lunch" />
      <ShopLight plan={DINING_LIGHT} />
      {/* ハニーオークの木目フローリング＋かべの陰影＋窓の日だまり＋家具の接地影 */}
      <WoodFloor
        variant="oak"
        size={[8, 7]}
        position={[0, 0.001, 0]}
        repeat={[3.2, 2.8]}
        rotatePlanks
      />
      <WallAoStrip position={[0, -3.45]} length={8} depth={0.38} rotationY={0} opacity={0.42} />
      <WallAoStrip
        position={[0, 3.45]}
        length={8}
        depth={0.38}
        rotationY={Math.PI}
        opacity={0.38}
      />
      <WallAoStrip
        position={[-3.95, 0]}
        length={7}
        depth={0.38}
        rotationY={Math.PI / 2}
        opacity={0.38}
      />
      <WallAoStrip
        position={[3.95, 0]}
        length={7}
        depth={0.38}
        rotationY={-Math.PI / 2}
        opacity={0.38}
      />
      <SunbeamPatch
        position={[-1.95, -1.1]}
        size={[3.0, 2.2]}
        rotationY={-0.12}
        color="#fff3cc"
        opacity={0.3}
      />
      <ContactShadow position={[0, TABLE_Z]} size={[1.45, 1.45]} opacity={0.32} />
      <ContactShadow position={[-1.0, TABLE_Z]} size={[0.7, 0.7]} opacity={0.26} />
      <ContactShadow position={[1.0, TABLE_Z]} size={[0.7, 0.7]} opacity={0.26} />
      <ContactShadow position={[-2.95, -2.3]} size={[1.7, 1.3]} opacity={0.28} />
      <ContactShadow position={[-2.95, -0.3]} size={[1.7, 1.3]} opacity={0.28} />
      <ContactShadow position={[2.9, -2.25]} size={[1.6, 1.2]} opacity={0.28} />
      <ContactShadow position={[0.1, -3.05]} size={[3.8, 0.95]} opacity={0.32} />
      <ContactShadow position={[-2.9, 2.5]} size={[1.8, 0.95]} opacity={0.3} />
      {/* 左のかべの窓（外の 町の 絵） */}
      <ArtQuads name="home-window-day" items={WINDOW} />
      <WalkSurface size={[8, 7]} center={[0, 0]} />

      {/* 店の 名前（おくの かべ） */}
      <CanvasPanel
        width={2.6}
        height={0.6}
        position={[0, 2.5, -3.47]}
        fontText={t("food.sign")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#7a2e2e";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, t("food.sign"), w / 2, h * 0.62, {
            size: h * 0.42,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
      {/* かべの メニューの 札（料理の 名前。VR でも 読める） */}
      {names.map((name, i) => (
        <CanvasPanel
          key={name}
          width={0.86}
          height={0.34}
          position={[-1.38 + (i % 4) * 0.92, i < 4 ? 1.75 : 1.35, -3.46]}
          fontText={name}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#fffaf0";
            ctx.fillRect(0, 0, w, h);
            ctx.strokeStyle = "#7d5a3a";
            ctx.lineWidth = h * 0.06;
            ctx.strokeRect(0, 0, w, h);
            drawRuby(ctx, name, w / 2, h * 0.66, {
              size: h * 0.3,
              color: "#3b2c23",
              align: "center",
            });
          }}
        />
      ))}

      {/* かべの はり紙（今日の おすすめ・お水は 無料）。こい 色の 板に 白い 字 */}
      {NOTICES.map((n) => (
        <CanvasPanel
          key={n.key}
          width={NOTICE_W}
          height={0.34}
          position={[NOTICE_X, n.y, -3.46]}
          fontText={t(n.key)}
          draw={(ctx, w, h) => {
            ctx.fillStyle = n.bg;
            ctx.fillRect(0, 0, w, h);
            drawRuby(ctx, t(n.key), w / 2, h * 0.68, {
              size: h * 0.3,
              color: "#ffffff",
              align: "center",
            });
          }}
        />
      ))}
      {/* 看板・はり紙の 字を 押すと、ことばの カードが 出る（docs/design/04_ことばと読む補助.md §3） */}
      {/* 日本の なぜ？（おしぼり・のれん） */}
      <WhySpot why="oshibori" position={[0.32, 0.8, TABLE_Z - 0.32]} size={[0.22, 0.14, 0.3]} />
      <WhySpot why="noren" position={[2.3, 2.0, 3.38]} size={[1.5, 0.5, 0.1]} markerUp={-0.7} />
      <WordSpot word="teishoku" position={[-1.38, 1.75, -3.43]} size={[0.86, 0.34]} />
      {NOTICES.map((n) => (
        <WordSpot
          key={n.word}
          word={n.word}
          position={[NOTICE_X, n.y, -3.43]}
          size={[NOTICE_W, 0.34]}
          marker={[NOTICE_X + NOTICE_W / 2 + 0.1, n.y, -3.4]}
        />
      ))}
      <WordSpot
        word="reji"
        position={[REGISTER[0], 1.75, REGISTER[2]]}
        size={[0.6, 0.3]}
        markerUp={0.16}
      />

      {/* 植物・時計・かべの 明かり・黒板 */}
      <OfficeGreens at={GREENS} />
      <Prop url="station/wall-clock" position={[3.98, 0, -0.5]} rotationY={-Math.PI / 2} />
      {/* 入口の 近くの 黒板（本日の おすすめ・春だけ）。docs/design/12_1日目の流れ.md §1-4 */}
      <RestaurantBoard />
      {!low && (
        <Suspense fallback={null}>
          <FoodPlaques />
        </Suspense>
      )}
      <Many
        url="cafe/sconce"
        at={[
          { p: [3.95, 0, -1.9], r: -Math.PI / 2 },
          { p: [-3.95, 0, -3.0], r: Math.PI / 2 },
          { p: [-3.95, 0, 0.45], r: Math.PI / 2 },
          { p: [-2.6, 0, 3.45], r: Math.PI },
        ]}
      />

      {/* 入口の のれん（こん色。日本の 素材） */}
      <JpProp
        url="shop/noren"
        position={[2.3, 1.7, 3.47]}
        rotationY={Math.PI}
        scale={[0.82, 1, 1]}
      />

      {/* おくの カウンター（料理が 出て くる 所。木の カウンター 3つ。上の 面を 0.95 m に そろえる）と、その 上の 物 */}
      <JpMany
        url="shop/counter"
        at={[{ p: [-1.3, -0.05, -3.08] }, { p: [-0.1, -0.05, -3.08] }, { p: [1.1, -0.05, -3.08] }]}
      />
      <Prop url="cafe/tray" position={[-1.3, 0.95, -3.05]} />
      <Prop url="cafe/carafe" position={[-0.5, 0.95, -3.0]} />
      <Prop url="cafe/herb-pot" position={[0.3, 0.95, -3.1]} />
      <Prop url="cafe/lantern" position={[1.0, 0.95, -3.0]} />
      <Prop url="cafe/tray" position={[1.7, 0.95, -3.05]} />

      {/* レジ（出口の 近く） */}
      <Prop url="cafe/counter" position={[REGISTER[0], 0, REGISTER[2]]} rotationY={Math.PI} />
      <Prop url="cafe/pos" position={[REGISTER[0], 0.95, REGISTER[2]]} rotationY={Math.PI} />
      <Prop url="cafe/herb-pot" position={[REGISTER[0] - 0.75, 0.95, REGISTER[2]]} />

      {/* 自分たちの テーブルの 上（しょうゆ などの 入れ物・水さし） */}
      <Prop url="cafe/caddy" position={[0, 0.74, TABLE_Z - 0.4]} />
      <Prop url="cafe/carafe" position={[0, 0.74, TABLE_Z + 0.4]} />

      {/* いす（木の いす。日本の 素材。ほかの テーブルの いすも 同じ） */}
      <JpMany
        url="shop/chair"
        at={[
          { p: HENDY_SEAT.pos, r: Math.PI / 2 },
          { p: MY_SEAT.pos, r: -Math.PI / 2 },
          { p: [-2.3, 0, -2.3], r: -Math.PI / 2 },
          { p: [-2.3, 0, -0.3], r: -Math.PI / 2 },
          { p: [2.25, 0, -2.25], r: Math.PI / 2 },
          { p: [3.55, 0, -2.25], r: -Math.PI / 2 },
        ]}
      />
      {/* ヘンディさんの 料理（とんかつ定食） */}
      <group position={[-0.27, 0.76, TABLE_Z]} scale={1.15}>
        <ServedFood foodId="tonkatsu" position={[0, 0, 0]} rotationY={-Math.PI / 2} />
      </group>

      {/* 左の かべの 長いすの 席（2つ）と、右の おくの テーブル */}
      <Many
        url="cafe/banquette"
        at={[
          { p: [-3.62, 0, -2.3], r: Math.PI / 2 },
          { p: [-3.62, 0, -0.3], r: Math.PI / 2 },
        ]}
      />
      <Many
        url="cafe/bistro-table"
        at={[
          { p: [-2.95, 0, -2.3], r: 0 },
          { p: [-2.95, 0, -0.3], r: 0 },
          { p: [2.9, 0, -2.25], r: 0 },
        ]}
      />
      <Many
        url="cafe/menu-holder"
        at={[
          { p: [-3.15, 0.75, -2.3], r: Math.PI / 2 },
          { p: [-3.15, 0.75, -0.3], r: Math.PI / 2 },
          { p: [2.9, 0.75, -2.45], r: 0 },
        ]}
      />

      {/* ヘンディさん（先に 席に いる） */}
      {/* いすの 座る 面の 高さに 上げる */}
      <group
        position={[HENDY_SEAT.pos[0], 0.17, HENDY_SEAT.pos[2]]}
        rotation={[0, HENDY_SEAT.yaw, 0]}
      >
        <Suspense fallback={null}>
          <Chibi
            config={HENDY}
            motion={line?.who === "hendy" ? "talking" : "idle"}
            seated
            expression="happy"
          />
        </Suspense>
      </group>

      {/* 店員 */}
      <Interactable
        id="waiter"
        approach={[2.3, 1.4]}
        marker={[WAITER_DOOR[0], 1.5, WAITER_DOOR[2]]}
        disabled={!showWaiter}
      >
        <group position={waiterAt} rotation={[0, 0, 0]}>
          <Suspense fallback={null}>
            <Chibi
              config={WAITER}
              motion={line?.who === "waiter" ? "talking" : "idle"}
              expression="happy"
            />
          </Suspense>
          <mesh position={[0, 0.75, 0]}>
            <boxGeometry args={[0.6, 1.5, 0.6]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      </Interactable>

      {/* テーブルの メニュー（押すと 絵つきの メニューが 開く。座った まま 押すので approach は 付けない） */}
      {!menuGone && (
        <Interactable id="menu" marker={[0.1, 1.2, TABLE_Z]} disabled={!showMenu}>
          <group position={[0.1, 0.9, TABLE_Z]} rotation={[-0.35, Math.PI / 2, 0, "YXZ"]}>
            <mesh position={[0, 0, -0.012]}>
              <boxGeometry args={[0.36, 0.28, 0.02]} />
              <meshStandardMaterial color="#7a2e2e" />
            </mesh>
            <CanvasPanel
              width={0.32}
              height={0.24}
              fontText={t("food.menuSign")}
              draw={(ctx, w, h) => {
                ctx.fillStyle = "#fffaf0";
                ctx.fillRect(0, 0, w, h);
                drawRuby(ctx, t("food.menuSign"), w / 2, h * 0.44, {
                  size: h * 0.28,
                  color: "#3b2c23",
                  align: "center",
                });
                ctx.fillStyle = "#d9c2a6";
                ctx.fillRect(w * 0.16, h * 0.62, w * 0.68, h * 0.05);
                ctx.fillRect(w * 0.22, h * 0.74, w * 0.56, h * 0.05);
              }}
            />
            <mesh position={[0, 0.03, 0.02]}>
              <boxGeometry args={[0.38, 0.36, 0.16]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          </group>
        </Interactable>
      )}

      {/* 自分の 料理（来た あと。日本の 素材の 料理が ある 物は 3D、ほかは 絵。絵が 無い 間は 絵文字の 板） */}
      {served && food && (
        <PopIn position={[0.26, 0.74, TABLE_Z]}>
          <MyTray />
          {steam && dish && <Steam setMeal={dish.teishoku} />}
          {dish && <ServedFood foodId={food.id} position={[0, 0.02, 0]} rotationY={Math.PI / 2} />}
          {!dish && food.img && (
            <Suspense fallback={null}>
              <FoodPhoto img={food.img} />
            </Suspense>
          )}
          {!dish && !food.img && (
            <CanvasPanel
              width={0.3}
              height={0.3}
              position={[0, 0.025, 0]}
              rotation={[-Math.PI / 2, 0, -Math.PI / 2]}
              transparent
              fontText={food.icon}
              deps={[food.id]}
              draw={(ctx, w, h) => {
                ctx.clearRect(0, 0, w, h);
                ctx.fillStyle = "#fffaf0";
                ctx.beginPath();
                ctx.arc(w / 2, h / 2, w * 0.48, 0, Math.PI * 2);
                ctx.fill();
                ctx.font = `${h * 0.6}px ${FONT_FAMILY}`;
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(food.icon, w / 2, h * 0.54);
              }}
            />
          )}
        </PopIn>
      )}

      {/* 自分の 席 */}
      <Interactable
        id="my-seat"
        approach={[1.7, TABLE_Z]}
        marker={[MY_SEAT.pos[0], 1.25, TABLE_Z]}
        disabled={!showSeat}
      >
        <mesh position={[MY_SEAT.pos[0], 0.5, TABLE_Z]}>
          <boxGeometry args={[0.6, 1.0, 0.6]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* レジ */}
      <Interactable
        id="register"
        approach={[REGISTER[0] + 0.2, REGISTER[2] - 0.9]}
        marker={[REGISTER[0], 1.6, REGISTER[2]]}
        disabled={!showRegister}
      >
        <mesh position={[REGISTER[0], 0.6, REGISTER[2]]}>
          <boxGeometry args={[1.2, 1.2, 0.6]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <CanvasPanel
        width={0.6}
        height={0.3}
        position={[REGISTER[0], 1.75, REGISTER[2]]}
        doubleSide
        fontText={t("food.register")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#2f4a6b";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, t("food.register"), w / 2, h * 0.62, {
            size: h * 0.42,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
      <Ready />
    </>
  );
}

function FoodPlaque({ img, position }: { img: string; position: V3 }) {
  const tex = useTexture(`${import.meta.env.BASE_URL}img/foods/${img}`);
  tex.colorSpace = THREE.SRGBColorSpace;
  return (
    <group position={position}>
      <mesh position={[0, 0, -0.012]} raycast={() => null}>
        <boxGeometry args={[0.52, 0.4, 0.02]} />
        <meshStandardMaterial color="#7d5a3a" roughness={0.75} />
      </mesh>
      <mesh position={[0, 0, 0]} raycast={() => null}>
        <planeGeometry args={[0.45, 0.33]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** おくの かべの 左の すき間（画質「軽い」では 出さない）。 */
function FoodPlaques() {
  const items: { img: string; x: number }[] = [
    { img: "tonkatsu.webp", x: -3.4 },
    { img: "tempura-udon.webp", x: -2.8 },
    { img: "curry.webp", x: -2.2 },
  ];
  return (
    <>
      {items.map((it) => (
        <FoodPlaque key={it.img} img={it.img} position={[it.x, 1.66, -3.46]} />
      ))}
    </>
  );
}

/** 料理の 絵（public/img/foods/）を、おぼんの 上に 少し 起こして 置く（席から 見える ように）。 */
function FoodPhoto({ img }: { img: string }) {
  const tex = useTexture(`${import.meta.env.BASE_URL}img/foods/${img}`);
  tex.colorSpace = THREE.SRGBColorSpace;
  return (
    <mesh position={[0, 0.13, 0]} rotation={[-0.9, -Math.PI / 2, 0, "YXZ"]}>
      <planeGeometry args={[0.42, 0.42]} />
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  );
}

/**
 * 料理が テーブルに「ぽん」と 出る 小さな 動き（0.45秒。docs/design/12_1日目の流れ.md §7 の 小さな ごほうび）。
 * 少し 大きく なって から もとの 大きさに もどる。
 */
function PopIn({ position, children }: { position: V3; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const age = useRef(0);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g || age.current >= 0.45) return;
    age.current = Math.min(0.45, age.current + dt);
    const k = age.current / 0.45;
    // 0 → 1.15 → 1（はねる 形）
    const sc = k < 0.6 ? 0.3 + (1.15 - 0.3) * (k / 0.6) : 1.15 - 0.15 * ((k - 0.6) / 0.4);
    g.scale.setScalar(sc);
  });
  return (
    <group ref={ref} position={position} scale={0.3}>
      {children}
    </group>
  );
}
