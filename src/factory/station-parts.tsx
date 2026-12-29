import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Suspense, useCallback, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { BASE_URL } from "@/lib/env";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { artMaterial } from "@/factory/art";
import { block, box, cyl, FLAT, merge, ring, shade } from "@/factory/kit";
import { surfCode, type SurfaceName } from "@/factory/surface-atlas";
import {
  drawLed,
  drawLineSign,
  drawRouteMap,
  drawStationName,
  LINE,
  type LedRow,
  type LineSignSpec,
} from "@/factory/signs";
import {
  DAY_WALL,
  GlassGables,
  glassRoof,
  GlossWalls,
  hallPlan,
  lampRect,
  LightSheet,
  Lit,
  NIGHT_WALL,
  tone,
  trainBody,
  TunnelMouths,
  woodCeiling,
  type CeilingPlan,
  type Roof,
  type WallSpec,
  type WallSpots,
} from "@/factory/station-finish";
import { drawRuby } from "@/factory/text-canvas";
import {
  Pillars,
  Poster,
  PosterRow,
  tileTexture,
  type PosterItem,
  type PosterKind,
} from "@/factory/subway-parts";

/**
 * 駅の部品（グラフィック工場）。寸法は実物に近づける（改札機の高さ 約1m・券売機 約1.75m・ホームの高さ 約1.1m）。
 * どれも1つの形にまとめ、共通の素材 FLAT で描く。
 */

export function Mesh({
  geo,
  position,
  rotationY = 0,
}: {
  geo: THREE.BufferGeometry;
  position?: [number, number, number];
  rotationY?: number;
}) {
  return <mesh geometry={geo} material={FLAT} position={position} rotation={[0, rotationY, 0]} />;
}

/** きっぷだけの券売機（グレー）。 */
export function TicketMachineGray({ position }: { position: [number, number, number] }) {
  const geo = useMemo(
    () =>
      merge([
        box(0.86, 1.72, 0.6, "#eeeae1", { pos: [0, 0.88, 0], round: 0.05, surf: "metal" }),
        box(0.9, 0.12, 0.64, "#d9cfbf", { pos: [0, 0.06, 0], round: 0.03 }),
        box(0.9, 0.09, 0.66, "#3f7fae", { pos: [0, 1.77, 0], round: 0.03 }),
        // 画面と、画面の 中の ボタン
        box(0.7, 0.46, 0.05, "#2f4a68", { pos: [0, 1.2, 0.3], rot: [-0.18, 0, 0], round: 0.02 }),
        ...[-0.2, 0, 0.2].flatMap((x, i) =>
          [0, 1].map((k) =>
            box(0.16, 0.12, 0.02, ["#8fd0e8", "#ffe29a", "#f7b7a8"][(i + k) % 3]!, {
              pos: [x, 1.27 - k * 0.15, 0.333 - k * 0.03 + 0.012],
              rot: [-0.18, 0, 0],
            }),
          ),
        ),
        // お金・きっぷの 口と、荷物を おく 台
        box(0.8, 0.05, 0.16, "#d9cfbf", { pos: [0, 0.94, 0.34], round: 0.02 }),
        box(0.24, 0.05, 0.03, "#3b3a40", { pos: [-0.22, 0.83, 0.305] }),
        box(0.12, 0.12, 0.03, "#5fc3a4", { pos: [0.06, 0.82, 0.305] }),
        box(0.18, 0.14, 0.03, "#3b3a40", { pos: [0.27, 0.76, 0.305] }),
        box(0.52, 0.18, 0.04, "#ffffff", { pos: [0, 1.6, 0.31] }),
      ]),
    [],
  );
  return (
    <group position={position}>
      <mesh geometry={geo} material={FLAT} />
      <CanvasPanel
        width={0.5}
        height={0.12}
        ppm={700}
        position={[0, 1.6, 0.335]}
        fontText={t("sign.ticketMachine")}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, t("sign.ticketMachine"), w / 2, h * 0.82, {
            size: h * 0.5,
            color: "#16264d",
            rubyColor: "#0a6bd6",
            align: "center",
          });
        }}
      />
    </group>
  );
}

/** 天井から下がる看板。かげは 落とさない（下の 床に はなれて うつり、よごれに 見える ため）。 */
export function HangingSign({
  position,
  rotationY = 0,
  width = 2.6,
  height = 0.5,
  spec,
  doubleSide = true,
}: {
  position: [number, number, number];
  rotationY?: number;
  width?: number;
  height?: number;
  spec: LineSignSpec;
  doubleSide?: boolean;
}) {
  const backLines =
    spec.lines.map((id) => LINE[id]?.color ?? "#3f7fae").join() ||
    (spec.tone === "yellow" ? "#f2c230" : "#3f7fae");
  const frame = useMemo(
    () =>
      merge([
        box(width + 0.09, height + 0.09, 0.06, "#e9dfcd", { round: 0.028, surf: null }),
        box(0.035, 0.6, 0.035, "#d9cfbf", { pos: [-width / 3, height / 2 + 0.3, 0] }),
        box(0.035, 0.6, 0.035, "#d9cfbf", { pos: [width / 3, height / 2 + 0.3, 0] }),
        // 片面の 看板の 裏: 銀色の 板に、路線の 色の 細い 線
        ...(doubleSide
          ? []
          : [
              box(width, height, 0.012, "#f1ece2", { pos: [0, 0, -0.032], surf: "metal" }),
              ...backLines.split(",").map((c, i, all) =>
                box(width, 0.05, 0.008, c, {
                  pos: [0, (i - (all.length - 1) / 2) * 0.08 - height * 0.22, -0.04],
                }),
              ),
            ]),
      ]),
    [width, height, doubleSide, backLines],
  );
  return (
    <group position={position} rotation={[0, rotationY, 0]} userData={{ noShadow: true }}>
      <mesh geometry={frame} material={FLAT} />
      <CanvasPanel
        width={width}
        height={height}
        ppm={360}
        position={[0, 0, 0.035]}
        emissive
        fontText={spec.text}
        deps={[spec.text, spec.lines.join(), spec.arrow]}
        draw={(ctx, w, h) => drawLineSign(ctx, w, h, spec)}
      />
      {doubleSide && (
        <CanvasPanel
          width={width}
          height={height}
          ppm={360}
          position={[0, 0, -0.035]}
          rotation={[0, Math.PI, 0]}
          emissive
          fontText={spec.text}
          deps={[spec.text, spec.lines.join(), spec.arrow]}
          draw={(ctx, w, h) => drawLineSign(ctx, w, h, spec)}
        />
      )}
    </group>
  );
}

/** 改札機の列。lineId の線の改札。 */
export function GateRow({
  position,
  count = 4,
  rotationY = 0,
  open = false,
}: {
  position: [number, number, number];
  count?: number;
  rotationY?: number;
  open?: boolean;
}) {
  const geo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const pitch = 0.95;
    for (let i = 0; i <= count; i += 1) {
      const x = (i - count / 2) * pitch;
      parts.push(
        block(0.22, 1.0, 1.5, "#f3efe6", { pos: [x, 0, 0], round: 0.05, surf: "metal" }),
        block(0.25, 0.1, 1.54, "#b9a58d", { pos: [x, 0, 0], round: 0.03 }),
        box(0.25, 0.06, 1.54, "#4f6f86", { pos: [x, 1.01, 0], round: 0.028 }),
        // 横の 線と、カードを のせる 所（まるく 光る 青）
        box(0.232, 0.05, 1.3, "#5fc3a4", { pos: [x, 0.8, 0] }),
        box(0.18, 0.03, 0.24, "#e9f7ff", { pos: [x, 1.05, 0.45], round: 0.012 }),
        cyl(0.065, 0.012, "#2f9fe0", { pos: [x, 1.069, 0.45] }, 16),
        box(0.19, 0.06, 0.13, "#2f4a68", { pos: [x, 1.05, -0.58], round: 0.02 }),
      );
    }
    return merge(parts);
  }, [count]);
  const flaps = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const g = flaps.current;
    if (!g) return;
    // 左の とびらは 0 から、右の とびらは π から、あくと 通る 向き（おく）へ 回る
    g.traverse((c) => {
      const side = c.userData.side as number | undefined;
      if (!side) return;
      const want = (side > 0 ? 0 : Math.PI) + (open ? (side * Math.PI) / 2 : 0);
      c.rotation.y += (want - c.rotation.y) * Math.min(1, dt * 8);
    });
  });
  const flapGeo = useMemo(
    () => box(0.34, 0.32, 0.035, "#f27f8c", { pos: [0.17, 0, 0], round: 0.016 }),
    [],
  );
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={geo} material={FLAT} />
      <group ref={flaps}>
        {Array.from({ length: count }, (_, i) => {
          const x = (i - count / 2) * 0.95;
          return (
            <group key={i}>
              <mesh
                geometry={flapGeo}
                material={FLAT}
                position={[x + 0.11, 0.75, 0.1]}
                userData={{ side: 1 }}
              />
              <mesh
                geometry={flapGeo}
                material={FLAT}
                position={[x + 0.84, 0.75, 0.1]}
                rotation={[0, Math.PI, 0]}
                userData={{ side: -1 }}
              />
            </group>
          );
        })}
      </group>
    </group>
  );
}

/** かべの路線図。 */
export function RouteMapBoard({
  position,
  rotationY = 0,
  here,
}: {
  position: [number, number, number];
  rotationY?: number;
  here?: string;
}) {
  const frame = useMemo(() => box(3.34, 2.14, 0.08, "#c9a77f", { round: 0.03 }), []);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={frame} material={FLAT} />
      <CanvasPanel
        width={3.2}
        height={2.0}
        ppm={420}
        position={[0, 0, 0.045]}
        emissive
        fontText={t("quiz.title")}
        draw={(ctx, w, h) => drawRouteMap(ctx, w, h, t("menu.routemap"), here)}
      />
    </group>
  );
}

/** 電光掲示板。 */
export function LedBoard({
  position,
  rotationY = 0,
  title,
  rows,
  now,
}: {
  position: [number, number, number];
  rotationY?: number;
  title: string;
  rows: LedRow[];
  /** 右上に 出す 今の 時刻（夜の ホーム。この アプリの 中の 時刻）。 */
  now?: string;
}) {
  const frame = useMemo(
    () =>
      merge([
        box(2.32, 0.82, 0.12, "#343848", { round: 0.045, surf: null }),
        box(0.04, 0.8, 0.04, "#d9cfbf", { pos: [-0.8, 0.79, 0] }),
        box(0.04, 0.8, 0.04, "#d9cfbf", { pos: [0.8, 0.79, 0] }),
      ]),
    [],
  );
  const labels = {
    first: t("sign.first"),
    second: t("sign.second"),
    bound: t("sign.bound"),
    track: t("sign.track"),
    last: t("sign.last"),
  };
  const fontText =
    title + rows.map((r) => r.kind + r.dest).join("") + Object.values(labels).join("");
  return (
    <group position={position} rotation={[0, rotationY, 0]} userData={{ noShadow: true }}>
      <mesh geometry={frame} material={FLAT} />
      <CanvasPanel
        width={2.2}
        height={0.7}
        ppm={520}
        position={[0, 0, 0.065]}
        emissive
        fontText={fontText}
        deps={[title, JSON.stringify(rows), now]}
        draw={(ctx, w, h) => drawLed(ctx, w, h, title, rows, labels, now)}
      />
    </group>
  );
}

/** 駅名標（ホームのかべ）。 */
export function StationNameBoard({
  position,
  rotationY = 0,
  station,
  line,
  prev,
  next,
}: {
  position: [number, number, number];
  rotationY?: number;
  station: string;
  line: string;
  prev?: string;
  next?: string;
}) {
  const frame = useMemo(() => box(2.52, 0.92, 0.08, "#e9dfcd", { round: 0.035, surf: null }), []);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={frame} material={FLAT} />
      <CanvasPanel
        width={2.4}
        height={0.8}
        ppm={420}
        position={[0, 0, 0.045]}
        emissive
        fontText={station}
        draw={(ctx, w, h) => drawStationName(ctx, w, h, station, line, prev, next)}
      />
    </group>
  );
}

/** 地下の部屋（床・かべ・天井・柱・天井のあかり）。かべは白いタイル、腰の高さに band の色の帯。 */
export function Hall({
  width,
  depth,
  height = 3.4,
  floor = "#d9d4c8",
  band = "#e5171f",
  pillars = [],
  hole,
  wall,
  roof = "wood",
  wood,
  beams,
}: {
  width: number;
  depth: number;
  height?: number;
  floor?: string;
  band?: string;
  pillars?: [number, number][];
  /** 床にあける穴（下りの階段の入口）。 */
  hole?: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** かべを タイルでは ない 物に する（色と 模様）。 */
  wall?: { color: string; surf: SurfaceName };
  /** 天井の 作り（木の 板と 長い 明かり／ガラスの 大きい アーチの 屋根）。 */
  roof?: Roof;
  /** 天井の 木の 色。 */
  wood?: string;
  /** ガラスの 屋根の とき、看板を つる 白い はり（z）。 */
  beams?: readonly number[];
}) {
  const low = useSettings((s) => s.quality) === "low";
  const holeKey = hole ? `${hole.minX},${hole.maxX},${hole.minZ},${hole.maxZ}` : "";
  const beamKey = beams?.join() ?? "";
  const walls = useMemo<WallSpec[]>(
    () =>
      [-1, 1].flatMap((s) => [
        {
          size: [width, height] as [number, number],
          at: [0, height / 2, (s * depth) / 2] as [number, number, number],
          yaw: s > 0 ? Math.PI : 0,
        },
        {
          size: [depth, height] as [number, number],
          at: [(s * width) / 2, height / 2, 0] as [number, number, number],
          yaw: (-s * Math.PI) / 2,
        },
      ]),
    [width, depth, height],
  );
  const geo = useMemo(() => {
    const W2 = width / 2;
    const D2 = depth / 2;
    // 床（穴があれば、穴のまわりの4枚に分ける）
    const floorParts: THREE.BufferGeometry[] = [];
    const slab = (x0: number, x1: number, z0: number, z1: number) => {
      if (x1 - x0 <= 0 || z1 - z0 <= 0) return;
      floorParts.push(
        box(x1 - x0, 0.1, z1 - z0, floor, { pos: [(x0 + x1) / 2, -0.05, (z0 + z1) / 2] }),
      );
    };
    if (hole) {
      slab(-W2, hole.minX, -D2, D2);
      slab(hole.maxX, W2, -D2, D2);
      slab(hole.minX, hole.maxX, -D2, hole.minZ);
      slab(hole.minX, hole.maxX, hole.maxZ, D2);
    } else slab(-W2, W2, -D2, D2);
    const p: THREE.BufferGeometry[] = [
      ...floorParts,
      // かべの下の幅木（石）と、その 上の 細い 木の ふち
      ...walls.flatMap(({ at, yaw, size: [w] }) =>
        [
          [0.16, 0.06, 0.08, "#a9937c"],
          [0.022, 0.07, 0.17, "#e6c08d"],
        ].map(([h, d, y, c]) =>
          box(w, h as number, d as number, c as string, {
            pos: [at[0] + Math.sin(yaw) * 0.03, y as number, at[2] + Math.cos(yaw) * 0.03],
            rot: [0, yaw, 0],
            surf: null,
          }),
        ),
      ),
    ];
    if (roof === "wood")
      p.push(box(width, 0.1, depth, "#fffaf0", { pos: [0, height + 0.12, 0], surf: null }));
    else {
      // かべの 上の 白い わくと、看板を つる はり（下の 面は 木）
      const steel = "#f3efe6";
      for (const s of [-1, 1]) {
        p.push(
          box(width, 0.2, 0.3, steel, { pos: [0, height + 0.06, s * (D2 - 0.12)], surf: null }),
          box(0.3, 0.2, depth, steel, { pos: [s * (W2 - 0.12), height + 0.06, 0], surf: null }),
        );
        if (pillars.length)
          p.push(
            box(0.2, 0.2, depth, steel, {
              pos: [s * Math.abs(pillars[0]![0]), height + 0.06, 0],
              surf: null,
            }),
          );
      }
      for (const z of beamKey.split(",").filter(Boolean).map(Number))
        p.push(
          box(width, 0.15, 0.1, steel, { pos: [0, height + 0.06, z], surf: null }),
          box(width, 0.02, 0.13, "#cf9f6c", { pos: [0, height - 0.025, z], surf: null }),
        );
    }
    return merge(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, depth, floor, height, holeKey, walls, roof, beamKey]);
  useEffect(() => () => geo.dispose(), [geo]);
  const top = useCallback(() => {
    const L =
      roof === "glass"
        ? glassRoof(width, depth, height + 0.1)
        : woodCeiling(width, depth, height, low, wood);
    const edge = tone(band, [0.84, 0.84, 0.9]);
    for (const one of walls) {
      L.band(one, 0.9, 1.1, 0.012, band, edge);
      for (const y of [0.886, 1.1]) L.band(one, y, y + 0.014, 0.014, "#fff6e4", "#fff6e4");
    }
    return L;
  }, [roof, width, depth, height, low, wood, band, walls]);
  return (
    <>
      <mesh geometry={geo} material={FLAT} />
      <Pillars list={pillars} height={height} band={band} size={0.7} />
      <GlossWalls
        walls={walls}
        map={tileTexture("#fffdf8", "#e2d9cb")}
        color={wall?.color}
        surf={wall?.surf}
        y={[0, height]}
        plan={hallPlan(width, depth, height, roof)}
        gloss={wall ? 0.35 : 1}
      />
      <Lit make={top} />
      {roof === "glass" && <GlassGables width={width} depth={depth} y={height + 0.1} />}
    </>
  );
}

/** ホームの ポスターの ならび（左・右）。数字は 日本の 景色（subway-parts.tsx の JAPAN_GRID）。 */
const POSTERS: readonly [PosterItem[], PosterItem[]] = [
  [2, "nexmax", 0, "manner", 3, "cafe", 1, "osaka", 7, "rush"],
  ["manner", 1, "ginkgo", 6, "nexmax", 5, "cafe", 4, "osaka", 2],
];

/** ホームの まん中の アーチの 天井（はばの 半分・はじまる 高さ・ふくらみ）。 */
const VAULT = { r: 2.24, y: 3.47, rise: 1.18 };
/** 線路の 上の 明かり（ホームの まん中から）。 */
const TRACK_LAMP_X = 6.2;

/** ホームの 天井の 明かりの 図（床と かべに うつる）。 */
const platformPlan = (night: boolean): CeilingPlan => ({
  extent: [-8, -23, 8, 23],
  h: 3.8,
  sky: night ? "#d9b48e" : "#e6eef6",
  draw: (ctx) => {
    const lamp = night ? "#ffd68e" : "#fff0cd";
    lampRect(ctx, 0, 0, 2 * VAULT.r, 46, night ? "#7a5220" : "#5d4e33");
    // アーチの 木の 骨
    ctx.fillStyle = "#1c130a";
    for (let z = -22; z <= 22; z += 2) ctx.fillRect(-VAULT.r, z - 0.08, 2 * VAULT.r, 0.16);
    lampRect(ctx, 0, 0, 1.3, 46, lamp);
    ctx.fillStyle = night ? "#6b4a22" : "#8a6f48";
    for (let z = -22; z <= 22; z += 1) ctx.fillRect(-0.65, z - 0.04, 1.3, 0.08);
    for (const s of [-1, 1]) {
      lampRect(ctx, s * VAULT.r, 0, 0.16, 46, lamp);
      lampRect(ctx, s * TRACK_LAMP_X, 0, 0.26, 46, night ? "#ffe2ae" : "#fffaf0");
    }
  },
});
export const PLATFORM_PLAN = { day: platformPlan(false), night: platformPlan(true) };

/**
 * ホームの 天井: まん中は 木の 骨の アーチと、しょうじの ような 光る 天井。線路の 上は 長い 明かり。
 * 御堂筋線の 古い 駅の、高い アーチの 天井を もとに した 形（写しでは ない）。色は 明かりの 近くほど 明るく ぬって ある。
 */
function platformCeiling(
  length: number,
  sides: number[],
  night: boolean,
  low: boolean,
): LightSheet {
  const L = new LightSheet();
  const { r, y, rise } = VAULT;
  const [half, bay] = [length / 2, 2];
  const seg = low ? 8 : 12;
  const at = (u: number, k = 1): [number, number] => [
    -Math.cos(u * Math.PI) * r * k,
    y + Math.sin(u * Math.PI) * rise * k,
  ];
  // 明るさ: はしの 明かり（cove）と まん中の 光る 天井の 近くが 明るい
  const c = new THREE.Color();
  const [dim, lit] = night ? ["#a87c6c", "#ffd690"] : ["#dcbd96", "#fff1d2"];
  const shell = (u: number, mid: boolean) => {
    const e = Math.min(u, 1 - u);
    const k = Math.exp(-e * 9) * 0.95 + THREE.MathUtils.smoothstep(e, 0.2, 0.42) * 0.8;
    return `#${c
      .set(dim)
      .lerp(linearOf(lit), Math.min(1, k * (mid ? 1 : 0.72)))
      .getHexString()}`;
  };
  const [ribIn, ribLit] = night ? ["#6e4430", "#c98a4c"] : ["#94603a", "#d49c5c"];
  for (let z0 = -half; z0 < half - 0.01; z0 += bay) {
    const zs = [z0, z0 + bay / 2, z0 + bay];
    for (let i = 0; i < seg; i += 1) {
      const [u0, u1] = [i / seg, (i + 1) / seg];
      const [[xa, ya], [xb, yb]] = [at(u0), at(u1)];
      for (const k of [0, 1])
        L.quad(
          [
            [xa, ya, zs[k]!],
            [xb, yb, zs[k]!],
            [xb, yb, zs[k + 1]!],
            [xa, ya, zs[k + 1]!],
          ],
          [shell(u0, k === 1), shell(u1, k === 1), shell(u1, k === 0), shell(u0, k === 0)],
        );
      // 木の 骨（下の 面と、手前・おくの 面）
      const [[xc, yc], [xd, yd]] = [at(u0, 0.945), at(u1, 0.945)];
      const e = Math.abs((u0 + u1) / 2 - 0.5) * 2;
      const wood = `#${c
        .set(ribIn)
        .lerp(linearOf(ribLit), 0.35 + 0.65 * Math.abs(e - 0.45) * 1.8)
        .getHexString()}`;
      const w = 0.075;
      L.quad(
        [
          [xc, yc, z0 - w],
          [xd, yd, z0 - w],
          [xd, yd, z0 + w],
          [xc, yc, z0 + w],
        ],
        wood,
      );
      for (const s of [-1, 1])
        L.quad(
          [
            [xa, ya, z0 + s * w],
            [xb, yb, z0 + s * w],
            [xd, yd, z0 + s * w],
            [xc, yc, z0 + s * w],
          ],
          ribLit,
        );
    }
    // しょうじの ような 光る 天井（1m ごとに 木の さん）
    for (const k of [0, 1]) {
      const z = z0 + 0.5 + k;
      L.down(
        0,
        y + rise - 0.13,
        z,
        1.24,
        1,
        night ? ["#ffdf9e", "#ffe9b8", "#ffdf9e", "#ffd489"] : "#fffbee",
      );
      L.down(0, y + rise - 0.15, z0 + k, 1.3, 0.07, ribLit);
    }
  }
  for (const x of [-0.63, 0, 0.63])
    L.down(x, y + rise - 0.152, 0, x ? 0.075 : 0.035, length, x ? ribLit : ribLit);
  // はしの まるい かべ
  for (const s of [-1, 1])
    for (let i = 0; i < seg; i += 1) {
      const [[xa, ya], [xb, yb]] = [at(i / seg), at((i + 1) / seg)];
      const z = s * (half - 0.02);
      L.quad(
        [
          [xa, y - 0.02, z],
          [xb, y - 0.02, z],
          [xb, yb, z],
          [xa, ya, z],
        ],
        [lit, lit, dim, dim],
      );
    }
  for (const s of [-1, 1]) {
    // アーチの すその 明かりと、木の ふち
    L.down(s * (r + 0.005), y - 0.006, 0, 0.13, length, night ? "#ffe3ab" : "#fffaf0");
    L.quad(
      [
        [s * (r + 0.07), y - 0.09, -half],
        [s * (r + 0.07), y - 0.09, half],
        [s * (r + 0.07), y + 0.02, half],
        [s * (r + 0.07), y + 0.02, -half],
      ],
      ribLit,
    );
    L.down(s * (r + 0.13), y - 0.09, 0, 0.12, length, ribLit);
    // 外がわの 平らな 天井（明かりの 近くほど 明るい）
    const track = sides.includes(s);
    const xs = track ? [2.42, 4.1, 5.3, 6.2, 7.1, 7.8] : [2.42, 3.2, 4.1];
    const tone = night
      ? ["#8f7a8c", "#a88a86", "#d9b083", "#ffe0a8", "#d9b083", "#94809a"]
      : ["#e4d5c1", "#ecdfcb", "#f8ecd8", "#fffaee", "#f8ecd8", "#e6d8c6"];
    for (let i = 0; i < xs.length - 1; i += 1) {
      const [a, b] = [s * xs[i]!, s * xs[i + 1]!];
      const [ca, cb] = track ? [tone[i]!, tone[i + 1]!] : [tone[i]!, tone[i + 1]!];
      L.quad(
        [
          [a, y + 0.03, -half],
          [b, y + 0.03, -half],
          [b, y + 0.03, half],
          [a, y + 0.03, half],
        ],
        [ca, cb, cb, ca],
      );
    }
    const [x0, x1] = [xs[0]!, xs[xs.length - 1]!];
    for (let z = -half + 2; z < half; z += 2)
      L.down((s * (x0 + x1)) / 2, y + 0.026, z, x1 - x0, 0.022, night ? "#7a6880" : "#cdbda6");
    if (!track) continue;
    L.down(s * TRACK_LAMP_X, y - 0.02, 0, 0.34, length, night ? "#c9a478" : "#e9dfcf");
    for (let z = -half + 1; z < half; z += 1.6)
      L.down(s * TRACK_LAMP_X, y - 0.026, z, 0.2, 1.44, night ? "#fff1cf" : "#ffffff");
  }
  return L;
}

const linearOf = (hex: string) => new THREE.Color(hex);

/**
 * ホーム（片側か両側に線路）。z が長い方向。
 * 「8番出口」の地下通路のように: 線路の向こうは白いタイルのかべ・同じポスターが等間隔・長い明かりの列。
 * 線路の 先は トンネルの 口（電球が おくへ ならぶ）。
 * 柱は2列（まん中を歩く人とカメラのじゃまをしない）。pillars で場所を変えられる。
 */
export function PlatformSlab({
  width,
  length,
  tracks,
  lineColor = "#e5171f",
  pillars,
  posters = true,
  posterGap,
  posterKinds = POSTERS,
  night = false,
  beams = [],
}: {
  width: number;
  length: number;
  tracks: ("left" | "right")[];
  lineColor?: string;
  pillars?: [number, number][];
  posters?: boolean;
  /** ポスターを 置かない 所（かべの 側 sx と、z の はんい）。ほかの 広告（夜の ネオンモール）を 置く ため。 */
  posterGap?: { sx: -1 | 1; from: number; to: number };
  /** ポスターの ならび（左の かべ・右の かべ）。駅ごとに 日本の 景色を 変える。 */
  posterKinds?: readonly [PosterItem[], PosterItem[]];
  /** 夜の 駅（電球の 色の 明かりと、すずしい かげ）。 */
  night?: boolean;
  /** 看板を つる 木の はり（z）。アーチの 天井の 下に 横に わたす。 */
  beams?: number[];
}) {
  const low = useSettings((s) => s.quality) === "low";
  const pillarList = useMemo<[number, number][]>(
    () =>
      pillars ??
      [-18, -10, -2, 10, 18].flatMap((z) => [
        [-2.55, z],
        [2.55, z],
      ]),
    [pillars],
  );
  const sideKey = tracks.join();
  const beamKey = beams.join();
  /** 線路のある側は線路の向こう、ない側はホームのすぐ横がかべ。 */
  const wallX = (sx: number) =>
    tracks.includes(sx < 0 ? "left" : "right") ? width / 2 + 3.6 : width / 2 + 0.05;
  const posterZs = useMemo(() => {
    const zs: number[] = [];
    for (let z = -length / 2 + 4; z < length / 2 - 2; z += 4.2)
      if (Math.abs(z + 6) > 1.6) zs.push(z);
    return zs;
  }, [length]);
  const walls = useMemo<WallSpec[]>(
    () => [
      ...[-1, 1].map((sx) => ({
        size: [length, 4.85] as [number, number],
        at: [sx * wallX(sx), 1.18, 0] as [number, number, number],
        yaw: (-sx * Math.PI) / 2,
      })),
      ...[-1, 1].map((sz) => ({
        size: [width + 12, 4.85] as [number, number],
        at: [0, 1.18, (sz * length) / 2] as [number, number, number],
        yaw: sz > 0 ? Math.PI : 0,
      })),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [width, length, sideKey],
  );
  const geo = useMemo(() => {
    const p: THREE.BufferGeometry[] = [
      box(width, 0.2, length, "#d9cdb9", { pos: [0, -0.1, 0] }),
      box(width, 1.0, length, "#d3c5ae", { pos: [0, -0.7, 0], surf: "concrete" }),
      box(width + 12, 0.1, length, night ? "#a7a0b4" : "#c9bfb4", {
        pos: [0, -1.25, 0],
        surf: "ballast",
      }),
      // いちばん 上の 天井（アーチの 上。見えないが、屋根が ある と 分かる ように 置く）
      box(width + 12, 0.15, length, "#fffaf0", { pos: [0, 4.86, 0], surf: null }),
      // ホームのふち（白いへり）
      box(0.25, 0.04, length, "#fffaf0", { pos: [-width / 2 + 0.12, 0.02, 0], surf: "stone" }),
      box(0.25, 0.04, length, "#fffaf0", { pos: [width / 2 - 0.12, 0.02, 0], surf: "stone" }),
      // 看板を つる はり
      ...beamKey
        .split(",")
        .filter(Boolean)
        .map((z) =>
          box(2 * VAULT.r + 0.2, 0.13, 0.12, "#c08a55", { pos: [0, VAULT.y + 0.1, Number(z)] }),
        ),
    ];
    // かべの 線の 色の 帯の、上下の 細い 明るい ふち（長い かべだけ。帯は 天井と いっしょに 描く）
    walls.slice(0, 2).forEach(({ at, yaw, size: [w, h] }) => {
      const y = at[1] - h / 2 + 3.25;
      const out = (d: number): [number, number] => [
        at[0] + Math.sin(yaw) * d,
        at[2] + Math.cos(yaw) * d,
      ];
      for (const dy of [0.125, -0.125]) {
        const [x, z] = out(0.017);
        p.push(
          box(w, 0.028, 0.034, "#fff3dc", { pos: [x, y + dy, z], rot: [0, yaw, 0], surf: null }),
        );
      }
    });
    // ポスターの 上の 小さい 明かり
    for (const sx of [-1, 1])
      for (const z of [...posterZs, -5.4])
        p.push(
          box(0.13, 0.05, 0.56, "#e9c98f", {
            pos: [sx * (wallX(sx) - 0.09), 2.36, z],
            round: 0.02,
            surf: null,
          }),
        );
    // 黄色の点字ブロック（丸い 点の 板。3cm の ふちを 付ける）
    for (const side of [-1, 1]) {
      const x = side * (width / 2 - 0.85);
      p.push(box(0.34, 0.01, length, "#d9b96a", { pos: [x, 0.005, 0], surf: null }));
      p.push(box(0.3, 0.012, length, "#ffd92e", { pos: [x, 0.008, 0], surf: "tenji" }));
    }
    for (const side of tracks) {
      const sx = side === "left" ? -1 : 1;
      const cx = sx * (width / 2 + 1.6);
      // レール（茶色の 足と、みがかれた 明るい 上の 面）と、木の まくらぎ
      for (const dx of [-0.55, 0.55]) {
        p.push(box(0.09, 0.12, length, "#8f7364", { pos: [cx + dx, -1.13, 0], surf: null }));
        p.push(box(0.07, 0.03, length, "#fdf9f0", { pos: [cx + dx, -1.06, 0], surf: "metal" }));
      }
      for (let z = -length / 2 + 0.4; z < length / 2; z += 0.8)
        p.push(box(1.9, 0.08, 0.24, "#a5805c", { pos: [cx, -1.18, z], round: 0 }));
      // 線路の下の待避所（ホームの下のくぼみ）
      p.push(box(0.1, 0.9, length, "#c2b299", { pos: [sx * (width / 2 + 0.05), -0.75, 0] }));
    }
    return merge(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, length, sideKey, lineColor, walls, night, beamKey, posterZs]);
  useEffect(() => () => geo.dispose(), [geo]);

  const ceiling = useCallback(() => {
    const L = platformCeiling(
      length,
      sideKey.split(",").map((s) => (s === "left" ? -1 : 1)),
      night,
      low,
    );
    const [top, bottom]: [string, string] = night
      ? [tone(lineColor, [1, 0.82, 0.72]), tone(lineColor, [0.72, 0.62, 0.8])]
      : [tone(lineColor, [1, 1, 1]), tone(lineColor, [0.84, 0.84, 0.9])];
    walls.forEach((wall, i) => {
      const y = wall.at[1] - wall.size[1] / 2 + (i < 2 ? 3.25 : 2.25);
      L.band(wall, y - 0.112, y + 0.112, 0.02, top, bottom);
    });
    return L;
  }, [length, sideKey, night, low, walls, lineColor]);
  const mouths = useMemo(
    () => sideKey.split(",").map((s) => (s === "left" ? -1 : 1) * (width / 2 + 1.72)),
    [sideKey, width],
  );
  return (
    <>
      <mesh geometry={geo} material={FLAT} />
      <Pillars list={pillarList} height={3.6} band={lineColor} />
      <GlossWalls
        walls={walls}
        map={tileTexture("#fffdf8", "#e2d9cb")}
        y={[-1.24, 3.5]}
        plan={night ? PLATFORM_PLAN.night : PLATFORM_PLAN.day}
        tone={night ? NIGHT_WALL : DAY_WALL}
        spots={night ? NIGHT_SPOTS : DAY_SPOTS}
      />
      <Lit make={ceiling} />
      <TunnelMouths xs={mouths} z={length / 2 - 0.03} />
      {posters &&
        [-1, 1].map((sx) => (
          <PosterRow
            key={sx}
            kinds={posterKinds[sx < 0 ? 0 : 1]}
            x={sx * (wallX(sx) - 0.02)}
            y={1.35}
            zs={
              posterGap?.sx === sx
                ? posterZs.filter((z) => z < posterGap.from || z > posterGap.to)
                : posterZs
            }
            rotationY={(-sx * Math.PI) / 2}
          />
        ))}
    </>
  );
}

/** ポスターの ならび（4.2m ごと）に 合わせた 小さい 明かり。 */
const DAY_SPOTS: WallSpots = [-18, 4.2, 2.36, 0.42];
const NIGHT_SPOTS: WallSpots = [-18, 4.2, 2.36, 1.9];

const TRAIN_CAR_LEN = 20;
const TRAIN_DOOR_SLIDE = 0.56;

/** 電車の 窓の 絵（train-window）が 何 m ぶんか（横）と、窓の 下と 上の 高さ。 */
const WINDOW_VIEW = { w: 2.16, y0: 2.02, y1: 2.95 };
/** 模型の 色 → 新しい 色（明るい クリームの 車体・銀の 屋根）。 */
const TRAIN_PAINT: Record<string, string> = { ece9e4: "#fffaf0", "859497": "#d9d2c5" };

/**
 * polyfork「Commuter Train Car」(commuter-train-car-58ad69) を 日本の 地下鉄らしく する。
 * - 帯（Lineband、既定の黄色 #e7c24c）だけを路線の色（御堂筋線 #e5171f・中央線 #019a66 など）に塗りかえる。
 *   ほかの部位（車体・屋根・窓・尾灯・床下）はすべて無彩色か暗い赤なので、黄色判定だけで帯だけを正確に分離できる。
 * - 車体と 屋根に みがいた 金属の 模様（横の すじ）。
 * - 窓（こい 灰色だけの 部品）には、中の 座席と 明かりの 絵を はる（光を 受けないので、夜は 光って 見える）。描く 回数は 同じ。
 */
function dressTrain(obj: THREE.Object3D, hex: string, night: boolean): void {
  const probe = new THREE.Color();
  const target = new THREE.Color(hex);
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.material = trainBody(night);
    m.geometry = m.geometry.clone();
    const col = m.geometry.getAttribute("color") as THREE.BufferAttribute | undefined;
    if (!col) return;
    const surf = new Uint8Array(col.count);
    let glass = true;
    for (let i = 0; i < col.count; i += 1) {
      probe.setRGB(col.getX(i), col.getY(i), col.getZ(i));
      const name = probe.getHexString();
      if (name !== "555f64") glass = false;
      const paint = TRAIN_PAINT[name];
      if (paint) {
        surf[i] = surfCode("metal", "y");
        probe.set(paint);
        col.setXYZ(i, probe.r, probe.g, probe.b);
        continue;
      }
      probe.convertLinearToSRGB();
      if (probe.r > 0.82 && probe.g > 0.72 && probe.g - probe.b > 0.18) {
        col.setXYZ(i, target.r, target.g, target.b);
      }
    }
    col.needsUpdate = true;
    if (glass) {
      m.geometry.setAttribute("uv", windowUv(m.geometry.getAttribute("position")));
      m.material = artMaterial("train-window", night ? { tone: "#ffe0a6" } : {});
    } else m.geometry.setAttribute("surf", new THREE.BufferAttribute(surf, 1));
  });
}

/** 窓ごとに 絵の まん中を 合わせる（すきまが 10cm より せまい 窓は 1つの 窓と 見る）。 */
function windowUv(pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) {
  const { w, y0, y1 } = WINDOW_VIEW;
  // 横の 窓は z、前と うしろの 窓は x に そって ならぶ
  const along = (i: number) => (Math.abs(pos.getX(i)) > 1.3 ? pos.getZ(i) : pos.getX(i));
  const ends = (i: number) => (Math.abs(pos.getX(i)) > 1.3 ? 0 : 1);
  const middles = [0, 1].map((end) => {
    const at = Array.from({ length: pos.count }, (_, i) => i)
      .filter((i) => ends(i) === end)
      .map(along)
      .sort((a, b) => a - b);
    // 1つの 窓は 1.1m まで。それより 小さい すきまは 同じ 窓の 中
    const spans: [number, number][] = [];
    for (const v of at) {
      const last = spans[spans.length - 1];
      if (last && v - last[1] < 1.1 && v - last[0] < 2.2) last[1] = v;
      else spans.push([v, v]);
    }
    return spans;
  });
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i += 1) {
    const v = along(i);
    const span = middles[ends(i)]!.find(([a, b]) => v >= a - 1e-4 && v <= b + 1e-4) ?? [v, v];
    uv[i * 2] = 0.5 + (v - (span[0] + span[1]) / 2) / w;
    uv[i * 2 + 1] = (pos.getY(i) - y0) / (y1 - y0);
  }
  return new THREE.BufferAttribute(uv, 2);
}

function TrainCarMesh({
  kind,
  color,
  position,
  rotationY = 0,
  doorsOpen = 0,
  night = false,
}: {
  kind: "cab" | "middle";
  color: string;
  position: [number, number, number];
  rotationY?: number;
  doorsOpen?: number;
  night?: boolean;
}) {
  const gltf = useGLTF(`${BASE_URL}models/station/train-${kind}.glb`, `${BASE_URL}draco/`);
  const { obj, doors } = useMemo(() => {
    const clone = gltf.scene.clone(true);
    dressTrain(clone, color, night);
    const doorNodes = {
      lf: clone.getObjectByName("doors-left-front"),
      lr: clone.getObjectByName("doors-left-rear"),
      rf: clone.getObjectByName("doors-right-front"),
      rr: clone.getObjectByName("doors-right-rear"),
    };
    return { obj: clone, doors: doorNodes };
  }, [gltf, color, night]);

  useEffect(() => {
    return () => {
      obj.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) m.geometry.dispose();
      });
    };
  }, [obj]);

  useEffect(() => {
    const d = TRAIN_DOOR_SLIDE * doorsOpen;
    if (doors.lf) doors.lf.position.z = d;
    if (doors.lr) doors.lr.position.z = -d;
    if (doors.rf) doors.rf.position.z = d;
    if (doors.rr) doors.rr.position.z = -d;
  }, [doors, doorsOpen]);

  return <primitive object={obj} position={position} rotation={[0, rotationY, 0]} />;
}

/** 地下鉄の電車（外から見た形）。polyfork の通勤電車モデルに lineId の帯色（御堂筋線の赤など）を当てる。 */
export function TrainExterior({
  lineId,
  cars = 3,
  doorsOpen = 0,
  night = false,
}: {
  lineId: string;
  cars?: number;
  doorsOpen?: number;
  /** 夜: 窓を 電球の 色に する。 */
  night?: boolean;
}) {
  const color = LINE[lineId]?.color ?? "#e5171f";
  const layout = useMemo(() => {
    if (cars <= 1) return [{ kind: "cab" as const, z: 0, rotY: 0 }];
    return Array.from({ length: cars }, (_, i) => {
      const z = (i - (cars - 1) / 2) * TRAIN_CAR_LEN;
      if (i === 0) return { kind: "cab" as const, z, rotY: Math.PI };
      if (i === cars - 1) return { kind: "cab" as const, z, rotY: 0 };
      return { kind: "middle" as const, z, rotY: 0 };
    });
  }, [cars]);

  return (
    <Suspense fallback={null}>
      <group>
        {layout.map((car, i) => (
          <TrainCarMesh
            key={`${i}-${car.kind}`}
            kind={car.kind}
            color={color}
            position={[0, 0, car.z]}
            rotationY={car.rotY}
            doorsOpen={doorsOpen}
            night={night}
          />
        ))}
      </group>
    </Suspense>
  );
}

/** 電車の中（座席・つり革・窓・ドアの上の画面）。 */
export function TrainInterior({
  lineId,
  next,
  len = 16,
}: {
  lineId: string;
  next: string;
  len?: number;
}) {
  const color = LINE[lineId]?.color ?? "#e5171f";
  const geo = useMemo(() => {
    const p: THREE.BufferGeometry[] = [
      box(2.7, 0.08, len, "#9aa0a8", { pos: [0, -0.04, 0] }),
      box(2.7, 0.08, len, "#f2f3f5", { pos: [0, 2.35, 0] }),
      box(2.7, 2.4, 0.1, "#dfe3e8", { pos: [0, 1.2, -len / 2] }),
      box(2.7, 2.4, 0.1, "#dfe3e8", { pos: [0, 1.2, len / 2] }),
    ];
    for (const side of [-1, 1]) {
      p.push(box(0.08, 2.4, len, "#e6e9ed", { pos: [side * 1.35, 1.2, 0] }));
      for (let z = -len / 2 + 1.4; z < len / 2 - 1; z += 4) {
        p.push(block(0.5, 0.45, 2.6, color, { pos: [side * 1.05, 0, z + 1.2] }));
        p.push(box(0.1, 0.5, 2.6, shade(color, 0.85), { pos: [side * 1.28, 0.65, z + 1.2] }));
        p.push(box(0.03, 0.75, 2.2, "#1d2733", { pos: [side * 1.3, 1.45, z + 1.2] }));
      }
      // つり革のバー
      p.push(cyl(0.02, len, "#c0c4ca", { pos: [side * 0.75, 2.05, 0], rot: [Math.PI / 2, 0, 0] }));
      // つり革: バーから下がる 平たいベルトと、まるい輪（通路から見て まるく見える向き）
      for (let z = -len / 2 + 0.6; z < len / 2; z += 0.6) {
        p.push(box(0.03, 0.2, 0.008, "#d9dadc", { pos: [side * 0.75, 1.94, z] }));
        p.push(box(0.04, 0.03, 0.02, "#b8bcc2", { pos: [side * 0.75, 1.835, z] }));
        p.push(ring(0.065, 0.011, "#f6f4ee", { pos: [side * 0.75, 1.755, z] }));
      }
    }
    p.push(box(2.7, 0.06, 0.4, color, { pos: [0, 2.3, 0] }));
    return merge(p);
  }, [len, color]);
  return (
    <group>
      <mesh geometry={geo} material={FLAT} />
      <DoorScreen position={[0, 2.12, -len / 2 + 0.07]} next={next} lineId={lineId} />
      <TrainAds len={len} />
    </group>
  );
}

/**
 * 電車の広告（中吊りと、窓の上のならび）と優先席のしるし。
 * 中吊りは手前の半分だけにする（奥のドアの上の画面「つぎは」が見えるように）。
 */
function TrainAds({ len }: { len: number }) {
  const kinds: PosterKind[] = ["nexmax", "cafe", "osaka", "ginkgo", "manner", "rush"];
  const hanging = [1.5, -1.0, -3.5];
  const above: number[] = [];
  for (let z = -len / 2 + 1.6; z < len / 2 - 1; z += 1.05) above.push(z);
  const strings = useMemo(
    () =>
      merge(
        hanging.flatMap((z) => [
          box(0.01, 0.18, 0.01, "#ccc", { pos: [-0.12, 2.27, z] }),
          box(0.01, 0.18, 0.01, "#ccc", { pos: [0.12, 2.27, z] }),
        ]),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  return (
    <>
      <mesh geometry={strings} material={FLAT} raycast={() => null} />
      {hanging.map((z, i) => (
        <group key={z} position={[0, 2.03, z]} scale={0.36}>
          <Poster kind={kinds[i % kinds.length]!} position={[0, 0, 0.02]} />
          <Poster
            kind={kinds[(i + 3) % kinds.length]!}
            position={[0, 0, -0.02]}
            rotationY={Math.PI}
          />
        </group>
      ))}
      {[-1, 1].map((sx) =>
        above.map((z, i) => (
          <group
            key={`${sx}${z}`}
            position={[sx * 1.3, 2.04, z]}
            rotation={[0, (-sx * Math.PI) / 2, 0]}
            scale={0.26}
          >
            <Poster kind={kinds[(i + (sx > 0 ? 2 : 0)) % kinds.length]!} position={[0, 0, 0]} />
          </group>
        )),
      )}
      {[-1, 1].map((sx) => (
        <CanvasPanel
          key={sx}
          width={0.5}
          height={0.16}
          ppm={600}
          position={[sx * 1.29, 1.95, -len / 2 + 1.6]}
          rotation={[0, (-sx * Math.PI) / 2, 0]}
          fontText={t("sign.priority")}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#f08a24";
            ctx.fillRect(0, 0, w, h);
            drawRuby(ctx, t("sign.priority"), w / 2, h * 0.84, {
              size: h * 0.48,
              color: "#ffffff",
              align: "center",
              rubyColor: "#fff3c4",
            });
          }}
        />
      ))}
    </>
  );
}

/** ドアの上の画面（つぎは ○○）。 */
export function DoorScreen({
  position,
  next,
  lineId,
  rotationY = 0,
}: {
  position: [number, number, number];
  next: string;
  lineId: string;
  rotationY?: number;
}) {
  const line = LINE[lineId];
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <CanvasPanel
        width={1.1}
        height={0.32}
        ppm={700}
        emissive
        fontText={t("sign.next") + next}
        deps={[next]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#0e1a2c";
          ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = line?.color ?? "#e5171f";
          ctx.fillRect(0, 0, w * 0.04, h);
          drawRuby(ctx, t("sign.next"), w * 0.07, h * 0.62, {
            size: h * 0.22,
            color: "#ffffff",
            rubyColor: "#ffffff",
          });
          drawRuby(ctx, next, w * 0.58, h * 0.78, {
            size: h * 0.42,
            color: "#ffffff",
            rubyColor: "#ffffff",
            align: "center",
          });
        }}
      />
    </group>
  );
}

/**
 * 小さい 案内の 札（こい 紺の 地に 白い 字。ふりがなも 白）。
 * 夜の ホームで「時刻は この アプリの 中の 時刻です」を 3D の 中に 出す（作り物の 数字だと 分かる ように）。
 */
export function NoteBoard({
  position,
  rotationY = 0,
  width,
  height,
  text,
}: {
  position: [number, number, number];
  rotationY?: number;
  width: number;
  height: number;
  text: string;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]} userData={{ noShadow: true }}>
      <CanvasPanel
        width={width}
        height={height}
        ppm={520}
        emissive
        fontText={text}
        deps={[text]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#1d2f5c";
          ctx.fillRect(0, 0, w, h);
          drawRuby(ctx, text, w / 2, h * 0.84, {
            size: h * 0.4,
            color: "#ffffff",
            rubyColor: "#ffffff",
            align: "center",
          });
        }}
      />
    </group>
  );
}
