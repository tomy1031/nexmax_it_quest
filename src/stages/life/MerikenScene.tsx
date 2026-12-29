import { useCallback, useEffect, useMemo } from "react";
import * as THREE from "three";
import { Panorama } from "@/factory/art";
import { WaterPlane } from "@/factory/atmosphere";
import { block, box, cyl, FLAT, merge, paint } from "@/factory/kit";
import { Many, SkyDome } from "@/factory/props";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { HitBox, TextPanel } from "@/stages/life/weekend-parts";
import { usePlay } from "@/stages/play-store";
import { pool, random, type PaintFloor, type Parts } from "@/stages/travel-art/drawing";
import { SeaGlint, TravelSun } from "@/stages/travel-art/light";
import { waterRects } from "@/stages/travel-art/sun";
import { Surface } from "@/stages/travel-art/surfaces";
import { Crowd } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WordSpot } from "@/three/WordSpot";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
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
  const low = useSettings((s) => s.quality) === "low";
  const quay = useMemo(() => quayGeometry(low), [low]);
  const ruin = useMemo(() => ruinGeometry(), []);
  const far = useMemo(() => harbourGeometry(), []);
  const sea = useMemo(() => waterRects(SEA), []);
  useEffect(() => () => sea.dispose(), [sea]);
  useEffect(() => () => quay.dispose(), [quay]);
  const floor = useCallback<PaintFloor>((ctx) => paintFloor(ctx), []);
  const moorings = useMemo(
    () => [0.2, 3.6, 7.0].map((x) => ({ p: [x, 0, EDGE_Z + 0.35] as V3, r: 0, s: 0.8 })),
    [],
  );

  return (
    <>
      <TravelSun
        at={[-7, 7.5, 8]}
        color="#ffe6c6"
        power={3.1}
        sky="#cfdef6"
        ground="#ece0d2"
        air={1.95}
      />
      <fog attach="fog" args={["#ece8ea", 60, 330]} />
      {/* 朝の やさしい 空（上は うすい 青、海の 上は うすい もも色）。静かな 場面 */}
      <SkyDome
        top="#5fa6e0"
        mid="#bfe0f4"
        bottom="#ffeedd"
        clouds={0.42}
        cloudColor="#fff6ea"
        sun="#ffeccb"
      />
      <mesh geometry={far} material={FLAT} raycast={() => null} />
      <WaterPlane
        size={[1, 1]}
        shape={sea}
        position={[0, SEA_Y - 0.01, 0]}
        deep="#1f6fa6"
        shallow="#7fc2e2"
        wave={0.6}
        glitter={0.4}
      />
      <SeaGlint at={[1.8, SEA_Y + 0.02, -84]} size={[160, 146]} width={11} strength={0.95} />
      <Panorama
        name="horizon-port"
        radius={156}
        height={50}
        y={SEA_Y - 0.4}
        from={-110}
        to={110}
        repeat={3}
        tone="#f0e8e2"
      />
      <mesh geometry={quay} material={FLAT} raycast={() => null} />
      <mesh geometry={ruin} material={FLAT} raycast={() => null} />
      <Surface draw={floor} extent={[-3.6, EDGE_Z, 14, 13]} y={0.012} dark={0.5} />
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
              bright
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

const CONCRETE_D = "#aaa79d";
/** こわれた 岸（古くて こい 灰色・ぬれた 所・海の 草）。 */
const OLD = "#a29d92";
const OLD_D = "#837f76";
const WET = "#5f635e";
const ALGAE = "#7a9a63";
const RUST = "#b0623c";

/** 今の 岸（地面・海がわの ふち・さく・ベンチ・街灯）。 */
function quayGeometry(low: boolean): THREE.BufferGeometry {
  const p: Parts = [
    // 地面（こわれた 岸の 所は あける）
    block(40, 3, 40, "#d6d1c6", { pos: [16.4, -3.03, EDGE_Z + 20], surf: "concrete" }),
    block(20, 3, 26, "#d6d1c6", { pos: [-13.6, -3.03, RUIN.z1 + 13], surf: "concrete" }),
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
    p.push(paint(new THREE.SphereGeometry(0.25, 18, 14), "#fff8e2").translate(x, 4.46, z));
    p.push(cyl(0.13, 0.08, "#4a555f", { pos: [x, 4.23, z] }, 14));
    p.push(cyl(0.09, 0.06, "#4a555f", { pos: [x, 4.72, z] }, 14));
  }
  // 海の そばの 白い 花の 鉢（低く、しずかに ならべる）。岸の ふちの 上に のせて、歩く 所には 出さない
  const rnd = random(1995);
  const flower = (r: number, detail: number, color: string) =>
    paint(new THREE.IcosahedronGeometry(r, low ? 0 : detail), color, "leaf");
  for (const [x, z, along] of [
    [-3.27, 4.6, 0],
    [-3.27, 1.6, 0],
    [-3.27, -1.4, 0],
    [-3.27, -4.4, 0],
    [-1.5, EDGE_Z + 0.38, 1],
    [1.9, EDGE_Z + 0.38, 1],
    [5.3, EDGE_Z + 0.38, 1],
  ] as const) {
    const y = along ? 0.24 : 0.2;
    // 鉢の 長い 向きに u、はばの 向きに v
    const put = (g: THREE.BufferGeometry, u: number, up: number, v: number) =>
      p.push(g.translate(x + (along ? u : v), y + up, z + (along ? v : u)));
    p.push(
      block(along ? 1.5 : 0.2, 0.17, along ? 0.2 : 1.5, "#f1ece2", {
        pos: [x, y, z],
        surf: "stone",
      }),
    );
    // 葉の しげみの 上に、小さい 白い 花が たくさん さく（「かるい」では 数を へらして 大きめ）
    for (const [i, u] of [-0.5, 0, 0.5].entries())
      put(
        flower(1, 1, ["#7fb06c", "#8fbd7a", "#76a765"][i]!).scale(
          along ? 0.31 : 0.105,
          0.1,
          along ? 0.105 : 0.31,
        ),
        u,
        0.17,
        0,
      );
    const n = low ? 4 : 22;
    for (let i = 0; i < n; i += 1) {
      const u = -0.68 + ((i + 0.5) / n) * 1.36;
      const v = (rnd() - 0.5) * 0.15;
      const top =
        0.276 -
        Math.abs(v) * 0.42 -
        (0.5 + 0.5 * Math.cos((u / 0.5) * Math.PI * 2 + Math.PI)) * 0.045;
      put(
        flower(low ? 0.062 : 0.03 + rnd() * 0.012, 0, i % 5 === 2 ? "#eadff5" : "#ffffff"),
        u,
        top + rnd() * 0.02,
        v,
      );
    }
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
    // まわりの かべ
    block(0.3, 3, d + 0.4, OLD_D, { pos: [RUIN.x1 + 0.15, -3, cz], surf: "concrete" }),
    block(w, 3, 0.3, OLD_D, { pos: [cx, -3, RUIN.z1 + 0.1], surf: "concrete" }),
    block(0.5, 3.1, d + 0.4, OLD_D, { pos: [RUIN.x0 - 0.2, -3, cz], surf: "concrete" }),
    // 水ぎわの ぬれた 帯と 海の 草
    box(0.04, 0.34, d + 0.4, WET, { pos: [RUIN.x1 - 0.02, SEA_Y + 0.3, cz], surf: null }),
    box(0.05, 0.16, d + 0.4, ALGAE, { pos: [RUIN.x1 - 0.03, SEA_Y + 0.1, cz], surf: "leaf" }),
    box(w, 0.34, 0.04, WET, { pos: [cx, SEA_Y + 0.3, RUIN.z1 - 0.07], surf: null }),
    box(w, 0.16, 0.05, ALGAE, { pos: [cx, SEA_Y + 0.1, RUIN.z1 - 0.08], surf: "leaf" }),
  ];
  // かたむいて しずんだ 大きい 板（上は かわいた 灰色、下は ぬれた こい 色と 海の 草、われた 口に さびた 鉄の 棒）
  const rnd = random(117);
  const slab = (at: V3, size: V3, rot: V3, c: string, rods: boolean) => {
    const g: Parts = [
      box(...size, c, { surf: "concrete" }),
      box(size[0] * 0.985, size[1] * 0.42, size[2] * 0.99, WET, {
        pos: [0, -size[1] * 0.34, 0],
        surf: "concrete",
      }),
      box(size[0] * 1.004, 0.07, size[2] * 1.004, ALGAE, {
        pos: [0, -size[1] * 0.18, 0],
        surf: "leaf",
      }),
      // ひび
      box(size[0] * 0.5, 0.006, 0.035, OLD_D, {
        pos: [size[0] * 0.12, size[1] / 2, 0.15],
        rot: [0, 0.5, 0],
        surf: null,
      }),
      box(size[0] * 0.34, 0.006, 0.03, OLD_D, {
        pos: [-size[0] * 0.2, size[1] / 2, -0.12],
        rot: [0, -0.4, 0],
        surf: null,
      }),
    ];
    if (rods)
      for (let k = 0; k < 6; k += 1)
        g.push(
          cyl(
            0.022,
            0.5 + (k % 3) * 0.16,
            RUST,
            {
              pos: [-size[0] / 2 - 0.2, 0.02, -size[2] * 0.4 + (k * size[2] * 0.8) / 5],
              rot: [(k % 2 ? 1 : -1) * 0.22, 0, 1.571 + ((k * 7) % 5) * 0.09 - 0.18],
              surf: null,
            },
            7,
          ),
        );
    for (const x of g)
      p.push(
        x
          .rotateX(rot[0])
          .rotateY(rot[1])
          .rotateZ(rot[2])
          .translate(...at),
      );
  };
  for (let i = 0; i < 5; i += 1) {
    const z = RUIN.z1 - 1.7 - i * 2.9;
    const tilt = -0.1 - rnd() * 0.16;
    slab(
      [RUIN.x1 - 2.6 - rnd() * 0.5, -0.95 - rnd() * 0.25, z],
      [4.4, 0.55, 2.65],
      [(rnd() - 0.5) * 0.18, (rnd() - 0.5) * 0.12, -tilt * 1.4],
      i % 2 ? OLD : "#b3aea2",
      true,
    );
    slab(
      [RUIN.x0 + 2.4 + rnd() * 0.6, -1.25 - rnd() * 0.2, z + 0.3],
      [3.0, 0.6, 2.4],
      [(rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.3, tilt * 1.6],
      OLD_D,
      false,
    );
  }
  // かたむいた 古い 街灯
  p.push(
    cyl(0.07, 3.6, "#6d7678", { pos: [-7.4, 0.5, -1.4], rot: [0.12, 0, 0.3] }, 10),
    paint(new THREE.SphereGeometry(0.2, 14, 10), "#dfe0d6").translate(-7.95, 2.3, -1.2),
  );
  // われた 石
  for (let i = 0; i < 46; i += 1) {
    const s = 0.12 + rnd() * 0.3;
    p.push(
      box(s * 1.6, s, s * 1.3, [OLD, OLD_D, "#b3aea2"][i % 3]!, {
        pos: [
          RUIN.x0 + 0.8 + rnd() * (w - 1.6),
          -1.15 + rnd() * 0.35,
          RUIN.z0 + 0.8 + rnd() * (d - 1.4),
        ],
        rot: [rnd(), rnd() * 3, rnd()],
        surf: "concrete",
      }),
    );
  }
  return merge(p);
}

/** 海の 遠い 所と、ゆっくりした 白い 船。むこう岸は 横長の 絵（horizon-port）。 */
function harbourGeometry(): THREE.BufferGeometry {
  const p: Parts = [];
  const s: V3 = [-1.6, SEA_Y, -50];
  const at = (x: number, y: number, z = 0): V3 => [s[0] + x, s[1] + y, s[2] + z];
  // 船の 体（前が とがる）
  const hull = new THREE.Shape([
    new THREE.Vector2(-8.6, -2),
    new THREE.Vector2(7, -2),
    new THREE.Vector2(9.6, 0),
    new THREE.Vector2(7, 2),
    new THREE.Vector2(-8.6, 2),
  ]);
  for (const [y, h, c] of [
    [-0.1, 0.7, "#3f7fb4"],
    [0.6, 1.5, "#ffffff"],
    [2.1, 0.12, "#3f7fb4"],
  ] as const)
    p.push(
      paint(new THREE.ExtrudeGeometry(hull, { depth: h, bevelEnabled: false }), c)
        .rotateX(-Math.PI / 2)
        .translate(...at(0, y)),
    );
  for (const [k, w0, w1] of [
    [0, -7.6, 4.8],
    [1, -6.6, 3.4],
    [2, -5.2, 2.4],
  ] as const) {
    const y = 2.2 + k * 1.05;
    p.push(
      box(w1 - w0, 1.0, 3.3 - k * 0.4, "#ffffff", { pos: at((w0 + w1) / 2, y + 0.5), surf: null }),
    );
    p.push(
      box(w1 - w0 + 0.3, 0.08, 3.5 - k * 0.4, "#dfe9ee", { pos: at((w0 + w1) / 2, y + 1.02) }),
    );
    for (let x = w0 + 0.45; x < w1 - 0.3; x += 0.62)
      p.push(box(0.36, 0.42, 3.34 - k * 0.4, "#6fb4d2", { pos: at(x, y + 0.55), surf: null }));
  }
  for (let x = -7.4; x < 6.4; x += 0.9)
    p.push(cyl(0.14, 4.06, "#6fb4d2", { pos: at(x, 1.35), rot: [1.571, 0, 0], surf: null }, 10));
  p.push(
    cyl(0.75, 1.9, "#f0805c", { pos: at(-2.6, 6.2) }, 18),
    cyl(0.77, 0.36, "#ffffff", { pos: at(-2.6, 6.4), surf: null }, 18),
    cyl(0.77, 0.3, "#3b5568", { pos: at(-2.6, 7.1), surf: null }, 18),
    cyl(0.05, 2.6, "#e6ecef", { pos: at(1.6, 6.4) }, 8),
  );
  return merge(p);
}

/** 海の 四角（[左 x, 右 x, おく z, 手前 z]）: 広い 海・こわれた 岸の 左の 海・こわれた 岸の 中の 水。 */
const SEA = [
  [-190, 190, -186, EDGE_Z + 0.2],
  [-134, RUIN.x0 - 0.1, EDGE_Z + 0.2, 7],
  [RUIN.x0 - 0.1, RUIN.x1 + 0.2, EDGE_Z + 0.2, RUIN.z1],
] as const;
/** 今の 岸の 床（海に そって、細長い 石と 木の 板の 帯を こうたいに）。 */
function paintFloor(ctx: CanvasRenderingContext2D) {
  const [x0, x1] = [-3.6, 14];
  ctx.fillStyle = "#c0b29c";
  ctx.fillRect(x0, EDGE_Z, x1 - x0, 23);
  const rnd = random(46);
  const stones = ["#efe5d5", "#e6dac8", "#f5ecdf", "#dfd2bf"];
  const woods = ["#d2a878", "#c89c6c", "#dab387", "#c09261"];
  const row = (z: number, d: number, len: number, tones: string[], gap: number) => {
    let x = x0 - rnd() * len;
    while (x < x1) {
      const w = len * (0.75 + rnd() * 0.5);
      ctx.fillStyle = tones[Math.floor(rnd() * 4)]!;
      ctx.fillRect(x + gap, z + gap, w - gap * 2, d - gap * 2);
      ctx.fillStyle = "#ffffff38";
      ctx.fillRect(x + gap, z + gap, w - gap * 2, 0.018);
      x += w;
    }
  };
  let z = EDGE_Z;
  for (let band = 0; z < EDGE_Z + 23; band += 1) {
    // 木の 板の 帯（ベンチの ある 海がわと、広場の まん中）
    if (band % 3 === 1) {
      ctx.fillStyle = "#8f6a48";
      ctx.fillRect(x0, z, x1 - x0, 1.32);
      for (let i = 0; i < 6; i += 1) row(z + i * 0.22, 0.22, 2.6, woods, 0.012);
      z += 1.32;
    } else {
      for (let i = 0; i < 4; i += 1) row(z + i * 0.46, 0.46, 1.25, stones, 0.012);
      z += 1.84;
    }
    // こい 石の 線
    ctx.fillStyle = "#8d959a";
    ctx.fillRect(x0, z, x1 - x0, 0.14);
    z += 0.14;
  }
  // 水の あとと、日の あたる 所
  for (let i = 0; i < 46; i += 1)
    pool(
      ctx,
      x0 + rnd() * (x1 - x0),
      EDGE_Z + rnd() * 23,
      0.8 + rnd() * 1.6,
      0.4 + rnd() * 0.7,
      i % 2 ? "#fffaf04c" : "#7f8a8c28",
    );
  // 海の 上の 朝の 光が、しずかに 岸へ のびる
  pool(ctx, 1.8, EDGE_Z + 1, 6.5, 8, "#ffdcaa80");
  pool(ctx, 1.8, EDGE_Z + 6, 3.4, 12, "#ffe8c270");
  for (const n of [1, 2, 3] as const)
    pool(ctx, ITA[n].pos[0], ITA[n].pos[2], 1.5, 0.9, "#4a4a4860");
}
