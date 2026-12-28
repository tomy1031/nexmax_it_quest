import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { CanvasPanel } from "@/factory/CanvasPanel";
import { block, box, cyl, FLAT, merge, paint, ring } from "@/factory/kit";
import { drawRuby } from "@/factory/text-canvas";
import { ContactShadow } from "@/factory/wood-texture";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import type { DeskItem, OfficeDecor, OfficeSky, OfficeSweets } from "@/stages/stage2/office-day";
import { Chibi, type ChibiHolding, type ChibiMotion } from "@/three/Chibi";
import { npcLook } from "@/three/Crowd";
import type { Rect, V3 } from "@/three/layout";

/**
 * オフィスの「その日の ようす」の 形と 光（office-day.ts が 決めた 物を 出す）。
 * 天気・時間の 光、窓の 雨、季節の かざり、みんなの 台（おみやげ）、社員の いる 所、自分の 机に ふえる 物。
 * 押せる 物・矢印の 先・学生が 読む 物の 場所は 変えない。
 */

// ── 光 ─────────────────────────────────────

export interface OfficeTone {
  /** 空の 絵に かける 色（青い 空と 白い 雲の 絵）。null = くもりの 空を 自分で 描く。 */
  sky: string | null;
  bg: string;
  hemi: [string, string, number];
  /** 窓から さす 光（いちばん 強い 光。床の 日だまりも この 向きに のびる）。 */
  sun: { pos: V3; color: string; power: number };
  /** 床と 机の 日だまり（色・強さ・かたむき＝小さい ほど 奥まで 長く のびる）と、光の すじの 強さ。null = 日が 差さない。 */
  beam: { color: string; power: number; slope: number; rays: number } | null;
  /** 窓の 外の 町の 絵に かける 色。 */
  town: string;
  /** 天井の 明かりの 色と、かべ・机の 光の 線の 色。 */
  lamp: string;
  accent: string;
  /** かべに おりる 明かりの 色・強さと、窓の ガラスの つや。 */
  glow: { color: string; power: number };
  glass: number;
  /** 床 ぜんぶの 明るさ（日の 当たらない 所を すこし しずめる）。 */
  floor: number;
}

export const OFFICE_TONES: Record<OfficeSky, OfficeTone> = {
  clear: {
    sky: "#ffffff",
    bg: "#d8f2ff",
    hemi: ["#eef7ff", "#ffdcc2", 1.62],
    sun: { pos: [-7, 4.3, 1.9], color: "#fff0d2", power: 2.45 },
    beam: { color: "#fff3d6", power: 0.36, slope: 0.36, rays: 0.16 },
    town: "#ffffff",
    lamp: "#fff8e9",
    accent: "#8dd5ca",
    glow: { color: "#fff0d2", power: 0.13 },
    glass: 0.2,
    floor: -0.05,
  },
  // 朝: 低い 白金色の 光が 長く 差す
  morning: {
    sky: "#fff6e6",
    bg: "#fff3dc",
    hemi: ["#eef4ff", "#ffdcba", 1.5],
    sun: { pos: [-8, 3.5, -1.7], color: "#ffe4ae", power: 2.85 },
    beam: { color: "#ffecc6", power: 0.42, slope: 0.25, rays: 0.24 },
    town: "#fff4de",
    lamp: "#fff8e9",
    accent: "#8dd5ca",
    glow: { color: "#ffe8c0", power: 0.12 },
    glass: 0.2,
    floor: -0.15,
  },
  // 午後: 少し 金色
  afternoon: {
    sky: "#fff0d2",
    bg: "#ffefd2",
    hemi: ["#f2f1f4", "#ffd8b6", 1.52],
    sun: { pos: [-7, 3.5, 3], color: "#ffdc9a", power: 2.6 },
    beam: { color: "#ffe2ac", power: 0.42, slope: 0.3, rays: 0.2 },
    town: "#ffedd0",
    lamp: "#fff4dc",
    accent: "#8dd5ca",
    glow: { color: "#ffe4b4", power: 0.13 },
    glass: 0.18,
    floor: -0.12,
  },
  cloudy: {
    sky: null,
    bg: "#dfe5ea",
    hemi: ["#eaf1f8", "#f0dcc6", 1.8],
    sun: { pos: [-6, 5, 1], color: "#eef4fb", power: 1.35 },
    beam: null,
    town: "#dde4ea",
    lamp: "#fff4dc",
    accent: "#8dd5ca",
    glow: { color: "#ffe6bc", power: 0.2 },
    glass: 0.16,
    floor: -0.02,
  },
  // 雨: 窓は 青く、部屋の 中は 明かりで あたたかい
  rain: {
    sky: null,
    bg: "#c3ccd5",
    hemi: ["#e2e6f0", "#ffe0bc", 1.95],
    sun: { pos: [-6, 5, 1], color: "#d6e4f6", power: 1.05 },
    beam: null,
    town: "#c4d2e2",
    lamp: "#ffe9b8",
    accent: "#8dd5ca",
    glow: { color: "#ffd793", power: 0.3 },
    glass: 0.14,
    floor: -0.02,
  },
  sunset: {
    sky: "#ffbe8c",
    bg: "#ffe5cc",
    hemi: ["#ece0f2", "#ffd9be", 1.5],
    sun: { pos: [-8, 2.7, 2.4], color: "#ffb068", power: 2.35 },
    beam: { color: "#ffae5e", power: 0.6, slope: 0.21, rays: 0.26 },
    town: "#ffc6a0",
    lamp: "#ffe2ab",
    accent: "#ffc281",
    glow: { color: "#ffd091", power: 0.2 },
    glass: 0.22,
    floor: -0.08,
  },
};

/** くもり・雨の 空（灰色の 雲。青い 空の 絵の 代わりに 窓の 外に はる）。 */
export function GreySky({ rain }: { rain: boolean }) {
  const map = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 128;
    const c = canvas.getContext("2d")!;
    const g = c.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, rain ? "#8e9ba8" : "#bccad6");
    g.addColorStop(1, rain ? "#b9c3cc" : "#e6ecf0");
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 26; i += 1) {
      const x = (i * 97) % 540;
      const y = (i * 37) % 84;
      const r = 26 + ((i * 13) % 30);
      const puff = c.createRadialGradient(x, y, 0, x, y, r);
      const tint = i % 3 ? "255,255,255" : rain ? "110,124,138" : "168,182,196";
      puff.addColorStop(0, `rgba(${tint},0.34)`);
      puff.addColorStop(1, `rgba(${tint},0)`);
      c.fillStyle = puff;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [rain]);
  useEffect(() => () => map.dispose(), [map]);
  return (
    <mesh position={[-7.16, 1.85, 0]} rotation={[0, Math.PI / 2, 0]} raycast={() => null}>
      <planeGeometry args={[10.4, 2.05]} />
      <meshBasicMaterial map={map} toneMapped={false} />
    </mesh>
  );
}

/** 窓の ガラスを 流れる 雨（1まいの 板。「動きを へらす」と 画質「軽い」では 止まった 雨つぶ）。 */
export function WindowRain() {
  const low = useSettings((s) => s.quality) === "low";
  const map = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 256;
    const c = canvas.getContext("2d")!;
    for (let i = 0; i < 150; i += 1) {
      const x = (i * 71.3) % 512;
      const y = (i * 53.7) % 256;
      const len = 10 + ((i * 29) % 34);
      const g = c.createLinearGradient(0, y, 0, y + len);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(1, "rgba(255,255,255,0.75)");
      c.fillStyle = g;
      c.fillRect(x, y, 1.6, len);
      c.beginPath();
      c.fillStyle = "rgba(255,255,255,0.85)";
      c.arc(x + 0.8, y + len, 1.9, 0, Math.PI * 2);
      c.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    return tex;
  }, []);
  useEffect(() => () => map.dispose(), [map]);
  const still = useMemo(
    () => low || Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches),
    [low],
  );
  const ref = useRef<THREE.MeshBasicMaterial>(null);
  useFrame((_, dt) => {
    const tex = ref.current?.map;
    if (!still && tex) tex.offset.y = (tex.offset.y + Math.min(dt, 0.05) * 0.42) % 1;
  });
  return (
    <mesh position={[-6.985, 1.85, 0]} rotation={[0, Math.PI / 2, 0]} raycast={() => null}>
      <planeGeometry args={[9.8, 1.82]} />
      <meshBasicMaterial ref={ref} map={map} transparent opacity={0.8} depthWrite={false} />
    </mesh>
  );
}

// ── 季節の かざり ───────────────────────────────

const ball = (r: number, c: string, p: V3, detail = 0) =>
  paint(new THREE.IcosahedronGeometry(r, detail), c).translate(...p);

/** 窓ぎわの 床の 花びん（枝もの）。葉・花の 色だけ 季節で 変わる。 */
function branches(p: V3, colors: string[], vase: string): THREE.BufferGeometry[] {
  const [x, y, z] = p;
  const parts = [
    cyl(0.12, 0.42, vase, { pos: [x, y + 0.21, z] }, 10),
    cyl(0.14, 0.05, vase, { pos: [x, y + 0.43, z] }, 10),
  ];
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    const lean = 0.2 + (i % 3) * 0.09;
    const len = 0.75 + (i % 3) * 0.17;
    const dx = Math.cos(a) * lean;
    const dz = Math.sin(a) * lean * 1.5;
    const stick = paint(new THREE.CylinderGeometry(0.008, 0.014, len, 5), "#6b4a35");
    stick.translate(0, len / 2, 0);
    stick.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(dx, 1, dz).normalize(),
      ),
    );
    parts.push(stick.translate(x, y + 0.42, z));
    const up = new THREE.Vector3(dx, 1, dz).normalize();
    for (let k = 0; k < 9; k += 1) {
      const d = len * (0.42 + k * 0.075);
      const j = (i * 5 + k * 3) % 7;
      parts.push(
        ball(0.044 + (j % 3) * 0.009, colors[(i + k) % colors.length]!, [
          x + up.x * d + (j - 3) * 0.019,
          y + 0.42 + up.y * d,
          z + up.z * d + ((j * 3) % 7) * 0.02 - 0.06,
        ]),
      );
    }
  }
  return parts;
}

/** こいのぼり（窓の 前に つるす。大きい 順に 黒・赤・青）。 */
function koinobori(p: V3): THREE.BufferGeometry[] {
  const [x, y, z] = p;
  const parts: THREE.BufferGeometry[] = [
    cyl(0.018, 1.75, "#b98a55", { pos: [x, y - 0.72, z] }, 8),
    cyl(0.16, 0.05, "#8a6238", { pos: [x, y - 1.6, z] }, 12),
    ball(0.05, "#e9bd45", [x, y + 0.18, z], 1),
  ];
  [
    { c: "#2f3440", s: 1 },
    { c: "#d8453b", s: 0.85 },
    { c: "#3a7fc2", s: 0.7 },
  ].forEach(({ c, s }, i) => {
    const len = 0.92 * s;
    const r = 0.125 * s;
    const cy = y - 0.02 - i * 0.33;
    const body = paint(new THREE.CylinderGeometry(r * 0.55, r, len, 10, 1), c);
    parts.push(
      body.rotateX(Math.PI / 2).translate(x, cy, z + 0.04 + len / 2),
      // 口・目・うろこ・おびれ
      ring(r * 0.94, 0.012, "#ffffff", { pos: [x, cy, z + 0.045] }, 12),
      ...[-1, 1].flatMap((k) => [
        ball(0.036 * s, "#ffffff", [x + k * r * 0.86, cy + r * 0.34, z + 0.17 * s], 1),
        ball(0.018 * s, "#1c1c20", [x + k * r * 1.08, cy + r * 0.36, z + 0.17 * s]),
        ...[0.4, 0.56, 0.72].map((d) =>
          box(0.01, r * 0.9, 0.035, "#ffffff", {
            pos: [x + k * r * (1.02 - d * 0.42), cy, z + len * d],
          }),
        ),
      ]),
      ...[-1, 1].map((k) =>
        box(0.02, r * 1.05, 0.15 * s, c, {
          pos: [x, cy + k * r * 0.52, z + len + 0.08 * s],
          rot: [k * 0.62, 0, 0],
        }),
      ),
    );
  });
  return parts;
}

/** てるてるぼうず（雨の 月。窓の 上から つるす）。 */
function teruteru(p: V3): THREE.BufferGeometry[] {
  const [x, y, z] = p;
  return [0, 0.4, 0.8].flatMap((dz) => [
    cyl(0.004, 0.32, "#8a7a6a", { pos: [x, y + 0.24, z + dz] }, 4),
    ball(0.085, "#ffffff", [x, y, z + dz], 1),
    paint(new THREE.ConeGeometry(0.115, 0.2, 10, 1, true), "#ffffff").translate(
      x,
      y - 0.14,
      z + dz,
    ),
    ring(0.05, 0.012, "#e25868", { pos: [x, y - 0.07, z + dz], rot: [Math.PI / 2, 0, 0] }, 10),
    ...[-1, 1].map((k) => ball(0.012, "#2b2422", [x + 0.076, y + 0.01, z + dz + k * 0.03])),
  ]);
}

/** 冬の 木（12月）。 */
function tree(p: V3): THREE.BufferGeometry[] {
  const [x, y, z] = p;
  const parts = [cyl(0.05, 0.25, "#7a5236", { pos: [x, y + 0.12, z] })];
  [0.4, 0.31, 0.21].forEach((r, i) =>
    parts.push(
      paint(new THREE.ConeGeometry(r, 0.55, 9), "#3f8a5b").translate(x, y + 0.5 + i * 0.34, z),
    ),
  );
  const color = ["#e25868", "#f0c14a", "#ffffff", "#5aa9d6"];
  for (let i = 0; i < 16; i += 1) {
    const h = i / 16;
    const a = i * 2.2;
    const r = 0.36 * (1 - h) + 0.06;
    parts.push(
      ball(0.035, color[i % 4]!, [x + Math.cos(a) * r, y + 0.33 + h, z + Math.sin(a) * r]),
    );
  }
  parts.push(ball(0.07, "#ffd34d", [x, y + 1.5, z]));
  return parts;
}

/** 窓ぎわの かざりの 場所（植木の 間。人の 通る 所の 外）。 */
const DECOR_AT: V3 = [-6.6, 0, -0.45];

const PINK = ["#ffd4e7", "#ffe8f3", "#ffbdd9"];

function decorGeometry(decor: OfficeDecor): THREE.BufferGeometry[] {
  switch (decor) {
    case "sakura":
      return branches(DECOR_AT, PINK, "#5f8f9b");
    case "koinobori":
      return koinobori([DECOR_AT[0] + 0.05, 1.72, DECOR_AT[2]]);
    case "wakaba":
      return branches(DECOR_AT, ["#8fcb5c", "#b3e07a", "#74b64c"], "#e6ddca");
    case "ajisai":
      return [
        ...branches(DECOR_AT, ["#8fa6e8", "#b9a2e6", "#7fc0e8"], "#ffffff"),
        ...teruteru([-6.72, 2.32, 0.8]),
      ];
    case "momiji":
      return branches(DECOR_AT, ["#d9622b", "#e8a22a", "#c8412c"], "#4c4a55");
    case "tree":
      return tree(DECOR_AT);
  }
}

// ── みんなの 台（おみやげ）─────────────────────────

/** 手前の かべの 台（ソファと 休む コーナーの 間）。 */
const TABLE: V3 = [-1.25, 0, 4.2];
const TABLE_H = 0.86;
export const TABLE_BLOCK: Rect = { minX: -1.9, maxX: -0.6, minZ: 3.95, maxZ: 5 };

const SMALL_FLOWER: Record<OfficeDecor, string[]> = {
  sakura: PINK,
  koinobori: ["#8f7ad0", "#a894e0"],
  wakaba: ["#f0707f", "#ff9aa6"],
  ajisai: ["#8fa6e8", "#b9a2e6"],
  momiji: ["#e8a22a", "#f3d06a"],
  tree: ["#d8453b", "#e9675d"],
};

function tableGeometry(decor: OfficeDecor | null, sweets: OfficeSweets | null) {
  const [x, , z] = TABLE;
  const y = TABLE_H;
  const parts: THREE.BufferGeometry[] = [
    box(1.3, 0.045, 0.5, "#e8b985", { pos: [x, y - 0.022, z] }),
    box(1.2, 0.03, 0.42, "#d9a570", { pos: [x, 0.28, z] }),
    ...[-0.6, 0.6].flatMap((dx) =>
      [-0.2, 0.2].map((dz) => block(0.05, y - 0.04, 0.05, "#c99260", { pos: [x + dx, 0, z + dz] })),
    ),
    // 下の 段の 雑誌と 紙コップ
    block(0.3, 0.09, 0.24, "#5f8f9b", { pos: [x - 0.32, 0.295, z] }),
    block(0.28, 0.05, 0.22, "#f0c98a", { pos: [x - 0.31, 0.385, z] }),
    cyl(0.045, 0.24, "#ffffff", { pos: [x + 0.3, 0.415, z] }, 10),
  ];
  const flower = decor ? SMALL_FLOWER[decor] : ["#8fbf7a", "#a9d08f"];
  parts.push(cyl(0.05, 0.14, "#ffffff", { pos: [x - 0.5, y + 0.07, z + 0.05] }, 10));
  for (let i = 0; i < 6; i += 1)
    parts.push(
      ball(0.045, flower[i % flower.length]!, [
        x - 0.5 + Math.cos(i * 1.05) * 0.055,
        y + 0.2 + (i % 3) * 0.035,
        z + 0.05 + Math.sin(i * 1.05) * 0.055,
      ]),
    );
  if (sweets) parts.push(...sweetsBox([x + 0.22, y, z - 0.03], sweets));
  return merge(parts);
}

/** おみやげの 箱（ふたを あけて 台に 置いた 所。何人かが もう 取ったので、少し 空いて いる）。 */
function sweetsBox(p: V3, kind: OfficeSweets): THREE.BufferGeometry[] {
  const [x, y, z] = p;
  const lid = {
    sakuramochi: "#f3a9c0",
    yatsuhashi: "#8a3f5a",
    kashiwamochi: "#6fa05a",
    cookie: "#3f6fa8",
    manju: "#c8622f",
  }[kind];
  const parts: THREE.BufferGeometry[] = [
    box(0.62, 0.02, 0.32, "#fff8ea", { pos: [x, y + 0.01, z] }),
    ...[-1, 1].flatMap((s) => [
      box(0.62, 0.075, 0.014, lid, { pos: [x, y + 0.037, z + s * 0.16] }),
      box(0.014, 0.075, 0.33, lid, { pos: [x + s * 0.31, y + 0.037, z] }),
    ]),
    // うしろに 立てた ふた（帯だけ。店の 名前は 書かない）
    box(0.62, 0.3, 0.018, lid, { pos: [x, y + 0.15, z + 0.2], rot: [0.16, 0, 0] }),
    box(0.62, 0.05, 0.024, "#fff2d0", { pos: [x, y + 0.1, z + 0.19], rot: [0.16, 0, 0] }),
  ];
  for (let r = 0; r < 2; r += 1)
    for (let c = 0; c < 5; c += 1) {
      // 2つ 取った あと
      if (r === 0 && c < 2) continue;
      const q: V3 = [x - 0.24 + c * 0.12, y + 0.05, z - 0.075 + r * 0.15];
      switch (kind) {
        case "sakuramochi":
          parts.push(
            ball(0.045, "#f7b6cb", q, 1),
            box(0.09, 0.012, 0.075, "#6f8f4a", {
              pos: [q[0], q[1] + 0.012, q[2]],
              rot: [0.5, 0, 0],
            }),
          );
          break;
        case "kashiwamochi":
          parts.push(
            ball(0.042, "#ffffff", q, 1),
            box(0.1, 0.012, 0.1, "#5f9a48", { pos: [q[0], q[1] + 0.03, q[2]], rot: [0.35, 0, 0] }),
          );
          break;
        case "yatsuhashi":
          parts.push(
            paint(new THREE.CylinderGeometry(0.06, 0.06, 0.035, 3), c % 2 ? "#e9d3ac" : "#b9cf98")
              .rotateY(c)
              .translate(q[0], q[1] - 0.01, q[2]),
          );
          break;
        case "cookie":
          parts.push(cyl(0.046, 0.03, c % 2 ? "#d99b55" : "#8a5534", { pos: q }, 12));
          break;
        case "manju":
          parts.push(ball(0.045, c % 2 ? "#c98a4c" : "#e6b877", q, 1));
      }
    }
  return parts;
}

// ── 自分の 机 ──────────────────────────────────

function deskGeometry(items: DeskItem[], low: boolean, x0: number): THREE.BufferGeometry | null {
  const parts: THREE.BufferGeometry[] = [];
  const top = 0.72;
  // 絵はがきは 机の 間の 仕切りに はる（画質「軽い」は 仕切りが 無いので 出さない）
  const card = (dx: number, tilt: number, sky: string, make: (p: V3) => THREE.BufferGeometry[]) => {
    if (low) return;
    const p: V3 = [x0 + dx, 0.93, 0.056];
    parts.push(
      box(0.17, 0.12, 0.004, "#ffffff", { pos: p, rot: [0, 0, tilt] }),
      box(0.155, 0.105, 0.004, sky, { pos: [p[0], p[1], p[2] + 0.002], rot: [0, 0, tilt] }),
      ...make([p[0], p[1], p[2] + 0.006]),
    );
  };
  for (const item of items) {
    switch (item) {
      case "postcard":
        card(-0.62, 0.06, "#bfe3f5", ([x, y, z]) => [
          box(0.014, 0.05, 0.004, "#7a5236", { pos: [x, y - 0.025, z] }),
          ...[-0.03, 0, 0.03].map((d, i) =>
            box(0.045, 0.036, 0.004, PINK[i]!, { pos: [x + d, y + 0.012 + (i % 2) * 0.012, z] }),
          ),
        ]);
        break;
      case "castle":
        card(-0.4, -0.05, "#a9d6f2", ([x, y, z]) => [
          box(0.07, 0.024, 0.004, "#a9a194", { pos: [x, y - 0.035, z] }),
          ...[0.055, 0.042, 0.03].flatMap((w, i) => [
            box(w, 0.018, 0.004, "#ffffff", { pos: [x, y - 0.013 + i * 0.022, z] }),
            box(w + 0.018, 0.006, 0.005, "#4fae95", { pos: [x, y - 0.002 + i * 0.022, z] }),
          ]),
        ]);
        break;
      case "momiji-card":
        card(-0.18, 0.04, "#ffe9c4", ([x, y, z]) =>
          [-0.04, 0, 0.04].map((d, i) =>
            box(0.036, 0.036, 0.004, ["#d9622b", "#e8a22a", "#c8412c"][i]!, {
              pos: [x + d, y + (i % 2) * 0.018, z],
              rot: [0, 0, 0.7],
            }),
          ),
        );
        break;
      case "torii": {
        // 小さい 赤い 鳥居（京都の おみやげ）
        const [x, z] = [x0 - 0.7, 0.1];
        parts.push(
          block(0.13, 0.012, 0.06, "#4a3a32", { pos: [x, top, z] }),
          ...[-0.036, 0.036].map((d) =>
            block(0.012, 0.1, 0.012, "#d8432f", { pos: [x + d, top + 0.012, z] }),
          ),
          box(0.12, 0.012, 0.016, "#d8432f", { pos: [x, top + 0.118, z] }),
          box(0.13, 0.008, 0.02, "#2b2422", { pos: [x, top + 0.128, z] }),
          box(0.09, 0.009, 0.01, "#d8432f", { pos: [x, top + 0.09, z] }),
        );
        break;
      }
      case "cactus": {
        const [x, z] = [x0 - 0.36, 0.1];
        parts.push(
          cyl(0.036, 0.055, "#d98a5a", { pos: [x, top + 0.028, z] }, 10),
          ball(0.04, "#5fa565", [x, top + 0.088, z], 1),
          ball(0.02, "#74bd78", [x + 0.036, top + 0.112, z], 1),
          ball(0.013, "#ff8fa8", [x, top + 0.13, z]),
        );
        break;
      }
    }
  }
  return parts.length ? merge(parts) : null;
}

/** 季節の かざり・みんなの 台・自分の 机の 物（1つの 形に まとめて、1回で 描く）。 */
export function OfficeDayProps({
  decor,
  sweets,
  desk,
  myDeskX,
}: {
  decor: OfficeDecor | null;
  sweets: OfficeSweets | null;
  desk: DeskItem[];
  myDeskX: number;
}) {
  const low = useSettings((s) => s.quality) === "low";
  const deskKey = desk.join();
  const geo = useMemo(() => {
    const items = deskKey ? (deskKey.split(",") as DeskItem[]) : [];
    const mine = deskGeometry(items, low, myDeskX);
    return merge([
      tableGeometry(decor, sweets),
      ...(decor ? decorGeometry(decor) : []),
      ...(mine ? [mine] : []),
    ]);
  }, [decor, sweets, deskKey, low, myDeskX]);
  useEffect(() => () => geo.dispose(), [geo]);
  const card = t("s2.omiyage");
  return (
    <>
      <mesh geometry={geo} material={FLAT} raycast={() => null} />
      {sweets && (
        <CanvasPanel
          width={0.44}
          height={0.15}
          ppm={700}
          position={[TABLE[0] - 0.24, TABLE_H + 0.09, TABLE[2] - 0.17]}
          rotation={[-0.2, Math.PI, 0]}
          fontText={card}
          draw={(ctx, w, h) => {
            ctx.fillStyle = "#fffaf0";
            ctx.fillRect(0, 0, w, h);
            ctx.strokeStyle = "#e58aa0";
            ctx.lineWidth = h * 0.05;
            ctx.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h * 0.9);
            drawRuby(ctx, card, w / 2, h * 0.6, {
              size: h * 0.25,
              color: "#3b2c23",
              align: "center",
            });
          }}
        />
      )}
    </>
  );
}

// ── 社員の いる 所 ───────────────────────────────

interface Mate {
  look: number;
  pos: V3;
  yaw: number;
  motion: ChibiMotion;
  holding?: ChibiHolding;
}

/** いす（おくの 列）の まん中の z。 */
const SEAT_Z = -1.25;
const seated = (x: number, look: number): Mate => ({
  look,
  pos: [x, 0, SEAT_Z],
  yaw: 0,
  motion: "sitting",
});

/**
 * 社員の 組（多くても 3人と、歩く 1人。0 は 前から ある 形）。
 * 立って いる 人は、かべ・窓の そば（押せる 物へ 歩く 道の 外）に 置く。
 */
export const CREW: { mates: Mate[]; stroll: boolean }[] = [
  { mates: [seated(-4.2, 4), seated(0.2, 7)], stroll: true },
  // カンバンの 前で 2人が 話して いる
  {
    mates: [
      seated(1.8, 7),
      { look: 4, pos: [-3.25, 0, -3.95], yaw: Math.PI - 0.5, motion: "point" },
      { look: 13, pos: [-1.5, 0, -3.8], yaw: -2.2, motion: "talking" },
    ],
    stroll: false,
  },
  // お茶の コーナーで 休む 人・窓の 外を 見る 人
  {
    mates: [
      seated(0.2, 4),
      { look: 5, pos: [1.25, 0, -3.65], yaw: 0.5, motion: "idle", holding: "coffee" },
      { look: 7, pos: [-6.1, 0, -1.2], yaw: -Math.PI / 2 + 0.3, motion: "idle", holding: "coffee" },
    ],
    stroll: true,
  },
  // みんな 席で 仕事・ソファの 前で 電話
  {
    mates: [
      seated(-4.2, 13),
      seated(-2.6, 4),
      { look: 5, pos: [-3.5, 0, 3.75], yaw: 2.5, motion: "calling", holding: "phone" },
    ],
    stroll: false,
  },
];

export function OfficeCrew({ crew }: { crew: number }) {
  return (
    <Suspense fallback={null}>
      {CREW[crew]!.mates.map((m) => (
        <group key={`${m.pos.join()}`} position={m.pos} rotation={[0, m.yaw, 0]}>
          {m.motion !== "sitting" && (
            <ContactShadow position={[0, 0]} size={[0.82, 0.54]} opacity={0.52} />
          )}
          <Chibi
            detail="far"
            config={{ ...npcLook(m.look, "suit"), bag: false }}
            motion={m.motion}
            holding={m.holding}
            phase={m.look * 0.2}
          />
        </group>
      ))}
    </Suspense>
  );
}

/** はじめに 立つ 所（エレベーターを 出た 手前の 通路の 中。向きだけで 見える 物が 変わる）。 */
export const START_AT: { pos: V3; yaw: number }[] = [
  // 窓の 方（前から ある 形）
  { pos: [3.2, 0, 2.1], yaw: -Math.PI / 2 },
  // 少し ななめ: 机の 島と カンバン
  { pos: [3.4, 0, 2.3], yaw: -Math.PI / 2 - 0.3 },
  // もっと おくの かべの 方: カンバン・CI の 画面・お茶の コーナー
  { pos: [2.7, 0, 1.95], yaw: -Math.PI / 2 - 0.6 },
];
