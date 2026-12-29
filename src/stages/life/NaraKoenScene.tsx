import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import type * as THREE from "three";
import { Foliage, grassTufts, type TreeAt } from "@/factory/foliage";
import { block, box, cyl, FLAT, merge } from "@/factory/kit";
import { Prop, SkyDome } from "@/factory/props";
import { TownBackdrop } from "@/factory/town-backdrop";
import { playSfx } from "@/lib/audio";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { skirt } from "@/stages/ido/tenshu";
import { Board } from "@/stages/life/InariScene";
import { Deer, type DeerState } from "@/stages/life/NaraDeer";
import { useGuideTalking } from "@/stages/life/weekend-draw";
import { HitBox, InHands, PanelRows, StoryBoard, TextPanel } from "@/stages/life/weekend-parts";
import { usePlay } from "@/stages/play-store";
import {
  b,
  bud,
  lawnPaint,
  pool,
  post,
  random,
  soilPath,
  type PaintFloor,
  type Parts,
} from "@/stages/travel-art/drawing";
import { shade } from "@/stages/travel-art/garden";
import { Komorebi, TravelSun, TreeRays } from "@/stages/travel-art/light";
import { shadesOf, type Shade, type SunBeam } from "@/stages/travel-art/sun";
import { Detail, Surface } from "@/stages/travel-art/surfaces";
import { Chibi } from "@/three/Chibi";
import { Walkers } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WordSpot } from "@/three/WordSpot";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";
import { player, walkTo } from "@/three/player";

/**
 * 奈良公園（週末の 奈良。docs/design/13_週ごとの並び.md §15）。
 * 注意の 看板を 読む → 案内の 人の 話を 聞く → 鹿せんべいを 買う → 鹿が 集まって おじぎを する → おじぎを かえして、すぐ あげる → 落ちた ふくろを 拾う。
 * 看板の 文は 作り物（公園の 看板の 写しでは ない）。中身は 奈良県の よびかけの とおり（docs/research/奈良.md）。
 *
 * 台本との 約束:
 *   地点: start・kanban（看板の 前）・mise（店の 前の 芝生。ここに 鹿が 集まる）
 *   アップ: kanban・guide・mise・shika
 *   押せる 物: kanban・gyo-1〜4（看板の 行）・guide・mise・shika-1〜3・fukuro
 *   演出（fx）: buy-senbei（せんべいを 持つ）・atsumaru（鹿が 来る）・shika-bow・feed-1〜3・kaeru（鹿が はなれる）・hirou
 */

const LAWN: Rect = { minX: -8.6, maxX: 8.6, minZ: -13.4, maxZ: 9.4 };
/** 注意の 看板（道の 左）。 */
const SIGN: V3 = [-3.5, 1.65, 1.6];
const SIGN_YAW = 0.42;
const SIGN_SIZE: [number, number] = [2.7, 1.86];
/** 案内の 人と、うしろの 大きい 板。 */
const GUIDE: V3 = [2.9, 0, -2.2];
const STORY: V3 = [4.3, 1.95, -3.5];
/** 鹿せんべいの 店（道の 左。+x を 向く）。 */
const SHOP: V3 = [-5.4, 0, -5.6];
/** 鹿に せんべいを あげる 所（自分の 立つ 所）。 */
const FEED: [number, number] = [-0.6, -7.6];
/** 集まる 3頭の 行き先（自分の 方を 向く）。 */
const MEET: readonly { from: [number, number]; to: [number, number]; size: number }[] = [
  { from: [1.8, -13.0], to: [-0.6, -9.35], size: 1 },
  { from: [-6.6, -11.8], to: [-2.45, -7.9], size: 0.92 },
  { from: [6.6, -9.8], to: [0.8, -8.9], size: 0.86 },
];
const BAG: V3 = [3.7, 0, -8.7];

const GUIDE_LOOK = {
  ...DEFAULT_AVATAR,
  outfit: "casual",
  casualStyle: "trackJacket",
  figure: "f",
  hair: "#4a3326",
  hairStyle: "ponytail",
  height: 160,
  eyes: "softSparkle",
  coat: "#3f8a5a",
  pants: "#5a5148",
  hat: "cap",
  hatColor: "#3f8a5a",
  bag: false,
  cheek: "freckles",
  mouth: "open",
  coat2: "#fff8ec",
  neckwear: "whistle",
  neckColor: "#e8b04a",
  bagStyle: "none",
} as AvatarConfig;

const SHOP_LOOK = {
  ...DEFAULT_AVATAR,
  outfit: "casual",
  casualStyle: "apron",
  figure: "f",
  hair: "#8a8580",
  hairStyle: "bun",
  height: 152,
  eyes: "softDroopy",
  coat: "#a4483a",
  pants: "#3d3a3a",
  bag: false,
  coat2: "#fff4e6",
  eyebrow: "gentle",
  glasses: true,
  glassesStyle: "oval",
  cheek: "oval",
  wrinkle: true,
  bagStyle: "none",
} as AvatarConfig;

const yawTo = (from: [number, number], to: [number, number]) =>
  Math.atan2(to[0] - from[0], to[1] - from[1]);

export function NaraKoenScene() {
  useSceneLayout({
    anchors: {
      start: { pos: [0, 0, 7.2], yaw: Math.PI },
      kanban: { pos: [-0.6, 0, 1.6], yaw: Math.PI },
      mise: { pos: [FEED[0], 0, FEED[1]], yaw: Math.PI },
    },
    walk: [LAWN],
    blocks: [
      { minX: SIGN[0] - 1.4, maxX: SIGN[0] + 1.4, minZ: SIGN[2] - 0.7, maxZ: SIGN[2] + 0.7 },
      { minX: STORY[0] - 1.9, maxX: STORY[0] + 1.9, minZ: STORY[2] - 0.8, maxZ: STORY[2] + 0.8 },
      { minX: GUIDE[0] - 0.3, maxX: GUIDE[0] + 0.3, minZ: GUIDE[2] - 0.3, maxZ: GUIDE[2] + 0.3 },
      { minX: SHOP[0] - 1.2, maxX: SHOP[0] + 0.8, minZ: SHOP[2] - 1.5, maxZ: SHOP[2] + 1.5 },
    ],
    shots: {
      kanban: {
        pos: [SIGN[0] + Math.sin(SIGN_YAW) * 3.1, 1.55, SIGN[2] + Math.cos(SIGN_YAW) * 3.1],
        look: [SIGN[0], 1.18, SIGN[2]],
        fov: 46,
      },
      guide: { pos: [1.7, 1.75, 1.4], look: [3.5, 1.05, -2.8], fov: 52 },
      mise: { pos: [SHOP[0] + 4.0, 1.85, SHOP[2] + 1.6], look: [SHOP[0], 1.2, SHOP[2]], fov: 50 },
      // 自分の 右うしろから、3頭の 顔を 見る
      shika: { pos: [1.5, 1.95, -4.9], look: [-0.95, 0.75, -8.5], fov: 54 },
    },
    camera: { mode: "follow", distance: 4.4, height: 1.9 },
    bounds: { minX: -10, maxX: 10, minZ: -15, maxZ: 11, maxY: 12 },
    showPlayer: true,
  });

  const waiting = usePlay((s) => s.waitingFor);
  const on = (id: string) => waiting === `click:${id}`;
  const talking = useGuideTalking();
  const [held, setHeld] = useState(0);
  const [bag, setBag] = useState(true);
  const herd = [useHerd(0), useHerd(1), useHerd(2)] as const;

  useEffect(
    () =>
      onFx((id) => {
        const now = performance.now();
        if (id === "buy-senbei") {
          playSfx("coin");
          setHeld(3);
        }
        if (id === "atsumaru") {
          setHeld(3);
          walkTo(FEED[0], FEED[1], () => (player.yaw = Math.PI));
          MEET.forEach((m, i) => (herd[i]!.current.to = [...m.to]));
        }
        if (id === "shika-bow") herd.forEach((d, i) => (d.current.bowAt = now + i * 260));
        const feed = /^feed-(\d)$/.exec(id);
        if (feed) {
          playSfx("ok");
          herd[Number(feed[1]) - 1]!.current.eatAt = now;
          setHeld((n) => Math.max(0, n - 1));
        }
        if (id === "kaeru")
          MEET.forEach((m, i) => {
            const d = herd[i]!.current;
            d.to = [m.from[0] * 0.8, m.from[1] - 0.4];
            d.yaw = yawTo(m.to, m.from);
          });
        if (id === "hirou") {
          playSfx("found");
          setBag(false);
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const shop = useMemo(() => shopGeometry(), []);
  const far = useMemo(() => farGeometry(), []);

  return (
    <>
      <TravelSun at={SUN} />
      <fog attach="fog" args={["#cfe8f2", 22, 104]} />
      <SkyDome />
      {/* 公園の 外の 木・家・山なみ（塔の 前は あける） */}
      <TownBackdrop
        kind="sato"
        center={[0, -4]}
        near={27}
        far={68}
        open={[[236, 282]]}
        ground="#a6d47c"
        seed={5}
      />
      <mesh geometry={far} material={FLAT} raycast={() => null} />
      <Foliage trees={GROVE} />
      <Detail make={lawnParts} />
      <Surface surf="grass" draw={lawn} extent={[...LAWN_AREA]} y={0.012} dark={0.55} />
      <Surface surf="stucco" draw={path} extent={[...PATH_AREA]} y={0.014} shadow={false} />
      <Komorebi
        extent={[-20, -24, 20, 13]}
        shades={SHADES}
        y={0.026}
        shade="#93a6bd"
        glow="#fff6dc"
        gain={1.12}
        size={1.2}
      />
      <TreeRays beams={RAYS} sun={SUN} top={8} strength={0.24} />
      <WalkSurface size={[18, 24]} center={[0, -2]} />

      <Board
        position={[3.1, 1.25, 5.2]}
        rotationY={-0.35}
        size={[1.7, 0.5]}
        text={t("nara.sign.park")}
        bg="#ffffff"
        fg="#2a2523"
        en="Nara Park"
        post
      />

      {/* 注意の 看板（行を 押せる） */}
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
          title={t("nara.kanban.title")}
          titleH={0.2}
          head="#2f6b4a"
          lines={([1, 2, 3, 4] as const).map((n) => ({
            text: `${"①②③④"[n - 1]} ${t(`nara.kanban.${n}`)}`,
          }))}
        />
      </Interactable>
      <PanelRows
        ids={["gyo-1", "gyo-2", "gyo-3", "gyo-4"]}
        enabled={on("gyo-1")}
        position={SIGN}
        rotationY={SIGN_YAW}
        size={SIGN_SIZE}
        titleH={0.2}
      />
      <WordSpot
        word="kanban"
        position={[SIGN[0], SIGN[1] + 0.75, SIGN[2] + 0.04]}
        size={[1.8, 0.3]}
        rotationY={SIGN_YAW}
      />

      {/* 案内の 人（架空）と、話の 板 */}
      <Interactable
        id="guide"
        approach={[GUIDE[0] - 0.7, GUIDE[2] + 1.5]}
        marker={[GUIDE[0], 2.0, GUIDE[2]]}
        disabled={!on("guide")}
      >
        <group position={GUIDE} rotation={[0, -0.25, 0]}>
          <Chibi config={GUIDE_LOOK} motion={talking ? "talking" : "idle"} />
          <HitBox position={[0, 0.8, 0]} size={[0.8, 1.7, 0.7]} />
        </group>
      </Interactable>
      <StoryBoard
        position={STORY}
        rotationY={-0.42}
        size={[3.3, 1.35]}
        title={t("nara.sign.annai")}
      />

      {/* 鹿せんべいの 店（作り物。ねだんは 書かない） */}
      <Interactable
        id="mise"
        approach={[SHOP[0] + 1.6, SHOP[2]]}
        marker={[SHOP[0] + 0.7, 2.9, SHOP[2]]}
        disabled={!on("mise")}
      >
        <mesh geometry={shop} material={FLAT} position={SHOP} />
      </Interactable>
      <Board
        position={[SHOP[0] + 1.02, 2.32, SHOP[2]]}
        rotationY={Math.PI / 2}
        size={[1.9, 0.46]}
        text={t("nara.sign.senbei")}
        bg="#a4483a"
        fg="#ffffff"
      />
      <WordSpot
        word="senbei"
        position={[SHOP[0] + 1.05, 2.32, SHOP[2]]}
        size={[0.9, 0.3]}
        rotationY={Math.PI / 2}
      />
      <group position={[SHOP[0] - 0.42, 0.62, SHOP[2] + 0.2]} rotation={[0, Math.PI / 2, 0]}>
        <Chibi config={SHOP_LOOK} motion={on("mise") ? "wave" : "idle"} />
      </group>

      {/* 鹿 */}
      <Suspense fallback={null}>
        {MEET.map((m, i) => (
          <Interactable
            key={i}
            id={`shika-${i + 1}`}
            marker={[m.to[0], 1.75, m.to[1]]}
            disabled={!on(`shika-${i + 1}`)}
          >
            <Deer start={m.from} state={herd[i]!} size={m.size} phase={i * 0.37} yaw={i} />
            {on(`shika-${i + 1}`) && (
              <HitBox position={[m.to[0], 0.7, m.to[1]]} size={[0.9, 1.5, 1.4]} />
            )}
          </Interactable>
        ))}
        {/* 道と 芝生の ほかの 鹿 */}
        <Deer start={[1.0, 1.2]} yaw={-1.9} phase={0.2} />
        <Deer start={[5.6, -0.4]} yaw={2.6} phase={0.6} grazing size={0.95} />
        <Deer start={[-7.0, -1.6]} yaw={0.9} phase={0.8} grazing size={0.9} />
        <Deer start={[6.9, -11.6]} yaw={-0.8} phase={0.45} grazing size={0.85} />
        {[-3.6, 3.6].map((x) => (
          <Prop key={x} url="kyoto/stone-lantern" position={[x, 0, -12.4]} />
        ))}
      </Suspense>
      <InHands visible={held > 0}>
        {Array.from({ length: held }, (_, i) => (
          <mesh
            key={i}
            geometry={senbeiGeo}
            material={FLAT}
            position={[0, i * 0.03, 0]}
            raycast={() => null}
          />
        ))}
      </InHands>

      {/* 草の 上の ふくろ */}
      {bag && (
        <Interactable
          id="fukuro"
          approach={[BAG[0] - 0.7, BAG[2] + 0.4]}
          marker={[BAG[0], 0.75, BAG[2]]}
          disabled={!on("fukuro")}
        >
          <mesh geometry={bagGeo} material={FLAT} position={BAG} />
          <HitBox position={[BAG[0], 0.25, BAG[2]]} size={[0.7, 0.6, 0.6]} />
        </Interactable>
      )}

      <Walkers
        people={[
          // 鹿に せんべいを あげる 所（z -7 より おく）には 入らない
          { from: [1.3, 8.4], to: [1.1, -4.6], speed: 0.8, at: 0.85, casual: true },
          { from: [6.6, 4.2], to: [3.2, 0.6], speed: 0.6, at: 0.3, casual: true },
        ]}
      />
      <Ready />
    </>
  );
}

function useHerd(i: number) {
  const m = MEET[i]!;
  return useRef<DeerState>({
    to: [...m.from],
    yaw: yawTo(m.to, FEED),
    bowAt: -1e9,
    eatAt: -1e9,
  });
}

// ── 形（箱と 円柱で 作る） ─────────────────────────────

/** 店（台・赤い ひさし・丸い せんべいの 山）。原点は 台の 中心の 地面。 */
function shopGeometry(): THREE.BufferGeometry {
  const p: Parts = [
    block(0.9, 0.95, 2.4, "#a77b52", { pos: [0.3, 0, 0] }),
    box(1.0, 0.06, 2.5, "#c89a68", { pos: [0.3, 0.97, 0] }),
    block(0.12, 2.4, 2.7, "#e8dcc6", { pos: [-1.0, 0, 0] }),
    // 店の 人が 立つ 台（ちびキャラの 顔が 台の 上に 出る）
    block(0.8, 0.62, 2.2, "#8a6a4c", { pos: [-0.5, 0, 0] }),
    box(2.4, 0.1, 3.0, "#a4483a", { pos: [0, 2.66, 0], rot: [0, 0, -0.16] }),
  ];
  for (const z of [-1.35, 1.35]) p.push(block(0.1, 2.5, 0.1, "#6b5a4c", { pos: [0.95, 0, z] }));
  for (let i = 0; i < 5; i += 1)
    for (let k = 0; k < 7; k += 1)
      p.push(
        cyl(
          0.15,
          0.03,
          k % 2 ? "#c58b4a" : "#d9a460",
          { pos: [0.35, 1.02 + k * 0.032, -0.9 + i * 0.45] },
          14,
        ),
      );
  // 紙の 帯
  for (let i = 0; i < 5; i += 1)
    p.push(box(0.05, 0.23, 0.32, "#fff8ec", { pos: [0.35, 1.115, -0.9 + i * 0.45] }));
  return merge(p);
}

/** 遠くの 山と 五重の 塔・地面。 */
function farGeometry(): THREE.BufferGeometry {
  const p: Parts = [block(60, 0.04, 60, "#a6d47c", { pos: [0, -0.06, -12], surf: "grass" })];
  // 塔（5つの そった 屋根）。看板の 右上に 見える 所に 立つ
  const [tx, tz] = [-7.6, -37];
  const tower: Parts = [block(6.6, 0.9, 6.6, "#d8cfbd", { surf: "stone" })];
  const roof: [string, string, string] = ["#71879a", "#5f7488", "#4a5c70"];
  for (let i = 0; i < 5; i += 1) {
    const y = 0.9 + i * 2.75;
    const w = 4 - i * 0.34;
    tower.push(block(w, 2, w, "#fbf1dc", { pos: [0, y, 0], surf: "plaster" }));
    for (const s of [-1, 1])
      for (const e of [-1, -0.34, 0.34, 1]) {
        tower.push(block(0.2, 2, 0.2, "#c5603f", { pos: [(e * w) / 2, y, (s * w) / 2] }));
        tower.push(block(0.2, 2, 0.2, "#c5603f", { pos: [(s * w) / 2, y, (e * w) / 2] }));
      }
    // 手すりと、とびら
    tower.push(box(w + 0.9, 0.12, w + 0.9, "#b5553a", { pos: [0, y + 0.06, 0] }));
    tower.push(box(w * 0.26, 1.5, w + 0.06, "#8f5a3d", { pos: [0, y + 0.8, 0] }));
    tower.push(...skirt(w * 0.72, w + 2.7, y + 2.95, y + 1.95, roof));
  }
  const top = 0.9 + 5 * 2.75;
  tower.push(post(0, top + 1.9, 0, 0.11, 4, "#d8b45c", 10));
  for (let i = 0; i < 6; i += 1)
    tower.push(cyl(0.42 - i * 0.03, 0.1, "#d8b45c", { pos: [0, top + 1.2 + i * 0.36, 0] }, 14));
  p.push(...tower.map((g) => g.translate(tx, 0, tz)));
  return merge(p);
}

/** 近くの 木と、公園を かこむ 林。 */
const GROVE: readonly TreeAt[] = [
  { kind: "round", p: [-8.6, 0, 5.4], s: 1.28, evergreen: true },
  { kind: "round", p: [8.4, 0, 6.6], s: 1.3 },
  { kind: "maple", p: [8.6, 0, -5.8], s: 1.15 },
  { kind: "round", p: [-8.6, 0, -9.6], s: 1.2 },
  ...(
    [
      [-11.8, -1.5, 1.35],
      [12.2, 1.0, 1.45],
      [-13, -15, 1.5],
      [-10.4, -18.4, 1.3],
      [6.4, -18.4, 1.45],
      [12, -13.5, 1.5],
      [-12.5, 9, 1.35],
      [12.8, 11, 1.4],
      [0.9, -21.5, 1.3],
      [-15.5, 3.4, 1.5],
      [15.4, -5, 1.5],
    ] as const
  ).map(([x, z, s], i): TreeAt => ({
    kind: i % 4 === 2 ? "maple" : "round",
    evergreen: i % 3 === 0,
    far: true,
    p: [x, 0, z],
    s,
  })),
  ...[-11.4, -8.4, 7.2, 10.6].map((x): TreeAt => ({
    kind: "shrub",
    far: true,
    p: [x, 0, -15.8],
    size: [2.6, 0.9, 1.3],
    r: 0,
  })),
];

/** 日の 向き（右の 前から ななめ。看板の 面が 明るい）と、木の 下の まだらの 光。 */
const SUN = [7.4, 10, 7.2] as const;
const SHADES: readonly Shade[] = [
  ...shadesOf(GROVE, SUN),
  [-6.4, 6.6, 3.4, 1],
  [2.4, 9.0, 3.2, 0.95],
  [-1.6, 7.4, 2.4, 0.6],
  [4.6, 3.4, 3.4, 0.9],
  [-0.4, 0.2, 2.2, 0.45],
  [-3.8, -9.8, 3.6, 0.95],
  [1.8, -12.4, 3.4, 0.9],
];
const RAYS: readonly SunBeam[] = [
  [-9.4, -11.6, 1.8],
  [-7.0, -14.4, 1.2],
  [2.4, -16.6, 1.6],
  [4.8, -15.0, 1.2],
];

/** 草の 束と、木の さく。 */
function lawnParts(low: boolean): Parts {
  const p: Parts = [];
  const rnd = random(77);
  const spots: { x: number; z: number; y: number; s: number }[] = [];
  for (let i = 0; i < (low ? 16 : 34); i += 1) {
    const cx = (rnd() - 0.5) * 18;
    const cz = -14 + rnd() * 24;
    if (Math.abs(cx) < 2.6) continue;
    // 10本くらいずつ かたまって はえる
    for (let k = 0; k < (low ? 4 : 8); k += 1)
      spots.push({
        x: cx + (rnd() - 0.5) * 0.9,
        z: cz + (rnd() - 0.5) * 0.7,
        y: 0.012,
        s: 0.7 + rnd() * 0.6,
      });
  }
  p.push(grassTufts(spots));
  // 低い 木の さく（歩ける 所の はし）
  for (const x of [-9.3, 9.3])
    for (let z = -13.5; z <= 9; z += 1.5) {
      p.push(post(x, 0.32, z, 0.075, 0.64, "#a5815c", 8));
      p.push(bud(x, 0.65, z, 0.085, 0.05, 0.085, "#c09a70", 0, null));
      if (z < 8.5) p.push(b(x, 0.5, z + 0.75, 0.055, 0.08, 1.5, "#b8936a"));
    }
  return p;
}

/** 鹿せんべい 1まい。 */
const senbeiGeo = merge([cyl(0.15, 0.022, "#c58b4a", {}, 18), cyl(0.12, 0.026, "#d9a460", {}, 18)]);

const bagGeo = merge([
  bud(0, 0.14, 0, 0.24, 0.15, 0.2, "#fbfbfd"),
  bud(0.12, 0.2, 0.03, 0.14, 0.13, 0.12, "#eef1f6"),
  box(0.05, 0.16, 0.02, "#f7f8fb", { pos: [-0.08, 0.33, 0], rot: [0, 0, 0.3] }),
  box(0.05, 0.16, 0.02, "#f7f8fb", { pos: [0.08, 0.33, 0], rot: [0, 0, -0.3] }),
]);

/** 芝生（木もれ日・看板や 店の かげ）。 */
const LAWN_AREA = [-10, -15, 10, 11] as const;
const lawn: PaintFloor = (ctx) => {
  lawnPaint(ctx, LAWN_AREA, 12, 320);
  for (const t of GROVE.slice(0, 4)) shade(ctx, t.p[0], t.p[2], 2.6, true);
  pool(ctx, SIGN[0], SIGN[2] - 0.1, 1.7, 0.7, "#4b6a3a66");
  pool(ctx, STORY[0], STORY[2] - 0.2, 2.1, 0.9, "#4b6a3a66");
  pool(ctx, SHOP[0], SHOP[2], 1.8, 2.1, "#4b6a3a70");
};
/** 土の 道。 */
const PATH_AREA = [-2.2, -15, 2.2, 11] as const;
const path: PaintFloor = (ctx) => soilPath(ctx, PATH_AREA, 1.8, 12);
