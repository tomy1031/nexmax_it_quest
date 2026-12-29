import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { artGeometry, ArtQuads, type ArtItem } from "@/factory/art";
import { Halos, type Halo } from "@/factory/atmosphere";
import { Foliage, type TreeAt } from "@/factory/foliage";
import { block, box, cyl, FLAT, merge, paint, shade } from "@/factory/kit";
import { Prop, SkyDome, type Recolor } from "@/factory/props";
import type { SurfaceName } from "@/factory/surface-atlas";
import { AR_RUBY } from "@/factory/text-canvas";
import { playSfx } from "@/lib/audio";
import { DEFAULT_AVATAR, useSettings, type AvatarConfig } from "@/lib/store";
import type { AvatarLook } from "@/three/face-parts";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { Board } from "@/stages/life/InariScene";
import { fitRuby } from "@/stages/life/weekend-draw";
import { HitBox, InHands, TextPanel } from "@/stages/life/weekend-parts";
import { usePlay } from "@/stages/play-store";
import {
  bud,
  chochin,
  pool,
  random,
  softArt,
  STEAM,
  type PaintFloor,
  type Parts,
} from "@/stages/travel-art/drawing";
import { TravelSun } from "@/stages/travel-art/light";
import { Detail, Surface } from "@/stages/travel-art/surfaces";
import { Chibi } from "@/three/Chibi";
import { Crowd, Walkers } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WordSpot } from "@/three/WordSpot";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";

/**
 * 南京町（週末の 神戸。docs/design/13_週ごとの並び.md §16）。
 * 店の 名前を 読んで 肉まんを 買う → 山田さん（架空の 人）が ちがう 店に 入れ物を 置いて こまられる →
 * お願いの 看板を 読む → 入れ物を「買った 店」に もどす。3つの 店・店の 名前・看板の 文は 作り物
 * （「食べ物の 入れ物や はしは 買った 店に もどす」という お願いの 中身は 本物。docs/research/神戸.md）。
 *
 * 台本との 約束:
 *   地点: start  アップ: mise-minato・yamada・onegai
 *   押せる 物: mise-minato・mise-hana・mise-hoshi・onegai・hako-minato・hako-hana・hako-hoshi
 *   演出（fx）: buy（肉まんを 持つ）・tabeta（入れ物だけ のこる）・modosu（箱に 入れる）
 */

const WALK: Rect = { minX: -3.3, maxX: 3.3, minZ: -11.4, maxZ: 9.4 };

/** 3つの 店。side: 道の どちら側か（-1 = 左）。 */
const SHOPS = [
  { id: "minato", side: -1, z: -0.8, color: "#c33b30", wall: "#f3e2cf" },
  { id: "hana", side: 1, z: -0.8, color: "#a87408", wall: "#fbefc9" },
  { id: "hoshi", side: 1, z: -7.2, color: "#23589c", wall: "#dfe9f3" },
] as const;
const STALL_X = 4.3;
const ONEGAI: V3 = [-0.2, 1.4, -4.4];
/** 山田さん（ほし屋の 台に 入れ物を 置く）。 */
const YAMADA: V3 = [2.9, 0, -6.5];

const YAMADA_LOOK = {
  ...DEFAULT_AVATAR,
  outfit: "casual",
  casualStyle: "hoodie",
  figure: "m",
  hair: "#5e4030",
  hairStyle: "curly",
  height: 169,
  coat: "#7a8f4a",
  pants: "#4b5a78",
  bag: false,
  eyes: "softDroopy",
  eyebrow: "short",
  cheek: "oval",
  mouth: "tiny",
  bagStyle: "none",
} as AvatarConfig;

const clerk = (coat: string, figure: "m" | "f", own: Partial<AvatarLook>) =>
  ({
    ...DEFAULT_AVATAR,
    outfit: "casual",
    casualStyle: "apron",
    figure,
    hair: "#2e211b",
    height: figure === "m" ? 170 : 158,
    coat,
    coat2: "#fff6e8",
    pants: "#33363d",
    bag: false,
    bagStyle: "none",
    ...own,
  }) as AvatarConfig;
const CLERKS = {
  minato: clerk("#c33b30", "f", { hairStyle: "twinbun", eyes: "softCat", mouth: "open" }),
  hana: clerk("#c98f1c", "m", {
    hairStyle: "buzz",
    hair: "#8a8a86",
    eyes: "small",
    eyebrow: "thick",
    beard: "mustache",
    cheek: "oval",
    wrinkle: true,
  }),
  hoshi: clerk("#23589c", "f", { hairStyle: "highpony", eyes: "softRound", cheek: "freckles" }),
} as const;

export function NankinmachiScene() {
  useSceneLayout({
    anchors: { start: { pos: [0, 0, 8.4], yaw: Math.PI } },
    walk: [WALK],
    blocks: [
      {
        minX: ONEGAI[0] - 0.95,
        maxX: ONEGAI[0] + 0.95,
        minZ: ONEGAI[2] - 0.3,
        maxZ: ONEGAI[2] + 0.3,
      },
      { minX: YAMADA[0] - 0.3, maxX: 3.4, minZ: YAMADA[2] - 0.3, maxZ: YAMADA[2] + 0.3 },
      // 門の はしら
      { minX: -3.4, maxX: -2.7, minZ: 4.2, maxZ: 5.8 },
      { minX: 2.7, maxX: 3.4, minZ: 4.2, maxZ: 5.8 },
    ],
    shots: {
      "mise-minato": { pos: [-0.5, 1.75, 1.1], look: [-4.7, 1.5, -1.1], fov: 52 },
      yamada: { pos: [0.7, 1.75, -4.1], look: [3.9, 1.15, -7.1], fov: 48 },
      onegai: {
        pos: [ONEGAI[0], 1.5, ONEGAI[2] + 2.5],
        look: [ONEGAI[0], 1.12, ONEGAI[2]],
        fov: 46,
      },
      // 3つの 店の 箱が ぜんぶ 見える 所から（箱が ヒントの 札に かくれない ように 上から 見る）
      hako: { pos: [0, 3.2, 4.2], look: [0, 0, -0.4], fov: 66 },
    },
    camera: { mode: "follow", distance: 4.4, height: 1.9 },
    bounds: { minX: -3.7, maxX: 3.7, minZ: -13, maxZ: 13, maxY: 6 },
    showPlayer: true,
  });

  const waiting = usePlay((s) => s.waitingFor);
  const on = (id: string) => waiting === `click:${id}`;
  /** 手に 持って いる 物（肉まん → 食べた あとの 入れ物 → 無し）。 */
  const [hand, setHand] = useState<"none" | "bun" | "empty">("none");
  const [returned, setReturned] = useState(false);

  useEffect(
    () =>
      onFx((id) => {
        if (id === "buy") {
          playSfx("coin");
          setHand("bun");
        }
        if (id === "tabeta") setHand("empty");
        if (id === "modosu") {
          playSfx("ok");
          setHand("none");
          setReturned(true);
        }
      }),
    [],
  );

  const low = useSettings((s) => s.quality) === "low";
  const street = useMemo(() => streetGeometry(), []);
  const steam = useMemo(() => artGeometry(STEAM_ART, [4, 2]), []);
  const boxGeo = useMemo(() => boxGeometry(), []);
  const signGeo = useMemo(
    () =>
      merge([
        box(1.72, 1.42, 0.07, "#8f2a22", { pos: [0, 0, -0.045] }),
        ...[-0.7, 0.7].map((x) => box(0.09, 0.75, 0.09, "#8f2a22", { pos: [x, -1.03, -0.05] })),
        ...[-0.7, 0.7].map((x) => box(0.12, 0.06, 0.6, "#8f2a22", { pos: [x, -1.37, -0.05] })),
      ]),
    [],
  );
  const floor = useCallback<PaintFloor>((ctx) => paintFloor(ctx), []);

  return (
    <>
      {/* 夕方に 近い 金色の 日ざし。ちょうちんに 明かりが ともる */}
      <TravelSun
        at={[-5, 9, 9.5]}
        color="#ffdfb2"
        power={3.8}
        sky="#d6dcf8"
        ground="#f2d9b8"
        air={2.0}
      />
      <fog attach="fog" args={["#ffe3c4", 20, 92]} />
      <SkyDome
        top="#5aa9e6"
        mid="#b9dcf2"
        bottom="#ffe2b8"
        clouds={0.75}
        cloudColor="#fff3e0"
        sun="#ffdf9e"
      />
      <Halos at={GLOWS[low ? "low" : "normal"]} strength={0.7} />
      <mesh geometry={street} material={FLAT} raycast={() => null} />
      <Detail make={foods} />
      <Detail make={lanternRows} />
      <Foliage trees={GREEN} />
      <ArtQuads name="chinatown-shops" items={SHOP_ART} grid={[2, 2]} />
      <mesh geometry={steam} material={softArt(false, 0.7)} raycast={() => null} renderOrder={96} />
      <Surface draw={floor} extent={[-6, -14, 6, 13]} y={0.012} dark={0.4} />
      <WalkSurface size={[7.2, 24]} center={[0, -1]} />

      <Suspense fallback={null}>
        <Prop url="kobe/paifang" position={[0, 0, 5]} recolor={GATE_COLORS} />
        <ArtQuads name="paifang-paint" items={GATE_ART} tone="#e8e4dc" />
        {SHOPS.map((s) => (
          <Prop
            key={s.id}
            url="kobe/stall"
            position={[s.side * STALL_X, 0, s.z]}
            rotationY={(-s.side * Math.PI) / 2}
          />
        ))}
      </Suspense>
      <Board
        position={[0, 3.3, 5.62]}
        size={[2.1, 0.62]}
        text={t("kobe.sign.nankin")}
        bg="#1f4f3f"
        fg="#ffffff"
      />

      {SHOPS.map((s) => {
        const yaw = (-s.side * Math.PI) / 2;
        const x = s.side * (STALL_X + 1.02);
        const hx = s.side * 3.55;
        const hz = s.z + 1.75;
        return (
          <group key={s.id}>
            <Interactable
              id={`mise-${s.id}`}
              approach={[s.side * 2.4, s.z]}
              marker={[s.side * 3.5, 2.15, s.z]}
              disabled={!on("mise-minato")}
            >
              <HitBox position={[s.side * (STALL_X + 0.1), 1.7, s.z]} size={[1.9, 3.4, 2.5]} />
            </Interactable>
            <Board
              position={[x, 2.95, s.z]}
              rotationY={yaw}
              size={[2.3, 0.72]}
              text={t(`kobe.mise.${s.id}`)}
              bg={s.color}
              fg="#ffffff"
            />
            <Board
              position={[s.side * (STALL_X - 0.62), 0.55, s.z]}
              rotationY={yaw}
              size={[1.0, 0.34]}
              text={t("kobe.sign.nikuman")}
              bg="#ffffff"
              fg="#8f2a22"
            />
            <group position={[s.side * 3.75, 0, s.z - 1.5]} rotation={[0, yaw, 0]}>
              <Chibi config={CLERKS[s.id]} motion={on("mise-minato") ? "wave" : "idle"} />
            </group>

            {/* 入れ物を もどす 箱 */}
            <Interactable
              id={`hako-${s.id}`}
              approach={[s.side * 2.4, hz]}
              marker={[hx, 1.35, hz]}
              disabled={!on("hako-minato")}
            >
              <group position={[hx, 0, hz]} rotation={[0, yaw, 0]}>
                <mesh geometry={boxGeo} material={FLAT} />
                <HitBox position={[0, 0.5, 0]} size={[0.8, 1.05, 0.7]} />
                {s.id === "minato" && returned && (
                  <mesh
                    geometry={trayGeo}
                    material={FLAT}
                    position={[0, 0.84, 0]}
                    raycast={() => null}
                  />
                )}
              </group>
            </Interactable>
            <TextPanel
              position={[hx - s.side * 0.29, 0.43, hz]}
              rotationY={yaw}
              size={[0.72, 0.64]}
              title={t(`kobe.mise.${s.id}`)}
              titleH={0.52}
              head={s.color}
              lines={[{ text: t("kobe.sign.kaesu"), k: 4 }]}
              frame={s.color}
              post={false}
              center
            />
          </group>
        );
      })}
      <WordSpot
        word="iremono"
        position={[-3.55 + 0.32, 0.25, 0.95]}
        size={[0.6, 0.24]}
        rotationY={Math.PI / 2}
      />

      {/* お願いの 看板（道の まん中） */}
      <Interactable
        id="onegai"
        approach={[ONEGAI[0], ONEGAI[2] + 1.6]}
        marker={[ONEGAI[0], 2.4, ONEGAI[2]]}
        disabled={!on("onegai")}
      >
        <group position={ONEGAI}>
          <mesh geometry={signGeo} material={FLAT} />
          <CanvasPanel
            width={1.6}
            height={1.3}
            ppm={560}
            fontText={t("kobe.onegai.title") + t("kobe.onegai.1") + t("kobe.onegai.2")}
            draw={drawOnegai}
          />
        </group>
      </Interactable>

      {/* 山田さん（架空の 人。買った 店では ない 店に 入れ物を 置く） */}
      <group position={YAMADA} rotation={[0, Math.PI / 2 + 0.25, 0]}>
        <Chibi config={YAMADA_LOOK} motion="point" />
      </group>
      <mesh geometry={trayGeo} material={FLAT} position={[3.66, 1.0, -6.75]} raycast={() => null} />

      <InHands visible={hand !== "none"}>
        <mesh geometry={trayGeo} material={FLAT} raycast={() => null} />
        {hand === "bun" && (
          <mesh geometry={bunGeo} material={FLAT} position={[0, 0.03, 0]} raycast={() => null} />
        )}
      </InHands>

      <Crowd
        people={[
          { pos: [-2.7, 0, -8.6], yaw: 1.2, casual: true, holding: null },
          { pos: [-1.8, 0, -9.0], yaw: -1.4, casual: true, holding: "phone" },
        ]}
      />
      <Walkers
        people={[
          { from: [1.6, 9.0], to: [1.5, -1.6], speed: 0.8, at: 0.3, casual: true },
          { from: [-1.9, -11.0], to: [-1.9, -5.6], speed: 0.6, at: 0.2, casual: true },
        ]}
      />
      <Ready />
    </>
  );
}

/** お願いの 看板（入れ物と はしの 絵・矢印・店の 絵 ＋ 文 2行）。 */
function drawOnegai(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#fffdf6";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#a3322a";
  ctx.fillRect(0, 0, w, h * 0.21);
  fitRuby(ctx, t("kobe.onegai.title"), w / 2, h * 0.17, w * 0.8, {
    size: h * 0.105,
    color: "#ffffff",
    rubyColor: AR_RUBY,
    align: "center",
  });
  // 絵: 入れ物 と はし → 店
  const y = h * 0.42;
  ctx.fillStyle = "#e9d2a8";
  ctx.beginPath();
  ctx.moveTo(w * 0.12, y - h * 0.05);
  ctx.lineTo(w * 0.36, y - h * 0.05);
  ctx.lineTo(w * 0.32, y + h * 0.08);
  ctx.lineTo(w * 0.16, y + h * 0.08);
  ctx.fill();
  ctx.strokeStyle = "#8a5a3a";
  ctx.lineWidth = h * 0.014;
  for (const d of [0, 0.035]) {
    ctx.beginPath();
    ctx.moveTo(w * (0.2 + d), y + h * 0.02);
    ctx.lineTo(w * (0.35 + d), y - h * 0.14);
    ctx.stroke();
  }
  ctx.fillStyle = "#a3322a";
  ctx.fillRect(w * 0.44, y - h * 0.012, w * 0.1, h * 0.03);
  ctx.beginPath();
  ctx.moveTo(w * 0.54, y - h * 0.045);
  ctx.lineTo(w * 0.59, y);
  ctx.lineTo(w * 0.54, y + h * 0.05);
  ctx.fill();
  ctx.fillStyle = "#f3e2cf";
  ctx.fillRect(w * 0.66, y - h * 0.08, w * 0.2, h * 0.16);
  for (let i = 0; i < 6; i += 1) {
    ctx.fillStyle = i % 2 ? "#ffffff" : "#c33b30";
    ctx.fillRect(w * (0.64 + i * 0.04), y - h * 0.14, w * 0.04, h * 0.07);
  }
  ctx.fillStyle = "#8a5a3a";
  ctx.fillRect(w * 0.73, y - h * 0.03, w * 0.06, h * 0.11);
  for (const [i, k] of (["1", "2"] as const).entries())
    fitRuby(ctx, t(`kobe.onegai.${k}`), w / 2, h * (0.72 + i * 0.2), w * 0.92, {
      size: h * 0.088,
      color: "#2a2523",
      rubyColor: "#0a6bd6",
      align: "center",
    });
}

// ── 形 ─────────────────────────────

/** 紙の 入れ物。 */
const trayGeo = merge([
  box(0.26, 0.02, 0.2, "#e9d2a8", {}),
  ...[-1, 1].flatMap((s) => [
    box(0.02, 0.06, 0.2, "#dcc190", { pos: [s * 0.13, 0.03, 0], rot: [0, 0, -s * 0.3] }),
    box(0.26, 0.06, 0.02, "#dcc190", { pos: [0, 0.03, s * 0.1], rot: [s * 0.3, 0, 0] }),
  ]),
]);
const bunGeo = merge([
  bud(0, 0.05, 0, 0.1, 0.075, 0.1, "#fffaf0"),
  bud(0, 0.115, 0, 0.03, 0.025, 0.03, "#f1e4cd"),
]);

/** 入れ物を もどす 箱（前が +z）。 */
function boxGeometry(): THREE.BufferGeometry {
  return merge([
    block(0.72, 0.78, 0.5, "#efe7da", {}),
    box(0.78, 0.05, 0.56, "#8b7a68", { pos: [0, 0.8, 0] }),
    box(0.54, 0.02, 0.34, "#3a332d", { pos: [0, 0.832, 0] }),
  ]);
}

/** 店の 建物: 道の どちら側・z・はば・高さ・かべの 色・帯の 色・かべの 模様。 */
const FACADES: readonly [number, number, number, number, string, string, SurfaceName][] = [
  [-1, -0.8, 6.2, 8.2, "#ffe9cc", "#c33b30", "stucco"],
  [1, -0.8, 6.2, 10.0, "#d98c62", "#b8860f", "brick"],
  [1, -7.2, 6.2, 8.2, "#d8ecf0", "#2f6fae", "tile"],
  [-1, -7.2, 6.2, 9.4, "#cc7a5c", "#a3322a", "brick"],
  [-1, 6.4, 7.8, 7.6, "#d5e8dc", "#2f7f6a", "tile"],
  [1, 6.4, 7.8, 8.6, "#ffe2c4", "#a3322a", "stucco"],
];
/** 道の おくと、駅の 方の つき当たりの 店: x・はば・高さ・かべの 色・帯の 色・かべの 模様。 */
const END_SHOPS: readonly [number, number, number, string, string, SurfaceName][] = [
  [-8.4, 7.4, 8.0, "#d8ecf0", "#2f6fae", "tile"],
  [-0.6, 7.8, 9.2, "#ffe2c4", "#c33b30", "stucco"],
  [7.4, 7.8, 8.4, "#d98c62", "#2f7f6a", "brick"],
];
/** つき当たりの 店の かべ（おく・駅の 方）の z。 */
const END_Z = [-22, 20] as const;
/** 店の 中の 絵（chinatown-shops。ます目 2×2）。1けんに 2まい。 */
const SHOP_ART: ArtItem[] = [
  ...FACADES.flatMap(([side, z, d], i) =>
    [-1, 1].map((e) => ({
      at: [side * 5.345, 1.56, z + e * d * 0.2] as V3,
      size: [d * 0.4, 2.02] as [number, number],
      yaw: (-side * Math.PI) / 2,
      cell: (i * 2 + (e > 0 ? 1 : 0) + (i > 1 ? 1 : 0)) % 4,
    })),
  ),
  ...[-1, 1].flatMap((end) =>
    END_SHOPS.flatMap(([x, d], i) =>
      [-1, 1].map((e) => ({
        at: [x + e * d * 0.2, 1.56, END_Z[end === 1 ? 1 : 0] - end * 0.035] as V3,
        size: [d * 0.4, 2.02] as [number, number],
        yaw: end > 0 ? Math.PI : 0,
        cell: (i + (e > 0 ? 1 : 0)) % 4,
      })),
    ),
  ),
];

/** 道の 上の ちょうちんの 列（z）と、ひもの 形（t は 0〜1）。 */
const ROWS = [9.2, 7.0, 0.9, -5.4] as const;
const onRope = (t: number): [number, number] => [
  -4.6 + 9.2 * t,
  4.75 - Math.sin(t * Math.PI) * 0.62,
];
/** 店の のきに つる 大きい ちょうちん [x, z]。 */
const EAVES: readonly (readonly [number, number])[] = [-1, 1].flatMap((s) =>
  [9.6, 7.0, 3.9, 2.0, -3.4, -4.8, -9.8].map((z) => [s * 4.42, z] as const),
);
/** ちょうちん・せいろの 台・おくの あずまやの 明かり。 */
const glowsOf = (n: number, eaves: typeof EAVES): readonly Halo[] => [
  ...ROWS.flatMap((z, row) =>
    Array.from({ length: n }, (_, i): Halo => {
      const [x, y] = onRope((i + 0.5) / n);
      return [x, y - 0.3, z, 0.62, (i + row) % 2 ? "#ffc65a" : "#ff8a4e"];
    }),
  ),
  ...eaves.map(([x, z]): Halo => [x, 2.92, z, 0.8, "#ff9450"]),
  [0, 3.0, -17, 3.4, "#ffb45e"],
];
/** 1列の ちょうちんの 数。 */
const LANTERN_N = { normal: 9, low: 6 } as const;
const GLOWS = { normal: glowsOf(LANTERN_N.normal, EAVES), low: glowsOf(LANTERN_N.low, []) };

/** 道の 上を わたす 赤と 金の ちょうちんの 列と、店の のきの ちょうちん。 */
function lanternRows(low: boolean): Parts {
  const p: Parts = [];
  // のきの 分は「かるい」では 出さない（三角形を ふやさない。docs/design/33 §6）
  for (const [x, z] of low ? [] : EAVES)
    p.push(
      ...chochin(x, 2.92, z, 0.25, 0.46, "#f2452c", "#f2c65a"),
      box(0.02, 0.24, 0.02, "#7a4a38", { pos: [x, 3.27, z], surf: null, round: 0 }),
      cyl(0.03, 0.24, "#f2c65a", { pos: [x, 2.56, z], surf: null }, 6),
    );
  for (const [row, z] of ROWS.entries()) {
    const n = LANTERN_N[low ? "low" : "normal"];
    const at = onRope;
    for (let i = 0; i < n; i += 1) {
      const [x, y] = at((i + 0.5) / n);
      const big = (i + row) % 2 === 0;
      p.push(
        ...chochin(
          x,
          y - 0.3,
          z,
          big ? 0.24 : 0.19,
          big ? 0.38 : 0.44,
          big ? "#f0432c" : "#ffb72e",
          "#f2c65a",
        ),
      );
      p.push(cyl(0.025, 0.2, "#f2c65a", { pos: [x, y - 0.62, z], surf: null }, 7));
    }
    for (let i = 0; i < 12; i += 1) {
      const [[xa, ya], [xb, yb]] = [at(i / 12), at((i + 1) / 12)];
      p.push(
        box(Math.hypot(xb - xa, yb - ya) + 0.01, 0.018, 0.018, "#7a4a38", {
          pos: [(xa + xb) / 2, (ya + yb) / 2, z],
          rot: [0, 0, Math.atan2(yb - ya, xb - xa)],
          surf: null,
          round: 0,
        }),
      );
    }
  }
  return p;
}

/** 店の 前の せいろの 山（台つき）。湯気は その 上。 */
const STEAMERS: readonly [number, number, number][] = [
  [-4.55, 7.3, 5],
  [4.55, 5.9, 4],
  [4.6, 8.4, 5],
  [-4.6, 3.6, 4],
];
const STEAM_ART: ArtItem[] = [
  ...STEAMERS.map(([x, z, n], i) => ({
    at: [x, 0.78 + n * 0.17 + 0.62, z] as V3,
    size: [0.95, 1.2] as [number, number],
    yaw: i % 2 ? -0.4 : 0.4,
    cell: STEAM,
  })),
  ...SHOPS.map((s) => ({
    at: [s.side * (STALL_X + 0.1), 1.78, s.z] as V3,
    size: [1.1, 0.95] as [number, number],
    yaw: (-s.side * Math.PI) / 2,
    cell: STEAM,
  })),
];

/** 門の 左右の はりの 花と 雲の もよう。 */
const GATE_ART: ArtItem[] = [-1, 1].flatMap((side): ArtItem[] => [
  { at: [side * 2.16, 2.83, 5.23], size: [1.5, 0.26], crop: [0.14, 0, 0.86, 1] },
  { at: [side * 2.16, 2.35, 5.22], size: [1.2, 0.2], crop: [0.125, 0, 0.875, 1] },
]);
/** 門の 色: 朱色・こい 青緑・金を はっきり させる。 */
const GATE_COLORS: Recolor = (r, g, b) => {
  const v = Math.max(r, g, b);
  if (r > g * 1.35 && r > b * 1.35) return [0.92 * Math.min(1, v * 1.08), 0.25 * v, 0.13 * v];
  if (b > r * 1.15 && g > r * 1.1) return [0.1, 0.56 * Math.max(0.8, v), 0.52 * Math.max(0.8, v)];
  if (r > b * 1.5 && g > b * 1.3) return [1, 0.78, 0.26];
  return null;
};

/** 道の 両がわの 店の 建物と、おくの 広場の 赤い あずまや。 */
function streetGeometry(): THREE.BufferGeometry {
  const street: Parts = [block(60, 0.04, 70, "#e4d9c8", { pos: [0, -0.06, -4], surf: "tile" })];
  const facade = (
    side: number,
    z: number,
    d: number,
    h: number,
    wall: string,
    band: string,
    skin: SurfaceName,
    p = street,
  ) => {
    const x = side * 8.2;
    const f = side * 5.38;
    const out = (k: number) => f - side * k;
    p.push(block(5.6, h, d, wall, { pos: [x, 0, z], surf: skin }));
    p.push(box(6.2, 0.3, d + 0.2, band, { pos: [x, h + 0.1, z] }));
    p.push(box(5.9, 0.16, d + 0.05, "#f2c65a", { pos: [x, h - 0.12, z], surf: null, round: 0 }));
    // 下の かべ・ガラスの わく・のれん（店の 中は 絵。SHOP_ART）
    p.push(box(0.16, 0.5, d * 0.82, "#9c4632", { pos: [f, 0.25, z], surf: "plank" }));
    p.push(box(0.2, 0.08, d * 0.84, "#f2c65a", { pos: [f, 0.52, z], surf: null, round: 0 }));
    for (let k = -2; k <= 2; k += 1)
      p.push(box(0.12, 2.0, 0.07, "#9c4632", { pos: [out(0.02), 1.5, z + k * d * 0.2] }));
    for (let k = -4; k <= 4; k += 1)
      p.push(
        box(0.05, 0.42, d * 0.08, k % 2 ? band : shade(band, 1.18), {
          pos: [out(0.11), 2.2, z + k * d * 0.088],
          surf: "fabric",
          round: 0,
        }),
      );
    for (const e of [-1, 1])
      p.push(box(0.2, 3.2, 0.24, band, { pos: [f, 1.6, z + e * d * 0.43], surf: "wood" }));
    // 2かい・3がいの まど（赤い わくと 格子）
    for (let y = 4.75; y < h - 0.8; y += 2.3)
      for (let k = -1; k <= 1; k += 1) {
        const wz = z + k * d * 0.3;
        p.push(box(0.08, 1.45, d * 0.25, "#c2452f", { pos: [f, y, wz], surf: null, round: 0 }));
        p.push(
          box(0.1, 1.2, d * 0.2, k ? "#a9d6e6" : "#ffe3a3", { pos: [out(0.01), y, wz], round: 0 }),
        );
        for (let i = -2; i <= 2; i += 1)
          p.push(
            box(0.12, 1.2, 0.035, "#c2452f", {
              pos: [out(0.02), y, wz + i * d * 0.036],
              surf: null,
              round: 0,
            }),
          );
        for (const e of [-0.32, 0.32])
          p.push(
            box(0.12, 0.035, d * 0.2, "#c2452f", {
              pos: [out(0.02), y + e, wz],
              surf: null,
              round: 0,
            }),
          );
        p.push(
          box(0.34, 0.09, d * 0.27, "#f2c65a", {
            pos: [out(0.1), y - 0.78, wz],
            surf: null,
            round: 0,
          }),
        );
      }
    // 緑の かわらの ひさし（丸い かわらの 列・そった 先）
    p.push(
      box(1.0, 0.1, d * 0.98, "#3f8f72", {
        pos: [side * 5.02, 3.5, z],
        rot: [0, 0, side * 0.32],
      }),
    );
    const n = Math.round(d / 0.36);
    for (let i = 0; i <= n; i += 1) {
      const wz = z - d * 0.48 + (i / n) * d * 0.96;
      p.push(
        box(1.0, 0.08, 0.13, i % 2 ? "#57ac8b" : "#4c9f80", {
          pos: [side * 5.02, 3.57, wz],
          rot: [0, 0, side * 0.32],
          surf: null,
          round: 0,
        }),
        box(0.05, 0.14, 0.15, "#f2c65a", { pos: [side * 4.53, 3.4, wz], surf: null, round: 0 }),
      );
    }
    // 道へ つき出る たての かざり看板（字は 入れない。金の 丸と 雲の 線）
    const sz = z + d * 0.36;
    p.push(
      box(0.9, 2.3, 0.14, band, { pos: [side * 4.85, 5.3, sz] }),
      box(0.98, 0.1, 0.18, "#f2c65a", { pos: [side * 4.85, 6.46, sz], surf: null, round: 0 }),
      box(0.98, 0.1, 0.18, "#f2c65a", { pos: [side * 4.85, 4.14, sz], surf: null, round: 0 }),
    );
    for (const [i, y] of [5.95, 5.3, 4.65].entries()) {
      p.push(
        cyl(
          0.27,
          0.18,
          "#f7d57c",
          { pos: [side * 4.85, y, sz], rot: [1.571, 0, 0], surf: null },
          20,
        ),
        cyl(
          0.2,
          0.2,
          ["#e0452f", "#2f8f82", "#e0452f"][i]!,
          { pos: [side * 4.85, y, sz], rot: [1.571, 0, 0], surf: null },
          20,
        ),
        cyl(
          0.08,
          0.22,
          "#f7d57c",
          { pos: [side * 4.85, y, sz], rot: [1.571, 0, 0], surf: null },
          14,
        ),
      );
    }
  };
  const p = street;
  for (const [s, z, d, h, wall, band, skin] of FACADES) facade(s, z, d, h, wall, band, skin);
  // おくの 広場: 八角の あずまや
  const z = -17;
  p.push(cyl(3.0, 0.4, "#d9cfbf", { pos: [0, 0.2, z] }, 8));
  for (let i = 0; i < 8; i += 1) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    p.push(cyl(0.13, 3.0, "#c33b30", { pos: [Math.sin(a) * 2.5, 1.9, z + Math.cos(a) * 2.5] }, 10));
  }
  const roof = (r0: number, r1: number, h: number, y: number, c: string) => {
    const g = cyl(1, h, c, {}, 8);
    const at = g.getAttribute("position");
    for (let i = 0; i < at.count; i += 1) {
      const r = at.getY(i) > 0 ? r1 : r0;
      at.setXYZ(i, at.getX(i) * r, at.getY(i) + y, at.getZ(i) * r + z);
    }
    return g;
  };
  p.push(roof(3.5, 1.7, 0.9, 3.8, "#d79a2e"), roof(1.5, 1.4, 0.7, 4.5, "#c33b30"));
  p.push(roof(2.1, 0.1, 1.5, 5.5, "#d79a2e"), bud(0, 6.4, z, 0.18, 0.24, 0.18, "#c33b30"));
  // つき当たりの 店（+x を 向く 形を 作って、手前・おくへ 向ける）
  for (const [i, end] of END_Z.entries())
    for (const [x, d, h, wall, band, skin] of END_SHOPS) {
      const shop: Parts = [];
      const s = i ? 1 : -1;
      facade(-1, s * x, d, h, wall, band, skin, shop);
      for (const g of shop) p.push(g.rotateY((s * Math.PI) / 2).translate(0, 0, end - s * 5.38));
    }
  return merge(p);
}

/** 店の 前の 赤い 花の 鉢（鉢は foods、花は Foliage）。 */
const POTS: TreeAt[] = [
  [-4.6, -5.0],
  [4.7, 2.6],
  [-4.6, 2.9],
  [4.7, -10.0],
].map(([x, z], i) => ({
  kind: "shrub",
  p: [x!, 0.44, z!],
  size: [0.72, 0.62, 0.72],
  bloom: i % 2 ? "#ff7a62" : "#ffb8cc",
}));
/** 鉢の 花と、店の すき間から 見える おくの 木。 */
const GREEN: TreeAt[] = [
  ...POTS,
  ...[-1, 1].flatMap((side) =>
    [-18, -14.5, 14.5, 18].map((z, i): TreeAt => ({
      kind: i % 2 ? "round" : "sakura",
      p: [side * (i % 3 ? 11.6 : 13.6), 0, z],
      s: 1.25,
      far: true,
    })),
  ),
];

/** 肉まん（白くて 丸い。上に ひだと 小さい つまみ。上から 見える 所だけ）。 */
function bun(x: number, y: number, z: number, r: number) {
  const g = paint(
    new THREE.SphereGeometry(r, 20, 7, 0, Math.PI * 2, 0, 1.75),
    "#fffaf0",
    null,
  ).scale(1, 0.8, 1);
  const at = g.getAttribute("position");
  const col = g.getAttribute("color");
  for (let i = 0; i < at.count; i += 1) {
    const [px, py, pz] = [at.getX(i), at.getY(i) / r, at.getZ(i)];
    const top = THREE.MathUtils.clamp((py - 0.3) / 0.45, 0, 1);
    const fold = Math.sin(Math.atan2(pz, px) * 10) * top;
    at.setY(i, (py + (py > 0.79 ? 0.12 : -0.05 * top * (1 - fold))) * r);
    const k = 1 - 0.16 * top * (0.5 - fold * 0.5) - (py > 0.79 ? 0.05 : 0);
    col.setXYZ(i, col.getX(i) * k, col.getY(i) * k ** 1.5, col.getZ(i) * k ** 2.2);
  }
  return g.translate(x, y, z);
}

/** 台の 上の せいろと 肉まん・店の 前の 小さい 物。 */
function foods(): Parts {
  const p: Parts = [];
  for (const s of SHOPS)
    for (let i = 0; i < 2; i += 1) {
      const x = s.side * (STALL_X + 0.1);
      const z = s.z - 0.35 + i * 0.62;
      for (let k = 0; k < 2 + i; k += 1) {
        p.push(
          cyl(0.24, 0.12, k % 2 ? "#d9b27c" : "#c99c62", { pos: [x, 1.02 + k * 0.125, z] }, 18),
        );
      }
      const top = 1.02 + (1 + i) * 0.125 + 0.07;
      for (let m = 0; m < 4; m += 1)
        p.push(bun(x + (m % 2 ? 0.09 : -0.09), top, z + (m < 2 ? 0.09 : -0.09), 0.075));
    }
  for (const [x, z, n] of STEAMERS) {
    p.push(block(0.9, 0.74, 0.9, "#b5502f", { pos: [x, 0, z], surf: "plank" }));
    p.push(box(1.0, 0.06, 1.0, "#f2c65a", { pos: [x, 0.76, z], surf: null }));
    for (let k = 0; k < n; k += 1) {
      const y = 0.79 + k * 0.17;
      p.push(cyl(0.38, 0.15, k % 2 ? "#e4bd82" : "#d9ae70", { pos: [x, y + 0.08, z] }, 24));
      p.push(cyl(0.388, 0.03, "#a9763f", { pos: [x, y + 0.04, z], surf: null }, 24));
    }
    for (let m = 0; m < 5; m += 1) {
      const a = m * 1.257;
      p.push(bun(x + Math.cos(a) * 0.2, 0.83 + n * 0.17, z + Math.sin(a) * 0.2, 0.12));
    }
  }
  for (const { p: at } of POTS) p.push(cyl(0.3, 0.5, "#b5563f", { pos: [at[0], 0.25, at[2]] }, 14));
  return p;
}

/** 石だたみ（赤い 石を ならべた 帯・門の 下の 丸い もよう）。 */
function paintFloor(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "#b3a48f";
  ctx.fillRect(-6, -14, 12, 27);
  const rnd = random(21);
  const tones = ["#e9dfcf", "#f0e7d8", "#dfd3c0", "#e5d8c8"];
  const reds = ["#cf5f45", "#c25540", "#d86d50"];
  const stone = (x: number, z: number, w: number, d: number, c: string) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.roundRect(x + 0.014, z + 0.014, w - 0.028, d - 0.028, 0.03);
    ctx.fill();
    ctx.fillStyle = "#ffffff40";
    ctx.fillRect(x + 0.03, z + 0.02, w - 0.06, 0.018);
  };
  for (let r = 0; r < 68; r += 1) {
    const z = -14 + r * 0.4;
    for (const [from, to] of [
      [-6, -2.12],
      [-1.72, 1.72],
      [2.12, 6],
    ] as const) {
      let x = from - (r % 2) * 0.28;
      while (x < to) {
        const w = 0.5 + Math.floor(rnd() * 3) * 0.12;
        const [a, b] = [Math.max(from, x), Math.min(to, x + w)];
        if (b - a > 0.08) stone(a, z, b - a, 0.4, tones[Math.floor(rnd() * 4)]!);
        x += w;
      }
    }
    // 赤い 石の 帯（1こずつ）と、両がわの 細い 金色の 石
    for (const s of [-1, 1]) stone(s * 1.92 - 0.2, z, 0.4, 0.4, reds[Math.floor(rnd() * 3)]!);
  }
  for (let i = 0; i < 70; i += 1)
    pool(
      ctx,
      -6 + rnd() * 12,
      -14 + rnd() * 27,
      1 + rnd(),
      0.6 + rnd(),
      i % 2 ? "#fff8ea50" : "#a08c7430",
    );
  // 門の 下の 丸い もよう
  const ring = (r: number, c: string) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(0, 5, r, 0, 7);
    ctx.fill();
  };
  ring(1.62, "#a8432f");
  ring(1.54, "#f0c86c");
  ring(1.44, "#cf5f45");
  ctx.fillStyle = "#f6dc9a";
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * 1.18, 5 + Math.sin(a) * 1.18, 0.19, 0.09, a, 0, 7);
    ctx.fill();
  }
  ring(0.92, "#f0c86c");
  ring(0.85, "#2f8f82");
  ctx.fillStyle = "#f6dc9a";
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 0.42, 5 + Math.sin(a) * 0.42, 0.26, 0, 7);
    ctx.fill();
  }
  ring(0.3, "#cf5f45");
  pool(ctx, ONEGAI[0], ONEGAI[2], 1.1, 0.5, "#4a3a2c70");
  for (const s of SHOPS) {
    pool(ctx, s.side * STALL_X, s.z, 1.1, 1.5, "#4a3a2c70");
    pool(ctx, s.side * 3.55, s.z + 1.75, 0.5, 0.55, "#4a3a2c70");
  }
  // 店の 明かりが 道に もれる・ちょうちんの 列の 下の 明かり・夕方の 金色の 日
  for (const [side, z] of FACADES) pool(ctx, side * 4.6, z, 2.4, 3.2, "#ffb95878");
  for (const z of ROWS) for (const x of [-2.6, 0, 2.6]) pool(ctx, x, z, 1.8, 1.4, "#ffc46a70");
  pool(ctx, 0.6, 3, 4.8, 10, "#ffdc9c60");
}
