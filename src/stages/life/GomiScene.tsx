import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { block, box, cyl, FLAT, merge } from "@/factory/kit";
import { JpMany, JpProp } from "@/factory/jp-props";
import { ArtQuads, type ArtItem } from "@/factory/art";
import { Foliage, type TreeAt } from "@/factory/foliage";
import { SunRays, type Ray } from "@/factory/atmosphere";
import { Prop, SkyDome } from "@/factory/props";
import { leafShade } from "@/factory/leaf-shade";
import { pool, type PaintFloor } from "@/stages/travel-art/drawing";
import { TownBackdrop } from "@/factory/town-backdrop";
import { drawRuby } from "@/factory/text-canvas";
import { DEFAULT_AVATAR, useSettings, type AvatarConfig } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { onFx } from "@/stages/events";
import {
  BAG_MAT,
  BAG_SPOTS,
  bagGeometry,
  BIN_D,
  BIN_H,
  BIN_W,
  BIN_Z,
  binGeometry,
  BINS,
  type BinId,
  BOARD_H,
  BOARD_POS,
  BOARD_W,
  crowGeometry,
  DAI_D,
  DAI_POS,
  DAI_W,
  DAI_Y,
  daiGeometry,
  ENTRANCE_X,
  entranceGeometry,
  FRONT_Z,
  GATE_X,
  gateGeometry,
  GOMI_BLOCKS,
  groundGeometry,
  itemGeometry,
  KANRININ_POS,
  koshiGeometry,
  mailboxGeometry,
  PLAZA_EXTENT,
  plazaPaint,
  OKIBA,
  okibaGeometry,
  PLAZA,
  ROAD_Z,
  ROOF_Y,
  SIGN_Y,
} from "@/stages/life/gomi-parts";
import { ApartmentFront } from "@/stages/life/apartment-front";
import {
  applyGomiFx,
  GOMI_DONE_AT,
  initialGomi,
  ITEM_BIN,
  ITEMS,
  type GomiState,
  type ItemId,
  type ItemPlace,
} from "@/stages/life/gomi-state";
import { usePlay } from "@/stages/play-store";
import { Chibi } from "@/three/Chibi";
import { Interactable } from "@/three/Interactable";
import { player } from "@/three/player";
import { WhySpot } from "@/three/WhySpot";
import { WordSpot } from "@/three/WordSpot";
import { Surface } from "@/stages/travel-art/surfaces";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Shot, V3 } from "@/three/layout";

/**
 * マンションの ごみ置き場（ごみの 曜日と 分別）。docs/design/08_ランチと飲み会.md §5-4。
 * 作り物の「コーポさくら」（区役所の ステージで 住民票に 書いた 建物）の 1階の 前。朝 7時40分。形は gomi-parts.ts。
 * 進むのに 要る 字（掲示板の ごみの 表・この マンションの 決まり・かごの 札・スマホの 曜日）は 3D の 中に 書く（必ず守るルール10）。
 *
 * 台本との 約束:
 *   地点: start（入口の 前）・okiba（ごみ置き場の 前）・dai（分別の 台の 前）
 *   アップ: keijiban・keijiban-low・phone・kanrinin・bag・dai・kago・split・crow
 *   押せる 物: keijiban・bag-futsu/pura/koshi・okiba・kanrinin・dai・item-<物>・bin-futsu/pura/shigen/koshi・net・gate
 *   演出（fx）: phone・phone-off・hold-bag・bag-down・open-bag・hold-<物>・split-pet・drop-<物>・pocket-denchi・put-bag・net・crow・done
 */

/** 管理人さん（名前の 無い 人）。緑の 上着と ぼうし。 */
const KANRININ: AvatarConfig = {
  ...DEFAULT_AVATAR,
  outfit: "casual",
  casualStyle: "jacket",
  figure: "m",
  hair: "#a3a3a3",
  hairStyle: "buzz",
  height: 160,
  eyes: "smile",
  coat: "#5e9a74",
  pants: "#6b6152",
  hat: "cap",
  hatColor: "#3f7656",
  bag: false,
  eyebrow: "thick",
  beard: "mustache",
  cheek: "oval",
  wrinkle: true,
  neckwear: "whistle",
  neckColor: "#e2c98f",
  shoeType: "boots",
  shoes: "#6b5138",
  bagStyle: "none",
} as AvatarConfig;

/** 立つ 所。 */
const START: V3 = [-1.45, 0, 0.35];
const OKIBA_STAND: V3 = [3.15, 0, 2.05];
const DAI_STAND: V3 = [DAI_POS[0], 0, DAI_POS[2] + 0.85];
/** 物を 持った ときの 場所（台の 上・ごみ置き場の 方）。 */
const HOLD: V3 = [DAI_POS[0], 1.28, DAI_POS[2] - 0.5];
/** ごみ置き場の 前に 置いた 袋。 */
const BAG_DOWN: V3 = [2.85, 0, 2.2];
/** スマホ（入口の 前に うかぶ。カメラに 向ける）。 */
const PHONE_POS: V3 = [-1.15, 1.45, -0.55];
/** カラスが とまる 所（ごみ置き場の 屋根の 前の はし）。 */
const CROW_POS: V3 = [3.35, ROOF_Y + 0.06, OKIBA.z1 + 0.05];

/** 台の 上の 物の 位置（台の まん中から 横）。 */
const TABLE_X: Partial<Record<ItemId, number>> = {
  pet: -0.68,
  bento: -0.42,
  can: -0.17,
  bin: 0.05,
  pack: 0.3,
  nama: 0.53,
  denchi: 0.73,
};
/** 分けた ペットボトルを ならべる 所（HOLD から）。 */
const ASIDE: Partial<Record<ItemId, V3>> = {
  cap: [-0.42, 0.1, 0.08],
  label: [0.42, 0.06, 0.08],
  bottle: [0, -0.1, 0],
};

/** 札の アップ（札を 画面の 右 3分の1 に 出す。選ぶ 問題の 窓に かくれない）。銀行と 同じ 考え方。 */
function sideShot(tag: V3, n: [number, number], d: number, up: number, angle: number): Shot {
  const side = d * Math.tan(angle);
  const rx = n[1];
  const rz = -n[0];
  const pos: V3 = [tag[0] + n[0] * d, tag[1] + up, tag[2] + n[1] * d];
  const flat = Math.hypot(d, side);
  const lookY = pos[1] - flat * (up / d);
  return { pos, look: [tag[0] - rx * side, lookY, tag[2] - rz * side], fov: 50 };
}

const INK = "#3b2c23";
const WHITE = "#ffffff";

function itemTarget(id: ItemId, place: ItemPlace, i: number): V3 {
  if (place === "table") return [DAI_POS[0] + (TABLE_X[id] ?? 0), DAI_Y, DAI_POS[2]];
  if (place === "held") return HOLD;
  if (place === "aside") {
    const a = ASIDE[id] ?? [0, 0, 0];
    return [HOLD[0] + a[0], HOLD[1] + a[1], HOLD[2] + a[2]];
  }
  if (place === "hidden") return [DAI_POS[0], DAI_Y - 0.3, DAI_POS[2]];
  const bin = BINS.find((b) => b.id === place)!;
  // かごの 中に 少しずつ ずらして 入れる（普通ごみは 地面の マット）
  const jx = ((i % 3) - 1) * 0.18;
  const jz = (Math.floor(i / 3) % 2) * 0.16 - 0.08;
  return [bin.x + jx, place === "futsu" ? 0.03 : 0.12, BIN_Z + jz];
}

/** 戸の おくに 見える 玄関ホールの 絵。 */
const HALL_ART: ArtItem[] = [
  {
    at: [ENTRANCE_X, 1.13, FRONT_Z + 0.018],
    size: [1.84, 2.26],
    cell: 0,
    crop: [0.12, 0.02, 0.9, 0.98],
  },
];

/** 左の 木の あいだから さす 光（掲示板・入口には かからない 所）。 */
const MORNING_RAYS: Ray[] = [
  { from: [-6.0, 5.4, 3.6], to: [-7.3, 0.1, 1.0], width: 0.8 },
  { from: [-4.4, 5.6, 4.2], to: [-5.9, 0.1, 1.9], width: 0.6 },
  { from: [8.2, 5.4, 4.6], to: [6.9, 0.1, 2.4], width: 0.8 },
];

/** 朝の 広場: 左右の 木の かげと 木もれ日・入口へ のびる 日だまり。 */
const morningPlaza: PaintFloor = (ctx) => {
  plazaPaint(ctx);
  // 左の 新緑の 木と、画面の 手前の 並木
  leafShade(ctx, -6.0, 0.2, 2.1, 5);
  leafShade(ctx, -4.1, 2.2, 2.2, 9);
  leafShade(ctx, -0.9, 4.6, 2.0, 12);
  leafShade(ctx, 3.1, 3.3, 1.7, 14);
  leafShade(ctx, 6.3, 4.4, 2.1, 21);
  // 入口へ のびる 日だまり
  pool(ctx, 0.3, 0.9, 3.4, 1.9, "#fff1c8b0");
};

/** 庭の 緑: 左の へいの 花だん・自転車置き場の うしろの 木・へいの むこうの 木・道の きわの 植えこみ・向かいの 並木。 */
const GREEN: TreeAt[] = [
  ...[-0.4, 0.9, 2.2, 3.5].map((z, i): TreeAt => ({
    kind: "shrub",
    p: [-7.75, 0, z],
    size: [0.55, 0.62 + (i % 2) * 0.12, 1.25],
    bloom: ["#ffb8cc", "#fff3c4"][i % 2],
  })),
  // 自転車置き場の うしろと、右の へいの 向こうの 花の 植えこみ
  { kind: "shrub", p: [-6.75, 0, -3.1], size: [1.5, 0.85, 0.7], bloom: "#ffb8cc", far: true },
  { kind: "shrub", p: [-7.2, 0, -4.6], size: [1.7, 0.9, 0.8], bloom: "#fff3c4", far: true },
  { kind: "shrub", p: [7.75, 0.75, 1.9], size: [0.7, 0.95, 2.6], bloom: "#fff3c4", far: true },
  { kind: "round", p: [-7.15, 0, -3.6], s: 0.76, r: 0.4, far: true },
  { kind: "sakura", p: [-10.2, 0, 2.6], s: 1.0, r: 0.6 },
  { kind: "round", p: [10.4, 0, 3.2], s: 0.95, r: 2 },
  { kind: "shrub", p: [3.1, 0.1, ROAD_Z - 0.8], size: [1.5, 0.55, 0.5], bloom: "#ffb8cc" },
  { kind: "shrub", p: [4.9, 0.1, ROAD_Z - 0.8], size: [1.7, 0.62, 0.5] },
  { kind: "round", p: [-3, 0, ROAD_Z + 6.4], far: true },
  { kind: "sakura", p: [4, 0, ROAD_Z + 6.4], far: true, r: 1 },
];

export function GomiScene() {
  const boardFace: V3 = [BOARD_POS[0], BOARD_POS[1] + 0.15, BOARD_POS[2]];
  const boardLow: V3 = [BOARD_POS[0], BOARD_POS[1] - 0.38, BOARD_POS[2]];
  const binsMid = (BINS[0]!.x + BINS[3]!.x) / 2;
  useSceneLayout({
    anchors: {
      start: { pos: START, yaw: Math.PI },
      okiba: {
        pos: OKIBA_STAND,
        yaw: Math.atan2(KANRININ_POS[0] - OKIBA_STAND[0], KANRININ_POS[2] - OKIBA_STAND[2]),
      },
      dai: { pos: DAI_STAND, yaw: Math.PI },
    },
    walk: [PLAZA],
    blocks: GOMI_BLOCKS,
    shots: {
      // 掲示板（選ぶ 問題の 間も 見えるように 画面の 右に 出す）
      keijiban: sideShot(boardFace, [0, 1], 1.75, 0.05, 0.5),
      "keijiban-low": sideShot(boardLow, [0, 1], 1.4, 0.15, 0.5),
      phone: sideShot(PHONE_POS, [0, 1], 0.9, 0.05, 0.5),
      kanrinin: {
        // 自分の 頭に かくれない ように、横から 見る
        pos: [KANRININ_POS[0] + 2.35, 1.6, KANRININ_POS[2] + 0.5],
        look: [KANRININ_POS[0] + 0.35, 1.0, KANRININ_POS[2] + 0.25],
        fov: 48,
      },
      bag: {
        pos: [BAG_DOWN[0] + 0.6, 1.1, BAG_DOWN[2] + 1.3],
        look: [BAG_DOWN[0], 0.35, BAG_DOWN[2]],
        fov: 46,
      },
      dai: {
        pos: [DAI_POS[0], 1.9, DAI_POS[2] + 1.6],
        look: [DAI_POS[0], DAI_Y, DAI_POS[2] - 0.2],
        fov: 48,
      },
      kago: {
        pos: [binsMid, 2.0, 2.6],
        look: [binsMid, 1.0, BIN_Z],
        fov: 52,
      },
      split: {
        pos: [HOLD[0], HOLD[1] + 0.35, HOLD[2] + 2.0],
        look: [HOLD[0], HOLD[1] - 0.05, HOLD[2]],
        fov: 40,
      },
      crow: {
        pos: [CROW_POS[0] + 1.3, 1.9, CROW_POS[2] + 3.4],
        look: [CROW_POS[0], CROW_POS[1] - 0.6, CROW_POS[2]],
        fov: 48,
      },
    },
    camera: { mode: "follow", distance: 4.0, height: 2.7 },
    bounds: { minX: -9, maxX: 9, minZ: FRONT_Z + 0.4, maxZ: 14, maxY: 8 },
    showPlayer: true,
  });

  const line = usePlay((s) => s.line);
  const [st, setSt] = useState<GomiState>(() =>
    (GOMI_DONE_AT[usePlay.getState().sectionId] ?? []).reduce(applyGomiFx, initialGomi()),
  );
  useEffect(() => onFx((id) => setSt((s) => applyGomiFx(s, id))), []);

  const waiting = usePlay((s) => s.waitingFor);
  const on = (id: string) => waiting === `click:${id}`;
  const bagsOn = Boolean(waiting?.startsWith("click:bag-"));
  // かごは、物を 入れる ときと、電池を どう するか 決める ときに 押せる（まちがいも 押せる）
  const binsOn =
    Boolean(waiting?.startsWith("click:bin-")) || (on("kanrinin") && st.items.denchi === "held");

  const ground = useMemo(() => groundGeometry(), []);
  const okiba = useMemo(() => okibaGeometry(), []);
  const dai = useMemo(() => daiGeometry(), []);
  const mailbox = useMemo(() => mailboxGeometry(), []);
  const entrance = useMemo(() => entranceGeometry(), []);
  const gate = useMemo(() => gateGeometry(), []);
  const bins = useMemo(() => BINS.map((b) => binGeometry(b.id, b.color)), []);
  const bagGeo = useMemo(() => bagGeometry(), []);
  const koshi = useMemo(() => koshiGeometry(), []);
  const glass = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#d6eefa",
        transparent: true,
        opacity: 0.35,
        roughness: 0.15,
        depthWrite: false,
      }),
    [],
  );
  useEffect(
    () => () => {
      for (const g of [ground, okiba, dai, mailbox, entrance, gate, bagGeo, koshi, ...bins])
        g.dispose();
      glass.dispose();
    },
    [ground, okiba, dai, mailbox, entrance, gate, bagGeo, koshi, bins, glass],
  );

  const low = useSettings((v) => v.quality) === "low";
  const signName = t("gomi.sign");
  const okibaName = t("gomi.okiba");

  return (
    <>
      {/* 朝: 右の 手前から さす 金色の 日。木の かげと 木もれ日は 広場の 絵（morningPlaza） */}
      <hemisphereLight args={["#dfeaff", "#f8dcba", 1.86]} />
      <directionalLight position={[7, 9, 8]} intensity={3.35} color="#ffe4b8" />
      <ambientLight intensity={0.52} color="#fbf2f8" />
      <SkyDome bottom="#fff2e2" sun="#ffe9bd" />
      <SunRays rays={MORNING_RAYS} strength={0.2} slats={3} color="#fff0c8" />
      <TownBackdrop
        center={[0, 0]}
        near={27}
        far={72}
        ground="#dcd8c8"
        landmark="tower"
        landmarkAt={236}
        seed={6}
      />
      <mesh geometry={ground} material={FLAT} raycast={() => null} />
      <Surface draw={morningPlaza} extent={PLAZA_EXTENT} y={0.012} surf="concrete" />
      <Foliage trees={GREEN} />
      <WalkSurface
        size={[PLAZA.maxX - PLAZA.minX + 2, PLAZA.maxZ - PLAZA.minZ + 2]}
        center={[0, (PLAZA.minZ + PLAZA.maxZ) / 2]}
      />

      {/* 建物（コーポさくら）と 入口 */}
      <ApartmentFront />
      <mesh geometry={entrance} material={FLAT} raycast={() => null} />
      {/* 戸の おくの 玄関ホール */}
      <ArtQuads name="doorway-rooms" items={HALL_ART} grid={[2, 1]} />
      <mesh position={[ENTRANCE_X, 1.12, FRONT_Z + 0.04]} material={glass} raycast={() => null}>
        <boxGeometry args={[1.8, 2.2, 0.02]} />
      </mesh>
      <CanvasPanel
        width={1.7}
        height={0.34}
        position={[ENTRANCE_X, 2.86, FRONT_Z + 1.12]}
        fontText={signName}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#7a5a44";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, signName, w / 2, h * 0.82, {
            size: h * 0.44,
            color: WHITE,
            align: "center",
          });
        }}
      />
      <mesh geometry={mailbox} material={FLAT} raycast={() => null} />

      {/* 掲示板（ごみの 曜日の 表と、この マンションの 決まり） */}
      <Interactable
        id="keijiban"
        approach={[BOARD_POS[0], FRONT_Z + 1.2]}
        marker={[BOARD_POS[0] + BOARD_W / 2 + 0.1, BOARD_POS[1] + BOARD_H / 2, BOARD_POS[2] + 0.1]}
        disabled={!on("keijiban")}
      >
        <mesh position={BOARD_POS}>
          <boxGeometry args={[BOARD_W, BOARD_H, 0.06]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <GomiBoard />
      <WordSpot
        word="yobi"
        position={[BOARD_POS[0], BOARD_POS[1] + BOARD_H * 0.36, BOARD_POS[2] + 0.04]}
        size={[0.7, 0.12]}
        marker={[
          BOARD_POS[0] - BOARD_W / 2 - 0.08,
          BOARD_POS[1] + BOARD_H * 0.38,
          BOARD_POS[2] + 0.08,
        ]}
      />

      {/* 部屋から 持って きた 袋（普通ごみ・プラスチック）と 古紙の たば */}
      <BagFutsu st={st} geo={bagGeo} clickable={bagsOn} />
      <Interactable
        id="bag-pura"
        marker={[BAG_SPOTS.pura[0], 0.85, BAG_SPOTS.pura[2]]}
        disabled={!bagsOn}
      >
        <group position={BAG_SPOTS.pura}>
          <mesh geometry={bagGeo} material={BAG_MAT} />
          <BagInside kind="pura" />
          <mesh position={[0, 0.3, 0]}>
            <boxGeometry args={[0.5, 0.65, 0.45]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      </Interactable>
      <Interactable
        id="bag-koshi"
        marker={[BAG_SPOTS.koshi[0], 0.6, BAG_SPOTS.koshi[2]]}
        disabled={!bagsOn}
      >
        <group position={BAG_SPOTS.koshi}>
          <mesh geometry={koshi} material={FLAT} />
          <mesh position={[0, 0.15, 0]}>
            <boxGeometry args={[0.5, 0.4, 0.4]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      </Interactable>

      {/* スマホ（今日の 曜日） */}
      {st.phone && <Phone />}

      {/* ごみ置き場 */}
      <mesh geometry={okiba} material={FLAT} raycast={() => null} />
      <CanvasPanel
        width={1.6}
        height={0.24}
        position={[(OKIBA.x0 + OKIBA.x1) / 2, ROOF_Y - 0.14, OKIBA.z1 + 0.3]}
        fontText={okibaName}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#3f7656";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, okibaName, w / 2, h * 0.84, {
            size: h * 0.5,
            color: WHITE,
            align: "center",
          });
        }}
      />
      <WordSpot
        word="gomi"
        position={[(OKIBA.x0 + OKIBA.x1) / 2, ROOF_Y - 0.14, OKIBA.z1 + 0.32]}
        size={[1.4, 0.22]}
        marker={[(OKIBA.x0 + OKIBA.x1) / 2 + 0.95, ROOF_Y - 0.1, OKIBA.z1 + 0.35]}
      />
      <Interactable
        id="okiba"
        approach={[OKIBA_STAND[0], OKIBA_STAND[2]]}
        marker={[(OKIBA.x0 + OKIBA.x1) / 2, ROOF_Y + 0.35, OKIBA.z1]}
        disabled={!on("okiba")}
      >
        <mesh position={[(OKIBA.x0 + OKIBA.x1) / 2, 1.2, (OKIBA.z0 + OKIBA.z1) / 2]}>
          <boxGeometry args={[OKIBA.x1 - OKIBA.x0, 2.4, OKIBA.z1 - OKIBA.z0]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      <OkibaNote />

      {/* かご と 札 */}
      {BINS.map((b, i) => (
        <group key={b.id}>
          <Interactable
            id={`bin-${b.id}`}
            marker={[b.x, b.id === "futsu" ? 0.7 : BIN_H + 0.35, BIN_Z + 0.2]}
            disabled={!binsOn && !(b.id === "futsu" && on("bin-futsu"))}
          >
            <group position={[b.x, 0, BIN_Z]}>
              <mesh geometry={bins[i]} material={FLAT} />
              <mesh position={[0, 0.45, 0.1]}>
                <boxGeometry args={[BIN_W, 0.9, BIN_D + 0.2]} />
                <meshBasicMaterial transparent opacity={0} depthWrite={false} />
              </mesh>
            </group>
          </Interactable>
          <BinSign id={b.id} x={b.x} bg={b.sign} />
        </group>
      ))}
      <WordSpot
        word="shigen"
        position={[BINS[2]!.x, SIGN_Y + 0.06, FRONT_Z + 0.1]}
        size={[0.8, 0.14]}
        marker={[BINS[2]!.x + 0.36, SIGN_Y + 0.28, FRONT_Z + 0.14]}
      />
      <WhySpot
        why="cap"
        position={[BINS[1]!.x, BIN_H + 0.05, BIN_Z + 0.1]}
        size={[0.6, 0.2, 0.5]}
        markerUp={0.3}
      />

      {/* ネット（たたんで ある → 袋に かける） */}
      <Net on={st.net} />
      <Interactable
        id="net"
        approach={[BINS[0]!.x + 0.2, 0.95]}
        marker={[BINS[0]!.x - 0.45, 0.6, BIN_Z + 0.35]}
        disabled={!on("net")}
      >
        <mesh position={[BINS[0]!.x - 0.42, 0.2, BIN_Z + 0.1]}>
          <boxGeometry args={[0.35, 0.4, 0.7]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      {st.net && <WhySpot why="asa" position={[BINS[0]!.x, 0.45, BIN_Z]} size={[0.8, 0.5, 0.7]} />}

      {/* 分別の 台 */}
      <mesh geometry={dai} material={FLAT} position={DAI_POS} raycast={() => null} />
      <DaiSign />
      <Interactable
        id="dai"
        approach={[DAI_STAND[0], DAI_STAND[2]]}
        marker={[DAI_POS[0], DAI_Y + 0.45, DAI_POS[2]]}
        disabled={!on("dai")}
      >
        <mesh position={[DAI_POS[0], DAI_Y / 2, DAI_POS[2]]}>
          <boxGeometry args={[DAI_W, DAI_Y + 0.1, DAI_D]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      {ITEMS.map((id) => (
        <Item
          key={id}
          id={id}
          place={st.items[id]}
          index={binIndex(st, id)}
          clickable={on(`item-${id}`)}
        />
      ))}

      {/* 管理人さん（ほうきを 持って いる） */}
      <Interactable
        id="kanrinin"
        approach={[KANRININ_POS[0] + 0.6, KANRININ_POS[2] + 0.55]}
        marker={[KANRININ_POS[0], 2.0, KANRININ_POS[2]]}
        disabled={!on("kanrinin")}
      >
        <group
          position={KANRININ_POS}
          rotation={[
            0,
            Math.atan2(OKIBA_STAND[0] - KANRININ_POS[0], OKIBA_STAND[2] - KANRININ_POS[2]),
            0,
          ]}
        >
          <Suspense fallback={null}>
            <Chibi
              config={KANRININ}
              motion={st.bye ? "wave" : line?.who === "kanrinin" ? "talking" : "idle"}
              expression="happy"
            />
          </Suspense>
          <Broom />
          <mesh position={[0, 0.8, 0]}>
            <boxGeometry args={[0.7, 1.6, 0.7]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </group>
      </Interactable>

      {/* カラス（田中さんの 話の とき） */}
      {st.crow && <Crow />}

      {/* 門（会社へ 行く） */}
      <mesh geometry={gate} material={FLAT} raycast={() => null} />
      <Interactable
        id="gate"
        approach={[GATE_X, ROAD_Z - 0.9]}
        marker={[GATE_X, 1.7, ROAD_Z - 0.35]}
        disabled={!on("gate")}
      >
        <mesh position={[GATE_X, 0.7, ROAD_Z - 0.35]}>
          <boxGeometry args={[1.6, 1.4, 0.5]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>

      {/* まわり: 自転車置き場・植え込み・電柱と カーブミラー・自動販売機（画質「軽い」では 小物を 置かない） */}
      <Suspense fallback={null}>
        <JpProp url="town/vending-red" position={[-6.9, 0, 5.7]} rotationY={Math.PI / 2} />
        <JpProp
          url="town/pole"
          position={[7.6, 0, ROAD_Z + 0.4]}
          rotationY={Math.PI / 2}
          scale={0.82}
        />
        {!low && (
          <>
            <Prop url="street/bike-rack" position={[-6.5, 0, FRONT_Z + 0.6]} />
            <JpMany
              url="town/bicycle"
              at={[
                { p: [-6.9, 0, FRONT_Z + 0.95], r: 0.1, s: 0.8 },
                { p: [-6.15, 0, FRONT_Z + 0.95], r: -0.05, s: 0.8 },
              ]}
            />
            <Prop url="street/planter" position={[-0.9, 0, ROAD_Z - 0.85]} />
            <Prop url="street/planter" position={[1.4, 0, ROAD_Z - 0.85]} />
            <Prop url="street/mirror" position={[-8.2, 0, ROAD_Z + 0.4]} rotationY={0.6} />
          </>
        )}
      </Suspense>
      <Ready />
    </>
  );
}

/** かごの 中で 何番目か（入れた 物を 少しずつ ずらす）。 */
function binIndex(st: GomiState, id: ItemId): number {
  const place = st.items[id];
  if (!ITEM_BIN[id] || place !== ITEM_BIN[id]) return 0;
  return ITEMS.filter((k) => st.items[k] === place).indexOf(id);
}

/** 袋の 中に 見える 物（ふりがなの 要る 字は 無い）。 */
export function BagInside({ kind }: { kind: "futsu" | "pura" }) {
  const geo = useMemo(() => {
    if (kind === "pura")
      return merge([
        box(0.24, 0.03, 0.16, "#ffffff", { pos: [0, 0.12, 0.02], rot: [0.2, 0.3, 0] }),
        box(0.2, 0.03, 0.14, "#f7c6d0", { pos: [0.02, 0.22, -0.02], rot: [-0.3, -0.2, 0.2] }),
        box(0.18, 0.04, 0.12, "#bfe6f5", { pos: [-0.03, 0.32, 0.03], rot: [0.1, 0.8, -0.2] }),
      ]);
    // 普通ごみの 袋: 生ごみ（バナナの 皮）と、まちがって 入れた ペットボトル・缶
    return merge([
      cyl(0.04, 0.2, "#9fd8ef", { pos: [0.06, 0.24, 0.05], rot: [0, 0, 0.5] }),
      cyl(0.042, 0.05, "#5fb86a", { pos: [0.06, 0.24, 0.05], rot: [0, 0, 0.5] }),
      cyl(0.02, 0.03, "#f08a3c", { pos: [-0.02, 0.32, 0.05], rot: [0, 0, 0.5] }),
      cyl(0.03, 0.1, "#c8ccd4", { pos: [-0.09, 0.13, -0.02] }),
      box(0.16, 0.05, 0.05, "#f4d35e", { pos: [0.02, 0.1, -0.06], rot: [0, 0.4, 0.3] }),
      box(0.14, 0.1, 0.1, "#d9c3a5", { pos: [-0.05, 0.35, -0.05] }),
    ]);
  }, [kind]);
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={FLAT} raycast={() => null} />;
}

/** 普通ごみの 袋（持って 歩く・ごみ置き場の 前に 置く・台の 上で 開く・ネットの 下）。 */
function BagFutsu({
  st,
  geo,
  clickable,
}: {
  st: GomiState;
  geo: THREE.BufferGeometry;
  clickable: boolean;
}) {
  const ref = useRef<THREE.Group>(null);
  const bag = st.bag;
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    if (bag === "carry") {
      // 自分の 右の 少し 前（持って いる ように）
      const s = Math.sin(player.yaw);
      const c = Math.cos(player.yaw);
      g.position.set(player.pos.x + c * 0.32 + s * 0.15, 0.12, player.pos.z - s * 0.32 + c * 0.15);
      return;
    }
    const at: V3 =
      bag === "spot"
        ? BAG_SPOTS.futsu
        : bag === "down"
          ? BAG_DOWN
          : bag === "dai"
            ? [DAI_POS[0] - DAI_W / 2 - 0.35, 0, DAI_POS[2]]
            : [BINS[0]!.x, 0.02, BIN_Z];
    g.position.lerp(new THREE.Vector3(...at), 0.2);
  });
  const content = (
    <group ref={ref} position={BAG_SPOTS.futsu}>
      <mesh geometry={geo} material={BAG_MAT} />
      {bag !== "dai" && bag !== "okiba" && <BagInside kind="futsu" />}
      <mesh position={[0, 0.3, 0]}>
        <boxGeometry args={[0.5, 0.65, 0.45]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
    </group>
  );
  return (
    <Interactable
      id="bag-futsu"
      marker={[BAG_SPOTS.futsu[0], 0.85, BAG_SPOTS.futsu[2]]}
      disabled={!clickable}
    >
      {content}
    </Interactable>
  );
}

/** 1つの 物（場所が 変わると、ふわっと 動く。持って いる 間は ゆれる）。 */
function Item({
  id,
  place,
  index,
  clickable,
}: {
  id: ItemId;
  place: ItemPlace;
  index: number;
  clickable: boolean;
}) {
  const geo = useMemo(() => itemGeometry(id), [id]);
  useEffect(() => () => geo.dispose(), [geo]);
  const ref = useRef<THREE.Group>(null);
  const target = useMemo(
    () => new THREE.Vector3(...itemTarget(id, place, index)),
    [id, place, index],
  );
  const first = useRef(true);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    if (first.current) {
      g.position.copy(target);
      first.current = false;
    }
    g.position.lerp(target, 0.14);
    const held = place === "held";
    g.position.y += held ? Math.sin(clock.elapsedTime * 3) * 0.003 : 0;
    g.rotation.y = held ? clock.elapsedTime * 0.8 : 0;
    const s = held || place === "aside" ? 1.9 : 1.35;
    g.scale.setScalar(THREE.MathUtils.lerp(g.scale.x, s, 0.15));
    g.visible = place !== "hidden" || g.position.distanceTo(target) > 0.05;
  });
  const tableAt = itemTarget(id, "table", 0);
  return (
    <>
      <group ref={ref} visible={false}>
        <mesh geometry={geo} material={FLAT} raycast={() => null} />
      </group>
      {place === "table" && (
        <Interactable
          id={`item-${id}`}
          marker={[tableAt[0], DAI_Y + 0.35, tableAt[2]]}
          disabled={!clickable}
        >
          <mesh position={[tableAt[0], DAI_Y + 0.12, tableAt[2]]}>
            <boxGeometry args={[0.22, 0.26, 0.3]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        </Interactable>
      )}
    </>
  );
}

/** 掲示板。緑の 板に、白い 紙の「ごみの 曜日」の 表と「この マンションの 決まり」。 */
function GomiBoard() {
  const rows: { name: UiKey; ex: UiKey; day: UiKey; color: string }[] = [
    {
      name: "gomi.board.futsu",
      ex: "gomi.ex.futsu",
      day: "gomi.board.futsuDay",
      color: BINS[0]!.sign,
    },
    {
      name: "gomi.board.pura",
      ex: "gomi.ex.pura",
      day: "gomi.board.puraDay",
      color: BINS[1]!.sign,
    },
    {
      name: "gomi.board.shigen",
      ex: "gomi.ex.shigen",
      day: "gomi.board.shigenDay",
      color: BINS[2]!.sign,
    },
    {
      name: "gomi.board.koshi",
      ex: "gomi.ex.koshi",
      day: "gomi.board.koshiDay",
      color: BINS[3]!.sign,
    },
  ];
  const head = t("gomi.board.title");
  const kindL = t("gomi.board.kind");
  const dayL = t("gomi.board.day");
  const rule = t("gomi.board.rule");
  const rules = [t("gomi.board.rule1"), t("gomi.board.rule2"), t("gomi.board.rule3")];
  const all = [
    head,
    kindL,
    dayL,
    rule,
    ...rules,
    ...rows.flatMap((r) => [t(r.name), t(r.ex), t(r.day)]),
  ].join("");
  return (
    <CanvasPanel
      width={BOARD_W}
      height={BOARD_H}
      ppm={560}
      position={BOARD_POS}
      fontText={all}
      draw={(ctx, w, h) => {
        // 緑の 板と 木の わく
        ctx.fillStyle = "#8a6a4a";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#2f6b4f";
        ctx.fillRect(w * 0.02, h * 0.025, w * 0.96, h * 0.95);
        // 白い 紙
        const px = w * 0.06;
        const pw = w * 0.88;
        ctx.fillStyle = "#fffdf6";
        ctx.fillRect(px, h * 0.06, pw, h * 0.6);
        // 表の 題（こい 緑に 白い 字）
        ctx.fillStyle = "#2f6b4f";
        ctx.fillRect(px, h * 0.06, pw, h * 0.11);
        drawRuby(ctx, head, w / 2, h * 0.155, { size: h * 0.06, color: WHITE, align: "center" });
        // 見出しの 行
        drawRuby(ctx, kindL, px + pw * 0.04, h * 0.235, { size: h * 0.034, color: "#6e5648" });
        drawRuby(ctx, dayL, px + pw * 0.96, h * 0.235, {
          size: h * 0.034,
          color: "#6e5648",
          align: "right",
        });
        rows.forEach((r, i) => {
          const y0 = h * (0.25 + i * 0.1);
          ctx.fillStyle = i % 2 ? "#f6f1e4" : "#fffdf6";
          ctx.fillRect(px, y0, pw, h * 0.1);
          ctx.fillStyle = r.color;
          ctx.fillRect(px + pw * 0.015, y0 + h * 0.015, pw * 0.012, h * 0.07);
          const nw = drawRuby(ctx, t(r.name), px + pw * 0.04, y0 + h * 0.075, {
            size: h * 0.042,
            color: INK,
          });
          drawRuby(ctx, `（${t(r.ex)}）`, px + pw * 0.05 + nw, y0 + h * 0.075, {
            size: h * 0.029,
            color: "#6e5648",
          });
          drawRuby(ctx, t(r.day), px + pw * 0.96, y0 + h * 0.075, {
            size: h * 0.045,
            color: INK,
            align: "right",
          });
        });
        // この マンションの 決まり（黄色の 紙）
        ctx.fillStyle = "#fff4c9";
        ctx.fillRect(px, h * 0.69, pw, h * 0.27);
        ctx.fillStyle = "#c0552f";
        ctx.fillRect(px, h * 0.69, pw, h * 0.075);
        drawRuby(ctx, rule, w / 2, h * 0.75, { size: h * 0.042, color: WHITE, align: "center" });
        rules.forEach((r, i) =>
          drawRuby(ctx, r, px + pw * 0.05, h * (0.82 + i * 0.062), { size: h * 0.038, color: INK }),
        );
      }}
    />
  );
}

/** ごみ置き場の 横の 白い 札（かごの 物は 管理人が 出す。この マンションの 決まり）。 */
function OkibaNote() {
  const text = t("gomi.okibaNote");
  const rule = t("gomi.board.rule");
  return (
    <CanvasPanel
      width={0.9}
      height={0.32}
      position={[OKIBA.x0 + 0.08, 0.85, (OKIBA.z0 + OKIBA.z1) / 2 + 0.6]}
      rotation={[0, -Math.PI / 2, 0]}
      doubleSide
      fontText={text + rule}
      draw={(ctx, w, h) => {
        ctx.fillStyle = WHITE;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#c0552f";
        ctx.fillRect(0, 0, w, h * 0.36);
        drawRuby(ctx, rule, w / 2, h * 0.3, { size: h * 0.18, color: WHITE, align: "center" });
        drawRuby(ctx, text, w / 2, h * 0.82, { size: h * 0.14, color: INK, align: "center" });
      }}
    />
  );
}

/** かごの 上の 札（こい 色の 板に 白い 字。名前と、入れる 物の 例）。 */
function BinSign({ id, x, bg }: { id: BinId; x: number; bg: string }) {
  const name = t(`gomi.bin.${id}` as UiKey);
  const ex = t(`gomi.ex.${id}` as UiKey);
  return (
    <CanvasPanel
      width={0.84}
      height={0.36}
      ppm={520}
      position={[x, SIGN_Y, FRONT_Z + 0.08]}
      fontText={name + ex}
      draw={(ctx, w, h) => {
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = "rgba(255,255,255,0.7)";
        ctx.lineWidth = h * 0.03;
        ctx.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h - h * 0.1);
        drawRuby(ctx, name, w / 2, h * 0.55, { size: h * 0.25, color: WHITE, align: "center" });
        drawRuby(ctx, ex, w / 2, h * 0.86, { size: h * 0.14, color: WHITE, align: "center" });
      }}
    />
  );
}

/** 台の 前の 札「分別の 台」。 */
function DaiSign() {
  const text = t("gomi.dai");
  return (
    <>
      <CanvasPanel
        width={0.7}
        height={0.16}
        position={[DAI_POS[0], DAI_Y - 0.12, DAI_POS[2] + DAI_D / 2 + 0.02]}
        fontText={text}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#3f7656";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, text, w / 2, h * 0.85, { size: h * 0.46, color: WHITE, align: "center" });
        }}
      />
      <WordSpot
        word="bunbetsu"
        position={[DAI_POS[0], DAI_Y - 0.12, DAI_POS[2] + DAI_D / 2 + 0.04]}
        size={[0.7, 0.16]}
        marker={[DAI_POS[0] - 0.45, DAI_Y - 0.05, DAI_POS[2] + DAI_D / 2 + 0.05]}
      />
    </>
  );
}

/** スマホの 画面（ロック画面。こい 地に 白い 字。時こくと 曜日）。 */
function Phone() {
  const time = t("gomi.phone.time");
  const day = t("gomi.phone.day");
  const alarm = t("gomi.phone.alarm");
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (ref.current) ref.current.position.y = PHONE_POS[1] + Math.sin(clock.elapsedTime * 2) * 0.01;
  });
  return (
    <group ref={ref} position={PHONE_POS}>
      <mesh position={[0, 0, -0.012]} raycast={() => null}>
        <boxGeometry args={[0.27, 0.52, 0.02]} />
        <meshStandardMaterial color="#e9eef5" />
      </mesh>
      <CanvasPanel
        width={0.24}
        height={0.48}
        ppm={1400}
        emissive
        fontText={time + day + alarm}
        draw={(ctx, w, h) => {
          const g = ctx.createLinearGradient(0, 0, 0, h);
          g.addColorStop(0, "#36507a");
          g.addColorStop(1, "#5a4f86");
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = WHITE;
          ctx.font = `800 ${h * 0.17}px sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "alphabetic";
          ctx.fillText(time, w / 2, h * 0.36);
          drawRuby(ctx, day, w / 2, h * 0.52, { size: h * 0.075, color: WHITE, align: "center" });
          // 通知（自分で 入れた アラーム）
          ctx.fillStyle = "rgba(255,255,255,0.22)";
          ctx.fillRect(w * 0.08, h * 0.64, w * 0.84, h * 0.12);
          drawRuby(ctx, `⏰ ${alarm}`, w / 2, h * 0.73, {
            size: h * 0.045,
            color: WHITE,
            align: "center",
          });
        }}
      />
    </group>
  );
}

/** たたんだ ネット／袋に かけた ネット（緑の 網）。 */
export function Net({ on }: { on: boolean }) {
  const folded = useMemo(
    () =>
      merge([
        block(0.3, 0.32, 0.6, "#4fae6e", { pos: [0, 0, 0] }),
        box(0.31, 0.02, 0.61, "#3f8f59", { pos: [0, 0.12, 0] }),
        box(0.31, 0.02, 0.61, "#3f8f59", { pos: [0, 0.24, 0] }),
      ]),
    [],
  );
  const cover = useMemo(() => {
    const g = new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    g.scale(1, 0.85, 0.75);
    return g;
  }, []);
  const mat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#3fae68",
        wireframe: true,
        transparent: true,
        opacity: 0.9,
      }),
    [],
  );
  useEffect(
    () => () => {
      folded.dispose();
      cover.dispose();
      mat.dispose();
    },
    [folded, cover, mat],
  );
  return on ? (
    <mesh
      geometry={cover}
      material={mat}
      position={[BINS[0]!.x, 0.02, BIN_Z]}
      raycast={() => null}
    />
  ) : (
    <mesh
      geometry={folded}
      material={FLAT}
      position={[BINS[0]!.x - 0.42, 0.02, BIN_Z + 0.1]}
      raycast={() => null}
    />
  );
}

/** 管理人さんの ほうき。 */
function Broom() {
  const geo = useMemo(
    () =>
      merge([
        cyl(0.018, 1.25, "#c9a36b", { pos: [0.32, 0.62, 0.12], rot: [0, 0, -0.12] }),
        box(0.26, 0.14, 0.06, "#e8c66a", { pos: [0.39, 0.05, 0.12] }),
      ]),
    [],
  );
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={FLAT} raycast={() => null} />;
}

/** カラス（上から おりて きて、首を かしげる）。 */
function Crow() {
  const geo = useMemo(() => crowGeometry(), []);
  useEffect(() => () => geo.dispose(), [geo]);
  const ref = useRef<THREE.Group>(null);
  const t0 = useRef<number | null>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    if (t0.current === null) t0.current = clock.elapsedTime;
    const k = Math.min(1, (clock.elapsedTime - t0.current) / 1.2);
    const ease = 1 - (1 - k) ** 3;
    g.position.set(CROW_POS[0] + (1 - ease) * 1.5, CROW_POS[1] + (1 - ease) * 2.2, CROW_POS[2]);
    g.rotation.z = Math.sin(clock.elapsedTime * 2.2) * 0.12 * ease;
    g.rotation.y = 0.4 + Math.sin(clock.elapsedTime * 0.9) * 0.3;
  });
  return (
    <group ref={ref} position={CROW_POS} scale={1.3}>
      <mesh geometry={geo} material={FLAT} raycast={() => null} />
    </group>
  );
}
