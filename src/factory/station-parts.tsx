import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { BASE_URL } from "@/lib/env";
import { t } from "@/lib/t";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { block, box, cyl, FLAT, merge, ring, shade } from "@/factory/kit";
import {
  drawLed,
  drawLineSign,
  drawRouteMap,
  drawStationName,
  LINE,
  type LedRow,
  type LineSignSpec,
} from "@/factory/signs";
import { drawRuby } from "@/factory/text-canvas";
import {
  LightStrips,
  Pillars,
  Poster,
  PosterRow,
  TileWall,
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
        box(0.85, 1.7, 0.6, "#c9ced6", { pos: [0, 0.85, 0] }),
        box(0.88, 0.1, 0.64, "#9aa2ad", { pos: [0, 1.75, 0] }),
        box(0.66, 0.42, 0.05, "#3b6aa0", { pos: [0, 1.2, 0.3], rot: [-0.18, 0, 0] }),
        box(0.3, 0.05, 0.05, "#1c1c22", { pos: [-0.2, 0.86, 0.31] }),
        box(0.5, 0.16, 0.04, "#ffffff", { pos: [0, 1.6, 0.31] }),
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

/** 天井から下がる看板。 */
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
  const frame = useMemo(
    () =>
      merge([
        box(width + 0.08, height + 0.08, 0.06, "#2a2f3a"),
        box(0.04, 0.6, 0.04, "#666", { pos: [-width / 3, height / 2 + 0.3, 0] }),
        box(0.04, 0.6, 0.04, "#666", { pos: [width / 3, height / 2 + 0.3, 0] }),
      ]),
    [width, height],
  );
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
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
      parts.push(block(0.22, 1.0, 1.5, "#d7dbe2", { pos: [x, 0, 0] }));
      parts.push(box(0.24, 0.05, 1.52, "#5b6372", { pos: [x, 1.02, 0] }));
      parts.push(box(0.2, 0.03, 0.22, "#3fb4ff", { pos: [x, 1.05, 0.45] }));
      parts.push(box(0.2, 0.06, 0.12, "#25303f", { pos: [x, 1.0, -0.6] }));
    }
    return merge(parts);
  }, [count]);
  const flaps = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const g = flaps.current;
    if (!g) return;
    g.children.forEach((c) => {
      const want = open ? Math.PI / 2 : 0;
      c.rotation.y += (want * (c.userData.side as number) - c.rotation.y) * Math.min(1, dt * 8);
    });
  });
  const flapGeo = useMemo(() => box(0.34, 0.3, 0.03, "#e85c7a", { pos: [0.17, 0, 0] }), []);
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
  const frame = useMemo(() => box(3.3, 2.1, 0.08, "#20283a"), []);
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
        box(2.3, 0.78, 0.12, "#1a1a1e"),
        box(0.05, 0.8, 0.05, "#555", { pos: [-0.8, 0.79, 0] }),
        box(0.05, 0.8, 0.05, "#555", { pos: [0.8, 0.79, 0] }),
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
    <group position={position} rotation={[0, rotationY, 0]}>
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
  const frame = useMemo(() => box(2.5, 0.9, 0.08, "#c4c9d2"), []);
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
}: {
  width: number;
  depth: number;
  height?: number;
  floor?: string;
  band?: string;
  pillars?: [number, number][];
  /** 床にあける穴（下りの階段の入口）。 */
  hole?: { minX: number; maxX: number; minZ: number; maxZ: number };
}) {
  const holeKey = hole ? `${hole.minX},${hole.maxX},${hole.minZ},${hole.maxZ}` : "";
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
      box(width, 0.1, depth, "#eceef0", { pos: [0, height, 0] }),
      // かべの下の幅木
      box(width, 0.16, 0.06, "#9aa0a8", { pos: [0, 0.08, -depth / 2 + 0.03] }),
      box(width, 0.16, 0.06, "#9aa0a8", { pos: [0, 0.08, depth / 2 - 0.03] }),
      box(0.06, 0.16, depth, "#9aa0a8", { pos: [-width / 2 + 0.03, 0.08, 0] }),
      box(0.06, 0.16, depth, "#9aa0a8", { pos: [width / 2 - 0.03, 0.08, 0] }),
    ];
    // 床のタイルの線（穴の上には引かない）
    const line = shade(floor, 0.9);
    const segZ = (x: number, z0: number, z1: number) =>
      z1 > z0 && p.push(box(0.025, 0.004, z1 - z0, line, { pos: [x, 0.002, (z0 + z1) / 2] }));
    const segX = (z: number, x0: number, x1: number) =>
      x1 > x0 && p.push(box(x1 - x0, 0.004, 0.025, line, { pos: [(x0 + x1) / 2, 0.002, z] }));
    for (let x = -W2 + 1; x < W2; x += 1) {
      if (hole && x > hole.minX && x < hole.maxX) {
        segZ(x, -D2, hole.minZ);
        segZ(x, hole.maxZ, D2);
      } else segZ(x, -D2, D2);
    }
    for (let z = -D2 + 1; z < D2; z += 1) {
      if (hole && z > hole.minZ && z < hole.maxZ) {
        segX(z, -W2, hole.minX);
        segX(z, hole.maxX, W2);
      } else segX(z, -W2, W2);
    }
    return merge(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, depth, floor, height, holeKey]);
  return (
    <>
      <mesh geometry={geo} material={FLAT} />
      <Pillars list={pillars} height={height} band={band} size={0.7} />
      <TileWall
        size={[width, height]}
        position={[0, height / 2, -depth / 2]}
        band={band}
        bandY={1.0}
      />
      <TileWall
        size={[width, height]}
        position={[0, height / 2, depth / 2]}
        rotationY={Math.PI}
        band={band}
        bandY={1.0}
      />
      <TileWall
        size={[depth, height]}
        position={[-width / 2, height / 2, 0]}
        rotationY={Math.PI / 2}
        band={band}
        bandY={1.0}
      />
      <TileWall
        size={[depth, height]}
        position={[width / 2, height / 2, 0]}
        rotationY={-Math.PI / 2}
        band={band}
        bandY={1.0}
      />
      <LightStrips
        xs={Array.from({ length: Math.floor(width / 4) }, (_, i) => -width / 2 + 2 + i * 4)}
        y={height - 0.1}
        from={-depth / 2 + 0.5}
        to={depth / 2 - 0.5}
      />
    </>
  );
}

/**
 * ホーム（片側か両側に線路）。z が長い方向。
 * 「8番出口」の地下通路のように: 線路の向こうは白いタイルのかべ・同じポスターが等間隔・長い蛍光灯の列。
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
}: {
  width: number;
  length: number;
  tracks: ("left" | "right")[];
  lineColor?: string;
  pillars?: [number, number][];
  posters?: boolean;
  /** ポスターを 置かない 所（かべの 側 sx と、z の はんい）。ほかの 広告（夜の ネオンモール）を 置く ため。 */
  posterGap?: { sx: -1 | 1; from: number; to: number };
}) {
  const pillarList = useMemo<[number, number][]>(
    () =>
      pillars ??
      [-18, -10, -2, 10, 18].flatMap((z) => [
        [-2.55, z],
        [2.55, z],
      ]),
    [pillars],
  );
  const geo = useMemo(() => {
    const p: THREE.BufferGeometry[] = [
      box(width, 0.2, length, "#cfcac0", { pos: [0, -0.1, 0] }),
      box(width, 1.0, length, "#8d8a84", { pos: [0, -0.7, 0] }),
      box(width + 12, 0.1, length, "#3b3a38", { pos: [0, -1.25, 0] }),
      box(width + 12, 0.15, length, "#e9ebee", { pos: [0, 3.6, 0] }),
      // ホームのふち（白いへり）
      box(0.25, 0.04, length, "#f2f2ee", { pos: [-width / 2 + 0.12, 0.02, 0] }),
      box(0.25, 0.04, length, "#f2f2ee", { pos: [width / 2 - 0.12, 0.02, 0] }),
    ];
    // 床のタイルの目地
    for (let z = -length / 2 + 1; z < length / 2; z += 1)
      p.push(box(width - 0.6, 0.004, 0.025, "#bdb8ad", { pos: [0, 0.002, z] }));
    // 黄色の点字ブロック
    for (const side of [-1, 1]) {
      p.push(box(0.3, 0.012, length, "#f2c230", { pos: [side * (width / 2 - 0.85), 0.006, 0] }));
      for (let z = -length / 2 + 0.15; z < length / 2; z += 0.3)
        p.push(box(0.26, 0.01, 0.03, "#d8a91f", { pos: [side * (width / 2 - 0.85), 0.014, z] }));
    }
    for (const side of tracks) {
      const sx = side === "left" ? -1 : 1;
      const cx = sx * (width / 2 + 1.6);
      p.push(box(0.08, 0.15, length, "#8a8f96", { pos: [cx - 0.55, -1.12, 0] }));
      p.push(box(0.08, 0.15, length, "#8a8f96", { pos: [cx + 0.55, -1.12, 0] }));
      for (let z = -length / 2; z < length / 2; z += 0.8)
        p.push(box(1.8, 0.08, 0.22, "#5a514a", { pos: [cx, -1.18, z] }));
      // 線路の下の待避所（ホームの下のくぼみ）
      p.push(box(0.1, 0.9, length, "#4a4844", { pos: [sx * (width / 2 + 0.05), -0.75, 0] }));
    }
    return merge(p);
  }, [width, length, tracks]);

  /** 線路のある側は線路の向こう、ない側はホームのすぐ横がかべ。 */
  const wallX = (sx: number) =>
    tracks.includes(sx < 0 ? "left" : "right") ? width / 2 + 3.6 : width / 2 + 0.05;
  const posterZs = useMemo(() => {
    const zs: number[] = [];
    for (let z = -length / 2 + 4; z < length / 2 - 2; z += 4.2)
      if (Math.abs(z + 6) > 1.6) zs.push(z);
    return zs;
  }, [length]);
  return (
    <>
      <mesh geometry={geo} material={FLAT} />
      <Pillars list={pillarList} height={3.6} band={lineColor} />
      {/* 線路の向こうのかべ（白いタイル・線の色の帯） */}
      {[-1, 1].map((sx) => (
        <TileWall
          key={sx}
          size={[length, 4.85]}
          position={[sx * wallX(sx), 1.18, 0]}
          rotationY={(-sx * Math.PI) / 2}
          band={lineColor}
          bandY={3.25}
        />
      ))}
      {/* はしのかべ */}
      {[-1, 1].map((sz) => (
        <TileWall
          key={sz}
          size={[width + 12, 4.85]}
          position={[0, 1.18, (sz * length) / 2]}
          rotationY={sz > 0 ? Math.PI : 0}
          band={lineColor}
          bandY={2.25}
        />
      ))}
      {posters &&
        [-1, 1].map((sx) => (
          <PosterRow
            key={sx}
            kinds={
              sx < 0
                ? ["nexmax", "manner", "osaka", "nexmax", "cafe", "rush"]
                : ["manner", "ginkgo", "nexmax", "cafe", "manner", "osaka"]
            }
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
      <LightStrips xs={[-1.6, 1.6]} y={3.48} from={-length / 2 + 0.5} to={length / 2 - 0.5} />
      <LightStrips
        xs={[-1, 1].filter((sx) => wallX(sx) > width / 2 + 1).map((sx) => sx * (wallX(sx) - 1.4))}
        y={3.48}
        from={-length / 2 + 0.5}
        to={length / 2 - 0.5}
      />
    </>
  );
}

const TRAIN_CAR_LEN = 20;
const TRAIN_DOOR_SLIDE = 0.56;

/**
 * polyfork「Commuter Train Car」(commuter-train-car-58ad69) の帯（Lineband、既定の黄色 #e7c24c）だけを
 * 路線の色（御堂筋線 #e5171f・中央線 #019a66 など）に塗りかえる。
 * ほかの部位（車体・屋根・窓・尾灯・床下）はすべて無彩色か暗い赤なので、黄色判定だけで帯だけを正確に分離できる。
 */
function recolorTrainBand(obj: THREE.Object3D, hex: string): void {
  const probe = new THREE.Color();
  const target = new THREE.Color(hex);
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.material = FLAT;
    m.geometry = m.geometry.clone();
    const col = m.geometry.getAttribute("color") as THREE.BufferAttribute | undefined;
    if (!col) return;
    for (let i = 0; i < col.count; i += 1) {
      probe.setRGB(col.getX(i), col.getY(i), col.getZ(i)).convertLinearToSRGB();
      if (probe.r > 0.82 && probe.g > 0.72 && probe.g - probe.b > 0.18) {
        col.setXYZ(i, target.r, target.g, target.b);
      }
    }
    col.needsUpdate = true;
  });
}

function TrainCarMesh({
  kind,
  color,
  position,
  rotationY = 0,
  doorsOpen = 0,
}: {
  kind: "cab" | "middle";
  color: string;
  position: [number, number, number];
  rotationY?: number;
  doorsOpen?: number;
}) {
  const gltf = useGLTF(`${BASE_URL}models/station/train-${kind}.glb`, `${BASE_URL}draco/`);
  const { obj, doors } = useMemo(() => {
    const clone = gltf.scene.clone(true);
    recolorTrainBand(clone, color);
    const doorNodes = {
      lf: clone.getObjectByName("doors-left-front"),
      lr: clone.getObjectByName("doors-left-rear"),
      rf: clone.getObjectByName("doors-right-front"),
      rr: clone.getObjectByName("doors-right-rear"),
    };
    return { obj: clone, doors: doorNodes };
  }, [gltf, color]);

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
}: {
  lineId: string;
  cars?: number;
  doorsOpen?: number;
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
    <group position={position} rotation={[0, rotationY, 0]}>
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
