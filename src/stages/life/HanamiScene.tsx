import charactersJson from "@content/characters.json";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { Panorama } from "@/factory/art";
import { Falling, type Halo, Halos, SunRays } from "@/factory/atmosphere";
import { Foliage } from "@/factory/foliage";
import { FLAT, merge, paint } from "@/factory/kit";
import { SkyDome } from "@/factory/props";
import { playSfx } from "@/lib/audio";
import { DEFAULT_AVATAR, useSettings, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import {
  bagGeo,
  bentoGeometry,
  blossomGeometry,
  boatGeo,
  cupGeo,
  dangoGeometry,
  drinksGeometry,
  farGeometry,
  foldedGeo,
  ground,
  GROVE,
  lanternGeometry,
  LAWN_AREA,
  path,
  PATH_AREA,
  ROOT,
  rootsGeometry,
  SHEET,
  SHEET_HALF,
  sheetGeometry,
  shoesGeometry,
  stallGeometry,
  SUN,
  SUN_RAYS,
  trashGeo,
  TREES,
  twigGeometry,
} from "@/stages/life/hanami-parts";
import { Board } from "@/stages/life/InariScene";
import { SkyWater } from "@/stages/life/sky-water";
import { HitBox, PanelRows, TextPanel } from "@/stages/life/weekend-parts";
import { usePlay } from "@/stages/play-store";
import { Surface } from "@/stages/travel-art/surfaces";
import { Chibi } from "@/three/Chibi";
import { npcLook, Walkers } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WordSpot } from "@/three/WordSpot";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";
import { player } from "@/three/player";

/**
 * 川の そばの 桜の 公園（はじめての 週末の 花見。docs/design/13_週ごとの並び.md §17）。
 * 看板を 読む → シートの 場所を えらぶ → くつを ぬいで 座る → 乾杯・花見だんご → 花びらの 雨 → 散る 前の 花を さがす → 話す → ごみを 拾う → シートを たたむ。
 * 公園は 作り物で、名前を 付けない。看板の 文も 作り物（中身は docs/research/花見.md の とおり）。
 *
 * 台本との 約束:
 *   地点: start・shiito（シートの 前）・seat（シートの 上。pose sit で 使う）
 *   アップ: kanban・basho・minna（シートの みんな）・hendy・hana（枝の 花）・namiki（川と 並木）
 *   押せる 物: kanban・gyo-1〜4（看板の 行）・basho-1〜3・shiito・hana-1〜3・gomi-1〜3
 *   演出（fx）: shiku（シートを しく）・kutsu（くつを ぬいで みんな 座る）・suwaru（音なしで 座った 形に する）・kanpai・dango・
 *     kaze（花びらの 雨）・chiru（赤い 花が 散る）・owari（ごみが 出て みんな 立つ）・hirou-1〜3・tatamu（シートを たたむ）
 */
const LOOKS = charactersJson.characters as unknown as { id: string; look: AvatarConfig }[];
const LAWN: Rect = { minX: -5.6, maxX: 8.6, minZ: -12.5, maxZ: 9.2 };
const SIGN: V3 = [-3.3, 1.65, 4.9];
const SIGN_YAW = 0.5;
const SIGN_SIZE: [number, number] = [2.7, 1.86];
const STALL: V3 = [5.4, 0, 3.2];
/** えらぶ 場所（1 = 道の 上・2 = 根の 上・3 = 芝生）。 */
const SPOTS: readonly [number, number][] = [[0, -2.6], ROOT, SHEET];
const TWIG: V3 = [1.15, 1.6, -7.7];
const FLOWERS = [-0.44, 0, 0.44] as const;
const TRASH: readonly [number, number][] = [
  [SHEET[0] - 1.0, SHEET[1] + 1.75],
  [SHEET[0] + 2.2, SHEET[1] + 0.5],
  [SHEET[0] + 0.25, SHEET[1] + 2.0],
];
const TOP = 0.045;
const SKY = { top: "#3f97e8", mid: "#94d2f6", bottom: "#fdeef0" };
/** 日が すけて 明るい 花の かたまり（太陽の がわ）と、並木の おくの 明るい 所。 */
const BLOOM: Halo[] = [
  ...TREES.slice(2).map(({ p: [x, , z], s }): Halo => [
    x + 0.9 * s,
    3.85 * s,
    z - 0.5,
    2.0 * s,
    "#ffcfae",
  ]),
  ...[0, 1, 2].map((i): Halo => [0.2, 3.4, -20 - i * 0.2, 7 - i * 1.6, "#ffe9c4"]),
];

const HENDY = {
  ...DEFAULT_AVATAR,
  ...LOOKS.find((c) => c.id === "hendy")!.look,
  outfit: "casual",
  casualStyle: "cardigan",
  coat: "#3f6f9a",
  pants: "#4a4d55",
  bag: false,
} as AvatarConfig;
const MATES = [
  { ...npcLook(4, "casual"), bag: false, coat: "#e7b04a" },
  { ...npcLook(9, "casual", { rookie: true }), bag: false, coat: "#5aa07a" },
] as AvatarConfig[];

/** シートの 上の 席（まん中からの ずれ・向き）。 */
const SEATS: readonly { at: [number, number]; yaw: number }[] = [
  { at: [-0.5, -0.82], yaw: 0.12 },
  { at: [0.6, -0.82], yaw: -0.15 },
  { at: [1.3, 0.12], yaw: -Math.PI / 2 + 0.35 },
];
const MY_SEAT: V3 = [SHEET[0] - 1.28, TOP, SHEET[1] + 0.16];
/** 立って いる とき（場所を さがす・帰る 前）。 */
const STANDS: readonly { at: [number, number]; yaw: number }[] = [
  { at: [2.35, -1.0], yaw: -1.1 },
  { at: [2.95, 0.1], yaw: -1.5 },
  { at: [2.4, 1.2], yaw: -2.0 },
];

type Phase = "find" | "laid" | "party" | "clean" | "done";
/** 途中の 場面から 始めた ときの 様子。 */
const startPhase = (section: string | null): Phase =>
  section === "s05-katazuke"
    ? "clean"
    : section === "s04-hanashi"
      ? "party"
      : section === "s03-sakura"
        ? "laid"
        : "find";

export function HanamiScene() {
  const [cx, cz] = SHEET;
  useSceneLayout({
    anchors: {
      start: { pos: [0, 0, 7.8], yaw: Math.PI },
      shiito: { pos: [cx - 0.6, 0, cz + 2.3], yaw: Math.PI },
      seat: { pos: MY_SEAT, yaw: Math.PI / 2 - 0.25 },
      // かたづけの 始めに 立つ 所（pose stand）
      "seat-stand": { pos: [cx - 0.6, 0, cz + 2.3], yaw: Math.PI },
      // ヒントの 矢印で 指す 枝の はし（答えの 花は 指さない）
      eda: { pos: [TWIG[0] - 1.15, TWIG[1] - 0.1, TWIG[2] - 0.9], yaw: 0 },
    },
    walk: [LAWN],
    blocks: [
      { minX: SIGN[0] - 1.4, maxX: SIGN[0] + 1.4, minZ: SIGN[2] - 0.8, maxZ: SIGN[2] + 0.8 },
      { minX: STALL[0] - 1.3, maxX: STALL[0] + 1.3, minZ: STALL[2] - 1.4, maxZ: STALL[2] + 0.6 },
      ...TREES.map(({ p, s }) => ({
        minX: p[0] - 0.3 * s,
        maxX: p[0] + 0.3 * s,
        minZ: p[2] - 0.3 * s,
        maxZ: p[2] + 0.3 * s,
      })),
    ],
    shots: {
      kanban: {
        pos: [SIGN[0] + Math.sin(SIGN_YAW) * 3.1, 1.55, SIGN[2] + Math.cos(SIGN_YAW) * 3.1],
        look: [SIGN[0], 1.18, SIGN[2]],
        fov: 46,
      },
      basho: { pos: [2.9, 5.0, 2.3], look: [2.8, 0, -3.7], fov: 58 },
      minna: { pos: [cx - 0.25, 1.85, cz + 3.9], look: [cx, 0.62, cz - 0.4], fov: 48 },
      hendy: { pos: [cx - 0.3, 1.12, cz + 1.5], look: [cx - 0.45, 0.34, cz - 0.82], fov: 46 },
      hana: {
        pos: [TWIG[0], TWIG[1] + 0.04, TWIG[2] + 1.5],
        look: [TWIG[0], TWIG[1] + 0.02, TWIG[2]],
        fov: 46,
      },
      namiki: { pos: [0.5, 2.3, 1.6], look: [-3.4, 1.9, -9], fov: 62 },
    },
    camera: { mode: "follow", distance: 4.4, height: 1.9 },
    bounds: { minX: -6.4, maxX: 11, minZ: -15, maxZ: 11, maxY: 12 },
    showPlayer: true,
  });

  const low = useSettings((s) => s.quality) === "low";
  const waiting = usePlay((s) => s.waitingFor);
  const section = usePlay((s) => s.sectionId);
  const line = usePlay((s) => s.line);
  const on = (id: string) => waiting === `click:${id}`;
  const [phase, setPhase] = useState<Phase>(() => startPhase(section));
  const [cheers, setCheers] = useState(false);
  const [dango, setDango] = useState(() => phase === "party");
  const [storm, setStorm] = useState(0);
  const [fallen, setFallen] = useState(false);
  const [picked, setPicked] = useState<readonly number[]>([]);

  useEffect(() => {
    let timer = 0;
    const off = onFx((id) => {
      if (id === "shiku") {
        playSfx("ok");
        setPhase("laid");
      }
      if (id === "kutsu" || id === "suwaru") {
        if (id === "kutsu") playSfx("ok");
        else setDango(true);
        player.floor = "kuzusu";
        player.socks = true;
        setPhase("party");
      }
      if (id === "kanpai") {
        setCheers(true);
        player.emote = { kind: "raise", until: performance.now() + 2400 };
        timer = window.setTimeout(() => setCheers(false), 2400);
      }
      if (id === "dango") setDango(true);
      if (id === "kaze") setStorm(performance.now());
      if (id === "chiru") setFallen(true);
      if (id === "owari") setPhase("clean");
      const n = /^hirou-(\d)$/.exec(id);
      if (n) {
        playSfx("found");
        setPicked((v) => [...v, Number(n[1])]);
      }
      if (id === "tatamu") {
        playSfx("ok");
        setPhase("done");
      }
    });
    return () => {
      off();
      window.clearTimeout(timer);
      player.floor = null;
      player.socks = false;
    };
  }, []);
  // 次の 場面（かたづけ）へ 進んだ ときは くつを はいて 立つ
  useEffect(() => {
    if (phase !== "clean" && phase !== "done") return;
    player.floor = null;
    player.socks = false;
  }, [phase]);

  const geo = useMemo(
    () => ({
      // 動かない 物は 1つに まとめて、木と いっしょに 1回で 描く
      still: merge([
        farGeometry(low),
        lanternGeometry(low),
        stallGeometry()
          .rotateY(-Math.PI / 2)
          .translate(...STALL),
        rootsGeometry().translate(TREES[8]!.p[0], 0, TREES[8]!.p[2]),
      ]),
      sheet: sheetGeometry(),
      shoes: ["#ffffff", "#5a4636", "#d9534f", "#3f6fa3"].map(shoesGeometry),
      bento: ["#c0392b", "#2f5f8f", "#3f8a5a", "#7a4b8a"].map(bentoGeometry),
      dango: dangoGeometry(),
      drinks: drinksGeometry(),
      twig: twigGeometry(),
      green: blossomGeometry(0.17, "green"),
      red: blossomGeometry(0.17, "red"),
    }),
    [low],
  );
  useEffect(
    () => () => {
      for (const g of Object.values(geo).flat()) g.dispose();
    },
    [geo],
  );

  const seated = phase === "party";
  const sheetOn = phase === "laid" || phase === "party" || phase === "clean";
  const looks = [HENDY, ...MATES];

  return (
    <>
      {/* 春の 昼。右の 上の 太陽が 花を すかして、地面と 花の 色が 下から 照り返す */}
      <hemisphereLight args={["#e6f0ff", "#ffcfda", 2.1]} />
      <directionalLight position={SUN} intensity={3.3} color="#ffeec4" />
      <ambientLight intensity={0.62} color="#fff0f3" />
      <SkyDome {...SKY} />
      <SkyWater
        size={[12, 62]}
        position={[-12, -0.12, -9]}
        sky={SKY}
        deep="#3f9fe0"
        city="#b4d8f2"
        sparkle={0.85}
      />
      <Surface surf="grass" draw={ground} extent={[...LAWN_AREA]} y={0.012} />
      <Surface surf="stucco" draw={path} extent={[...PATH_AREA]} y={0.014} shadow={false} />
      <WalkSurface size={[18, 26]} center={[2, -3]} />
      <Boat />
      <Panorama name="horizon-day" radius={78} height={38} y={-3.4} at={[4, -8]} repeat={3} />
      {/* 木・川の むこうの 町・ちょうちんの 列を まとめて 描く */}
      <Foliage trees={GROVE} tone="#fff1f6" extra={geo.still} />
      {/* 花びら。入口の 看板（z 4.9）の 字の 前には 落とさない */}
      <Falling kind="petal" center={[1.2, 0, -4.6]} box={[14, 5, 17]} count={640} />
      <SunRays rays={SUN_RAYS} strength={0.62} slats={2} />
      <Halos at={BLOOM} strength={0.26} />
      <PetalStorm since={storm} />

      <Board
        position={[2.8, 0.8, 6.3]}
        rotationY={-0.25}
        size={[1.7, 0.5]}
        text={t("hanami.sign.park")}
        bg="#ffffff"
        fg="#2a2523"
        en="Cherry Park"
        post
      />

      {/* 公園の お願いの 看板（行を 押せる） */}
      <Interactable
        id="kanban"
        approach={[SIGN[0] + Math.sin(SIGN_YAW) * 1.9, SIGN[2] + Math.cos(SIGN_YAW) * 1.9]}
        marker={[SIGN[0], 2.75, SIGN[2]]}
        disabled={!on("kanban")}
      >
        <TextPanel
          position={SIGN}
          rotationY={SIGN_YAW}
          size={SIGN_SIZE}
          title={t("hanami.kanban.title")}
          titleH={0.2}
          head="#a83560"
          lines={([1, 2, 3, 4] as const).map((n) => ({
            text: `${"①②③④"[n - 1]} ${t(`hanami.kanban.${n}`)}`,
          }))}
        />
      </Interactable>
      <PanelRows
        ids={["gyo-1", "gyo-2", "gyo-3", "gyo-4"]}
        enabled={on("gyo-2")}
        position={SIGN}
        rotationY={SIGN_YAW}
        size={SIGN_SIZE}
        titleH={0.2}
      />

      {/* だんごの 屋台（かざり。押すと ことばの カード） */}
      <group position={STALL} rotation={[0, -Math.PI / 2, 0]}>
        <group position={[0, 0.5, -0.85]}>
          <Chibi config={STALL_LOOK} motion="wave" />
        </group>
      </group>
      <Board
        position={[STALL[0] - 0.7, 2.78, STALL[2]]}
        rotationY={-Math.PI / 2}
        size={[1.7, 0.46]}
        text={t("hanami.sign.dango")}
        bg="#a83560"
        fg="#ffffff"
      />

      {/* シートを しく 場所の えらび */}
      {SPOTS.map(([x, z], i) => (
        <Interactable key={i} id={`basho-${i + 1}`} marker={[x, 0.75, z]} disabled={!on("basho-3")}>
          {on("basho-3") && (
            <>
              <mesh position={[x, 0.05, z]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[2.3, 1.7]} />
                <meshBasicMaterial color="#4f8fd0" transparent opacity={0.42} depthWrite={false} />
              </mesh>
              <HitBox position={[x, 0.2, z]} size={[2.3, 0.4, 1.7]} />
            </>
          )}
        </Interactable>
      ))}

      {/* シート */}
      <Interactable
        id="shiito"
        approach={[cx - 0.6, cz + SHEET_HALF[1] + 0.75]}
        marker={[cx, 0.7, cz + SHEET_HALF[1] * 0.6]}
        disabled={!on("shiito")}
      >
        {sheetOn && (
          <>
            <Unfold still={phase !== "laid"}>
              <mesh geometry={geo.sheet} material={FLAT} />
            </Unfold>
            <HitBox position={[cx, 0.12, cz]} size={[SHEET_HALF[0] * 2, 0.2, SHEET_HALF[1] * 2]} />
          </>
        )}
      </Interactable>
      {phase === "done" && (
        <mesh
          geometry={foldedGeo}
          material={FLAT}
          position={[cx, 0, cz + 0.6]}
          raycast={() => null}
        />
      )}

      {/* 会社の 人 */}
      {looks.map((config, i) => {
        const p = seated ? SEATS[i]! : STANDS[i]!;
        const talking = i === 0 ? line?.who === "hendy" : i === 1 ? line?.who === "people" : false;
        return (
          <group
            key={i}
            position={[cx + p.at[0], seated ? TOP : 0, cz + p.at[1]]}
            rotation={[0, p.yaw, 0]}
          >
            <Chibi
              config={config}
              motion={
                seated
                  ? cheers
                    ? "sit-raise"
                    : talking
                      ? "talking"
                      : "sitting"
                  : talking
                    ? "talking"
                    : "idle"
              }
              seated={seated}
              floor={seated ? "kuzusu" : null}
              socks={seated}
              expression={seated ? "happy" : "normal"}
              phase={i * 0.31}
            />
          </group>
        );
      })}

      {/* くつ・お弁当・飲み物・だんご */}
      {seated && (
        <group position={[cx, 0, cz]}>
          {geo.shoes.map((g, i) => (
            <mesh
              key={i}
              geometry={g}
              material={FLAT}
              position={[-0.75 + i * 0.5, 0.01, SHEET_HALF[1] + 0.24]}
              raycast={() => null}
            />
          ))}
          {(
            [
              [-0.42, -0.36, 0.05],
              [0.5, -0.36, -0.1],
              [0.86, 0.14, 1.4],
              [-0.8, 0.12, 1.75],
            ] as const
          ).map(([x, z, r], i) => (
            <mesh
              key={i}
              geometry={geo.bento[i]!}
              material={FLAT}
              position={[x, TOP, z]}
              rotation={[0, r, 0]}
              raycast={() => null}
            />
          ))}
          {(
            [
              [-0.12, -0.42],
              [0.24, -0.42],
              [0.8, 0.44],
              [-0.72, 0.46],
            ] as const
          ).map(([x, z], i) => (
            <mesh
              key={i}
              geometry={cupGeo}
              material={FLAT}
              position={[x, TOP, z]}
              raycast={() => null}
            />
          ))}
          <mesh
            geometry={geo.drinks}
            material={FLAT}
            position={[0.36, TOP, 0.5]}
            raycast={() => null}
          />
          {dango && (
            <mesh
              geometry={geo.dango}
              material={FLAT}
              position={[0.02, TOP, 0.12]}
              scale={1.25}
              raycast={() => null}
            />
          )}
        </group>
      )}

      {/* 散る 前の 花を さがす 枝 */}
      <mesh geometry={geo.twig} material={FLAT} position={TWIG} raycast={() => null} />
      {FLOWERS.map((x, i) => (
        <Interactable
          key={i}
          id={`hana-${i + 1}`}
          marker={[TWIG[0] + x, TWIG[1] - 0.3, TWIG[2] + 0.02]}
          disabled={!on("hana-3")}
        >
          {!(i === 2 && fallen) && (
            <mesh
              geometry={i === 2 ? geo.red : geo.green}
              material={FLAT}
              position={[TWIG[0] + x, TWIG[1], TWIG[2]]}
              rotation={[0, 0, i * 0.4]}
            />
          )}
          <HitBox position={[TWIG[0] + x, TWIG[1], TWIG[2]]} size={[0.4, 0.4, 0.1]} />
        </Interactable>
      ))}
      {fallen && <FallingPetals at={[TWIG[0] + FLOWERS[2], TWIG[1], TWIG[2]]} />}

      {/* ごみと ごみ袋 */}
      {phase === "clean" &&
        TRASH.map(([x, z], i) =>
          picked.includes(i + 1) ? null : (
            <Interactable
              key={i}
              id={`gomi-${i + 1}`}
              approach={[x + (i === 1 ? 0.5 : -0.1), z + 0.55]}
              marker={[x, 0.55, z]}
              disabled={!on(`gomi-${i + 1}`)}
            >
              <mesh geometry={trashGeo[i]!} material={FLAT} position={[x, 0, z]} scale={1.45} />
              <HitBox position={[x, 0.15, z]} size={[0.65, 0.4, 0.55]} />
            </Interactable>
          ),
        )}
      {(phase === "clean" || phase === "done") && (
        <mesh
          geometry={bagGeo}
          material={FLAT}
          position={[cx + 0.9, 0, cz + 2.0]}
          scale={0.45 + picked.length * 0.2}
          raycast={() => null}
        />
      )}
      {phase === "find" && (
        <WordSpot
          word="kanban"
          position={[SIGN[0], SIGN[1] + 0.75, SIGN[2] + 0.04]}
          size={[1.8, 0.3]}
          rotationY={SIGN_YAW}
        />
      )}

      {/* ほかの 花見の 人たち */}
      <OtherGroup at={[-4.6, -4.9]} seed={11} color="#f0b84a" yaw={0.5} />
      <OtherGroup at={[7.4, 1.0]} seed={23} color="#6fb98a" yaw={-0.4} />
      <OtherGroup at={[-4.6, -10.4]} seed={31} color="#e88aa4" yaw={1.4} />
      <Walkers
        people={[
          { from: [-1.1, 9], to: [-1.1, -14], speed: 0.7, at: 0.45, casual: true },
          { from: [-0.4, -14], to: [-0.4, 9], speed: 0.6, at: 0.2, casual: true },
        ]}
      />
      <Ready />
    </>
  );
}

const STALL_LOOK = {
  ...DEFAULT_AVATAR,
  outfit: "casual",
  casualStyle: "apron",
  figure: "f",
  hair: "#4a3326",
  hairStyle: "twinbun",
  height: 158,
  eyes: "softSparkle",
  coat: "#e8799b",
  pants: "#4a4d55",
  bag: false,
  coat2: "#fff4ec",
  mouth: "happy",
  bagStyle: "none",
} as AvatarConfig;

/** 広がる シート（しいた ときだけ、まん中から 広がる）。 */
function Unfold({ still, children }: { still: boolean; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  const k = useRef(still ? 1 : 0.05);
  useFrame((_, dt) => {
    if (!ref.current || k.current >= 1) return;
    k.current = Math.min(1, k.current + Math.min(dt, 0.05) * 1.6);
    ref.current.scale.set(k.current, 1, Math.min(1, k.current * 1.3));
  });
  return (
    <group ref={ref} position={[SHEET[0], 0, SHEET[1]]} scale={[k.current, 1, k.current]}>
      {children}
    </group>
  );
}

/** ほかの シートで 花見を する 3人（かざり）。 */
function OtherGroup({
  at,
  seed,
  color,
  yaw,
}: {
  at: [number, number];
  seed: number;
  color: string;
  yaw: number;
}) {
  const geo = useMemo(
    () => merge([paint(new THREE.BoxGeometry(2.2, 0.03, 1.9), color).translate(0, 0.03, 0)]),
    [color],
  );
  const bento = useMemo(() => bentoGeometry("#5a4636"), []);
  return (
    <group position={[at[0], 0, at[1]]} rotation={[0, yaw, 0]}>
      <mesh geometry={geo} material={FLAT} raycast={() => null} />
      <mesh geometry={bento} material={FLAT} position={[0, TOP, 0]} raycast={() => null} />
      {(
        [
          [0, -0.6, 0],
          [0.72, 0.1, -1.6],
          [-0.72, 0.1, 1.6],
        ] as const
      ).map(([x, z, r], i) => (
        <group key={i} position={[x, TOP, z]} rotation={[0, r, 0]}>
          <Chibi
            detail="far"
            config={{ ...npcLook(seed + i, "casual"), bag: false }}
            motion={i === 0 ? "talking" : "sitting"}
            seated
            floor="kuzusu"
            socks
            expression="happy"
            phase={i * 0.4}
          />
        </group>
      ))}
    </group>
  );
}

/** 川を ゆっくり 進む 船。 */
function Boat() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((s) => {
    const m = ref.current;
    if (!m) return;
    const time = s.clock.elapsedTime;
    m.position.set(-12.4, -0.18 + Math.sin(time * 1.1) * 0.03, 8 - ((time * 0.45 + 14) % 38));
  });
  return <mesh ref={ref} geometry={boatGeo} material={FLAT} raycast={() => null} />;
}

const petalGeo = paint(new THREE.CircleGeometry(0.05, 5), "#ffd0de").scale(1, 0.65, 1);

/** 風で まう 花びらの 雨（kaze から 10秒ほど）。シートの 前を 横に 流れる。 */
function PetalStorm({ since }: { since: number }) {
  const low = useSettings((s) => s.quality) === "low";
  const n = low ? 160 : 420;
  const ref = useRef<THREE.InstancedMesh>(null);
  const tmp = useMemo(() => new THREE.Object3D(), []);
  useFrame(() => {
    const im = ref.current;
    if (!im || !since) return;
    const age = (performance.now() - since) / 1000;
    im.visible = age < 11;
    if (!im.visible) return;
    for (let i = 0; i < n; i += 1) {
      const u = (i * 0.61803) % 1;
      const v = (i * 0.38197 + 0.2) % 1;
      const w = (i * 0.7548) % 1;
      const run = ((u + age * (0.1 + w * 0.08)) % 1) * 13;
      const fade = Math.min(1, age * 1.5, (11 - age) * 0.7);
      tmp.position.set(
        SHEET[0] - 6.5 + run,
        0.2 + v * 3.6 + Math.sin(age * 2.2 + i) * 0.3,
        SHEET[1] - 3 + w * 6.4,
      );
      tmp.rotation.set(age * 3 + i, age * 2 + i * 0.7, i);
      tmp.scale.setScalar(fade * (0.8 + u * 0.7));
      tmp.updateMatrix();
      im.setMatrixAt(i, tmp.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh
      key={n}
      ref={ref}
      args={[petalGeo, PETAL_MAT, n]}
      visible={false}
      frustumCulled={false}
      raycast={() => null}
    />
  );
}
const PETAL_MAT = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });

/** 赤い 花から 落ちる 5枚の 花びら。 */
function FallingPetals({ at }: { at: V3 }) {
  const ref = useRef<THREE.Group>(null);
  const start = useRef(0);
  useFrame((s) => {
    const g = ref.current;
    if (!g) return;
    if (!start.current) start.current = s.clock.elapsedTime;
    const age = s.clock.elapsedTime - start.current;
    g.children.forEach((c, i) => {
      const a = (i * Math.PI * 2) / 5;
      const f = Math.max(0, age - i * 0.25);
      c.position.set(
        Math.sin(a) * 0.1 + Math.sin(f * 2 + i) * 0.12 * Math.min(1, f),
        Math.max(-at[1] + 0.03, Math.cos(a) * 0.1 - f * 0.28),
        0.05,
      );
      c.rotation.set(f * 1.5, f, a + f);
    });
  });
  return (
    <group ref={ref} position={at}>
      {Array.from({ length: 5 }, (_, i) => (
        <mesh key={i} geometry={petalGeo} material={PETAL_MAT} scale={1.9} raycast={() => null} />
      ))}
    </group>
  );
}
