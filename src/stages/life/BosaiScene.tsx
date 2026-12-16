import { ParkStreet } from "@/stages/travel-art/boulevard";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import charactersJson from "@content/characters.json";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { drawHinanBasho, drawHinanjo, drawTsunamiBldg, SIGN_GREEN } from "@/factory/bosai-signs";
import { block, box, cyl, FLAT, merge } from "@/factory/kit";
import { JpProp } from "@/factory/jp-props";
import { Many, Prop, type Place } from "@/factory/props";
import { drawRuby, FONT_FAMILY } from "@/factory/text-canvas";
import { currentSeason } from "@/lib/season";
import { DEFAULT_AVATAR, useSettings, type AvatarConfig } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { onFx } from "@/stages/events";
import {
  applyBosaiFx,
  BOSAI_DONE_AT,
  initialBosai,
  type BosaiState,
} from "@/stages/life/bosai-state";
import { usePlay } from "@/stages/play-store";
import { PhoneScreenPanel, SoundRings } from "@/stages/stage2/bosai-parts";
import { Chibi } from "@/three/Chibi";
import { npcLook } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, Shot, V3 } from "@/three/layout";

/**
 * 会社の ビルの 前の 通りと 公園（地震の そなえ。docs/design/08_ランチと飲み会.md §5-6）。
 * ゆれの あと、ビルの 人の 放送で 外の 公園（一時避難場所。作り物の「ひかり公園」）に 集まる。
 * 公園の 入口の 横に「避難場所・避難所の 案内」の 大きい 板（地図と 4つの 図記号）。通りの 向かいに 小学校（災害時避難所）と
 * 津波避難ビルの 看板の ある ビル。広域避難場所の 靱公園（大阪市 西区の 本当の 広域避難場所）は 地図の 外の 矢印で 出す。
 * 進むのに 要る 字（案内板・公園の 看板）は 3D の 中に 書く（必ず守るルール10）。
 *
 * 台本との 約束:
 *   地点: biru（ビルの 入口の 前）・koen（公園の 中）
 *   アップ: annai・annai-basho・annai-jo・annai-tsunami・phone・hendy
 *   押せる 物: annai・koen・phone
 *   演出（fx）: anpi-phone・anpi-sent
 */

const LOOKS = charactersJson.characters as unknown as { id: string; look: AvatarConfig }[];
const HENDY = { ...DEFAULT_AVATAR, ...LOOKS.find((c) => c.id === "hendy")!.look, bag: false };
const WHITE = "#ffffff";
const INK = "#3b2c23";

/** ビルの 正面の かべ。 */
const FRONT_Z = -3;
/** 歩道の 手前の はし（ここから 道路）。 */
const CURB_Z = 2.6;
/** 公園（ビルの 右）。 */
const PARK = { x0: 3.4, x1: 11.2, z0: -7.2, z1: 0.9 };
/** 公園の 入口（歩道の 側）。 */
const GATE_X = 6.4;
/** 案内板（公園の 入口の 左。+z を 向く）。 */
const BOARD = { x: 4.35, y: 1.32, z: 1.55, w: 2.3, h: 1.35 };
/** ビルの 入口。 */
const DOOR_X = -3.2;

const BIRU_STAND: V3 = [DOOR_X, 0, FRONT_Z + 1.2];
const KOEN_STAND: V3 = [GATE_X, 0, -1.6];
const HENDY_POS: V3 = [GATE_X + 1.5, 0, -2.6];
/** 公園で うかぶ スマホ（自分の 右前）。 */
const PHONE_POS: V3 = [GATE_X + 0.42, 1.4, -1.05];
/** 防災倉庫（公園の おくの 左）。 */
const SHED: V3 = [PARK.x0 + 1.4, 0, -5.9];

const WALK: Rect[] = [
  { minX: -9.5, maxX: 11.5, minZ: FRONT_Z + 0.3, maxZ: CURB_Z - 0.25 },
  { minX: PARK.x0 + 0.3, maxX: PARK.x1 - 0.3, minZ: PARK.z0 + 0.3, maxZ: PARK.z1 + 0.2 },
];
const BLOCKS: Rect[] = [
  // 公園の 前の 植えこみ（入口の ほかは 通れない）
  { minX: PARK.x0, maxX: GATE_X - 0.75, minZ: PARK.z1 - 0.2, maxZ: PARK.z1 + 0.25 },
  { minX: GATE_X + 0.75, maxX: PARK.x1, minZ: PARK.z1 - 0.2, maxZ: PARK.z1 + 0.25 },
  // 案内板
  {
    minX: BOARD.x - BOARD.w / 2,
    maxX: BOARD.x + BOARD.w / 2,
    minZ: BOARD.z - 0.15,
    maxZ: BOARD.z + 0.15,
  },
  // 防災倉庫・ベンチ・集まった 社員
  { minX: SHED[0] - 1.0, maxX: SHED[0] + 1.0, minZ: SHED[2] - 0.8, maxZ: SHED[2] + 0.8 },
  { minX: 8.6, maxX: 10.4, minZ: -5.6, maxZ: -4.8 },
  {
    minX: HENDY_POS[0] - 0.3,
    maxX: HENDY_POS[0] + 1.9,
    minZ: HENDY_POS[2] - 1.1,
    maxZ: HENDY_POS[2] + 0.3,
  },
];

/** 公園に 集まった 社員（名前の 無い 人）。 */
const STAFF: { p: V3; i: number; r: number }[] = [
  { p: [HENDY_POS[0] + 0.9, 0, HENDY_POS[2] - 0.5], i: 4, r: -0.6 },
  { p: [HENDY_POS[0] + 1.6, 0, HENDY_POS[2] + 0.1], i: 7, r: -1.2 },
  { p: [HENDY_POS[0] + 0.4, 0, HENDY_POS[2] - 1.0], i: 10, r: -0.2 },
];

/** 板の アップ（板を 画面の 右 3分の1 に 出す。選ぶ 問題の 窓に かくれない）。ごみの ステージと 同じ 考え方。 */
function sideShot(tag: V3, d: number, up: number, angle: number, fov = 50): Shot {
  const side = d * Math.tan(angle);
  const pos: V3 = [tag[0], tag[1] + up, tag[2] + d];
  const lookY = pos[1] - Math.hypot(d, side) * (up / d);
  return { pos, look: [tag[0] - side, lookY, tag[2]], fov };
}

/** 案内板の 行（地図の 右の 4行）。y は 板の 上から の 割合。 */
const ROWS: { name: UiKey; ex: UiKey; icon: "basho" | "jo" | "tsunami" }[] = [
  { name: "bosai.annai.ichiji", ex: "bosai.annai.ichijiEx", icon: "basho" },
  { name: "bosai.annai.koiki", ex: "bosai.annai.koikiEx", icon: "basho" },
  { name: "bosai.annai.jo", ex: "bosai.annai.joEx", icon: "jo" },
  { name: "bosai.annai.tsunami", ex: "bosai.annai.tsunamiEx", icon: "tsunami" },
];
const ROW_TOP = 0.2;
const ROW_H = 0.19;
/** 行の まん中の 高さ（世界の 座標）。 */
function rowY(i: number): number {
  return BOARD.y + BOARD.h / 2 - BOARD.h * (ROW_TOP + ROW_H * (i + 0.5));
}
/** 行の 字の まん中の x（板の 右 6割）。 */
const ROW_X = BOARD.x + BOARD.w * 0.18;

export function BosaiScene() {
  const boardFace: V3 = [BOARD.x, BOARD.y, BOARD.z + 0.05];
  useSceneLayout({
    anchors: {
      biru: { pos: BIRU_STAND, yaw: Math.PI / 2 },
      koen: {
        pos: KOEN_STAND,
        yaw: Math.atan2(HENDY_POS[0] - KOEN_STAND[0], HENDY_POS[2] - KOEN_STAND[2]),
      },
    },
    walk: WALK,
    blocks: BLOCKS,
    shots: {
      annai: sideShot(boardFace, 3.1, 0.15, 0.36),
      "annai-basho": sideShot([ROW_X, (rowY(0) + rowY(1)) / 2, BOARD.z + 0.05], 1.25, 0.05, 0.4),
      "annai-jo": sideShot([ROW_X, rowY(2), BOARD.z + 0.05], 1.05, 0.05, 0.4),
      "annai-tsunami": sideShot([ROW_X, rowY(3), BOARD.z + 0.05], 1.05, 0.05, 0.4),
      phone: {
        pos: [PHONE_POS[0] + 0.12, PHONE_POS[1] + 0.06, PHONE_POS[2] + 0.95],
        look: [PHONE_POS[0], PHONE_POS[1] - 0.02, PHONE_POS[2]],
        fov: 40,
      },
      hendy: {
        pos: [HENDY_POS[0] - 1.4, 1.6, HENDY_POS[2] + 2.6],
        look: [HENDY_POS[0] + 0.3, 1.0, HENDY_POS[2] - 0.2],
        fov: 48,
      },
    },
    camera: { mode: "follow", distance: 4.2, height: 2.6 },
    bounds: { minX: -10, maxX: 12, minZ: FRONT_Z + 0.5, maxZ: 12, maxY: 8 },
    showPlayer: true,
  });

  const [st, setSt] = useState<BosaiState>(() =>
    (BOSAI_DONE_AT[usePlay.getState().sectionId] ?? []).reduce(applyBosaiFx, initialBosai()),
  );
  useEffect(() => onFx((id) => setSt((s) => applyBosaiFx(s, id))), []);

  const waiting = usePlay((s) => s.waitingFor);
  const on = (id: string) => waiting === `click:${id}`;
  const line = usePlay((s) => s.line);
  const sectionId = usePlay((s) => s.sectionId);
  const inPark = sectionId === "s04-anpi";
  const low = useSettings((v) => v.quality) === "low";

  const ground = useMemo(() => groundGeometry(), []);
  const building = useMemo(() => buildingGeometry(), []);
  const park = useMemo(() => parkGeometry(), []);
  const across = useMemo(() => acrossGeometry(), []);
  useEffect(
    () => () => {
      for (const g of [ground, building, park, across]) g.dispose();
    },
    [ground, building, park, across],
  );

  const season = currentSeason();
  const tree =
    season === "spring"
      ? "street/cherry"
      : season === "winter"
        ? "street/bare-tree"
        : "street/ginkgo";
  const trees: Place[] = [
    { p: [PARK.x0 + 0.8, 0, PARK.z0 + 0.8] },
    { p: [PARK.x1 - 0.8, 0, PARK.z0 + 0.9] },
    { p: [PARK.x1 - 0.7, 0, -2.2] },
    { p: [PARK.x0 + 0.7, 0, -2.6] },
    { p: [(PARK.x0 + PARK.x1) / 2 + 1, 0, PARK.z0 + 0.6] },
  ];

  return (
    <>
      <hemisphereLight args={["#d6f2ff", "#d4efd6", 2.2]} />
      <directionalLight position={[6, 12, 8]} intensity={2.2} color="#fff6e6" />
      <ambientLight intensity={0.55} color="#fff9ff" />
      <color attach="background" args={["#bfe6ff"]} />
      <mesh geometry={ground} material={FLAT} raycast={() => null} />
      <ParkStreet />
      <mesh geometry={building} material={FLAT} raycast={() => null} />
      <mesh geometry={park} material={FLAT} raycast={() => null} />
      <mesh geometry={across} material={FLAT} raycast={() => null} />
      <WalkSurface size={[24, 12]} center={[1, -2]} />

      {/* 会社の ビル（ガラスの 入口） */}
      <mesh position={[DOOR_X, 1.2, FRONT_Z + 0.03]} raycast={() => null}>
        <boxGeometry args={[2.2, 2.4, 0.04]} />
        <meshStandardMaterial color="#cfeaf7" transparent opacity={0.6} roughness={0.1} />
      </mesh>
      <BuildingSign />

      {/* 案内板 */}
      <AnnaiBoard />
      <Interactable
        id="annai"
        approach={[BOARD.x, BOARD.z + 0.85]}
        marker={[BOARD.x + BOARD.w / 2 + 0.12, BOARD.y + BOARD.h / 2, BOARD.z + 0.1]}
        disabled={!on("annai")}
      >
        <mesh position={[BOARD.x, BOARD.y, BOARD.z + 0.05]}>
          <boxGeometry args={[BOARD.w, BOARD.h, 0.1]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* 案内板の ことば（行の 名前） */}
      {(
        [
          ["hinan-basho", 0],
          ["hinanjo", 2],
          ["tsunami", 3],
        ] as const
      ).map(([word, i]) => (
        <WordSpot
          key={word}
          word={word}
          position={[ROW_X - 0.05, rowY(i) + 0.03, BOARD.z + 0.12]}
          size={[0.6, 0.1]}
          marker={[BOARD.x + BOARD.w / 2 + 0.1, rowY(i), BOARD.z + 0.12]}
        />
      ))}

      {/* 公園の 入口と「一時避難場所」の 看板 */}
      <ParkSign />
      <Interactable
        id="koen"
        approach={[GATE_X, PARK.z1 - 0.6]}
        marker={[GATE_X, 1.9, PARK.z1 + 0.1]}
        disabled={!on("koen")}
      >
        <mesh position={[GATE_X, 1.0, PARK.z1]}>
          <boxGeometry args={[1.6, 2.0, 0.4]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* 公園の 中: 木・ベンチ・防災倉庫 */}
      <Suspense fallback={null}>
        <Many url={tree} at={trees} />
        {/* 日本の 公園の 物（docs/design/12_日本の3D素材.md §6 の 順 2）。ベンチは 今の 当たりの 四角の 中 */}
        <JpProp url="bosai/bench" position={[9.5, 0, -5.2]} />
        <JpProp url="bosai/slide" position={[6.6, 0, -6.55]} scale={0.75} />
        {!low && (
          <>
            <JpProp url="bosai/clock" position={[10.7, 0, -4.1]} scale={0.8} />
            <JpProp url="bosai/notice-board" position={[8.4, 0, PARK.z1 - 0.3]} scale={0.8} />
          </>
        )}
        <Prop url="street/shrub" position={[PARK.x0 + 0.4, 0, PARK.z1]} />
        <Prop url="street/shrub" position={[PARK.x1 - 0.4, 0, PARK.z1]} />
        <Prop url="street/lamp" position={[PARK.x1 - 1.5, 0, PARK.z1 - 0.4]} />
      </Suspense>
      <Shed />
      <WhySpot
        why="jishin-ooi"
        position={[SHED[0] + 0.55, 1.15, SHED[2] + 0.72]}
        size={[0.5, 0.6, 0.1]}
        markerUp={0.1}
      />

      {/* 公園に 集まった 人（s04。s03 では まだ 来て いない） */}
      {inPark && (
        <Suspense fallback={null}>
          <group
            position={HENDY_POS}
            rotation={[
              0,
              Math.atan2(KOEN_STAND[0] - HENDY_POS[0], KOEN_STAND[2] - HENDY_POS[2]),
              0,
            ]}
          >
            <Chibi
              config={HENDY}
              motion={line?.who === "hendy" ? "talking" : "phone"}
              holding={line?.who === "hendy" ? undefined : "phone"}
              expression="happy"
            />
          </group>
          {STAFF.map((s) => (
            <group key={s.i} position={s.p} rotation={[0, s.r, 0]}>
              <Chibi
                config={{ ...npcLook(s.i, "suit"), bag: false }}
                motion="phone"
                holding="phone"
              />
            </group>
          ))}
        </Suspense>
      )}

      {/* 公園で 見る スマホ（安否確認） */}
      {inPark && st.phone !== "off" && <FloatPhone screen={st.phone} clickable={on("phone")} />}

      {/* 通りの 向かい: 小学校（災害時避難所）と 津波避難ビルの 看板の ある ビル */}
      <AcrossSigns />
      <Suspense fallback={null}>
        <JpProp url="town/taxi" position={[-4.5, 0, 4.6]} rotationY={Math.PI / 2} />
        <JpProp url="town/kei-car" position={[7.5, 0, 6.6]} rotationY={-Math.PI / 2} />
        <JpProp
          url="town/pole"
          position={[-8.4, 0, CURB_Z - 0.3]}
          rotationY={Math.PI / 2}
          scale={0.82}
        />
        <JpProp url="town/vending-red" position={[0.6, 0, FRONT_Z + 0.4]} />
        {!low && (
          <>
            <Prop url="street/bike-rack" position={[-7.3, 0, FRONT_Z + 0.6]} />
            <JpProp
              url="town/bicycle"
              position={[-7.6, 0, FRONT_Z + 0.95]}
              rotationY={0.1}
              scale={0.8}
            />
            <Prop url="street/planter" position={[-1.2, 0, FRONT_Z + 0.35]} />
            <Prop url="street/planter" position={[-5.2, 0, FRONT_Z + 0.35]} />
          </>
        )}
        <Prop url={tree} position={[-6, 0, 11.2]} />
        <Prop url={tree} position={[9, 0, 11.2]} />
      </Suspense>
      <Ready />
    </>
  );
}

/** 地面: 歩道（タイル）・道路・向かいの 歩道・公園の 土。 */
function groundGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let x = -12; x < 13; x += 1)
    for (let z = FRONT_Z; z < CURB_Z; z += 1) {
      if (x >= PARK.x0 && x < PARK.x1 && z < PARK.z1) continue;
      const c = (x + z) % 2 === 0 ? "#efe6d6" : "#e6dccb";
      parts.push(block(1, 0.02, 1, c, { pos: [x + 0.5, -0.02, z + 0.5] }));
    }
  parts.push(block(40, 0.1, 0.25, "#d7d2c8", { pos: [0, -0.02, CURB_Z + 0.12] }));
  parts.push(block(40, 0.01, 6, "#b9bcc6", { pos: [0, -0.03, CURB_Z + 3.2] }));
  for (let x = -18; x < 18; x += 3)
    parts.push(block(1.6, 0.012, 0.14, "#ffffff", { pos: [x, -0.03, CURB_Z + 3.2] }));
  parts.push(block(40, 0.06, 3, "#ece4d4", { pos: [0, -0.02, CURB_Z + 7.7] }));
  // 公園の 土と 芝
  parts.push(
    block(PARK.x1 - PARK.x0, 0.02, PARK.z1 - PARK.z0, "#e9dcc0", {
      pos: [(PARK.x0 + PARK.x1) / 2, -0.015, (PARK.z0 + PARK.z1) / 2],
    }),
  );
  parts.push(block(3.2, 0.03, 2.6, "#b9dfa6", { pos: [9.2, -0.01, -3.0] }));
  parts.push(block(2.4, 0.03, 2.0, "#b9dfa6", { pos: [5.2, -0.01, -3.6] }));
  return merge(parts);
}

/** 会社の ビル（白い 正面に 窓の 列。7階の 上まで）。 */
function buildingGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const x0 = -10;
  const x1 = 2.6;
  const w = x1 - x0;
  const cx = (x0 + x1) / 2;
  parts.push(box(w, 24, 6, "#f3efe6", { pos: [cx, 12, FRONT_Z - 3] }));
  // 1階の ひさし
  parts.push(box(w, 0.18, 1.0, "#c8bfae", { pos: [cx, 2.9, FRONT_Z + 0.4] }));
  // 窓（2階から 上）
  for (let f = 1; f < 8; f += 1)
    for (let x = x0 + 0.8; x < x1 - 0.6; x += 1.6)
      parts.push(box(1.1, 1.6, 0.05, "#a9d6ee", { pos: [x + 0.4, 3.3 * f + 1.6, FRONT_Z + 0.02] }));
  // 1階の 柱
  for (const x of [x0 + 0.3, DOOR_X - 1.3, DOOR_X + 1.3, x1 - 0.3])
    parts.push(box(0.4, 2.8, 0.3, "#d8d1c4", { pos: [x, 1.4, FRONT_Z + 0.12] }));
  return merge(parts);
}

/** 公園の 入口の 門柱と 低い さく。 */
function parkGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // 前の さく（入口は あける）
  for (const [a, b] of [
    [PARK.x0, GATE_X - 0.8],
    [GATE_X + 0.8, PARK.x1],
  ] as const) {
    parts.push(box(b - a, 0.06, 0.06, "#7f9c84", { pos: [(a + b) / 2, 0.55, PARK.z1] }));
    parts.push(box(b - a, 0.06, 0.06, "#7f9c84", { pos: [(a + b) / 2, 0.25, PARK.z1] }));
    for (let x = a + 0.1; x < b; x += 1.0)
      parts.push(box(0.08, 0.65, 0.08, "#6b8a71", { pos: [x, 0.32, PARK.z1] }));
  }
  // 横と おくの さく
  for (const x of [PARK.x0, PARK.x1])
    parts.push(
      box(0.06, 0.06, PARK.z1 - PARK.z0, "#7f9c84", { pos: [x, 0.55, (PARK.z0 + PARK.z1) / 2] }),
    );
  parts.push(
    box(PARK.x1 - PARK.x0, 0.06, 0.06, "#7f9c84", {
      pos: [(PARK.x0 + PARK.x1) / 2, 0.55, PARK.z0],
    }),
  );
  // 門柱（石）
  for (const x of [GATE_X - 0.85, GATE_X + 0.85])
    parts.push(block(0.35, 1.1, 0.35, "#cfc8bb", { pos: [x, 0, PARK.z1] }));
  return merge(parts);
}

/** 通りの 向かい: 小学校の 校舎と 門・高い ビル。 */
function acrossGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const z = CURB_Z + 10.5;
  // 小学校（3階。うすい クリーム色。まん中に 時計の 台）
  parts.push(box(12, 9, 5, "#fbf3df", { pos: [5.5, 4.5, z + 2.5] }));
  for (let f = 0; f < 3; f += 1)
    for (let x = 0.3; x < 11; x += 1.5)
      parts.push(box(1.0, 1.3, 0.05, "#a9d6ee", { pos: [x, 1.4 + f * 2.8, z - 0.02] }));
  parts.push(box(1.6, 1.6, 0.3, "#e6d7b8", { pos: [5.5, 9.6, z] }));
  parts.push(cyl(0.6, 0.06, "#ffffff", { pos: [5.5, 9.6, z - 0.18], rot: [Math.PI / 2, 0, 0] }));
  // 学校の 門と へい
  parts.push(box(12, 1.3, 0.2, "#d9d0bd", { pos: [5.5, 0.65, z - 2.2] }));
  // 高い ビル（津波避難ビル。左の 向かい）
  parts.push(box(6, 18, 5, "#e7ecf2", { pos: [-6.5, 9, z + 2.5] }));
  for (let f = 1; f < 6; f += 1)
    for (let x = -9; x < -4; x += 1.5)
      parts.push(box(1.0, 1.8, 0.05, "#9cc9e2", { pos: [x + 0.5, f * 3, z - 0.02] }));
  return merge(parts);
}

/** ビルの 入口の 上の 名前の 板。 */
function BuildingSign() {
  const name = t("bosai.biru");
  return (
    <CanvasPanel
      width={2.0}
      height={0.34}
      position={[DOOR_X, 3.25, FRONT_Z + 0.08]}
      fontText={name}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#3d4a5c";
        ctx.fillRect(0, 0, w, h);
        drawRuby(ctx, name, w / 2, h * 0.72, { size: h * 0.48, color: WHITE, align: "center" });
      }}
    />
  );
}

/** 避難場所・避難所の 案内板（左に 地図、右に 4つの 図記号と 名前）。 */
function AnnaiBoard() {
  const title = t("bosai.annai.title");
  const here = t("bosai.annai.here");
  const koen = t("bosai.koen");
  const school = t("bosai.school");
  const koiki = t("bosai.annai.koikiEx").split("（")[0]!;
  const all = [title, here, koen, school, ...ROWS.flatMap((r) => [t(r.name), t(r.ex)])].join("");
  const legs = useMemo(
    () =>
      merge([
        box(0.08, BOARD.y, 0.08, "#8a8f99", {
          pos: [BOARD.x - BOARD.w / 2 + 0.15, BOARD.y / 2, BOARD.z - 0.06],
        }),
        box(0.08, BOARD.y, 0.08, "#8a8f99", {
          pos: [BOARD.x + BOARD.w / 2 - 0.15, BOARD.y / 2, BOARD.z - 0.06],
        }),
        box(BOARD.w + 0.08, BOARD.h + 0.08, 0.05, "#5d6b62", {
          pos: [BOARD.x, BOARD.y, BOARD.z - 0.03],
        }),
      ]),
    [],
  );
  useEffect(() => () => legs.dispose(), [legs]);
  return (
    <>
      <mesh geometry={legs} material={FLAT} raycast={() => null} />
      <CanvasPanel
        width={BOARD.w}
        height={BOARD.h}
        ppm={560}
        position={[BOARD.x, BOARD.y, BOARD.z]}
        fontText={all}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#fffdf6";
          ctx.fillRect(0, 0, w, h);
          // 題（緑の 帯に 白い 字）
          ctx.fillStyle = SIGN_GREEN;
          ctx.fillRect(0, 0, w, h * 0.15);
          drawRuby(ctx, title, w / 2, h * 0.125, { size: h * 0.06, color: WHITE, align: "center" });
          // 左: 地図（道・公園・学校・現在地）
          const mx = w * 0.03;
          const my = h * 0.19;
          const mw = w * 0.34;
          const mh = h * 0.77;
          ctx.fillStyle = "#eef1ea";
          ctx.fillRect(mx, my, mw, mh);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(mx, my + mh * 0.55, mw, mh * 0.09); // 前の 道
          ctx.fillRect(mx + mw * 0.08, my, mw * 0.07, mh); // 横の 道
          ctx.fillStyle = "#bfe3b0";
          ctx.fillRect(mx + mw * 0.5, my + mh * 0.18, mw * 0.42, mh * 0.34); // ひかり公園
          ctx.fillStyle = "#f6e7c2";
          ctx.fillRect(mx + mw * 0.45, my + mh * 0.7, mw * 0.45, mh * 0.24); // 小学校
          ctx.fillStyle = "#d9dde6";
          ctx.fillRect(mx + mw * 0.2, my + mh * 0.18, mw * 0.26, mh * 0.34); // 会社の ビル
          ctx.fillRect(mx + mw * 0.2, my + mh * 0.7, mw * 0.2, mh * 0.24); // 津波避難ビル
          drawRuby(ctx, koen, mx + mw * 0.71, my + mh * 0.38, {
            size: h * 0.032,
            color: INK,
            align: "center",
          });
          drawRuby(ctx, school, mx + mw * 0.67, my + mh * 0.85, {
            size: h * 0.032,
            color: INK,
            align: "center",
          });
          // 小さい 図記号（地図の 上）
          drawHinanBasho(ctx, mx + mw * 0.56, my + mh * 0.2, h * 0.06);
          drawHinanjo(ctx, mx + mw * 0.47, my + mh * 0.72, h * 0.06);
          drawTsunamiBldg(ctx, mx + mw * 0.22, my + mh * 0.72, h * 0.06);
          // 現在地（赤い 点）
          ctx.fillStyle = "#d8343f";
          ctx.beginPath();
          ctx.arc(mx + mw * 0.47, my + mh * 0.6, h * 0.018, 0, Math.PI * 2);
          ctx.fill();
          drawRuby(ctx, here, mx + mw * 0.47, my + mh * 0.53, {
            size: h * 0.028,
            color: "#b0222d",
            align: "center",
          });
          // 地図の 外の 広域避難場所（靱公園）への 矢印
          ctx.fillStyle = SIGN_GREEN;
          ctx.beginPath();
          ctx.moveTo(mx + mw * 0.98, my + mh * 0.05);
          ctx.lineTo(mx + mw * 0.86, my + mh * 0.02);
          ctx.lineTo(mx + mw * 0.9, my + mh * 0.11);
          ctx.closePath();
          ctx.fill();
          drawRuby(ctx, koiki, mx + mw * 0.82, my + mh * 0.12, {
            size: h * 0.026,
            color: SIGN_GREEN,
            align: "right",
          });
          // 右: 4つの 行
          const rx = w * 0.4;
          ROWS.forEach((r, i) => {
            const y0 = h * (ROW_TOP + ROW_H * i);
            ctx.fillStyle = i % 2 ? "#f6f1e4" : "#fffdf6";
            ctx.fillRect(rx, y0, w * 0.58, h * ROW_H);
            const s = h * ROW_H * 0.82;
            const ix = rx + w * 0.01;
            const iy = y0 + h * ROW_H * 0.09;
            if (r.icon === "basho") drawHinanBasho(ctx, ix, iy, s);
            else if (r.icon === "jo") drawHinanjo(ctx, ix, iy, s);
            else drawTsunamiBldg(ctx, ix, iy, s);
            drawRuby(ctx, t(r.name), ix + s + w * 0.02, y0 + h * ROW_H * 0.5, {
              size: h * 0.048,
              color: INK,
            });
            drawRuby(ctx, t(r.ex), ix + s + w * 0.02, y0 + h * ROW_H * 0.88, {
              size: h * 0.034,
              color: "#5d4a3e",
            });
          });
        }}
      />
    </>
  );
}

/** 公園の 入口の 看板（緑の 図記号・一時避難場所・公園の 名前・地震 ○／津波 ×）。 */
function ParkSign() {
  const sign = t("bosai.koenSign");
  const name = t("bosai.koen");
  const ok = t("bosai.ok");
  const ng = t("bosai.ng");
  const pole = useMemo(
    () => box(0.08, 2.1, 0.08, "#8a8f99", { pos: [GATE_X - 1.25, 1.05, PARK.z1 + 0.05] }),
    [],
  );
  useEffect(() => () => pole.dispose(), [pole]);
  return (
    <>
      <mesh geometry={pole} material={FLAT} raycast={() => null} />
      <CanvasPanel
        width={0.62}
        height={0.9}
        ppm={600}
        position={[GATE_X - 1.25, 1.75, PARK.z1 + 0.1]}
        fontText={sign + name + ok + ng}
        draw={(ctx, w, h) => {
          ctx.fillStyle = WHITE;
          ctx.fillRect(0, 0, w, h);
          drawHinanBasho(ctx, w * 0.2, h * 0.04, w * 0.6);
          ctx.fillStyle = SIGN_GREEN;
          ctx.fillRect(0, h * 0.48, w, h * 0.17);
          drawRuby(ctx, sign, w / 2, h * 0.61, { size: h * 0.075, color: WHITE, align: "center" });
          drawRuby(ctx, name, w / 2, h * 0.77, { size: h * 0.07, color: INK, align: "center" });
          // 使える 災害（○）と 使えない 災害（×）
          ctx.font = `800 ${h * 0.07}px ${FONT_FAMILY}`;
          ctx.textAlign = "left";
          const ow = drawRuby(ctx, ok, w * 0.08, h * 0.94, { size: h * 0.055, color: INK });
          ctx.fillStyle = "#1f8a4c";
          ctx.fillText("○", w * 0.1 + ow, h * 0.945);
          const nw = drawRuby(ctx, ng, w * 0.55, h * 0.94, { size: h * 0.055, color: INK });
          ctx.fillStyle = "#c0392b";
          ctx.fillText("×", w * 0.57 + nw, h * 0.945);
        }}
      />
    </>
  );
}

/** 通りの 向かいの 看板（小学校の 門の 災害時避難所・ビルの 津波避難ビル）。 */
function AcrossSigns() {
  const z = CURB_Z + 10.5 - 2.08;
  const school = t("bosai.schoolSign");
  const schoolName = t("bosai.school");
  const tsunami = t("bosai.tsunamiBldg");
  return (
    <>
      <CanvasPanel
        width={1.5}
        height={0.6}
        ppm={400}
        position={[3.2, 1.75, z]}
        fontText={school + schoolName}
        draw={(ctx, w, h) => {
          ctx.fillStyle = WHITE;
          ctx.fillRect(0, 0, w, h);
          drawHinanjo(ctx, h * 0.08, h * 0.08, h * 0.84);
          drawRuby(ctx, school, h + (w - h) / 2, h * 0.5, {
            size: h * 0.17,
            color: SIGN_GREEN,
            align: "center",
          });
          drawRuby(ctx, schoolName, h + (w - h) / 2, h * 0.85, {
            size: h * 0.15,
            color: INK,
            align: "center",
          });
        }}
      />
      <mesh position={[3.2, 0.7, z - 0.02]} raycast={() => null}>
        <boxGeometry args={[0.08, 1.4, 0.08]} />
        <meshStandardMaterial color="#8a8f99" />
      </mesh>
      <CanvasPanel
        width={1.6}
        height={0.55}
        ppm={400}
        position={[-6.5, 4.4, CURB_Z + 10.5 - 0.03]}
        fontText={tsunami}
        draw={(ctx, w, h) => {
          ctx.fillStyle = WHITE;
          ctx.fillRect(0, 0, w, h);
          drawTsunamiBldg(ctx, h * 0.08, h * 0.08, h * 0.84);
          drawRuby(ctx, tsunami, h + (w - h) / 2, h * 0.72, {
            size: h * 0.22,
            color: SIGN_GREEN,
            align: "center",
          });
        }}
      />
    </>
  );
}

/** 防災倉庫（公園の 中の 小さい 物置。横に「地震に そなえる」日本地図の はり紙）。 */
function Shed() {
  const label = t("bosai.soko");
  const geo = useMemo(
    () =>
      merge([
        block(1.8, 1.9, 1.3, "#e9eef2", { pos: [SHED[0], 0, SHED[2]] }),
        box(2.0, 0.08, 1.5, "#9aa6b2", { pos: [SHED[0], 1.94, SHED[2]], rot: [0.08, 0, 0] }),
        box(0.8, 1.5, 0.03, "#c9d2da", { pos: [SHED[0] - 0.4, 0.8, SHED[2] + 0.66] }),
      ]),
    [],
  );
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <>
      <mesh geometry={geo} material={FLAT} raycast={() => null} />
      <CanvasPanel
        width={1.0}
        height={0.24}
        position={[SHED[0], 1.7, SHED[2] + 0.67]}
        fontText={label}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#c0552f";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, label, w / 2, h * 0.84, { size: h * 0.48, color: WHITE, align: "center" });
        }}
      />
      {/* 日本の 地図（プレートの 境目の 線）。字は 無い */}
      <CanvasPanel
        width={0.5}
        height={0.6}
        ppm={400}
        position={[SHED[0] + 0.55, 1.15, SHED[2] + 0.67]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#dff1fb";
          ctx.fillRect(0, 0, w, h);
          // 日本の 形（ざっくり）
          ctx.fillStyle = "#7fbf7a";
          ctx.beginPath();
          const pts: [number, number][] = [
            [0.78, 0.06],
            [0.88, 0.12],
            [0.8, 0.22],
            [0.72, 0.24],
            [0.7, 0.34],
            [0.64, 0.46],
            [0.56, 0.58],
            [0.44, 0.66],
            [0.3, 0.7],
            [0.2, 0.78],
            [0.14, 0.86],
            [0.22, 0.88],
            [0.34, 0.8],
            [0.48, 0.72],
            [0.62, 0.62],
            [0.72, 0.48],
            [0.78, 0.34],
            [0.86, 0.26],
          ];
          pts.forEach(([px, py], i) =>
            i ? ctx.lineTo(px * w, py * h) : ctx.moveTo(px * w, py * h),
          );
          ctx.closePath();
          ctx.fill();
          // プレートの 境目（赤い 点線）
          ctx.strokeStyle = "#d8343f";
          ctx.lineWidth = w * 0.02;
          ctx.setLineDash([w * 0.04, w * 0.03]);
          ctx.beginPath();
          ctx.moveTo(w * 0.98, h * 0.1);
          ctx.lineTo(w * 0.9, h * 0.45);
          ctx.lineTo(w * 0.62, h * 0.78);
          ctx.lineTo(w * 0.3, h * 0.96);
          ctx.moveTo(w * 0.55, h * 0.02);
          ctx.lineTo(w * 0.6, h * 0.5);
          ctx.stroke();
          ctx.setLineDash([]);
        }}
      />
    </>
  );
}

/** 公園で 見る スマホ（うかぶ。安否確認の 通知。押すと 返事を 書く 画面）。 */
function FloatPhone({ screen, clickable }: { screen: BosaiState["phone"]; clickable: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.y = PHONE_POS[1] + Math.sin(clock.elapsedTime * 2) * 0.01;
  });
  return (
    <Interactable
      id="phone"
      marker={[PHONE_POS[0] + 0.2, PHONE_POS[1] + 0.3, PHONE_POS[2]]}
      disabled={!clickable}
    >
      <group ref={ref} position={PHONE_POS} rotation={[0, -0.2, 0]}>
        <mesh position={[0, 0, -0.012]}>
          <boxGeometry args={[0.27, 0.5, 0.02]} />
          <meshStandardMaterial color="#e9eef5" />
        </mesh>
        <PhoneScreenPanel screen={screen} width={0.24} height={0.45} />
        {screen === "anpi" && <SoundRings y={0} scale={1.8} />}
      </group>
    </Interactable>
  );
}
