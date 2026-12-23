import { Suspense, useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { JpProp } from "@/factory/jp-props";
import { block, box, FLAT, merge, paint, stairs } from "@/factory/kit";
import { cherryRecolor, Many, Prop, SkyDome } from "@/factory/props";
import { addWorldBoxUv, surfaceTexture, texturedFlatMaterial } from "@/factory/surface-textures";
import { broadSeason, useSceneSeason, type Season } from "@/lib/season";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { Board } from "@/stages/life/InariScene";
import { usePlay } from "@/stages/play-store";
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
import { Lights, Ready, useSceneLayout, WalkSurface } from "@/three/helpers";
import type { Rect, V3 } from "@/three/layout";

/**
 * ゲームの 中の 大阪城（自社開発 IDO）。入口の 広場（ido-shiru）と、門の 中（現地調査 ido-chosa。docs/design/19_案件の構成.md §24）。
 * 地図の データ（道・堀・階段・スポット）は castle-layout.ts。本物の 城の 写真・ロゴは 使わない。形は 工場の 箱で 軽く 作る
 * （石垣・建物・地面は それぞれ 1つの 形に まとめる）。社殿と 鳥居は 日本の 3D 素材（CC0）、松と 灯ろうと 桜は 前から 使って いる 物。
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

  const season = useSceneSeason();
  const waiting = usePlay((s) => s.waitingFor);
  const line = usePlay((s) => s.line);
  const low = useSettings((st) => st.quality) === "low";
  const ground = useMemo(() => addWorldBoxUv(groundGeometry(), 2.4), []);
  const walls = useMemo(() => {
    const g = wallGeometry();
    addWorldBoxUv(g.stone, 2.2);
    return g;
  }, []);
  const backdrop = useMemo(() => backdropGeometry(broadSeason(season)), [season]);
  const gate = useMemo(() => addWorldBoxUv(gateGeometry(), 1.6), []);
  const inner = useMemo(() => addWorldBoxUv(innerGeometry(), 2.2), []);
  const tower = useMemo(() => {
    const g = tenshuGeometry();
    addWorldBoxUv(g.base, 2.2);
    addWorldBoxUv(g.roofs, 1.6);
    return g;
  }, []);
  const water = useMemo(() => addWorldBoxUv(waterGeometry(), 3.2), []);

  const gravelMat = useMemo(() => texturedFlatMaterial("gravel.webp", { roughness: 0.9 }), []);
  const stoneMat = useMemo(
    () => texturedFlatMaterial("castle-stone.webp", { roughness: 0.88 }),
    [],
  );
  const kawaraMat = useMemo(() => texturedFlatMaterial("kawara.webp", { roughness: 0.8 }), []);
  const waterMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const waterMap = useMemo(() => {
    const tex = surfaceTexture("water-ripple.webp").clone();
    tex.needsUpdate = true;
    return tex;
  }, []);
  useEffect(() => () => waterMap.dispose(), [waterMap]);
  const animateWater =
    !low &&
    !(
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    );
  useFrame(({ clock }) => {
    const map = waterMatRef.current?.map;
    if (!animateWater || !map) return;
    const t0 = clock.elapsedTime;
    map.offset.set((t0 * 0.03) % 1, Math.sin(t0 * 0.4) * 0.04);
  });

  const pines = TREES.filter((tr) => tr.kind === "pine");
  const cherries = TREES.filter((tr) => tr.kind === "cherry");

  return (
    <>
      <Lights preset="day" />
      <SkyDome />
      <mesh geometry={ground} material={gravelMat} raycast={() => null} />
      <WalkSurface size={[26, 31]} center={[0, -4.5]} />
      <mesh geometry={water} raycast={() => null}>
        <meshStandardMaterial
          ref={waterMatRef}
          color="#6fb2cf"
          map={waterMap}
          roughness={0.32}
          metalness={0.06}
        />
      </mesh>
      <mesh geometry={walls.stone} material={stoneMat} raycast={() => null} />
      <mesh geometry={walls.plaster} material={FLAT} raycast={() => null} />
      <mesh geometry={backdrop} material={FLAT} raycast={() => null} />
      <mesh geometry={gate} material={kawaraMat} raycast={() => null} />
      <mesh geometry={inner} material={stoneMat} raycast={() => null} />
      {/* 天守閣（石の 台・かべ・屋根） */}
      <mesh geometry={tower.base} material={stoneMat} raycast={() => null} />
      <mesh geometry={tower.walls} material={FLAT} raycast={() => null} />
      <mesh geometry={tower.roofs} material={kawaraMat} raycast={() => null} />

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
        {/* 松（立て札が 木の うしろに なるかを 決める 木なので、画質「軽い」でも 全部 出す） */}
        {pines.map((tr) => (
          <Prop
            key={`p${tr.at[0]}`}
            url="kyoto/tall-pine"
            position={[tr.at[0], 0, tr.at[1]]}
            scale={0.8}
          />
        ))}
        {!low &&
          [-3.2, 3.2].map((x) => (
            <Prop key={`l${x}`} url="kyoto/stone-lantern" position={[x * 1.6, 0, 3.5]} />
          ))}
        {/* 公園の 桜（花が 咲くのは 4月の 中ごろまで。5月は 若葉。src/lib/season.ts） */}
        <Many
          url="street/cherry"
          at={cherries.map((tr, i) => ({ p: [tr.at[0], 0, tr.at[1]] as V3, r: i * 1.3, s: 0.75 }))}
          recolor={cherryRecolor(season)}
        />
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

/** 道の 帯（まっすぐな 線を 幅の ある 板に する）。 */
function roadStrip(
  from: readonly [number, number],
  to: readonly [number, number],
  half: number,
  color: string,
  y: number,
) {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const len = Math.hypot(dx, dz);
  return box(half * 2, 0.02, len, color, {
    pos: [(from[0] + to[0]) / 2, y, (from[1] + to[1]) / 2],
    rot: [0, Math.atan2(dx, dz), 0],
  });
}

/** 地面（草・入口の 広場・門の 中の 砂利・道）。 */
function groundGeometry(): THREE.BufferGeometry {
  return merge([
    block(240, 0.04, 240, "#cfe6b6", { pos: [0, -0.06, -8] }),
    block(18.4, 0.03, 12, "#efe5d0", { pos: [0, -0.03, 4.6] }),
    // 門の 中の 広い 所（砂利）
    block(24, 0.03, 15.4, "#ebe2cf", { pos: [0, -0.03, -12.6] }),
    // 天守閣の まわり
    block(14, 0.03, 12, "#e8dfcb", { pos: [0, -0.025, -24] }),
    // 道（観光客が 歩く 所）
    ...ROADS.map((r) => roadStrip(r.from, r.to, r.half, "#e2d9c6", -0.004)),
    // 門へ 向かう 石の 道（京都の ステージと 同じ 作り）
    ...Array.from({ length: 13 }, (_, i) =>
      block(3.2, 0.02, 0.88, i % 2 ? "#e3dccd" : "#ddd5c4", { pos: [0, -0.0, 9.6 - i * 0.92] }),
    ),
  ]);
}

/** 堀の 水（石垣の 前。水の 下の 石の ふち）。 */
function waterGeometry(): THREE.BufferGeometry {
  return merge(
    WATER.flatMap((r) => [
      block(r.maxX - r.minX, 0.03, r.maxZ - r.minZ, "#6fb2cf", {
        pos: [(r.minX + r.maxX) / 2, -0.035, (r.minZ + r.maxZ) / 2],
      }),
    ]),
  );
}

/** 石垣（同じ 大きさの 石の くり返し。段ごとに 半分 ずらす）。 */
function stoneWall(
  x0: number,
  x1: number,
  zFace: number,
  h: number,
  rows: number,
  parts: THREE.BufferGeometry[],
) {
  const stone = ["#b9b1a3", "#a9a194", "#c4bcae", "#b1a99b"];
  const sh = h / rows;
  const sw = 1.1;
  const dir = Math.sign(x1 - x0);
  const len = Math.abs(x1 - x0);
  for (let r = 0; r < rows; r += 1) {
    const off = r % 2 ? sw / 2 : 0;
    for (let k = 0; k < Math.ceil(len / sw) + 1; k += 1) {
      const a = off + sw * k;
      const b = Math.min(len, a + sw);
      if (a >= len || b - a < 0.2) continue;
      const cx = x0 + (dir * (a + b)) / 2;
      const c = stone[(r * 3 + k) % stone.length]!;
      parts.push(box(b - a - 0.06, sh - 0.05, 0.12, c, { pos: [cx, sh * (r + 0.5), zFace] }));
    }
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
    // 中の 土台（すきまから 見えない 濃い 色）
    parts.push(
      block(Math.abs(x1 - x0), WALL_H, WALL_D - 0.1, "#8f887c", {
        pos: [(x0 + x1) / 2, 0, GATE_Z],
      }),
    );
    stoneWall(x0, x1, WALL_FRONT, WALL_H, 6, parts);
    // 上の 白い 土塀（かわら屋根）
    plaster.push(
      block(Math.abs(x1 - x0), 0.7, 0.4, "#f7f2e6", { pos: [(x0 + x1) / 2, WALL_H, GATE_Z + 0.6] }),
      box(Math.abs(x1 - x0), 0.12, 0.7, "#4c5a5e", {
        pos: [(x0 + x1) / 2, WALL_H + 0.76, GATE_Z + 0.6],
      }),
    );
  }
  // 櫓（白い かべ・2段の 屋根）。石垣の 上の 右
  const tx = 7.6;
  plaster.push(
    block(4.6, 1.9, 2.2, "#fffaf0", { pos: [tx, WALL_H, GATE_Z] }),
    box(5.4, 0.22, 3.0, "#4c5a5e", { pos: [tx, WALL_H + 2.0, GATE_Z] }),
    block(3.0, 1.4, 1.6, "#fffaf0", { pos: [tx, WALL_H + 2.1, GATE_Z] }),
    box(3.8, 0.22, 2.4, "#4c5a5e", { pos: [tx, WALL_H + 3.6, GATE_Z] }),
    box(2.2, 0.3, 1.2, "#5d6b70", { pos: [tx, WALL_H + 3.85, GATE_Z] }),
    // 窓
    ...[-1.4, 0, 1.4].map((dx) =>
      box(0.5, 0.45, 0.04, "#3e3530", { pos: [tx + dx, WALL_H + 1.0, GATE_Z + 1.12] }),
    ),
    // 長い 多聞櫓（土塀の 代わりに 白い 長い 建物）
    block(5.6, 1.3, 1.6, "#fffaf0", { pos: [tx - 4.2, WALL_H, GATE_Z - 0.1] }),
    box(6.2, 0.2, 2.2, "#4c5a5e", { pos: [tx - 4.2, WALL_H + 1.4, GATE_Z - 0.1] }),
  );
  return { stone: merge(parts), plaster: merge(plaster) };
}

/** 大手門（2本の 太い 柱・横の はり・かわら屋根・とびら）。 */
function gateGeometry(): THREE.BufferGeometry {
  const wood = "#3e3530";
  const z = WALL_FRONT - 0.25;
  return merge([
    ...[-1, 1].map((s) => block(0.42, 3.6, 0.42, wood, { pos: [s * (GATE_HALF - 0.2), 0, z] })),
    box(GATE_HALF * 2 + 0.4, 0.34, 0.5, wood, { pos: [0, 3.35, z] }),
    box(GATE_HALF * 2 + 1.4, 0.18, 1.5, "#4c5a5e", { pos: [0, 3.86, z] }),
    box(GATE_HALF * 2 + 0.8, 0.22, 1.0, "#5d6b70", { pos: [0, 4.04, z] }),
    ...[-1, 1].map((s) =>
      block(0.12, 3.0, 1.3, "#5a4636", { pos: [s * (GATE_HALF - 0.1), 0, z - 0.95] }),
    ),
  ]);
}

/** 門の 中: 桜門（左右の 石垣と 蛸石）・天守閣の 入口の 階段。 */
function innerGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const h = 3.0;
  const zf = SAKURAMON_Z + SAKURAMON_D;
  for (const side of [-1, 1]) {
    const x0 = side * GATE_HALF;
    const x1 = side * 7;
    parts.push(
      block(Math.abs(x1 - x0), h, SAKURAMON_D * 2 - 0.1, "#8f887c", {
        pos: [(x0 + x1) / 2, 0, SAKURAMON_Z],
      }),
    );
    stoneWall(x0, x1, zf, h, 5, parts);
    parts.push(
      box(Math.abs(x1 - x0) + 0.2, 0.14, SAKURAMON_D * 2 + 0.3, "#4c5a5e", {
        pos: [(x0 + x1) / 2, h + 0.07, SAKURAMON_Z],
      }),
    );
  }
  // 蛸石（右の 石垣の 大きい 石。まわりより 前に 出す）
  parts.push(
    box(3.3, 2.5, 0.18, "#8d8577", { pos: [4.0, 1.35, zf + 0.1] }),
    box(3.0, 2.2, 0.06, "#a59c8c", { pos: [4.0, 1.35, zf + 0.2] }),
  );
  // 桜門（柱・はり・屋根）
  const wood = "#3e3530";
  parts.push(
    ...[-1, 1].map((s) =>
      block(0.36, 3.2, 0.36, wood, { pos: [s * (GATE_HALF - 0.2), 0, zf - 0.2] }),
    ),
    box(GATE_HALF * 2 + 0.3, 0.3, 0.44, wood, { pos: [0, 3.0, zf - 0.2] }),
    box(GATE_HALF * 2 + 1.2, 0.16, 1.3, "#4c5a5e", { pos: [0, 3.45, zf - 0.2] }),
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

/** 城の まわりの 森と、その むこうの 大阪の ビル（遠くの 景色。入れない）。いつも 同じ 形に なる。 */
function backdropGeometry(season: Season): THREE.BufferGeometry {
  const green = {
    spring: ["#8fcf7a", "#a5d98a", "#f3c1d2"],
    summer: ["#5fae5c", "#72bd68", "#4f9d58"],
    autumn: ["#d98a4a", "#e2b04f", "#8fae5c"],
    winter: ["#8a9c74", "#a39a80", "#7c8f6c"],
  }[season];
  const rnd = (n: number) => {
    const v = Math.sin(n * 91.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 46; i += 1) {
    // 天守閣の うしろと 左右を まるく かこむ
    const a = Math.PI * (-0.16 + (1.32 * i) / 45);
    const d = 19 + rnd(i) * 6;
    const r = 1.7 + rnd(i + 50) * 1.5;
    parts.push(
      paint(new THREE.IcosahedronGeometry(r, 1), green[i % green.length]!)
        .scale(1, 0.95, 1)
        .translate(Math.cos(a) * d, r * 0.75, -17 - Math.sin(a) * d * 0.95),
    );
  }
  const glass = ["#b9d3e6", "#c9dcea", "#a9c6dd", "#d5e2ea"];
  for (let i = 0; i < 16; i += 1) {
    const x = -52 + i * 7 + rnd(i + 7) * 3;
    const h = 9 + rnd(i + 20) * 13;
    const w = 4 + rnd(i + 31) * 2.6;
    const z = -74 - rnd(i + 3) * 14;
    parts.push(block(w, h, 5, glass[i % 4]!, { pos: [x, 0, z] }));
    // 窓の 帯
    for (let y = 2; y < h - 1; y += 2)
      parts.push(box(w + 0.05, 0.7, 5.05, "#e9f3f8", { pos: [x, y, z] }));
  }
  return merge(parts);
}
