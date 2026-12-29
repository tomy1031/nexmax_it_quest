import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { artPart, mergeArt, PartsArt } from "@/factory/art-parts";
import { FLAT, box, cyl, merge, paint } from "@/factory/kit";
import { greensGeometry } from "@/factory/office-greens";
import { floorFinish, type Interior } from "./shop-floor";
import { floorSheen } from "./shop-light";

type Parts = THREE.BufferGeometry[];
const brass = "#efb358",
  ivory = "#fff3cf",
  walnut = "#b07a4c",
  indigo = "#33517e";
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
  /** たての 板の 色。null なら 平らな 板に、細い みぞだけ。 */
  rib: string | null,
) {
  out.push(
    b(width, y - 0.06, 0.026, face, x, y / 2, z),
    b(width + 0.01, 0.064, 0.042, "#94683f", x, 0.046, z),
    b(width, 0.024, 0.048, brass, x, 0.09, z),
    b(width, 0.046, 0.046, "#c08a52", x, y - 0.036, z),
    b(width, 0.022, 0.045, "#ffe5a3", x, y - 0.067, z),
  );
  if (!rib) {
    const m = Math.round(width / 1.15);
    for (let i = 1; i < m; i++)
      out.push(
        b(0.014, y - 0.18, 0.008, "#b98d5a", x - width / 2 + (width * i) / m, y / 2, z + 0.016),
      );
    return;
  }
  const n = Math.round(width / 0.09);
  for (let i = 0; i < n; i++)
    out.push(
      b(
        (width / n) * 0.69,
        y - 0.19,
        0.024,
        rib,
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
/** 台や たなの 上の 小さい 緑（会社や 病院の 観葉植物と 同じ 葉）。 */
function plant(out: Parts, x: number, y: number, z: number, s: number) {
  out.push(greensGeometry([{ p: [x, y, z], s: 0.42 * s, kind: "palm", far: true }]));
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
function counterRooms(out: Parts, bank: boolean) {
  const theme = bank ? "#3f8f74" : "#4a74a6";
  millwork(
    out,
    bank ? -2.55 : 0,
    -3.17,
    bank ? 8.88 : 13.78,
    0.69,
    bank ? "#c99a68" : "#e3c398",
    bank ? "#dcb588" : null,
  );
  const x = bank ? -2 : -1.5;
  const w = bank ? 7.35 : 7.65;
  // カーペットの二重縁。既存の床と椅子の範囲に沿わせる
  out.push(
    box(w, 0.005, 3.78, bank ? "#5aa386" : "#6782ab", { pos: [x, 0.009, 0.9], surf: "carpet" }),
  );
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
    out.push(b(1.12, 0.022, 0.012, brass, 2.4, 0.6, 2.596));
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
  for (const x of [0.88, 2.32]) {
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
  for (const x of [-6.97, -4.6, -2.2, 0.2, 2.6, 3.65, 5.55, 6.97])
    out.push(b(0.09, 2.54, 0.03, "#d6a874", x, 1.3, 5.003));
  out.push(b(13.94, 0.1, 0.05, "#d6a874", 0, 2.6, 5.003));
  out.push(
    b(13.94, 0.025, 0.04, "#a77546", 0, 0.042, 5.017),
    b(1.88, 0.009, 0.135, "#d5b98a", 4.6, 0.008, 5.08),
  );
}
function pharmacy(out: Parts) {
  millwork(out, 2.6, -2.292, 3.18, 0.79, "#8fcfa8", "#b8e0c4");
  out.push(
    // 店の 印（白い 丸に 葉が 2まい）
    cyl(0.17, 0.02, "#fffdf6", { pos: [2.6, 0.4, -2.255], rot: [Math.PI / 2, 0, 0] }, 24),
    leaf(2.55, 0.4, -2.243, 0.1, 0.62, "#3fa56a"),
    leaf(2.65, 0.415, -2.243, 0.1, -0.62, "#6cc04a"),
  );
  panel(out, 2.6, 1.11, -3.86, 3.21, 1.68, "#c68843", 0.044);
  plant(out, 4.0, 0.82, -2.61, 0.95);
  for (let i = 0; i < 5; i++) {
    const z = -1.1 + i * 0.8;
    out.push(b(0.04, 1.88, 0.038, "#f6faf7", 4.37, 1.055, z));
  }
  for (const y of [0.14, 1.952]) out.push(b(0.055, 0.06, 3.22, "#2f9a5e", 4.375, y, 0.5));
}
function convenience(out: Parts) {
  // レジの 台の はし（白い 板に 店の 色の 線）・台の 木の ふち
  out.push(
    b(0.6, 0.81, 0.026, "#f4f6f8", 3.5, 0.47, 1.31),
    b(0.6, 0.15, 0.012, "#2f8fd6", 3.5, 0.72, 1.327),
    b(0.6, 0.036, 0.012, "#6cc04a", 3.5, 0.61, 1.327),
    b(0.65, 0.05, 3.94, "#e2b987", 3.5, 0.918, -0.65),
  );
  // 手前の たなの はしの 板（白。前の ふちだけ 店の 色）と、上の 小さい 緑
  for (const x of [-1.7, 0.5]) {
    for (const s of [-1, 1])
      out.push(
        b(0.024, 1.4, 0.16, "#f4f6f8", x + s * 0.445, 0.72, 1.31),
        b(0.026, 1.4, 0.018, "#2f8fd6", x + s * 0.445, 0.72, 1.395),
      );
    plant(out, x + 0.3, 1.425, 0.87, 0.95);
  }
  for (let i = 0; i <= 7; i++)
    out.push(b(0.044, 1.88, 0.031, "#e3e9ee", -4.25 + 1.05 * i, 1.09, -3.28));
}
function market(out: Parts) {
  // 野菜の 台の 前（青海波の 布を 木の わくに）
  out.push(b(1.15, 0.62, 0.03, "#c99b62", 5.35, 0.37, 2.011));
  out.push(
    artPart("seigaiha", { at: [5.35, 0.37, 2.0285], size: [1.06, 0.53], crop: [0, 0, 0.5, 1] }),
  );
  for (const y of [0.1, 0.34, 0.58])
    out.push(b(0.033, 0.16, 2.19, y > 0.3 && y < 0.4 ? "#e3bd88" : "#ecca97", 4.742, y, 0.9));
  // 日よけ（おくは かべに 付き、前は 台から 立つ 柱 2本で ささえる）
  for (const z of [-0.17, 1.97]) {
    out.push(
      cyl(0.024, 1.06, "#c99b62", { pos: [5.18, 1.27, z] }, 10),
      cyl(0.036, 0.03, "#a87a48", { pos: [5.18, 0.755, z] }, 10),
      b(0.86, 0.034, 0.034, "#c99b62", 5.57, 1.9, z, 0.36),
    );
  }
  out.push(b(0.034, 0.034, 2.2, "#c99b62", 5.18, 1.785, 0.9));
  for (let i = 0; i < 10; i++) {
    const z = -0.09 + 0.22 * i,
      c = i % 2 === 0 ? "#7fbf6a" : "#fffaf0";
    out.push(
      b(0.93, 0.03, 0.221, c, 5.57, 1.94, z, 0.36),
      b(0.026, 0.11, 0.22, c, 5.135, 1.735, z),
      cyl(0.11, 0.026, c, { pos: [5.135, 1.68, z], rot: [0, 0, Math.PI / 2] }, 14),
    );
  }
  for (let j = 0; j < 7; j++)
    for (let i = 0; i < 5; i++)
      out.push(b(0.027, 0.023, 0.008, "#92221d", 2.75 + (i - 2) * 0.075, 0.045 + j * 0.05, 2.151));
}
function dining(out: Parts, kind: Interior) {
  if (kind === "izakaya") {
    millwork(out, 2.9, -1.966, 3.98, 0.915, "#8a5230", "#b97a45");
    out.push(b(3.06, 0.72, 0.024, "#8a5a38", -1.33, 0.53, -3.924));
    out.push(
      artPart("seigaiha", { at: [-1.33, 0.53, -3.909], size: [2.96, 0.62], crop: [0, 0, 1, 0.84] }),
    );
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
    for (let i = 0; i < 5; i++) panel(out, -3.2 + 1.6 * i, 0.525, -3.426, 1.42, 0.765, "#7fbf9c");
  } else {
    millwork(out, -0.1, -2.659, 3.58, 0.91, "#c98a52", "#e0ab72");
    plant(out, 1.345, 0.95, -2.94, 0.68);
    for (let i = 0; i < 6; i++) {
      const z = -2.77 + i * 1.11;
      out.push(b(0.052, 0.863, 0.046, "#c08a56", 3.927, 0.45, z));
    }
    for (const y of [0.076, 0.903]) out.push(b(0.05, 0.052, 6.84, "#cf9a64", 3.918, y, 0));
    for (let i = 0; i < 13; i++)
      out.push(b(0.038, 0.88, 0.04, "#cf9a64", 1.85 + i * 0.165, 0.44, -3.422));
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
  return mergeArt(parts);
}

/** 床の つや（強さと ぼけ）。みがいた 石は はっきり、木は やわらかく うつる。書いて ない 店は うつりこみ なし。 */
const SHEEN: Partial<Record<Interior, readonly [number, number]>> = {
  konbini: [1.25, 0.7],
  market: [1.2, 0.7],
  pharmacy: [1.2, 0.7],
  sample: [1.0, 1],
  lunch: [0.7, 1.8],
  clinic: [1.0, 1],
  bank: [0.8, 1.3],
  ward: [0.8, 1.3],
};

/** 学習用の札・カメラ・当たり判定とは独立した造作。1つの頂点色メッシュ＋1枚の床の光。 */
export function LifeFinish({ kind }: { kind: Interior }) {
  const detail = useMemo(() => decorations(kind), [kind]);
  const { texture, width, depth, z } = useMemo(() => floorFinish(kind), [kind]);
  const floor = useMemo(() => {
    const s = SHEEN[kind];
    return s
      ? floorSheen(texture, ...s)
      : new THREE.MeshBasicMaterial({
          map: texture,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
        });
  }, [kind, texture]);
  useEffect(
    () => () => {
      detail.dispose();
      texture.dispose();
      floor.dispose();
    },
    [detail, texture, floor],
  );
  return (
    <>
      <mesh geometry={detail} material={FLAT} raycast={() => null} />
      <PartsArt geo={detail} />
      <mesh
        position={[0, 0.016, z]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={floor}
        raycast={() => null}
      >
        <planeGeometry args={[width, depth]} />
      </mesh>
    </>
  );
}
