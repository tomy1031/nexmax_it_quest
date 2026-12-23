import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useSettings } from "@/lib/store";
import type { V3 } from "@/three/layout";

/**
 * 川の むこうの 打ち上げ花火（docs/design/13_週ごとの並び.md §18）。
 * 1つの 花火 = 上がる 光の 線 → 開く → 下へ 落ちながら 消える。since（performance.now）から 自分で 動く。
 */
export interface Burst {
  id: number;
  at: V3;
  /** 開く 時刻（performance.now の ミリ秒）。 */
  open: number;
  color: string;
  /** 半径（m）。 */
  r: number;
}
const RISE = 900;
const LIFE = 3.4;

let dot: THREE.CanvasTexture | null = null;
/** ふちが ぼけた 丸（花火の つぶ・ゆげ）。 */
export function dotTexture(): THREE.CanvasTexture {
  if (dot) return dot;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d");
  if (g) {
    const f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    f.addColorStop(0, "#ffffff");
    f.addColorStop(0.35, "rgba(255,255,255,.85)");
    f.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = f;
    g.fillRect(0, 0, 64, 64);
  }
  dot = new THREE.CanvasTexture(c);
  return dot;
}

export function Fireworks({ bursts }: { bursts: readonly Burst[] }) {
  return (
    <>
      {bursts.map((b) => (
        <OneBurst key={b.id} b={b} />
      ))}
    </>
  );
}

function OneBurst({ b }: { b: Burst }) {
  const low = useSettings((s) => s.quality) === "low";
  const n = low ? 220 : 420;
  const pts = useRef<THREE.Points>(null);
  const trail = useRef<THREE.Mesh>(null);
  const light = useRef<THREE.PointLight>(null);
  const { geo, mat, dirs } = useMemo(() => {
    const d = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const main = new THREE.Color(b.color);
    const core = new THREE.Color("#fff3c8");
    for (let i = 0; i < n; i += 1) {
      // 球の 面に ならべる（外がわ 3/4・内がわ 1/4）
      const y = 1 - ((i + 0.5) * 2) / n;
      const a = i * 2.39996;
      const q = Math.sqrt(1 - y * y);
      const k = i % 4 === 0 ? 0.42 : i % 4 === 1 ? 0.76 : 1;
      d.set([Math.cos(a) * q * k, y * k, Math.sin(a) * q * k], i * 3);
      const c = i % 4 === 0 ? core : main;
      col.set([c.r, c.g, c.b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const m = new THREE.PointsMaterial({
      size: 1.9,
      map: dotTexture(),
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      fog: false,
    });
    return { geo: g, mat: m, dirs: d };
  }, [b.color, n]);
  useEffect(
    () => () => {
      geo.dispose();
      mat.dispose();
    },
    [geo, mat],
  );
  useFrame(() => {
    const now = performance.now();
    const up = (now - (b.open - RISE)) / RISE;
    if (trail.current) {
      trail.current.visible = up > 0 && up < 1;
      const e = 1 - (1 - Math.min(1, up)) ** 2;
      trail.current.position.set(b.at[0], 1 + (b.at[1] - 1) * e, b.at[2]);
    }
    const age = (now - b.open) / 1000;
    const on = age > 0 && age < LIFE;
    if (light.current) light.current.intensity = on ? 90 * Math.max(0, 1 - age / 1.6) : 0;
    const p = pts.current;
    if (!p) return;
    p.visible = on;
    if (!on) return;
    const spread = b.r * (1 - Math.exp(-3.2 * age));
    const drop = 0.75 * age * age;
    const pos = geo.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < n; i += 1)
      pos.setXYZ(
        i,
        dirs[i * 3]! * spread,
        dirs[i * 3 + 1]! * spread - drop,
        dirs[i * 3 + 2]! * spread,
      );
    pos.needsUpdate = true;
    mat.opacity = Math.min(1, (LIFE - age) / 1.6);
  });
  return (
    <>
      <mesh ref={trail} visible={false} raycast={() => null}>
        <boxGeometry args={[0.16, 2.4, 0.16]} />
        <meshBasicMaterial color="#ffe6ae" toneMapped={false} fog={false} />
      </mesh>
      <points
        ref={pts}
        position={b.at}
        geometry={geo}
        material={mat}
        visible={false}
        frustumCulled={false}
        raycast={() => null}
      />
      {/* 開いた 時に 広場が 少し 明るく なる */}
      <pointLight ref={light} position={[0, 7, -22]} color={b.color} distance={34} intensity={0} />
    </>
  );
}
