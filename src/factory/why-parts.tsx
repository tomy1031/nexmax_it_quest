import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { block, box, cyl, FLAT, glowMaterial, merge, paint, ring, shade } from "@/factory/kit";
import { drawRuby } from "@/factory/text-canvas";
import { zabutonGeo } from "@/factory/zashiki";
import { t } from "@/lib/t";

/**
 * 「日本の なぜ？」の 物（docs/design/07_好奇心と日本の生活.md §6・docs/research/日本の生活.md）。
 * 場面の 中と、なぜ？の カードの 絵の 撮影台（src/app/shots.tsx）の 両方で 使う。
 * 形は 工場の 道具（kit）で 作る。重さは 小さく（1つの 物を 1回の 描画で 出す）。
 */

type V3 = [number, number, number];

/** 形を 動かす（回して から 動かす）。 */
function at(g: THREE.BufferGeometry, pos: V3, rot: V3 = [0, 0, 0]): THREE.BufferGeometry {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(...pos),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
    new THREE.Vector3(1, 1, 1),
  );
  g.applyMatrix4(m);
  return g;
}

/** 形を 1度だけ 作り、いらなく なったら すてる。key が 変わると 作り直す。 */
function useGeo(make: () => THREE.BufferGeometry, key: string | number = 0): THREE.BufferGeometry {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geo = useMemo(() => make(), [key]);
  useEffect(() => () => geo.dispose(), [geo]);
  return geo;
}

// ── エスカレーター ─────────────────────────────

/**
 * 上りの エスカレーター（下の はしが 原点。-z の 方へ 上る。stairs と 同じ 向き）。
 * 段の はしの 黄色い 線・黒い 手すり・銀色の 横の 板。見た目だけ（歩けない）。
 */
export function Escalator({
  position,
  rotationY = 0,
  rise = 3.6,
  run = 5.1,
  width = 1.1,
}: {
  position: V3;
  rotationY?: number;
  rise?: number;
  run?: number;
  width?: number;
}) {
  const geo = useGeo(() => {
    const a = Math.atan2(rise, run);
    const len = Math.hypot(rise, run);
    const flat = 0.9;
    const p: THREE.BufferGeometry[] = [];
    // 下と 上の 平らな 所（くし板）
    p.push(box(width, 0.04, flat, "#d9d2c5", { pos: [0, 0.02, flat / 2], surf: "metal" }));
    p.push(box(width, 0.04, flat, "#d9d2c5", { pos: [0, rise + 0.02, -run - flat / 2] }));
    // 段（はしに 黄色い 線）
    const steps = Math.floor(len / 0.4);
    for (let i = 0; i < steps; i += 1) {
      const k = (i + 0.5) / steps;
      const y = k * rise;
      const z = -k * run;
      p.push(box(width - 0.12, 0.05, 0.36, "#a9a49c", { pos: [0, y + 0.03, z] }));
      p.push(box(width - 0.12, 0.052, 0.04, "#f2c230", { pos: [0, y + 0.035, z + 0.16] }));
      p.push(box(0.04, 0.052, 0.36, "#f2c230", { pos: [-(width - 0.12) / 2, y + 0.035, z] }));
      p.push(box(0.04, 0.052, 0.36, "#f2c230", { pos: [(width - 0.12) / 2, y + 0.035, z] }));
    }
    // 下の 骨組み（段の 下）
    p.push(
      box(width + 0.16, 0.5, len, "#cfc2ae", {
        pos: [0, rise / 2 - 0.3, -run / 2],
        rot: [a, 0, 0],
      }),
    );
    for (const sx of [-1, 1]) {
      const x = (sx * width) / 2;
      // 横の 板（斜めの 所と、上と 下の 平らな 所）
      p.push(
        box(0.06, 0.85, len, "#fbf6ec", {
          pos: [x, rise / 2 + 0.45, -run / 2],
          rot: [a, 0, 0],
          surf: "metal",
        }),
      );
      p.push(box(0.06, 0.85, flat, "#fbf6ec", { pos: [x, 0.45, flat / 2] }));
      p.push(box(0.06, 0.85, flat, "#fbf6ec", { pos: [x, rise + 0.45, -run - flat / 2] }));
      // 黒い 手すり
      p.push(
        box(0.1, 0.06, len, "#4a4550", { pos: [x, rise / 2 + 0.9, -run / 2], rot: [a, 0, 0] }),
      );
      p.push(box(0.1, 0.06, flat, "#4a4550", { pos: [x, 0.9, flat / 2] }));
      p.push(box(0.1, 0.06, flat, "#4a4550", { pos: [x, rise + 0.9, -run - flat / 2] }));
      // 下の はしの 手すりの まるい 所
      p.push(
        cyl(0.06, 0.1, "#4a4550", { pos: [x, 0.75, flat + 0.02], rot: [0, 0, Math.PI / 2] }, 10),
      );
    }
    return merge(p);
  }, `${rise}:${run}:${width}`);
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={geo} material={FLAT} />
    </group>
  );
}

// ── 点字ブロック ───────────────────────────────

/** 点字ブロック（線の ブロックの 道が、点の ブロックで 止まる）。床の 一部。中心が 原点。 */
export function TactilePatch({ position, length = 2.4 }: { position: V3; length?: number }) {
  const geo = useGeo(() => {
    const p: THREE.BufferGeometry[] = [];
    const tile = 0.3;
    // 線の ブロック（歩く 向きを 教える）
    for (let z = -length / 2 + tile / 2; z < length / 2 - tile * 1.5; z += tile) {
      p.push(box(tile - 0.01, 0.012, tile - 0.01, "#f2c230", { pos: [0, 0.006, z] }));
      for (const x of [-0.09, 0, 0.09])
        p.push(box(0.035, 0.012, tile - 0.05, "#e0ae1c", { pos: [x, 0.018, z] }));
    }
    // 点の ブロック（止まって、と 教える）
    const zEnd = length / 2 - tile / 2;
    for (const dx of [-tile, 0, tile]) {
      p.push(box(tile - 0.01, 0.012, tile - 0.01, "#f2c230", { pos: [dx, 0.006, zEnd] }));
      for (const x of [-0.09, -0.03, 0.03, 0.09])
        for (const z of [-0.09, -0.03, 0.03, 0.09])
          p.push(cyl(0.017, 0.014, "#e0ae1c", { pos: [dx + x, 0.019, zEnd + z] }, 6));
    }
    return merge(p);
  }, length);
  return <mesh geometry={geo} material={FLAT} position={position} />;
}

// ── 女性専用車両の 札 ──────────────────────────

/** ホームの 天井から さがる「女性専用車両」の 札（こい ピンクの 地に 白い 字。両面）。 */
export function WomenOnlySign({
  position,
  rotationY = 0,
  width = 1.5,
  height = 0.36,
}: {
  position: V3;
  rotationY?: number;
  width?: number;
  height?: number;
}) {
  const text = t("station.womenOnly");
  const frame = useGeo(
    () =>
      merge([
        box(width + 0.06, height + 0.06, 0.05, "#8c2a5a"),
        box(0.03, 0.5, 0.03, "#777", { pos: [-width / 3, height / 2 + 0.25, 0] }),
        box(0.03, 0.5, 0.03, "#777", { pos: [width / 3, height / 2 + 0.25, 0] }),
      ]),
    `${width}:${height}`,
  );
  const draw = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.fillStyle = "#c8327a";
    ctx.fillRect(0, 0, w, h);
    drawRuby(ctx, text, w * 0.46, h * 0.66, {
      size: h * 0.4,
      color: "#ffffff",
      rubyColor: "#ffffff",
      align: "center",
    });
    ctx.font = `800 ${h * 0.15}px sans-serif`;
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.fillText("Women Only", w * 0.46, h * 0.92);
    // 右の はしに 女の 人の 印（まるい 頭と スカート）
    ctx.beginPath();
    ctx.arc(w * 0.92, h * 0.3, h * 0.1, 0, Math.PI * 2);
    ctx.moveTo(w * 0.92, h * 0.42);
    ctx.lineTo(w * 0.92 + h * 0.16, h * 0.8);
    ctx.lineTo(w * 0.92 - h * 0.16, h * 0.8);
    ctx.closePath();
    ctx.fill();
  };
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={frame} material={FLAT} />
      {[0, Math.PI].map((r) => (
        <CanvasPanel
          key={r}
          width={width}
          height={height}
          ppm={360}
          position={[0, 0, r ? -0.027 : 0.027]}
          rotation={[0, r, 0]}
          emissive
          fontText={text}
          deps={[text]}
          draw={draw}
        />
      ))}
    </group>
  );
}

/** 床の ピンクの 印（女性専用車両が 止まる 所）。 */
export function WomenOnlyFloor({ position }: { position: V3 }) {
  const geo = useGeo(() =>
    merge([
      box(1.1, 0.008, 0.55, "#e3609c", { pos: [0, 0.004, 0] }),
      box(0.98, 0.01, 0.43, "#f6b8d3", { pos: [0, 0.006, 0] }),
      ring(0.11, 0.025, "#e3609c", { pos: [0, 0.012, 0], rot: [-Math.PI / 2, 0, 0] }),
    ]),
  );
  return <mesh geometry={geo} material={FLAT} position={position} />;
}

// ── 優先席 ─────────────────────────────────────

/** 優先席の 札（だいだいの 地に 白い 字）。電車の 中の 札と 同じ 形。 */
export function PrioritySign({ position, rotationY = 0 }: { position: V3; rotationY?: number }) {
  const text = t("sign.priority");
  return (
    <CanvasPanel
      width={0.5}
      height={0.16}
      ppm={600}
      position={position}
      rotation={[0, rotationY, 0]}
      fontText={text}
      draw={(ctx, w, h) => {
        ctx.fillStyle = "#f08a24";
        ctx.fillRect(0, 0, w, h);
        drawRuby(ctx, text, w / 2, h * 0.84, {
          size: h * 0.48,
          color: "#ffffff",
          align: "center",
          rubyColor: "#ffffff",
        });
      }}
    />
  );
}

// ── 名刺 ───────────────────────────────────────

/** 名刺入れと 名刺（台の 上に 置く。原点は 台の 上の 面）。 */
export function CardHolder({ position, rotationY = 0 }: { position: V3; rotationY?: number }) {
  const geo = useGeo(() => {
    const p: THREE.BufferGeometry[] = [
      // 名刺入れ（こげ茶の 革。ふたが 開いて いる）
      block(0.11, 0.012, 0.07, "#5a3a26", { pos: [0, 0, 0] }),
      at(
        paint(new THREE.BoxGeometry(0.11, 0.006, 0.07), "#6b462e"),
        [0, 0.018, -0.052],
        [-1.1, 0, 0],
      ),
      // 中の 名刺の たば
      block(0.092, 0.01, 0.055, "#fbfaf6", { pos: [0, 0.012, 0.002] }),
      // 上に 1まい（青い 線の ある 名刺）
      block(0.091, 0.002, 0.055, "#ffffff", { pos: [0.06, 0.0, 0.06] }),
      box(0.06, 0.003, 0.006, "#1f4e8c", { pos: [0.05, 0.003, 0.05] }),
      box(0.04, 0.003, 0.004, "#8a94a3", { pos: [0.055, 0.003, 0.065] }),
      box(0.04, 0.003, 0.004, "#8a94a3", { pos: [0.055, 0.003, 0.074] }),
    ];
    return merge(p);
  });
  return <mesh geometry={geo} material={FLAT} position={position} rotation={[0, rotationY, 0]} />;
}

// ── 傘立て ─────────────────────────────────────

/** 傘立て（銀の つつに、色の ちがう 傘が 3本）。原点は 床。 */
export function UmbrellaStand({ position }: { position: V3 }) {
  const geo = useGeo(() => {
    const p: THREE.BufferGeometry[] = [
      cyl(0.17, 0.5, "#9aa3ad", { pos: [0, 0.25, 0] }, 14),
      cyl(0.175, 0.04, "#6f7882", { pos: [0, 0.49, 0] }, 14),
      cyl(0.175, 0.04, "#6f7882", { pos: [0, 0.03, 0] }, 14),
    ];
    const umbrellas: [number, number, string, number][] = [
      [-0.07, 0.03, "#3b6ea5", 0.12],
      [0.06, -0.05, "#e8e4da", -0.1],
      [0.04, 0.07, "#d0574a", 0.05],
    ];
    for (const [x, z, color, tilt] of umbrellas) {
      const rot: V3 = [tilt, 0, -tilt * 0.8];
      // とじた 傘（下が 細い）・柄・まがった 持つ 所
      p.push(at(paint(new THREE.CylinderGeometry(0.045, 0.01, 0.62, 8), color), [x, 0.55, z], rot));
      p.push(
        at(
          paint(new THREE.CylinderGeometry(0.008, 0.008, 0.25, 6), "#d8d8d8"),
          [x + tilt * 0.75, 0.98, z - tilt * 0.9],
          rot,
        ),
      );
      p.push(
        at(
          paint(new THREE.TorusGeometry(0.035, 0.011, 6, 10, Math.PI), "#4a3426"),
          [x + tilt * 0.95 + 0.035, 1.1, z - tilt * 1.1],
          [0, 0, 0],
        ),
      );
    }
    return merge(p);
  });
  return <mesh geometry={geo} material={FLAT} position={position} />;
}

// ── 入口の 音の 箱 ─────────────────────────────

/** 入口の 上の 音を 鳴らす 箱と、音の 波（絵の ための 印）。 */
export function DoorChime({ position, waves = false }: { position: V3; waves?: boolean }) {
  const geo = useGeo(
    () => {
      const p: THREE.BufferGeometry[] = [
        box(0.3, 0.14, 0.1, "#f4f4f0"),
        box(0.18, 0.06, 0.012, "#c9ced6", { pos: [0, 0, 0.056] }),
        cyl(0.012, 0.012, "#4bd37a", { pos: [0.11, 0.04, 0.056], rot: [Math.PI / 2, 0, 0] }, 8),
      ];
      if (waves)
        for (const sx of [-1, 1])
          for (const r of [0.22, 0.32, 0.42])
            p.push(
              at(
                paint(new THREE.TorusGeometry(r, 0.012, 4, 14, Math.PI / 2.4), "#ffb347"),
                [0, 0, 0.06],
                [0, 0, sx < 0 ? Math.PI - Math.PI / 4.8 : -Math.PI / 4.8],
              ),
            );
      return merge(p);
    },
    waves ? 1 : 0,
  );
  return <mesh geometry={geo} material={FLAT} position={position} raycast={() => null} />;
}

// ── 撮影台だけで 使う 物（店の 場面には 同じ 物が もう ある） ──

/** 赤ちょうちん（光る 赤い 玉・黒い ふた・ひも）。 */
export function RedLantern({ position }: { position: V3 }) {
  const body = useGeo(() => {
    const g = paint(new THREE.SphereGeometry(0.17, 14, 10), "#e2442c");
    g.scale(1, 1.25, 1);
    return g;
  });
  const caps = useGeo(() =>
    merge([
      cyl(0.09, 0.05, "#2b2422", { pos: [0, 0.22, 0] }, 12),
      cyl(0.09, 0.05, "#2b2422", { pos: [0, -0.22, 0] }, 12),
      cyl(0.006, 0.5, "#2b2422", { pos: [0, 0.5, 0] }),
      ...[-0.12, -0.06, 0, 0.06, 0.12].map((y) =>
        box(0.36, 0.006, 0.36, shade("#e2442c", 0.8), { pos: [0, y, 0] }),
      ),
    ]),
  );
  const mat = useMemo(() => {
    const m = glowMaterial("#e8452c", 0.85);
    m.flatShading = true;
    return m;
  }, []);
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <group position={position}>
      <mesh geometry={body} material={mat} />
      <mesh geometry={caps} material={FLAT} scale={[0.9, 1, 0.9]} />
    </group>
  );
}

/** おしぼり（まいた 白い 布）を のせた 木の 皿と、はし。原点は テーブルの 上の 面。 */
export function OshiboriSet({ position }: { position: V3 }) {
  const geo = useGeo(() =>
    merge([
      block(0.9, 0.04, 0.6, "#b98a5c", { pos: [0, -0.04, 0] }),
      block(0.2, 0.012, 0.09, "#8f5e36", { pos: [-0.05, 0, 0.02] }),
      cyl(0.03, 0.17, "#ffffff", { pos: [-0.05, 0.042, 0.02], rot: [0, 0, Math.PI / 2] }, 12),
      ring(0.026, 0.004, "#e8e8e8", { pos: [0.036, 0.042, 0.02], rot: [0, Math.PI / 2, 0] }, 12),
      cyl(0.075, 0.014, "#fffaf0", { pos: [0.16, 0.007, -0.04] }, 14),
      box(0.012, 0.01, 0.22, "#5b3d28", { pos: [0.29, 0.005, -0.02] }),
      box(0.012, 0.01, 0.22, "#5b3d28", { pos: [0.31, 0.005, -0.02] }),
    ]),
  );
  return <mesh geometry={geo} material={FLAT} position={position} />;
}

/** 店の 入口の のれん（こん色の 布 3まいに 白い まる）と 木の 引き戸。原点は 床の まん中。 */
export function NorenDoor({ position }: { position: V3 }) {
  const dark = "#3a2a22";
  const geo = useGeo(() =>
    merge([
      box(1.6, 2.15, 0.05, "#f1e3c2", { pos: [0, 1.08, 0] }),
      ...Array.from({ length: 9 }, (_, i) =>
        box(i % 4 === 0 ? 0.07 : 0.03, 2.15, 0.07, dark, { pos: [-0.8 + i * 0.2, 1.08, 0.02] }),
      ),
      box(1.7, 0.08, 0.08, dark, { pos: [0, 2.19, 0.02] }),
      box(1.6, 0.05, 0.07, dark, { pos: [0, 0.75, 0.02] }),
      box(1.8, 0.05, 0.05, dark, { pos: [0, 2.12, 0.11] }),
      ...[-0.56, 0, 0.56].map((x) => box(0.52, 0.5, 0.02, "#27375a", { pos: [x, 1.86, 0.11] })),
      ...[-0.56, 0, 0.56].map((x) =>
        cyl(0.09, 0.022, "#ffffff", { pos: [x, 1.84, 0.12], rot: [Math.PI / 2, 0, 0] }, 14),
      ),
    ]),
  );
  return <mesh geometry={geo} material={FLAT} position={position} />;
}

/** レジの 横の お金を 置く 皿（青い トレー）と、お金。原点は 台の 上の 面。 */
export function CoinTray({ position }: { position: V3 }) {
  const geo = useGeo(() =>
    merge([
      block(0.6, 0.04, 0.4, "#d9c6a5", { pos: [0, -0.04, 0] }),
      block(0.24, 0.012, 0.16, "#3d6fa8", { pos: [0, 0, 0] }),
      block(0.21, 0.004, 0.13, "#5b8cc4", { pos: [0, 0.012, 0] }),
      // お札（1まい）と 玉（金色・銀色）
      block(0.15, 0.003, 0.075, "#c7d6e8", { pos: [-0.02, 0.016, -0.01], rot: [0, 0.15, 0] }),
      cyl(0.0135, 0.004, "#d6b04c", { pos: [0.06, 0.021, 0.035] }, 14),
      cyl(0.0113, 0.004, "#cfd3d8", { pos: [0.035, 0.021, 0.045] }, 14),
      cyl(0.0113, 0.004, "#cfd3d8", { pos: [0.075, 0.025, 0.05] }, 14),
      cyl(0.01, 0.004, "#b87333", { pos: [0.05, 0.021, 0.06] }, 14),
    ]),
  );
  return <mesh geometry={geo} material={FLAT} position={position} />;
}

/** 玄関（一段 高い 木の 床と、タイルの 土間。ぬいだ くつと スリッパ）。原点は 土間の 床。 */
export function Genkan({ position }: { position: V3 }) {
  const geo = useGeo(() => {
    const shoe = (x: number, z: number, color: string, rot = 0) => [
      block(0.1, 0.06, 0.24, color, { pos: [x, 0, z], rot: [0, rot, 0] }),
      block(0.09, 0.05, 0.1, color, { pos: [x, 0.05, z + 0.06], rot: [0, rot, 0] }),
    ];
    return merge([
      block(1.6, 0.02, 0.8, "#c9c4bb", { pos: [0, 0, 0.4] }),
      ...[0.1, 0.5].flatMap((z) =>
        [-0.4, 0, 0.4].map((x) =>
          box(0.005, 0.004, 0.38, "#aaa49a", { pos: [x + 0.2, 0.022, z + 0.1] }),
        ),
      ),
      block(1.6, 0.18, 0.8, "#c99a66", { pos: [0, 0, -0.4] }),
      box(1.62, 0.03, 0.04, "#8f5e36", { pos: [0, 0.17, 0.0] }),
      // ぬいだ くつ（つま先を 外に 向けて そろえる）
      ...shoe(-0.18, 0.45, "#3b2a24"),
      ...shoe(-0.05, 0.45, "#3b2a24"),
      ...shoe(0.3, 0.5, "#e9e9ee"),
      ...shoe(0.43, 0.5, "#e9e9ee"),
      // スリッパ（上の 床）
      block(0.1, 0.03, 0.24, "#7fb8d8", { pos: [-0.12, 0.18, -0.25] }),
      block(0.1, 0.03, 0.24, "#7fb8d8", { pos: [0.02, 0.18, -0.25] }),
      block(0.1, 0.04, 0.1, "#5f9cc0", { pos: [-0.12, 0.2, -0.33] }),
      block(0.1, 0.04, 0.1, "#5f9cc0", { pos: [0.02, 0.2, -0.33] }),
    ]);
  });
  return <mesh geometry={geo} material={FLAT} position={position} />;
}

// ── 座敷（げた箱・木の 札・座布団。docs/design/08_ランチと飲み会.md §3-5） ──

/** げた箱の 小さい 戸の 数（よこ × たて）。番号は 左上から 1・2・3…。 */
const GETA_COLS = 4;
const GETA_ROWS = 3;
const GETA_DEPTH = 0.36;

/**
 * 店の げた箱（木の たな。小さい 戸ごとに 番号の 木の 札が ささって いる）。原点は 床の まん中。前は +z。
 * 札は 戸の かぎ（札を ぬくと 戸が しまる。札の 番号と 戸の 番号が 同じ）。
 * taken: 札を ぬいた 戸の 番号（その 戸は、札の 所が 空く）。
 */
export function Getabako({
  position,
  rotationY = 0,
  taken,
  width = 1.1,
  height = 1.05,
}: {
  position: V3;
  rotationY?: number;
  taken?: number;
  width?: number;
  height?: number;
}) {
  const geo = useGeo(
    () =>
      merge([
        block(width, 0.08, GETA_DEPTH - 0.02, "#5b3d28", { pos: [0, 0, 0] }),
        block(width, height - 0.08, GETA_DEPTH, "#8f5e36", { pos: [0, 0.08, 0] }),
        // 上の 板（少し 前に 出る）と、上に のせた 小さい 植木
        block(width + 0.06, 0.04, GETA_DEPTH + 0.04, "#6e4a2e", { pos: [0, height, 0.01] }),
        cyl(0.07, 0.12, "#e9e2d0", { pos: [width * 0.3, height + 0.1, 0] }, 10),
        paintBall(0.11, "#6fa05a", [width * 0.3, height + 0.24, 0]),
      ]),
    `${width}:${height}`,
  );
  const faceH = height - 0.14;
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh geometry={geo} material={FLAT} />
      <CanvasPanel
        width={width - 0.04}
        height={faceH}
        ppm={700}
        position={[0, 0.1 + faceH / 2, GETA_DEPTH / 2 + 0.003]}
        deps={[taken]}
        draw={(ctx, w, h) => drawGetabako(ctx, w, h, taken)}
      />
    </group>
  );
}

function paintBall(r: number, color: string, pos: V3): THREE.BufferGeometry {
  const g = paint(new THREE.DodecahedronGeometry(r, 0), color);
  g.translate(...pos);
  return g;
}

/** 札の 数字（漢字では ないので、ふりがなは 要らない）。 */
function drawNumber(ctx: CanvasRenderingContext2D, n: number, x: number, y: number, w: number) {
  ctx.fillStyle = "#2b2422";
  ctx.font = `800 ${w * (n >= 10 ? 0.62 : 0.85)}px sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(n), x, y);
}

function drawGetabako(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  taken: number | undefined,
): void {
  ctx.fillStyle = "#6e4a2e";
  ctx.fillRect(0, 0, w, h);
  const gap = w * 0.018;
  const cw = (w - gap * (GETA_COLS + 1)) / GETA_COLS;
  const ch = (h - gap * (GETA_ROWS + 1)) / GETA_ROWS;
  for (let r = 0; r < GETA_ROWS; r += 1)
    for (let c = 0; c < GETA_COLS; c += 1) {
      const n = r * GETA_COLS + c + 1;
      const x = gap + c * (cw + gap);
      const y = gap + r * (ch + gap);
      // 戸（明るい 木。木目の 線）
      ctx.fillStyle = "#c99a66";
      ctx.fillRect(x, y, cw, ch);
      ctx.strokeStyle = "rgba(110,74,46,0.35)";
      ctx.lineWidth = h * 0.004;
      for (let k = 1; k < 5; k += 1) {
        ctx.beginPath();
        ctx.moveTo(x + cw * 0.06, y + (ch * k) / 5);
        ctx.lineTo(x + cw * 0.94, y + (ch * k) / 5 + ch * 0.02);
        ctx.stroke();
      }
      // かぎの 金具と、札を さす 所
      const sx = x + cw * 0.5;
      const sy = y + ch * 0.16;
      const tw = cw * 0.26;
      const th = ch * 0.64;
      ctx.fillStyle = "#b8b2a6";
      ctx.fillRect(sx - tw * 0.75, sy - ch * 0.05, tw * 1.5, th + ch * 0.1);
      if (n === taken) {
        // 札を ぬいた（黒い すきまだけ）
        ctx.fillStyle = "#2b2422";
        ctx.fillRect(sx - tw * 0.18, sy + th * 0.1, tw * 0.36, th * 0.8);
        continue;
      }
      // 木の 札（番号は 黒い 字）
      ctx.fillStyle = "#f1dcb0";
      ctx.fillRect(sx - tw / 2, sy, tw, th);
      ctx.strokeStyle = "#8f5e36";
      ctx.lineWidth = h * 0.006;
      ctx.strokeRect(sx - tw / 2, sy, tw, th);
      drawNumber(ctx, n, sx, sy + th * 0.5, tw);
    }
}

/** げた箱の 木の 札（番号の 字。上に 赤い ひもの 輪）。原点は 札の まん中。前は +z。 */
export function WoodTag({
  position,
  rotation = [0, 0, 0],
  num,
  scale = 1,
}: {
  position: V3;
  rotation?: V3;
  num: number;
  scale?: number;
}) {
  const geo = useGeo(() =>
    merge([
      box(0.07, 0.2, 0.014, "#e3c48e", { pos: [0, 0, 0] }),
      box(0.074, 0.03, 0.016, "#8f5e36", { pos: [0, 0.085, 0] }),
      ring(0.014, 0.003, "#c0392b", { pos: [0, 0.115, 0] }, 10),
    ]),
  );
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh geometry={geo} material={FLAT} />
      <CanvasPanel
        width={0.06}
        height={0.14}
        ppm={1600}
        position={[0, -0.02, 0.0075]}
        deps={[num]}
        draw={(ctx, w, h) => {
          ctx.fillStyle = "#f1dcb0";
          ctx.fillRect(0, 0, w, h);
          drawNumber(ctx, num, w / 2, h * 0.5, w);
        }}
      />
    </group>
  );
}

/** 座布団 1まい（なぜ？の 絵）。原点は 下の 面。 */
export function Zabuton({ position, rotationY = 0 }: { position: V3; rotationY?: number }) {
  const geo = useGeo(() => zabutonGeo());
  return <mesh geometry={geo} material={FLAT} position={position} rotation={[0, rotationY, 0]} />;
}
