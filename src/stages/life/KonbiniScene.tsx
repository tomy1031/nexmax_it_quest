import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import ui from "@content/ui.json";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { FLAT, glowMaterial } from "@/factory/kit";
import { Prop } from "@/factory/props";
import { drawRuby } from "@/factory/text-canvas";
import { DEFAULT_AVATAR, type AvatarConfig, useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx, questEvents } from "@/stages/events";
import {
  bagGeometry,
  CASE_Z,
  ceilingGeometry,
  CLERK_POS,
  COUNTER_X,
  COUNTER_Y,
  DOOR_H,
  DOOR_LEAF_W,
  DOOR_X,
  DOOR_Z,
  doorLeafGeometry,
  fridgeGlassGeometry,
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
import { drawStreet } from "@/stages/life/supermarket-parts";
import { usePlay } from "@/stages/play-store";
import { Chibi } from "@/three/Chibi";
import { npcLook } from "@/three/Crowd";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";
import { Interactable } from "@/three/Interactable";
import { Lights, Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";
import { player } from "@/three/player";

/**
 * コンビニ（忙しい 日の 昼。窓の 外は 昼の 町）。部屋: x -5〜5・z -4〜4。入口は 手前（+z）の ガラスの かべの 自動ドア。
 *   左の かべ = 冷蔵の ケース（おにぎり・弁当・サンドイッチ・お茶・プリン。6つを 1つずつ 押せる）
 *   おくの かべ = 飲み物の 冷蔵庫／まん中 = 商品の たな 2つ／右 = レジの 台・店員・電子レンジ・温かい 食べ物の ケース
 * 進むのに 要る 物（商品・名前と ねだんの 札・レジの 画面・店の 名前）は 3D の 中に 置く（必ず守るルール10）。
 * 形は konbini-parts.ts（工場の 道具で 作る）。
 *
 * 台本との 約束:
 *   地点: door・shelf・aisle・register／アップ: case・clerk・microwave
 *   押せる 物: item-<id>（item:chosen を 待つ 間）・clerk・door-out
 *   演出（fx）: item-on-counter・microwave-on・bag・register-total
 *   商品を 押すと、変数 item（名前）・itemid・price を 入れて「item:chosen」を 出す。
 */

/** 台本が 待つ 合図（ケースから 商品を 1つ 決めた）。 */
/** 上からの 光の かげを 落とさない・受けない 物に 付ける しるし（`@/three/helpers` の Sun が この しるしを 見る）。 */
const NO_SHADOW = { shadowSet: true };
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
  "s03-eat": ["item-on-counter", "register-total", "bag"],
};
/** とちゅうの 場面から 始めた ときに、選んだ ことに する 商品（セリフの %item%・%price% と、台の 上の 物に 使う）。 */
const DEFAULT_ITEM: KonbiniItemId = KONBINI_ITEMS[0]!.id;

/** 店員（名前の 無い 人）。店の 色の 制服。 */
const CLERK: AvatarConfig = {
  ...DEFAULT_AVATAR,
  outfit: "suit",
  figure: "f",
  hair: "#2b2019",
  hairStyle: "bob",
  height: 160,
  eyes: "smile",
  suit: "#2fa67c",
  shirt: "#ffffff",
  tie: "#ffd23f",
  pants: "#2c2f36",
  bag: false,
} as AvatarConfig;
/** ほかの 客（名前の 無い 人）。飲み物の 冷蔵庫の 前と、雑誌の たなの 前。 */
const CUSTOMERS: { look: AvatarConfig; pos: V3; yaw: number }[] = [
  { look: { ...npcLook(2, "casual"), bag: false }, pos: [-0.6, 0, -2.72], yaw: Math.PI },
  { look: { ...npcLook(7, "suit"), bag: true }, pos: [-2.4, 0, 3.02], yaw: 0 },
];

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
      // レジの 台ごしに、店員と レジの 画面（自分は 画面の 右の 外に いる）
      clerk: { pos: [2.55, 1.55, -1.15], look: [3.9, 1.22, -0.85], fov: 46 },
      microwave: { pos: [2.7, 1.5, -2.1], look: [4.6, 1.12, MICROWAVE_POS[2]], fov: 36 },
    },
    camera: { mode: "follow", distance: 3.6, height: 2.4 },
    bounds: { minX: -4.85, maxX: 4.85, minZ: -3.85, maxZ: 3.8, maxY: 2.85 },
    showPlayer: true,
  });

  const line = usePlay((s) => s.line);
  const itemId = usePlay((s) => s.vars.itemid) as KonbiniItemId | undefined;
  const price = usePlay((s) => s.vars.price) ?? "";
  const picking = usePlay((s) => s.waitingFor === ITEM_CHOSEN);
  const showClerk = useWaiting("clerk");
  const showDoor = useWaiting("door-out");

  const done = useMemo(() => DONE_AT[usePlay.getState().sectionId] ?? [], []);
  const [onCounter, setOnCounter] = useState(() => done.includes("item-on-counter"));
  const [bag, setBag] = useState(() => done.includes("bag"));
  const [total, setTotal] = useState(() => done.includes("register-total"));
  const [heating, setHeating] = useState(false);

  // とちゅうの 場面から 始めた ときは、商品が まだ 決まって いない。はじめの 商品を 選んだ ことに する
  useEffect(() => {
    const s = usePlay.getState();
    if (!(s.sectionId in DONE_AT) || s.vars.itemid) return;
    const item = KONBINI_ITEMS.find((i) => i.id === DEFAULT_ITEM)!;
    usePlay.setState({
      vars: { ...s.vars, item: itemName(item.id), itemid: item.id, price: String(item.price) },
    });
  }, []);

  useEffect(() => {
    let timer = 0;
    const off = onFx((id) => {
      if (id === "item-on-counter") setOnCounter(true);
      if (id === "bag") setBag(true);
      if (id === "register-total") setTotal(true);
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
        usePlay.setState((s) => ({
          vars: { ...s.vars, item: itemName(hit.id), itemid: hit.id, price: String(hit.price) },
        }));
        // おにぎりを 選んだら、食べ物ずかんに 入る（ずかんから「調べる」が できる。content/foods.json の onigiri）
        if (hit.id.startsWith("onigiri")) useGame.getState().eatFood("onigiri");
        // 台本は いま「click:item-…」を 受け取って、待ち直す ところ。待ち直した あとに 合図を 出す
        // （すぐ 出すと、台本が まだ 待って いないので 合図が すてられ、商品を 押しても 進まなかった）
        window.setTimeout(() => questEvents.emit(ITEM_CHOSEN), 0);
      }),
    [],
  );

  const room = useMemo(() => roomGeometry(), []);
  const ceiling = useMemo(() => ceilingGeometry(), []);
  const lights = useMemo(() => lightGeometry(), []);
  const warm = useMemo(() => warmLightGeometry(), []);
  const glass = useMemo(() => fridgeGlassGeometry(), []);
  const facings = useMemo(() => KONBINI_ITEMS.map((i) => itemFacing(i.id)), []);
  const bagGeo = useMemo(() => bagGeometry(), []);
  const chosenGeo = useMemo(
    () => (itemId && KONBINI_ITEMS.some((i) => i.id === itemId) ? itemGeometry(itemId) : undefined),
    [itemId],
  );
  const lightMat = useMemo(() => glowMaterial("#fffaf0", 1), []);
  const warmMat = useMemo(() => glowMaterial("#ffb347", 1.2), []);
  const glassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#e3f4f8",
        transparent: true,
        opacity: 0.16,
        roughness: 0.15,
        depthWrite: false,
      }),
    [],
  );
  useEffect(
    () => () => {
      for (const g of [room, ceiling, lights, warm, glass, bagGeo, ...facings]) g.dispose();
      lightMat.dispose();
      warmMat.dispose();
      glassMat.dispose();
    },
    [room, ceiling, lights, warm, glass, bagGeo, facings, lightMat, warmMat, glassMat],
  );
  useEffect(() => () => chosenGeo?.dispose(), [chosenGeo]);

  const sign = label(SIGN_KEY);
  // 弁当を 温めて いる 間は、台の 上の 弁当は 電子レンジの 中。ふくろが 出たら、商品は ふくろの 中
  const showChosen = onCounter && !bag && !(heating && itemId === "bento");

  return (
    <>
      {/* 明るい 店の 明かり（光の 決まり room ＋ 店の 左右を 明るく する 明かり 2つ） */}
      <Lights preset="room" />
      <pointLight position={[-3, 2.6, -1]} intensity={3} distance={9} color="#fff6e8" />
      <pointLight position={[3, 2.6, 1.2]} intensity={3} distance={9} color="#fff6e8" />
      <color attach="background" args={["#d9f0fb"]} />
      <mesh geometry={room} material={FLAT} />
      {/* 天井と 天井の 明かりは、かげを 落とさない（部屋じゅうが かげに ならない ように） */}
      <mesh geometry={ceiling} material={FLAT} userData={NO_SHADOW} raycast={() => null} />
      <mesh geometry={lights} material={lightMat} userData={NO_SHADOW} raycast={() => null} />
      <mesh geometry={warm} material={warmMat} raycast={() => null} />
      <mesh geometry={glass} material={glassMat} raycast={() => null} />
      <WalkSurface size={[ROOM_W, ROOM_D]} center={[0, 0]} />

      {/* 窓の 外（昼の 町の 通り）。手前の かべ いっぱいの ガラス */}
      <CanvasPanel
        width={ROOM_W}
        height={2.6}
        ppm={110}
        position={[0, 1.3, 3.985]}
        rotation={[0, Math.PI, 0]}
        emissive
        draw={(ctx, w, h) => drawStreet(ctx, w, h, false)}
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
        height={0.5}
        position={[-0.6, 2.62, -3.333]}
        fontText={sign}
        deps={[sign]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#0f6e49";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#8fd4f5";
          ctx.fillRect(0, h * 0.92, w, h * 0.08);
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
          ctx.fillStyle = "#0f6e49";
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
        <meshStandardMaterial color="#dccfba" />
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
              <mesh
                geometry={facings[i]}
                material={FLAT}
                position={pos}
                rotation={[0, Math.PI / 2, 0]}
              />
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
          </group>
        );
      })}

      {/* コピー機・コーヒーの 機械・時計・リサイクルの 箱 */}
      <Prop url="office/printer" position={[-4.55, 0, 1.35]} rotationY={Math.PI / 2} />
      <Prop
        url="office/coffee-machine"
        position={[4.72, COUNTER_Y, 0.55]}
        rotationY={-Math.PI / 2}
      />
      <Prop url="station/wall-clock" position={[4.98, 0, 1.95]} rotationY={-Math.PI / 2} />
      <Prop url="office/recycling" position={[4.62, 0, 1.95]} rotationY={-Math.PI / 2} />

      {/* レジの 画面（fx: register-total で、ねだんを 大きい 数字で 出す） */}
      <CanvasPanel
        width={0.42}
        height={0.23}
        position={SCREEN_POS}
        rotation={[0, -Math.PI / 2, 0]}
        emissive
        deps={[total, price]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#173f42";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#2fa67c";
          ctx.fillRect(w * 0.06, h * 0.84, w * 0.88, h * 0.04);
          if (total && price)
            drawRuby(ctx, `¥${price}`, w / 2, h * 0.7, {
              size: h * 0.56,
              color: "#ffffff",
              align: "center",
            });
        }}
      />

      {/* 電子レンジ（fx: microwave-on で、中が オレンジ色に 光る） */}
      {heating && <MicrowaveGlow />}

      {/* 台の 上の 商品（fx: item-on-counter）と レジぶくろ（fx: bag） */}
      {showChosen && chosenGeo && (
        <mesh
          geometry={chosenGeo}
          material={FLAT}
          position={ON_COUNTER}
          rotation={[0, -Math.PI / 2, 0]}
          raycast={() => null}
        />
      )}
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

      {/* ほかの 客 */}
      {CUSTOMERS.map((c, i) => (
        <group key={i} position={c.pos} rotation={[0, c.yaw, 0]}>
          <Suspense fallback={null}>
            <Chibi config={c.look} motion="idle" phase={i * 1.7} />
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
      <Ready />
    </>
  );
}

/** 小さい 札（こい 緑の 地に 白い 字。客の ほう＝-x を 向く）。 */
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
        ctx.fillStyle = "#0f6e49";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#8fd4f5";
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
      <mesh position={[x - 0.209, y + 0.15, z - 0.08]} material={mat} raycast={() => null}>
        <boxGeometry args={[0.006, 0.19, 0.3]} />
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
