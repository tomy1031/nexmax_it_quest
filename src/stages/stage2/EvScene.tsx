import { Suspense, useEffect, useMemo, useState } from "react";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, cyl, FLAT, merge } from "@/factory/kit";
import { pool, RoomLight, sunOn, wallLight } from "@/factory/room-light";
import { drawRuby } from "@/factory/text-canvas";
import { ContactShadow } from "@/factory/wood-texture";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { matsuiLook } from "@/stages/ses/ses-people";
import { Chibi } from "@/three/Chibi";
import { Ready, useSceneLayout } from "@/three/helpers";
import type { Shot } from "@/three/layout";

/**
 * 会社の エレベーターの 中（帰社日の 夕方。docs/design/29_ネオンモールの仕事.md §9-3）。
 * 自分は 戸の 近くに 立って いて、おくに 松井社長が いる（カメラは 決まった まま。下の 半分に 話す 欄が 出る）。
 *
 * 台本との 約束: 始まる 所 inside。演出（fx）ev-floor-<階>（おくの かべの 数字が かわる。話す 画面が 出す）。
 */

/** はこの 大きさ（半分の 幅・高さ・おくと 手前）。 */
const HALF_W = 1.05;
const H = 2.4;
const BACK = -1.05;
const FRONT = 1.45;
const MATSUI_Z = -0.45;
const HALF_PI = Math.PI / 2;

const SHOT: Shot = {
  pos: [0.1, 1.45, 1.35],
  look: [0, 0.28, MATSUI_Z],
  fov: 58,
  tall: { pos: [0.1, 1.5, 1.15], look: [0, 0.82, MATSUI_Z], fov: 58 },
};
/** はじめの 階（下まで 1分で 着く）。 */
const START_FLOOR = 7;

const CZ = (FRONT + BACK) / 2;

/** はこの 中: 石の 床と じゅうたん・明るい 木の 板・みがいた 金属の 板・金属の 手すり・間接照明の 天井。 */
function carGeometry(low: boolean) {
  const D = FRONT - BACK;
  const steel = "#eaf0f3";
  const brass = "#efd39b";
  const parts = [
    // 床: 明るい 石・しんちゅうの 線・まん中の じゅうたん
    box(HALF_W * 2, 0.06, D, "#f6ecdd", { pos: [0, -0.03, CZ], surf: "stone", round: 0 }),
    box(1.64, 0.008, D - 0.42, brass, { pos: [0, 0.003, CZ], surf: "metal", round: 0 }),
    box(1.6, 0.012, D - 0.46, "#4a908f", { pos: [0, 0.004, CZ], surf: "carpet", round: 0 }),
    box(1.36, 0.014, D - 0.7, "#58a39f", { pos: [0, 0.004, CZ], surf: "carpet", round: 0 }),
    // 天井: まわりの わくと、まん中の 光る 板
    box(HALF_W * 2, 0.06, D, "#fff8ec", { pos: [0, H + 0.03, CZ], surf: null, round: 0 }),
    box(1.5, 0.05, D - 0.7, "#f3e4cb", { pos: [0, H - 0.06, CZ], surf: null }),
    box(1.3, 0.02, D - 0.9, "#ffffff", { pos: [0, H - 0.09, CZ], surf: null }),
    // かべの 地（板の 間の 細い みぞに 見える）
    box(HALF_W * 2, H, 0.06, "#c79e6c", { pos: [0, H / 2, BACK - 0.03], surf: null, round: 0 }),
    box(0.06, H, D, "#c79e6c", { pos: [-HALF_W - 0.03, H / 2, CZ], surf: null, round: 0 }),
    box(0.06, H, D, "#c79e6c", { pos: [HALF_W + 0.03, H / 2, CZ], surf: null, round: 0 }),
  ];
  // おくの かべ: 両がわは 木、まん中は うつりこむ 金属の 板
  const back = BACK + 0.012;
  parts.push(
    box(0.86, H - 0.2, 0.024, steel, { pos: [0, H / 2 + 0.06, back], surf: "metal", round: 0.008 }),
    ...[-1, 1].map((s) =>
      box(0.57, H - 0.2, 0.024, "#f4dcb2", {
        pos: [s * 0.745, H / 2 + 0.06, back],
        surf: "wood",
        round: 0.008,
      }),
    ),
    box(HALF_W * 2, 0.13, 0.034, steel, { pos: [0, 0.065, back], surf: "metal", round: 0.006 }),
    box(HALF_W * 2, 0.014, 0.038, brass, { pos: [0, 0.14, back], surf: "metal", round: 0 }),
  );
  // 左右の かべ: 木の 板 3まい（まん中は 布）・下の 金属の 板・上の 光る 線
  for (const s of [-1, 1]) {
    const x = s * (HALF_W - 0.012);
    const w = D / 3;
    for (let i = 0; i < 3; i += 1)
      parts.push(
        box(0.024, H - 0.2, w - 0.022, i === 1 ? "#fbf8f1" : "#f4dcb2", {
          pos: [x, H / 2 + 0.06, BACK + w * (i + 0.5)],
          surf: i === 1 ? null : "wood",
          round: 0.008,
        }),
      );
    parts.push(
      box(0.034, 0.13, D, steel, { pos: [x, 0.065, CZ], surf: "metal", round: 0.006 }),
      box(0.038, 0.014, D, brass, { pos: [x, 0.14, CZ], surf: "metal", round: 0 }),
      // かどの 細い 柱
      box(0.05, H, 0.05, steel, {
        pos: [s * (HALF_W - 0.03), H / 2, BACK + 0.03],
        surf: null,
        round: 0.02,
      }),
    );
  }
  // 手すり（丸い 棒と、かべに とめる 足）
  const rail = (len: number, at: [number, number, number], side: boolean) => {
    parts.push(
      cyl(
        0.02,
        len,
        steel,
        { pos: at, rot: side ? [HALF_PI, 0, 0] : [0, 0, HALF_PI], surf: null },
        low ? 6 : 12,
      ),
    );
    for (const k of [-0.42, 0, 0.42]) {
      const [x, y, z] = at;
      parts.push(
        side
          ? box(0.07, 0.022, 0.022, steel, {
              pos: [x + Math.sign(x) * 0.035, y, z + k * len],
              surf: "metal",
              round: 0,
            })
          : box(0.022, 0.022, 0.07, steel, {
              pos: [x + k * len, y, z - 0.035],
              surf: "metal",
              round: 0,
            }),
      );
    }
  };
  rail(HALF_W * 1.7, [0, 0.88, BACK + 0.09], false);
  for (const s of [-1, 1]) rail(D * 0.76, [s * (HALF_W - 0.09), 0.88, CZ], true);
  // ボタンの 板（右の かべ。1〜7階）: 金属の 板に 丸い ボタン。1階だけ 光る
  parts.push(
    box(0.022, 0.72, 0.24, "#f3f6f7", {
      pos: [HALF_W - 0.034, 1.25, 0.15],
      surf: "metal",
      round: 0.01,
    }),
    ...Array.from({ length: START_FLOOR }, (_, i) =>
      cyl(
        0.034,
        0.012,
        "#b9c2c8",
        {
          pos: [HALF_W - 0.047, 1.0 + i * 0.082, 0.15],
          rot: [0, 0, HALF_PI],
          surf: null,
        },
        low ? 8 : 16,
      ),
    ),
    ...Array.from({ length: START_FLOOR }, (_, i) =>
      cyl(
        0.027,
        0.018,
        i === 0 ? "#ffb347" : "#ffffff",
        {
          pos: [HALF_W - 0.048, 1.0 + i * 0.082, 0.15],
          rot: [0, 0, HALF_PI],
          surf: null,
        },
        low ? 8 : 16,
      ),
    ),
  );
  return merge(parts);
}

/** 天井から おりる 明かり・床の 明かりだまり・すみの かげ。 */
const CAR_WASH = { glow: 0.24, color: "#ffe9c8", foot: 0.16, corner: 0.14, lift: 0.028 };
const LIGHT = [
  sunOn(-HALF_W, BACK, HALF_W, FRONT, 0.014, { base: 0, edge: 0.2, gloss: 0.2 }),
  pool([0, 0.016, CZ - 0.1], 0.95, 1.15, 0.26, "#ffeccb"),
  wallLight("z", BACK, -HALF_W, HALF_W, 0, H - 0.09, 1, CAR_WASH),
  wallLight("x", -HALF_W, BACK, FRONT, 0, H - 0.09, 1, CAR_WASH),
  wallLight("x", HALF_W, BACK, FRONT, 0, H - 0.09, -1, CAR_WASH),
];

export function EvScene() {
  useSceneLayout({
    anchors: { inside: { pos: [-0.6, 0, 1.0], yaw: Math.PI } },
    shots: {},
    camera: { mode: "fixed", shot: SHOT },
    showPlayer: false,
  });
  const line = usePlay((s) => s.line);
  const low = useSettings((s) => s.quality) === "low";
  const [floor, setFloor] = useState(START_FLOOR);
  useEffect(
    () =>
      onFx((id) => {
        const m = /^ev-floor-(\d+)$/.exec(id);
        if (m) setFloor(Number(m[1]));
      }),
    [],
  );
  const car = useMemo(() => carGeometry(low), [low]);
  useEffect(() => () => car.dispose(), [car]);
  const matsui = useMemo(() => matsuiLook(), []);
  const label = t("neon.floor", { n: floor });

  return (
    <>
      <color attach="background" args={["#d9cdb8"]} />
      <hemisphereLight args={["#fff9ef", "#f6dcc2", 1.95]} />
      <directionalLight position={[-1.2, 4, 3.2]} intensity={1.35} color="#fff7ec" />
      <ambientLight intensity={0.5} color="#fff8ee" />
      <pointLight position={[0, 2.1, 0.2]} intensity={3} distance={5} color="#fff6e8" />
      <mesh geometry={car} material={FLAT} raycast={() => null} />
      <RoomLight patches={LIGHT} />
      {/* おくの かべの 上の 数字（下へ 行く しるし） */}
      <CanvasPanel
        width={0.56}
        height={0.24}
        ppm={600}
        position={[0, 2.12, BACK + 0.045]}
        emissive
        deps={[floor]}
        fontText={label}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#1b1f27";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = "#ffb347";
          ctx.beginPath();
          ctx.moveTo(w * 0.1, h * 0.38);
          ctx.lineTo(w * 0.3, h * 0.38);
          ctx.lineTo(w * 0.2, h * 0.68);
          ctx.closePath();
          ctx.fill();
          drawRuby(ctx, label, w * 0.62, h * 0.78, {
            size: h * 0.46,
            color: "#ffffff",
            align: "center",
          });
        }}
      />
      <group position={[0, 0, MATSUI_Z]}>
        <Suspense fallback={null}>
          <ContactShadow position={[0, 0]} size={[0.82, 0.54]} opacity={0.5} />
          <Chibi
            config={matsui}
            motion={line?.who === "matsui" ? "talking" : "idle"}
            expression="happy"
          />
        </Suspense>
      </group>
      <Ready />
    </>
  );
}
