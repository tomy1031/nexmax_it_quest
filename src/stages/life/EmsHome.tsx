import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { block, box, cyl, FLAT, merge } from "@/factory/kit";
import { drawRuby, FONT_FAMILY } from "@/factory/text-canvas";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { closedBoxGeometry, EMS_BOX as BOX_POS } from "@/stages/life/yubinkyoku-parts";
import { usePlay } from "@/stages/play-store";
import { Interactable } from "@/three/Interactable";
import type { V3 } from "@/three/layout";

/**
 * 国際郵便の ステージの 自分の 部屋（ステージ1の 家を 使い回す。docs/design/25_生活のステージ2.md §4）。
 * ソファの 前の テーブルに、送る 箱と、分ける 物（服・ぬいぐるみ・ノート・スプレー・電池・香水）を 置く。
 *   押せる 物: ems-box／アップ: ems-table／地点: ems-living
 *   演出（fx）: packed（送れる 物が 箱に 入る）・label（ふたを 閉じて 紙を はる）
 */
/** はこの 上の 紙（あて先。字は「カンボジア」だけ）。箱の 原点（底の まん中）から 見た 所。 */
export function EmsLabel() {
  const text = t("ems.fragile");
  return (
    <CanvasPanel
      width={0.17}
      height={0.12}
      ppm={1800}
      position={[0, 0.204, 0.02]}
      rotation={[-Math.PI / 2, 0, 0]}
      fontText={text}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "#a3352c";
        ctx.fillRect(0, 0, w, h * 0.24);
        ctx.fillStyle = "#ffffff";
        ctx.font = `900 ${h * 0.19}px ${FONT_FAMILY}`;
        ctx.textAlign = "center";
        ctx.fillText("EMS", w / 2, h * 0.19);
        drawRuby(ctx, text, w / 2, h * 0.52, { size: h * 0.17, color: "#22303f", align: "center" });
        ctx.fillStyle = "#22303f";
        for (let i = 0; i < 26; i += 1)
          ctx.fillRect(w * (0.12 + i * 0.03), h * 0.64, w * (i % 3 ? 0.008 : 0.018), h * 0.24);
      }}
    />
  );
}

/** 開いた 箱（ふたが 外に 開いて いる）。 */
function openBox(): THREE.BufferGeometry {
  const c = "#deb583";
  const d = "#cfa26e";
  return merge([
    box(0.32, 0.012, 0.24, d, { pos: [0, 0.006, 0] }),
    box(0.012, 0.2, 0.24, c, { pos: [-0.154, 0.1, 0] }),
    box(0.012, 0.2, 0.24, c, { pos: [0.154, 0.1, 0] }),
    box(0.32, 0.2, 0.012, c, { pos: [0, 0.1, -0.114] }),
    box(0.32, 0.2, 0.012, c, { pos: [0, 0.1, 0.114] }),
    box(0.012, 0.13, 0.24, d, { pos: [-0.2, 0.235, 0], rot: [0, 0, 0.85] }),
    box(0.012, 0.13, 0.24, d, { pos: [0.2, 0.235, 0], rot: [0, 0, -0.85] }),
  ]);
}

const shirt = (y: number, c: string, z: number): THREE.BufferGeometry[] => [
  block(0.18, 0.03, 0.14, c, { pos: [0, y, z] }),
  box(0.07, 0.006, 0.03, "#ffffff", { pos: [0, y + 0.032, z - 0.05] }),
];
/** ぬいぐるみ（茶色の くま）。 */
const bear = (x: number, y: number, z: number): THREE.BufferGeometry[] => {
  const c = "#a9764a";
  const s = (r: number, p: V3, col = c) => {
    const g = cyl(r, r * 1.7, col, { pos: [x + p[0], y + p[1], z + p[2]] }, 10);
    return g;
  };
  return [
    s(0.045, [0, 0.045, 0]),
    s(0.04, [0, 0.118, 0]),
    s(0.015, [-0.03, 0.162, 0]),
    s(0.015, [0.03, 0.162, 0]),
    box(0.028, 0.02, 0.02, "#e8cfae", { pos: [x, y + 0.11, z + 0.04] }),
    ...[-0.016, 0.016].map((d) =>
      box(0.009, 0.011, 0.006, "#2a2320", { pos: [x + d, y + 0.132, z + 0.038] }),
    ),
    s(0.016, [-0.035, 0.016, 0.03]),
    s(0.016, [0.035, 0.016, 0.03]),
  ];
};
const note = (x: number, y: number, z: number, c: string) => [
  block(0.13, 0.012, 0.17, c, { pos: [x, y, z] }),
];

export function EmsHomeExtras() {
  const section = usePlay((s) => s.sectionId);
  const waiting = usePlay((s) => s.waitingFor);
  const [packed, setPacked] = useState(() => usePlay.getState().sectionId !== "s01-hako");
  const [label, setLabel] = useState(false);
  useEffect(
    () =>
      onFx((id) => {
        if (id === "packed") setPacked(true);
        if (id === "label") setLabel(true);
      }),
    [],
  );
  const g = useMemo(
    () => ({
      open: openBox(),
      closed: closedBoxGeometry(),
      // 送れる 物（テーブルの 手前と おく）
      ok: merge([
        ...shirt(0, "#4f8fd0", -0.25),
        ...shirt(0.034, "#e3a23c", -0.25),
        ...bear(-0.02, 0, 0.22),
        ...note(-0.13, 0, 0.27, "#3f8f6a"),
        ...note(-0.13, 0.013, 0.27, "#c2577a"),
        ...note(-0.13, 0.026, 0.27, "#3a64a0"),
      ]),
      inside: merge([
        ...shirt(0.13, "#e3a23c", -0.03),
        ...bear(0.09, 0.09, 0.05),
        block(0.11, 0.05, 0.13, "#3a64a0", { pos: [-0.1, 0.1, 0.03] }),
      ]),
      // 送れない 物（スプレー・電池・香水）
      ng: merge([
        cyl(0.026, 0.15, "#4fb3a6", { pos: [0.13, 0.075, 0.26] }, 12),
        cyl(0.014, 0.03, "#ffffff", { pos: [0.13, 0.165, 0.26] }, 10),
        block(0.075, 0.025, 0.14, "#2f3440", { pos: [0.13, 0, -0.27] }),
        box(0.02, 0.005, 0.006, "#7ff6a0", { pos: [0.115, 0.026, -0.215] }),
        block(0.05, 0.06, 0.03, "#f3b6cf", { pos: [0.07, 0, 0.32] }),
        cyl(0.011, 0.03, "#d9b45a", { pos: [0.07, 0.075, 0.32] }, 10),
      ]),
    }),
    [],
  );
  useEffect(
    () => () => {
      for (const x of Object.values(g)) x.dispose();
    },
    [g],
  );
  // 送った あとの 日は、テーブルに 何も 無い
  if (section === "s04-shiraberu") return null;
  return (
    <group position={BOX_POS}>
      <Interactable
        id="ems-box"
        approach={[-0.35, 0.1]}
        marker={[BOX_POS[0], BOX_POS[1] + 0.5, BOX_POS[2]]}
        disabled={waiting !== "click:ems-box"}
      >
        <mesh geometry={label ? g.closed : g.open} material={FLAT} />
        <mesh position={[0, 0.12, 0]}>
          <boxGeometry args={[0.5, 0.36, 0.5]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </Interactable>
      {label && <EmsLabel />}
      {!label && packed && <mesh geometry={g.inside} material={FLAT} raycast={() => null} />}
      {!packed && <mesh geometry={g.ok} material={FLAT} raycast={() => null} />}
      <mesh geometry={g.ng} material={FLAT} raycast={() => null} />
    </group>
  );
}
