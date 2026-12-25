import { LifeFinish } from "./LifeFinish";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import ui from "@content/ui.json";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { JpMany, JpProp } from "@/factory/jp-props";
import { PartsArt } from "@/factory/art-parts";
import { box, FLAT, glowMaterial, merge } from "@/factory/kit";
import { Prop } from "@/factory/props";
import { drawRuby } from "@/factory/text-canvas";
import { DEFAULT_AVATAR, type AvatarConfig, useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx, questEvents } from "@/stages/events";
import {
  ATM_POS,
  bagGeometry,
  BRAND,
  BRAND_DARK,
  BRAND_SUB,
  CASE_Z,
  chickenGeometry,
  CLERK_POS,
  COUNTER_X,
  COUNTER_Y,
  DOOR_H,
  DOOR_LEAF_W,
  DOOR_X,
  DOOR_Z,
  doorLeafGeometry,
  drawNightStreet,
  fridgeGlassGeometry,
  HOT_CASE_Z,
  HOT_KARAAGE,
  itemFacing,
  itemGeometry,
  itemPos,
  KONBINI_BLOCKS,
  KONBINI_ITEMS,
  KONBINI_WALK,
  type KonbiniItemId,
  lightGeometry,
  MICROWAVE_POS,
  REGISTER_Z,
  ROOM_D,
  ROOM_W,
  roomGeometry,
  warmLightGeometry,
} from "@/stages/life/konbini-parts";
import { OpeningShot } from "@/stages/OpeningShot";
import { usePlay } from "@/stages/play-store";
import type { CineKey } from "@/stages/ses/cinematic";
import { Chibi } from "@/three/Chibi";
import { npcLook } from "@/three/Crowd";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";
import { Interactable } from "@/three/Interactable";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";
import { player } from "@/three/player";

/**
 * コンビニ（1日目の 帰り道。夕方の 店。docs/design/12_1日目の流れ.md §1-9）。部屋: x -5〜5・z -4〜4。
 * 入口は 手前（+z）の ガラスの かべの 自動ドア。
 *   左の かべ = 冷蔵の ケース（ツナマヨ・さけの おにぎり・弁当・たまごサンド・お茶・プリン。6つを 1つずつ 押せる）
 *   おくの かべ = 飲み物の 冷蔵庫／まん中 = 商品の たな 2つ／右 = レジの 台・店員・電子レンジ・温かい 食べ物の ケース
 * 進むのに 要る 物（商品・名前と ねだんの 札・レジの 画面・店の 名前）は 3D の 中に 置く（必ず守るルール10）。
 * 形は konbini-parts.ts（工場の 道具で 作る）。電子レンジ・ATM・リサイクルの 箱・おにぎり・からあげは 日本の 3D 素材
 * （JpProp／JpMany。docs/design/12_日本の3D素材.md §10）。押せる 物の 当たりの 箱と 場所は 前と 同じ。
 *
 * 台本との 約束:
 *   地点: door・shelf・aisle・register／アップ: case・hotcase・clerk・microwave
 *   押せる 物: item-<id>（item:chosen を 待つ 間）・clerk・door-out
 *   演出（fx）: customer-leave（前の 客が 帰る）・item-on-counter・microwave-on・chicken（声で たのんだ
 *     フライドチキンが 台に 出る）・bag・register-total
 *   商品を 押すと、変数 item（名前）・itemid・price・total（＋フライドチキン）を 入れて「item:chosen」を 出す。
 * 店は 作り物（ネクマート）。札には 一般の 名前だけを 書く。本物の 商品の 名前（ファミチキ など）は
 * 豆知識（konbini-ninki）と 食べ物ずかんでだけ 出す（docs/research/コンビニの食べ物.md）。
 */

/** 台本が 待つ 合図（ケースから 商品を 1つ 決めた）。 */
const ITEM_CHOSEN = "item:chosen";

/** 画面の 言葉（content/ui.json）。まだ 無い キーは 空の 文に する（看板と 札は 字の 無い 形で 出る）。 */
const UI_TEXT = ui.text as Record<string, string>;
const label = (key: string): string => UI_TEXT[key] ?? "";
const SIGN_KEY = "konbini.sign";
const itemName = (id: string): string => label(`konbini.item.${id}`);

/**
 * 復習で とちゅうの 場面から 始める ときの 見た目。台本の section の id → その 時点で すんでいる fx。
 * ここに ある 場面から 始めた ときは、商品を まだ 選んで いないので、はじめの 商品を 選んだ ことに する（下の DEFAULT_ITEM）。
 */
const DONE_AT: Record<string, string[]> = {
  "s02-register": [],
  "s03-eat": ["customer-leave", "item-on-counter", "chicken", "register-total", "bag"],
};
/** レジの 横の フライドチキンの ねだん（声で たのむ。合計 %total% に 足す）。 */
const CHICKEN_PRICE = 240;
/** 温かい ケースの 札（上の 段から 順に。konbini-parts の hotCase と 同じ ならび）。 */
const HOT_ROWS: { key: string; price: number }[] = [
  { key: "konbini.hot.nikuman", price: 180 },
  { key: "konbini.hot.chicken", price: CHICKEN_PRICE },
  { key: "konbini.hot.karaage", price: 250 },
];
/** 選んだ 商品が 食べ物ずかんに 入る ときの 料理（content/foods.json の id）。お茶と お弁当は 入らない。 */
const FOOD_OF: Partial<Record<KonbiniItemId, string>> = {
  "onigiri-tunamayo": "onigiri",
  "onigiri-sake": "onigiri",
  "tamago-sando": "tamago-sando",
  pudding: "purin",
};
/** 選んだ 商品の 台本の 変数。 */
function itemVars(id: KonbiniItemId, price: number): Record<string, string> {
  return {
    item: itemName(id),
    itemid: id,
    price: String(price),
    total: String(price + CHICKEN_PRICE),
  };
}
/** とちゅうの 場面から 始めた ときに、選んだ ことに する 商品（セリフの %item%・%price% と、台の 上の 物に 使う）。 */
const DEFAULT_ITEM: KonbiniItemId = KONBINI_ITEMS[0]!.id;

/** 店員（名前の 無い 人）。店の 色の 制服（空色の 上着に 若草色の ネクタイ）。 */
const CLERK: AvatarConfig = {
  ...DEFAULT_AVATAR,
  outfit: "suit",
  figure: "f",
  hair: "#2b2019",
  hairStyle: "microbob",
  height: 160,
  eyes: "softRound",
  suit: BRAND,
  shirt: "#ffffff",
  tie: BRAND_SUB,
  pants: "#2c2f36",
  bag: false,
  mouth: "open",
  suitNeck: "tie",
  bagStyle: "none",
} as AvatarConfig;
/** ほかの 客（名前の 無い 人）。飲み物の 冷蔵庫の 前と、雑誌の たなの 前。 */
const CUSTOMERS: { look: AvatarConfig; pos: V3; yaw: number }[] = [
  { look: { ...npcLook(2, "casual"), bag: false }, pos: [-0.6, 0, -2.72], yaw: Math.PI },
  { look: { ...npcLook(7, "suit"), bag: true }, pos: [-2.4, 0, 3.02], yaw: 0 },
];

/** レジに 並んで いた 前の 客（名前の 無い 人）。お弁当を 温めて もらう 間、台の はしで 待つ。 */
const LINE_CUSTOMER = {
  look: { ...npcLook(4, "suit"), bag: true } as AvatarConfig,
  pos: [2.85, 0, 1.65] as V3,
  yaw: Math.atan2(CLERK_POS[0] - 2.85, CLERK_POS[2] - 1.65),
};

/** ケースの 前で 立つ 所（ケースの 手前の はし。アップの カメラと 商品の 間に 立たない）。 */
const SHELF_STAND: V3 = [-3.4, 0, 0.8];
const SHELF_YAW = Math.atan2(-1.1, -1.4);
/** まん中の 通路（レジの 場面の はじめ）。店員の ほうを 向く。 */
const AISLE_STAND: V3 = [1.6, 0, 1.4];
const AISLE_YAW = Math.atan2(CLERK_POS[0] - 1.6, CLERK_POS[2] - 1.4);
/** レジの 前で 立つ 所（店員の 正面）。 */
const REGISTER_STAND: V3 = [2.75, 0, CLERK_POS[2]];
/** 入口から 少し 入った 所（カメラが 手前の かべの 外に 出ない ように）。 */
const DOOR_STAND: V3 = [DOOR_X, 0, 1.5];
/** レジの 台の 上で、商品と レジぶくろを 置く 所。 */
const ON_COUNTER: V3 = [COUNTER_X - 0.08, COUNTER_Y, CLERK_POS[2]];
/** 声で たのんだ フライドチキンを 置く 所（商品の 横）。 */
const CHICKEN_ON_COUNTER: V3 = [COUNTER_X - 0.1, COUNTER_Y, CLERK_POS[2] + 0.24];
/** 温かい ケースの 上の 札（名前と ねだん）。客の ほう（-x）を 向く。 */
const HOT_SIGN: V3 = [COUNTER_X - 0.05, COUNTER_Y + 0.82, HOT_CASE_Z];
/** 客に 見せる レジの 画面。 */
const SCREEN_POS: V3 = [COUNTER_X - 0.158, COUNTER_Y + 0.5, REGISTER_Z - 0.3];

const BLOCKS: Rect[] = [
  ...KONBINI_BLOCKS,
  ...CUSTOMERS.map((c) => ({
    minX: c.pos[0] - 0.25,
    maxX: c.pos[0] + 0.25,
    minZ: c.pos[2] - 0.25,
    maxZ: c.pos[2] + 0.25,
  })),
  // リサイクルの 箱
  { minX: 4.3, maxX: 5, minZ: 1.6, maxZ: 2.3 },
];

/** 電子レンジの 上の かべの 札（「お弁当 温めます」）。 */
const HEAT_SIGN: V3 = [4.96, 2.3, MICROWAVE_POS[2]];
/** レジの 台の 上の 小さい 札（「レジ袋は 有料です」）。客の ほう（-x）を 向く。 */
const BAG_SIGN: V3 = [COUNTER_X - 0.16, COUNTER_Y + 0.1, -0.85];
/** おにぎり（さけ）の 名前の 札（ケースの 上の 段の いちばん 右）。 */
const ONIGIRI_TAG: V3 = [itemPos(0)[0] + 0.15, itemPos(0)[1] - 0.1, itemPos(0)[2]];

/** 電子レンジが 動く 長さ（ミリ秒）。 */
const MICROWAVE_MS = 6000;

/** 入った ときの ながめ。入口の 高い 所から 店の 全部（店の 名前・冷蔵庫・たな・レジ）を 見せて、少し 近づく。 */
const OPENING: CineKey[] = [
  { t: 0, pos: [3.4, 2.75, 3.55], look: [-1.0, 0.75, -2.4], fov: 62 },
  { t: 3.2, pos: [2.6, 2.45, 3.3], look: [-0.6, 0.95, -2.8], fov: 58 },
];

function useWaiting(id: string): boolean {
  return usePlay((s) => s.waitingFor === `click:${id}`);
}

export function KonbiniScene() {
  useSceneLayout({
    anchors: {
      door: { pos: DOOR_STAND, yaw: Math.PI },
      shelf: { pos: SHELF_STAND, yaw: SHELF_YAW },
      // レジの 場面から 始める ときに 立つ 所（店員と レジの 台が 正面に 見える）
      aisle: { pos: AISLE_STAND, yaw: AISLE_YAW },
      register: { pos: REGISTER_STAND, yaw: Math.PI / 2 },
    },
    walk: KONBINI_WALK,
    blocks: BLOCKS,
    shots: {
      // ケースの 6つの 商品と 札が 全部 入る
      case: { pos: [-2.25, 1.5, CASE_Z], look: [-4.6, 1.17, CASE_Z], fov: 52 },
      // レジの 横の 温かい ケースと、上の 札（名前と ねだん）。セリフの 枠に かくれない ように、少し 下から 引いて 見る
      hotcase: { pos: [1.75, 1.5, HOT_CASE_Z], look: [3.5, 1.25, HOT_CASE_Z], fov: 48 },
      // レジの 台ごしに、店員と レジの 画面（自分は 画面の 右の 外に いる）
      clerk: { pos: [2.55, 1.55, -1.15], look: [3.9, 1.22, -0.85], fov: 46 },
      microwave: { pos: [2.7, 1.5, -2.1], look: [4.6, 1.12, MICROWAVE_POS[2]], fov: 36 },
    },
    camera: { mode: "follow", distance: 3.6, height: 2.4 },
    // 手前は 3.6 まで（3.8 だと、入口の 上の 音の 箱が カメラの すぐ 前に なり、白い 帯が 画面を 横切る）
    bounds: { minX: -4.7, maxX: 4.85, minZ: -3.85, maxZ: 3.6, maxY: 2.85 },
    showPlayer: true,
  });

  const line = usePlay((s) => s.line);
  const itemId = usePlay((s) => s.vars.itemid) as KonbiniItemId | undefined;
  const total = usePlay((s) => s.vars.total) ?? "";
  const picking = usePlay((s) => s.waitingFor === ITEM_CHOSEN);
  const showClerk = useWaiting("clerk");
  const showDoor = useWaiting("door-out");

  const done = useMemo(() => DONE_AT[usePlay.getState().sectionId] ?? [], []);
  const [onCounter, setOnCounter] = useState(() => done.includes("item-on-counter"));
  const [bag, setBag] = useState(() => done.includes("bag"));
  const [showTotal, setShowTotal] = useState(() => done.includes("register-total"));
  const [chicken, setChicken] = useState(() => done.includes("chicken"));
  const [customerGone, setCustomerGone] = useState(() => done.includes("customer-leave"));
  const [heating, setHeating] = useState(false);

  // とちゅうの 場面から 始めた ときは、商品が まだ 決まって いない。はじめの 商品を 選んだ ことに する
  useEffect(() => {
    const s = usePlay.getState();
    if (!(s.sectionId in DONE_AT) || s.vars.itemid) return;
    const item = KONBINI_ITEMS.find((i) => i.id === DEFAULT_ITEM)!;
    usePlay.setState({ vars: { ...s.vars, ...itemVars(item.id, item.price) } });
  }, []);

  useEffect(() => {
    let timer = 0;
    const off = onFx((id) => {
      if (id === "item-on-counter") setOnCounter(true);
      if (id === "bag") setBag(true);
      if (id === "register-total") setShowTotal(true);
      if (id === "chicken") setChicken(true);
      if (id === "customer-leave") setCustomerGone(true);
      if (id === "microwave-on") {
        setHeating(true);
        window.clearTimeout(timer);
        timer = window.setTimeout(() => setHeating(false), MICROWAVE_MS);
      }
    });
    return () => {
      off();
      window.clearTimeout(timer);
    };
  }, []);

  // 商品を 押したら、台本の 変数に 入れて「item:chosen」を 出す（カードは 出さない。押した 物に 決まる）
  useEffect(
    () =>
      questEvents.on((name) => {
        if (!name.startsWith("click:item-")) return;
        if (usePlay.getState().waitingFor !== ITEM_CHOSEN) return;
        const id = name.slice("click:item-".length);
        const hit = KONBINI_ITEMS.find((i) => i.id === id);
        if (!hit) return;
        usePlay.setState((s) => ({ vars: { ...s.vars, ...itemVars(hit.id, hit.price) } }));
        // おにぎり・たまごサンド・プリンを 選んだら、食べ物ずかんに 入る（content/foods.json の level: konbini）
        const food = FOOD_OF[hit.id];
        if (food) useGame.getState().eatFood(food);
        // 台本は いま「click:item-…」を 受け取って、待ち直す ところ。待ち直した あとに 合図を 出す
        // （すぐ 出すと、台本が まだ 待って いないので 合図が すてられ、商品を 押しても 進まなかった）
        window.setTimeout(() => questEvents.emit(ITEM_CHOSEN), 0);
      }),
    [],
  );

  const room = useMemo(() => roomGeometry(), []);
  const lights = useMemo(() => lightGeometry(), []);
  const warm = useMemo(() => warmLightGeometry(), []);
  const glass = useMemo(() => fridgeGlassGeometry(), []);
  const facings = useMemo(() => KONBINI_ITEMS.map((i) => itemFacing(i.id)), []);
  const bagGeo = useMemo(() => bagGeometry(), []);
  const chickenGeo = useMemo(() => chickenGeometry(), []);
  const chosenGeo = useMemo(
    () => (itemId && KONBINI_ITEMS.some((i) => i.id === itemId) ? itemGeometry(itemId) : undefined),
    [itemId],
  );
  const lightMat = useMemo(() => glowMaterial("#ffffff", 1), []);
  const warmMat = useMemo(() => glowMaterial("#ffb347", 1.2), []);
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
      for (const g of [room, lights, warm, glass, bagGeo, chickenGeo, ...facings]) g.dispose();
      lightMat.dispose();
      warmMat.dispose();
      glassMat.dispose();
    },
    [room, lights, warm, glass, bagGeo, chickenGeo, facings, lightMat, warmMat, glassMat],
  );
  useEffect(() => () => chosenGeo?.dispose(), [chosenGeo]);

  const sign = label(SIGN_KEY);
  // 弁当を 温めて いる 間は、台の 上の 弁当は 電子レンジの 中。ふくろが 出たら、商品は ふくろの 中
  const showChosen = onCounter && !bag && !(heating && itemId === "bento");

  return (
    <>
      {/* 白くて 明るい 店の 明かり */}
      <hemisphereLight args={["#ffffff", "#dedad4", 1.9]} />
      <directionalLight position={[1, 8, 3]} intensity={0.95} color="#ffffff" />
      <ambientLight intensity={0.42} color="#f4f8ff" />
      <pointLight position={[-1.5, 2.7, 0]} intensity={5} distance={10} color="#ffffff" />
      <pointLight position={[3, 2.7, -0.5]} intensity={4} distance={8} color="#ffffff" />
      <color attach="background" args={["#0e1638"]} />
      <mesh geometry={room} material={FLAT} />
      <PartsArt geo={room} />
      <LifeFinish kind="konbini" />
      <mesh geometry={lights} material={lightMat} raycast={() => null} />
      <mesh geometry={warm} material={warmMat} raycast={() => null} />
      <mesh geometry={glass} material={glassMat} raycast={() => null} />
      <WalkSurface size={[ROOM_W, ROOM_D]} center={[0, 0]} />

      {/* 窓の 外（夜の 道）。手前の かべ いっぱいの ガラス */}
      <CanvasPanel
        width={ROOM_W}
        height={2.6}
        ppm={110}
        position={[0, 1.3, 3.985]}
        rotation={[0, Math.PI, 0]}
        emissive
        draw={drawNightStreet}
      />
      <AutoDoor glass={glassMat} />
      {/* 日本の なぜ？（入口の 上の、音を 鳴らす 小さい 箱） */}
      <mesh position={[DOOR_X, DOOR_H + 0.12, DOOR_Z - 0.12]} raycast={() => null}>
        <boxGeometry args={[0.3, 0.14, 0.1]} />
        <meshStandardMaterial color="#f4f4f0" />
      </mesh>
      <WhySpot
        why="door-chime"
        position={[DOOR_X, DOOR_H + 0.12, DOOR_Z - 0.12]}
        size={[0.5, 0.3, 0.2]}
        markerUp={-0.5}
      />

      {/* 店の 名前（おくの 冷蔵庫の 上。こい 色の 板に 白い 字） */}
      <CanvasPanel
        width={2.8}
        height={0.54}
        position={[-0.6, 2.62, -3.333]}
        emissive
        fontText={sign}
        deps={[sign]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = BRAND_DARK;
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = BRAND_SUB;
          ctx.fillRect(0, h * 0.86, w, h * 0.14);
          if (sign)
            drawRuby(ctx, sign, w / 2, h * 0.7, {
              size: h * 0.42,
              color: "#ffffff",
              align: "center",
            });
        }}
      />
      {/* レジの 上の 札（両面） */}
      <CanvasPanel
        width={0.7}
        height={0.32}
        position={[COUNTER_X, 2.5, CLERK_POS[2]]}
        rotation={[0, -Math.PI / 2, 0]}
        doubleSide
        fontText={t("food.register")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = BRAND_DARK;
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, t("food.register"), w / 2, h * 0.64, {
            size: h * 0.42,
            color: "#ffffff",
            align: "center",
          });
        }}
      />

      {/* 電子レンジの 上の 札と、レジの 台の 上の 札（こい 色の 板に 白い 字） */}
      <SmallSign
        position={HEAT_SIGN}
        width={0.7}
        height={0.2}
        text={label("konbini.sign.atatame")}
      />
      <mesh position={[BAG_SIGN[0] + 0.03, COUNTER_Y + 0.02, BAG_SIGN[2]]} raycast={() => null}>
        <boxGeometry args={[0.06, 0.04, 0.2]} />
        <meshStandardMaterial color="#c9ced6" />
      </mesh>
      <SmallSign position={BAG_SIGN} width={0.46} height={0.13} text={label("konbini.sign.bag")} />

      {/* 札の 字を 押すと、ことばの カードが 出る（docs/design/04_ことばと読む補助.md §3） */}
      <WordSpot
        word="reji"
        position={[COUNTER_X - 0.02, 2.5, CLERK_POS[2]]}
        size={[0.7, 0.32]}
        rotationY={-Math.PI / 2}
        markerUp={0.1}
      />
      <WordSpot
        word="atatameru"
        position={[HEAT_SIGN[0] - 0.02, HEAT_SIGN[1], HEAT_SIGN[2]]}
        size={[0.7, 0.2]}
        rotationY={-Math.PI / 2}
        markerUp={0.1}
      />
      <WordSpot
        word="fukuro"
        position={[BAG_SIGN[0] - 0.02, BAG_SIGN[1], BAG_SIGN[2]]}
        size={[0.46, 0.13]}
        rotationY={-Math.PI / 2}
        markerUp={0.08}
      />
      <WordSpot
        word="onigiri"
        position={ONIGIRI_TAG}
        size={[0.8, 0.17]}
        rotationY={Math.PI / 2}
        marker={[ONIGIRI_TAG[0] + 0.05, ONIGIRI_TAG[1], ONIGIRI_TAG[2] + 0.5]}
      />

      {/* 冷蔵の ケースの 商品（押すと 決まる）と、名前と ねだんの 札 */}
      {KONBINI_ITEMS.map((item, i) => {
        const pos = itemPos(i);
        const name = itemName(item.id);
        return (
          <group key={item.id}>
            <Interactable
              id={`item-${item.id}`}
              approach={[SHELF_STAND[0], SHELF_STAND[2]]}
              marker={[pos[0] + 0.22, pos[1] + 0.26, pos[2]]}
              disabled={!picking}
            >
              {isOnigiri(item.id) ? (
                <OnigiriFacing id={item.id} index={i} />
              ) : (
                <mesh
                  geometry={facings[i]}
                  material={FLAT}
                  position={pos}
                  rotation={[0, Math.PI / 2, 0]}
                />
              )}
              <mesh position={[pos[0] - 0.08, pos[1] + 0.16, pos[2]]}>
                <boxGeometry args={[0.6, 0.34, 0.84]} />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} />
              </mesh>
            </Interactable>
            <CanvasPanel
              width={0.8}
              height={0.17}
              position={[pos[0] + 0.136, pos[1] - 0.1, pos[2]]}
              rotation={[0, Math.PI / 2, 0]}
              fontText={name}
              deps={[name]}
              draw={(ctx, w, h) => {
                ctx.fillStyle = "#fffaf0";
                ctx.fillRect(0, 0, w, h);
                ctx.strokeStyle = "#8f6626";
                ctx.lineWidth = h * 0.06;
                ctx.strokeRect(0, 0, w, h);
                if (name)
                  drawRuby(ctx, name, w * 0.04, h * 0.78, {
                    size: h * (name.length > 6 ? 0.3 : 0.4),
                    color: "#3b2c23",
                    align: "left",
                  });
                drawRuby(ctx, `¥${item.price}`, w * 0.96, h * 0.78, {
                  size: h * 0.4,
                  color: "#c8382e",
                  align: "right",
                });
              }}
            />
            {item.id === NO1_ITEM && <No1Badge position={[pos[0] + 0.1, pos[1] + 0.3, pos[2]]} />}
          </group>
        );
      })}

      {/* コピー機・コーヒーの 機械・時計 */}
      <Prop url="office/printer" position={[-4.55, 0, 1.35]} rotationY={Math.PI / 2} />
      <Prop
        url="office/coffee-machine"
        position={[4.72, COUNTER_Y, 0.55]}
        rotationY={-Math.PI / 2}
      />
      <Prop url="station/wall-clock" position={[4.98, 0, 1.95]} rotationY={-Math.PI / 2} />
      {/* 日本の 素材: リサイクルの 箱（駅と 同じ 白い 箱）・ATM・電子レンジ・温かい ケースの からあげ */}
      <Suspense fallback={null}>
        <JpProp
          url="station/recycle-box"
          position={[4.68, 0, 1.95]}
          rotationY={-Math.PI / 2}
          scale={0.9}
        />
        <JpProp url="konbini/atm" position={ATM_POS} rotationY={-Math.PI / 2} scale={0.85} />
        <JpProp
          url="konbini/microwave"
          position={MICROWAVE_POS}
          rotationY={-Math.PI / 2}
          scale={MICROWAVE_SCALE}
        />
        <JpMany url="food/karaage" at={HOT_KARAAGE} />
      </Suspense>

      {/* レジの 画面（fx: register-total で、ねだんを 大きい 数字で 出す） */}
      <CanvasPanel
        width={0.42}
        height={0.23}
        position={SCREEN_POS}
        rotation={[0, -Math.PI / 2, 0]}
        emissive
        deps={[showTotal, total]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#10151c";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = BRAND;
          ctx.fillRect(w * 0.06, h * 0.84, w * 0.88, h * 0.04);
          if (showTotal && total)
            drawRuby(ctx, `¥${total}`, w / 2, h * 0.7, {
              size: h * 0.56,
              color: "#ffffff",
              align: "center",
            });
        }}
      />

      {/* 電子レンジ（fx: microwave-on で、中が オレンジ色に 光る） */}
      {heating && <MicrowaveGlow />}

      {/* 台の 上の 商品（fx: item-on-counter）と レジぶくろ（fx: bag） */}
      {showChosen && itemId && isOnigiri(itemId) && (
        <Suspense fallback={null}>
          <JpProp
            url="food/onigiri"
            position={ON_COUNTER}
            rotationY={-Math.PI / 2}
            scale={ONIGIRI_SCALE}
          />
          <mesh
            geometry={onigiriLabel(itemId)}
            material={FLAT}
            position={ON_COUNTER}
            rotation={[0, -Math.PI / 2, 0]}
            raycast={() => null}
          />
        </Suspense>
      )}
      {showChosen && chosenGeo && !(itemId && isOnigiri(itemId)) && (
        <mesh
          geometry={chosenGeo}
          material={FLAT}
          position={ON_COUNTER}
          rotation={[0, -Math.PI / 2, 0]}
          raycast={() => null}
        />
      )}
      {chicken && !bag && (
        <mesh
          geometry={chickenGeo}
          material={FLAT}
          position={CHICKEN_ON_COUNTER}
          rotation={[0, -Math.PI / 2, 0]}
          raycast={() => null}
        />
      )}
      <HotCaseSign />
      {bag && (
        <mesh
          geometry={bagGeo}
          material={FLAT}
          position={ON_COUNTER}
          rotation={[0, -Math.PI / 2, 0]}
          raycast={() => null}
        />
      )}

      {/* 店員（レジの 台の 中） */}
      <Interactable
        id="clerk"
        approach={[REGISTER_STAND[0], REGISTER_STAND[2]]}
        marker={[CLERK_POS[0], 1.6, CLERK_POS[2]]}
        disabled={!showClerk}
      >
        <group position={CLERK_POS} rotation={[0, -Math.PI / 2, 0]}>
          <Suspense fallback={null}>
            <Chibi
              config={CLERK}
              motion={line?.who === "waiter" ? "talking" : "idle"}
              expression="happy"
            />
          </Suspense>
          <mesh position={[0, 0.75, 0]}>
            <boxGeometry args={[0.7, 1.5, 0.7]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      </Interactable>

      {/* レジに 並んで いた 前の 客（お弁当を 温めて もらって、帰る） */}
      {!customerGone && (
        <group position={LINE_CUSTOMER.pos} rotation={[0, LINE_CUSTOMER.yaw, 0]}>
          <Suspense fallback={null}>
            <Chibi
              config={LINE_CUSTOMER.look}
              motion={line?.who === "people" ? "talking" : "idle"}
              phase={0.6}
            />
          </Suspense>
        </group>
      )}

      {/* ほかの 客 */}
      {CUSTOMERS.map((c, i) => (
        <group key={i} position={c.pos} rotation={[0, c.yaw, 0]}>
          <Suspense fallback={null}>
            <Chibi detail="far" config={c.look} motion="idle" phase={i * 1.7} />
          </Suspense>
        </group>
      ))}

      {/* 出口（自動ドア） */}
      <Interactable
        id="door-out"
        approach={[DOOR_X, 3.3]}
        marker={[DOOR_X, 1.7, DOOR_Z - 0.2]}
        disabled={!showDoor}
      >
        <mesh position={[DOOR_X, DOOR_H / 2, DOOR_Z]}>
          <boxGeometry args={[DOOR_LEAF_W * 2, DOOR_H, 0.2]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <OpeningShot sections={["s01-choose"]} keys={OPENING} />
      <Ready />
    </>
  );
}

/** 人気 1位の 商品（ツナマヨの おにぎり。4つの 大きい コンビニで 1位。docs/research/コンビニの食べ物.md の 4）。 */
const NO1_ITEM: KonbiniItemId = "onigiri-tunamayo";

/** 「人気 No.1」の 小さい 札（商品の 上に 立つ。赤い 地に 白い 字。客の ほう＝+x を 向く）。 */
function No1Badge({ position }: { position: V3 }) {
  const text = label("konbini.no1");
  return (
    <CanvasPanel
      width={0.34}
      height={0.12}
      ppm={600}
      position={position}
      rotation={[0, Math.PI / 2, 0]}
      fontText={text}
      deps={[text]}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#d9433a";
        ctx.beginPath();
        ctx.roundRect(0, 0, w, h, h * 0.3);
        ctx.fill();
        if (text)
          drawRuby(ctx, `★ ${text}`, w / 2, h * 0.8, {
            size: h * 0.42,
            color: "#ffffff",
            rubyColor: "#ffffff",
            align: "center",
          });
      }}
    />
  );
}

/** 温かい ケースの 上の 札（上から 肉まん・フライドチキン・からあげ。名前と ねだん）。 */
function HotCaseSign() {
  const title = label("konbini.hot.title");
  const rows = HOT_ROWS.map((r) => ({ name: label(r.key), price: r.price }));
  const all = [title, ...rows.map((r) => r.name)].join(" ");
  return (
    <CanvasPanel
      width={0.62}
      height={0.4}
      ppm={600}
      position={HOT_SIGN}
      rotation={[0, -Math.PI / 2, 0]}
      fontText={all}
      deps={[all]}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#fffaf0";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = BRAND_DARK;
        ctx.fillRect(0, 0, w, h * 0.27);
        if (title)
          drawRuby(ctx, title, w / 2, h * 0.22, {
            size: h * 0.12,
            color: "#ffffff",
            rubyColor: "#ffffff",
            align: "center",
          });
        rows.forEach((r, i) => {
          const y = h * (0.47 + i * 0.22);
          ctx.fillStyle = i % 2 ? "#fff1d6" : "#fffaf0";
          ctx.fillRect(0, y - h * 0.17, w, h * 0.22);
          if (r.name)
            drawRuby(ctx, r.name, w * 0.05, y, {
              size: h * 0.11,
              color: "#3b2c23",
              align: "left",
            });
          drawRuby(ctx, `¥${r.price}`, w * 0.95, y, {
            size: h * 0.12,
            color: "#c8382e",
            align: "right",
          });
        });
        ctx.strokeStyle = "#8f6626";
        ctx.lineWidth = h * 0.02;
        ctx.strokeRect(0, 0, w, h);
      }}
    />
  );
}

/** 小さい 札（こい 青の 地に 白い 字。客の ほう＝-x を 向く）。 */
function SmallSign({
  position,
  width,
  height,
  text,
}: {
  position: V3;
  width: number;
  height: number;
  text: string;
}) {
  return (
    <CanvasPanel
      width={width}
      height={height}
      ppm={600}
      position={position}
      rotation={[0, -Math.PI / 2, 0]}
      fontText={text}
      deps={[text]}
      draw={(ctx, w, h) => {
        ctx.fillStyle = BRAND_DARK;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = BRAND_SUB;
        ctx.fillRect(0, h * 0.9, w, h * 0.1);
        if (text)
          drawRuby(ctx, text, w / 2, h * 0.74, {
            size: h * 0.42,
            color: "#ffffff",
            rubyColor: "#ffffff",
            align: "center",
          });
      }}
    />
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
    const near = Math.abs(player.pos.x - DOOR_X) < 1.3 && player.pos.z > 2.3;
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

/** 動いて いる 電子レンジの 窓の 光（ゆっくり 明るく なったり 暗く なったり）。 */
function MicrowaveGlow() {
  const mat = useMemo(() => glowMaterial("#ffb347", 0.8), []);
  const light = useRef<THREE.PointLight>(null);
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame((s) => {
    const k = 0.75 + Math.sin(s.clock.elapsedTime * 9) * 0.2;
    mat.emissiveIntensity = k;
    if (light.current) light.current.intensity = k * 0.5;
  });
  const [x, y, z] = MICROWAVE_POS;
  return (
    <>
      <mesh
        position={[x - MICROWAVE_FRONT, y + 0.15, z - 0.06]}
        material={mat}
        raycast={() => null}
      >
        <boxGeometry args={[0.006, 0.17, 0.3]} />
      </mesh>
      <pointLight
        ref={light}
        position={[x - 0.45, y + 0.15, z - 0.08]}
        distance={1.6}
        color="#ffb347"
      />
    </>
  );
}

/** 電子レンジ（日本の 素材 konbini/microwave。0.46 × 0.27 × 0.38 m）の 倍率と、まん中から 前の 面（-x）までの 長さ。 */
const MICROWAVE_SCALE = 1.15;
const MICROWAVE_FRONT = 0.19 * MICROWAVE_SCALE + 0.006;

/** おにぎり（日本の 素材 food/onigiri）の 倍率（工場の 形の おにぎりと 同じ 大きさ）。 */
const ONIGIRI_SCALE = 2.6;

function isOnigiri(id: string): id is "onigiri-tunamayo" | "onigiri-sake" {
  return id === "onigiri-tunamayo" || id === "onigiri-sake";
}

/**
 * おにぎりの 前の 小さい ラベル（具の 色。さけ = だいだい色、ツナマヨ = クリーム色）。コンビニの おにぎりの
 * フィルムに はる シールの 代わり（2つの おにぎりの 形は 同じ なので、色で 見分ける）。+z が 前。下の 面が y=0。
 */
const labelCache = new Map<string, THREE.BufferGeometry>();
function onigiriLabel(id: "onigiri-tunamayo" | "onigiri-sake"): THREE.BufferGeometry {
  const hit = labelCache.get(id);
  if (hit) return hit;
  const k = ONIGIRI_SCALE;
  const color = id === "onigiri-sake" ? "#f58c6e" : "#f4e2a8";
  const g = merge([
    box(0.05 * k, 0.016 * k, 0.003, "#ffffff", { pos: [0, 0.05 * k, 0.019 * k + 0.002] }),
    box(0.042 * k, 0.01 * k, 0.003, color, { pos: [0, 0.05 * k, 0.019 * k + 0.004] }),
  ]);
  labelCache.set(id, g);
  return g;
}

/** ケースの 中の おにぎりの ならび（3つ × 2列。工場の 形と 同じ 間かく）。+x（店の 中）を 向く。 */
const ONIGIRI_ROW: [number, number][] = [-1, 0, 1].flatMap((i) =>
  [0, 1].map((r) => [i * 0.25, -r * 0.2] as [number, number]),
);
function OnigiriFacing({ id, index }: { id: "onigiri-tunamayo" | "onigiri-sake"; index: number }) {
  // 工場の 形と 同じ 向き（形の +z が 世界の +x）: 形の (dx, dz) → 世界の (dz, -dx)
  const position = useMemo(() => itemPos(index), [index]);
  const at = useMemo(
    () =>
      ONIGIRI_ROW.map(([dx, dz]) => ({
        p: [position[0] + dz, position[1], position[2] - dx] as V3,
        r: Math.PI / 2,
        s: ONIGIRI_SCALE,
      })),
    [position],
  );
  const labels = useMemo(() => {
    const one = onigiriLabel(id);
    return merge(
      ONIGIRI_ROW.filter(([, dz]) => dz === 0).map(([dx]) => {
        const g = one.clone();
        g.rotateY(Math.PI / 2);
        g.translate(position[0], position[1], position[2] - dx);
        return g;
      }),
    );
  }, [id, position]);
  useEffect(() => () => labels.dispose(), [labels]);
  return (
    <>
      <Suspense fallback={null}>
        <JpMany url="food/onigiri" at={at} />
      </Suspense>
      <mesh geometry={labels} material={FLAT} raycast={() => null} />
    </>
  );
}
