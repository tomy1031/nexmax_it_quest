import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import type * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { block, box, cyl, FLAT, merge } from "@/factory/kit";
import { Many, Prop, SkyDome } from "@/factory/props";
import { AR_RUBY } from "@/factory/text-canvas";
import { playSfx } from "@/lib/audio";
import { DEFAULT_AVATAR, type AvatarConfig } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { Board } from "@/stages/life/InariScene";
import { fitRuby } from "@/stages/life/weekend-draw";
import { HitBox, InHands, TextPanel } from "@/stages/life/weekend-parts";
import { usePlay } from "@/stages/play-store";
import { bud, pool, random, type PaintFloor, type Parts } from "@/stages/travel-art/drawing";
import { Detail, Surface } from "@/stages/travel-art/surfaces";
import { Chibi } from "@/three/Chibi";
import { Crowd, Walkers } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WordSpot } from "@/three/WordSpot";
import { Lights, Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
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
  hairStyle: "spiky",
  height: 169,
  coat: "#7a8f4a",
  pants: "#4b5a78",
  bag: false,
} as AvatarConfig;

const clerk = (coat: string, figure: "m" | "f", hairStyle: AvatarConfig["hairStyle"]) =>
  ({
    ...DEFAULT_AVATAR,
    outfit: "casual",
    casualStyle: "jacket",
    figure,
    hair: "#2e211b",
    hairStyle,
    height: figure === "m" ? 170 : 158,
    eyes: "smile",
    coat,
    pants: "#33363d",
    bag: false,
  }) as AvatarConfig;
const CLERKS = {
  minato: clerk("#c33b30", "f", "bun"),
  hana: clerk("#c98f1c", "m", "shichisan"),
  hoshi: clerk("#23589c", "f", "ponytail"),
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
        look: [ONEGAI[0], 1.25, ONEGAI[2]],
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

  const street = useMemo(() => streetGeometry(), []);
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
  const lanterns = useMemo(
    () => [2.2, -3.0, -9.6].map((z) => ({ p: [0, 0.5, z] as V3, r: 0, s: 1.28 })),
    [],
  );

  return (
    <>
      <Lights preset="day" />
      <SkyDome />
      <mesh geometry={street} material={FLAT} raycast={() => null} />
      <Detail make={foods} />
      <Surface draw={floor} extent={[-6, -14, 6, 13]} y={0.012} />
      <WalkSurface size={[7.2, 24]} center={[0, -1]} />

      <Suspense fallback={null}>
        <Prop url="kobe/paifang" position={[0, 0, 5]} />
        <Many url="kobe/lanterns" at={lanterns} />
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

/** 道の 両がわの 店の 建物と、おくの 広場の 赤い あずまや。 */
function streetGeometry(): THREE.BufferGeometry {
  const p: Parts = [block(60, 0.04, 70, "#cbbfae", { pos: [0, -0.06, -4] })];
  const facade = (side: number, z: number, d: number, h: number, wall: string, band: string) => {
    const x = side * 8.2;
    const f = side * 5.38;
    p.push(block(5.6, h, d, wall, { pos: [x, 0, z] }));
    p.push(box(6.2, 0.3, d + 0.2, band, { pos: [x, h + 0.1, z] }));
    // 1かいの 明るい 店の 中
    p.push(box(0.06, 2.3, d * 0.8, "#ffe9b8", { pos: [f, 1.2, z] }));
    // 下の かべ・ガラスの わく・のれん
    p.push(box(0.12, 0.55, d * 0.8, "#8a5a3a", { pos: [f, 0.28, z] }));
    for (let k = -2; k <= 2; k += 1)
      p.push(box(0.1, 1.8, 0.07, "#8a5a3a", { pos: [f, 1.45, z + k * d * 0.16] }));
    for (let k = -4; k <= 4; k += 1)
      p.push(box(0.05, 0.42, d * 0.08, band, { pos: [f - side * 0.09, 2.12, z + k * d * 0.088] }));
    p.push(box(0.1, 2.4, 0.16, band, { pos: [f, 1.2, z - d * 0.41] }));
    p.push(box(0.1, 2.4, 0.16, band, { pos: [f, 1.2, z + d * 0.41] }));
    // 2かい・3がいの まど（赤い わく）
    for (let y = 4.4; y < h - 0.8; y += 2.3)
      for (let k = -1; k <= 1; k += 1) {
        p.push(box(0.08, 1.35, d * 0.24, band, { pos: [f, y, z + k * d * 0.3] }));
        p.push(box(0.1, 1.15, d * 0.2, "#9fc4d6", { pos: [f - side * 0.01, y, z + k * d * 0.3] }));
        p.push(box(0.12, 1.15, 0.05, band, { pos: [f - side * 0.02, y, z + k * d * 0.3] }));
      }
    // 小さい かわらの ひさし
    p.push(
      box(0.9, 0.12, d * 0.96, "#3f7a62", { pos: [side * 5.1, 3.55, z], rot: [0, 0, side * 0.32] }),
    );
  };
  for (const s of SHOPS)
    facade(s.side, s.z, 6.2, 8.2 + (s.id === "hana" ? 1.8 : 0), s.wall, s.color);
  facade(-1, -7.2, 6.2, 9.4, "#efe6da", "#8f2a22");
  facade(-1, 6.4, 7.8, 7.6, "#f1e6d8", "#7a5a3a");
  facade(1, 6.4, 7.8, 8.6, "#efe0d0", "#8f2a22");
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
  // 広場の うしろの 建物
  p.push(block(24, 9, 4, "#e9ddcd", { pos: [0, 0, -24] }));
  for (let x = -10; x <= 10; x += 2.5)
    for (const y of [2.4, 5.0, 7.4])
      p.push(box(1.4, 1.4, 0.08, "#9fc4d6", { pos: [x, y, -21.95] }));
  // 駅の 方の 建物（うしろ）
  p.push(block(24, 10, 4, "#dfe3e6", { pos: [0, 0, 22] }));
  for (let x = -10; x <= 10; x += 2.5)
    for (const y of [2.4, 5.2, 8.0]) p.push(box(1.4, 1.5, 0.08, "#9fc4d6", { pos: [x, y, 19.95] }));
  return merge(p);
}

/** 台の 上の せいろと 肉まん・店の 前の 小さい 物。 */
function foods(low: boolean): Parts {
  const p: Parts = [];
  const rnd = random(8);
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
        p.push(
          bud(
            x + (m % 2 ? 0.09 : -0.09),
            top,
            z + (m < 2 ? 0.09 : -0.09),
            0.075,
            0.055,
            0.075,
            "#fffaf0",
          ),
        );
    }
  if (!low)
    for (const [x, z] of [
      [-4.6, -5.0],
      [4.7, 2.6],
      [-4.6, 2.9],
      [4.7, -10.0],
    ] as const) {
      p.push(cyl(0.28, 0.5, "#b5563f", { pos: [x, 0.25, z] }, 14));
      for (let i = 0; i < 7; i += 1)
        p.push(
          bud(
            x + (rnd() - 0.5) * 0.5,
            0.65 + rnd() * 0.4,
            z + (rnd() - 0.5) * 0.5,
            0.2,
            0.18,
            0.2,
            rnd() > 0.4 ? "#6fa65c" : "#e8604c",
          ),
        );
    }
  return p;
}

/** 石だたみ（まん中に 赤い 帯）。 */
function paintFloor(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "#c9bba8";
  ctx.fillRect(-6, -14, 12, 27);
  const rnd = random(21);
  const tones = ["#ded2c0", "#e7dccb", "#d6c8b4"];
  for (let r = 0; r < 54; r += 1)
    for (let c = 0; c < 18; c += 1) {
      ctx.fillStyle = tones[Math.floor(rnd() * 3)]!;
      ctx.fillRect(-6 + c * 0.67 + 0.02, -14 + r * 0.5 + 0.02, 0.63, 0.46);
    }
  ctx.fillStyle = "#b4513f";
  for (const x of [-2.0, 1.82]) ctx.fillRect(x, -14, 0.18, 27);
  pool(ctx, ONEGAI[0], ONEGAI[2], 1.1, 0.5, "#4a3a2c80");
  for (const s of SHOPS) {
    pool(ctx, s.side * STALL_X, s.z, 1.1, 1.5, "#4a3a2c80");
    pool(ctx, s.side * 3.55, s.z + 1.75, 0.5, 0.55, "#4a3a2c80");
  }
}
