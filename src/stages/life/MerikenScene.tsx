import { useCallback, useMemo } from "react";
import type * as THREE from "three";
import { block, box, cyl, FLAT, merge } from "@/factory/kit";
import { Many, SkyDome } from "@/factory/props";
import { t } from "@/lib/t";
import { HitBox, TextPanel } from "@/stages/life/weekend-parts";
import { usePlay } from "@/stages/play-store";
import { bud, pool, random, type PaintFloor, type Parts } from "@/stages/travel-art/drawing";
import { Surface } from "@/stages/travel-art/surfaces";
import { Crowd } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WordSpot } from "@/three/WordSpot";
import { Lights, Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";

/**
 * メリケンパークの 震災の 記録（週末の 神戸。docs/design/13_週ごとの並び.md §16）。
 * 3まいの 板を 読む → 地震で こわれた ままの 岸を 見る → 海を しばらく 見る。
 * 静かに 読む 場面なので、質問・判定・得点・お祝いの 音・豆知識を 置かない。
 * こわれた 岸の 形は 作り物（「約60m を そのまま 残して いる」という 事実は docs/research/神戸.md）。
 *
 * 台本との 約束:
 *   地点: start  アップ: ita-1・ita-2・ganpeki・ita-3・umi
 *   押せる 物: ita-1・ita-2・ita-3・umi
 */

const WALK: Rect = { minX: -3.0, maxX: 7.0, minZ: -8.4, maxZ: 8.2 };
const EDGE_Z = -9.2;
const SEA_Y = -1.5;
/** こわれた 岸（さくの むこう。左）。 */
const RUIN = { x0: -13.5, x1: -4.0, z0: -9.0, z1: 6.5 };

const ITA: Record<1 | 2 | 3, { pos: V3; yaw: number }> = {
  1: { pos: [5.4, 1.5, 3.4], yaw: -0.6 },
  2: { pos: [-1.8, 1.5, -0.2], yaw: 0.6 },
  3: { pos: [3.9, 1.5, -5.0], yaw: -0.4 },
};
const ITA_SIZE: [number, number] = [2.5, 1.45];

/** 板の 正面の 写し方。 */
function shotOf(n: 1 | 2 | 3) {
  const { pos, yaw } = ITA[n];
  return {
    pos: [pos[0] + Math.sin(yaw) * 2.7, 1.5, pos[2] + Math.cos(yaw) * 2.7] as V3,
    look: [pos[0], 1.28, pos[2]] as V3,
    fov: 46,
  };
}

export function MerikenScene() {
  useSceneLayout({
    anchors: { start: { pos: [1.4, 0, 7.2], yaw: Math.PI } },
    walk: [WALK],
    blocks: ([1, 2, 3] as const).map((n) => ({
      minX: ITA[n].pos[0] - 1.1,
      maxX: ITA[n].pos[0] + 1.1,
      minZ: ITA[n].pos[2] - 0.8,
      maxZ: ITA[n].pos[2] + 0.8,
    })),
    shots: {
      "ita-1": shotOf(1),
      "ita-2": shotOf(2),
      "ita-3": shotOf(3),
      ganpeki: { pos: [-2.6, 2.7, 5.4], look: [-8.6, -0.7, -2.6], fov: 58 },
      umi: { pos: [1.4, 1.9, -5.6], look: [1.8, 1.2, -40], fov: 56 },
    },
    camera: { mode: "follow", distance: 4.6, height: 1.9 },
    bounds: { minX: -4, maxX: 10, minZ: -9, maxZ: 11.5, maxY: 6 },
    showPlayer: true,
  });

  const waiting = usePlay((s) => s.waitingFor);
  const on = (id: string) => waiting === `click:${id}`;
  const quay = useMemo(() => quayGeometry(), []);
  const ruin = useMemo(() => ruinGeometry(), []);
  const far = useMemo(() => harbourGeometry(), []);
  const floor = useCallback<PaintFloor>((ctx) => paintFloor(ctx), []);
  const moorings = useMemo(
    () => [0.2, 3.6, 7.0].map((x) => ({ p: [x, 0, EDGE_Z + 0.35] as V3, r: 0, s: 0.8 })),
    [],
  );

  return (
    <>
      <Lights preset="day" />
      {/* 明るすぎない 空（静かな 場面） */}
      <SkyDome top="#7fb4da" bottom="#f3f4ef" clouds={0.6} sun="#fbeed6" />
      <mesh geometry={far} material={FLAT} raycast={() => null} />
      <mesh geometry={quay} material={FLAT} raycast={() => null} />
      <mesh geometry={ruin} material={FLAT} raycast={() => null} />
      <Surface draw={floor} extent={[-3.6, EDGE_Z, 14, 13]} y={0.012} />
      <WalkSurface size={[12, 18]} center={[2, 0]} />
      <Many url="kobe/mooring" at={moorings} />

      {([1, 2, 3] as const).map((n) => {
        const { pos, yaw } = ITA[n];
        return (
          <Interactable
            key={n}
            id={`ita-${n}`}
            approach={[pos[0] + Math.sin(yaw) * 1.8, pos[2] + Math.cos(yaw) * 1.8]}
            marker={[pos[0], 2.6, pos[2]]}
            disabled={!on(`ita-${n}`)}
          >
            <TextPanel
              position={pos}
              rotationY={yaw}
              size={ITA_SIZE}
              title={t(`kobe.ita${n}.title`)}
              titleH={0.27}
              head="#33424f"
              bg="#f4f4f0"
              frame="#59656f"
              lines={[
                ...(n === 1 ? [{ text: t("kobe.ita1.name"), k: 1.05 }] : []),
                { text: t(`kobe.ita${n}.a`) },
                { text: t(`kobe.ita${n}.b`) },
                { text: t(`kobe.ita${n}.c`) },
              ]}
            />
          </Interactable>
        );
      })}
      <WordSpot
        word="kiroku"
        position={[ITA[3].pos[0], ITA[3].pos[1] + 0.52, ITA[3].pos[2] + 0.04]}
        size={[1.4, 0.3]}
        rotationY={ITA[3].yaw}
      />

      <Interactable
        id="umi"
        approach={[1.0, EDGE_Z + 1.5]}
        marker={[1.4, 1.5, EDGE_Z + 0.6]}
        disabled={!on("umi")}
      >
        <HitBox position={[1.8, 0.8, EDGE_Z + 0.3]} size={[8, 1.6, 0.4]} />
      </Interactable>

      <Crowd
        people={[
          { pos: [6.6, 0, -7.4], yaw: Math.PI, casual: true, holding: null },
          { pos: [5.9, 0, -7.6], yaw: Math.PI, casual: true, holding: null },
        ]}
      />
      <Ready />
    </>
  );
}

// ── 形 ─────────────────────────────

const CONCRETE = "#c4c2ba";
const CONCRETE_D = "#a3a29b";

/** 今の 岸（地面・海がわの ふち・さく・ベンチ・街灯）。 */
function quayGeometry(): THREE.BufferGeometry {
  const p: Parts = [
    // 地面（こわれた 岸の 所は あける）
    block(40, 3, 40, "#cfcac0", { pos: [16.4, -3.03, EDGE_Z + 20] }),
    block(20, 3, 26, "#cfcac0", { pos: [-13.6, -3.03, RUIN.z1 + 13] }),
    block(40, 0.24, 0.5, CONCRETE_D, { pos: [16.4, 0, EDGE_Z + 0.25] }),
    block(0.4, 0.2, RUIN.z1 - EDGE_Z, CONCRETE_D, { pos: [-3.4, 0, (RUIN.z1 + EDGE_Z) / 2] }),
    block(10.4, 0.2, 0.4, CONCRETE_D, { pos: [-8.6, 0, RUIN.z1 + 0.2] }),
  ];
  // こわれた 岸の まわりの さく
  const rail = (x0: number, z0: number, x1: number, z1: number) => {
    const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.5);
    for (let i = 0; i <= n; i += 1)
      p.push(
        cyl(
          0.035,
          1.0,
          "#6b7680",
          { pos: [x0 + ((x1 - x0) * i) / n, 0.6, z0 + ((z1 - z0) * i) / n] },
          8,
        ),
      );
    for (const y of [0.55, 0.82, 1.1])
      p.push(
        box(Math.abs(x1 - x0) + 0.05, 0.045, Math.abs(z1 - z0) + 0.05, "#7d8892", {
          pos: [(x0 + x1) / 2, y, (z0 + z1) / 2],
        }),
      );
  };
  rail(-3.4, EDGE_Z + 0.2, -3.4, RUIN.z1);
  rail(-13.6, RUIN.z1 + 0.2, -3.4, RUIN.z1 + 0.2);
  // まっすぐな 街灯（今の 岸）
  for (const [x, z] of [
    [8.4, 0.6],
    [8.4, -7.6],
    [-3.9, 8.6],
  ] as const) {
    p.push(cyl(0.07, 4.2, "#4a555f", { pos: [x, 2.1, z] }, 10));
    p.push(cyl(0.16, 0.4, "#4a555f", { pos: [x, 0.2, z] }, 12));
    p.push(bud(x, 4.4, z, 0.24, 0.28, 0.24, "#fdf6df"));
  }
  // ベンチ
  p.push(box(1.7, 0.07, 0.45, "#9a7250", { pos: [8.2, 0.45, -3.0], rot: [0, Math.PI / 2, 0] }));
  for (const z of [-3.6, -2.4]) p.push(block(0.4, 0.42, 0.1, "#59656f", { pos: [8.2, 0, z] }));
  return merge(p);
}

/** 地震で こわれた ままの 岸（われて かたむいた コンクリート・入って きた 水）。 */
function ruinGeometry(): THREE.BufferGeometry {
  const cx = (RUIN.x0 + RUIN.x1) / 2;
  const cz = (RUIN.z0 + RUIN.z1) / 2;
  const w = RUIN.x1 - RUIN.x0;
  const d = RUIN.z1 - RUIN.z0;
  const p: Parts = [
    box(w + 1.2, 0.1, d + 1.2, "#5d93a8", { pos: [cx, SEA_Y - 0.02, cz - 0.3] }),
    // まわりの かべ
    block(0.3, 3, d + 0.4, CONCRETE_D, { pos: [RUIN.x1 + 0.15, -3, cz] }),
    block(w, 3, 0.3, CONCRETE_D, { pos: [cx, -3, RUIN.z1 + 0.1] }),
    block(0.5, 3.1, d + 0.4, CONCRETE_D, { pos: [RUIN.x0 - 0.2, -3, cz] }),
  ];
  // かたむいて しずんだ 大きい 板（z の 順に 少しずつ ずれる）
  const rnd = random(117);
  for (let i = 0; i < 5; i += 1) {
    const z = RUIN.z1 - 1.7 - i * 2.9;
    const tilt = -0.1 - rnd() * 0.16;
    p.push(
      box(4.4, 0.55, 2.65, i % 2 ? CONCRETE : "#b9b7ae", {
        pos: [RUIN.x1 - 2.6 - rnd() * 0.5, -0.95 - rnd() * 0.25, z],
        rot: [(rnd() - 0.5) * 0.18, (rnd() - 0.5) * 0.12, -tilt * 1.4],
      }),
    );
    p.push(
      box(3.0, 0.6, 2.4, CONCRETE_D, {
        pos: [RUIN.x0 + 2.4 + rnd() * 0.6, -1.25 - rnd() * 0.2, z + 0.3],
        rot: [(rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3, tilt * 1.6],
      }),
    );
  }
  // われた 石
  for (let i = 0; i < 46; i += 1) {
    const s = 0.12 + rnd() * 0.3;
    p.push(
      box(s * 1.6, s, s * 1.3, rnd() > 0.5 ? CONCRETE : "#98968d", {
        pos: [
          RUIN.x0 + 0.8 + rnd() * (w - 1.6),
          -1.15 + rnd() * 0.35,
          RUIN.z0 + 0.8 + rnd() * (d - 1.4),
        ],
        rot: [rnd(), rnd() * 3, rnd()],
      }),
    );
  }
  return merge(p);
}

/** 海・むこうの 岸・ゆっくりした 船・遠くの 山。 */
function harbourGeometry(): THREE.BufferGeometry {
  const p: Parts = [
    box(600, 0.1, 400, "#58a3c0", { pos: [0, SEA_Y - 0.06, EDGE_Z - 199.8] }),
    // こわれた 岸の 左の 海
    box(120, 0.1, 16.4, "#58a3c0", { pos: [-73.8, SEA_Y - 0.06, -1.2] }),
    box(300, 0.1, 90, "#8fbdcf", { pos: [0, SEA_Y, -190] }),
    box(200, 2.6, 8, "#b9beba", { pos: [-20, SEA_Y + 0.6, -120] }),
  ];
  const rnd = random(1997);
  for (let i = 0; i < 26; i += 1) {
    const h = 3 + rnd() * 9;
    p.push(
      block(3 + rnd() * 5, h, 5, ["#d9dfe2", "#cfd7dc", "#e2e0d8"][i % 3]!, {
        pos: [-95 + i * 7 + rnd() * 3, SEA_Y + 1.8, -121],
      }),
    );
  }
  for (const [x, wd, h] of [
    [-110, 80, 17],
    [10, 90, 13],
    [120, 80, 19],
  ] as const)
    p.push(bud(x, SEA_Y - 2, -210, wd, h, 14, "#a3bfca"));
  // 白い 船
  const s: V3 = [15, SEA_Y, -52];
  p.push(box(17, 2.2, 4, "#f7f8f8", { pos: [s[0], s[1] + 1.0, s[2]] }));
  p.push(
    box(2.9, 2.2, 2.9, "#f7f8f8", {
      pos: [s[0] - 8.5, s[1] + 1.0, s[2]],
      rot: [0, Math.PI / 4, 0],
    }),
  );
  p.push(box(17.2, 0.3, 4.1, "#38648a", { pos: [s[0], s[1] + 0.5, s[2]] }));
  p.push(box(10, 1.6, 3.2, "#eef1f2", { pos: [s[0] + 1.6, s[1] + 2.9, s[2]] }));
  p.push(box(9, 0.6, 3.3, "#7fa3b8", { pos: [s[0] + 1.6, s[1] + 3.0, s[2]] }));
  p.push(cyl(0.7, 1.8, "#d8d2c4", { pos: [s[0] + 3, s[1] + 4.6, s[2]] }, 14));
  // 海の 光（細い 線）
  for (let i = 0; i < 90; i += 1)
    p.push(
      box(1.5 + rnd() * 4, 0.02, 0.12, "#a9d0de", {
        pos: [(rnd() - 0.5) * 90, SEA_Y + 0.02, -13 - rnd() * 75],
      }),
    );
  return merge(p);
}

/** 今の 岸の 石の 床。 */
function paintFloor(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "#c2bdb2";
  ctx.fillRect(-3.6, EDGE_Z, 18, 23);
  const rnd = random(46);
  const tones = ["#d8d4ca", "#dfdbd2", "#d1cdc3"];
  for (let r = 0; r < 24; r += 1)
    for (let c = 0; c < 18; c += 1) {
      ctx.fillStyle = tones[Math.floor(rnd() * 3)]!;
      ctx.fillRect(-3.6 + c + 0.015, EDGE_Z + r + 0.015, 0.97, 0.97);
    }
  for (const n of [1, 2, 3] as const)
    pool(ctx, ITA[n].pos[0], ITA[n].pos[2], 1.5, 0.9, "#4a4a4870");
}
