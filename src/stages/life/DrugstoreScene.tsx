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
import {
  BOX_POS,
  BRAND,
  DOOR_X,
  DOOR_Z,
  DRUG_BLOCKS,
  DRUG_WALK,
  fridgeGlassGeometry,
  FRONT_Z,
  KAZE_X,
  KAZE_Y,
  kazeBoxGeometry,
  kazeShelfGeometry,
  lightGeometry,
  MASK_POS,
  MED_FRONT_Z,
  paperBagGeometry,
  PHARMACIST_POS,
  REGI_SCREEN,
  ROOM_D,
  ROOM_W,
  roomGeometry,
} from "@/stages/life/drugstore-parts";
import { DOOR_H, DOOR_LEAF_W, doorLeafGeometry } from "@/stages/life/supermarket-parts";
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
 * ドラッグストア（風邪を ひいた 月曜日の 朝）。docs/design/08_ランチと飲み会.md §5-1。
 * 部屋: x -5〜5・z -4〜4。入口は 手前（+z）の ガラスの かべの 右の 自動ドア。形は drugstore-parts.ts。
 * 進むのに 要る 字（売り場の 札・薬剤師さんの 札・薬の 箱の 飲み方・金額）は 3D の 中に 書く（必ず守るルール10）。
 *
 * 台本との 約束:
 *   地点: door・counter／アップ: pharmacist・box
 *   押せる 物: pharmacist・kaze-shelf・door-out
 *   演出（fx）: take-box・on-counter・register-total・paid
 */

type Carry = "none" | "box" | "counter" | "bag";

/** 復習で とちゅうの 場面から 始める ときの 見た目（その 時点で すんで いる fx）。 */
const DONE_AT: Record<string, string[]> = {
  "s03-read": ["take-box"],
};

/** 会計（風邪薬 1箱。税込）。台本の セリフと 同じ。 */
const TOTAL = "1,280";

/** 薬剤師さん（名前の 無い 人）。白い 上着。 */
const PHARMACIST: AvatarConfig = {
  ...DEFAULT_AVATAR,
  outfit: "suit",
  figure: "f",
  hair: "#2b2019",
  hairStyle: "tucked",
  height: 160,
  eyes: "softAlmond",
  suit: "#ffffff",
  shirt: "#d6ecf7",
  tie: "#2f9a5e",
  pants: "#3b4350",
  glasses: true,
  glassesStyle: "oval",
  bag: false,
  glassesColor: "#7a4a3e",
  faceShape: "oval",
  suitNeck: "open",
  neckwear: "lanyard",
  neckColor: "#2f9a5e",
  bagStyle: "none",
} as AvatarConfig;

/** ほかの 客（名前の 無い 人）。日用品を 見る 人・飲み物を 選ぶ 人。 */
const CUSTOMERS: { look: AvatarConfig; pos: V3; yaw: number }[] = [
  { look: { ...npcLook(5, "casual"), bag: false }, pos: [-3.95, 0, 0.6], yaw: -Math.PI / 2 },
  { look: { ...npcLook(10, "casual"), bag: true }, pos: [3.85, 0, 0.9], yaw: Math.PI / 2 },
];

/** 立つ 所。 */
const DOOR_STAND: V3 = [DOOR_X, 0, 1.5];
const COUNTER_STAND: V3 = [2.6, 0, -1.55];

const BLOCKS: Rect[] = [
  ...DRUG_BLOCKS,
  ...CUSTOMERS.map((c) => ({
    minX: c.pos[0] - 0.25,
    maxX: c.pos[0] + 0.25,
    minZ: c.pos[2] - 0.25,
    maxZ: c.pos[2] + 0.25,
  })),
];

/** 箱の 前の 面（+z を 向く）の 大きさ。字が 読める ように、本物より 少し 大きい。 */
const BOX_W = 0.34;
const BOX_H = 0.24;
const BOX_D = 0.09;

/**
 * 箱の アップ（箱を 画面の 右 3分の1 に 出す。選ぶ 問題の 画面に かくれない）。
 * スーパーの 札の アップ（SupermarketScene の sideShot）と 同じ 考え方。
 */
function sideShot(tag: V3, n: [number, number], d: number, up: number, angle: number): Shot {
  const side = d * Math.tan(angle);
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

const INK = "#3b2c23";
const NAVY = "#2f6fb0";

export function DrugstoreScene() {
  const boxFace: V3 = [BOX_POS[0], BOX_POS[1] + BOX_H / 2, BOX_POS[2] + BOX_D / 2 + 0.003];
  useSceneLayout({
    anchors: {
      door: { pos: DOOR_STAND, yaw: Math.PI },
      // 箱を 読む 場面（カウンターの 前。薬剤師さんが 正面）
      counter: { pos: COUNTER_STAND, yaw: Math.PI },
    },
    walk: DRUG_WALK,
    blocks: BLOCKS,
    shots: {
      // 薬剤師さんの 横から（前に 立つ 自分と ならんで 見える）
      pharmacist: {
        pos: [3.7, 1.6, -0.95],
        look: [PHARMACIST_POS[0] - 0.15, 1.15, PHARMACIST_POS[2] + 0.2],
        fov: 46,
      },
      box: sideShot(boxFace, [0, 1], 1.15, 0.14, 0.5),
    },
    camera: { mode: "follow", distance: 3.3, height: 2.3 },
    bounds: { minX: -4.85, maxX: 4.85, minZ: -3.85, maxZ: 3.85, maxY: 2.85 },
    showPlayer: true,
  });

  const line = usePlay((s) => s.line);
  const done = useMemo(() => DONE_AT[usePlay.getState().sectionId] ?? [], []);
  const [carry, setCarry] = useState<Carry>(() => (done.includes("take-box") ? "box" : "none"));
  const [total, setTotal] = useState(false);

  useEffect(
    () =>
      onFx((id) => {
        if (id === "take-box") setCarry("box");
        if (id === "on-counter") setCarry("counter");
        if (id === "register-total") setTotal(true);
        if (id === "paid") setCarry("bag");
      }),
    [],
  );

  const showPharmacist = useWaiting("pharmacist");
  const showShelf = useWaiting("kaze-shelf");
  const showDoor = useWaiting("door-out");

  const room = useMemo(() => roomGeometry(), []);
  const lights = useMemo(() => lightGeometry(), []);
  const glass = useMemo(() => fridgeGlassGeometry(), []);
  const shelfBoxes = useMemo(() => kazeShelfGeometry(), []);
  const shelfLeft = useMemo(() => kazeShelfGeometry(3), []);
  const bigBox = useMemo(() => kazeBoxGeometry(BOX_W, BOX_H, BOX_D), []);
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
      for (const g of [room, lights, glass, shelfBoxes, shelfLeft, bigBox]) g.dispose();
      lightMat.dispose();
      glassMat.dispose();
    },
    [room, lights, glass, shelfBoxes, shelfLeft, bigBox, lightMat, glassMat],
  );

  const sign = t("kusuri.sign");
  const yen = t("kusuri.yen");

  return (
    <>
      <hemisphereLight args={["#ffffff", "#dcdcd0", 1.85]} />
      <directionalLight position={[2, 8, 4]} intensity={0.95} color="#ffffff" />
      <ambientLight intensity={0.42} color="#f6fff8" />
      <pointLight position={[-2, 2.7, 0]} intensity={4.5} distance={10} color="#ffffff" />
      <pointLight position={[2.5, 2.7, -1.5]} intensity={4} distance={9} color="#ffffff" />
      <color attach="background" args={["#b8e8ff"]} />
      <ShopOutside front={FRONT_Z} seed={43} />
      <mesh geometry={room} material={FLAT} />
      <PartsArt geo={room} />
      <mesh geometry={glass} material={glassMat} raycast={() => null} />
      <LifeFinish kind="pharmacy" />
      <mesh geometry={lights} material={lightMat} raycast={() => null} />
      <WalkSurface size={[ROOM_W, ROOM_D]} center={[0, 0]} />

      <AutoDoor glass={glassMat} />

      {/* 店の 名前（おくの かべの 上。みどりの 板に 白い 字） */}
      <CanvasPanel
        width={2.6}
        height={0.46}
        position={[-2.6, 2.7, -3.985]}
        fontText={sign}
        draw={(ctx, w, h) => {
          ctx.fillStyle = BRAND;
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          // 十字（薬の 店の 印。字の 無い 形）
          const c = h * 0.5;
          const r = h * 0.3;
          ctx.fillRect(w * 0.07 - r * 0.33, c - r, r * 0.66, r * 2);
          ctx.fillRect(w * 0.07 - r, c - r * 0.33, r * 2, r * 0.66);
          drawRuby(ctx, sign, w * 0.55, h * 0.72, {
            size: h * 0.44,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
      <WordSpot
        word="drugstore"
        position={[-2.6, 2.7, -3.95]}
        size={[2.6, 0.46]}
        marker={[-1.0, 2.7, -3.85]}
      />

      {/* 天井から 下げた 売り場の 札（こい 色の 板に 白い 字。両面） */}
      {/* 風邪薬の 札は たなの 上に 立てる（天井から 下げると、店の 名前を かくす） */}
      <AreaSign k="kusuri.area.kaze" pos={[-2.6, 2.24, -3.54]} w={1.2} bg={NAVY} />
      <WordSpot
        word="kazegusuri"
        position={[-2.6, 2.24, -3.51]}
        size={[1.2, 0.36]}
        marker={[-1.75, 2.24, -3.44]}
      />
      <AreaSign
        k="kusuri.area.daily"
        pos={[-4.75, 2.2, 0]}
        w={1.2}
        bg="#8a5a9a"
        rotY={Math.PI / 2}
      />

      {/* 薬剤師さんの 札（大きい 字と、下の 小さい 字。+z を 向く） */}
      <CounterSign
        pos={[2.6, 2.3, -2.95]}
        w={1.5}
        top="kusuri.counter.top"
        sub="kusuri.counter.sub"
      />
      <WordSpot
        word="yakuzaishi"
        position={[2.6, 2.37, -2.92]}
        size={[1.5, 0.3]}
        marker={[3.55, 2.4, -2.85]}
      />

      {/* マスクの 台の ポップ（白い 板に みどりの 字）と 日本の なぜ？ */}
      <CanvasPanel
        width={0.5}
        height={0.2}
        position={[MASK_POS[0], 1.12, MASK_POS[2] - 0.24]}
        doubleSide
        fontText={t("kusuri.area.mask")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = BRAND;
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, t("kusuri.area.mask"), w / 2, h * 0.72, {
            size: h * 0.5,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
      <WhySpot
        why="mask"
        position={[MASK_POS[0], 0.75, MASK_POS[2]]}
        size={[0.8, 0.4, 0.55]}
        markerUp={0.55}
      />

      {/* 風邪薬の たな: 選ぶ 箱（押して 取る） */}
      <Interactable
        id="kaze-shelf"
        approach={[KAZE_X, MED_FRONT_Z + 0.65]}
        marker={[KAZE_X, KAZE_Y + 0.45, MED_FRONT_Z - 0.05]}
        disabled={!showShelf}
      >
        {carry === "none" && (
          <mesh
            geometry={shelfBoxes}
            material={FLAT}
            position={[KAZE_X, KAZE_Y + 0.013, MED_FRONT_Z - 0.05]}
          />
        )}
        <mesh position={[KAZE_X, KAZE_Y + 0.1, MED_FRONT_Z - 0.05]}>
          <boxGeometry args={[0.8, 0.3, 0.3]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      {carry !== "none" && (
        // 1つ 取った あとの たな（3こ のこる）
        <mesh
          geometry={shelfLeft}
          material={FLAT}
          position={[KAZE_X, KAZE_Y + 0.013, MED_FRONT_Z - 0.05]}
          raycast={() => null}
        />
      )}

      {/* カウンターの 上の 箱（読む 場面）と、箱の 前の 字 */}
      {carry === "counter" && (
        <group position={BOX_POS}>
          <mesh geometry={bigBox} material={FLAT} raycast={() => null} />
          <BoxFace />
          <WordSpot
            word="shokugo"
            position={[0.08, BOX_H * 0.27, BOX_D / 2 + 0.01]}
            size={[0.12, 0.05]}
            marker={[-0.24, BOX_H * 0.27, BOX_D / 2 + 0.03]}
          />
        </group>
      )}

      {/* レジの 客の 画面（fx: register-total で 合計を 出す） */}
      <CanvasPanel
        width={0.34}
        height={0.2}
        position={REGI_SCREEN}
        emissive
        deps={[total]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#10151c";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = BRAND;
          ctx.fillRect(w * 0.06, h * 0.84, w * 0.88, h * 0.04);
          if (total)
            drawRuby(ctx, `${TOTAL}${yen}`, w / 2, h * 0.7, {
              size: h * 0.42,
              color: "#ffffff",
              align: "center",
            });
        }}
      />

      {/* 薬剤師さん（カウンターの おく） */}
      <Interactable
        id="pharmacist"
        approach={[COUNTER_STAND[0], COUNTER_STAND[2]]}
        marker={[PHARMACIST_POS[0], 1.65, PHARMACIST_POS[2]]}
        disabled={!showPharmacist}
      >
        <group position={PHARMACIST_POS}>
          <Suspense fallback={null}>
            <Chibi
              config={PHARMACIST}
              motion={line?.who === "pharmacist" ? "talking" : "idle"}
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
            <Chibi detail="far" config={c.look} motion="idle" phase={i * 1.7} />
          </Suspense>
        </group>
      ))}

      {/* 自分が 持って いる 箱・袋 */}
      {carry === "box" && <Carried kind="box" />}
      {carry === "bag" && <Carried kind="bag" />}

      <Prop url="station/wall-clock" position={[4.98, 0, 3.0]} rotationY={-Math.PI / 2} />
      <Prop url="office/recycling" position={[-4.5, 0, 3.65]} rotationY={Math.PI} />

      {/* 出口（自動ドア） */}
      <Interactable
        id="door-out"
        approach={[DOOR_X, 3.55]}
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

/**
 * 箱の 前の 面: 上は 青い 帯に 白い 字（風邪薬・名前）、下は 白い 地に「飲み方」の 表。
 * 薬の 名前は 作り物（実在の 商品の 名前・会社の 名前を 書かない）。
 */
function BoxFace() {
  const kind = t("kusuri.box.kind");
  const name = t("kusuri.box.name");
  const count = t("kusuri.box.count");
  const how = t("kusuri.box.how");
  const times = t("kusuri.box.times");
  const when = t("kusuri.box.when");
  const dose = t("kusuri.box.dose");
  const age = t("kusuri.box.age");
  return (
    <CanvasPanel
      width={BOX_W}
      height={BOX_H}
      ppm={2400}
      position={[0, BOX_H / 2, BOX_D / 2 + 0.003]}
      fontText={`${kind}${name}${count}${how}${times}${when}${dose}${age}`}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        // 上の 青い 帯と 黄色い 線（kazeBoxGeometry と 同じ 高さ）
        ctx.fillStyle = NAVY;
        ctx.fillRect(0, 0, w, h * 0.34);
        ctx.fillStyle = "#ffd23f";
        ctx.fillRect(0, h * 0.34, w, h * 0.05);
        const white = { color: "#ffffff" } as const;
        drawRuby(ctx, kind, w * 0.04, h * 0.13, { ...white, size: h * 0.065, align: "left" });
        drawRuby(ctx, name, w * 0.04, h * 0.3, { ...white, size: h * 0.13, align: "left" });
        drawRuby(ctx, count, w * 0.96, h * 0.3, { ...white, size: h * 0.07, align: "right" });
        // 下の「飲み方」の 表（読む ための 字は 大きく）
        ctx.fillStyle = NAVY;
        ctx.fillRect(w * 0.03, h * 0.44, w * 0.26, h * 0.1);
        drawRuby(ctx, how, w * 0.16, h * 0.52, { ...white, size: h * 0.06, align: "center" });
        ctx.strokeStyle = NAVY;
        ctx.lineWidth = h * 0.012;
        ctx.strokeRect(w * 0.03, h * 0.54, w * 0.94, h * 0.43);
        ctx.fillStyle = "#cfe0f2";
        ctx.fillRect(w * 0.03, h * 0.755, w * 0.94, h * 0.006);
        drawRuby(ctx, times, w * 0.07, h * 0.72, { size: h * 0.11, color: INK, align: "left" });
        drawRuby(ctx, when, w * 0.93, h * 0.72, {
          size: h * 0.11,
          color: "#c8382e",
          align: "right",
        });
        drawRuby(ctx, dose, w * 0.07, h * 0.93, { size: h * 0.11, color: INK, align: "left" });
        drawRuby(ctx, age, w * 0.93, h * 0.92, { size: h * 0.07, color: INK, align: "right" });
      }}
    />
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

/** カウンターの 上の 札（みどりの 板に 白い 字。下は 白い 帯に みどりの 字）。 */
function CounterSign({ pos, w, top, sub }: { pos: V3; w: number; top: UiKey; sub: UiKey }) {
  const a = t(top);
  const b = t(sub);
  return (
    <CanvasPanel
      width={w}
      height={0.56}
      position={pos}
      doubleSide
      fontText={`${a}${b}`}
      draw={(ctx, cw, ch) => {
        ctx.fillStyle = BRAND;
        ctx.fillRect(0, 0, cw, ch);
        drawRuby(ctx, a, cw / 2, ch * 0.5, { size: ch * 0.3, color: "#ffffff", align: "center" });
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(cw * 0.06, ch * 0.58, cw * 0.88, ch * 0.36);
        drawRuby(ctx, b, cw / 2, ch * 0.88, { size: ch * 0.17, color: BRAND, align: "center" });
      }}
    />
  );
}

/** 自分が 持って いる 箱・袋（自分の 右の 手の 横に ついて くる）。 */
function Carried({ kind }: { kind: "box" | "bag" }) {
  const ref = useRef<THREE.Group>(null);
  const geo = useMemo(() => (kind === "box" ? kazeBoxGeometry() : paperBagGeometry()), [kind]);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const yaw = player.yaw;
    const side = 0.34;
    const fwd = 0.08;
    g.position.set(
      player.pos.x - Math.cos(yaw) * side + Math.sin(yaw) * fwd,
      kind === "box" ? 0.62 : 0.3,
      player.pos.z + Math.sin(yaw) * side + Math.cos(yaw) * fwd,
    );
    g.rotation.y = yaw;
    g.visible = !player.pose;
  });
  return (
    <group ref={ref}>
      <mesh geometry={geo} material={FLAT} raycast={() => null} />
    </group>
  );
}

/** 自動ドア（2まいの ガラス）。自分が 近づくと 左右に 開く。スーパーの 自動ドアと 同じ 形。 */
function AutoDoor({ glass }: { glass: THREE.Material }) {
  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const open = useRef(0);
  const frame = useMemo(() => doorLeafGeometry(), []);
  useEffect(() => () => frame.dispose(), [frame]);
  useFrame((_, dt) => {
    const near = Math.abs(player.pos.x - DOOR_X) < 1.3 && player.pos.z > 2.6;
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
