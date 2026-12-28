import { LifeFinish } from "./LifeFinish";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { PartsArt } from "@/factory/art-parts";
import { FLAT, glowMaterial } from "@/factory/kit";
import { Prop } from "@/factory/props";
import { drawRuby } from "@/factory/text-canvas";
import { ShopOutside } from "@/factory/shop-street";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { onFx } from "@/stages/events";
import { ShopLight } from "@/stages/life/ShopLight";
import { MARKET_LIGHT } from "@/stages/life/shop-light-plans";
import {
  BACK_FRONT_Z,
  BASKET_STACK,
  basketGeometry,
  BENTO_Z,
  bentoGeometry,
  CASHIER_POS,
  CHICKEN_POS,
  CHICKEN_Z,
  chickenGeometry,
  COUNTER_X,
  COUNTER_Y,
  DELI_DECK_Y,
  DELI_FRONT_X,
  DOOR_H,
  DOOR_LEAF_W,
  DOOR_X,
  DOOR_Z,
  doorLeafGeometry,
  EGG_POS,
  EGG_X,
  eggOneGeometry,
  eggShelfGeometry,
  FRONT_Z,
  lightGeometry,
  MEAT_FRONT_X,
  myBagGeometry,
  REGI_SCREEN,
  ROOM_D,
  ROOM_W,
  roomGeometry,
  SACKER_X,
  SACKER_Y,
  SELF_Z,
  SUPER_BLOCKS,
  SUPER_WALK,
  YOGURT_POS,
  YOGURT_X,
  yogurtPairGeometry,
  yogurtShelfGeometry,
} from "@/stages/life/supermarket-parts";
import { usePlay } from "@/stages/play-store";
import { Chibi } from "@/three/Chibi";
import { npcLook } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, Shot, V3 } from "@/three/layout";
import { player } from "@/three/player";

/**
 * スーパー（日曜日の 午後 → 夕方）。docs/design/08_ランチと飲み会.md §5。
 * 部屋: x -6〜6・z -4.5〜4.5。入口は 手前（+z）の ガラスの かべの 右の 自動ドア。形は supermarket-parts.ts。
 * 進むのに 要る 字（値段の 札・シール・レジの 札・金額）は 3D の 中に 書く（必ず守るルール10）。
 *
 * 台本との 約束:
 *   地点: door・aisle・registers／アップ: meat・yogurt・eggs・stock-clerk・deli・signs・cashier
 *   押せる 物: kago・meat・yogurt・eggs・stock-clerk・deli・cashier・sacker・door-out
 *   演出（fx）: basket・add-meat・add-yogurt・add-eggs・add-bento・evening・stickers・on-counter・register-total・paid・pack
 */

type Item = "meat" | "yogurt" | "eggs" | "bento";
type Carry = "none" | "basket" | "counter" | "bag";

/** 復習で とちゅうの 場面から 始める ときの 見た目（その 時点で すんで いる fx）。 */
const DONE_AT: Record<string, string[]> = {
  "s02-find": ["basket", "add-meat", "add-yogurt"],
  "s03-register": [
    "basket",
    "add-meat",
    "add-yogurt",
    "add-eggs",
    "evening",
    "stickers",
    "add-bento",
  ],
};

/** レジの 合計（とり肉 594円・ヨーグルト 2こ 324円・卵 248円・半額の お弁当 249円。全部 税込）。台本の セリフと 同じ。 */
const TOTAL = "1,415";

/** 店員さん（名前の 無い 人）。赤い エプロンの 色の 制服。 */
const STAFF = (hair: string, figure: "m" | "f", own: Partial<AvatarConfig>): AvatarConfig =>
  ({
    ...DEFAULT_AVATAR,
    outfit: "casual",
    casualStyle: "apron",
    figure,
    hair,
    height: figure === "f" ? 158 : 170,
    coat: "#d9534f",
    coat2: "#fff6e8",
    suit: "#d9534f",
    shirt: "#ffffff",
    tie: "#ffffff",
    pants: "#2c2f36",
    bag: false,
    bagStyle: "none",
    ...own,
  }) as AvatarConfig;
const CASHIER = STAFF("#2b2019", "f", { hairStyle: "ponytail", eyes: "softRound", mouth: "open" });
const STOCKER = STAFF("#3a2a1f", "m", {
  hairStyle: "side",
  eyes: "softSmall",
  eyebrow: "thick",
  glasses: true,
  glassesStyle: "square",
});
/** 品出しを して いる 店員さんの 場所（右の 通路）。 */
const STOCKER_POS: V3 = [1.45, 0, -1.3];

/** ほかの 客（名前の 無い 人）。サッカー台で 袋に 入れて いる 人・野菜を 見て いる 人・おくの 人。 */
const CUSTOMERS: { look: AvatarConfig; pos: V3; yaw: number }[] = [
  { look: { ...npcLook(4, "casual"), bag: false }, pos: [-4.95, 0, 2.55], yaw: -Math.PI / 2 },
  { look: { ...npcLook(9, "casual"), bag: true }, pos: [4.25, 0, 0.1], yaw: Math.PI / 2 },
  { look: { ...npcLook(1, "casual"), bag: false }, pos: [-3.5, 0, -3.25], yaw: Math.PI },
];

/** 立つ 所。 */
const DOOR_STAND: V3 = [DOOR_X, 0, 2.3];
const AISLE_STAND: V3 = [2.0, 0, 0.3];
const REGI_STAND: V3 = [-1.6, 0, 0.95];

const BLOCKS: Rect[] = [
  ...SUPER_BLOCKS,
  ...[...CUSTOMERS.map((c) => c.pos), STOCKER_POS].map((p) => ({
    minX: p[0] - 0.25,
    maxX: p[0] + 0.25,
    minZ: p[2] - 0.25,
    maxZ: p[2] + 0.25,
  })),
  // 品出しの 段ボール
  { minX: 0.85, maxX: 1.2, minZ: -1.75, maxZ: -1.35 },
];

/**
 * 札の アップ（札を 画面の 右 3分の1 に 出す）。tag = 札の まん中・n = 札の 向き（XZ）。
 * 選ぶ 問題の 画面は まん中に 出るので、札が その うしろに かくれない（読みながら 選べる）。
 */
function sideShot(tag: V3, n: [number, number], up = 0.48): Shot {
  const d = 2.0;
  const side = d * Math.tan(0.52);
  // カメラの 右 = (-n) × 上 = (n.z, -n.x)（XZ）
  const rx = n[1];
  const rz = -n[0];
  const pos: V3 = [tag[0] + n[0] * d, tag[1] + up, tag[2] + n[1] * d];
  const flat = Math.hypot(d, side);
  const lookY = pos[1] - flat * (up / d);
  return { pos, look: [tag[0] - rx * side, lookY, tag[2] - rz * side], fov: 50 };
}

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

/** 値段の 札を かく（白い 札・左に 名前・右に 赤い 大きい 数）。 */
function drawCard(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#fffdf6";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#d9534f";
  ctx.lineWidth = h * 0.05;
  ctx.strokeRect(0, 0, w, h);
}
const INK = "#3b2c23";
const RED = "#c8382e";
const GRAY = "#6b5b50";

export function SupermarketScene() {
  useSceneLayout({
    anchors: {
      door: { pos: DOOR_STAND, yaw: Math.PI },
      // 卵を さがす 場面から 始める ときに 立つ 所（右の 通路。店員さんが 正面に 見える）
      aisle: { pos: AISLE_STAND, yaw: Math.PI },
      // レジの 場面（レジと セルフレジの 札が 正面に 見える）
      registers: { pos: REGI_STAND, yaw: 0 },
    },
    walk: SUPER_WALK,
    blocks: BLOCKS,
    shots: {
      // 値段の 札は、選ぶ 問題の 画面（まん中）に かくれない ように、画面の 右に 出す
      meat: sideShot([MEAT_FRONT_X - 0.3, 0.88, CHICKEN_Z], [1, 0]),
      yogurt: sideShot([YOGURT_X, 1.07, BACK_FRONT_Z + 0.045], [0, 1]),
      eggs: sideShot([EGG_X, 0.84, BACK_FRONT_Z + 0.045], [0, 1]),
      // 店員さんの 横から（前に 立つ 自分と ならんで 見える）
      "stock-clerk": {
        pos: [3.3, 1.45, -0.7],
        look: [STOCKER_POS[0], 0.9, STOCKER_POS[2] + 0.35],
        fov: 46,
      },
      deli: sideShot([DELI_FRONT_X - 0.015, 0.72, BENTO_Z], [-1, 0], 0.7),
      // セルフレジの 札は 画面の 上の まん中（選ぶ 問題の 画面の 上）に 出す
      signs: { pos: [-3.4, 1.35, -0.4], look: [-3.3, 1.06, SELF_Z - 0.2], fov: 50 },
      // かごの 横から、店員の 顔と 金額の 画面が いっしょに 見える
      cashier: { pos: [-1.9, 1.95, 2.3], look: [0.1, 0.95, CASHIER_POS[2]], fov: 50 },
    },
    camera: { mode: "follow", distance: 3.6, height: 2.4 },
    bounds: { minX: -5.85, maxX: 5.85, minZ: -4.35, maxZ: 4.3, maxY: 3.05 },
    showPlayer: true,
  });

  const line = usePlay((s) => s.line);
  const done = useMemo(() => DONE_AT[usePlay.getState().sectionId] ?? [], []);
  const [carry, setCarry] = useState<Carry>(() => (done.includes("basket") ? "basket" : "none"));
  const [items, setItems] = useState<Item[]>(() =>
    (["meat", "yogurt", "eggs", "bento"] as const).filter((i) => done.includes(`add-${i}`)),
  );
  const [evening, setEvening] = useState(() => done.includes("evening"));
  const [stickers, setStickers] = useState(() => done.includes("stickers"));
  const [total, setTotal] = useState(false);
  const [packed, setPacked] = useState(false);

  useEffect(
    () =>
      onFx((id) => {
        if (id === "basket" || id === "paid") setCarry("basket");
        if (id.startsWith("add-")) {
          const it = id.slice(4) as Item;
          setItems((l) => (l.includes(it) ? l : [...l, it]));
        }
        if (id === "evening") setEvening(true);
        if (id === "stickers") setStickers(true);
        if (id === "on-counter") setCarry("counter");
        if (id === "register-total") setTotal(true);
        if (id === "pack") {
          setCarry("bag");
          setPacked(true);
        }
      }),
    [],
  );

  const showKago = useWaiting("kago");
  const showMeat = useWaiting("meat");
  const showYogurt = useWaiting("yogurt");
  const showEggs = useWaiting("eggs");
  const showStocker = useWaiting("stock-clerk");
  const showDeli = useWaiting("deli");
  const showCashier = useWaiting("cashier");
  const showSacker = useWaiting("sacker");
  const showDoor = useWaiting("door-out");

  const room = useMemo(() => roomGeometry(), []);
  const lights = useMemo(() => lightGeometry(), []);
  const chicken = useMemo(() => chickenGeometry(), []);
  const yogurtShelf = useMemo(() => yogurtShelfGeometry(), []);
  const eggShelf = useMemo(() => eggShelfGeometry(), []);
  const bento = useMemo(() => bentoGeometry(), []);
  const lightMat = useMemo(() => glowMaterial("#ffffff", 1), []);
  const glassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#d6eefa",
        transparent: true,
        opacity: 0.16,
        roughness: 0.15,
        depthWrite: false,
      }),
    [],
  );
  useEffect(
    () => () => {
      for (const g of [room, lights, chicken, yogurtShelf, eggShelf, bento]) g.dispose();
      lightMat.dispose();
      glassMat.dispose();
    },
    [room, lights, chicken, yogurtShelf, eggShelf, bento, lightMat, glassMat],
  );

  const sign = t("supermarket.sign");
  const yen = t("supermarket.yen");

  return (
    <>
      {/* 白くて 明るい 店の 明かり（夕方は 外が 暗く なり、窓の 外が オレンジ） */}
      <hemisphereLight args={["#fffaf0", "#f4e8d8", 1.42]} />
      <directionalLight
        position={[-4, 8, 5]}
        intensity={1.5}
        color={evening ? "#ffe0bc" : "#fff4e2"}
      />
      <ambientLight intensity={0.34} color="#eaf2ff" />
      <pointLight position={[-2, 2.8, -0.6]} intensity={6} distance={10} color="#f8fbff" />
      <pointLight position={[4.5, 1.75, 0.9]} intensity={5} distance={5.5} color="#ffcf8a" />
      <color attach="background" args={[evening ? "#3a2f55" : "#b8e8ff"]} />
      <ShopOutside front={FRONT_Z} evening={evening} seed={41} />
      <mesh geometry={room} material={FLAT} />
      <PartsArt geo={room} />
      <LifeFinish kind="market" />
      <ShopLight plan={MARKET_LIGHT} />
      <mesh geometry={lights} material={lightMat} raycast={() => null} />
      <WalkSurface size={[ROOM_W, ROOM_D]} center={[0, 0]} />

      <AutoDoor glass={glassMat} />

      {/* 店の 名前（おくの かべ。赤い 板に 白い 字） */}
      <CanvasPanel
        width={3.2}
        height={0.52}
        position={[-1.8, 2.72, -4.485]}
        fontText={sign}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#c8382e";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, h * 0.9, w, h * 0.04);
          drawRuby(ctx, sign, w / 2, h * 0.72, {
            size: h * 0.46,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
      <WordSpot
        word="supermarket"
        position={[-1.8, 2.72, -4.45]}
        size={[3.2, 0.52]}
        marker={[0.05, 2.72, -4.4]}
      />

      {/* 天井から 下げた 売り場の 札（こい 色の 板に 白い 字。両面） */}
      <AreaSign k="supermarket.area.meat" pos={[-4.0, 2.6, -1.0]} w={0.9} bg="#b8402f" />
      {/* 牛乳・ヨーグルトの 札は 冷蔵庫の 上に 立てる（天井から 下げると、おくの かべの 店の 名前を かくす） */}
      <AreaSign k="supermarket.area.dairy" pos={[-1.5, 2.22, -3.86]} w={1.8} bg="#2f6fb0" />
      <AreaSign k="supermarket.area.eggs" pos={[3.0, 2.6, -3.4]} w={0.9} bg="#b9772f" />
      <WordSpot word="tamago" position={[3.0, 2.6, -3.37]} size={[0.9, 0.36]} markerUp={-0.62} />
      <AreaSign
        k="supermarket.area.deli"
        pos={[5.6, 2.55, -2.2]}
        w={1.9}
        bg="#b9772f"
        rotY={-Math.PI / 2}
      />
      <AreaSign
        k="supermarket.area.veg"
        pos={[5.6, 2.55, 0.9]}
        w={0.9}
        bg="#3f8a4b"
        rotY={-Math.PI / 2}
      />

      {/* レジの 上の 札（セルフレジは カードのみ・店員さんの レジは 現金と カード） */}
      <RegiSign
        pos={[-3.4, 2.4, SELF_Z - 0.2]}
        w={1.7}
        top="supermarket.sign.self"
        sub="supermarket.sign.cardOnly"
        bg="#2c5f8a"
      />
      <WordSpot
        word="self-regi"
        position={[-3.4, 2.4, SELF_Z - 0.24]}
        size={[1.7, 0.56]}
        rotationY={Math.PI}
        markerUp={-0.95}
      />
      <RegiSign
        pos={[COUNTER_X, 2.4, 2.6]}
        w={1.3}
        top="supermarket.sign.regi"
        sub="supermarket.sign.cashCard"
        bg="#2c7a55"
      />

      {/* 肉: とり肉の パック（押して 決める）と 値段の 札 */}
      <Interactable
        id="meat"
        approach={[-4.55, CHICKEN_Z - 0.75]}
        marker={[-5.15, 1.45, CHICKEN_Z]}
        disabled={!showMeat}
      >
        {[-0.24, 0, 0.24].map((dz) => (
          <mesh
            key={dz}
            geometry={chicken}
            material={FLAT}
            position={[CHICKEN_POS[0] + (dz === 0 ? 0.1 : 0), CHICKEN_POS[1], CHICKEN_POS[2] + dz]}
            rotation={[0, Math.PI / 2, 0]}
          />
        ))}
        <mesh position={[-5.35, 1.12, CHICKEN_Z]}>
          <boxGeometry args={[0.7, 0.34, 0.85]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <CanvasPanel
        width={0.6}
        height={0.27}
        position={[MEAT_FRONT_X - 0.3, 0.88, CHICKEN_Z]}
        rotation={[0, Math.PI / 2, 0]}
        fontText={`${t("supermarket.tag.chicken")}${t("supermarket.tag.pack")}${t("supermarket.tag.zeikomi")}${yen}`}
        draw={(ctx, w, h) => {
          drawCard(ctx, w, h);
          drawRuby(ctx, t("supermarket.tag.chicken"), w * 0.05, h * 0.42, {
            size: h * 0.2,
            color: INK,
            align: "left",
          });
          drawRuby(ctx, "100g", w * 0.05, h * 0.62, { size: h * 0.17, color: INK, align: "left" });
          drawRuby(ctx, "198", w * 0.8, h * 0.6, { size: h * 0.46, color: RED, align: "right" });
          drawRuby(ctx, yen, w * 0.95, h * 0.6, { size: h * 0.2, color: RED, align: "right" });
          drawRuby(ctx, t("supermarket.tag.zeikomi"), w * 0.95, h * 0.33, {
            size: h * 0.12,
            color: GRAY,
            align: "right",
          });
          ctx.fillStyle = "#fff3b8";
          ctx.fillRect(w * 0.025, h * 0.7, w * 0.95, h * 0.27);
          drawRuby(ctx, `${t("supermarket.tag.pack")}  300g  594${yen}`, w / 2, h * 0.92, {
            size: h * 0.15,
            color: INK,
            align: "center",
          });
        }}
      />

      {/* 牛乳・ヨーグルト: ヨーグルト（押して 決める）と「2こで 300円」の 札 */}
      <Interactable
        id="yogurt"
        approach={[YOGURT_X + 0.75, -3.35]}
        marker={[YOGURT_X, 1.62, -4.0]}
        disabled={!showYogurt}
      >
        <mesh geometry={yogurtShelf} material={FLAT} position={YOGURT_POS} />
        <mesh position={[YOGURT_X, 1.33, -4.1]}>
          <boxGeometry args={[0.85, 0.3, 0.4]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <CanvasPanel
        width={0.62}
        height={0.3}
        position={[YOGURT_X, 1.07, BACK_FRONT_Z + 0.045]}
        fontText={`${t("supermarket.tag.yogurt")}${t("supermarket.tag.one")}${t("supermarket.tag.two")}${t("supermarket.tag.zeinuki")}${t("supermarket.tag.zeikomi")}${yen}`}
        draw={(ctx, w, h) => {
          drawCard(ctx, w, h);
          drawRuby(ctx, t("supermarket.tag.yogurt"), w * 0.05, h * 0.3, {
            size: h * 0.15,
            color: INK,
            align: "left",
          });
          drawRuby(ctx, `${t("supermarket.tag.one")} 160${yen}`, w * 0.95, h * 0.3, {
            size: h * 0.13,
            color: GRAY,
            align: "right",
          });
          drawRuby(ctx, t("supermarket.tag.two"), w * 0.05, h * 0.72, {
            size: h * 0.2,
            color: INK,
            align: "left",
          });
          drawRuby(ctx, "300", w * 0.66, h * 0.74, { size: h * 0.4, color: RED, align: "right" });
          drawRuby(ctx, yen, w * 0.75, h * 0.74, { size: h * 0.17, color: RED, align: "right" });
          // 「税抜」は 白い 字の 赤い 小さい 箱
          ctx.fillStyle = RED;
          ctx.fillRect(w * 0.77, h * 0.5, w * 0.19, h * 0.26);
          drawRuby(ctx, t("supermarket.tag.zeinuki"), w * 0.865, h * 0.7, {
            size: h * 0.13,
            color: "#ffffff",
            align: "center",
          });
          drawRuby(ctx, `( ${t("supermarket.tag.zeikomi")} 324${yen} )`, w * 0.95, h * 0.94, {
            size: h * 0.12,
            color: INK,
            align: "right",
          });
        }}
      />
      <WordSpot
        word="zeikomi"
        position={[YOGURT_X, 1.07, BACK_FRONT_Z + 0.07]}
        size={[0.62, 0.3]}
        marker={[YOGURT_X + 0.42, 1.02, BACK_FRONT_Z + 0.1]}
      />

      {/* 卵（押して 決める）と 値段の 札 */}
      <Interactable
        id="eggs"
        approach={[EGG_X + 0.75, -3.35]}
        marker={[EGG_X, 1.28, -4.0]}
        disabled={!showEggs}
      >
        <mesh geometry={eggShelf} material={FLAT} position={EGG_POS} />
        <mesh position={[EGG_X, 1.0, -4.1]}>
          <boxGeometry args={[0.8, 0.26, 0.4]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <CanvasPanel
        width={0.52}
        height={0.22}
        position={[EGG_X, 0.84, BACK_FRONT_Z + 0.045]}
        fontText={`${t("supermarket.tag.eggs")}${t("supermarket.tag.zeikomi")}${yen}`}
        draw={(ctx, w, h) => {
          drawCard(ctx, w, h);
          drawRuby(ctx, t("supermarket.tag.eggs"), w * 0.05, h * 0.72, {
            size: h * 0.22,
            color: INK,
            align: "left",
          });
          drawRuby(ctx, "248", w * 0.82, h * 0.76, { size: h * 0.48, color: RED, align: "right" });
          drawRuby(ctx, yen, w * 0.95, h * 0.76, { size: h * 0.2, color: RED, align: "right" });
          drawRuby(ctx, t("supermarket.tag.zeikomi"), w * 0.95, h * 0.36, {
            size: h * 0.14,
            color: GRAY,
            align: "right",
          });
        }}
      />

      {/* お弁当（押して 決める）・値段の 札・夕方の シール（半額・2割引） */}
      <Interactable
        id="deli"
        approach={[4.45, BENTO_Z + 0.8]}
        marker={[5.25, 1.28, BENTO_Z]}
        disabled={!showDeli}
      >
        {[-0.27, 0, 0.27].map((dz) => (
          <mesh
            key={dz}
            geometry={bento}
            material={FLAT}
            position={[5.3, DELI_DECK_Y, BENTO_Z + dz]}
            rotation={[0, -Math.PI / 2, 0]}
          />
        ))}
        <mesh position={[5.3, DELI_DECK_Y + 0.12, BENTO_Z]}>
          <boxGeometry args={[0.6, 0.3, 0.9]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      {stickers &&
        [-0.27, 0, 0.27].map((dz, i) => (
          <Sticker key={dz} pos={[5.22, DELI_DECK_Y + 0.105, BENTO_Z + dz]} half={i < 2} />
        ))}
      {stickers && (
        <>
          <WordSpot
            word="hangaku"
            position={[5.22, DELI_DECK_Y + 0.12, BENTO_Z - 0.13]}
            size={[0.35, 0.15]}
            rotationY={-Math.PI / 2}
            marker={[5.0, 1.12, BENTO_Z - 0.45]}
          />
          <WhySpot
            why="hangaku-sticker"
            position={[5.6, 1.45, BENTO_Z + 0.55]}
            size={[0.4, 0.3, 0.4]}
          />
        </>
      )}
      <CanvasPanel
        width={0.5}
        height={0.2}
        position={[DELI_FRONT_X - 0.015, 0.66, BENTO_Z]}
        rotation={[0, -Math.PI / 2, 0]}
        fontText={`${t("supermarket.tag.bento")}${t("supermarket.tag.zeikomi")}${yen}`}
        draw={(ctx, w, h) => {
          drawCard(ctx, w, h);
          drawRuby(ctx, t("supermarket.tag.bento"), w * 0.05, h * 0.74, {
            size: h * 0.24,
            color: INK,
            align: "left",
          });
          drawRuby(ctx, "498", w * 0.8, h * 0.78, { size: h * 0.5, color: RED, align: "right" });
          drawRuby(ctx, yen, w * 0.95, h * 0.78, { size: h * 0.2, color: RED, align: "right" });
          drawRuby(ctx, t("supermarket.tag.zeikomi"), w * 0.95, h * 0.36, {
            size: h * 0.14,
            color: GRAY,
            align: "right",
          });
        }}
      />

      {/* かごの 山（入口の 横）。押すと 1つ 取る */}
      <Interactable
        id="kago"
        approach={[BASKET_STACK[0] + 0.55, BASKET_STACK[2] + 0.3]}
        marker={[BASKET_STACK[0], 0.8, BASKET_STACK[2]]}
        disabled={!showKago}
      >
        <mesh position={[BASKET_STACK[0], 0.25, BASKET_STACK[2]]}>
          <boxGeometry args={[0.6, 0.5, 0.5]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* レジの 客の 画面（fx: register-total で 合計を 出す） */}
      <CanvasPanel
        width={0.4}
        height={0.22}
        position={[REGI_SCREEN[0], REGI_SCREEN[1], REGI_SCREEN[2]]}
        rotation={[0, -Math.PI / 2, 0]}
        emissive
        deps={[total]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#10151c";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#d9534f";
          ctx.fillRect(w * 0.06, h * 0.84, w * 0.88, h * 0.04);
          if (total)
            drawRuby(ctx, `${TOTAL}${yen}`, w / 2, h * 0.7, {
              size: h * 0.44,
              color: "#ffffff",
              align: "center",
            });
        }}
      />

      {/* 店員さん（レジ） */}
      <Interactable
        id="cashier"
        approach={[-1.2, CASHIER_POS[2]]}
        marker={[CASHIER_POS[0], 1.6, CASHIER_POS[2]]}
        disabled={!showCashier}
      >
        <group position={CASHIER_POS} rotation={[0, -Math.PI / 2, 0]}>
          <Suspense fallback={null}>
            <Chibi
              config={CASHIER}
              motion={line?.who === "waiter" && carry === "counter" ? "talking" : "idle"}
              expression="happy"
            />
          </Suspense>
          <mesh position={[0, 0.75, 0]}>
            <boxGeometry args={[0.7, 1.5, 0.7]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      </Interactable>

      {/* 品出しを して いる 店員さん（右の 通路）と 段ボール */}
      <Interactable
        id="stock-clerk"
        approach={[STOCKER_POS[0], STOCKER_POS[2] + 0.85]}
        marker={[STOCKER_POS[0], 1.6, STOCKER_POS[2]]}
        disabled={!showStocker}
      >
        <group position={STOCKER_POS} rotation={[0, 0.9, 0]}>
          <Suspense fallback={null}>
            <Chibi
              config={STOCKER}
              motion={line?.who === "waiter" && carry !== "counter" ? "talking" : "idle"}
              expression="happy"
            />
          </Suspense>
          <mesh position={[0, 0.75, 0]}>
            <boxGeometry args={[0.7, 1.5, 0.7]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      </Interactable>
      <mesh position={[1.02, 0.17, -1.55]} raycast={() => null}>
        <boxGeometry args={[0.34, 0.34, 0.38]} />
        <meshStandardMaterial color="#dbb27f" />
      </mesh>

      {/* ほかの 客 */}
      {CUSTOMERS.map((c, i) => (
        <group key={i} position={c.pos} rotation={[0, c.yaw, 0]}>
          <Suspense fallback={null}>
            <Chibi detail="far" config={c.look} motion="idle" phase={i * 1.3} />
          </Suspense>
        </group>
      ))}
      {/* サッカー台で 袋に 入れて いる 人の 前の かごと 袋 */}
      <Basket pos={[SACKER_X + 0.12, SACKER_Y, 2.35]} yaw={Math.PI / 2} items={["meat", "eggs"]} />
      <BagAt pos={[SACKER_X + 0.05, SACKER_Y, 2.8]} yaw={Math.PI / 2} />

      {/* サッカー台（自分で 袋に 入れる 台）と 日本の なぜ？ */}
      <Interactable
        id="sacker"
        approach={[-4.75, 3.35]}
        marker={[SACKER_X + 0.1, 1.35, 3.35]}
        disabled={!showSacker}
      >
        <mesh position={[SACKER_X, 0.6, 3.35]}>
          <boxGeometry args={[0.75, 1.2, 1.2]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <WhySpot why="sacker-dai" position={[SACKER_X - 0.12, 1.25, 1.95]} size={[0.3, 0.3, 0.3]} />

      {/* 自分の かご（持って いる 間は 手の 横・レジの 台の 上）と、袋に 入れた あとの 袋 */}
      {carry === "basket" && <Carried kind="basket" items={items} />}
      {carry === "counter" && (
        <Basket pos={[COUNTER_X - 0.02, COUNTER_Y, 2.2]} yaw={Math.PI / 2} items={items} />
      )}
      {carry === "bag" && <Carried kind="bag" items={items} />}
      {packed && <Basket pos={[SACKER_X + 0.12, SACKER_Y, 3.35]} yaw={Math.PI / 2} items={[]} />}

      {/* 時計（入口の 上の かべ）・ごみ箱 */}
      <Prop url="station/wall-clock" position={[5.98, 0, 3.2]} rotationY={-Math.PI / 2} />
      <Prop url="office/recycling" position={[-5.0, 0, 4.15]} rotationY={Math.PI} />

      {/* 出口（自動ドア） */}
      <Interactable
        id="door-out"
        approach={[DOOR_X, 4.0]}
        marker={[DOOR_X, 1.7, DOOR_Z - 0.2]}
        disabled={!showDoor}
      >
        <mesh position={[DOOR_X, DOOR_H / 2, DOOR_Z]}>
          <boxGeometry args={[DOOR_LEAF_W * 2, DOOR_H, 0.2]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <Ready />
    </>
  );
}

/** 天井から 下げた 売り場の 札（両面）。 */
function AreaSign({
  k,
  pos,
  w,
  bg,
  rotY = 0,
}: {
  k: UiKey;
  pos: V3;
  w: number;
  bg: string;
  rotY?: number;
}) {
  const text = t(k);
  return (
    <CanvasPanel
      width={w}
      height={0.36}
      position={pos}
      rotation={[0, rotY, 0]}
      doubleSide
      fontText={text}
      draw={(ctx, cw, ch) => {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, cw, ch);
        drawRuby(ctx, text, cw / 2, ch * 0.8, {
          size: ch * 0.44,
          color: "#ffffff",
          align: "center",
        });
      }}
    />
  );
}

/** レジの 上の 札（大きい 字と、下の 小さい 字。-z を 向く）。 */
function RegiSign({
  pos,
  w,
  top,
  sub,
  bg,
}: {
  pos: V3;
  w: number;
  top: UiKey;
  sub: UiKey;
  bg: string;
}) {
  const a = t(top);
  const b = t(sub);
  return (
    <CanvasPanel
      width={w}
      height={0.56}
      position={pos}
      rotation={[0, Math.PI, 0]}
      doubleSide
      fontText={`${a}${b}`}
      draw={(ctx, cw, ch) => {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, cw, ch);
        drawRuby(ctx, a, cw / 2, ch * 0.5, { size: ch * 0.3, color: "#ffffff", align: "center" });
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(cw * 0.08, ch * 0.6, cw * 0.84, ch * 0.33);
        drawRuby(ctx, b, cw / 2, ch * 0.88, {
          size: ch * 0.2,
          color: bg,
          align: "center",
          ruby: false,
        });
      }}
    />
  );
}

/** お弁当の ふたの 上の シール（半額 = 黄色に 赤い 字／2割引 = 赤に 白い 字）。 */
export function Sticker({ pos, half }: { pos: V3; half: boolean }) {
  const text = t(half ? "supermarket.sticker.half" : "supermarket.sticker.off20");
  return (
    <group position={pos} rotation={[0, -Math.PI / 2, 0]}>
      <CanvasPanel
        width={0.13}
        height={0.13}
        ppm={900}
        rotation={[-Math.PI / 2 + 0.55, 0, 0]}
        transparent
        fontText={text}
        draw={(ctx, w, h) => {
          ctx.fillStyle = half ? "#ffd23f" : "#d9534f";
          ctx.beginPath();
          ctx.arc(w / 2, h / 2, w * 0.48, 0, Math.PI * 2);
          ctx.fill();
          drawRuby(ctx, text, w / 2, h * 0.66, {
            size: h * (half ? 0.3 : 0.24),
            color: half ? "#c8382e" : "#ffffff",
            align: "center",
          });
        }}
      />
    </group>
  );
}

/** かごに 入った 物の 形と 場所（かごの 中の 座標）。 */
function useItemGeos() {
  const geos = useMemo(
    () => ({
      meat: chickenGeometry(),
      yogurt: yogurtPairGeometry(),
      eggs: eggOneGeometry(),
      bento: bentoGeometry(),
    }),
    [],
  );
  useEffect(() => () => Object.values(geos).forEach((g) => g.dispose()), [geos]);
  return geos;
}
const IN_BASKET: Record<Item, { pos: V3; rotY: number; scale: number }> = {
  meat: { pos: [-0.08, 0.015, 0.03], rotY: 0, scale: 0.85 },
  yogurt: { pos: [0.12, 0.015, -0.07], rotY: 0, scale: 1 },
  eggs: { pos: [0.07, 0.015, 0.07], rotY: 0.2, scale: 0.9 },
  bento: { pos: [-0.04, 0.08, -0.02], rotY: 0.1, scale: 0.72 },
};

/** 置いた かご（中に 買う 物）。 */
export function Basket({ pos, yaw, items }: { pos: V3; yaw: number; items: Item[] }) {
  const geo = useMemo(() => basketGeometry(), []);
  const geos = useItemGeos();
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <group position={pos} rotation={[0, yaw, 0]}>
      <mesh geometry={geo} material={FLAT} raycast={() => null} />
      {items.map((it) => (
        <mesh
          key={it}
          geometry={geos[it]}
          material={FLAT}
          position={IN_BASKET[it].pos}
          rotation={[0, IN_BASKET[it].rotY, 0]}
          scale={IN_BASKET[it].scale}
          raycast={() => null}
        />
      ))}
    </group>
  );
}

/** 置いた 袋（持って きた エコバッグ）。 */
export function BagAt({ pos, yaw }: { pos: V3; yaw: number }) {
  const geo = useMemo(() => myBagGeometry(), []);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh
      geometry={geo}
      material={FLAT}
      position={pos}
      rotation={[0, yaw, 0]}
      raycast={() => null}
    />
  );
}

/** 自分が 持って いる かご・袋（自分の 右の 手の 横に ついて くる）。 */
function Carried({ kind, items }: { kind: "basket" | "bag"; items: Item[] }) {
  const ref = useRef<THREE.Group>(null);
  const bag = useMemo(() => myBagGeometry(), []);
  useEffect(() => () => bag.dispose(), [bag]);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const yaw = player.yaw;
    // 前 = (sin, cos)・自分の 右 = (-cos, sin)
    const side = 0.36;
    const fwd = 0.06;
    g.position.set(
      player.pos.x - Math.cos(yaw) * side + Math.sin(yaw) * fwd,
      kind === "basket" ? 0.32 : 0.28,
      player.pos.z + Math.sin(yaw) * side + Math.cos(yaw) * fwd,
    );
    g.rotation.y = yaw + Math.PI / 2;
    g.visible = !player.pose;
  });
  return (
    <group ref={ref} userData={{ moves: true }}>
      {kind === "basket" ? (
        <Basket pos={[0, 0, 0]} yaw={0} items={items} />
      ) : (
        <mesh geometry={bag} material={FLAT} raycast={() => null} />
      )}
    </group>
  );
}

/** 自動ドア（2まいの ガラス）。自分が 近づくと 左右に 開く。 */
function AutoDoor({ glass }: { glass: THREE.Material }) {
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const open = useRef(0);
  const frame = useMemo(() => doorLeafGeometry(), []);
  useEffect(() => () => frame.dispose(), [frame]);
  useFrame((_, dt) => {
    const near = Math.abs(player.pos.x - DOOR_X) < 1.3 && player.pos.z > 3.0;
    open.current += ((near ? 1 : 0) - open.current) * Math.min(1, dt * 4);
    const slide = open.current * (DOOR_LEAF_W - 0.08);
    if (left.current) left.current.position.x = DOOR_X - DOOR_LEAF_W / 2 - slide;
    if (right.current) right.current.position.x = DOOR_X + DOOR_LEAF_W / 2 + slide;
  });
  return (
    <>
      {[left, right].map((ref, i) => (
        <group
          key={i}
          ref={ref}
          position={[DOOR_X + (i === 0 ? -1 : 1) * (DOOR_LEAF_W / 2), 0, DOOR_Z]}
        >
          <mesh geometry={frame} material={FLAT} raycast={() => null} />
          <mesh position={[0, DOOR_H / 2, 0]} material={glass} raycast={() => null}>
            <boxGeometry args={[DOOR_LEAF_W - 0.1, DOOR_H - 0.18, 0.01]} />
          </mesh>
        </group>
      ))}
    </>
  );
}
