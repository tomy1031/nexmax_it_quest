import { useTexture } from "@react-three/drei";
import { Suspense, useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import charactersJson from "@content/characters.json";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { block, box, FLAT, merge } from "@/factory/kit";
import { Prop } from "@/factory/props";
import { drawRuby, FONT_FAMILY } from "@/factory/text-canvas";
import { foodById, menuFoods } from "@/lib/foods";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { Chibi } from "@/three/Chibi";
import { Interactable } from "@/three/Interactable";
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
// 入口から 入って すぐ 前に 立つ。テーブルでは、ネクマックスと 重ならない おくの 側に 立つ
const WAITER_DOOR: V3 = [2.3, 0, 0.3];
const WAITER_TABLE: V3 = [0, 0, -1.75];
const REGISTER: V3 = [-2.9, 0, 2.5];

const WALK: Rect[] = [{ minX: -3.7, maxX: 3.7, minZ: -3.2, maxZ: 3.2 }];
const BLOCKS: Rect[] = [
  TABLE,
  { minX: -1.25, maxX: -0.75, minZ: -0.85, maxZ: -0.35 },
  { minX: 0.75, maxX: 1.25, minZ: -0.85, maxZ: -0.35 },
  { minX: -3.7, maxX: -2.2, minZ: 2.2, maxZ: 2.9 },
];

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

export function RestaurantScene() {
  useSceneLayout({
    anchors: {
      // カメラが かべの 外に 出ない ように、入口から 少し 入った 所から 始める
      door: { pos: [2.3, 0, 2.0], yaw: Math.PI },
      "my-seat": { pos: MY_SEAT.pos, yaw: MY_SEAT.yaw },
      "my-seat-stand": { pos: [1.7, 0, TABLE_Z], yaw: -Math.PI / 2 },
    },
    walk: WALK,
    blocks: BLOCKS,
    shots: {
      waiter: { pos: [1.5, 1.45, 2.4], look: [2.3, 1.0, 0.3], fov: 50 },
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

  const geo = useMemo(
    () =>
      merge([
        // 床・天井・かべ
        box(8, 0.1, 7, "#c9a57a", { pos: [0, -0.05, 0] }),
        box(8, 0.1, 7, "#fbf3e2", { pos: [0, 3.0, 0] }),
        box(8, 3.0, 0.2, "#f6e9d2", { pos: [0, 1.5, -3.6] }),
        box(0.2, 3.0, 7, "#f6e9d2", { pos: [4.1, 1.5, 0] }),
        box(0.2, 3.0, 7, "#f6e9d2", { pos: [-4.1, 1.5, 0] }),
        box(8, 3.0, 0.2, "#f6e9d2", { pos: [0, 1.5, 3.6] }),
        // かべの 下の 木の 板
        box(8, 0.9, 0.05, "#a8794c", { pos: [0, 0.45, -3.47] }),
        // 2人がけの テーブル
        block(1.0, 0.06, 1.0, "#b98554", { pos: [0, 0.68, TABLE_Z] }),
        block(0.14, 0.68, 0.14, "#7d5a3a", { pos: [0, 0, TABLE_Z] }),
        // お水（2つ）と おしぼり（2つ）
        block(0.07, 0.11, 0.07, "#cfeaf7", { pos: [-0.3, 0.74, TABLE_Z + 0.3] }),
        block(0.07, 0.11, 0.07, "#cfeaf7", { pos: [0.3, 0.74, TABLE_Z + 0.3] }),
        block(0.08, 0.03, 0.18, "#ffffff", { pos: [-0.32, 0.74, TABLE_Z - 0.32] }),
        block(0.08, 0.03, 0.18, "#ffffff", { pos: [0.32, 0.74, TABLE_Z - 0.32] }),
        // ヘンディさんの 料理（おぼんと 皿）
        block(0.34, 0.02, 0.44, "#5b4030", { pos: [-0.26, 0.74, TABLE_Z] }),
        block(0.2, 0.03, 0.2, "#fffaf0", { pos: [-0.26, 0.76, TABLE_Z] }),
        block(0.14, 0.05, 0.14, "#c98a3c", { pos: [-0.26, 0.79, TABLE_Z] }),
        // ほかの テーブル（おくに 2つ）
        ...[-2.6, 2.6].flatMap((x) => [
          block(1.0, 0.06, 1.0, "#b98554", { pos: [x, 0.68, -2.3] }),
          block(0.14, 0.68, 0.14, "#7d5a3a", { pos: [x, 0, -2.3] }),
        ]),
        // レジの 台
        block(1.2, 0.95, 0.6, "#8c6646", { pos: [REGISTER[0], 0, REGISTER[2]] }),
        block(0.34, 0.22, 0.3, "#2f343c", { pos: [REGISTER[0], 0.95, REGISTER[2]] }),
        // 入口の のれんの 棒
        block(1.5, 0.05, 0.05, "#5b4030", { pos: [2.3, 2.25, 3.45] }),
      ]),
    [],
  );

  const waiterAt = atTable ? WAITER_TABLE : WAITER_DOOR;

  return (
    <>
      <Lights preset="room" />
      <color attach="background" args={["#f3e6cf"]} />
      <mesh geometry={geo} material={FLAT} />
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

      <Prop url="home/plant" position={[3.6, 0, -3.1]} />
      <Prop url="home/plant" position={[3.6, 0, 3.0]} scale={0.8} />
      <Prop url="station/wall-clock" position={[3.98, 0, -0.5]} rotationY={-Math.PI / 2} />

      {/* いす */}
      <Prop url="office/seminar-chair" position={HENDY_SEAT.pos} rotationY={Math.PI / 2} />
      <Prop url="office/seminar-chair" position={MY_SEAT.pos} rotationY={-Math.PI / 2} />
      {[-2.6, 2.6].flatMap((x) => [
        <Prop
          key={`a${x}`}
          url="office/seminar-chair"
          position={[x - 1.0, 0, -2.3]}
          rotationY={Math.PI / 2}
        />,
        <Prop
          key={`b${x}`}
          url="office/seminar-chair"
          position={[x + 1.0, 0, -2.3]}
          rotationY={-Math.PI / 2}
        />,
      ])}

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
              <meshStandardMaterial color="#7a2e2e" />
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
            <meshStandardMaterial color="#5b4030" />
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
