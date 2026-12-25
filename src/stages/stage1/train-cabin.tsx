import { useFrame } from "@react-three/fiber";
import { useCallback, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { ArtQuads, artTexture, type ArtItem } from "@/factory/art";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { box, cyl, FLAT, merge, paint, ring, type PartOpts } from "@/factory/kit";
import { DoorScreen } from "@/factory/station-parts";
import { Poster, type PosterKind } from "@/factory/subway-parts";
import { drawRuby } from "@/factory/text-canvas";
import { t } from "@/lib/t";
import { pool, random, type Parts, type PaintFloor } from "@/stages/travel-art/drawing";
import { Detail, Surface } from "@/stages/travel-art/surfaces";

/**
 * 地下鉄の 車内（TrainScene だけが 使う）。明るい クリーム色の かべ・丸い 天井・もこもこの 席・
 * 窓の 外を 流れる トンネルの 灯り。席・かべ・手すりは 1つの 形、窓の 絵も 1回で 描く。
 */

const LEN = 16;
const BAYS = [-5.4, -1.4, 2.6, 6.6];
/** 左の 席は 少し 奥（寝て いる 人が ちょうど 席に 座る）。 */
const bayZ = (side: number, z: number) => (side < 0 ? z - 0.4 : z);
const SIDES = [-1, 1] as const;
const WIN_W = 2.12;
const WIN_H = 0.74;
const WIN_Y = 1.47;
/** 窓の 絵 1まい 分の 長さ（m）。 */
const VIEW_LEN = WIN_H * 4;

const LOOK = {
  M: { seat: "#f1aaa3", light: "#f9cdc6", edge: "#d47f78" },
  C: { seat: "#66c2ab", light: "#9adcc8", edge: "#35897a" },
};
const CREAM = "#fdfbf6";
const FRAME = "#dfe6ea";
const STEEL = "#b9c3cb";

/** 模様の ない つるつるの 板（電車の かべは しっくいに しない）。 */
const slick = (w: number, h: number, d: number, c: string, o: PartOpts = {}) =>
  box(w, h, d, c, { surf: null, ...o });

function cabin(low: boolean, kind: "M" | "C"): Parts {
  const c = LOOK[kind];
  const p: Parts = [
    slick(2.76, 0.08, LEN, "#b9b3ad", { pos: [0, -0.04, 0] }),
    slick(1.9, 0.06, LEN, "#ffffff", { pos: [0, 2.36, 0] }),
    slick(2.76, 2.42, 0.1, CREAM, { pos: [0, 1.2, -LEN / 2] }),
    slick(2.76, 2.42, 0.1, CREAM, { pos: [0, 1.2, LEN / 2] }),
  ];
  for (const s of SIDES) {
    p.push(
      slick(0.08, 2.4, LEN, CREAM, { pos: [s * 1.35, 1.2, 0] }),
      // 天井の かどを ななめに（丸く 見える）
      slick(0.5, 0.05, LEN, "#ffffff", { pos: [s * 1.1, 2.27, 0], rot: [0, 0, -s * 0.46] }),
      // 照明の まわりの わくと、天井の つぎ目
      slick(0.34, 0.03, 15.7, "#eef1f1", { pos: [s * 0.5, 2.326, 0] }),
      // かべの 下の 線と はば木
      slick(0.012, 0.05, LEN, c.light, { pos: [s * 1.306, 1.0, 0] }),
      slick(0.02, 0.12, LEN, "#cfc6bb", { pos: [s * 1.302, 0.06, 0] }),
      cyl(0.019, LEN - 0.3, STEEL, { pos: [s * 0.75, 2.06, 0], rot: [Math.PI / 2, 0, 0] }, 8),
    );
    for (const z0 of BAYS) {
      const z = bayZ(s, z0);
      // 窓わく（丸い かど）と 上下に 分かれる 線
      p.push(
        slick(0.05, WIN_H + 0.16, 0.08, FRAME, { pos: [s * 1.292, WIN_Y, z - WIN_W / 2 - 0.03] }),
        slick(0.05, WIN_H + 0.16, 0.08, FRAME, { pos: [s * 1.292, WIN_Y, z + WIN_W / 2 + 0.03] }),
        slick(0.05, 0.08, WIN_W + 0.06, FRAME, { pos: [s * 1.292, WIN_Y + WIN_H / 2 + 0.03, z] }),
        slick(0.1, 0.05, WIN_W + 0.16, "#f4f6f5", {
          pos: [s * 1.27, WIN_Y - WIN_H / 2 - 0.02, z],
        }),
        slick(0.022, 0.03, WIN_W, FRAME, { pos: [s * 1.289, WIN_Y + 0.14, z] }),
        slick(0.022, WIN_H, 0.04, FRAME, { pos: [s * 1.289, WIN_Y, z] }),
      );
      // 荷だな（細い 銀の 棒）
      p.push(
        cyl(0.016, 2.5, "#e6eaec", { pos: [s * 1.02, 1.93, z], rot: [Math.PI / 2, 0, 0] }, 8),
        cyl(0.011, 2.5, STEEL, { pos: [s * 1.02, 2.0, z], rot: [Math.PI / 2, 0, 0] }, 6),
        ...[-1.1, 0, 1.1].map((dz) =>
          slick(0.3, 0.03, 0.035, "#e6eaec", { pos: [s * 1.16, 1.905, z + dz] }),
        ),
      );
      const bars = low ? 3 : 6;
      for (let i = 0; i < bars; i += 1)
        p.push(
          cyl(
            0.007,
            2.46,
            STEEL,
            { pos: [s * (1.06 + (i * 0.22) / (bars - 1)), 1.92, z], rot: [Math.PI / 2, 0, 0] },
            low ? 4 : 5,
          ),
        );
      // 席: 台・5人分の ふっくらした 座面と せもたれ
      p.push(
        slick(0.44, 0.3, 2.6, "#e4ddd2", { pos: [s * 1.06, 0.15, z] }),
        slick(0.04, 0.1, 2.6, c.edge, { pos: [s * 0.84, 0.31, z], round: 0.015 }),
        slick(0.42, 0.1, 2.58, c.edge, { pos: [s * 1.07, 0.37, z] }),
        slick(0.05, 0.4, 2.58, c.edge, { pos: [s * 1.26, 0.7, z] }),
        // 座面と 背の 間（クッションの 丸い かどの すき間から 白い かべが 見えない ように）
        slick(0.07, 0.16, 2.58, c.seat, { pos: [s * 1.24, 0.47, z] }),
      );
      for (let j = 0; j < 5; j += 1) {
        const dz = z + (j - 2) * 0.52;
        p.push(
          box(0.5, 0.15, 0.51, c.seat, { pos: [s * 1.05, 0.4, dz], round: 0.05, surf: "moquette" }),
          box(0.13, 0.46, 0.505, c.seat, {
            pos: [s * 1.235, 0.7, dz],
            rot: [0, 0, -s * 0.09],
            round: 0.05,
            surf: "moquette",
          }),
          box(0.115, 0.1, 0.5, c.light, {
            pos: [s * 1.222, 0.93, dz],
            rot: [0, 0, -s * 0.09],
            round: 0.045,
            surf: "moquette",
          }),
        );
      }
      // 席の はしの 白い 仕切りと、たての 手すり
      for (const k of SIDES) {
        const e = z + k * 1.33;
        // 押せる ドアの となりは あける（ネクマックスと ドアが 見える ように）
        if (s > 0 && Math.abs(e - 0.6) < 1) continue;
        p.push(
          slick(0.44, 0.62, 0.045, "#f7f3ea", { pos: [s * 1.06, 0.52, e], round: 0.02 }),
          slick(0.46, 0.05, 0.06, c.light, { pos: [s * 1.06, 0.85, e], round: 0.02 }),
          cyl(0.02, 1.24, "#d3dade", { pos: [s * 0.84, 1.44, e] }, low ? 6 : 10),
        );
      }
    }
    // つり革（白い 輪と 明るい ベルト）
    for (let z = -7.4; z < 1.6; z += low ? 1.0 : 0.62) {
      p.push(
        slick(0.03, 0.19, 0.01, "#f1ede4", { pos: [s * 0.75, 1.95, z] }),
        slick(0.05, 0.036, 0.026, c.light, { pos: [s * 0.75, 1.85, z] }),
        ring(0.066, 0.0125, "#fffaf0", { pos: [s * 0.75, 1.77, z] }, low ? 10 : 18),
      );
    }
    // 開かない ドア（左の 3つと、右の 奥と 手前）。右の まん中は 押せる ドア
    for (const z0 of [-3.4, 0.6, 4.6]) {
      if (s > 0 && z0 === 0.6) continue;
      const z = bayZ(s, z0);
      for (const k of SIDES) {
        const dz = z + k * 0.31;
        p.push(
          slick(0.03, 1.92, 0.6, "#eef2f3", { pos: [s * 1.3, 0.98, dz], round: 0.02 }),
          slick(0.04, 0.82, 0.045, FRAME, { pos: [s * 1.288, 1.42, dz + 0.215] }),
          slick(0.04, 0.82, 0.045, FRAME, { pos: [s * 1.288, 1.42, dz - 0.215] }),
          slick(0.04, 0.045, 0.47, FRAME, { pos: [s * 1.288, 1.83, dz] }),
          slick(0.04, 0.045, 0.47, FRAME, { pos: [s * 1.288, 1.01, dz] }),
          slick(0.034, 0.05, 0.6, c.light, { pos: [s * 1.299, 0.72, dz] }),
          slick(0.034, 0.05, 0.6, "#f4c95e", { pos: [s * 1.299, 0.07, dz] }),
        );
      }
      p.push(
        slick(0.036, 1.92, 0.016, "#aab6be", { pos: [s * 1.298, 0.98, z] }),
        slick(0.09, 0.24, 1.36, "#f7f3ea", { pos: [s * 1.29, 2.05, z], round: 0.03 }),
        slick(0.34, 0.008, 1.2, "#f4cf72", { pos: [s * 1.12, 0.006, z] }),
      );
    }
  }
  p.push(slick(0.34, 0.008, 1.2, "#f4cf72", { pos: [1.12, 0.006, 0.6] }));
  // 押せる ドアの まわりの わく
  p.push(
    slick(0.09, 0.24, 1.36, "#f7f3ea", { pos: [1.29, 2.09, 0.6], round: 0.03 }),
    slick(0.07, 1.96, 0.05, FRAME, { pos: [1.29, 0.98, -0.06] }),
    slick(0.07, 1.96, 0.05, FRAME, { pos: [1.29, 0.98, 1.26] }),
  );
  // となりの 車りょうへ 行く 戸
  p.push(
    slick(1.06, 1.94, 0.05, FRAME, { pos: [0, 0.97, -7.93], round: 0.02 }),
    slick(0.9, 1.84, 0.05, "#f7f3ea", { pos: [0, 0.92, -7.91], round: 0.02 }),
    slick(0.62, 0.92, 0.03, FRAME, { pos: [0, 1.28, -7.885], round: 0.012 }),
    slick(0.52, 0.82, 0.03, "#cfe4ee", { pos: [0, 1.28, -7.875], round: 0.012 }),
    slick(0.12, 0.8, 0.012, "#e9f4f9", { pos: [-0.12, 1.28, -7.857], rot: [0, 0, -0.16] }),
    slick(0.05, 0.28, 0.05, STEEL, { pos: [0.37, 0.92, -7.87], round: 0.02 }),
    slick(0.9, 0.12, 0.03, c.light, { pos: [0, 0.1, -7.88] }),
  );
  // 広告を つる 金具
  for (const z of ADS)
    for (const x of [-0.11, 0.11])
      p.push(slick(0.012, 0.13, 0.012, STEEL, { pos: [x, 2.27, z], round: 0 }));
  return p;
}

/** 中づり（奥の「つぎは」の 画面が 見える ように 2つ）。 */
const ADS = [1.5, -1.6];

/** 車内の 床。灯りの 反射と、席の 下の うすい かげ。 */
const floors: Record<"day" | "night", PaintFloor> = {
  day: (ctx) => drawFloor(ctx, "#cfc6bd"),
  night: (ctx) => drawFloor(ctx, "#c5b8b2"),
};
function drawFloor(ctx: CanvasRenderingContext2D, base: string) {
  const r = random(41);
  ctx.fillStyle = base;
  ctx.fillRect(-1.3, -8, 2.6, 16);
  for (let i = 0; i < 5200; i += 1) {
    ctx.fillStyle = ["#ffffff70", "#a89c9238", "#e8b7a245", "#93b4b438"][i % 4]!;
    ctx.fillRect(-1.3 + r() * 2.6, -8 + r() * 16, 0.012 + r() * 0.02, 0.012 + r() * 0.02);
  }
  // まん中の 明るい 通り道
  ctx.fillStyle = "#fff8ec40";
  ctx.fillRect(-0.56, -8, 1.12, 16);
  for (const s of SIDES) {
    ctx.fillStyle = "#b2a79c";
    ctx.fillRect(s * 0.57 - 0.012, -8, 0.024, 16);
    pool(ctx, s * 1.0, 0, 0.36, 13, "#6b5a6a5a");
    for (let z = -6; z <= 6; z += 4) pool(ctx, s * 0.36, z, 0.2, 2.6, "#fffaeaa8");
  }
}

/** 天井の 灯り（光る 2本）。 */
function Lamps({ night, low }: { night: boolean; low: boolean }) {
  const geo = useMemo(() => {
    const p: Parts = [];
    const n = low ? 4 : 8;
    for (const s of SIDES)
      for (let i = 0; i < n; i += 1)
        p.push(
          paint(new THREE.BoxGeometry(0.24, 0.02, 15.4 / n - 0.05), "#ffffff").translate(
            s * 0.5,
            2.306,
            -7.7 + (15.4 / n) * (i + 0.5),
          ),
        );
    return merge(p);
  }, [low]);
  const mat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: night ? "#fff1d2" : "#fffdf4", toneMapped: false }),
    [night],
  );
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => mat.dispose(), [mat]);
  return <mesh geometry={geo} material={mat} raycast={() => null} />;
}

/** 窓の 外（トンネルの 灯りが 流れる。止まると 止まる。動きを 減らす 設定では 動かさない）。 */
function WindowView({ night, moving, still }: { night: boolean; moving: boolean; still: boolean }) {
  const name = night ? "train-tunnel-night" : "train-tunnel";
  const items = useMemo(() => {
    const out: ArtItem[] = [];
    for (const s of SIDES) {
      const put = (z: number, w: number, h: number, y: number, x: number, u: number) => {
        const k = w / VIEW_LEN;
        out.push({
          at: [s * x, y, z],
          size: [w, h],
          yaw: (-s * Math.PI) / 2,
          // 両がわとも、奥から 手前へ 流れる
          crop: s > 0 ? [u, 0, u + k, 1] : [u + k, 0, u, 1],
        });
      };
      BAYS.forEach((z, i) => put(bayZ(s, z), WIN_W, WIN_H, WIN_Y, 1.283, i * 0.37));
      for (const z0 of [-3.4, 0.6, 4.6]) {
        if (s > 0 && z0 === 0.6) continue;
        for (const k of SIDES)
          put(bayZ(s, z0) + k * 0.31, 0.4, 0.78, 1.42, 1.28, 0.2 + z0 * 0.1 + k * 0.1);
      }
    }
    return out;
  }, []);
  const speed = useRef(0);
  const tex = artTexture(name);
  tex.wrapS = THREE.RepeatWrapping;
  useFrame((_, dt) => {
    if (still) return;
    const step = Math.min(dt, 0.1);
    speed.current += ((moving ? 1.5 : 0) - speed.current) * Math.min(1, step * 1.4);
    if (speed.current > 0.002) tex.offset.x = (tex.offset.x - speed.current * step) % 1;
  });
  return <ArtQuads name={name} items={items} />;
}

/** 窓の 上の 広告・中づり・優先席の しるし。 */
function CabinSigns() {
  const kinds: PosterKind[] = ["nexmax", "cafe", "osaka", "ginkgo", "manner", "rush"];
  return (
    <>
      {ADS.map((z, i) => (
        <group key={z} position={[0, 2.03, z]} scale={0.36}>
          <Poster kind={kinds[i * 2]!} position={[0, 0, 0]} />
        </group>
      ))}
      {SIDES.map((s) =>
        BAYS.slice(0, 3).flatMap((z0, i) =>
          [0.2].map((dz, j) => (
            <group
              key={`${s}${z0}${dz}`}
              position={[s * 1.297, 2.1, bayZ(s, z0) + dz + 0.3]}
              rotation={[0, (-s * Math.PI) / 2, 0]}
              scale={0.21}
            >
              <Poster
                kind={kinds[(i * 2 + j + (s > 0 ? 3 : 0)) % kinds.length]!}
                position={[0, 0, 0]}
              />
            </group>
          )),
        ),
      )}
      {SIDES.map((s) => (
        <CanvasPanel
          key={s}
          width={0.5}
          height={0.16}
          ppm={600}
          position={[s * 1.284, 1.95, -LEN / 2 + 1.6]}
          rotation={[0, (-s * Math.PI) / 2, 0]}
          fontText={t("sign.priority")}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#d9701a";
            ctx.fillRect(0, 0, w, h);
            drawRuby(ctx, t("sign.priority"), w / 2, h * 0.84, {
              size: h * 0.48,
              color: "#ffffff",
              align: "center",
              rubyColor: "#ffffff",
            });
          }}
        />
      ))}
    </>
  );
}

export function TrainCabin({
  lineId,
  next,
  night,
  moving,
  still,
  low,
}: {
  lineId: "M" | "C";
  next: string;
  night: boolean;
  /** 走って いる（窓の 外が 流れる）。 */
  moving: boolean;
  still: boolean;
  low: boolean;
}) {
  const make = useCallback((q: boolean) => cabin(q, lineId), [lineId]);
  return (
    <>
      <Detail make={make} />
      <Lamps night={night} low={low} />
      <WindowView night={night} moving={moving} still={still} />
      <Surface
        surf={null}
        draw={night ? floors.night : floors.day}
        extent={[-1.3, -7.9, 1.3, 7.9]}
        y={0.0015}
      />
      <CabinSigns />
      <DoorScreen position={[0, 2.12, -LEN / 2 + 0.07]} next={next} lineId={lineId} />
    </>
  );
}

/** 押せる ドアの 1まい（丸い かどの 白い 戸・大きい 窓）。 */
function doorLeaf(color: string): THREE.BufferGeometry {
  return merge([
    slick(0.05, 1.95, 0.625, "#f3f6f6", { round: 0.02 }),
    slick(0.062, 0.9, 0.47, FRAME, { pos: [0, 0.38, 0], round: 0.02 }),
    slick(0.07, 0.8, 0.385, "#5b7396", { pos: [0, 0.38, 0], round: 0.015 }),
    slick(0.074, 0.78, 0.07, "#86a2c2", { pos: [0, 0.38, 0.09], round: 0 }),
    slick(0.074, 0.78, 0.03, "#86a2c2", { pos: [0, 0.38, -0.02], round: 0 }),
    slick(0.064, 0.05, 0.62, color, { pos: [0, -0.24, 0] }),
    slick(0.064, 0.07, 0.62, "#f4c95e", { pos: [0, -0.92, 0] }),
    slick(0.07, 0.2, 0.05, STEEL, { pos: [0, -0.1, 0.2], round: 0.015 }),
  ]);
}

/** 降りるドア（右がわ）。開くと、外が明るく見える。 */
export function TrainDoor({ open, color }: { open: boolean; color: string }) {
  const left = useRef<THREE.Mesh>(null);
  const right = useRef<THREE.Mesh>(null);
  const geo = useMemo(() => doorLeaf(color), [color]);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame((_, dt) => {
    const k = Math.min(1, dt * 3);
    if (left.current)
      left.current.position.z += ((open ? 0.55 : 0.88) - left.current.position.z) * k;
    if (right.current)
      right.current.position.z += ((open ? 2.05 : 1.52) - right.current.position.z) * k;
  });
  return (
    // 座席のすき間（z=-0.1〜1.3）に合わせる。従来の判定と合図は残す。
    <group position={[1.234, 0.98, -0.6]}>
      <mesh position={[0.006, 0, 1.8]}>
        <boxGeometry args={[0.06, 1.95, 1.26]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh ref={left} geometry={geo} material={FLAT} position={[0, 0, 0.88]} />
      <mesh ref={right} geometry={geo} material={FLAT} position={[0, 0, 1.52]} />
      <mesh position={[0.056, 0, 1.2]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[1.2, 1.95]} />
        <meshBasicMaterial
          color={open ? "#fff6e2" : "#3c4a72"}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}
