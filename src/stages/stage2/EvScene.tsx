import { Suspense, useEffect, useMemo, useState } from "react";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, FLAT, merge } from "@/factory/kit";
import { drawRuby } from "@/factory/text-canvas";
import { ContactShadow } from "@/factory/wood-texture";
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

const SHOT: Shot = {
  pos: [0.1, 1.45, 1.35],
  look: [0, 0.28, MATSUI_Z],
  fov: 58,
  tall: { pos: [0.1, 1.5, 1.15], look: [0, 0.82, MATSUI_Z], fov: 58 },
};
/** はじめの 階（下まで 1分で 着く）。 */
const START_FLOOR = 7;

function carGeometry() {
  const D = FRONT - BACK;
  const cz = (FRONT + BACK) / 2;
  const wall = "#d9cdb8";
  const rail = "#b9bec6";
  return merge([
    box(HALF_W * 2, 0.06, D, "#8a6f56", { pos: [0, -0.03, cz] }),
    box(HALF_W * 2, 0.06, D, "#fdfaf4", { pos: [0, H + 0.03, cz] }),
    box(HALF_W * 2, H, 0.06, wall, { pos: [0, H / 2, BACK - 0.03] }),
    box(0.06, H, D, wall, { pos: [-HALF_W - 0.03, H / 2, cz] }),
    box(0.06, H, D, wall, { pos: [HALF_W + 0.03, H / 2, cz] }),
    // かべの 下の 方の 木の 板
    box(HALF_W * 2, 0.75, 0.02, "#b98f63", { pos: [0, 0.375, BACK + 0.012] }),
    box(0.02, 0.75, D, "#b98f63", { pos: [-HALF_W + 0.012, 0.375, cz] }),
    box(0.02, 0.75, D, "#b98f63", { pos: [HALF_W - 0.012, 0.375, cz] }),
    // 手すり
    box(HALF_W * 1.8, 0.04, 0.04, rail, { pos: [0, 0.88, BACK + 0.08] }),
    box(0.04, 0.04, D * 0.8, rail, { pos: [-HALF_W + 0.08, 0.88, cz] }),
    box(0.04, 0.04, D * 0.8, rail, { pos: [HALF_W - 0.08, 0.88, cz] }),
    // 天井の あかり
    box(1.1, 0.03, 0.5, "#ffffff", { pos: [0, H - 0.02, -0.1] }),
    // ボタンの 板（右の かべ。1〜7階）
    box(0.02, 0.62, 0.22, "#eef1f4", { pos: [HALF_W - 0.02, 1.25, 0.15] }),
    ...Array.from({ length: START_FLOOR }, (_, i) =>
      box(0.02, 0.05, 0.05, i === 0 ? "#ffb347" : "#ffffff", {
        pos: [HALF_W - 0.035, 1.0 + i * 0.082, 0.15],
      }),
    ),
  ]);
}

export function EvScene() {
  useSceneLayout({
    anchors: { inside: { pos: [-0.6, 0, 1.0], yaw: Math.PI } },
    shots: {},
    camera: { mode: "fixed", shot: SHOT },
    showPlayer: false,
  });
  const line = usePlay((s) => s.line);
  const [floor, setFloor] = useState(START_FLOOR);
  useEffect(
    () =>
      onFx((id) => {
        const m = /^ev-floor-(\d+)$/.exec(id);
        if (m) setFloor(Number(m[1]));
      }),
    [],
  );
  const car = useMemo(() => carGeometry(), []);
  useEffect(() => () => car.dispose(), [car]);
  const matsui = useMemo(() => matsuiLook(), []);
  const label = t("neon.floor", { n: floor });

  return (
    <>
      <color attach="background" args={["#d9cdb8"]} />
      <hemisphereLight args={["#ffffff", "#d9d2c4", 1.9]} />
      <ambientLight intensity={0.6} color="#fffaf0" />
      <pointLight position={[0, 2.1, 0.2]} intensity={3} distance={5} color="#fff6e8" />
      <mesh geometry={car} material={FLAT} raycast={() => null} />
      {/* おくの かべの 上の 数字（下へ 行く しるし） */}
      <CanvasPanel
        width={0.56}
        height={0.24}
        ppm={600}
        position={[0, 2.12, BACK + 0.02]}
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
