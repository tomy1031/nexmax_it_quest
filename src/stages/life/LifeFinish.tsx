import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { FLAT, box, cyl, merge, paint } from "@/factory/kit";
import { ContactShadow } from "@/factory/wood-texture";
import { useLayout } from "@/three/layout";
import { player } from "@/three/player";
import { floorFinish, type Interior } from "./shop-floor";

type Parts = THREE.BufferGeometry[];
const brass = "#efb358",
  ivory = "#fff3cf",
  walnut = "#844424",
  indigo = "#224364";
const b = (
  w: number,
  h: number,
  d: number,
  c: string,
  x: number,
  y: number,
  z: number,
  angle = 0,
) => box(w, h, d, c, { pos: [x, y, z], rot: [0, 0, angle] });

// 造作の立面をまとめる。文字と操作面には貼らない。
function millwork(
  out: Parts,
  x: number,
  z: number,
  width: number,
  y: number,
  face: string,
  rib: string,
) {
  out.push(
    b(width, y - 0.06, 0.026, face, x, y / 2, z),
    b(width + 0.01, 0.064, 0.042, "#67412b", x, 0.046, z),
    b(width, 0.024, 0.048, brass, x, 0.09, z),
    b(width, 0.046, 0.046, "#af6f37", x, y - 0.036, z),
    b(width, 0.022, 0.045, "#ffe5a3", x, y - 0.067, z),
  );
  const n = Math.round(width / 0.09);
  for (let i = 0; i < n; i++)
    out.push(
      b(
        (width / n) * 0.69,
        y - 0.19,
        0.024,
        i % 5 === 2 ? face : rib,
        x + ((i - (n - 1) / 2) * width) / n,
        y / 2 + 0.008,
        z + 0.018,
      ),
    );
}
function leaf(x: number, y: number, z: number, scale: number, tilt: number, c: string) {
  return paint(new THREE.IcosahedronGeometry(1), c)
    .scale(scale * 0.46, scale, scale * 0.24)
    .rotateZ(tilt)
    .translate(x, y, z);
}
function plant(out: Parts, x: number, y: number, z: number, s: number) {
  out.push(
    cyl(0.105 * s, 0.17 * s, ivory, { pos: [x, y + 0.085 * s, z] }, 12),
    cyl(0.11 * s, 0.018 * s, brass, { pos: [x, y + 0.16 * s, z] }, 12),
  );
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4,
      r = (0.08 + 0.02 * (i % 3)) * s;
    out.push(
      leaf(
        x + Math.sin(a) * r,
        y + s * (0.23 + 0.027 * (i % 5)),
        z + Math.cos(a) * r,
        0.12 * s,
        -Math.sin(a) * 1.18,
        ["#428459", "#7cb04e", "#2d734e"][i % 3]!,
      ),
    );
  }
}
function panel(
  out: Parts,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  c: string,
  t = 0.022,
) {
  for (const side of [-1, 1])
    out.push(b(w, t, t, c, x, y + (side * h) / 2, z), b(t, h, t, c, x + (side * w) / 2, y, z));
}
// 青海波。丸い帯を平面の一部だけに使い、細かい円柱を並べない。
function waves(out: Parts, x: number, y: number, z: number, pitch: number, count: number) {
  for (let i = 0; i < count; i++)
    for (let j = 0; j < 3; j++) {
      const r = pitch * (0.44 - j * 0.12);
      const arch = paint(
        new THREE.RingGeometry(r - pitch * 0.044, r, 12, 1, 0, Math.PI),
        j === 1 ? ivory : brass,
      );
      out.push(arch.translate(x + pitch * (i - (count - 1) / 2), y, z));
    }
}

function counterRooms(out: Parts, bank: boolean) {
  const theme = bank ? "#1b624e" : "#305680";
  millwork(
    out,
    bank ? -2.55 : 0,
    -3.17,
    bank ? 8.88 : 13.78,
    0.69,
    bank ? "#703d24" : "#9e5c37",
    bank ? "#af7344" : "#daa767",
  );
  const x = bank ? -2 : -1.5;
  const w = bank ? 7.35 : 7.65;
  // カーペットの二重縁。既存の床と椅子の範囲に沿わせる
  out.push(b(w, 0.005, 3.78, bank ? "#38856a" : "#496289", x, 0.009, 0.9));
  for (const sign of [-1, 1])
    out.push(
      b(w - 0.18, 0.002, 0.026, brass, x, 0.0125, 0.9 + sign * 1.79),
      b(0.026, 0.002, 3.6, brass, x + sign * (w / 2 - 0.09), 0.0125, 0.9),
    );
  for (const bx of [-3.6, bank ? -0.4 : 0.6])
    for (const z of [-0.4, 0.9, 2.2]) {
      out.push(
        b(2.58, 0.024, 0.49, theme, bx, 0.374, z),
        b(2.57, 0.023, 0.05, brass, bx, 0.36, z + 0.22),
      );
      for (let i = 0; i < 4; i++) {
        const sx = bx + (i - 1.5) * 0.65;
        out.push(
          b(0.59, 0.029, 0.074, theme, sx, 0.889, z + 0.273),
          b(0.56, 0.016, 0.024, "#c4d4bf", sx, 0.548, z + 0.27),
        );
      }
    }
  for (const xx of [-5.8, -1.4]) plant(out, xx, 1.5, -4.69, 1.2);
  if (bank) {
    // 番号札の横だけを塗装し、発券口・液晶を保つ
    for (const s of [-1, 1])
      out.push(
        b(0.018, 0.98, 0.416, theme, 2.3 + s * 0.316, 0.55, 2.5),
        b(0.022, 0.987, 0.026, brass, 2.3 + s * 0.316, 0.55, 2.698),
        b(0.022, 0.023, 0.42, brass, 2.3 + s * 0.316, 1.028, 2.5),
      );
    out.push(b(0.666, 0.045, 0.466, brass, 2.3, 0.081, 2.5));
  } else {
    panel(out, 2.4, 1.32, 2.601, 1.36, 1.26, "#ab703f", 0.044);
    out.push(
      b(1.14, 0.63, 0.04, indigo, 2.4, 0.365, 2.57),
      b(1.21, 0.062, 0.403, walnut, 2.4, 0.061, 2.57),
    );
    for (let i = -5; i <= 5; i++) {
      const a = i * 0.204;
      out.push(
        b(
          0.041,
          0.31,
          0.012,
          i % 2 ? brass : ivory,
          2.4 + Math.sin(a) * 0.158,
          0.195 + Math.cos(a) * 0.158,
          2.602,
          -a,
        ),
      );
    }
    plant(out, 5.99, 0.97, 3.02, 0.93);
  }
}
function clinic(out: Parts) {
  millwork(out, 4.45, 0.92, 5.06, 0.95, "#317972", "#77b5a0");
  // 看板の二本の脚に沿う花壇と真鍮の額。文字面の外側のみ。
  panel(out, 1.6, 1.75, 6.012, 1.34, 1.64, brass, 0.035);
  out.push(
    b(1.37, 0.14, 0.39, "#c7af86", 1.6, 0.07, 6),
    b(1.33, 0.03, 0.35, "#735543", 1.6, 0.154, 6),
  );
  for (const x of [1.05, 2.15]) {
    out.push(
      cyl(0.045, 2.48, "#bb8748", { pos: [x, 1.39, 6] }, 12),
      cyl(0.059, 0.065, brass, { pos: [x, 2.6, 6] }, 12),
    );
  }
  for (let i = 0; i < 13; i++) {
    const x = 1.02 + i * 0.096;
    out.push(
      leaf(x, 0.24, 6, 0.134, i % 2 ? 0.6 : -0.45, "#3e9451"),
      leaf(x + 0.02, 0.225, 6.09, 0.092, -0.94, "#83b446"),
    );
    if (i % 3 !== 1)
      for (let j = 0; j < 5; j++)
        out.push(
          leaf(
            x + Math.sin(j * 1.257) * 0.026,
            0.335 + Math.cos(j * 1.257) * 0.026,
            6.095,
            0.034,
            -j * 1.257,
            i % 2 ? ivory : "#f4a9a6",
          ),
        );
  }
  for (const x of [-4.6, -2.2, 0.2, 2.6, 3.65, 5.55])
    out.push(b(0.04, 2.54, 0.018, "#bb8855", x, 1.3, 5.003));
  out.push(
    b(13.94, 0.025, 0.04, "#a77546", 0, 0.042, 5.017),
    b(1.88, 0.009, 0.135, "#d5b98a", 4.6, 0.008, 5.08),
  );
}
function pharmacy(out: Parts) {
  millwork(out, 2.6, -2.292, 3.18, 0.79, "#144f3d", "#327955");
  out.push(
    leaf(2.6, 0.4, -2.241, 0.193, -0.82, ivory),
    b(0.012, 0.31, 0.008, "#b28238", 2.558, 0.36, -2.188, -0.82),
  );
  panel(out, 2.6, 1.11, -3.86, 3.21, 1.68, "#c68843", 0.044);
  plant(out, 4.0, 0.82, -2.61, 0.95);
  for (let i = 0; i < 5; i++) {
    const z = -1.1 + i * 0.8;
    out.push(
      b(0.04, 1.88, 0.038, "#344e56", 4.366, 1.055, z),
      b(0.014, 1.78, 0.012, "#cff9fa", 4.344, 1.054, z),
    );
  }
  for (const y of [0.14, 1.952]) out.push(b(0.055, 0.06, 3.22, brass, 4.375, y, 0.5));
}
function convenience(out: Parts) {
  // 揚げ物ケースの化粧枠・レジの側面、手前の棚の立体おにぎり
  out.push(
    b(0.6, 0.81, 0.026, indigo, 3.5, 0.47, 1.31),
    b(0.65, 0.07, 3.94, "#d99450", 3.5, 0.913, -0.65),
  );
  for (const x of [3.21, 3.79]) out.push(b(0.03, 0.87, 0.028, "#ac6439", x, 0.455, 1.329));
  waves(out, 3.5, 0.148, 1.328, 0.27, 2);
  waves(out, 3.5, 0.266, 1.328, 0.27, 1);
  for (const y of [1.014, 1.183, 1.364, 1.552])
    out.push(b(0.506, 0.021, 0.02, brass, 3.5, y, 1.121));
  for (const x of [3.27, 3.73]) out.push(b(0.024, 0.54, 0.022, "#755039", x, 1.284, 1.125));
  for (const x of [-1.7, 0.5]) {
    out.push(
      b(0.89, 0.305, 0.042, "#dd7332", x, 1.58, 1.269),
      cyl(0.124, 0.042, "#fff6db", { pos: [x + 0.2, 1.59, 1.315], rot: [-Math.PI / 2, 0, 0] }, 3),
      b(0.076, 0.086, 0.025, "#273638", x + 0.2, 1.538, 1.338),
    );
    for (const y of [0.097, 0.493, 0.892]) out.push(b(0.9, 0.031, 0.017, "#c28040", x, y, 1.529));
    for (const s of [-1, 1]) out.push(b(0.026, 1.72, 0.32, "#ab6d41", x + s * 0.444, 0.865, 1.36));
    plant(out, x + 0.33, 1.425, 0.87, 1.05);
  }
  for (let i = 0; i <= 7; i++)
    out.push(b(0.044, 1.88, 0.031, "#4d6872", -4.25 + 1.05 * i, 1.09, -3.28));
}
function market(out: Parts) {
  out.push(b(1.15, 0.575, 0.036, indigo, 5.35, 0.34, 2.011));
  waves(out, 5.35, 0.119, 2.032, 0.34, 3);
  waves(out, 5.35, 0.262, 2.032, 0.34, 2);
  for (const x of [4.8, 5.9]) out.push(b(0.084, 0.76, 0.074, "#b37b44", x, 0.38, 2.003));
  for (let j = 0; j <= 5; j++)
    out.push(b(1.12, 0.09, 0.026, "#dfad6c", 5.32, 0.829, -0.2 + j * 0.44));
  for (const y of [0.1, 0.34, 0.58, 0.804])
    out.push(b(0.033, 0.052, 2.19, "#d79c64", 4.742, y, 0.9));
  for (let i = 0; i < 10; i++) {
    const z = -0.09 + 0.22 * i,
      c = i % 2 === 0 ? "#61994e" : "#fff2cc";
    out.push(
      b(0.76, 0.045, 0.221, c, 5.59, 1.88, z, 0.28),
      b(0.044, 0.15, 0.22, c, 5.23, 1.72, z),
      cyl(0.109, 0.045, c, { pos: [5.23, 1.655, z], rot: [0, 0, Math.PI / 2] }, 12),
    );
  }
  for (let j = 0; j < 7; j++)
    for (let i = 0; i < 5; i++)
      out.push(b(0.027, 0.023, 0.008, "#92221d", 2.75 + (i - 2) * 0.075, 0.045 + j * 0.05, 2.151));
}
function dining(out: Parts, kind: Interior) {
  if (kind === "izakaya") {
    millwork(out, 2.9, -1.966, 3.98, 0.915, "#64361f", "#a05a31");
    out.push(b(3.02, 0.68, 0.024, "#172d55", -1.33, 0.53, -3.924));
    waves(out, -1.33, 0.25, -3.906, 0.48, 6);
    waves(out, -1.33, 0.495, -3.906, 0.48, 5);
  } else if (kind === "sample") {
    for (const z of [-0.64, 2.04])
      out.push(cyl(0.036, 1.39, brass, { pos: [3.267, 1.485, z] }, 10));
    for (const y of [0.096, 0.765, 2.127]) out.push(b(0.735, 0.034, 2.767, brass, 3.6, y, 0.7));
    for (const z of [-0.12, 0.7, 1.52]) {
      const wood: Parts = [];
      panel(wood, 0, 0, 0, 0.71, 0.48, "#e3a263", 0.019);
      out.push(
        merge(wood)
          .rotateY(-Math.PI / 2)
          .translate(3.241, 0.407, z),
      );
      out.push(cyl(0.061, 0.021, "#fff4ad", { pos: [3.6, 2.118, z] }, 12));
    }
    for (let i = 0; i < 5; i++) panel(out, -3.2 + 1.6 * i, 0.525, -3.426, 1.42, 0.765, "#467554");
  } else {
    millwork(out, -0.1, -2.659, 3.58, 0.91, "#7e3d20", "#b86d35");
    plant(out, 1.345, 0.95, -2.94, 0.94);
    for (let i = 0; i < 6; i++) {
      const z = -2.77 + i * 1.11;
      out.push(b(0.052, 0.863, 0.046, "#885337", 3.927, 0.45, z));
    }
    for (const y of [0.076, 0.903]) out.push(b(0.05, 0.052, 6.84, "#9c6841", 3.918, y, 0));
    for (let i = 0; i < 13; i++)
      out.push(b(0.038, 0.88, 0.04, "#8d5e37", 1.85 + i * 0.165, 0.44, -3.422));
  }
}

function decorations(kind: Interior) {
  const parts: Parts = [];
  switch (kind) {
    case "clinic":
      clinic(parts);
      break;
    case "pharmacy":
      pharmacy(parts);
      break;
    case "bank":
    case "ward":
      counterRooms(parts, kind === "bank");
      break;
    case "konbini":
      convenience(parts);
      break;
    case "market":
      market(parts);
      break;
    default:
      dining(parts, kind);
  }
  return merge(parts);
}

// 床の上に主人公の接地影を置く。姿勢・表示は描画時に参照するだけ。
function FootShadow() {
  const shadow = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = shadow.current;
    if (!g) return;
    g.visible = useLayout.getState().showPlayer && !player.pose;
    g.position.copy(player.pos);
  });
  return (
    <group ref={shadow}>
      <ContactShadow position={[0.025, 0]} y={0.022} size={[0.82, 0.51]} opacity={0.52} />
    </group>
  );
}

/** 学習用の札・カメラ・当たり判定とは独立した造作。1つの頂点色メッシュ＋1枚の床の光。 */
export function LifeFinish({ kind }: { kind: Interior }) {
  const detail = useMemo(() => decorations(kind), [kind]);
  const { texture, width, depth, z } = useMemo(() => floorFinish(kind), [kind]);
  useEffect(
    () => () => {
      detail.dispose();
      texture.dispose();
    },
    [detail, texture],
  );
  return (
    <>
      <FootShadow />
      <mesh geometry={detail} material={FLAT} raycast={() => null} />
      <mesh position={[0, 0.016, z]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[width, depth]} />
        <meshBasicMaterial map={texture} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </>
  );
}
