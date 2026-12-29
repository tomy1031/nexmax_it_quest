import { Suspense, useEffect, useMemo } from "react";
import * as THREE from "three";
import { WaterPlane } from "@/factory/atmosphere";
import { JpProp } from "@/factory/jp-props";
import { Foliage, type TreeAt } from "@/factory/foliage";
import { block, box, FLAT, merge, stairs } from "@/factory/kit";
import { Prop, SkyDome } from "@/factory/props";
import { TownBackdrop } from "@/factory/town-backdrop";
import { addWorldBoxUv, texturedFlatMaterial } from "@/factory/surface-textures";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { Board } from "@/stages/life/InariScene";
import { usePlay } from "@/stages/play-store";
import { pool, random, tiledRoof, type PaintFloor } from "@/stages/travel-art/drawing";
import { shade } from "@/stages/travel-art/garden";
import { Komorebi, TravelSun } from "@/stages/travel-art/light";
import { shadesOf, waterRects, type Shade } from "@/stages/travel-art/sun";
import { Surface } from "@/stages/travel-art/surfaces";
import { bindChosa } from "@/stages/ido/chosa-store";
import { ChosaLayer, Footprints } from "@/stages/ido/ChosaLayer";
import { QR_SIGN_Y, QrSign } from "@/stages/ido/QrSign";
import { ReleaseLayer, useSeal } from "@/stages/ido/ReleaseLayer";
import {
  GATE_HALF,
  GATE_Z,
  ROADS,
  SAKURAMON_D,
  SAKURAMON_Z,
  SPOTS,
  STAIRS,
  TENSHU_FRONT,
  TENSHU_Z,
  TREES,
  WALL_D,
  WALL_FRONT,
  WATER,
} from "@/stages/ido/castle-layout";
import { Crowd, Walkers } from "@/three/Crowd";
import { Interactable } from "@/three/Interactable";
import { OpeningShot } from "@/stages/OpeningShot";
import { tenshuGeometry } from "@/stages/ido/tenshu";
import type { CineKey } from "@/stages/ses/cinematic";
import { Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";

/**
 * ゲームの 中の 大阪城（自社開発 IDO）。入口の 広場（ido-shiru）と、門の 中（現地調査 ido-chosa。docs/design/19_案件の構成.md §24）。
 * 地図の データ（道・堀・階段・スポット）は castle-layout.ts。本物の 城の 写真・ロゴは 使わない。形は 工場の 箱で 軽く 作る
 * （石垣・建物・地面は それぞれ 1つの 形に まとめる）。社殿と 鳥居は 日本の 3D 素材（CC0）、松と 桜と 森は foliage.tsx、灯ろうは 前から 使って いる 物。
 * 進むのに 要る 字（大阪城・QR の 立て札・スポットの 名前・通る 人の 数）は 3D の 中に 書く（必ず守るルール10）。
 *
 * 台本との 約束:
 *   地点: gate（門の 前の 広場。門の 方を 向く）
 *   押せる 物: ido-sign（ido-shiru だけ。門の 前の 立て札の QR）・chosa-<スポット>（ido-chosa。castle-layout.ts の SPOTS）
 *   待つ 合図: ido:seen-all・ido:picked・ido:placed（chosa-store.ts）
 *   ido-release（場面2。§27）: 入口の 立て札の QR に シールが はって ある。押せる 物は ido-sign・hendy。fx seal-off で シールが 取れる
 *   アップ: ido-sign・hendy・ashiato（足あとの 道）・qr-reader（QR を 読む 観光客。5つ 置いた あと）
 */

const WALL_H = 3.4;
/** 門と 櫓の かわらの 色。 */
const TILE = "#5f7384";
/** ido-shiru の 立て札（QR）。広場の 右、門の 手前。+z（来る 人の 方）を 向く。 */
const SIGN: V3 = [2.7, 0, -1.2];
const SIGN_Y = QR_SIGN_Y;

const WALK: Rect[] = [
  // 入口の 広場（堀の 手前まで）
  { minX: -9, maxX: 9, minZ: -0.8, maxZ: 10.5 },
  // 堀の 間の 土の 橋
  { minX: -3.4, maxX: 3.4, minZ: WALL_FRONT + 0.3, maxZ: -0.8 },
  // 大手門の 中
  { minX: -1.3, maxX: 1.3, minZ: GATE_Z - WALL_D / 2 - 0.3, maxZ: WALL_FRONT + 0.3 },
  // 門の 中の 広い 所（天守閣の 前まで）
  { minX: -11.5, maxX: 11.5, minZ: TENSHU_FRONT + 0.2, maxZ: GATE_Z - WALL_D / 2 - 0.2 },
];

/** 着いた ときの 見せ場: 石垣の 上から 天守閣を 見て、門の 前の 広場まで 下りて くる。 */
const OPENING: CineKey[] = [
  { t: 0, pos: [9.5, 13, -4.5], look: [0, 7.6, TENSHU_Z], fov: 56 },
  { t: 1.8, pos: [7.5, 10.5, 1], look: [0, 6.8, TENSHU_Z], fov: 52 },
  { t: 4.4, pos: [1.6, 1.7, 11.8], look: [0, 5.6, -12], fov: 54 },
];

const HENDY_AT: V3 = [-1.7, 0, 4.6];

export function OsakaCastleScene() {
  const stageId = usePlay((s) => s.stageId);
  const chosa = stageId === "ido-chosa";
  const release = stageId === "ido-release";
  const seal = useSeal(release);
  useSceneLayout({
    anchors: {
      gate: { pos: [0, 0, 6.2], yaw: Math.PI },
    },
    walk: WALK,
    blocks: [
      // ido-shiru の 立て札の 柱
      ...(chosa
        ? []
        : [
            {
              minX: SIGN[0] - 0.5,
              maxX: SIGN[0] + 0.5,
              minZ: SIGN[2] - 0.35,
              maxZ: SIGN[2] + 0.35,
            },
          ]),
      // 桜門の 左右の 石垣
      {
        minX: -7.2,
        maxX: -GATE_HALF,
        minZ: SAKURAMON_Z - SAKURAMON_D - 0.2,
        maxZ: SAKURAMON_Z + SAKURAMON_D + 0.2,
      },
      {
        minX: GATE_HALF,
        maxX: 7.2,
        minZ: SAKURAMON_Z - SAKURAMON_D - 0.2,
        maxZ: SAKURAMON_Z + SAKURAMON_D + 0.2,
      },
      // 天守閣の 入口の 階段（のぼらない）
      ...STAIRS.map((r) => ({ ...r, maxZ: r.maxZ + 0.1 })),
      // 豊国神社の 社殿・鳥居の 柱
      { minX: -13, maxX: -7.5, minZ: -10.6, maxZ: -7.4 },
      { minX: -6.8, maxX: -6.0, minZ: -8.0, maxZ: -7.2 },
      { minX: -6.8, maxX: -6.0, minZ: -10.8, maxZ: -10.0 },
      // 木の 幹
      ...TREES.map((tr) => ({
        minX: tr.at[0] - tr.trunk,
        maxX: tr.at[0] + tr.trunk,
        minZ: tr.at[1] - tr.trunk,
        maxZ: tr.at[1] + tr.trunk,
      })),
    ],
    shots: {
      // 札の 正面から 少し 上（QR と 字が 画面の 上の 方に 入る）
      "ido-sign": {
        pos: [SIGN[0] - 0.2, 1.75, SIGN[2] + 2.3],
        look: [SIGN[0], SIGN_Y + 0.05, SIGN[2]],
        fov: 46,
      },
      // ヘンディさん（ido-release で 話す とき。下の 半分に 伝える 画面が 出るので、顔は 上に 入る 向き）
      hendy: {
        pos: [HENDY_AT[0] + 1.3, 1.45, HENDY_AT[2] + 2.6],
        look: [HENDY_AT[0], 0.2, HENDY_AT[2]],
        fov: 54,
      },
      // 入口の 広場の 足あと（上から 見る）
      ashiato: { pos: [5.5, 7.5, 10.5], look: [0, 0, 0.5], fov: 55 },
      // 立て札を 置く 間（スポットごとに 丸の 全体が 見える 所から）
      ...Object.fromEntries(
        SPOTS.map((sp) => [
          `zone-${sp.id}`,
          { pos: [...sp.cam] as V3, look: [sp.zone.at[0], 0, sp.zone.at[1]] as V3, fov: 52 },
        ]),
      ),
    },
    // 低い 所から 見る。門の 上に 天守閣が 見える（高い 所から 見下ろすと、石垣と 地面だけに なる）
    camera: { mode: "follow", distance: 5.6, height: 1.4 },
    bounds: { minX: -13, maxX: 13, minZ: -30, maxZ: 12, maxY: 18 },
    showPlayer: true,
  });

  useEffect(() => (chosa ? bindChosa() : undefined), [chosa]);

  const waiting = usePlay((s) => s.waitingFor);
  const line = usePlay((s) => s.line);
  const low = useSettings((st) => st.quality) === "low";
  const walls = useMemo(() => {
    const g = wallGeometry();
    addWorldBoxUv(g.stone, 4.2);
    return g;
  }, []);
  const gate = useMemo(() => gateGeometry(), []);
  const inner = useMemo(() => addWorldBoxUv(innerGeometry(), 4.2), []);
  const tower = useMemo(() => {
    const g = tenshuGeometry();
    addWorldBoxUv(g.base, 4.6);
    return g;
  }, []);
  const water = useMemo(
    () => waterRects([...WATER.map((r) => [r.minX, r.maxX, r.minZ, r.maxZ] as const), FAR_MOAT]),
    [],
  );
  useEffect(() => () => water.dispose(), [water]);

  const stoneMat = useMemo(
    () => texturedFlatMaterial("art/ishigaki.webp", { roughness: 0.88 }),
    [],
  );
  return (
    <>
      <TravelSun at={SUN} power={3.8} />
      <fog attach="fog" args={["#cfe6f5", 46, 200]} />
      <SkyDome />
      {/* 公園の 木の 向こうに、大阪の 町と 山なみ */}
      <TownBackdrop
        kind="machi"
        center={[0, -10]}
        near={74}
        far={118}
        open={HIDDEN}
        rise={0.6}
        mist={0.22}
        ground="#b4da8d"
        seed={3}
      />
      <mesh geometry={grassGeo} material={FLAT} raycast={() => null} />
      <Surface draw={gravelGround} extent={[...GRAVEL]} y={0.004} surf="asphalt" dark={0.55} />
      <Komorebi
        extent={[-30, -48, 30, 13]}
        shades={SHADES}
        y={0.02}
        shade="#a3adcd"
        glow="#fff5de"
        gain={1.1}
      />
      <WalkSurface size={[26, 31]} center={[0, -4.5]} />
      {/* 門の 前の 堀と、森の 向こうの 広い 堀（1つの 形・1回で 描く） */}
      <WaterPlane
        size={[1, 1]}
        shape={water}
        position={[0, -0.006, 0]}
        deep="#1b6486"
        shallow="#7cc4d2"
        wave={0.9}
        glitter={0.8}
      />
      <mesh geometry={walls.stone} material={stoneMat} raycast={() => null} />
      <mesh geometry={walls.plaster} material={FLAT} raycast={() => null} />
      <Foliage trees={low ? GROVE_LIGHT : GROVE} />
      <mesh geometry={gate} material={FLAT} raycast={() => null} />
      <mesh geometry={inner} material={stoneMat} raycast={() => null} />
      {/* 天守閣（石の 台・かべ・屋根） */}
      <mesh geometry={tower.base} material={stoneMat} raycast={() => null} />
      <mesh geometry={tower.walls} material={FLAT} raycast={() => null} />
      <mesh geometry={tower.roofs} material={FLAT} raycast={() => null} />

      {/* 門の 上の 名前の 札（大阪城） */}
      <Board
        position={[0, 4.42, WALL_FRONT + 0.42]}
        size={[2.5, 0.66]}
        text={t("ido.sign.castle")}
        bg="#2a2523"
        fg="#ffffff"
        en="Osaka Castle"
      />

      {/* IDO の 立て札（QR。IDO を 知る だけ。現地調査では 自分で 置く） */}
      {!chosa && (
        <Interactable
          id="ido-sign"
          approach={[SIGN[0] - 0.2, SIGN[2] + 1.3]}
          marker={[SIGN[0], SIGN_Y + 0.85, SIGN[2]]}
          disabled={waiting !== "click:ido-sign"}
        >
          <group position={[SIGN[0], SIGN_Y, SIGN[2]]} rotation={[0, -0.25, 0]}>
            <QrSign seal={seal} />
          </group>
        </Interactable>
      )}

      <Suspense fallback={null}>
        {!low &&
          [-3.2, 3.2].map((x) => (
            <Prop key={`l${x}`} url="kyoto/stone-lantern" position={[x * 1.6, 0, 3.5]} />
          ))}
        {/* 豊国神社（社殿と 鳥居。+x の 道の 方を 向く） */}
        <JpProp
          url="shrine/hall"
          position={[-10.3, 0.02, -9]}
          rotationY={Math.PI / 2}
          scale={0.45}
        />
        <JpProp
          url="shrine/torii"
          position={[-6.4, 0.02, -9]}
          rotationY={Math.PI / 2}
          scale={0.7}
        />
      </Suspense>

      {/* 観光客（歩く 人 6・立ち止まって スマホを 見る 人 1。最後に QR を 読む 人は ChosaLayer）。8人まで */}
      <Crowd people={[{ pos: [-2.8, 0, -15.6], yaw: 2.9, casual: true, holding: "phone" }]} />
      <Walkers
        people={[
          { from: [-0.85, 10.2], to: [-0.85, GATE_Z + 1.0], speed: 0.9, at: 0.3, casual: true },
          { from: [1.15, GATE_Z + 1.0], to: [1.15, 10.2], speed: 0.85, at: 0.65, casual: true },
          { from: [0.5, -6.0], to: [0.5, -17.0], speed: 0.8, at: 0.2, casual: true },
          { from: [0.6, -9.5], to: [7.6, -9.5], speed: 0.75, at: 0.5, casual: true },
          { from: [-0.7, -8.5], to: [-6.6, -8.5], speed: 0.7, at: 0.8, casual: true },
          { from: [-0.6, 2.8], to: [-5.6, 0.7], speed: 0.6, at: 0.4, casual: true },
        ]}
      />

      {chosa && (
        <>
          <Footprints />
          <ChosaLayer hendyAt={HENDY_AT} talking={line?.who === "hendy"} />
        </>
      )}
      {release && <ReleaseLayer hendyAt={HENDY_AT} talking={line?.who === "hendy"} />}
      <OpeningShot sections={["s01-aruku", "s02-tsukau"]} keys={OPENING} />
      <Ready />
    </>
  );
}

/** 芝生（町の 地面の 上。砂利と 道は gravelGround の 絵）。 */
const grassGeo = block(96, 0.04, 96, "#b4da8d", { pos: [0, -0.06, -8], surf: "grass" });

/** 砂利の 広場と 道（ふちは 草に かかって くずれる）。 */
const GRAVEL = [-14, -32, 14, 12] as const;
const gravelGround: PaintFloor = (ctx) => {
  const [x0, z0, x1, z1] = GRAVEL;
  ctx.clearRect(x0, z0, x1 - x0, z1 - z0);
  const rnd = random(53);
  // 角の 丸い、ふちが ゆれる 形
  const patch = (cx: number, cz: number, w: number, d: number, grow: number) => {
    ctx.beginPath();
    for (let i = 0; i <= 120; i += 1) {
      const a = (i / 120) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const k = 1 / (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** 0.2;
      const e = grow + 0.13 * Math.sin(a * 17 + cx) + 0.08 * Math.sin(a * 41 + cz);
      ctx.lineTo(cx + c * k * (w / 2 + e), cz + s * k * (d / 2 + e));
    }
    ctx.closePath();
    ctx.fill();
  };
  const road = (r: (typeof ROADS)[number], grow: number) => {
    ctx.lineWidth = (r.half + grow) * 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(...r.from);
    ctx.lineTo(...r.to);
    ctx.stroke();
  };
  for (const [grow, c] of [
    [0.1, "#cdbf9e"],
    [-0.14, "#efe4cc"],
  ] as const) {
    ctx.fillStyle = ctx.strokeStyle = c;
    patch(0, 4.6, 18.4, 12, grow);
    patch(0, -12.6, 24, 15.4, grow);
    patch(0, -24, 14, 12, grow);
    ROADS.forEach((r) => road(r, grow));
  }
  // 人が よく 通る 所は 明るい
  ctx.strokeStyle = "#f8efdc";
  ROADS.forEach((r) => road(r, -0.4));
  ctx.globalCompositeOperation = "source-atop";
  for (let i = 0; i < 130; i += 1)
    pool(
      ctx,
      x0 + rnd() * (x1 - x0),
      z0 + rnd() * (z1 - z0),
      0.8 + rnd() * 1.8,
      0.6 + rnd(),
      i % 2 ? "#fff8e860" : "#d8c9a850",
    );
  for (const tr of TREES) shade(ctx, tr.at[0], tr.at[1], tr.r * 1.5, true);
  // 小石
  for (let i = 0; i < 5200; i += 1) {
    ctx.fillStyle = ["#fffaf0", "#cbbd9f", "#e2d6bd"][i % 3]!;
    ctx.beginPath();
    ctx.arc(x0 + rnd() * (x1 - x0), z0 + rnd() * (z1 - z0), 0.025 + rnd() * 0.03, 0, 7);
    ctx.fill();
  }
  // 門へ 向かう 石の 道（大きさの ちがう 平たい 石）
  for (let i = 0; i < 13; i += 1) {
    const z = 9.2 - i * 0.92;
    const cut = i % 2 ? [-1.6, -0.5, 0.75, 1.6] : [-1.6, 0.2, 1.6];
    for (let k = 0; k + 1 < cut.length; k += 1) {
      const [a, b] = [cut[k]!, cut[k + 1]!];
      ctx.fillStyle = "#a99d86";
      ctx.beginPath();
      ctx.roundRect(a + 0.02, z, b - a - 0.04, 0.88, 0.09);
      ctx.fill();
      ctx.fillStyle = ["#e9e2d2", "#dfd6c4", "#e3dccd"][(i + k) % 3]!;
      ctx.beginPath();
      ctx.roundRect(a + 0.035, z + 0.01, b - a - 0.075, 0.84, 0.08);
      ctx.fill();
    }
  }
  ctx.globalCompositeOperation = "source-over";
};

/** 森の 向こうの 広い 堀（着いた ときに 上から 見える）。[左 x, 右 x, おく z, 手前 z] */
const FAR_MOAT = [-74, 74, -72, -48] as const;

/** 堀の ふちの 石（近い 堀は 低い ふち石、広い 堀は 両がわの 石垣）。 */
function moatStones(): THREE.BufferGeometry[] {
  const p: THREE.BufferGeometry[] = [];
  for (const r of WATER) {
    const w = r.maxX - r.minX;
    p.push(
      box(w + 0.3, 0.1, 0.24, "#d9cfbd", { pos: [(r.minX + r.maxX) / 2, -0.03, r.maxZ], round: 0 }),
      ...[r.minX, r.maxX].map((x) =>
        box(0.24, 0.1, r.maxZ - r.minZ, "#cfc5b3", {
          pos: [x, -0.03, (r.minZ + r.maxZ) / 2],
          round: 0,
        }),
      ),
    );
  }
  const [x0, x1, z0, z1] = FAR_MOAT;
  p.push(
    block(x1 - x0, 2.3, 1.6, "#d5ccbb", { pos: [0, -0.3, z0 - 0.8] }),
    block(x1 - x0, 0.5, 0.8, "#d5ccbb", { pos: [0, -0.3, z1 + 0.4] }),
  );
  return p;
}

/** 角の 石（長い 面を 1段おきに。石垣の はしに 積む）。 */
function cornerStones(x: number, s: number, zf: number, h: number, parts: THREE.BufferGeometry[]) {
  const n = Math.round(h / 0.52);
  for (let r = 0; r < n; r += 1) {
    const w = r % 2 ? 0.95 : 0.55;
    parts.push(
      box(w, h / n - 0.03, 0.16, r % 2 ? "#ded5c5" : "#cfc6b5", {
        pos: [x + s * (w / 2 - 0.03), (r + 0.5) * (h / n), zf],
        surf: null,
      }),
    );
  }
}

/** 外の 石垣（門の 左右）と 上の 土塀・右の 櫓（多聞櫓と 千貫櫓の 形）。 */
function wallGeometry(): { stone: THREE.BufferGeometry; plaster: THREE.BufferGeometry } {
  const parts: THREE.BufferGeometry[] = [];
  // 白い かべと かわら（石の もようを のせない）
  const plaster: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const x0 = side * GATE_HALF;
    const x1 = side * 13;
    // 組んだ 石は 絵（ishigaki）で 見せる
    parts.push(
      block(Math.abs(x1 - x0), WALL_H, WALL_D, "#cfc6b6", { pos: [(x0 + x1) / 2, 0, GATE_Z] }),
    );
    cornerStones(x0, side, WALL_FRONT, WALL_H, parts);
    // 上の 白い 土塀（かわら屋根）
    plaster.push(
      block(Math.abs(x1 - x0), 0.7, 0.4, "#f7f2e6", { pos: [(x0 + x1) / 2, WALL_H, GATE_Z + 0.6] }),
      ...tiledRoof(
        (x0 + x1) / 2,
        WALL_H + 0.7,
        GATE_Z + 0.6,
        Math.abs(x1 - x0),
        0.8,
        0.26,
        TILE,
        0.6,
      ),
    );
  }
  // 櫓（白い かべ・2段の 屋根）。石垣の 上の 右
  const tx = 7.6;
  plaster.push(
    block(4.6, 1.9, 2.2, "#fffaf0", { pos: [tx, WALL_H, GATE_Z] }),
    ...tiledRoof(tx, WALL_H + 1.85, GATE_Z, 5.4, 3.2, 0.62, TILE, 0.6),
    block(3.0, 1.4, 1.6, "#fffaf0", { pos: [tx, WALL_H + 2.1, GATE_Z] }),
    ...tiledRoof(tx, WALL_H + 3.42, GATE_Z, 3.9, 2.5, 0.8, TILE, 0.56),
    // 窓
    ...[-1.4, 0, 1.4].map((dx) =>
      box(0.5, 0.45, 0.04, "#3e3530", { pos: [tx + dx, WALL_H + 1.0, GATE_Z + 1.12] }),
    ),
    // 長い 多聞櫓（土塀の 代わりに 白い 長い 建物）
    block(5.6, 1.3, 1.6, "#fffaf0", { pos: [tx - 4.2, WALL_H, GATE_Z - 0.1] }),
    ...tiledRoof(tx - 4.2, WALL_H + 1.26, GATE_Z - 0.1, 6.1, 2.3, 0.6, TILE, 0.6),
  );
  parts.push(...moatStones());
  return { stone: merge(parts), plaster: merge(plaster) };
}

/** 大手門（2本の 太い 柱・横の はり・かわら屋根・とびら）と、中の 桜門（柱・はり・屋根）。 */
function gateGeometry(): THREE.BufferGeometry {
  const wood = "#6b4a38";
  const z = WALL_FRONT - 0.25;
  const zs = SAKURAMON_Z + SAKURAMON_D - 0.2;
  return merge([
    ...[-1, 1].map((s) => block(0.42, 3.6, 0.42, wood, { pos: [s * (GATE_HALF - 0.2), 0, z] })),
    box(GATE_HALF * 2 + 0.4, 0.34, 0.5, wood, { pos: [0, 3.35, z] }),
    ...tiledRoof(0, 3.6, z, GATE_HALF * 2 + 1.5, 1.7, 0.42, TILE, 0.4),
    ...[-1, 1].map((s) =>
      block(0.12, 3.0, 1.3, "#8a6046", { pos: [s * (GATE_HALF - 0.1), 0, z - 0.95] }),
    ),
    ...[-1, 1].map((s) => block(0.36, 3.2, 0.36, wood, { pos: [s * (GATE_HALF - 0.2), 0, zs] })),
    box(GATE_HALF * 2 + 0.3, 0.3, 0.44, wood, { pos: [0, 3.0, zs] }),
    ...tiledRoof(0, 3.2, zs, GATE_HALF * 2 + 1.3, 1.5, 0.4, TILE, 0.4),
  ]);
}

/** 門の 中の 石の 物: 桜門の 左右の 石垣と 蛸石・天守閣の 入口の 階段。 */
function innerGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const h = 3.0;
  const zf = SAKURAMON_Z + SAKURAMON_D;
  for (const side of [-1, 1]) {
    const x0 = side * GATE_HALF;
    const x1 = side * 7;
    parts.push(
      block(Math.abs(x1 - x0), h, SAKURAMON_D * 2, "#cfc6b6", {
        pos: [(x0 + x1) / 2, 0, SAKURAMON_Z],
      }),
    );
    cornerStones(x0, side, zf, h, parts);
    cornerStones(x1, -side, zf, h, parts);
    parts.push(
      box(Math.abs(x1 - x0) + 0.2, 0.14, SAKURAMON_D * 2 + 0.3, "#e2dac9", {
        pos: [(x0 + x1) / 2, h + 0.07, SAKURAMON_Z],
      }),
    );
  }
  // 蛸石（右の 石垣の 大きい 石。まわりより 前に 出す）
  parts.push(
    box(3.3, 2.5, 0.18, "#a79d8c", { pos: [4.0, 1.35, zf + 0.1] }),
    box(3.0, 2.2, 0.06, "#d6ccba", { pos: [4.0, 1.35, zf + 0.2] }),
  );
  // 天守閣の 入口の 階段（天守台へ 上る）
  const st = STAIRS[0]!;
  parts.push(
    stairs(6, st.maxX - st.minX, 3.2 / 6, (st.maxZ - st.minZ) / 6, "#cfc7b8", {
      pos: [(st.minX + st.maxX) / 2, 0, st.maxZ],
    }),
  );
  return merge(parts);
}

/** 町の 家を 建てない 向き（度）。天守閣と 林の うしろで、どこからも 見えない。 */
const HIDDEN: [number, number][] = [[188, 352]];

/** 日の 向き（左の 前から。天守閣の 正面が 明るく、右の 面が すずしい かげに なる）。 */
const SUN = [-8, 10, 8.4] as const;

/** 木（場面の 松と 桜・お城の うしろと 左右を かこむ 森）。 */
const GROVE: readonly TreeAt[] = [
  ...TREES.map((tr, i): TreeAt => ({
    kind: tr.kind === "pine" ? "pine" : "sakura",
    p: [tr.at[0], 0, tr.at[1]],
    s: tr.kind === "pine" ? 1.15 : 0.75,
    r: i * 1.3,
  })),
  ...Array.from({ length: 27 }, (_, i): TreeAt => {
    const rnd = (n: number) => {
      const v = Math.sin(n * 91.7) * 43758.5453;
      return v - Math.floor(v);
    };
    // 天守閣の うしろと 左右を まるく かこむ。3本に 1本は、うしろに 立つ 高い 杉（形が 軽い）
    const a = Math.PI * (-0.16 + (1.32 * i) / 26);
    const tall = i % 3 === 1;
    const d = tall ? 27 + rnd(i) * 4 : 20 + rnd(i) * 7;
    const roll = rnd(i + 80);
    return {
      kind: tall ? "cedar" : roll < 0.28 ? "sakura" : roll < 0.55 ? "pine" : "round",
      far: true,
      p: [Math.cos(a) * d, 0, -17 - Math.sin(a) * d * 0.95],
      s: tall ? 0.95 + rnd(i + 50) * 0.3 : 1.4 + rnd(i + 50) * 0.7,
    };
  }),
  // 広い 堀の 向こうの 岸の 木立ち
  ...Array.from({ length: 9 }, (_, i): TreeAt => ({
    kind: "shrub",
    far: true,
    p: [-70 + i * 17.4 + (i % 3) * 1.6, 0.8, -77 - (i % 2) * 1.5],
    size: [10.4, 3 + (i % 4) * 0.7, 3],
    r: 0,
  })),
  // 門の 中の 道の わきの 低い 植えこみ
  ...[-1, 1].flatMap((s) =>
    [-20.6, -22.8, -25, -27.2].map((z): TreeAt => ({
      kind: "shrub",
      p: [s * 6.6, 0, z],
      size: [0.95, 0.8, 1.9],
      r: 0,
      far: true,
    })),
  ),
];
/** 画質「かるい」: 遠い 岸の 木立ちは 1つ おきに する。 */
const GROVE_LIGHT = GROVE.filter((tr, i) => tr.p[2] > -76 || i % 2 === 0);

/** 木の 下の まだらの 光（広場の はしと、天守閣を かこむ 森の 草の 上）。 */
const SHADES: readonly Shade[] = [
  ...shadesOf(GROVE, SUN),
  [-5.2, 9.6, 3.2, 0.9],
  [3.2, 9.8, 2.8, 0.75],
  [-6.4, 4.2, 2.6, 0.8],
];
