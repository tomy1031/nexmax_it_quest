import { useEffect, useMemo } from "react";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { ArtQuads, type ArtItem } from "@/factory/art";
import { block, box, cyl, FLAT, merge, ring } from "@/factory/kit";
import { Prop, SkyDome } from "@/factory/props";
import { tactile } from "@/factory/room-finish";
import {
  LightSheet,
  Lit,
  PolishedFloor,
  type CeilingPlan,
  type Front,
} from "@/factory/station-finish";
import { TownBackdrop } from "@/factory/town-backdrop";
import { AR_RUBY } from "@/factory/text-canvas";
import { playSfx } from "@/lib/audio";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { onFx } from "@/stages/events";
import { Board } from "@/stages/life/InariScene";
import { fitRuby } from "@/stages/life/weekend-draw";
import { HitBox } from "@/stages/life/weekend-parts";
import { usePlay } from "@/stages/play-store";
import { b, bud, pool, terrazzo, type Parts } from "@/stages/travel-art/drawing";
import { crown, shade } from "@/stages/travel-art/garden";
import { Detail } from "@/stages/travel-art/surfaces";
import { Crowd, Walkers } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { WordSpot } from "@/three/WordSpot";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";
import { walkTo } from "@/three/player";

/**
 * 大阪の 駅前の 広場（週末の 神戸。docs/design/13_週ごとの並び.md §16）。
 * 阪急・阪神・JR の 表を 読む（神戸の 駅の 名前が「神戸三宮」と「三ノ宮」で ちがう）→ 阪急の 入口を さがす（阪急と 阪神は 字が にて いる）。
 * 3つの 入口が 1つの 広場に ならぶ 形は、くらべる ために 作った 物（本物の 梅田では はなれて いる）。
 * 駅の 名前の 出どころは docs/research/神戸.md。ねだん・時間・のりばの 番号は 書かない。
 *
 * 台本との 約束:
 *   地点: start  アップ: hyo
 *   押せる 物: hyo・iri-hankyu・iri-hanshin・iri-jr（入口）
 *   演出（fx）: go-iri
 */

const WALK: Rect = { minX: -9, maxX: 9, minZ: -5.6, maxZ: 7.4 };
const HYO: V3 = [0, 1.72, 0.2];
const HYO_SIZE: [number, number] = [3.3, 1.9];
const TITLE_H = 0.2;
const GATE_Z = -6.4;

const LINES = [
  { id: "hanshin", x: -6, color: "#1f4f8f", from: "umeda", to: "kobesannomiya" },
  { id: "hankyu", x: 0, color: "#6b2438", from: "umeda", to: "kobesannomiya" },
  { id: "jr", x: 6, color: "#1c6fb8", from: "osaka", to: "sannomiya" },
] as const;
/** 入口の 中の 明るい 駅（同じ 絵を、左右を 返したり 切りとる 所を 変えたり して 3つに 使う）。 */
const INSIDE: ArtItem[] = LINES.map((l, i) => ({
  at: [l.x, 1.47, GATE_Z - 1.27],
  size: [3.5, 2.92],
  crop: (
    [
      [0, 0, 1, 1],
      [0.06, 0.04, 0.94, 0.92],
      [1, 0, 0, 1],
    ] as const
  )[i]!.slice() as [number, number, number, number],
}));
/** 表の 行の 順番。 */
const ROWS = ["hankyu", "hanshin", "jr"] as const;

export function KobeEkiScene() {
  useSceneLayout({
    anchors: { start: { pos: [0, 0, 5.4], yaw: Math.PI } },
    walk: [WALK],
    blocks: [{ minX: -1.8, maxX: 1.8, minZ: HYO[2] - 0.35, maxZ: HYO[2] + 0.3 }],
    shots: { hyo: { pos: [0, 1.6, 3.7], look: [0, 1.22, 0], fov: 50 } },
    camera: { mode: "follow", distance: 4.8, height: 2.0, yaw: 0 },
    bounds: { minX: -10, maxX: 10, minZ: -7, maxZ: 10, maxY: 8 },
    showPlayer: true,
  });

  const waiting = usePlay((s) => s.waitingFor);
  const on = (id: string) => waiting === `click:${id}`;
  useEffect(
    () =>
      onFx((id) => {
        if (id !== "go-iri") return;
        playSfx("pi");
        walkTo(0, GATE_Z + 1.0);
      }),
    [],
  );
  const low = useSettings((st) => st.quality) === "low";
  const station = useMemo(() => stationGeometry(low), [low]);
  const frame = useMemo(
    () =>
      merge([
        box(HYO_SIZE[0] + 0.12, HYO_SIZE[1] + 0.12, 0.08, "#55606e", { pos: [0, 0, -0.05] }),
        ...[-1, 1].map((s) =>
          box(0.1, HYO[1], 0.1, "#55606e", { pos: [s * 1.45, -HYO[1] / 2, -0.12] }),
        ),
      ]),
    [],
  );

  return (
    <>
      <MorningSun />
      <SkyDome />
      <TownBackdrop
        kind="city"
        near={33}
        far={92}
        ground="#d8d3ca"
        landmark="wheel"
        landmarkAt={318}
        seed={9}
      />
      <mesh geometry={station} material={FLAT} raycast={() => null} />
      <Lit make={facadeLights} />
      <ArtQuads name="station-inside" items={INSIDE} />
      <Detail make={trees} />
      <PolishedFloor
        draw={paintFloor}
        extent={[-14, -7, 14, 12]}
        y={0.012}
        plan={SKY_PLAN}
        front={FACADE}
      />
      <WalkSurface size={[20, 16]} center={[0, 1]} />

      {/* 3つの 会社の 表 */}
      <Interactable
        id="hyo"
        approach={[0, HYO[2] + 2.0]}
        marker={[0, 2.95, HYO[2]]}
        disabled={!on("hyo")}
      >
        <group position={HYO}>
          <mesh geometry={frame} material={FLAT} />
          <CanvasPanel
            width={HYO_SIZE[0]}
            height={HYO_SIZE[1]}
            ppm={380}
            fontText={ROWS.map((r) => t(`kobe.co.${r}`)).join("") + t("kobe.hyo.title")}
            draw={drawTable}
          />
        </group>
      </Interactable>
      <WordSpot word="kanban" position={[0, HYO[1] + 0.76, HYO[2] + 0.03]} size={[2.2, 0.32]} />

      {/* 3つの 入口（看板の 字を 読んで えらぶ） */}
      {LINES.map((l) => (
        <group key={l.id}>
          <Board
            position={[l.x, 3.55, GATE_Z + 0.5]}
            size={[3.4, 0.86]}
            text={t(`kobe.sign.${l.id}`)}
            bg={l.color}
            fg="#ffffff"
          />
          <Interactable
            id={`iri-${l.id}`}
            approach={[l.x, GATE_Z + 1.1]}
            marker={[l.x, 2.55, GATE_Z + 0.6]}
            disabled={!on("iri-hankyu")}
          >
            <HitBox position={[l.x, 2.0, GATE_Z + 0.3]} size={[3.6, 4.0, 0.7]} />
          </Interactable>
        </group>
      ))}

      <Prop url="station/bench" position={[8.3, 0, 3.6]} rotationY={-Math.PI / 2} />
      <Prop url="station/clock" position={[-3.4, 0, -4.6]} />
      <Crowd
        people={[
          { pos: [3.5, 0, 0.8], yaw: -2.0, casual: true, holding: "phone" },
          { pos: [-5.0, 0, 1.6], yaw: 0.7, casual: true, holding: null },
          { pos: [-4.2, 0, 2.0], yaw: -1.9, casual: true, holding: "coffee" },
        ]}
      />
      <Walkers
        people={[
          { from: [-8.2, -2.6], to: [8.2, -2.4], speed: 1.2, at: 0.2, casual: true },
          { from: [8.4, -3.8], to: [-8.4, -4.0], speed: 1.1, at: 0.45, casual: true },
          { from: [6.0, 6.6], to: [6.0, -5.2], speed: 1.0, at: 0.35, casual: true },
        ]}
      />
      <Ready />
    </>
  );
}

/** みがいた 石の 広場に うつる 空と、正面の 建物（3つの 入口・2階の 窓）。 */
const SKY_PLAN: CeilingPlan = {
  extent: [-40, -40, 40, 40],
  h: 14,
  sky: "#d8ecf8",
  draw: (ctx) => {
    ctx.fillStyle = "#5f7f98";
    ctx.fillRect(-40, -40, 80, 80);
  },
};
const FACADE: Front = {
  z: GATE_Z - 1.3,
  extent: [-12, 0, 12, 7.9],
  k: 0.5,
  draw: (ctx) => {
    ctx.fillStyle = "#f3e6d4";
    ctx.fillRect(-12, 0, 24, 8);
    ctx.fillStyle = "#c98a6c";
    ctx.fillRect(-12, 0, 24, 0.9);
    for (let i = 0; i < 12; i += 1) {
      ctx.fillStyle = i % 3 ? "#8cc6e4" : "#ffd894";
      ctx.fillRect(-10.2 + i * 1.86 - 0.6, 5.1, 1.2, 1.4);
    }
    for (const l of LINES) {
      ctx.fillStyle = l.color;
      ctx.fillRect(l.x - 2.2, 0, 4.4, 4.3);
      ctx.fillStyle = "#fff2cc";
      ctx.fillRect(l.x - 1.66, 0, 3.32, 2.94);
    }
  },
};

/** 朝の 日（左の 手前の 上から）。日の あたる 所は あたたかく、かげは 空の 青。 */
function MorningSun() {
  return (
    <>
      <hemisphereLight args={["#ecf4ff", "#f2e2d4", 2.12]} />
      <directionalLight position={[-8, 12, 8.5]} intensity={3.0} color="#fff0d2" />
      <ambientLight intensity={0.74} color="#fff1e6" />
    </>
  );
}

/**
 * 建物の 光る 所: 2階の 窓（空が うつる ガラスと、あたたかい 部屋の 明かり）・入口の 天井の 明かり・
 * 入口の 上の 細い 明かり・時計の 文字ばん。
 */
function facadeLights(): LightSheet {
  const L = new LightSheet();
  const face = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    c: string | readonly string[],
  ) =>
    L.quad(
      [
        [x - w / 2, y - h / 2, z],
        [x + w / 2, y - h / 2, z],
        [x + w / 2, y + h / 2, z],
        [x - w / 2, y + h / 2, z],
      ],
      c,
    );
  for (let i = 0; i < 12; i += 1) {
    const x = -10.2 + i * 1.86;
    const z = GATE_Z - 1.292;
    const lit = i % 3 === 0;
    face(
      x,
      5.8,
      z,
      1.22,
      1.42,
      lit
        ? ["#ffc877", "#ffd894", "#fff0c8", "#ffe3a8"]
        : ["#6fb2d8", "#8cc6e4", "#e2f4fc", "#b8dff2"],
    );
    // ガラスの ななめの 光
    L.quad(
      [
        [x - 0.42, 5.12, z + 0.004],
        [x - 0.18, 5.12, z + 0.004],
        [x + 0.34, 6.48, z + 0.004],
        [x + 0.1, 6.48, z + 0.004],
      ],
      lit ? "#fff4d6" : "#d3edf9",
    );
  }
  for (const l of LINES) {
    L.down(l.x, 2.884, GATE_Z - 0.8, 3.24, 0.98, ["#ffe9bd", "#ffe9bd", "#fff8e6", "#fff8e6"]);
    face(l.x, 2.925, GATE_Z + 0.412, 3.4, 0.07, "#fff1cc");
  }
  return L;
}

function drawTable(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  const th = h * TITLE_H;
  ctx.fillStyle = "#2f3f5c";
  ctx.fillRect(0, 0, w, th);
  fitRuby(ctx, t("kobe.hyo.title"), w / 2, th * 0.8, w * 0.8, {
    size: th * 0.5,
    color: "#ffffff",
    rubyColor: AR_RUBY,
    align: "center",
  });
  // 行の 高さ（4行 ＋ 下の あき 0.12）
  const step = (h - th) / 4.12;
  const cols = [w * 0.15, w * 0.45, w * 0.8] as const;
  const cell = (text: string, col: number, row: number, k: number, color: string, ruby: string) =>
    fitRuby(ctx, text, cols[col]!, th + step * (row + 0.84), w * (col ? 0.32 : 0.24), {
      size: step * k,
      color,
      rubyColor: ruby,
      align: "center",
    });
  ctx.fillStyle = "#e6ebf2";
  ctx.fillRect(0, th, w, step * 1.04);
  (["company", "from", "to"] as const).forEach((c, i) =>
    cell(t(`kobe.hyo.${c}`), i, 0, 0.34, "#2a2523", "#0a6bd6"),
  );
  ROWS.forEach((id, i) => {
    const l = LINES.find((x) => x.id === id)!;
    const y = th + step * (i + 1.08);
    ctx.fillStyle = l.color;
    ctx.fillRect(w * 0.02, y + step * 0.06, w * 0.26, step * 0.88);
    cell(t(`kobe.co.${id}`), 0, i + 1.06, 0.42, "#ffffff", AR_RUBY);
    cell(t(`kobe.st.${l.from}`), 1, i + 1.06, 0.42, "#2a2523", "#0a6bd6");
    cell(t(`kobe.st.${l.to}`), 2, i + 1.06, 0.48, "#8f2f4f", "#0a6bd6");
    // 矢印
    ctx.fillStyle = "#8b95a5";
    ctx.beginPath();
    ctx.moveTo(w * 0.605, y + step * 0.42);
    ctx.lineTo(w * 0.632, y + step * 0.58);
    ctx.lineTo(w * 0.605, y + step * 0.74);
    ctx.fill();
    ctx.fillStyle = "#cfd6e0";
    ctx.fillRect(0, y + step * 0.99, w, 2);
  });
}

/** 3つの 入口の 建物（色の ちがう 門）と、うしろの 町。 */
function stationGeometry(low: boolean) {
  const p: Parts = [
    block(56, 0.04, 56, "#e6dac6", { pos: [0, -0.06, 0] }),
    // うしろの 長い 建物
    block(23, 7.6, 4, "#fffaf1", { pos: [0, 0, GATE_Z - 3.4], surf: "stucco" }),
    box(23.4, 0.4, 4.6, "#d9b98d", { pos: [0, 7.7, GATE_Z - 3.4] }),
  ];
  // 2階の 窓: わく・ガラス・カーテン・まどの 台の 花（1つずつ 少し ちがう）
  for (let i = 0; i < 12; i += 1) {
    const x = -10.2 + i * 1.86;
    const z = GATE_Z - 1.36;
    p.push(
      box(1.42, 1.62, 0.1, "#fffaf0", { pos: [x, 5.8, z - 0.01], round: 0.03 }),
      box(0.06, 1.42, 0.05, "#fffaf0", { pos: [x, 5.8, z + 0.07] }),
      box(1.22, 0.05, 0.05, "#fffaf0", { pos: [x, 5.7, z + 0.07] }),
      box(1.56, 0.1, 0.24, "#d9b98d", { pos: [x, 4.98, z + 0.08], round: 0.03 }),
    );
    if (i % 2)
      for (const s of [-1, 1])
        p.push(box(0.2, 1.3, 0.03, "#fff6e6", { pos: [x + s * 0.5, 5.82, z + 0.075] }));
    else
      for (let k = -2; k <= 2; k += 1)
        p.push(bud(x + k * 0.24, 5.12, z + 0.12, 0.17, 0.13, 0.12, k % 2 ? "#f58ca5" : "#7fb868"));
  }
  for (const l of LINES) {
    // 門の はしら・上の はり・中の 明るい 通路と 改札
    for (const s of [-1, 1])
      p.push(block(0.5, 4.2, 1.6, l.color, { pos: [l.x + s * 1.95, 0, GATE_Z - 0.5] }));
    p.push(block(4.4, 1.3, 1.7, l.color, { pos: [l.x, 2.95, GATE_Z - 0.45] }));
    p.push(box(4.8, 0.12, 2.2, "#f5f1e8", { pos: [l.x, 4.32, GATE_Z - 0.3] }));
    // 門の うちがわの 木の わくと 天井の 明かり（中の 絵は INSIDE）
    for (const s of [-1, 1])
      p.push(box(0.1, 2.95, 1.0, "#cf9f6c", { pos: [l.x + s * 1.66, 1.48, GATE_Z - 0.8] }));
    p.push(box(3.3, 0.06, 1.0, "#fffaf0", { pos: [l.x, 2.92, GATE_Z - 0.8] }));
    for (const s of [-1, 1])
      p.push(box(0.54, 0.34, 1.64, "#fff3df", { pos: [l.x + s * 1.95, 0.17, GATE_Z - 0.5] }));
    for (let k = -1; k <= 1; k += 1) {
      const x = l.x + k * 1.05;
      p.push(
        block(0.24, 0.94, 0.9, "#f3efe6", {
          pos: [x, 0, GATE_Z - 0.7],
          round: 0.05,
          surf: "metal",
        }),
        block(0.27, 0.09, 0.94, "#b9a58d", { pos: [x, 0, GATE_Z - 0.7], round: 0.03 }),
        box(0.27, 0.06, 0.94, l.color, { pos: [x, 0.95, GATE_Z - 0.7], round: 0.028 }),
        box(0.17, 0.03, 0.24, "#8fd8ff", { pos: [x, 0.99, GATE_Z - 0.42], round: 0.012 }),
        // 前の 面の 通れる しるし（みどりの 光）
        box(0.15, 0.2, 0.02, "#2f4a68", { pos: [x, 0.62, GATE_Z - 0.246] }),
        box(0.1, 0.13, 0.02, "#7be0b4", { pos: [x, 0.62, GATE_Z - 0.238] }),
      );
    }
  }
  // 駅の 建物の かざり（れんがの こし・はしら・ガラスの ひさし・旗・花だん）
  const face = GATE_Z - 1.38;
  p.push(box(23.1, 0.9, 0.1, "#cf8a6c", { pos: [0, 0.45, face], surf: "brick" }));
  p.push(box(23.2, 0.12, 0.2, "#e2c9a8", { pos: [0, 0.95, face] }));
  for (let i = 0; i < 7; i += 1) {
    const x = -11.2 + i * 3.73;
    p.push(box(0.34, 7.4, 0.2, "#fbf6ec", { pos: [x, 3.7, face] }));
    p.push(box(0.5, 0.24, 0.3, "#d9b98d", { pos: [x, 7.36, face] }));
  }
  p.push(box(23.2, 0.2, 0.34, "#d9b98d", { pos: [0, 4.86, face] }));
  // 屋根の まん中の 時計の 塔
  p.push(box(3.4, 1.9, 2.6, "#fbf6ec", { pos: [0, 8.7, GATE_Z - 2.6] }));
  p.push(box(3.8, 0.3, 3, "#b9765c", { pos: [0, 9.75, GATE_Z - 2.6] }));
  p.push(
    cyl(0.68, 0.08, "#fffdf6", { pos: [0, 8.72, GATE_Z - 1.27], rot: [Math.PI / 2, 0, 0] }, 24),
  );
  p.push(ring(0.7, 0.07, "#b9765c", { pos: [0, 8.72, GATE_Z - 1.22] }, 24));
  p.push(box(0.07, 0.44, 0.03, "#4a4550", { pos: [0, 8.9, GATE_Z - 1.2] }));
  p.push(box(0.32, 0.07, 0.03, "#4a4550", { pos: [0.14, 8.72, GATE_Z - 1.2] }));
  // 広場の 旗と 花だん（歩く 所の 外）
  // （旗は 路線の 看板に 重ならない 両はしだけ）
  const flags = ["#e8755f", "#7f8fd0"];
  for (const [i, x] of [-10.4, 10.4].entries()) {
    p.push(cyl(0.06, 4.6, "#8b95a5", { pos: [x, 2.3, GATE_Z + 0.5] }));
    p.push(box(0.75, 1.9, 0.04, flags[i]!, { pos: [x + 0.42, 3.45, GATE_Z + 0.5] }));
    p.push(box(0.75, 0.3, 0.05, "#fffaf0", { pos: [x + 0.42, 2.75, GATE_Z + 0.5] }));
    p.push(block(1.9, 0.4, 0.8, "#c9a584", { pos: [x, 0, GATE_Z + 0.5] }));
    for (let k = 0; k < 9; k += 1)
      p.push(
        bud(
          x - 0.8 + k * 0.2,
          0.5 + (k % 2) * 0.05,
          GATE_Z + 0.42 + (k % 3) * 0.1,
          0.15,
          0.14,
          0.15,
          ["#7fb868", "#f58ca5", "#ffd27a", "#7fb868", "#ffffff"][k % 5]!,
        ),
      );
  }
  // 入口の あいだの、丸い 木の 鉢と 花
  for (const x of [-9.05, -3, 3, 9.05]) {
    const z = GATE_Z - 0.62;
    p.push(
      block(0.74, 0.56, 0.74, "#fbf6ec", { pos: [x, 0, z], round: 0.06, surf: "stone" }),
      cyl(0.045, 0.9, "#a9764b", { pos: [x, 1.0, z] }, low ? 5 : 8),
      bud(x, 1.78, z, 1.06, 1.06, 1.06, "#7fb868"),
    );
    if (low) continue;
    p.push(
      block(0.8, 0.07, 0.8, "#d9b98d", { pos: [x, 0.54, z], round: 0.02 }),
      bud(x - 0.16, 2.02, z + 0.16, 0.74, 0.66, 0.7, "#97cb7c"),
      ...[-0.2, 0, 0.2].map((d, i) =>
        bud(x + d, 0.66, z + 0.24 - (i % 2) * 0.1, 0.21, 0.17, 0.2, i % 2 ? "#ffd27a" : "#f58ca5"),
      ),
    );
  }
  for (const x of [-8.6, 8.6])
    p.push(cyl(0.95, 0.5, "#b8a994", { pos: [x, 0.25, 6.2] }, low ? 14 : 20));
  return merge(p);
}

function trees(low: boolean): Parts {
  const p: Parts = [];
  for (const [x, z] of [
    [-8.6, 6.2],
    [8.6, 6.2],
    [-11.8, -1.5],
    [11.8, -1.5],
  ] as const)
    crown(p, x, 2.9, z, 1.0, low, true);
  for (const x of [-10.6, 10.6])
    for (let z = -4; z <= 6; z += 2.5) p.push(b(x, 0.35, z, 0.12, 0.7, 0.12, "#7d8794"));
  return p;
}

function paintFloor(ctx: CanvasRenderingContext2D) {
  terrazzo(ctx, 14, 12, "#e4d5c1", 0);
  paving(ctx);
  for (const l of LINES) {
    // 入口の 前の 色の 帯と 点字の 板
    ctx.fillStyle = `${l.color}38`;
    ctx.fillRect(l.x - 1.7, GATE_Z + 0.4, 3.4, 1.5);
    // 入口から もれる あたたかい 明かり
    pool(ctx, l.x, GATE_Z + 0.5, 2.1, 2.6, "#ffe3a4b8");
    tactile(ctx, l.x, GATE_Z + 0.4, GATE_Z + 5.4, 0.4);
  }
  // 朝の 日の 光の 帯（まん中の 広場）と、木の 葉の かげ
  pool(ctx, -1, 4.2, 9, 5, "#fff3d670");
  for (let i = 0; i < 120; i += 1) {
    const s = i % 2 ? 1 : -1;
    const a = i * 2.4;
    const r = 0.25 + ((i * 7) % 23) * 0.085;
    pool(
      ctx,
      s * 8.6 + 1.3 + Math.cos(a) * r * 1.3,
      5.2 + Math.sin(a) * r,
      0.24 + (i % 4) * 0.07,
      0.2 + (i % 3) * 0.06,
      "#7f72a84d",
    );
  }
  pool(ctx, 0.3, HYO[2] - 0.2, 2.1, 0.6, "#4a443c70");
  for (const x of [-8.6, 8.6]) shade(ctx, x, 6.2, 1.4);
}

/** 広場の 石だたみ（大小の 四角い 石を 組んだ 形と、レンガ色の 細い 帯）。 */
function paving(ctx: CanvasRenderingContext2D) {
  // 2m の 組: 大きい 石 1つ・横長 1つ・たて長 1つ・小さい 石 1つ
  const set = [
    [0, 0, 1.2, 1.2],
    [1.2, 0, 0.8, 1.2],
    [0, 1.2, 1.2, 0.8],
    [1.2, 1.2, 0.8, 0.8],
  ] as const;
  const tones = ["#ecddc9", "#dfcfbb", "#e5d5bf", "#f1e5d3", "#d8c8b6"];
  for (let i = -7; i < 7; i += 1)
    for (let j = -4; j < 6; j += 1)
      set.forEach(([x, z, w, d], k) => {
        const c = tones[(((i * 7 + j * 11 + k * 3) % 5) + 5) % 5]!;
        const [px, pz] = [i * 2 + x, j * 2 + z];
        ctx.fillStyle = "#b3a294";
        ctx.fillRect(px, pz, w, d);
        ctx.fillStyle = c;
        ctx.fillRect(px + 0.02, pz + 0.02, w - 0.04, d - 0.04);
        ctx.fillStyle = "#ffffff55";
        ctx.fillRect(px + 0.02, pz + 0.02, w - 0.04, 0.03);
      });
  // レンガの 帯（たてと 横。広場を 大きく 区切る）
  const brick = (x: number, z: number, along: boolean) => {
    ctx.fillStyle = "#cfa58b";
    ctx.fillRect(x, z, along ? 0.4 : 0.36, along ? 0.36 : 0.4);
    ctx.fillStyle = (Math.round((x + z) * 5) & 1) === 0 ? "#e0b397" : "#d8a88c";
    ctx.fillRect(x + 0.012, z + 0.012, (along ? 0.4 : 0.36) - 0.024, (along ? 0.36 : 0.4) - 0.024);
  };
  for (const z of [-4.4, 2.2, 7.8]) for (let x = -14; x < 14; x += 0.4) brick(x, z, true);
  for (const x of [-9.4, -3.2, 2.84, 9.04]) for (let z = -7; z < 12; z += 0.4) brick(x, z, false);
}
