import charactersJson from "@content/characters.json";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { artMaterial, Panorama } from "@/factory/art";
import { Halos, WaterPlane } from "@/factory/atmosphere";
import { Foliage } from "@/factory/foliage";
import { FLAT } from "@/factory/kit";
import { SkyDome } from "@/factory/props";
import { FONT_FAMILY } from "@/factory/text-canvas";
import { playSfx } from "@/lib/audio";
import { yukataLook } from "@/lib/outfit";
import { DEFAULT_AVATAR, useSettings, type AvatarConfig } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { onFx } from "@/stages/events";
import { Fireworks, type Burst } from "@/stages/life/Fireworks";
import { boatGeo } from "@/stages/life/hanami-parts";
import { Board } from "@/stages/life/InariScene";
import {
  farShore,
  GRASS_AREA,
  hookGeo,
  lanternLines,
  lawns,
  type Phase,
  plazas,
  RIVER_Z,
  snackGeo,
  stallArt,
  stallGeo,
  STALLS,
  WOODS,
  YAGURA,
  yaguraGeo,
  yoyoGeo,
} from "@/stages/life/matsuri-parts";
import { SkyWater } from "@/stages/life/sky-water";
import { HitBox, InHands, TextPanel } from "@/stages/life/weekend-parts";
import { usePlay } from "@/stages/play-store";
import { softArt } from "@/stages/travel-art/drawing";
import { Surface } from "@/stages/travel-art/surfaces";
import { Chibi, type ChibiMotion } from "@/three/Chibi";
import { npcLook, Walkers } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WordSpot } from "@/three/WordSpot";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";
import { player } from "@/three/player";

/**
 * 川の そばの 夏祭り（docs/design/13_週ごとの並び.md §20）。夕方の 屋台 → 夜の 盆踊り → 川の 花火。
 * 祭りも 広場も 作り物で、名前を 付けない。ねだんは 作り物（docs/research/夏祭り.md の 目安の 中）。
 *
 * 台本との 約束:
 *   地点: start（入口）・yatai（屋台の 前）・yoyo（ヨーヨーつりの 前）・wa（踊りの 輪）・kawa（川の 手すりの 前）
 *   アップ: iriguchi・nedan（屋台の 札）・hendy・yoyo・yagura・odori・hanabi・hendy-kawa
 *   押せる 物: mise-1〜6（屋台）・yoyo-1〜3・muki-1（左）・muki-2（右）
 *   演出（fx）: kau（食べ物を 持つ）・taberu（食べ終わる）・tsuru（ヨーヨーが つれる）・taiko・odori-te（手を 上げる）・
 *     odori-pan（手を たたく）・odori-free・hanabi-1（1つ だけ。光って 3秒 あとに 音）・hanabi-many（たくさん）
 */
const LOOKS = charactersJson.characters as unknown as { id: string; look: AvatarConfig }[];
const [YX, YZ] = YAGURA;
/** 花火の 音が おくれる 時間（ミリ秒。音は 1秒に 約 340m → 3秒 = 約 1,000m）。 */
const SOUND_DELAY = 3000;
const RING_IN = 3.5;
const RING_OUT = 5.1;
/** 輪の 上の 点（angle 0 = 手前。上から 見て 時計と 反対に 進む 向き）。 */
const onRing = (r: number, a: number): { p: V3; yaw: number } => ({
  p: [YX + Math.sin(a) * r, 0, YZ + Math.cos(a) * r],
  yaw: a + Math.PI / 2,
});

const HENDY = yukataLook(
  { ...DEFAULT_AVATAR, ...LOOKS.find((c) => c.id === "hendy")!.look } as AvatarConfig,
  "kon",
);
const MATE = yukataLook(npcLook(4, "casual"), "murasaki");
const YUKATAS = ["kon", "shiro", "murasaki"] as const;
/** 屋台の 人（はっぴの 色の 服）。 */
const keeper = (i: number): AvatarConfig => ({
  ...npcLook(i * 3 + 2, "casual", { season: "summer" }),
  casualStyle: "happi",
  coat2: "#fff6ea",
  coat: ["#2f4a86", "#d9483b", "#2f9a86"][i % 3]!,
  hat: i % 2 ? "towel" : "hachimaki",
  hatColor: "#fff6ea",
  bag: false,
  bagStyle: "none",
});

const phaseOf = (section: string): Phase =>
  section === "s02-yatai" ? "gold" : section === "s03-yoyo" ? "dusk" : "night";

/**
 * 空と 光。夕焼けの だいだい → 桃色と むらさき → 星の 出た あい色の 夜へ、話と いっしょに 進む。
 * どの ときも「あたたかい 明かり」と「すずしい 空」の 両方が 見える（docs/design/33_3Dの光と空気.md）。
 */
const AIR: Record<
  Phase,
  {
    sky: { top: string; mid: string; bottom: string };
    sun: string;
    clouds: number;
    cloudColor: string;
    /** 上からの 光・下からの 照り返し・こさ。 */
    hemi: [string, string, number];
    /** 太陽（夜は ちょうちん）の 場所・こさ・色。 */
    key: [V3, number, string];
    ambient: [number, string];
    /** 遠くの 町・木・屋台の 絵に かける 色。 */
    far: string;
    wood: string;
    art: string;
    /** 明かりの にじみの こさ。 */
    halo: number;
    /** 川（真上から 見た 色・町の かげ・明かりの うつりこみ）。 */
    river: { deep: string; city: string; lights: number };
  }
> = {
  gold: {
    sky: { top: "#5b69c6", mid: "#ff9f80", bottom: "#ffd77e" },
    sun: "#ffcf86",
    clouds: 0.8,
    cloudColor: "#ffcdb0",
    hemi: ["#ffe0d0", "#d0a690", 2.0],
    key: [[-7, 5.4, -7.5], 2.3, "#ffbd7a"],
    ambient: [0.84, "#ffe9de"],
    far: "#ffc7b4",
    wood: "#ffd3a6",
    art: "#fff0dc",
    halo: 0.95,
    river: { deep: "#8a7fb4", city: "#b58ba6", lights: 0.3 },
  },
  dusk: {
    sky: { top: "#5560b4", mid: "#c988bc", bottom: "#ffb58c" },
    sun: "#ffb98a",
    clouds: 0.8,
    cloudColor: "#f7b4b8",
    hemi: ["#f2d9f2", "#d09c90", 2.1],
    key: [[-7, 6, 5], 1.75, "#ffc8a0"],
    ambient: [0.78, "#f9e2f0"],
    far: "#e6b4cc",
    wood: "#dcb4c0",
    art: "#fbe6e2",
    halo: 1.15,
    river: { deep: "#5f5f9f", city: "#86709f", lights: 0.5 },
  },
  night: {
    sky: { top: "#27367f", mid: "#5661b6", bottom: "#b795cc" },
    sun: "#c9c6ff",
    clouds: 0.32,
    cloudColor: "#a79be0",
    hemi: ["#bfc9ff", "#c08a72", 1.6],
    key: [[3, 9, 6], 1.05, "#ffdcae"],
    ambient: [0.6, "#e0d8fa"],
    far: "#cfc4f2",
    wood: "#c2c6fa",
    art: "#fae4d8",
    halo: 1.2,
    river: { deep: "#2f3f86", city: "#4a4a92", lights: 1 },
  },
};

/** 場面ごとの ヘンディさんと 同僚の 場所。 */
function friendSpots(section: string, talking: boolean): { p: V3; yaw: number }[] {
  if (section === "s03-yoyo")
    return [
      { p: [-2.0, 0, -0.95], yaw: -2.5 },
      { p: [-1.9, 0, -3.55], yaw: -1.2 },
    ];
  if (section === "s04-bon") return [onRing(RING_OUT, 0.32), onRing(RING_OUT, -0.36)];
  if (section === "s05-hanabi")
    return [
      { p: [-0.95, 0, -16.45], yaw: Math.PI },
      { p: [1.35, 0, -16.45], yaw: Math.PI },
    ];
  if (section === "s06-hanashi")
    return [
      { p: [-0.8, 0, -16.35], yaw: talking ? 0.45 : 0.9 },
      { p: [1.4, 0, -16.3], yaw: -0.7 },
    ];
  return [
    { p: [-1.15, 0, 6.5], yaw: 0.45 },
    { p: [1.15, 0, 6.2], yaw: -0.4 },
  ];
}

const YOYOS: readonly { color: string; ring: "up" | "down" | "under"; z: number }[] = [
  { color: "#e2557a", ring: "down", z: -1.55 },
  { color: "#3f86c8", ring: "up", z: -2.2 },
  { color: "#f0a52c", ring: "under", z: -2.85 },
];
const YOYO_X = -3.98;
const YOYO_Y = 0.37;
const signPos = (i: number): V3 => {
  const s = STALLS[i]!;
  return [Math.sign(s.p[0]) * 2.62, 1.75 + Math.floor(i % 3) * 0.42, s.p[2] + 1.35];
};

export function MatsuriScene() {
  useSceneLayout({
    anchors: {
      start: { pos: [0, 0, 8.4], yaw: Math.PI },
      yatai: { pos: [0, 0, 3.4], yaw: Math.PI },
      yoyo: { pos: [-2.35, 0, -2.2], yaw: -Math.PI / 2 },
      wa: { pos: onRing(RING_OUT, 0).p, yaw: Math.PI / 2 },
      kawa: { pos: [0.2, 0, -16.35], yaw: Math.PI },
      // ヒントの 矢印で 指す 所（答えは 指さない）
      odoru: { pos: onRing(RING_IN, 0).p, yaw: 0 },
    },
    walk: [
      { minX: -2.5, maxX: 2.5, minZ: -5, maxZ: 9 },
      { minX: -6.6, maxX: 6.6, minZ: -16.6, maxZ: -4.2 },
    ],
    blocks: [{ minX: YX - 1.8, maxX: YX + 1.8, minZ: YZ - 1.8, maxZ: YZ + 1.8 }] as Rect[],
    shots: {
      iriguchi: { pos: [0, 2.2, 10.4], look: [0, 1.9, -5], fov: 62 },
      nedan: { pos: [0, 2.0, 10.6], look: [0, 1.35, 2], fov: 60 },
      hendy: { pos: [-0.35, 1.25, 8.5], look: [-1.1, 0.95, 6.5], fov: 44 },
      yoyo: { pos: [-2.35, 1.72, -2.2], look: [YOYO_X - 0.05, 0.36, -2.2], fov: 56 },
      // 屋台と ちょうちんの 列より 前から 見る（柱や 布が 前に 来ない）
      yagura: { pos: [1.0, 2.6, -1.2], look: [0, 1.5, YZ], fov: 62 },
      odori: { pos: [0.3, 2.35, 0.6], look: [-1.35, 0.7, -5.2], fov: 56 },
      hanabi: { pos: [0.2, 1.75, -12.6], look: [0, 13.5, -60], fov: 64 },
      "hendy-kawa": { pos: [0.05, 1.3, -14.5], look: [-0.75, 0.98, -16.35], fov: 46 },
    },
    camera: { mode: "follow", distance: 4.2, height: 2.0 },
    bounds: { minX: -7.4, maxX: 7.4, minZ: -17, maxZ: 11, maxY: 12 },
    showPlayer: true,
    // 入口で 待つ ヘンディさんの 前に 重ならない ように、少し 外がわ
    companionAt: [1.2, 0.72, 0.1],
  });

  const low = useSettings((s) => s.quality) === "low";
  const waiting = usePlay((s) => s.waitingFor);
  const section = usePlay((s) => s.sectionId);
  const line = usePlay((s) => s.line);
  const on = (id: string) => waiting === `click:${id}`;
  const phase = phaseOf(section);
  const [snack, setSnack] = useState(false);
  const [caught, setCaught] = useState(
    () => !["s02-yatai", "s03-yoyo"].includes(usePlay.getState().sectionId),
  );
  const [dance, setDance] = useState<"free" | "te" | "pan">("free");
  const [bursts, setBursts] = useState<readonly Burst[]>([]);
  const [boom, setBoom] = useState(0);

  useEffect(() => {
    const timers: number[] = [];
    let id = 0;
    const later = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
    const COLORS = ["#ffb347", "#ff6f91", "#7fd0ff", "#a5f08a", "#ffe066", "#d59bff"];
    const shoot = (at: V3, r: number, delay = 0) => {
      const open = performance.now() + 1000 + delay;
      id += 1;
      const b: Burst = { id, at, r, open, color: COLORS[id % COLORS.length]! };
      // 終わった 花火は 消す
      setBursts((v) => [...v.filter((x) => x.open > performance.now() - 4500), b]);
      return open - performance.now();
    };
    const off = onFx((fx) => {
      if (fx === "kau") {
        playSfx("coin");
        setSnack(true);
      }
      if (fx === "taberu") setSnack(false);
      if (fx === "tsuru") {
        playSfx("water");
        setCaught(true);
      }
      if (fx === "taiko") playSfx("taiko");
      if (fx === "odori-te") setDance("te");
      if (fx === "odori-pan") setDance("pan");
      if (fx === "odori-free") setDance("free");
      if (fx === "hanabi-1") {
        const wait = shoot([0, 29, -62], 16);
        later(wait + SOUND_DELAY, () => {
          playSfx("hanabi");
          setBoom(performance.now());
        });
      }
      if (fx === "hanabi-many") {
        const n = low ? 7 : 13;
        for (let i = 0; i < n; i += 1)
          later(i * 700, () => {
            const x = ((i * 0.618) % 1) * 46 - 23;
            const wait = shoot([x, 20 + ((i * 7) % 5) * 3.2, -64], 8 + ((i * 5) % 4) * 1.7);
            later(wait + SOUND_DELAY, () => playSfx("hanabi"));
          });
      }
    });
    return () => {
      off();
      for (const x of timers) window.clearTimeout(x);
    };
  }, [low]);

  const geo = useMemo(
    () => ({
      art: stallArt(),
      lanterns: lanternLines(low),
      stalls: STALLS.map((s) => stallGeo(s.kind, s.cloth)),
      yagura: yaguraGeo(),
      yoyos: YOYOS.map((y) => yoyoGeo(y.color, y.ring)),
      mine: yoyoGeo("#3f86c8", "up"),
    }),
    [low],
  );
  useEffect(
    () => () => {
      for (const g of [
        geo.art.cloth,
        geo.art.steam,
        geo.lanterns.glow,
        geo.lanterns.rope,
        geo.yagura,
        geo.mine,
        ...geo.stalls,
        ...geo.yoyos,
      ])
        g.dispose();
    },
    [geo],
  );
  const night = phase === "night";
  const air = AIR[phase];
  const far = useMemo(() => farShore(phase), [phase]);
  useEffect(() => () => far.dispose(), [far]);

  const talking = line?.who === "hendy";
  const friends = friendSpots(section, talking);
  const picking = on("mise-2");
  const dancing = section === "s04-bon";

  return (
    <>
      <hemisphereLight args={air.hemi} />
      <directionalLight position={air.key[0]} intensity={air.key[1]} color={air.key[2]} />
      <ambientLight intensity={air.ambient[0]} color={air.ambient[1]} />
      <pointLight position={[YX, 3.6, YZ + 3.4]} intensity={20} distance={13} color="#ffb868" />
      <SkyDome
        key={phase}
        top={air.sky.top}
        mid={air.sky.mid}
        bottom={air.sky.bottom}
        sun={air.sun}
        clouds={air.clouds}
        cloudColor={air.cloudColor}
      />
      <mesh geometry={far} material={FLAT} raycast={() => null} />
      {/* 川の むこうの 町と、まわりの 木 */}
      <Panorama
        name="horizon-night"
        radius={112}
        height={56}
        y={-6}
        at={[0, -8]}
        repeat={3}
        tone={air.far}
      />
      <Foliage trees={WOODS} tone={air.wood} />
      <mesh geometry={geo.lanterns.rope} material={FLAT} raycast={() => null} />
      <mesh geometry={geo.lanterns.glow} material={GLOW} raycast={() => null} />
      <Halos at={geo.lanterns.halo} strength={air.halo} />
      <mesh
        geometry={geo.art.cloth}
        material={artMaterial("matsuri-art", { cutout: true, tone: air.art })}
        raycast={() => null}
      />
      <mesh
        geometry={geo.art.steam}
        material={softArt(false, 0.6)}
        raycast={() => null}
        renderOrder={96}
      />
      <SkyWater
        size={[140, 73]}
        position={[0, -0.25, RIVER_Z - 36.4]}
        sky={air.sky}
        {...air.river}
      />
      {/* ヨーヨーつりの 水 */}
      <WaterPlane
        size={[0.87, 1.87]}
        position={[YOYO_X - 0.02, 0.379, -2.2]}
        deep="#2f86c4"
        shallow="#5fb4dc"
        wave={4.5}
        glitter={0.6}
      />
      <Surface surf="grass" draw={lawns[phase]} extent={[...GRASS_AREA]} y={0.01} />
      <Surface
        surf="stucco"
        draw={plazas[phase]}
        extent={[...GRASS_AREA]}
        y={0.014}
        shadow={false}
      />
      <WalkSurface size={[16, 28]} center={[0, -3.5]} />
      <Boats />
      <Fireworks bursts={bursts} rest={ENTRANCE_LAMP} />
      <Boom since={boom} />

      {/* 屋台（6けん）と、ねだんの 札 */}
      {STALLS.map((s, i) => (
        <Interactable
          key={s.kind}
          id={`mise-${i + 1}`}
          marker={[signPos(i)[0], signPos(i)[1] + 0.72, signPos(i)[2]]}
          disabled={!picking || i === 0}
        >
          <group position={s.p} rotation={[0, s.yaw, 0]}>
            <mesh geometry={geo.stalls[i]!} material={FLAT} />
            <group position={[i % 2 ? 0.25 : -0.2, 0.18, -0.75]}>
              <Chibi
                detail="far"
                config={keeper(i)}
                motion={i % 2 ? "idle" : "wave"}
                phase={i * 0.23}
              />
            </group>
          </group>
          <TextPanel
            position={signPos(i)}
            rotationY={-Math.sign(s.p[0]) * 0.22}
            size={[1.42, 0.98]}
            title={t(`matsuri.mise.${s.kind}` as UiKey)}
            titleH={0.46}
            head={shadeOf(s.cloth)}
            center
            lines={[{ text: t(`matsuri.nedan.${s.kind}` as UiKey), k: 2 }]}
          />
        </Interactable>
      ))}
      <InHands visible={snack}>
        <mesh geometry={snackGeo} material={FLAT} rotation={[0, Math.PI, 0]} raycast={() => null} />
      </InHands>

      {/* ヨーヨーつり */}
      {YOYOS.map((y, i) =>
        caught && i === 1 ? null : (
          <Interactable
            key={i}
            id={`yoyo-${i + 1}`}
            marker={[YOYO_X - 0.05, YOYO_Y + 0.42, y.z]}
            disabled={!on("yoyo-2")}
          >
            <Float seed={i} at={[YOYO_X, YOYO_Y, y.z]}>
              <mesh geometry={geo.yoyos[i]!} material={FLAT} scale={1.5} />
            </Float>
            <HitBox position={[YOYO_X + 0.06, YOYO_Y + 0.08, y.z]} size={[0.6, 0.3, 0.55]} />
          </Interactable>
        ),
      )}
      {on("yoyo-2") && (
        <mesh
          geometry={hookGeo}
          material={FLAT}
          position={[YOYO_X + 0.2, YOYO_Y + 0.5, -1.87]}
          scale={1.25}
          raycast={() => null}
        />
      )}
      {caught && <MyYoyo geo={geo.mine} />}

      {/* やぐらと、踊る 人の 輪 */}
      <mesh geometry={geo.yagura} material={FLAT} position={[YX, 0, YZ]} raycast={() => null} />
      <group position={[YX + 0.75, 2.23, YZ + 0.55]} rotation={[0, -0.5, 0]}>
        <Chibi
          detail="far"
          config={yukataLook(npcLook(8, "casual"), "kon")}
          motion={night ? "clap" : "idle"}
          phase={0.4}
        />
      </group>
      <Board
        position={[YX, 3.92, YZ + 1.52]}
        size={[2.0, 0.5]}
        text={t("matsuri.sign.yagura")}
        bg="#a8372a"
        fg="#ffffff"
      />
      <Dancers mode={dance} on={night} count={low ? 6 : 10} still={!dancing} />

      {/* みんなと 同じ 方へ 進む（左か 右か） */}
      {([-1, 1] as const).map((s, i) => (
        <Interactable
          key={s}
          id={`muki-${i + 1}`}
          marker={[s * 1.5, 0.7, YZ + RING_OUT + 0.55]}
          disabled={!on("muki-2")}
        >
          {on("muki-2") && (
            <>
              <mesh
                geometry={ARROW}
                position={[s * 1.5, 0.05, YZ + RING_OUT + 0.55]}
                rotation={[-Math.PI / 2, 0, s > 0 ? 0 : Math.PI]}
              >
                <meshBasicMaterial color={s > 0 ? "#2f86d6" : "#d9628c"} />
              </mesh>
              <HitBox position={[s * 1.5, 0.15, YZ + RING_OUT + 0.55]} size={[1.5, 0.3, 1.1]} />
            </>
          )}
        </Interactable>
      ))}

      {/* 会社の 人（浴衣） */}
      {[HENDY, MATE].map((config, i) => (
        <group key={i} position={friends[i]!.p} rotation={[0, friends[i]!.yaw, 0]}>
          <Chibi
            config={config}
            motion={
              dancing && dance !== "free"
                ? dance === "te"
                  ? "raise"
                  : "clap"
                : (i === 0 ? talking : line?.who === "people")
                  ? "talking"
                  : "idle"
            }
            expression={section === "s05-hanabi" ? "surprised" : "happy"}
            phase={i * 0.4}
          />
        </group>
      ))}
      <Walkers
        seed={3}
        people={
          night
            ? []
            : [
                {
                  from: [-1.6, 8.6],
                  to: [-1.6, -4.4],
                  speed: 0.6,
                  at: 0.75,
                  look: yukataLook(npcLook(13, "casual"), "shiro"),
                  holding: null,
                },
                {
                  from: [1.7, -4.4],
                  to: [1.7, 5.0],
                  speed: 0.55,
                  at: 0.3,
                  look: yukataLook(npcLook(16, "casual"), "kon"),
                  holding: null,
                },
                { from: [0.6, -4.4], to: [0.6, 1.5], speed: 0.7, at: 0.6, casual: true },
              ]
        }
      />
      {/* 川の 前で 花火を 待つ 人 */}
      {night && (
        <Suspense fallback={null}>
          {[-5.4, -4.3, -2.9, 3.2, 4.3, 5.6].map((x, i) => (
            <group key={x} position={[x, 0, -16.5 + (i % 2) * 0.3]} rotation={[0, Math.PI, 0]}>
              <Chibi
                detail="far"
                config={
                  i % 3 === 2
                    ? { ...npcLook(20 + i, "casual", { season: "summer" }), bag: false }
                    : yukataLook(npcLook(20 + i, "casual"), YUKATAS[i % 3]!)
                }
                motion="idle"
                phase={i * 0.21}
              />
            </group>
          ))}
        </Suspense>
      )}

      <Board
        position={[0, 3.35, 9.2]}
        size={[2.3, 0.62]}
        text={t("matsuri.sign.gate")}
        bg="#a8372a"
        fg="#ffffff"
      />
      <WordSpot
        word="takoyaki"
        position={[signPos(0)[0], signPos(0)[1] + 0.26, signPos(0)[2] + 0.05]}
        size={[1.3, 0.36]}
      />
      <WordSpot word="yagura" position={[YX, 3.92, YZ + 1.56]} size={[1.9, 0.46]} />
      <Ready />
    </>
  );
}

/** 入口の 明かり（花火が 開く 間は、花火の 明かりに かわる）。 */
const ENTRANCE_LAMP = {
  position: [0, 3.2, 3] as V3,
  intensity: 16,
  distance: 11,
  color: "#ffb868",
};
/** 明かり（光を うけなくても 明るい 色）。 */
const GLOW = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
/** 地面の 矢印（+x を 向く）。 */
const ARROW = (() => {
  const s = new THREE.Shape();
  s.moveTo(-0.55, -0.16);
  s.lineTo(0.1, -0.16);
  s.lineTo(0.1, -0.4);
  s.lineTo(0.62, 0);
  s.lineTo(0.1, 0.4);
  s.lineTo(0.1, 0.16);
  s.lineTo(-0.55, 0.16);
  return new THREE.ShapeGeometry(s);
})();
/** 札の 見出しの 地（白い 字が 読める こさ）。 */
function shadeOf(hex: string): string {
  return `#${new THREE.Color(hex).multiplyScalar(0.62).getHexString()}`;
}

/** 水に ゆれる。 */
function Float({ seed, at, children }: { seed: number; at: V3; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((s) => {
    if (!ref.current) return;
    const a = s.clock.elapsedTime * 1.4 + seed * 2;
    ref.current.position.y = at[1] + Math.sin(a) * 0.008;
    ref.current.rotation.z = Math.sin(a * 0.8) * 0.05;
  });
  return (
    <group ref={ref} position={at} rotation={[0, Math.PI / 2, 0]}>
      {children}
    </group>
  );
}

/** つれた ヨーヨー（自分の 手から 下がって はずむ）。 */
function MyYoyo({ geo }: { geo: THREE.BufferGeometry }) {
  const ref = useRef<THREE.Group>(null);
  const string = useRef<THREE.Mesh>(null);
  useFrame((s) => {
    const g = ref.current;
    if (!g) return;
    const { pos, yaw } = player;
    g.position.set(pos.x - Math.cos(yaw) * 0.27, pos.y, pos.z + Math.sin(yaw) * 0.27);
    const y = 0.22 + Math.abs(Math.sin(s.clock.elapsedTime * 2.6)) * 0.12;
    g.children[0]!.position.y = y;
    if (string.current) {
      string.current.position.y = (y + 0.17 + 0.5) / 2;
      string.current.scale.y = Math.max(0.02, 0.5 - y - 0.12);
    }
  });
  return (
    <group ref={ref}>
      <mesh geometry={geo} material={FLAT} scale={0.8} raycast={() => null} />
      <mesh ref={string} raycast={() => null}>
        <boxGeometry args={[0.006, 1, 0.006]} />
        <meshBasicMaterial color="#fff2c4" />
      </mesh>
    </group>
  );
}

/** やぐらの まわりを 回って 踊る 人。 */
function Dancers({
  mode,
  on,
  count,
  still,
}: {
  mode: "free" | "te" | "pan";
  on: boolean;
  count: number;
  /** 踊りの 場面の 外では ゆっくり 回る だけ。 */
  still: boolean;
}) {
  const refs = useRef<(THREE.Group | null)[]>([]);
  const [step, setStep] = useState(0);
  const looks = useMemo(
    () =>
      Array.from({ length: count }, (_, i) =>
        i % 5 === 4
          ? { ...npcLook(i + 30, "casual", { season: "summer" }), bag: false }
          : yukataLook(npcLook(i + 30, "casual"), YUKATAS[i % 3]!),
      ),
    [count],
  );
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => setStep((s) => s + 1), 1700);
    return () => window.clearInterval(id);
  }, [on]);
  useFrame((s) => {
    const base = s.clock.elapsedTime * (still ? 0.05 : 0.09);
    refs.current.forEach((g, i) => {
      if (!g) return;
      const a = base + (i / count) * Math.PI * 2;
      const { p, yaw } = onRing(RING_IN, a);
      g.position.set(...p);
      g.rotation.y = yaw;
    });
  });
  if (!on) return null;
  const motion: ChibiMotion =
    mode === "te"
      ? "raise"
      : mode === "pan"
        ? "clap"
        : (["raise", "walk", "clap", "walk"] as const)[step % 4]!;
  return (
    <Suspense fallback={null}>
      {looks.map((c, i) => (
        <group
          key={i}
          ref={(g) => {
            refs.current[i] = g;
          }}
        >
          <Chibi config={c} motion={motion} expression="happy" phase={i * 0.1} />
        </group>
      ))}
    </Suspense>
  );
}

/** 川を ゆっくり 進む 船（明かりつき）。 */
function Boats() {
  const ref = useRef<THREE.Group>(null);
  useFrame((s) => {
    if (ref.current) ref.current.position.x = ((s.clock.elapsedTime * 0.5 + 20) % 60) - 30;
  });
  return (
    <group ref={ref} position={[0, -0.2, -30]} rotation={[0, Math.PI / 2, 0]}>
      <mesh geometry={boatGeo} material={FLAT} raycast={() => null} />
    </group>
  );
}

/** 音が 聞こえた ときの 字（音を 消して いる 人にも 分かる）。 */
function Boom({ since }: { since: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const age = since ? performance.now() - since : 9999;
    g.visible = age < 1600;
    g.scale.setScalar(1 + Math.max(0, 1 - age / 180) * 0.35);
  });
  return (
    <group ref={ref} position={[7.5, 13.5, -40]} visible={false}>
      <CanvasPanel
        width={15}
        height={6}
        ppm={40}
        emissive
        transparent
        fontText={t("matsuri.boom")}
        draw={(ctx, w, h) => {
          ctx.clearRect(0, 0, w, h);
          ctx.font = `900 ${h * 0.5}px ${FONT_FAMILY}`;
          ctx.textAlign = "center";
          ctx.lineJoin = "round";
          ctx.lineWidth = h * 0.09;
          ctx.strokeStyle = "#3a2f63";
          ctx.strokeText(t("matsuri.boom"), w / 2, h * 0.68);
          ctx.fillStyle = "#ffe27a";
          ctx.fillText(t("matsuri.boom"), w / 2, h * 0.68);
          ctx.textAlign = "left";
        }}
      />
    </group>
  );
}
