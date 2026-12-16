import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { block, box, cyl, FLAT, merge } from "@/factory/kit";
import { Prop, SkyDome } from "@/factory/props";
import { AR_RUBY, drawRuby } from "@/factory/text-canvas";
import { playSfx } from "@/lib/audio";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { Chibi } from "@/three/Chibi";
import { Crowd, Walkers } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WordSpot } from "@/three/WordSpot";
import { Lights, Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";
import { cameraAim, player, walkTo } from "@/three/player";

/**
 * 稲荷駅の 前から 伏見稲荷大社（週末の 京都。docs/design/13_週ごとの並び.md §6-1）。
 * 駅を 出ると すぐ 大きい 赤い 鳥居（京都市の 公式の 観光サイトで 確かめた）→ 手水舎 → 本殿 → 千本鳥居 → 帰りに おみやげの 店。
 * 建物は どれも 作り物（本物の 写真・ロゴは 使わない）。形は 箱と 円柱で 軽く 作る（同じ 鳥居を くり返すので 1回の 描画）。
 * 進むのに 要る 字（駅の 名前・手水の 手順の 札・千本鳥居・おみやげ）は 3D の 中に 書く（必ず守るルール10）。
 *
 * 台本との 約束:
 *   地点: station（駅を 出た 所）・torii（大きい 鳥居を くぐった 所）・chozuya（手水舎の 前）・honden（本殿の 前の 右）
 *   アップ: torii-big・chozuya・chozuya-sign・honden・tanaka・walkers・omiyage
 *   押せる 物: torii-big・chozuya・hishaku・honden・saisen・suzu・senbon・photo-mid・photo-side・omiyage
 *   演出（fx）: wash-left・wash-right・wash-mouth・wash-done・coin・bell・photo・buy
 */

const VERMILION = "#e0532f";
const VERMILION_DARK = "#b9401f";
const BLACK = "#2a2523";

/** 歩ける 所（参道の ひろば）。本殿の 段と 千本鳥居の 中へは 入らない。 */
const PLAZA: Rect = { minX: -7.4, maxX: 9.6, minZ: -12.0, maxZ: 10.6 };
/** 大きい 鳥居（z の 位置と 柱の 間）。 */
const TORII_Z = 3.2;
const TORII_HALF = 2.5;
/** 手水舎（屋根の 中心）。 */
const CHOZU: V3 = [-5.6, 0, -4.2];
/** 手水の 手順の 札（手水舎の おくの はしら に はる。+x を 向く）。 */
const CHOZU_SIGN: V3 = [-6.95, 1.55, -4.2];
/** ひしゃくの ふだんの 場所（水の 上の 竹の たな）。 */
const HISHAKU_REST: V3 = [-5.25, 0.98, -4.0];
/** 本殿（段の 前の はし）。 */
const HONDEN_FRONT = -13.6;
const SAISEN: V3 = [0, 0, -12.7];
const SUZU: V3 = [0.55, 0, -13.25];
/** 千本鳥居の 入口（x）と、はじまりの z。 */
const SENBON_X = 7.2;
const SENBON_Z0 = -12.6;
/** 田中さん（架空の 人。千本鳥居の 入口の まん中で 止まって 写真を 撮る）。 */
const TANAKA: V3 = [SENBON_X, 0, -13.5];
/** 写真を 撮る 所（まん中 = 人の じゃま・はし = よい）。 */
const PHOTO_MID: [number, number] = [SENBON_X, -11.7];
const PHOTO_SIDE: [number, number] = [SENBON_X + 1.9, -11.4];
/** おみやげの 店（駅の 左。+x を 向く）。 */
const SHOP: V3 = [-6.2, 0, 7.6];

const TANAKA_LOOK: AvatarConfig = {
  ...DEFAULT_AVATAR,
  outfit: "casual",
  casualStyle: "hoodie",
  figure: "m",
  hair: "#3a2a22",
  hairStyle: "spiky",
  height: 168,
  coat: "#e8b04a",
  pants: "#4a5568",
  hat: "cap",
  hatColor: "#2f6fb0",
  bag: true,
} as AvatarConfig;

const STAFF_LOOK: AvatarConfig = {
  ...DEFAULT_AVATAR,
  outfit: "casual",
  casualStyle: "cardigan",
  figure: "f",
  hair: "#2c211c",
  hairStyle: "bun",
  height: 156,
  eyes: "smile",
  coat: "#c2452f",
  pants: "#3d3a3a",
  bag: false,
} as AvatarConfig;

export function InariScene() {
  useSceneLayout({
    anchors: {
      // 駅の 前。うしろの 駅の 建物に カメラが ぶつからない 所（鳥居が 画面に 入る）
      station: { pos: [0, 0, 6.2], yaw: Math.PI },
      torii: { pos: [0, 0, 1.6], yaw: Math.PI },
      chozuya: { pos: [-3.7, 0, -4.2], yaw: Math.PI },
      honden: { pos: [3.4, 0, -10.6], yaw: Math.PI * 0.8 },
    },
    walk: [PLAZA],
    blocks: [
      // 大きい 鳥居の 柱
      ...[-TORII_HALF, TORII_HALF].map((x): Rect => ({
        minX: x - 0.4,
        maxX: x + 0.4,
        minZ: TORII_Z - 0.4,
        maxZ: TORII_Z + 0.4,
      })),
      // 手水舎の 水ばち
      { minX: CHOZU[0] - 1.2, maxX: CHOZU[0] + 0.6, minZ: CHOZU[2] - 0.8, maxZ: CHOZU[2] + 0.8 },
      // お賽銭の 箱
      { minX: -0.9, maxX: 0.9, minZ: SAISEN[2] - 0.45, maxZ: SAISEN[2] + 0.45 },
      // おみやげの 店の 台
      { minX: SHOP[0] - 1.0, maxX: SHOP[0] + 0.9, minZ: SHOP[2] - 1.6, maxZ: SHOP[2] + 1.6 },
      // 駅の 建物
      { minX: -4.6, maxX: 4.6, minZ: 10.8, maxZ: 16 },
    ],
    shots: {
      "torii-big": { pos: [1.4, 1.5, TORII_Z + 6.2], look: [0, 3.6, TORII_Z], fov: 55 },
      // 札の 正面から（屋根の 柱が 札の 字に かからない）
      chozuya: { pos: [-2.3, 2.0, -4.2], look: [CHOZU[0] - 0.4, 1.15, CHOZU[2]], fov: 52 },
      "chozuya-sign": {
        pos: [CHOZU_SIGN[0] + 2.1, 1.6, CHOZU_SIGN[2] + 0.35],
        look: [CHOZU_SIGN[0], 1.5, CHOZU_SIGN[2]],
        fov: 46,
      },
      // お賽銭の 箱（下）と 鈴（上）の 両方が、セリフの 枠の 上に 入る
      honden: { pos: [3.0, 2.2, -7.0], look: [0, 1.0, -13.4], fov: 58 },
      tanaka: { pos: [SENBON_X + 2.2, 1.7, -9.2], look: [SENBON_X, 1.1, -13.8], fov: 46 },
      walkers: { pos: [SENBON_X + 2.0, 1.8, -9.0], look: [SENBON_X, 1.0, -14.6], fov: 50 },
      omiyage: { pos: [SHOP[0] + 3.4, 1.8, SHOP[2] + 1.7], look: [SHOP[0], 1.1, SHOP[2]], fov: 48 },
    },
    // 低めの カメラ（遠くの 鳥居・本殿が 画面の 上で 切れない）
    camera: { mode: "follow", distance: 4.2, height: 1.9 },
    bounds: { minX: -9, maxX: 11, minZ: -14, maxZ: 10.4, maxY: 12 },
    showPlayer: true,
  });

  const waiting = usePlay((s) => s.waitingFor);
  const on = (id: string) => waiting === `click:${id}`;
  const [tanakaAside, setTanakaAside] = useState(false);

  useEffect(
    () =>
      onFx((id) => {
        if (id === "coin") playSfx("coin");
        if (id === "bell") playSfx("suzu");
        if (id === "buy") playSfx("ok");
        if (id === "photo") {
          playSfx("shutter");
          // 田中さんも はしへ よける（あとの 人が 通れる）
          window.setTimeout(() => setTanakaAside(true), 700);
        }
        if (id.startsWith("wash-") && id !== "wash-done") playSfx("water");
      }),
    [],
  );

  // おみやげの 店は 千本鳥居の うしろ（駅の 近く）。目当てが 出たら、カメラを 店の 方へ 向ける（店が 画面に 入る）
  useEffect(() => {
    if (waiting !== "click:omiyage") return;
    const aim = () => {
      cameraAim.yaw = Math.atan2(SHOP[0] - player.pos.x, SHOP[2] - player.pos.z);
    };
    aim();
    // 千本鳥居の よこの しげみから 広い 所へ 出る（カメラが しげみの 中に 入らない）
    walkTo(4.2, -5.0, aim);
  }, [waiting]);

  const ground = useMemo(() => groundGeometry(), []);
  const bigTorii = useMemo(() => toriiGeometry(TORII_HALF * 2, 6.2, 0.3, true), []);
  const senbon = useMemo(() => senbonGeometry(), []);
  const station = useMemo(() => stationGeometry(), []);
  const chozuya = useMemo(() => chozuyaGeometry(), []);
  const honden = useMemo(() => hondenGeometry(), []);
  const shop = useMemo(() => shopGeometry(), []);
  const hill = useMemo(() => hillGeometry(), []);

  return (
    <>
      <Lights preset="day" />
      <SkyDome />
      <mesh geometry={ground} material={FLAT} raycast={() => null} />
      <mesh geometry={hill} material={FLAT} raycast={() => null} />
      <WalkSurface size={[18, 24]} center={[1, -0.7]} />

      {/* 稲荷駅（作り物の 小さい 駅。名前の 板は 参道の 方を 向く） */}
      <mesh geometry={station} material={FLAT} raycast={() => null} />
      <Board
        position={[0, 3.05, 10.72]}
        rotationY={0}
        size={[2.4, 0.55]}
        text={t("kyoto.sign.station")}
        bg="#ffffff"
        fg="#2a2523"
        en="Inari Station"
      />

      {/* 大きい 鳥居（駅を 出ると すぐ 見える） */}
      <Interactable
        id="torii-big"
        approach={[0.2, TORII_Z + 1.5]}
        marker={[0, 6.9, TORII_Z]}
        disabled={!on("torii-big")}
      >
        <mesh geometry={bigTorii} material={FLAT} position={[0, 0, TORII_Z]} />
      </Interactable>
      <Board
        position={[0, 4.85, TORII_Z + 0.2]}
        size={[0.8, 0.9]}
        text={t("kyoto.sign.shrine")}
        bg="#1f1b1a"
        fg="#ffffff"
        vertical
      />

      {/* 参道の 石の 灯ろうと 松 */}
      <Suspense fallback={null}>
        {[7, 0.2, -6.5].flatMap((z) =>
          [-3.3, 3.3].map((x) => (
            <Prop key={`l${x}${z}`} url="kyoto/stone-lantern" position={[x, 0, z]} />
          )),
        )}
        {(
          [
            [-8.6, 2.5],
            [-8.8, -9],
            [10.6, 4],
            [10.8, -6],
            [-4.5, -16.5],
            [5, -17.5],
          ] as const
        ).map(([x, z]) => (
          <Prop key={`p${x}${z}`} url="kyoto/tall-pine" position={[x, 0, z]} />
        ))}
        {(
          [
            [-7.8, 4.6],
            [9.9, 0.5],
            [-8.0, -6.8],
            [4.2, -6.2],
          ] as const
        ).map(([x, z]) => (
          <Prop key={`y${x}${z}`} url="kyoto/young-pine" position={[x, 0, z]} scale={0.8} />
        ))}
      </Suspense>

      {/* 手水舎 */}
      <Interactable
        id="chozuya"
        approach={[-3.75, -4.2]}
        marker={[CHOZU[0], 3.2, CHOZU[2]]}
        disabled={!on("chozuya")}
      >
        <mesh geometry={chozuya} material={FLAT} position={CHOZU} />
      </Interactable>
      <Water />
      <ChozuSign />
      <Hishaku enabled={on("hishaku")} />

      {/* 本殿・お賽銭の 箱・鈴 */}
      <Interactable
        id="honden"
        approach={[0, -11.2]}
        marker={[0, 5.8, -15.2]}
        disabled={!on("honden")}
      >
        <mesh geometry={honden} material={FLAT} />
      </Interactable>
      <Saisen enabled={on("saisen")} />
      <Suzu enabled={on("suzu")} />

      {/* 千本鳥居（同じ 形の 鳥居を ならべた 1つの 形） */}
      <Interactable
        id="senbon"
        approach={[SENBON_X, -10.8]}
        marker={[SENBON_X, 3.0, SENBON_Z0]}
        disabled={!on("senbon")}
      >
        <mesh geometry={senbon} material={FLAT} />
      </Interactable>
      <Board
        position={[SENBON_X + 1.55, 1.45, -11.9]}
        rotationY={-0.35}
        size={[1.0, 0.42]}
        text={t("kyoto.sign.senbon")}
        bg="#fff8ec"
        fg="#2a2523"
        post
      />
      <WordSpot word="torii" position={[SENBON_X + 1.7, 1.42, -11.83]} size={[0.45, 0.2]} />
      <PhotoSpots enabled={on("photo-side")} />

      {/* 田中さん（架空の 人）。写真の あとは はしへ よける */}
      <group
        position={tanakaAside ? [SENBON_X + 0.75, 0, -12.2] : TANAKA}
        rotation={[0, tanakaAside ? -0.6 : 0.15, 0]}
      >
        <Chibi config={TANAKA_LOOK} motion="phone" holding="phone" />
      </group>
      {/* 田中さんの うしろで 待って いる 人 */}
      <Crowd
        people={[
          { pos: [SENBON_X - 0.25, 0, -15.2], yaw: 0, casual: true, holding: null },
          { pos: [SENBON_X + 0.35, 0, -15.9], yaw: 0.1, casual: true, holding: "phone" },
        ]}
      />
      <Walkers
        people={[
          { from: [-2.2, 9.5], to: [-1.4, -10.5], speed: 0.9, at: 0.2, casual: true },
          { from: [1.6, -10.5], to: [1.2, 9.5], speed: 0.85, at: 0.55, casual: true },
          { from: [-1.0, 9.0], to: [-0.6, -9.5], speed: 1.0, at: 0.8, casual: true },
        ]}
      />

      {/* おみやげの 店 */}
      <Interactable
        id="omiyage"
        approach={[SHOP[0] + 1.75, SHOP[2]]}
        marker={[SHOP[0] + 0.6, 2.9, SHOP[2]]}
        disabled={!on("omiyage")}
      >
        <mesh geometry={shop} material={FLAT} position={SHOP} />
      </Interactable>
      <Board
        position={[SHOP[0] + 0.95, 2.45, SHOP[2]]}
        rotationY={Math.PI / 2}
        size={[1.6, 0.42]}
        text={t("kyoto.sign.shop")}
        bg="#c2452f"
        fg="#ffffff"
      />
      <Board
        position={[SHOP[0] + 0.93, 1.02, SHOP[2] + 0.9]}
        rotationY={Math.PI / 2}
        size={[0.7, 0.26]}
        text={t("kyoto.sign.okashi")}
        bg="#fff4dc"
        fg="#2a2523"
      />
      <WordSpot word="omiyage" position={[SHOP[0] + 0.98, 2.45, SHOP[2]]} size={[0.9, 0.24]} />
      <group position={[SHOP[0] - 0.55, 0, SHOP[2] - 0.2]} rotation={[0, Math.PI / 2, 0]}>
        <Chibi config={STAFF_LOOK} motion={on("omiyage") ? "wave" : "idle"} />
      </group>

      <Flash />
      <Ready />
    </>
  );
}

/** 字の 板（作り物の 看板。濃い 地には 白い 字）。vertical は たて書き（鳥居の 額）。 */
export function Board({
  position,
  rotationY = 0,
  size,
  text,
  bg,
  fg,
  en,
  vertical = false,
  post = false,
}: {
  position: V3;
  rotationY?: number;
  size: [number, number];
  text: string;
  bg: string;
  fg: string;
  en?: string;
  vertical?: boolean;
  post?: boolean;
}) {
  const frame = useMemo(
    () =>
      merge([
        box(size[0] + 0.08, size[1] + 0.08, 0.06, vertical ? "#c9a24a" : "#6b5a4c", {
          pos: [0, 0, -0.035],
        }),
        ...(post
          ? [box(0.07, position[1], 0.07, "#6b5a4c", { pos: [0, -position[1] / 2, -0.06] })]
          : []),
      ]),
    [size, vertical, post, position],
  );
  const dark = bg !== "#ffffff" && !bg.startsWith("#ff") && !bg.startsWith("#fb");
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={frame} material={FLAT} raycast={() => null} />
      <CanvasPanel
        width={size[0]}
        height={size[1]}
        ppm={vertical ? 300 : 360}
        fontText={text}
        draw={(ctx, w, h) => {
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, w, h);
          const o = { color: fg, rubyColor: dark ? AR_RUBY : "#0a6bd6" };
          if (vertical) {
            // たて書き: 1字ずつ 上から（ふりがなは 付けない 額の 飾り。同じ 名前は 下の 案内で 読める）
            const chars = [...text];
            const step = (h * 0.9) / chars.length;
            ctx.fillStyle = fg;
            ctx.textAlign = "center";
            ctx.font = `900 ${Math.min(w * 0.62, step * 0.86)}px "M PLUS Rounded 1c", sans-serif`;
            chars.forEach((c, i) => ctx.fillText(c, w / 2, h * 0.05 + step * (i + 0.85)));
            ctx.textAlign = "left";
            return;
          }
          drawRuby(ctx, text, w / 2, en ? h * 0.62 : h * 0.78, {
            ...o,
            size: h * (en ? 0.38 : 0.46),
            align: "center",
          });
          if (en) {
            ctx.font = `700 ${h * 0.16}px sans-serif`;
            ctx.fillStyle = fg;
            ctx.textAlign = "center";
            ctx.fillText(en, w / 2, h * 0.88);
            ctx.textAlign = "left";
          }
        }}
      />
    </group>
  );
}

/** 手水の 水（ゆっくり 光る 水の 面）。 */
function Water() {
  const ref = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.emissiveIntensity = 0.25 + Math.sin(clock.elapsedTime * 2) * 0.08;
  });
  return (
    <mesh
      position={[CHOZU[0], 0.78, CHOZU[2]]}
      rotation={[-Math.PI / 2, 0, 0]}
      raycast={() => null}
    >
      <planeGeometry args={[1.5, 0.7]} />
      <meshStandardMaterial
        ref={ref}
        color="#8fd3ef"
        emissive="#6cc4ea"
        emissiveIntensity={0.25}
        roughness={0.15}
      />
    </mesh>
  );
}

/** 手水の 手順の 札（白い 板・黒い 字。① 〜 ④）。 */
function ChozuSign() {
  const lines: UiKey[] = [
    "kyoto.sign.chozu1",
    "kyoto.sign.chozu2",
    "kyoto.sign.chozu3",
    "kyoto.sign.chozu4",
  ];
  const all = [t("kyoto.sign.chozu"), ...lines.map((k) => t(k))].join("");
  return (
    <group position={CHOZU_SIGN} rotation={[0, Math.PI / 2, 0]}>
      <mesh position={[0, 0, -0.04]} raycast={() => null}>
        <boxGeometry args={[1.66, 1.06, 0.05]} />
        <meshStandardMaterial color="#6b5a4c" />
      </mesh>
      <CanvasPanel
        width={1.6}
        height={1.0}
        ppm={420}
        fontText={all}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#fffdf6";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = VERMILION;
          ctx.fillRect(0, 0, w, h * 0.17);
          drawRuby(ctx, t("kyoto.sign.chozu"), w * 0.04, h * 0.14, {
            size: h * 0.085,
            color: "#ffffff",
            rubyColor: "#ffffff",
          });
          lines.forEach((k, i) => {
            drawRuby(ctx, t(k), w * 0.04, h * (0.36 + i * 0.185), {
              size: h * 0.068,
              color: i === 3 ? "#b9401f" : "#2a2523",
              rubyColor: "#0a6bd6",
            });
          });
        }}
      />
    </group>
  );
}

/** ひしゃく（押すと 手を 洗う 動き。fx wash-left・wash-right・wash-mouth・wash-done）。 */
function Hishaku({ enabled }: { enabled: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const drops = useRef<THREE.InstancedMesh>(null);
  const state = useRef({ mode: "rest" as "rest" | "left" | "right" | "mouth", at: 0 });
  const geo = useMemo(
    () =>
      merge([
        // 竹の 柄と 小さい 器
        box(0.03, 0.03, 0.62, "#d8c08a", { pos: [0, 0, 0.18] }),
        cyl(0.075, 0.1, "#e7d3a3", { pos: [0, 0.03, -0.14] }, 12),
        cyl(0.06, 0.01, "#8fd3ef", { pos: [0, 0.085, -0.14] }, 12),
      ]),
    [],
  );
  useEffect(
    () =>
      onFx((id) => {
        const m = { "wash-left": "left", "wash-right": "right", "wash-mouth": "mouth" } as const;
        if (id in m) state.current = { mode: m[id as keyof typeof m], at: performance.now() };
        if (id === "wash-done") state.current = { mode: "rest", at: performance.now() };
      }),
    [],
  );
  const tmp = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const { mode, at } = state.current;
    const s = (performance.now() - at) / 1000;
    const base = new THREE.Vector3(...HISHAKU_REST);
    if (mode === "rest") {
      g.position.lerp(base, 0.15);
      g.rotation.set(0, Math.PI / 2, 0);
    } else {
      // 自分の 前（胸の 高さ）へ 持って きて、手に 水を かける ように かたむける
      const p = player.pos;
      const side = mode === "left" ? -0.18 : mode === "right" ? 0.18 : 0;
      const target = new THREE.Vector3(p.x - 0.42, 1.08, p.z + side);
      g.position.lerp(target, 0.12);
      const tilt = Math.min(1, s * 1.5) * (mode === "mouth" ? 0.6 : 1.0);
      g.rotation.set(tilt, Math.PI / 2, 0);
    }
    const im = drops.current;
    if (!im) return;
    const pouring = mode !== "rest" && s > 0.4 && s < 1.6;
    for (let i = 0; i < 12; i += 1) {
      const k = (((s * 2.2 + i / 12) % 1) + 1) % 1;
      tmp.position.set(
        g.position.x - 0.02,
        g.position.y - 0.05 - k * 0.45,
        g.position.z + (i % 3) * 0.02 - 0.12,
      );
      tmp.scale.setScalar(pouring ? 1 : 0.0001);
      tmp.updateMatrix();
      im.setMatrixAt(i, tmp.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <Interactable
        id="hishaku"
        approach={[-3.75, -4.0]}
        marker={[HISHAKU_REST[0], 1.55, HISHAKU_REST[2]]}
        disabled={!enabled}
      >
        <group ref={ref} position={HISHAKU_REST} rotation={[0, Math.PI / 2, 0]}>
          <mesh geometry={geo} material={FLAT} />
        </group>
      </Interactable>
      <instancedMesh ref={drops} args={[undefined, undefined, 12]} raycast={() => null}>
        <sphereGeometry args={[0.018, 6, 4]} />
        <meshBasicMaterial color="#7fd0f2" />
      </instancedMesh>
    </>
  );
}

/** お賽銭の 箱（押すと 小さい お金が 入る）。 */
function Saisen({ enabled }: { enabled: boolean }) {
  const coin = useRef<THREE.Mesh>(null);
  const at = useRef(-10);
  useEffect(() => onFx((id) => id === "coin" && (at.current = performance.now() / 1000)), []);
  const geo = useMemo(() => {
    const p: THREE.BufferGeometry[] = [block(1.6, 0.75, 0.8, "#7a5233", { pos: [0, 0, 0] })];
    // 上の 格子（すきまに お金を 入れる）
    for (let i = -6; i <= 6; i += 1)
      p.push(box(0.05, 0.06, 0.8, "#5c3c24", { pos: [i * 0.12, 0.78, 0] }));
    return merge(p);
  }, []);
  useFrame(() => {
    const m = coin.current;
    if (!m) return;
    const s = performance.now() / 1000 - at.current;
    m.visible = s >= 0 && s < 0.9;
    if (!m.visible) return;
    const k = s / 0.9;
    m.position.set(0.1, 1.5 + Math.sin(k * Math.PI) * 0.5 - k * 0.7, SAISEN[2] + 0.9 - k * 0.9);
    m.rotation.x = s * 12;
  });
  return (
    <>
      <Interactable
        id="saisen"
        approach={[0, SAISEN[2] + 1.15]}
        marker={[0, 1.25, SAISEN[2]]}
        disabled={!enabled}
      >
        <mesh geometry={geo} material={FLAT} position={SAISEN} />
      </Interactable>
      <mesh ref={coin} visible={false} raycast={() => null}>
        <cylinderGeometry args={[0.05, 0.05, 0.012, 14]} />
        <meshStandardMaterial color="#e6c35a" metalness={0.4} roughness={0.3} />
      </mesh>
    </>
  );
}

/** 鈴と 鈴の なわ（押すと ゆれる）。 */
function Suzu({ enabled }: { enabled: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const at = useRef(-10);
  useEffect(() => onFx((id) => id === "bell" && (at.current = performance.now() / 1000)), []);
  const geo = useMemo(() => {
    const p: THREE.BufferGeometry[] = [];
    // 赤と 白の なわ（上から 下へ）
    for (let i = 0; i < 10; i += 1)
      p.push(cyl(0.045, 0.22, i % 2 ? "#ffffff" : "#d9412a", { pos: [0, -0.45 - i * 0.22, 0] }, 8));
    // 金の 鈴（上）
    p.push(cyl(0.2, 0.26, "#e2b94a", { pos: [0, -0.2, 0] }, 14));
    return merge(p);
  }, []);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const s = performance.now() / 1000 - at.current;
    g.rotation.x = s >= 0 && s < 2.5 ? Math.sin(s * 9) * 0.22 * (1 - s / 2.5) : 0;
  });
  return (
    <Interactable
      id="suzu"
      approach={[SUZU[0] - 0.2, SAISEN[2] + 1.15]}
      marker={[SUZU[0] + 0.3, 2.3, SUZU[2]]}
      disabled={!enabled}
    >
      <group ref={ref} position={[SUZU[0], 3.6, SUZU[2]]}>
        <mesh geometry={geo} material={FLAT} />
      </group>
    </Interactable>
  );
}

/** 写真を 撮る 所（地面の 丸 2つ。まん中と はし）。 */
function PhotoSpots({ enabled }: { enabled: boolean }) {
  if (!enabled) return null;
  return (
    <>
      {(
        [
          ["photo-mid", PHOTO_MID],
          ["photo-side", PHOTO_SIDE],
        ] as const
      ).map(([id, [x, z]]) => (
        <Interactable key={id} id={id} approach={[x, z]} marker={[x, 1.1, z]}>
          <mesh position={[x, 0.03, z]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.42, 24]} />
            <meshBasicMaterial color="#9ad8ff" transparent opacity={0.7} />
          </mesh>
          <mesh position={[x, 0.55, z]}>
            <boxGeometry args={[0.3, 0.2, 0.12]} />
            <meshStandardMaterial color="#3a3f4b" />
          </mesh>
          <mesh position={[x, 0.55, z + 0.08]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.06, 0.06, 0.06, 14]} />
            <meshStandardMaterial color="#8fb6d9" />
          </mesh>
        </Interactable>
      ))}
    </>
  );
}

/** 写真の 光（カメラの 前に 白い 板を 一瞬 出す）。 */
function Flash() {
  const ref = useRef<THREE.Mesh>(null);
  const at = useRef(-10);
  const camera = useThree((s) => s.camera);
  useEffect(() => onFx((id) => id === "photo" && (at.current = performance.now() / 1000)), []);
  useFrame(() => {
    const m = ref.current;
    if (!m) return;
    const s = performance.now() / 1000 - at.current;
    const a = s >= 0 && s < 0.5 ? 1 - s / 0.5 : 0;
    m.visible = a > 0;
    if (!m.visible) return;
    m.position.copy(camera.position);
    m.quaternion.copy(camera.quaternion);
    m.translateZ(-0.3);
    (m.material as THREE.MeshBasicMaterial).opacity = a * 0.85;
  });
  return (
    <mesh ref={ref} visible={false} raycast={() => null} renderOrder={999}>
      <planeGeometry args={[2, 2]} />
      <meshBasicMaterial color="#ffffff" transparent depthTest={false} depthWrite={false} />
    </mesh>
  );
}

// ── 形（箱と 円柱で 作る） ─────────────────────────────

/** 鳥居 1つ（原点は 柱の 間の まん中の 地面。w = 柱の 外の はば、h = 高さ、r = 柱の 太さ）。 */
function toriiGeometry(w: number, h: number, r: number, big = false): THREE.BufferGeometry {
  const half = w / 2;
  const p: THREE.BufferGeometry[] = [];
  for (const x of [-half, half]) {
    p.push(cyl(r, h, VERMILION, { pos: [x, h / 2, 0] }, big ? 14 : 7));
    // 柱の 下の 黒い 根まき
    p.push(cyl(r * 1.12, h * 0.1, BLACK, { pos: [x, h * 0.05, 0] }, big ? 14 : 7));
  }
  // 貫（下の 横木）と 島木・笠木（上の 黒い 横木）
  p.push(box(w + r * 2.4, r * 0.9, r * 0.9, VERMILION, { pos: [0, h * 0.8, 0] }));
  p.push(box(w + r * 5, r * 1.0, r * 1.5, VERMILION, { pos: [0, h - r * 0.3, 0] }));
  p.push(box(w + r * 6, r * 0.6, r * 1.8, BLACK, { pos: [0, h + r * 0.45, 0] }));
  // 笠木の はしを 少し 上げる（反り）
  for (const s of [-1, 1])
    p.push(
      box(r * 2.4, r * 0.6, r * 1.8, BLACK, {
        pos: [s * (half + r * 3.2), h + r * 0.7, 0],
        rot: [0, 0, s * 0.18],
      }),
    );
  if (big) p.push(box(0.16, h * 0.17, 0.16, VERMILION, { pos: [0, h * 0.9, 0] }));
  return merge(p);
}

/** 千本鳥居（小さい 鳥居を おくへ ならべる。地面と 両がわの 木の かげも）。 */
function senbonGeometry(): THREE.BufferGeometry {
  const one = toriiGeometry(1.9, 2.55, 0.085);
  const p: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 46; i += 1) {
    const g = one.clone();
    g.translate(SENBON_X, 0, SENBON_Z0 - i * 0.42);
    p.push(g);
  }
  // 石の 道と 両がわの 森の 土手
  p.push(block(1.7, 0.02, 20, "#e9e0cd", { pos: [SENBON_X, -0.01, SENBON_Z0 - 9.6] }));
  p.push(block(2.2, 1.4, 20, "#7fae6c", { pos: [SENBON_X - 2.3, 0, SENBON_Z0 - 10.4] }));
  p.push(block(2.2, 1.4, 20, "#79a866", { pos: [SENBON_X + 2.3, 0, SENBON_Z0 - 10.4] }));
  return merge(p);
}

/** 地面（白っぽい 参道・土の ひろば・草）。 */
function groundGeometry(): THREE.BufferGeometry {
  return merge([
    block(60, 0.04, 60, "#cfe6b6", { pos: [0, -0.06, -4] }),
    block(18.6, 0.03, 25, "#efe5d0", { pos: [1, -0.03, -1.0] }),
    // 参道（石だたみ）
    ...Array.from({ length: 24 }, (_, i) =>
      block(3.2, 0.02, 0.88, i % 2 ? "#e3dccd" : "#ddd5c4", { pos: [0, -0.01, 10 - i * 0.92] }),
    ),
    // 駅の 前の 道
    block(18.6, 0.02, 1.4, "#c9ccd3", { pos: [1, -0.015, 10.0] }),
  ]);
}

/** 稲荷山（うしろの 低い 山。緑の 段）。 */
function hillGeometry(): THREE.BufferGeometry {
  return merge([
    box(46, 9, 16, "#8dbb7a", { pos: [0, 2, -34] }),
    box(30, 6, 12, "#a3c98d", { pos: [-6, 7.5, -36], rot: [0, 0.2, 0] }),
    box(22, 5, 10, "#97c283", { pos: [8, 10, -38], rot: [0, -0.15, 0] }),
  ]);
}

/** 稲荷駅（小さい 駅の 建物。白い かべ・こげ茶の 屋根）。 */
function stationGeometry(): THREE.BufferGeometry {
  return merge([
    block(9, 3.0, 4.6, "#f6f1e7", { pos: [0, 0, 13.3] }),
    box(9.8, 0.3, 5.4, "#4f4a47", { pos: [0, 3.15, 13.3] }),
    box(9.4, 0.5, 5.0, "#6d6460", { pos: [0, 3.5, 13.3] }),
    // 出口（ガラスの 戸）
    box(3.2, 2.3, 0.06, "#bfe2f0", { pos: [0, 1.15, 11.0] }),
    box(3.4, 0.12, 0.1, "#7a7f88", { pos: [0, 2.35, 11.0] }),
  ]);
}

/** 手水舎（4本の 柱と 屋根・石の 水ばち・竹の たな）。原点は 屋根の 中心の 地面。 */
function chozuyaGeometry(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [];
  for (const x of [-1.25, 1.25])
    for (const z of [-1.05, 1.05]) p.push(cyl(0.1, 2.6, VERMILION, { pos: [x, 1.3, z] }, 8));
  // 屋根（2枚を かたむけて 山の 形）
  for (const s of [-1, 1])
    p.push(box(3.4, 0.14, 1.65, "#4d6a5c", { pos: [0, 2.85, s * 0.7], rot: [s * 0.42, 0, 0] }));
  p.push(box(3.5, 0.16, 0.18, "#3e5649", { pos: [0, 3.15, 0] }));
  p.push(box(2.8, 0.18, 0.18, VERMILION_DARK, { pos: [0, 2.55, 1.05] }));
  p.push(box(2.8, 0.18, 0.18, VERMILION_DARK, { pos: [0, 2.55, -1.05] }));
  // 石の 水ばち
  p.push(block(1.8, 0.76, 0.95, "#a7a49d", { pos: [0, 0, 0] }));
  p.push(block(1.95, 0.08, 1.1, "#bab6ae", { pos: [0, 0.7, 0] }));
  // 竹の たな（ひしゃくを 置く）
  p.push(box(0.05, 0.05, 1.2, "#b7a368", { pos: [0.35, 0.92, 0.2] }));
  p.push(box(0.05, 0.05, 1.2, "#b7a368", { pos: [0.5, 0.92, 0.2] }));
  // 水の 出る 竹の 口
  p.push(cyl(0.05, 0.6, "#a9b86a", { pos: [-0.75, 1.15, 0], rot: [0, 0, 1.2] }, 8));
  return merge(p);
}

/** 本殿（石の 段の 上の 朱色の 建物。大きい 屋根）。 */
function hondenGeometry(): THREE.BufferGeometry {
  const z = HONDEN_FRONT;
  const p: THREE.BufferGeometry[] = [
    block(12, 0.5, 6.2, "#b9b4aa", { pos: [0, 0, z - 3.0] }),
    // 段
    block(4.0, 0.25, 0.5, "#c8c3b8", { pos: [0, 0, z + 0.25] }),
    // かべ（白）と 朱色の 柱
    block(9.6, 2.9, 4.4, "#fbf6ec", { pos: [0, 0.5, z - 3.2] }),
  ];
  for (let i = -4; i <= 4; i += 2)
    p.push(cyl(0.18, 3.0, VERMILION, { pos: [i * 1.15, 2.0, z - 0.9] }, 10));
  p.push(box(10.4, 0.3, 0.3, VERMILION, { pos: [0, 3.45, z - 0.9] }));
  // 屋根（緑青の 色の 大きい 屋根。前に 長く 出す）
  for (const s of [-1, 1])
    p.push(
      box(12.4, 0.3, 3.9, "#5f7d6c", {
        pos: [0, 4.55, z - 3.0 + s * 1.55],
        rot: [s * 0.36, 0, 0],
      }),
    );
  p.push(box(12.6, 0.3, 0.4, "#4b6658", { pos: [0, 5.25, z - 3.0] }));
  p.push(box(12.4, 0.22, 1.6, "#5f7d6c", { pos: [0, 3.75, z - 0.2], rot: [-0.18, 0, 0] }));
  // 正面の 戸（こげ茶）
  p.push(box(3.0, 2.0, 0.06, "#8a5a3a", { pos: [0, 1.6, z - 0.98] }));
  return merge(p);
}

/** おみやげの 店（台と たな・お菓子の 箱・赤い ひさし）。原点は 台の 中心の 地面。 */
function shopGeometry(): THREE.BufferGeometry {
  const p: THREE.BufferGeometry[] = [
    block(0.9, 0.95, 3.0, "#a77b52", { pos: [0.4, 0, 0] }),
    block(0.12, 2.5, 3.4, "#e8dcc6", { pos: [-1.0, 0, 0] }),
    box(2.3, 0.12, 3.6, "#c2452f", { pos: [0, 2.7, 0], rot: [0, 0, -0.2] }),
    block(0.1, 2.7, 0.1, "#6b5a4c", { pos: [0.95, 0, 1.7] }),
    block(0.1, 2.7, 0.1, "#6b5a4c", { pos: [0.95, 0, -1.7] }),
    // たな
    box(0.5, 0.05, 3.0, "#8b6a48", { pos: [-0.75, 1.3, 0] }),
    box(0.5, 0.05, 3.0, "#8b6a48", { pos: [-0.75, 1.8, 0] }),
  ];
  const colors = ["#f4b9c2", "#f7d98b", "#b9dcf2", "#c9e7b3", "#f4c59a", "#d7c3f0"];
  // 台の 上と たなの お菓子の 箱
  for (let i = 0; i < 6; i += 1) {
    const c = colors[i % colors.length]!;
    p.push(block(0.5, 0.12, 0.38, c, { pos: [0.4, 0.95, -1.15 + i * 0.46] }));
    p.push(block(0.36, 0.2, 0.36, c, { pos: [-0.75, 1.33, -1.2 + i * 0.48] }));
    p.push(
      block(0.36, 0.18, 0.36, colors[(i + 2) % colors.length]!, {
        pos: [-0.75, 1.83, -1.2 + i * 0.48],
      }),
    );
  }
  return merge(p);
}
