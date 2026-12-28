import { OfficeGreens, type GreenAt } from "@/factory/office-greens";
import { LifeFinish } from "./LifeFinish";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import type * as THREE from "three";
import charactersJson from "@content/characters.json";
import { ArtQuads, type ArtItem } from "@/factory/art";
import { SunRays } from "@/factory/atmosphere";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { sampleGeometry } from "@/factory/food-samples";
import { JpDish, type DishId } from "@/factory/jp-food";
import { JpMany, JpProp } from "@/factory/jp-props";
import { sampleMaterial } from "@/factory/noodles";
import { SoftDiscs } from "@/factory/art-parts";
import { block, box, cyl, FLAT, merge } from "@/factory/kit";
import { Many, Prop } from "@/factory/props";
import { drawRuby } from "@/factory/text-canvas";
import { foodById, menuFoods } from "@/lib/foods";
import { DEFAULT_AVATAR, useSettings, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { DiningLights, ShopLight } from "@/stages/life/ShopLight";
import { SAMPLE_LIGHT } from "@/stages/life/shop-light-plans";
import { FOOD_CHOSEN, useSamplePick } from "@/stages/life/sample-store";
import { usePlay } from "@/stages/play-store";
import { Chibi } from "@/three/Chibi";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import { useLayout, type Rect, type V3 } from "@/three/layout";

/**
 * キッチン ひまわり（食品サンプルの 店。docs/design/08_ランチと飲み会.md §2-2）。
 * 入口を 入って すぐ 右の かべに、食品サンプルの ケース（3D の サンプル 6つ）。サンプルは 1つずつ 押せる。
 * 席と 店員と レジの 場所は、さくら食堂と 同じ 考え方（ヘンディさんが 左、自分が 右）。
 * 進むのに 要る 物（サンプル・名前と ねだんの 札・料理・レジ）は 3D の 中に 置く（必ず守るルール10）。
 * 日本の 3D 素材（docs/design/12_日本の3D素材.md §10）: ざるそばの サンプル（JP_SAMPLES）・レジの 木の カウンター・
 * 木の いす・ケーキの ケース・観葉植物。ほかの サンプルは 合う 素材が 無いので 工場の 形（food-samples.ts）。
 */

const LOOKS = charactersJson.characters as unknown as { id: string; look: AvatarConfig }[];
const HENDY = { ...DEFAULT_AVATAR, ...LOOKS.find((c) => c.id === "hendy")!.look, bag: false };
/** 店員（名前の 無い 人）。白い シャツと みどりの エプロンの 色。 */
const WAITER: AvatarConfig = {
  ...DEFAULT_AVATAR,
  outfit: "suit",
  figure: "m",
  hair: "#2b2019",
  height: 170,
  eyes: "smile",
  suit: "#3f8f6a",
  shirt: "#ffffff",
  tie: "#3f8f6a",
  pants: "#2c2f36",
  bag: false,
} as AvatarConfig;

const TABLE: Rect = { minX: -0.5, maxX: 0.5, minZ: -1.1, maxZ: -0.1 };
const TABLE_Z = -0.6;
/** おくの かべの 窓の 外の 町。 */
const WINDOW: ArtItem[] = [{ at: [-0.4, 1.75, -3.462], size: [1.94, 1], crop: [0, 0.17, 1, 0.92] }];
/** 窓から さす 日ざし（床の 日だまりは shop-light-plans.ts）。 */
const SUN = [{ from: [-0.4, 1.8, -3.4], to: [-1.5, 0.05, -1.9], width: 1.7 }] as const;
const HENDY_SEAT = { pos: [-1.0, 0, TABLE_Z] as V3, yaw: Math.PI / 2 };
const MY_SEAT = { pos: [1.0, 0, TABLE_Z] as V3, yaw: -Math.PI / 2 };
const WAITER_DOOR: V3 = [0.35, 0, 1.35];
const WAITER_TABLE: V3 = [0, 0, -1.75];
const REGISTER: V3 = [-2.9, 0, 2.5];
/** 入口で ケースを 見て いる 間の ヘンディさん。ケースの アップ（showcase）に 入らない 所（入口の すぐ 内がわ）に 立つ。 */
const HENDY_STAND = { pos: [2.2, 0, 2.75] as V3, yaw: -1.9 };
/** 席の 前に 立つ 向き（-x から 少し -z へ）。 */
const SEAT_VIEW_YAW = -Math.PI / 2 - 1.2;

/** ケース: 右の かべに 付けて、店の 中（-x）を 向く。サンプルは 上の 段に 3つ、下の 段に 3つ。 */
const CASE_X = 3.5;
/** おくの かべの はり紙（窓の 右）。押すと ことばの カードが 出る（word = content/words.json の id）。 */
const NOTICE_W = 1.2;
const NOTICES = [
  { key: "food.noticeHigawari", word: "higawari", x: 1.55, bg: "#c8382e" },
  { key: "food.noticeOpen", word: "eigyochu", x: 2.9, bg: "#2f7d5b" },
] as const;
const CASE_Z = 0.7;
/** 「食品サンプル」の 札。ケースの 日よけの 上（中の 板に はると、上の 段の サンプルで 字が かくれる）。 */
const CASE_SIGN: V3 = [CASE_X - 0.3, 2.68, CASE_Z];
const SHELF_Y = [1.6, 0.845];
const SAMPLE_SCALE = 1.5;
const SAMPLES = menuFoods("sample");
/**
 * 日本の 3D 素材の 料理で 見せる サンプル（料理の id → 皿と 倍率）。工場の 形と 同じ くらいの 大きさに する。
 * 素材に ある 料理だけ（ほかは 工場の 形のまま）。
 */
const JP_SAMPLES: Partial<Record<string, { dish: DishId; scale: number }>> = {
  zarusoba: { dish: "zarusoba", scale: 1.6 },
};
/** i 番目の サンプルの 場所（世界の 座標）。 */
function samplePos(i: number): V3 {
  return [CASE_X - 0.05, SHELF_Y[Math.floor(i / 3)]!, CASE_Z + ((i % 3) - 1) * 0.82];
}
/** 日よけの たれの、まるい 下の はし（たてに つぶした 円）。 */
function scallop(x: number, y: number, z: number, c: string): THREE.BufferGeometry[] {
  const g = cyl(0.17, 0.02, c, { rot: [0, 0, Math.PI / 2] }, 16);
  return [g.scale(1, 0.42, 1).translate(x, y, z)];
}
/** 皿の 下の やわらかい かげ。 */
const DISH_SHADOWS = SAMPLES.slice(0, 6).map((_, i) => {
  const [x, y, z] = samplePos(i);
  return { p: [x, y + 0.004, z] as const, r: 0.36, sy: 0.8 };
});
/** 空中に 浮く フォークの 見本（ナポリタン）の 場所。日本の なぜ？の 印を そばに 置く。 */
const FORK_AT = samplePos(
  Math.max(
    0,
    SAMPLES.findIndex((f) => f.id === "napolitan"),
  ),
);

/**
 * 左の かべの ケーキの ケース（日本の 素材。前の 面が 店の 中 = +x）。素材の たなの 高さ（0.52・0.735・0.955 m）に
 * 合わせて、工場の 形の 小さい ケーキを ならべる（素材の ケースは 中が 空なので）。
 */
const CAKE_CASE: V3 = [-3.5, 0, -0.3];
const CAKE_CASE_SCALE = 1.2;
const CAKE_TOPS = ["#fffaf0", "#7a4a2e", "#ffe9a8", "#9cc46a"];
const CAKES = [0.52, 0.735, 0.955].flatMap((ly, lv) =>
  [-0.36, -0.12, 0.12, 0.36].flatMap((lx, i) => {
    const x = CAKE_CASE[0] + CAKE_CASE_SCALE * -0.06;
    const y = CAKE_CASE_SCALE * ly;
    const z = CAKE_CASE[2] - CAKE_CASE_SCALE * lx;
    const top = CAKE_TOPS[(i + lv) % CAKE_TOPS.length]!;
    return [
      cyl(0.07, 0.06, top === "#7a4a2e" ? "#5e3622" : "#fdf3e2", { pos: [x, y + 0.03, z] }, 10),
      cyl(0.072, 0.014, top, { pos: [x, y + 0.067, z] }, 10),
      cyl(0.014, 0.016, "#e8453c", { pos: [x, y + 0.082, z] }, 6),
    ];
  }),
);

const WALK: Rect[] = [{ minX: -3.7, maxX: 3.7, minZ: -3.2, maxZ: 3.2 }];
const BLOCKS: Rect[] = [
  TABLE,
  { minX: -1.25, maxX: -0.75, minZ: -0.85, maxZ: -0.35 },
  { minX: 0.75, maxX: 1.25, minZ: -0.85, maxZ: -0.35 },
  // レジの 台
  { minX: -3.95, maxX: -1.85, minZ: 2.1, maxZ: 2.95 },
  // サンプルの ケース
  { minX: 3.0, maxX: 4, minZ: -0.7, maxZ: 2.1 },
  // おくの かべの 長いすの 席（2つ）
  { minX: -3.95, maxX: -1.85, minZ: -3.5, maxZ: -1.5 },
  { minX: 1.0, maxX: 3.1, minZ: -3.5, maxZ: -1.5 },
  // 左の かべの ケーキの ケース
  { minX: -4, maxX: -2.95, minZ: -1.2, maxZ: 0.6 },
];
const LAMPS: [number, number][] = [
  [0, TABLE_Z],
  [-2.9, -2.45],
  [2.05, -2.45],
];

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

/** 植木（ソファの 横）。 */
const GREENS: GreenAt[] = [{ p: [3.45, 0, -1.25], kind: "leafy" }];

export function SampleShopScene() {
  useSceneLayout({
    anchors: {
      // 入口から 少し 入った 所（入口の すぐ 前だと、カメラが 手前の かべに 当たって 真上からに なる）
      door: { pos: [2.0, 0, 1.75], yaw: -Math.PI - 0.6 },
      "my-seat": { pos: MY_SEAT.pos, yaw: MY_SEAT.yaw },
      // 席の 前に 立つ 向き。カメラは この 向きの 後ろから 追うので、まっすぐ（-x）だと 右の かべの
      // サンプルの ケースの 中に カメラが 入って、画面の 左半分が ケースの 木の 台で ふさがって いた。
      // 少し 左（-z）を 向かせて、カメラを 入口がわ（+z）の ななめ 後ろに 置く（席・テーブル・ヘンディさんが 入る）
      "my-seat-stand": { pos: [1.7, 0, TABLE_Z], yaw: SEAT_VIEW_YAW },
    },
    walk: WALK,
    blocks: BLOCKS,
    shots: {
      // ケースの 6つの サンプルが 全部 入る。showcase と waiter は 自分の 目で 見る 形（自分の 姿は かくす。下の useEffect）
      showcase: { pos: [0.7, 1.45, CASE_Z], look: [CASE_X, 1.2, CASE_Z], fov: 52 },
      waiter: { pos: [1.4, 1.45, 2.6], look: [0.35, 0.85, 1.35], fov: 50 },
      hendy: { pos: [0.9, 1.3, 0.4], look: [-1.0, 0.8, TABLE_Z], fov: 50 },
      "talk-view": { pos: [0.6, 1.7, 2.2], look: [-0.4, 0.9, -0.8], fov: 55 },
    },
    camera: { mode: "follow", distance: 3.6, height: 2.4 },
    bounds: { minX: -3.85, maxX: 3.85, minZ: -3.3, maxZ: 3.35, maxY: 2.85 },
    showPlayer: true,
  });

  const line = usePlay((s) => s.line);
  const foodId = usePlay((s) => s.vars.foodid);
  const sectionId = usePlay((s) => s.sectionId);
  const picking = usePlay((s) => s.waitingFor === FOOD_CHOSEN);
  const openId = useSamplePick((s) => s.openId);
  const focus = usePlay((s) => s.focus);
  // ケースと 店員の アップは 自分の 目で 見る 形。自分の 姿が カメラの すぐ 前に 来て、大きな 頭で
  // サンプルや 店員を ふさいで いたので、アップの 間だけ 自分の 姿を 出さない（ネクマックスも アップの 間は 出ない）
  useEffect(() => {
    if (focus !== "showcase" && focus !== "waiter") return;
    useLayout.setState({ showPlayer: false });
    return () => useLayout.setState({ showPlayer: true });
  }, [focus]);

  const [atTable, setAtTable] = useState(() => usePlay.getState().sectionId !== "s01-sample");
  const [served, setServed] = useState(() => usePlay.getState().sectionId === "s04-pay");
  useEffect(
    () =>
      onFx((id) => {
        if (id === "waiter-come") setAtTable(true);
        if (id === "food-on-table") setServed(true);
      }),
    [],
  );
  // 入口で 選んで いる 間は、ヘンディさんも ケースの 前に 立つ
  const hendyStanding = sectionId === "s01-sample";

  const showWaiter = useWaiting("waiter");
  const showSeat = useWaiting("my-seat");
  const showRegister = useWaiting("register");

  const geo = useMemo(
    () =>
      merge([
        // 床（市松もようは LifeFinish の 絵）・天井・かべ
        box(8, 0.1, 7, "#fbf1dc", { pos: [0, -0.05, 0], surf: "stone" }),
        box(8, 0.1, 7, "#fffaf0", { pos: [0, 3.0, 0] }),
        box(8, 3.0, 0.2, "#fdf3e2", { pos: [0, 1.5, -3.6] }),
        box(0.2, 3.0, 7, "#fdf3e2", { pos: [4.1, 1.5, 0] }),
        box(0.2, 3.0, 7, "#fdf3e2", { pos: [-4.1, 1.5, 0] }),
        box(8, 3.0, 0.2, "#fdf3e2", { pos: [0, 1.5, 3.6] }),
        // かべの 下の みどりの 板（4つの かべ）と 白い 線
        box(8, 1.0, 0.05, "#a6dabd", { pos: [0, 0.5, -3.47] }),
        box(8, 1.0, 0.05, "#a6dabd", { pos: [0, 0.5, 3.47] }),
        box(0.05, 1.0, 7, "#a6dabd", { pos: [3.97, 0.5, 0] }),
        box(0.05, 1.0, 7, "#a6dabd", { pos: [-3.97, 0.5, 0] }),
        box(8, 0.06, 0.07, "#fffaf0", { pos: [0, 1.03, -3.46] }),
        box(8, 0.06, 0.07, "#fffaf0", { pos: [0, 1.03, 3.46] }),
        box(0.07, 0.06, 7, "#fffaf0", { pos: [3.96, 1.03, 0] }),
        box(0.07, 0.06, 7, "#fffaf0", { pos: [-3.96, 1.03, 0] }),
        // 緑の 板の たての 線
        ...Array.from({ length: 28 }, (_, i) =>
          box(0.014, 0.94, 0.012, "#86c4a2", { pos: [-3.85 + i * 0.285, 0.52, -3.442] }),
        ),
        ...Array.from({ length: 24 }, (_, i) => -3.3 + i * 0.285).flatMap((z) =>
          [-1, 1].map((k) => box(0.012, 0.94, 0.014, "#86c4a2", { pos: [k * 3.942, 0.52, z] })),
        ),
        // おくの かべの 窓（まん中。外の 町は CanvasPanel）の 白い わく
        box(2.04, 0.07, 0.06, "#fffaf0", { pos: [-0.4, 2.28, -3.46] }),
        box(2.04, 0.07, 0.06, "#fffaf0", { pos: [-0.4, 1.22, -3.46] }),
        ...[-1.4, -0.4, 0.6].map((x) => box(0.06, 1.0, 0.06, "#fffaf0", { pos: [x, 1.75, -3.46] })),
        // 2人がけの テーブル（白い テーブルクロスと 4本の 足）
        block(1.0, 0.06, 1.0, "#fffaf0", { pos: [0, 0.68, TABLE_Z] }),
        block(1.04, 0.012, 1.04, "#f6b8b0", { pos: [0, 0.672, TABLE_Z] }),
        ...[-0.42, 0.42].flatMap((x) =>
          [-0.42, 0.42].map((z) =>
            block(0.07, 0.68, 0.07, "#c08a56", { pos: [x, 0, TABLE_Z + z] }),
          ),
        ),
        // お水（2つ）と、写真つきの メニュー（とじた 本）
        ...[-0.3, 0.3].flatMap((x) => [
          cyl(0.036, 0.085, "#bfe6f7", { pos: [x, 0.7825, TABLE_Z + 0.3] }, 14),
          cyl(0.038, 0.03, "#e9f7fd", { pos: [x, 0.84, TABLE_Z + 0.3] }, 14),
          cyl(0.033, 0.002, "#a6d9ef", { pos: [x, 0.856, TABLE_Z + 0.3] }, 14),
        ]),
        block(0.22, 0.015, 0.3, "#c8382e", { pos: [0, 0.74, TABLE_Z - 0.3] }),
        // ヘンディさんの 料理（鉄の 皿の ハンバーグ）
        block(0.34, 0.02, 0.44, "#c08a56", { pos: [-0.26, 0.74, TABLE_Z] }),
        block(0.24, 0.02, 0.3, "#2c2f36", { pos: [-0.26, 0.76, TABLE_Z] }),
        cyl(0.07, 0.04, "#7a4a2e", { pos: [-0.26, 0.8, TABLE_Z - 0.03] }, 10),
        block(0.05, 0.03, 0.08, "#f2a23a", { pos: [-0.2, 0.78, TABLE_Z + 0.09] }),
        block(0.05, 0.03, 0.05, "#4aa35a", { pos: [-0.31, 0.78, TABLE_Z + 0.1] }),
        // 天井から 下げる まるい 明かり
        ...LAMPS.flatMap(([x, z]) => [
          cyl(0.008, 0.4, "#b07a42", { pos: [x, 2.75, z] }),
          cyl(0.16, 0.16, "#ffd95a", { pos: [x, 2.47, z] }, 10),
          cyl(0.12, 0.05, "#fff6dc", { pos: [x, 2.37, z] }, 10),
        ]),
        // 入口の ドア（白い わくと ガラス）
        box(1.3, 2.15, 0.05, "#d9f0fa", { pos: [2.0, 1.08, 3.48] }),
        ...[1.35, 2.65].map((x) => box(0.08, 2.2, 0.07, "#fffaf0", { pos: [x, 1.1, 3.46] })),
        box(1.38, 0.08, 0.07, "#fffaf0", { pos: [2.0, 2.2, 3.46] }),
        // サンプルの ケース（木の 台・うしろの 板・2まいの たな・わく）
        block(0.7, 0.8, 2.7, "#c08a56", { pos: [CASE_X + 0.1, 0, CASE_Z] }),
        // うしろの 板は あずき色（料理が うき上がって 見える）。上に 光の 帯
        box(0.04, 1.35, 2.7, "#a65f52", { pos: [CASE_X + 0.42, 1.48, CASE_Z], surf: null }),
        box(0.05, 0.05, 2.6, "#fff6d8", { pos: [CASE_X + 0.38, 2.11, CASE_Z], surf: null }),
        box(0.012, 0.1, 2.6, "#c98474", { pos: [CASE_X + 0.396, 2.04, CASE_Z], surf: null }),
        box(0.05, 0.03, 2.6, "#fff6d8", { pos: [CASE_X + 0.38, 1.55, CASE_Z], surf: null }),
        box(0.7, 0.04, 2.7, "#fffaf0", { pos: [CASE_X + 0.1, 0.82, CASE_Z] }),
        box(0.6, 0.03, 2.7, "#fffaf0", { pos: [CASE_X + 0.15, 1.58, CASE_Z] }),
        box(0.7, 0.05, 2.74, "#b07a42", { pos: [CASE_X + 0.1, 2.16, CASE_Z] }),
        ...[-1.35, 1.35].map((dz) =>
          box(0.05, 1.36, 0.05, "#b07a42", { pos: [CASE_X - 0.22, 1.48, CASE_Z + dz] }),
        ),
        // ケーキの ケース（日本の 素材 shop/cake-showcase）の 中の ケーキ
        ...CAKES,
        // ケースの 上の 日よけ（赤と 白の しま）
        ...Array.from({ length: 8 }, (_, i) =>
          box(0.8, 0.03, 0.342, i % 2 === 0 ? "#e2574a" : "#fffaf0", {
            pos: [CASE_X - 0.02, 2.42, CASE_Z - 1.19 + i * 0.34],
            rot: [0, 0, 0.35],
            surf: "fabric",
          }),
        ),
        // 日よけの 前の たれ（下が まるい）と、うしろの 板（ケースの 屋根に 付く）
        ...Array.from({ length: 8 }, (_, i) => {
          const c = i % 2 === 0 ? "#e2574a" : "#fffaf0";
          const z = CASE_Z - 1.19 + i * 0.34;
          return [
            box(0.02, 0.06, 0.34, c, { pos: [CASE_X - 0.4, 2.262, z] }),
            ...scallop(CASE_X - 0.4, 2.235, z, c),
          ];
        }).flat(),
        box(0.03, 0.4, 2.72, "#fffaf0", { pos: [CASE_X + 0.35, 2.37, CASE_Z] }),
        ...[-1, 1].map((k) =>
          box(0.7, 0.03, 0.03, "#b07a42", {
            pos: [CASE_X - 0.02, 2.39, CASE_Z + k * 1.35],
            rot: [0, 0, 0.35],
          }),
        ),
      ]),
    [],
  );

  const waiterAt = atTable ? WAITER_TABLE : WAITER_DOOR;
  const food = foodId ? foodById(foodId) : undefined;
  const quality = useSettings((s) => s.quality);
  const servedJp = served && food ? JP_SAMPLES[food.id] : undefined;
  const servedGeo = served && food && !servedJp ? sampleGeometry(food.id, quality) : undefined;

  return (
    <>
      <DiningLights lamp={[2.5, 2.2, 0.7]} />
      <color attach="background" args={["#fff3d6"]} />
      <mesh geometry={geo} material={FLAT} />
      <LifeFinish kind="sample" />
      <ShopLight plan={SAMPLE_LIGHT} />
      <SunRays rays={SUN} strength={0.2} slats={2} />
      <SoftDiscs at={DISH_SHADOWS} color="#6b3a2a" opacity={0.42} />
      <ArtQuads name="home-window-day" items={WINDOW} />
      <WalkSurface size={[8, 7]} center={[0, 0]} />

      {/* 店の 名前（おくの かべ）と、ケースの 上の「食品サンプル」の 札 */}
      <Sign text={t("food.sign2")} width={2.8} height={0.5} position={[-0.4, 2.62, -3.47]} />
      <Sign
        text={t("food.sampleSign")}
        width={1.5}
        height={0.34}
        position={CASE_SIGN}
        rotationY={-Math.PI / 2}
        bg="#2f7d5b"
      />

      {/* かべの はり紙（日替わり ランチ・営業中） */}
      {NOTICES.map((n) => (
        <Sign
          key={n.key}
          text={t(n.key)}
          width={NOTICE_W}
          height={0.34}
          position={[n.x, 1.75, -3.44]}
          bg={n.bg}
        />
      ))}
      {/* 看板・はり紙の 字を 押すと、ことばの カードが 出る（docs/design/04_ことばと読む補助.md §3） */}
      <WordSpot
        word="shokuhin-sample"
        position={[CASE_SIGN[0] - 0.03, CASE_SIGN[1], CASE_SIGN[2]]}
        size={[1.5, 0.34]}
        rotationY={-Math.PI / 2}
        markerUp={0.12}
      />
      {NOTICES.map((n) => (
        <WordSpot
          key={n.word}
          word={n.word}
          position={[n.x, 1.75, -3.41]}
          size={[NOTICE_W, 0.34]}
          markerUp={0.1}
        />
      ))}
      {/* 日本の なぜ？（レジの お金を 置く 皿） */}
      <mesh position={[REGISTER[0] + 0.45, 0.965, REGISTER[2] - 0.18]} raycast={() => null}>
        <boxGeometry args={[0.24, 0.02, 0.16]} />
        <meshStandardMaterial color="#3d6fa8" />
      </mesh>
      <WhySpot
        why="okane-zara"
        position={[REGISTER[0] + 0.45, 1.0, REGISTER[2] - 0.18]}
        size={[0.28, 0.1, 0.2]}
        markerUp={0.2}
      />
      {/* 日本の なぜ？（ナポリタンの 空中に 浮く フォーク。§8-2）。フォークの 柄の 右（上の 札に かからない 高さ） */}
      <WhySpot
        why="uku-fork"
        position={[FORK_AT[0] - 0.25, FORK_AT[1] + 0.46, FORK_AT[2] + 0.18]}
        size={[0.12, 0.1, 0.14]}
        markerUp={-0.05}
      />
      <WordSpot
        word="reji"
        position={[REGISTER[0], 1.75, REGISTER[2]]}
        size={[0.6, 0.3]}
        markerUp={0.16}
      />

      {/* 食品サンプル（押すと、名前と 説明の カードが 出る）と、名前と ねだんの 札 */}
      {SAMPLES.map((f, i) => {
        const pos = samplePos(i);
        return (
          <group key={f.id}>
            <Interactable
              id={`sample-${f.id}`}
              marker={[pos[0] - 0.3, pos[1] + 0.36, pos[2]]}
              disabled={!picking}
            >
              <SampleModel id={f.id} position={pos} active={openId === f.id} />
              <mesh position={[pos[0], pos[1] + 0.2, pos[2]]}>
                <boxGeometry args={[0.6, 0.5, 0.74]} />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} />
              </mesh>
            </Interactable>
            <CanvasPanel
              width={0.7}
              height={0.2}
              position={[pos[0] - 0.22, pos[1] - 0.125, pos[2]]}
              rotation={[0, -Math.PI / 2, 0]}
              fontText={f.name}
              draw={(ctx, w, h) => {
                ctx.fillStyle = "#fffaf0";
                ctx.fillRect(0, 0, w, h);
                ctx.strokeStyle = "#b07a42";
                ctx.lineWidth = h * 0.06;
                ctx.strokeRect(0, 0, w, h);
                // 長い 名前（クリームソーダ）は、値段と 重ならない ように 字を 小さく する
                drawRuby(ctx, f.name, w * 0.04, h * 0.72, {
                  size: h * (f.name.length > 6 ? 0.27 : 0.36),
                  color: "#3b2c23",
                  align: "left",
                });
                drawRuby(ctx, `¥${f.price}`, w * 0.96, h * 0.72, {
                  size: h * 0.34,
                  color: "#c8382e",
                  align: "right",
                });
              }}
            />
          </group>
        );
      })}

      {/* 植物・時計・かべの 明かり・ケーキの ケース・レジ */}
      <OfficeGreens at={GREENS} />
      <Prop url="station/wall-clock" position={[-3.98, 0, 1.6]} rotationY={Math.PI / 2} />
      <Prop url="cafe/menu-board" position={[-3.95, 0, -2.3]} rotationY={Math.PI / 2} />
      {/* 日本の 素材: 観葉植物（入口の 横・ケーキの ケースの 横）・ケーキの ケース（左の かべ。当たりの 四角の 中）・
          レジの 木の カウンター（2つを 横に ならべて、前の 台と 同じ はば 2m・上の 面 0.95m） */}
      <Suspense fallback={null}>
        <JpMany
          url="office/plant"
          at={[
            { p: [0.55, 0, 3.1], s: 0.8 },
            { p: [-3.6, 0, 0.95], s: 0.8 },
          ]}
        />
        <JpProp
          url="shop/cake-showcase"
          position={CAKE_CASE}
          rotationY={Math.PI / 2}
          scale={CAKE_CASE_SCALE}
        />
        <JpMany
          url="shop/counter"
          at={[
            { p: [REGISTER[0] - 0.5, -0.05, REGISTER[2]], r: Math.PI },
            { p: [REGISTER[0] + 0.5, -0.05, REGISTER[2]], r: Math.PI },
          ]}
        />
      </Suspense>
      <Many
        url="cafe/sconce"
        at={[
          { p: [-2.0, 0, -3.45], r: 0 },
          // 窓と「日替わり ランチ」の 札の 間（札の 字に かさねない）
          { p: [0.78, 0, -3.45], r: 0 },
          { p: [3.95, 0, -2.4], r: -Math.PI / 2 },
          { p: [-1.6, 0, 3.45], r: Math.PI },
        ]}
      />
      <Prop url="cafe/pos" position={[REGISTER[0], 0.95, REGISTER[2]]} rotationY={Math.PI} />
      <Prop url="cafe/lantern" position={[REGISTER[0] - 0.75, 0.95, REGISTER[2]]} />
      <Prop url="cafe/herb-pot" position={[0, 0.74, TABLE_Z + 0.02]} />

      {/* いす（木の いす。日本の 素材。おくの 席の いすも 同じ）・おくの かべの 長いすの 席 */}
      <Suspense fallback={null}>
        <JpMany
          url="shop/chair"
          at={[
            { p: HENDY_SEAT.pos, r: Math.PI / 2 },
            { p: MY_SEAT.pos, r: -Math.PI / 2 },
            { p: [-2.9, 0, -1.82], r: Math.PI },
            { p: [2.05, 0, -1.82], r: Math.PI },
          ]}
        />
      </Suspense>
      <Many
        url="cafe/banquette"
        at={[
          { p: [-2.9, 0, -3.12], r: 0 },
          { p: [2.05, 0, -3.12], r: 0 },
        ]}
      />
      <Many
        url="cafe/bistro-table"
        at={[
          { p: [-2.9, 0, -2.45], r: 0 },
          { p: [2.05, 0, -2.45], r: 0 },
        ]}
      />
      <Many
        url="cafe/herb-pot"
        at={[
          { p: [-2.9, 0.75, -2.5], r: 0 },
          { p: [2.05, 0.75, -2.5], r: 0 },
        ]}
      />

      {/* ヘンディさん（入口では ケースの 前に 立ち、あとは 席に いる） */}
      {hendyStanding ? (
        <group position={HENDY_STAND.pos} rotation={[0, HENDY_STAND.yaw, 0]}>
          <Suspense fallback={null}>
            <Chibi
              config={HENDY}
              motion={line?.who === "hendy" ? "talking" : "idle"}
              expression="happy"
            />
          </Suspense>
        </group>
      ) : (
        <group position={HENDY_SEAT.pos} rotation={[0, HENDY_SEAT.yaw, 0]}>
          <Suspense fallback={null}>
            <Chibi
              config={HENDY}
              motion={line?.who === "hendy" ? "talking" : "idle"}
              seated
              expression="happy"
            />
          </Suspense>
        </group>
      )}

      {/* 店員 */}
      <Interactable
        id="waiter"
        approach={[1.15, 1.95]}
        marker={[WAITER_DOOR[0], 1.5, WAITER_DOOR[2]]}
        disabled={!showWaiter}
      >
        <group position={waiterAt} rotation={[0, atTable ? 0 : 0.7, 0]}>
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

      {/* 自分の 料理（来た あと）: 入口の サンプルと 同じ 形 */}
      {(servedGeo || servedJp) && (
        <group position={[0.26, 0.74, TABLE_Z]}>
          <mesh position={[0, 0.01, 0]}>
            <boxGeometry args={[0.36, 0.02, 0.46]} />
            <meshStandardMaterial color="#c08a56" />
          </mesh>
          {servedGeo && (
            <mesh geometry={servedGeo} material={sampleMaterial()} position={[0, 0.02, 0]} />
          )}
          {servedJp && (
            <Suspense fallback={null}>
              <JpDish dish={servedJp.dish} position={[0, 0.02, 0]} rotationY={Math.PI / 2} />
            </Suspense>
          )}
        </group>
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
      <Sign
        text={t("food.register")}
        width={0.6}
        height={0.3}
        position={[REGISTER[0], 1.75, REGISTER[2]]}
        bg="#2f7d5b"
        doubleSide
      />
      <Ready />
    </>
  );
}

/** 色の こい 板に 白い 字（ふりがなも 白）。 */
function Sign({
  text,
  width,
  height,
  position,
  rotationY = 0,
  bg = "#c8382e",
  doubleSide = false,
}: {
  text: string;
  width: number;
  height: number;
  position: V3;
  rotationY?: number;
  bg?: string;
  doubleSide?: boolean;
}) {
  return (
    <CanvasPanel
      width={width}
      height={height}
      position={position}
      rotation={[0, rotationY, 0]}
      doubleSide={doubleSide}
      fontText={text}
      draw={(ctx, w, h) => {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
        // 細い 白い ふち（はしだけ 見えても 札と 分かる）
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = h * 0.03;
        ctx.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h * 0.88);
        drawRuby(ctx, text, w / 2, h * 0.66, { size: h * 0.4, color: "#ffffff", align: "center" });
      }}
    />
  );
}

/** ケースの 中の 食品サンプル。見て いる 物は 少し 大きく して、ゆっくり 回す。 */
function SampleModel({ id, position, active }: { id: string; position: V3; active: boolean }) {
  const ref = useRef<THREE.Object3D>(null);
  const quality = useSettings((s) => s.quality);
  const jp = JP_SAMPLES[id];
  const geo = useMemo(() => (jp ? undefined : sampleGeometry(id, quality)), [id, quality, jp]);
  useFrame((_, dt) => {
    const m = ref.current;
    if (!m) return;
    const k = SAMPLE_SCALE * (active ? 1.25 : 1);
    m.scale.setScalar(m.scale.x + (k - m.scale.x) * Math.min(1, dt * 8));
    if (active) m.rotation.y += dt * 1.2;
    else m.rotation.y += (-Math.PI / 2 - m.rotation.y) * Math.min(1, dt * 6);
  });
  if (jp)
    return (
      <group ref={ref} position={position} rotation={[0, -Math.PI / 2, 0]} scale={SAMPLE_SCALE}>
        <Suspense fallback={null}>
          <JpDish dish={jp.dish} position={[0, 0, 0]} scale={jp.scale} />
        </Suspense>
      </group>
    );
  if (!geo) return null;
  return (
    <mesh
      ref={ref}
      geometry={geo}
      material={sampleMaterial()}
      position={position}
      rotation={[0, -Math.PI / 2, 0]}
      scale={SAMPLE_SCALE}
    />
  );
}
