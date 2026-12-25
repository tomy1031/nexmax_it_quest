import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { FLAT, merge, paint } from "@/factory/kit";
import { useSettings } from "@/lib/store";
import type { SceneSeason } from "@/lib/season";

/**
 * 季節の小物（src/lib/season.ts の季節で使い分ける）。
 * - PetalFall: 春に、桜の木のまわりで花びらが ひらひら散る。
 * - drawWindowTrees: 家の窓の 手前の 枝（2D の絵。季節で色が変わる）。
 */

const petalGeo = (() => {
  const g = new THREE.CircleGeometry(0.035, 6);
  g.scale(1, 0.62, 1);
  return g;
})();
const petalMat = new THREE.MeshBasicMaterial({ color: "#ffd3df", side: THREE.DoubleSide });

/** 桜の花びらが散る（木の上から落ちて、地面に着いたら また上から）。 */
export function PetalFall({ trees }: { trees: [number, number, number][] }) {
  const low = useSettings((s) => s.quality) === "low";
  const perTree = low ? 10 : 24;
  const count = trees.length * perTree;
  const ref = useRef<THREE.InstancedMesh>(null);
  // 1枚ごとの もとの位置・落ちる速さ・ゆれ
  const petals = useMemo(() => {
    const list: { x: number; z: number; y: number; v: number; ph: number; spin: number }[] = [];
    trees.forEach((p, i) => {
      for (let k = 0; k < perTree; k += 1) {
        const a = (k * 2.39996 + i) % (Math.PI * 2);
        const r = 0.6 + ((k * 37) % 23) / 10;
        list.push({
          x: p[0] + Math.cos(a) * r,
          z: p[2] + Math.sin(a) * r,
          y: ((k * 53 + i * 17) % 50) / 10,
          v: 0.35 + ((k * 13) % 7) / 20,
          ph: k * 1.7 + i,
          spin: 1 + ((k * 7) % 5) / 2,
        });
      }
    });
    return list;
  }, [trees, perTree]);
  const tmp = useMemo(() => new THREE.Object3D(), []);

  useFrame((s, dt) => {
    const im = ref.current;
    if (!im) return;
    const t = s.clock.elapsedTime;
    const step = Math.min(dt, 0.05);
    petals.forEach((p, i) => {
      p.y -= p.v * step;
      if (p.y < 0.02) p.y = 4.8 + (i % 7) * 0.12;
      const sway = Math.sin(t * 1.3 + p.ph) * 0.35;
      tmp.position.set(p.x + sway, p.y, p.z + Math.cos(t * 0.9 + p.ph) * 0.25);
      tmp.rotation.set(t * p.spin + p.ph, t * 0.7 + p.ph, 0);
      tmp.updateMatrix();
      im.setMatrixAt(i, tmp.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={ref} args={[petalGeo, petalMat, count]} frustumCulled={false} />;
}

/** あじさいの花の色（青・紫・うすいピンク）。 */
const AJISAI = ["#7da3ea", "#9d8fe0", "#c6a2e6", "#f0b7d6", "#8fc0f0"];

/**
 * 6月のあじさい。長い花だんの上に、丸い花のかたまりを ならべる（1つの形にまとめる）。
 * from〜to は花だんの はしと はし（x）、y は土の高さ、z は花だんの まん中。
 */
export function Ajisai({ beds }: { beds: { from: number; to: number; y: number; z: number }[] }) {
  const low = useSettings((s) => s.quality) === "low";
  const geo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    beds.forEach((bed, b) => {
      const n = Math.max(2, Math.round((bed.to - bed.from) / (low ? 0.9 : 0.55)));
      for (let i = 0; i < n; i += 1) {
        const x = bed.from + ((i + 0.5) * (bed.to - bed.from)) / n;
        const r = 0.17 + ((i * 7 + b * 3) % 5) * 0.012;
        const color = AJISAI[(i + b * 2) % AJISAI.length]!;
        const ball = paint(new THREE.IcosahedronGeometry(r, low ? 0 : 1), color);
        ball.scale(1, 0.78, 1);
        parts.push(ball.translate(x, bed.y + ((i * 5) % 4) * 0.035, bed.z + ((i % 3) - 1) * 0.09));
      }
    });
    return merge(parts);
  }, [beds, low]);
  useEffect(() => () => geo.dispose(), [geo]);
  return <mesh geometry={geo} material={FLAT} raycast={() => null} />;
}

/** 窓から見える木の葉・花の色（季節ごとに3色。冬は葉が無いので枝の色）。 */
export const WINDOW_LEAVES: Record<SceneSeason, [string, string, string]> = {
  spring: ["#ffd4e7", "#ffe8f3", "#ffbdd9"],
  hazakura: ["#a9cf74", "#ffd4e7", "#8cbd5e"],
  fresh: ["#8fcb5c", "#b3e07a", "#74b64c"],
  summer: ["#5f9e4a", "#78b45c", "#4b8a3c"],
  autumn: ["#e8a22a", "#d9622b", "#f0c14a"],
  winter: ["#a58a78", "#b79c89", "#94796a"],
};

/**
 * 窓の 手前の 木の 枝。季節で 葉・花の 色が 変わる（冬は 枝だけ）。
 * 左の 上から さがる 枝と、右の 下から のびる こずえ。小さい 丸を たくさん 重ねて もこもこに する。
 */
export function drawWindowTrees(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  season: SceneSeason,
  time: "day" | "night" | "rain" = "day",
) {
  const mood = (hex: string) => {
    if (time === "day") return hex;
    const c = new THREE.Color(hex);
    if (time === "rain") c.lerp(new THREE.Color("#a9b8c4"), 0.3);
    else c.multiply(new THREE.Color("#6b7cc4"));
    return `#${c.getHexString()}`;
  };
  let seed = 7;
  const r = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  // 枝: 点を つないだ 線（太さ は 先へ 細く）。葉は 枝の 先の まわり
  const branches: [number, number][][] = [
    [
      [-0.02, 0.1],
      [0.12, 0.1],
      [0.24, 0.16],
      [0.34, 0.15],
    ],
    [
      [0.08, 0.1],
      [0.14, 0.2],
      [0.17, 0.3],
    ],
    [
      [1.02, 0.98],
      [0.94, 0.78],
      [0.88, 0.62],
    ],
    [
      [0.95, 0.8],
      [0.84, 0.76],
      [0.78, 0.7],
    ],
  ];
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = mood("#8a6248");
  branches.forEach((b, k) => {
    for (let i = 1; i < b.length; i += 1) {
      ctx.lineWidth = w * (k % 2 ? 0.009 : 0.014) * (1.25 - i * 0.28);
      ctx.beginPath();
      ctx.moveTo(b[i - 1]![0] * w, b[i - 1]![1] * h);
      ctx.lineTo(b[i]![0] * w, b[i]![1] * h);
      ctx.stroke();
    }
  });
  if (season === "winter") return;
  const [mid, light, deep] = WINDOW_LEAVES[season];
  const clumps: [number, number, number][] = [
    [0.02, 0.05, 0.075],
    [0.12, 0.05, 0.07],
    [0.22, 0.1, 0.062],
    [0.32, 0.13, 0.05],
    [0.06, 0.18, 0.058],
    [0.165, 0.27, 0.046],
    [0.98, 0.93, 0.085],
    [0.9, 0.84, 0.07],
    [0.88, 0.64, 0.056],
    [0.97, 0.72, 0.07],
    [0.79, 0.71, 0.046],
  ];
  const ball = (x: number, y: number, s: number, c: string) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.ellipse(x, y, s, s * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const [tone, dy, k] of [
    [deep, 0.012, 1],
    [mid, 0, 0.88],
    [light, -0.014, 0.55],
  ] as const)
    for (const [x, y, s] of clumps)
      for (let i = 0; i < 9; i += 1) {
        const a = (i / 9) * Math.PI * 2 + r();
        ball(
          x * w + Math.cos(a) * s * w * 0.62 * k,
          (y + dy) * h + Math.sin(a) * s * w * 0.5 * k,
          s * w * (0.3 + r() * 0.14) * k,
          mood(tone),
        );
      }
  // 花びら・葉の つぶ
  for (const [x, y, s] of clumps)
    for (let i = 0; i < 16; i += 1) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * s * w * 0.95;
      ball(
        x * w + Math.cos(a) * d,
        y * h + Math.sin(a) * d * 0.82,
        w * (0.004 + r() * 0.004),
        mood(i % 3 === 0 ? deep : i % 3 === 1 ? light : "#ffffff"),
      );
    }
}
