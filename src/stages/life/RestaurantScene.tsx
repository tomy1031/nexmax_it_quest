import { useTexture } from "@react-three/drei";
import { Suspense, useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import charactersJson from "@content/characters.json";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { block, box, cyl, FLAT, merge } from "@/factory/kit";
import { drawTownView, WARM_OFFICE } from "@/factory/office-parts";
import { Many, Prop } from "@/factory/props";
import { drawRuby, FONT_FAMILY } from "@/factory/text-canvas";
import { foodById, menuFoods } from "@/lib/foods";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { Chibi } from "@/three/Chibi";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";
import { Lights, Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";

/**
 * さくら食堂（docs/design/08_ランチと飲み会.md §2）。2人がけの テーブル・かべの メニューの 札・出口の 近くの レジ。
 * 席: ヘンディさん（左）と 自分（右）が 向かい合う。店員は 入口の 近くに 立ち、fx: waiter-come で テーブルの 横へ 来る。
 * 進むのに 要る 物（メニュー・料理・レジ）は 3D の 中に 置く（VR でも 困らない。必ず守るルール10）。
 * いまは 箱で 作った 仮の 店。polyfork の 部品に 置きかえるのは 次の 作業（設計書 §4 の 4）。
 */

const LOOKS = charactersJson.characters as unknown as { id: string; look: AvatarConfig }[];
const HENDY = { ...DEFAULT_AVATAR, ...LOOKS.find((c) => c.id === "hendy")!.look, bag: false };
/** 店員（名前の 無い 人）。白い シャツと こん色の エプロンの 色。 */
const WAITER: AvatarConfig = {
  ...DEFAULT_AVATAR,
  outfit: "suit",
  figure: "f",
  hair: "#2b2019",
  hairStyle: "bob",
  height: 160,
  eyes: "smile",
  suit: "#2f4a6b",
  shirt: "#ffffff",
  tie: "#2f4a6b",
  pants: "#2c2f36",
  bag: false,
} as AvatarConfig;

const TABLE: Rect = { minX: -0.5, maxX: 0.5, minZ: -1.1, maxZ: -0.1 };
const TABLE_Z = -0.6;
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
  { key: "food.noticeOsusume", word: "osusume", y: 1.75, bg: "#b0483a" },
  { key: "food.noticeWater", word: "muryo", y: 1.35, bg: "#115c65" },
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

export function RestaurantScene() {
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
      waiter: { pos: [1.9, 1.45, 2.2], look: [2.9, 1.0, 0.1], fov: 50 },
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

  // 色の 決まり: 地は クリームの かべ・明るい 木の 床・はちみつ色の 木。さし色は 若葉と やまぶき
  const WOOD = "#e6cfa6";
  const TRIM = "#b48a60";
  /** 天井と かべ（上からの 光の かげを 落とさない。部屋の 中まで 光が 入る）。 */
  const shell = useMemo(
    () =>
      merge([
        box(8, 0.1, 7, "#fffaf0", { pos: [0, 3.0, 0] }),
        box(8, 3.0, 0.2, "#fbf2e2", { pos: [0, 1.5, -3.6] }),
        box(0.2, 3.0, 7, "#fbf2e2", { pos: [4.1, 1.5, 0] }),
        box(0.2, 3.0, 7, "#fbf2e2", { pos: [-4.1, 1.5, 0] }),
        box(8, 3.0, 0.2, "#fbf2e2", { pos: [0, 1.5, 3.6] }),
        // 天井の 木の はり（3本）
        ...[-2.2, 0, 2.2].map((z) => box(8, 0.16, 0.18, "#d9b98f", { pos: [0, 2.87, z] })),
      ]),
    [],
  );
  const geo = useMemo(
    () =>
      merge([
        // 床（明るい 木の 板。板の つなぎ目の 線を 入れる）
        box(8, 0.1, 7, "#f1e1c6", { pos: [0, -0.05, 0] }),
        ...Array.from({ length: 9 }, (_, i) =>
          box(8, 0.004, 0.03, "#dcc39c", { pos: [0, 0.002, -3.2 + i * 0.8] }),
        ),
        // かべの 下の 木の 板（4つの かべ）と、その 上の 細い 木の 線、床との 間の はば木
        box(8, 0.9, 0.05, WOOD, { pos: [0, 0.45, -3.47] }),
        box(8, 0.9, 0.05, WOOD, { pos: [0, 0.45, 3.47] }),
        box(0.05, 0.9, 7, WOOD, { pos: [3.97, 0.45, 0] }),
        box(0.05, 0.9, 7, WOOD, { pos: [-3.97, 0.45, 0] }),
        box(8, 0.06, 0.07, TRIM, { pos: [0, 0.93, -3.46] }),
        box(8, 0.06, 0.07, TRIM, { pos: [0, 0.93, 3.46] }),
        box(0.07, 0.06, 7, TRIM, { pos: [3.96, 0.93, 0] }),
        box(0.07, 0.06, 7, TRIM, { pos: [-3.96, 0.93, 0] }),
        box(8, 0.1, 0.07, TRIM, { pos: [0, 0.05, -3.45] }),
        box(8, 0.1, 0.07, TRIM, { pos: [0, 0.05, 3.45] }),
        box(0.07, 0.1, 7, TRIM, { pos: [3.95, 0.05, 0] }),
        box(0.07, 0.1, 7, TRIM, { pos: [-3.95, 0.05, 0] }),
        // 左の かべの 窓の 木の わく（外の 景色は 下の 板）と、上の やまぶき色の 短い カーテン
        box(0.06, 0.07, 1.94, TRIM, { pos: [-3.96, 2.38, -1.3] }),
        box(0.06, 0.07, 1.94, TRIM, { pos: [-3.96, 1.32, -1.3] }),
        ...[-2.24, -1.3, -0.36].map((z) => box(0.06, 1.0, 0.06, TRIM, { pos: [-3.96, 1.85, z] })),
        box(0.1, 0.05, 2.0, TRIM, { pos: [-3.93, 1.28, -1.3] }),
        ...Array.from({ length: 6 }, (_, i) =>
          box(0.03, i % 2 ? 0.2 : 0.24, 0.31, i % 2 ? "#ffd465" : "#ffc93c", {
            pos: [-3.91, i % 2 ? 2.24 : 2.22, -2.08 + i * 0.312],
          }),
        ),
        // 自分たちの テーブルの 下の 敷物（若葉色。ふちは クリーム）
        box(2.9, 0.008, 2.0, "#fff1d6", { pos: [0, 0.006, TABLE_Z] }),
        box(2.7, 0.008, 1.8, "#a9d8a6", { pos: [0, 0.01, TABLE_Z] }),
        box(2.4, 0.008, 1.5, "#c2e6bd", { pos: [0, 0.013, TABLE_Z] }),
        // 入口の 前の 小さい 敷物（やまぶき色）
        box(1.3, 0.008, 0.6, "#f2c66a", { pos: [2.3, 0.006, 2.95] }),
        box(1.1, 0.008, 0.42, "#ffe2a0", { pos: [2.3, 0.01, 2.95] }),
        // 左の かべの 手前と 右の かべの 絵（木の わく。若葉・やまぶき・空色）
        ...(
          [
            [1.5, 1.85, 0.5, 0.4, "#c2e6bd", "#8fcf9b"],
            [2.15, 1.75, 0.36, 0.5, "#ffe9b0", "#ffc93c"],
          ] as const
        ).flatMap(([z, y, ww, hh, base, spot]) => [
          box(0.03, hh + 0.08, ww + 0.08, TRIM, { pos: [-3.975, y, z] }),
          box(0.035, hh, ww, base, { pos: [-3.972, y, z] }),
          box(0.04, hh * 0.4, ww * 0.5, spot, { pos: [-3.97, y - hh * 0.12, z] }),
        ]),
        box(0.03, 0.48, 0.62, TRIM, { pos: [3.975, 1.9, 2.4] }),
        box(0.035, 0.4, 0.54, "#d9f0fb", { pos: [3.972, 1.9, 2.4] }),
        box(0.04, 0.16, 0.54, "#a9d8a6", { pos: [3.97, 1.78, 2.4] }),
        // 2人がけの テーブル（木の 天板と 4本の 足）
        block(1.0, 0.06, 1.0, "#dcb98c", { pos: [0, 0.68, TABLE_Z] }),
        ...[-0.42, 0.42].flatMap((x) =>
          [-0.42, 0.42].map((z) => block(0.07, 0.68, 0.07, TRIM, { pos: [x, 0, TABLE_Z + z] })),
        ),
        // お水（2つ）と おしぼり（2つ）
        block(0.07, 0.11, 0.07, "#cfeaf7", { pos: [-0.3, 0.74, TABLE_Z + 0.3] }),
        block(0.07, 0.11, 0.07, "#cfeaf7", { pos: [0.3, 0.74, TABLE_Z + 0.3] }),
        block(0.08, 0.03, 0.18, "#ffffff", { pos: [-0.32, 0.74, TABLE_Z - 0.32] }),
        block(0.08, 0.03, 0.18, "#ffffff", { pos: [0.32, 0.74, TABLE_Z - 0.32] }),
        // ヘンディさんの 料理（おぼんと 皿）
        block(0.34, 0.02, 0.44, "#8a6244", { pos: [-0.26, 0.74, TABLE_Z] }),
        block(0.2, 0.03, 0.2, "#fffaf0", { pos: [-0.26, 0.76, TABLE_Z] }),
        block(0.14, 0.05, 0.14, "#c98a3c", { pos: [-0.26, 0.79, TABLE_Z] }),
        // テーブルの 上の 明かり（紙の かさ。天井から 下げる）
        ...LAMPS.flatMap(([x, z]) => [
          cyl(0.008, 0.45, "#8a6244", { pos: [x, 2.72, z] }),
          cyl(0.17, 0.2, "#fff1cf", { pos: [x, 2.42, z] }, 10),
          cyl(0.1, 0.03, TRIM, { pos: [x, 2.53, z] }, 10),
        ]),
        // 入口: 木の 引き戸と、のれん（若葉色の 布 3まい。下に クリームの 線）
        box(1.5, 2.15, 0.05, "#fbf1dc", { pos: [2.3, 1.08, 3.48] }),
        ...[1.55, 2.3, 3.05].map((x) => box(0.06, 2.15, 0.07, TRIM, { pos: [x, 1.08, 3.46] })),
        box(1.5, 0.06, 0.07, TRIM, { pos: [2.3, 1.1, 3.46] }),
        block(1.6, 0.05, 0.05, "#8a6244", { pos: [2.3, 2.25, 3.4] }),
        ...[1.82, 2.3, 2.78].map((x) => box(0.45, 0.5, 0.02, "#5aa878", { pos: [x, 2.0, 3.4] })),
        ...[1.82, 2.3, 2.78].map((x) => box(0.45, 0.04, 0.024, "#fff1d6", { pos: [x, 1.8, 3.4] })),
      ]),
    [],
  );

  const waiterAt = atTable ? WAITER_TABLE : WAITER_DOOR;

  return (
    <>
      <Lights preset="room" />
      <color attach="background" args={["#f8efdc"]} />
      <mesh geometry={shell} material={FLAT} userData={{ shadowSet: true }} receiveShadow />
      <mesh geometry={geo} material={FLAT} />
      {/* 左の かべの 窓の 外（空色の 空と 明るい 町） */}
      <CanvasPanel
        width={1.88}
        height={1.0}
        position={[-3.985, 1.85, -1.3]}
        rotation={[0, Math.PI / 2, 0]}
        emissive
        draw={(ctx, w, h) => drawTownView(ctx, w, h, { buildings: 6 })}
      />
      <WalkSurface size={[8, 7]} center={[0, 0]} />

      {/* 店の 名前（おくの かべ） */}
      <CanvasPanel
        width={2.6}
        height={0.6}
        position={[0, 2.5, -3.47]}
        fontText={t("food.sign")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#a84a3c";
          ctx.fillRect(0, 0, w, h);
          ctx.strokeStyle = "#ffe2a0";
          ctx.lineWidth = h * 0.05;
          ctx.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14);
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
            ctx.strokeStyle = "#a87c54";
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
      <Prop url="cafe/olive-tree" recolor={WARM_OFFICE} position={[3.35, 0, -3.0]} scale={0.85} />
      <Prop url="home/plant" recolor={WARM_OFFICE} position={[3.6, 0, 3.0]} scale={0.8} />
      <Prop url="home/plant" recolor={WARM_OFFICE} position={[0.9, 0, 3.1]} scale={0.7} />
      <Prop url="station/wall-clock" position={[3.98, 0, -0.5]} rotationY={-Math.PI / 2} />
      <Prop url="cafe/menu-board" position={[3.95, 0, 1.0]} rotationY={-Math.PI / 2} />
      <Many
        url="cafe/sconce"
        at={[
          { p: [3.95, 0, -1.9], r: -Math.PI / 2 },
          { p: [-3.95, 0, -3.0], r: Math.PI / 2 },
          { p: [-3.95, 0, 0.45], r: Math.PI / 2 },
          { p: [-2.6, 0, 3.45], r: Math.PI },
        ]}
      />

      {/* おくの カウンター（料理が 出て くる 所）と、その 上の 物 */}
      <Many
        url="cafe/counter"
        recolor={WARM_OFFICE}
        at={[
          { p: [-0.9, 0, -3.08], r: 0 },
          { p: [1.1, 0, -3.08], r: 0 },
        ]}
      />
      <Prop url="cafe/tray" position={[-1.3, 0.95, -3.05]} />
      <Prop url="cafe/carafe" position={[-0.5, 0.95, -3.0]} />
      <Prop url="cafe/herb-pot" position={[0.3, 0.95, -3.1]} />
      <Prop url="cafe/lantern" position={[1.0, 0.95, -3.0]} />
      <Prop url="cafe/tray" position={[1.7, 0.95, -3.05]} />

      {/* レジ（出口の 近く） */}
      <Prop
        url="cafe/counter"
        recolor={WARM_OFFICE}
        position={[REGISTER[0], 0, REGISTER[2]]}
        rotationY={Math.PI}
      />
      <Prop url="cafe/pos" position={[REGISTER[0], 0.95, REGISTER[2]]} rotationY={Math.PI} />
      <Prop url="cafe/herb-pot" position={[REGISTER[0] - 0.75, 0.95, REGISTER[2]]} />

      {/* 自分たちの テーブルの 上（しょうゆ などの 入れ物・水さし） */}
      <Prop url="cafe/caddy" position={[0, 0.74, TABLE_Z - 0.4]} />
      <Prop url="cafe/carafe" position={[0, 0.74, TABLE_Z + 0.4]} />

      {/* いす */}
      <Prop url="cafe/bistro-chair" position={HENDY_SEAT.pos} rotationY={Math.PI / 2} />
      <Prop url="cafe/bistro-chair" position={MY_SEAT.pos} rotationY={-Math.PI / 2} />

      {/* 左の かべの 長いすの 席（2つ）と、右の おくの テーブル */}
      <Many
        url="cafe/banquette"
        recolor={WARM_OFFICE}
        at={[
          { p: [-3.62, 0, -2.3], r: Math.PI / 2 },
          { p: [-3.62, 0, -0.3], r: Math.PI / 2 },
        ]}
      />
      <Many
        url="cafe/bistro-table"
        recolor={WARM_OFFICE}
        at={[
          { p: [-2.95, 0, -2.3], r: 0 },
          { p: [-2.95, 0, -0.3], r: 0 },
          { p: [2.9, 0, -2.25], r: 0 },
        ]}
      />
      <Many
        url="cafe/bistro-chair"
        at={[
          { p: [-2.3, 0, -2.3], r: -Math.PI / 2 },
          { p: [-2.3, 0, -0.3], r: -Math.PI / 2 },
          { p: [2.25, 0, -2.25], r: Math.PI / 2 },
          { p: [3.55, 0, -2.25], r: -Math.PI / 2 },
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

      {/* テーブルの メニュー（押すと 絵つきの メニューが 開く） */}
      {!menuGone && (
        <Interactable
          id="menu"
          approach={[MY_SEAT.pos[0], TABLE_Z]}
          marker={[0.22, 1.15, TABLE_Z]}
          disabled={!showMenu}
        >
          <group position={[0.22, 0.86, TABLE_Z]} rotation={[-0.35, -Math.PI / 2, 0]}>
            <mesh position={[0, 0, -0.012]}>
              <boxGeometry args={[0.34, 0.26, 0.02]} />
              <meshStandardMaterial color="#a84a3c" />
            </mesh>
            <CanvasPanel
              width={0.3}
              height={0.22}
              fontText={t("food.menuSign")}
              draw={(ctx, w, h) => {
                ctx.fillStyle = "#fffaf0";
                ctx.fillRect(0, 0, w, h);
                drawRuby(ctx, t("food.menuSign"), w / 2, h * 0.6, {
                  size: h * 0.3,
                  color: "#3b2c23",
                  align: "center",
                });
              }}
            />
          </group>
        </Interactable>
      )}

      {/* 自分の 料理（来た あと。絵が 無い 間は 絵文字の 板） */}
      {served && food && (
        <group position={[0.26, 0.74, TABLE_Z]}>
          <mesh position={[0, 0.01, 0]}>
            <boxGeometry args={[0.34, 0.02, 0.44]} />
            <meshStandardMaterial color="#8a6244" />
          </mesh>
          {food.img && (
            <Suspense fallback={null}>
              <FoodPhoto img={food.img} />
            </Suspense>
          )}
          {!food.img && (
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
      <CanvasPanel
        width={0.6}
        height={0.3}
        position={[REGISTER[0], 1.75, REGISTER[2]]}
        doubleSide
        fontText={t("food.register")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#115c65";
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
