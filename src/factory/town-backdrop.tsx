import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { box, cyl, FLAT, merge, paint, shade } from "@/factory/kit";
import { SkyDome } from "@/factory/props";
import { useSceneSeason, type SceneSeason } from "@/lib/season";

/**
 * 場面の まわりに 見える 日本の 町（空の 下の 何も ない 所を うめる。docs/design/28_画面の見た目の底上げ.md §3）。
 * 家（かわらの 屋根）・ビル（屋上の タンク）・電柱と 電線・木・遠くの 山を、1つの 形に まとめて 1回で 描く。
 * 遠い 物ほど 空の 色に 近づける（かすみ）ので、場面の 物より 目立たない。画質「軽い」でも 出す（絵を 読まない・約 1万 三角形）。
 * 見た目だけ。歩ける 範囲・当たり・押せる 物は 変えない。文字は 書かない（読む 物を ふやさない）。
 */

export type TownKind = "machi" | "city" | "sato";
export type TownLandmark = "tower" | "wheel" | "pagoda" | "castle";

export interface TownOpts {
  /** machi = 家が 多い・city = ビルが 多い・sato = 木と 山が 多い。 */
  kind?: TownKind;
  /** 町の まん中。 */
  center?: [number, number];
  /** 地面の 高さ。 */
  y?: number;
  /** いちばん 近い 建物までの 長さ（m）。 */
  near?: number;
  /** いちばん 遠い 建物までの 長さ（m）。 */
  far?: number;
  /** 建てない 向き（度。0 = +x、90 = +z。[始め, 終わり]）。 */
  open?: [number, number][];
  /** ビルの 高さの 倍率（主役の 建物が 高く 見える ように 低く する）。 */
  rise?: number;
  /** 地面の 色。false なら 地面を 敷かない（場面に 地面が ある とき）。 */
  ground?: string | false;
  /** かすみの 色（空の 下の 方の 色）。 */
  haze?: string;
  /** いちばん 近い 所から かかる かすみ（0〜1。部屋の 外など、主役で ない とき）。 */
  mist?: number;
  /** 夜（窓に 明かりが つく）。 */
  night?: boolean;
  /** 遠くに 1つだけ 見える、旅の 目じるし。 */
  landmark?: TownLandmark;
  /** 目じるしの 向き（度）。 */
  landmarkAt?: number;
  seed?: number;
}

type V3 = [number, number, number];

const WALLS = ["#fff4e0", "#f7e6cf", "#f3ded0", "#e7ecec", "#fdf0d8", "#ead9c4", "#e3ebe0"];
const ROOFS = ["#5f7f9e", "#56708c", "#7d8b99", "#a7644f", "#8a5a48", "#6a7f86"];
const TOWERS = ["#f3eee6", "#dfe7ee", "#ecdccb", "#d9e3e2", "#e9dfe0", "#cfdbe6"];
const LEAF: Record<SceneSeason, string[]> = {
  spring: ["#f9b9cf", "#fbcbdb", "#8cc56f", "#f4a8c3"],
  hazakura: ["#a5d07a", "#f6c3d2", "#8cc56f", "#bfdc8f"],
  fresh: ["#97cf6c", "#86c362", "#b3db85", "#74b55c"],
  summer: ["#6fb457", "#82c264", "#5aa35a", "#95cc6b"],
  autumn: ["#e58a45", "#d9654a", "#eeb04f", "#8fb05a"],
  winter: ["#7ea183", "#94b09a", "#a9bfae", "#6f9480"],
};
const CLOTH = ["#ffffff", "#9fd0ee", "#f7b7c0", "#ffe08a"];

/** いつも 同じ 町に なる 乱数。 */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T,>(list: readonly T[], r: number): T =>
  list[Math.floor(r * list.length) % list.length]!;

/** 三角の 屋根（棟は x の 向き。下の 面の まん中が 原点）。 */
function gable(w: number, h: number, d: number, color: string): THREE.BufferGeometry {
  const x = w / 2;
  const z = d / 2;
  const a: V3 = [-x, 0, z];
  const b: V3 = [x, 0, z];
  const c: V3 = [x, 0, -z];
  const e: V3 = [-x, 0, -z];
  const l: V3 = [-x * 0.94, h, 0];
  const r: V3 = [x * 0.94, h, 0];
  const tris = [a, b, r, a, r, l, c, e, l, c, l, r, b, c, r, e, a, l, a, c, b, a, e, c];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(tris.flat()), 3));
  return paint(g, color);
}

/** 窓などの うすい 面（+z を 向く）。 */
function pane(w: number, h: number, color: string, at: V3, yaw = 0): THREE.BufferGeometry {
  const g = paint(new THREE.PlaneGeometry(w, h), color);
  g.translate(...at);
  return yaw ? g.rotateY(yaw) : g;
}

interface Built {
  body: THREE.BufferGeometry[];
  lit: THREE.BufferGeometry[];
}

function house(r: () => number, night: boolean): Built {
  const w = 5 + r() * 2.4;
  const d = 4.6 + r() * 1.6;
  const h = r() < 0.7 ? 4.4 + r() * 0.8 : 2.7;
  const wall = pick(WALLS, r());
  const roof = pick(ROOFS, r());
  const body = [
    box(w, h, d, wall, { pos: [0, h / 2, 0] }),
    box(w + 0.06, 0.5, d + 0.06, shade(wall, 0.72), { pos: [0, 0.25, 0] }),
    gable(w + 1, 1.35 + r() * 0.5, d + 1.1, roof).translate(0, h, 0),
    box(w * 0.55, 0.12, 1.1, roof, { pos: [w * 0.12, 2.5, d / 2 + 0.45], rot: [0.22, 0, 0] }),
    // げんかん
    pane(0.95, 1.95, "#8a5f48", [w * 0.22, 0.98, d / 2 + 0.02]),
  ];
  const lit: THREE.BufferGeometry[] = [];
  const glass = night ? "#50628a" : "#a9d6ea";
  const win = (ww: number, hh: number, at: V3, yaw = 0) => {
    body.push(pane(ww + 0.18, hh + 0.18, "#ffffff", [at[0], at[1], at[2] - 0.01], yaw));
    (night && r() < 0.6 ? lit : body).push(
      pane(ww, hh, night ? (lit.length % 2 ? "#ffe2a6" : "#ffd488") : glass, at, yaw),
    );
  };
  win(1.5, 1.1, [-w * 0.24, 1.55, d / 2 + 0.03]);
  if (h > 4) {
    win(1.5, 1.05, [-w * 0.24, 3.55, d / 2 + 0.03]);
    win(1.2, 1.05, [w * 0.24, 3.55, d / 2 + 0.03]);
    // ベランダと せんたく物
    body.push(box(2, 0.62, 0.7, shade(wall, 0.9), { pos: [-w * 0.24, 2.95, d / 2 + 0.36] }));
    if (!night && r() < 0.6)
      for (let i = 0; i < 3; i += 1)
        body.push(
          pane(0.42, 0.62, pick(CLOTH, r()), [-w * 0.24 - 0.6 + i * 0.58, 3.6, d / 2 + 0.7]),
        );
  }
  win(1.1, 1.0, [0, 1.6, w / 2 + 0.03], Math.PI / 2);
  return { body, lit };
}

function tower(r: () => number, night: boolean, tall: boolean, rise: number): Built {
  const w = 7 + r() * 5;
  const d = 7 + r() * 4;
  const floors = Math.max(
    3,
    Math.round((tall ? 8 + Math.floor(r() * 9) : 4 + Math.floor(r() * 4)) * rise),
  );
  const fh = 2.7;
  const h = floors * fh + 0.8;
  const wall = pick(TOWERS, r());
  const glass = night ? "#4a5b86" : r() < 0.5 ? "#9fcbe2" : "#b4dbea";
  const body = [
    box(w, h, d, wall, { pos: [0, h / 2, 0] }),
    box(w + 0.3, 0.5, d + 0.3, shade(wall, 0.86), { pos: [0, h, 0] }),
    box(w * 0.32, 1.5, d * 0.36, shade(wall, 0.92), { pos: [w * 0.18, h + 0.9, -d * 0.1] }),
    // 屋上の 水の タンク
    cyl(0.85, 1.5, "#cfe0e6", { pos: [-w * 0.24, h + 1.1, 0] }, 10),
  ];
  const lit: THREE.BufferGeometry[] = [];
  const split = r() < 0.5 ? 1 : 3;
  for (let f = 0; f < floors; f += 1) {
    const y = 1.6 + f * fh;
    for (let k = 0; k < split; k += 1) {
      const pw = (w * 0.86) / split;
      const x = -w * 0.43 + pw * (k + 0.5);
      const on = night && r() < 0.5;
      (on ? lit : body).push(
        pane(
          pw * (split === 1 ? 1 : 0.8),
          1.35,
          on ? pick(["#ffe2a6", "#fff0cd", "#ffd488"], r()) : glass,
          [x, y, d / 2 + 0.03],
        ),
      );
    }
    body.push(pane(d * 0.8, 1.35, glass, [0, y, w / 2 + 0.03], Math.PI / 2));
    body.push(pane(d * 0.8, 1.35, glass, [0, y, w / 2 + 0.03], -Math.PI / 2));
  }
  return { body, lit };
}

function tree(r: () => number, season: SceneSeason): THREE.BufferGeometry[] {
  const s = 1.3 + r() * 1.1;
  const leaf = pick(LEAF[season], r());
  const crown = (k: number, at: V3, c: string) =>
    paint(new THREE.IcosahedronGeometry(s * k, 1), c).translate(...at);
  return [
    cyl(0.18 * s, 1.5 * s, "#8b6a55", { pos: [0, 0.75 * s, 0] }, 6),
    crown(1, [0, 2.1 * s, 0], leaf),
    crown(0.68, [0.72 * s, 1.75 * s, 0.2 * s], shade(leaf, 0.93)),
    crown(0.6, [-0.66 * s, 1.85 * s, -0.12 * s], shade(leaf, 1.05)),
  ];
}

/** 旅の 目じるし（遠くに 1つ）。 */
function landmark(kind: TownLandmark): THREE.BufferGeometry[] {
  const p: THREE.BufferGeometry[] = [];
  if (kind === "tower") {
    const cone = (r0: number, r1: number, h: number, y: number, c: string) =>
      p.push(paint(new THREE.CylinderGeometry(r1, r0, h, 4), c).translate(0, y + h / 2, 0));
    cone(5.2, 2.6, 13, 0, "#e8674f");
    cone(2.6, 1.7, 9, 13, "#ffffff");
    cone(1.7, 1.1, 9, 22, "#e8674f");
    cone(1.1, 0.5, 7, 31, "#ffffff");
    cone(0.35, 0.1, 8, 38, "#e8674f");
    p.push(cyl(3.5, 2.4, "#fff7ea", { pos: [0, 14.4, 0] }, 12));
    p.push(cyl(2.3, 1.6, "#fff7ea", { pos: [0, 31, 0] }, 12));
    return p;
  }
  if (kind === "wheel") {
    const R = 13;
    p.push(paint(new THREE.TorusGeometry(R, 0.35, 5, 36), "#f0868f").translate(0, R + 4, 0));
    p.push(paint(new THREE.TorusGeometry(R * 0.82, 0.18, 4, 36), "#ffffff").translate(0, R + 4, 0));
    const gondola = ["#f7a8b8", "#8fd0ee", "#ffe08a", "#a5d99b"];
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2;
      p.push(box(0.16, R * 2, 0.16, "#ffffff", { pos: [0, R + 4, 0], rot: [0, 0, a] }));
      p.push(
        box(1.7, 1.9, 1.7, gondola[i % 4]!, {
          pos: [Math.cos(a) * (R + 0.8), R + 4 + Math.sin(a) * (R + 0.8), 0],
        }),
      );
    }
    for (const s of [-1, 1])
      p.push(
        box(0.8, R + 7, 0.8, "#f4f7fa", { pos: [s * 4.4, (R + 4) / 2, 0], rot: [0, 0, s * 0.3] }),
      );
    return p;
  }
  // 五重の塔・お城（屋根を 重ねる）
  const castle = kind === "castle";
  const wall = castle ? "#fdf8ec" : "#b9573f";
  const roof = castle ? "#4f8f7f" : "#5b6b78";
  let y = 0;
  if (castle) {
    p.push(paint(new THREE.CylinderGeometry(9, 12, 7, 4, 1), "#a9a49a").rotateY(Math.PI / 4));
    p[0]!.translate(0, 3.5, 0);
    y = 7;
  }
  for (let i = 0; i < 5; i += 1) {
    const w = (castle ? 10.5 : 5.6) - i * (castle ? 1.7 : 0.55);
    const h = castle ? 2.9 : 2.5;
    p.push(box(w, h, w, wall, { pos: [0, y + h / 2, 0] }));
    p.push(
      paint(new THREE.CylinderGeometry(w * 0.42, w * 0.98, 1.5, 4, 1), roof)
        .rotateY(Math.PI / 4)
        .translate(0, y + h + 0.6, 0),
    );
    y += h + 1.2;
  }
  p.push(
    castle
      ? gable(4.6, 2, 4.4, roof).translate(0, y, 0)
      : cyl(0.16, 7, "#cc9954", { pos: [0, y + 3.2, 0] }, 6),
  );
  return p;
}

/** 頂点の 色を、遠さに 合わせて かすみの 色に 近づける。 */
function haze(
  geo: THREE.BufferGeometry,
  color: string,
  near: number,
  reach: number,
  max: number,
  from = 0,
): void {
  const pos = geo.getAttribute("position");
  const col = geo.getAttribute("color");
  // paint() と 同じ 変え方（どちらも 同じ 空間で まぜる）
  const h = new THREE.Color(color).convertSRGBToLinear();
  for (let i = 0; i < pos.count; i += 1) {
    const d = Math.hypot(pos.getX(i), pos.getZ(i));
    const k = from + THREE.MathUtils.clamp((d - near) / reach, 0, 1) * (max - from);
    col.setXYZ(
      i,
      THREE.MathUtils.lerp(col.getX(i), h.r, k),
      THREE.MathUtils.lerp(col.getY(i), h.g, k),
      THREE.MathUtils.lerp(col.getZ(i), h.b, k),
    );
  }
}

/** 山なみ（まるい かべに、上の 線だけ なみなみ）。 */
function hills(radius: number, height: number, color: string, seed: number): THREE.BufferGeometry {
  const n = 96;
  const pts: number[] = [];
  const top = (a: number) =>
    height *
    (0.62 +
      0.2 * Math.sin(a * 3 + seed) +
      0.12 * Math.sin(a * 7 + seed * 2.3) +
      0.06 * Math.sin(a * 17 + seed * 5.1));
  for (let i = 0; i < n; i += 1) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    const p = (a: number, y: number, k = 1): V3 => [
      Math.cos(a) * radius * k,
      y,
      Math.sin(a) * radius * k,
    ];
    // ふもとは 手前へ 出す（光が 当たって、山の 形に 見える）
    const b0 = p(a0, -2, 0.86);
    const b1 = p(a1, -2, 0.86);
    const t0 = p(a0, top(a0));
    const t1 = p(a1, top(a1));
    // まん中（自分の いる 所）から 見える 向き
    pts.push(...b0, ...b1, ...t1, ...b0, ...t1, ...t0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pts), 3));
  return paint(g, color);
}

const HILL: Record<SceneSeason, [string, string]> = {
  spring: ["#8fbf8b", "#a9cdc0"],
  hazakura: ["#8cc083", "#a5cdb9"],
  fresh: ["#86c07c", "#a0ccb4"],
  summer: ["#74b083", "#93c2b6"],
  autumn: ["#b7a36c", "#bfb9a0"],
  winter: ["#93ada8", "#b9cbd2"],
};

/** 町の 形を 作る（1つは 光の 当たる 物、1つは 夜の 窓の 明かり）。 */
export function buildTown(
  o: TownOpts,
  season: SceneSeason,
): {
  town: THREE.BufferGeometry;
  lights: THREE.BufferGeometry | null;
} {
  const { kind = "machi", near = 26, far = 74, open = [], night = false, seed = 7 } = o;
  const r = rng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const lights: THREE.BufferGeometry[] = [];
  const isOpen = (deg: number, pad: number) =>
    open.some(([a, b]) => {
      const d = (((deg - a) % 360) + 360) % 360;
      const span = (((b - a) % 360) + 360) % 360 || 360;
      return d <= span + pad || d >= 360 - pad;
    });
  const put = (
    list: THREE.BufferGeometry[],
    to: THREE.BufferGeometry[],
    deg: number,
    dist: number,
    turn: number,
  ) => {
    const a = THREE.MathUtils.degToRad(deg);
    const m = new THREE.Matrix4()
      .makeRotationY(turn)
      .setPosition(Math.cos(a) * dist, 0, Math.sin(a) * dist);
    for (const g of list) to.push(g.applyMatrix4(m));
  };
  // 正面（+z）を まん中へ 向ける 角度
  const inward = (deg: number) => -THREE.MathUtils.degToRad(deg) - Math.PI / 2;

  const rows = kind === "sato" ? 2 : 3;
  for (let row = 0; row < rows; row += 1) {
    const dist = near + ((far - near) * row) / Math.max(1, rows - 1) + 3;
    const stepM = kind === "sato" ? 15 : 9.4 + row * 2.2;
    const count = Math.max(6, Math.floor((Math.PI * 2 * dist) / stepM));
    for (let i = 0; i < count; i += 1) {
      const deg = ((i + 0.25 + r() * 0.5) / count) * 360;
      const at = dist + (r() - 0.5) * 3;
      if (isOpen(deg, THREE.MathUtils.radToDeg(5 / dist))) continue;
      const roll = r();
      if (kind === "sato" ? roll < (row === 0 ? 0.94 : 0.78) : roll < 0.14) {
        for (let k = 0; k < (kind === "sato" ? 3 : 2); k += 1)
          put(tree(r, season), parts, deg + ((k - 1) * 200) / dist, at + r() * 4 - 1, 0);
        continue;
      }
      const big = kind === "city" ? roll > 0.3 : row === 2 ? roll > 0.55 : row === 1 && roll > 0.86;
      const b = big ? tower(r, night, kind === "city" && row > 0, o.rise ?? 1) : house(r, night);
      const turn = inward(deg) + (r() - 0.5) * 0.3;
      put(b.body, parts, deg, at, turn);
      put(b.lit, lights, deg, at, turn);
      if (!big && r() < 0.4) put(tree(r, season), parts, deg + 260 / dist, at - 2.5, 0);
    }
  }
  // 電柱と 電線（日本の 町の 空に いつも ある）
  if (kind === "machi") {
    const n = 14;
    const pr = near - 1.2;
    for (let i = 0; i < n; i += 1) {
      const deg = (i / n) * 360 + 6;
      if (isOpen(deg, 4)) continue;
      put(
        [
          cyl(0.13, 8, "#a9a39c", { pos: [0, 4, 0] }, 6),
          box(1.7, 0.12, 0.12, "#8f8a86", { pos: [0, 7.3, 0] }),
          box(1.3, 0.12, 0.12, "#8f8a86", { pos: [0, 6.7, 0] }),
          cyl(0.24, 0.7, "#c9cdd0", { pos: [0.36, 5.9, 0] }, 8),
        ],
        parts,
        deg,
        pr,
        inward(deg),
      );
      const next = deg + 360 / n;
      if (isOpen(next, 4)) continue;
      const span = 2 * pr * Math.sin(Math.PI / n);
      const mid = pr * Math.cos(Math.PI / n);
      put(
        [-0.6, 0, 0.6].map((dz) => box(span, 0.035, 0.035, "#6f7078", { pos: [0, 7.36, dz] })),
        parts,
        deg + 180 / n,
        mid,
        inward(deg + 180 / n),
      );
    }
  }
  const hazeColor = o.haze ?? "#e6f4fb";
  let town = merge(parts);
  haze(town, hazeColor, near, far * 1.25, Math.max(0.6, o.mist ?? 0), o.mist ?? 0);
  const rest: THREE.BufferGeometry[] = [town];
  if (o.landmark) {
    const deg = o.landmarkAt ?? 300;
    const lm: THREE.BufferGeometry[] = [];
    put(landmark(o.landmark), lm, deg, far + 12, inward(deg));
    const g = merge(lm);
    haze(g, hazeColor, near, far * 1.6, 0.42);
    rest.push(g);
  }
  const [c0, c1] = HILL[season];
  const h0 = hills(far + 62, kind === "sato" ? 26 : 17, c0, seed);
  haze(h0, hazeColor, 0, 1, 0.42);
  const h1 = hills(far + 84, kind === "sato" ? 40 : 28, c1, seed + 3);
  haze(h1, hazeColor, 0, 1, 0.62);
  rest.push(h0, h1);
  if (o.ground !== false) {
    const g = paint(
      new THREE.CircleGeometry(far + 80, 40).rotateX(-Math.PI / 2),
      o.ground ?? "#dfe0cf",
    ).translate(0, -0.12, 0);
    haze(g, hazeColor, near, far * 1.2, 0.7, o.mist ?? 0);
    rest.push(g);
  }
  town = merge(rest);
  return { town, lights: lights.length ? merge(lights) : null };
}

/** 場面の まわりの 町。空（SkyDome）と いっしょに 置く。 */
export function TownBackdrop(o: TownOpts) {
  const season = useSceneSeason();
  const key = JSON.stringify(o);
  const { town, lights } = useMemo(
    () => buildTown(JSON.parse(key) as TownOpts, season),
    [key, season],
  );
  useEffect(
    () => () => {
      town.dispose();
      lights?.dispose();
    },
    [town, lights],
  );
  const [x, z] = o.center ?? [0, 0];
  return (
    <group position={[x, o.y ?? 0, z]} userData={{ noShadow: true }}>
      <mesh geometry={town} material={FLAT} raycast={() => null} />
      {lights && (
        <mesh geometry={lights} raycast={() => null}>
          <meshBasicMaterial vertexColors toneMapped={false} />
        </mesh>
      )}
    </group>
  );
}

/** 3階から 見おろす 近所（道・歩道・庭・木・車）。まん中は 自分の 部屋。 */
function buildYard(night: boolean, rain: boolean, season: SceneSeason): THREE.BufferGeometry {
  const c = (hex: string) => (night ? shade(hex, 0.62) : rain ? shade(hex, 0.9) : hex);
  const r = rng(77);
  const parts: THREE.BufferGeometry[] = [];
  // 道 2本（部屋の 右と 手前）と 歩道・白い 線
  const roadC = c("#9aa3b0");
  const walk = c("#ddd5c6");
  parts.push(
    box(6.6, 0.04, 90, walk, { pos: [13, 0, 0] }),
    box(4.6, 0.06, 90, roadC, { pos: [13, 0.02, 0] }),
  );
  parts.push(
    box(90, 0.04, 6.6, walk, { pos: [0, 0.005, 12] }),
    box(90, 0.06, 4.6, roadC, { pos: [0, 0.03, 12] }),
  );
  for (let i = -14; i <= 14; i += 1) {
    if (Math.abs(i * 3 - 12) > 3)
      parts.push(box(0.16, 0.02, 1.5, c("#f7f5ee"), { pos: [13, 0.07, i * 3] }));
    if (Math.abs(i * 3 - 13) > 3)
      parts.push(box(1.5, 0.02, 0.16, c("#f7f5ee"), { pos: [i * 3, 0.08, 12] }));
  }
  // 横断歩道（しましま）
  for (let k = 0; k < 6; k += 1)
    parts.push(box(0.42, 0.02, 2.2, c("#f7f5ee"), { pos: [11.1 + k * 0.76, 0.08, 7.9] }));
  // 庭と 植えこみと 木
  const leaf = LEAF[season];
  for (const [x, z, w, d] of [
    [4, 5.2, 9, 4.4],
    [-8, 4.6, 11, 5.4],
    [-11, -6, 9, 12],
    [6.4, -7.4, 5.6, 9],
    [21, 5.6, 7.4, 4.6],
    [21, 18.6, 7.4, 5],
    [2, 18.8, 15, 5],
    [-14, 18.8, 10, 5],
  ] as const) {
    parts.push(box(w, 0.1, d, c("#a9cf86"), { pos: [x, 0, z] }));
    for (let i = 0; i < 4; i += 1) {
      const tx = x + (r() - 0.5) * (w - 1.6);
      const tz = z + (r() - 0.5) * (d - 1.4);
      const s = 0.9 + r() * 0.8;
      parts.push(cyl(0.12, 1.4, c("#8a6552"), { pos: [tx, 0.7, tz] }, 6));
      parts.push(
        paint(new THREE.IcosahedronGeometry(s, 1), c(pick(leaf, r()))).translate(
          tx,
          1.4 + s * 0.7,
          tz,
        ),
      );
    }
  }
  // とまって いる 車
  for (const [x, z, turn, col] of [
    [14.1, -4, 0, "#e8755f"],
    [11.9, 2.6, 0, "#f7f5ee"],
    [-4.5, 13.1, 1, "#5fa8d3"],
    [5.2, 10.9, 1, "#f2c14e"],
  ] as const) {
    const l = turn ? 3.2 : 1.6;
    const w = turn ? 1.6 : 3.2;
    parts.push(box(l, 0.7, w, c(col), { pos: [x, 0.55, z] }));
    parts.push(
      box(l * (turn ? 0.55 : 0.88), 0.5, w * (turn ? 0.88 : 0.55), c("#cfe6f2"), {
        pos: [x, 1.1, z],
      }),
    );
  }
  const g = merge(parts);
  haze(g, night ? "#4f5f9a" : rain ? "#c3cdd6" : "#dff2fb", 0, 60, 0.6, 0.24);
  return g;
}

/**
 * 上から 見る 部屋（自分の 家・部屋さがし）の 外。3階くらいの 高さから、まわりの 屋根が 下に 見える。
 * 部屋より 目立たない ように、かすみを こく する。
 */
export function HomeOutside({ night = false, rain = false }: { night?: boolean; rain?: boolean }) {
  const hazeC = night ? "#4f5f9a" : rain ? "#c3cdd6" : "#dff2fb";
  const season = useSceneSeason();
  const yard = useMemo(() => buildYard(night, rain, season), [night, rain, season]);
  useEffect(() => () => yard.dispose(), [yard]);
  return (
    <>
      <mesh
        geometry={yard}
        material={FLAT}
        position={[0, -14.95, 0]}
        raycast={() => null}
        userData={{ noShadow: true }}
      />
      {night ? (
        <SkyDome top="#27336a" bottom="#5c6cab" />
      ) : rain ? (
        <SkyDome top="#a7b4c2" bottom="#e2e7ec" />
      ) : (
        <SkyDome />
      )}
      <TownBackdrop
        y={-15}
        near={24}
        far={70}
        haze={hazeC}
        mist={0.42}
        ground={night ? "#5f6a94" : "#cfd8c0"}
        night={night}
        seed={21}
      />
    </>
  );
}

/** 窓の 前の 通り（歩道・点字ブロック・道・街路樹・向かいの 植えこみ）。front は 店の 手前の かべの z。 */
function buildRoad(front: number, evening: boolean, season: SceneSeason): THREE.BufferGeometry {
  const k = evening ? 0.62 : 1;
  const c = (hex: string) => (evening ? shade(hex, k) : hex);
  const r = rng(front * 100 + 7);
  const z0 = front + 0.25;
  const parts = [
    box(64, 0.06, 4, c("#ded6c8"), { pos: [0, -0.05, z0 + 2] }),
    box(64, 0.02, 0.3, c("#f2c53d"), { pos: [0, -0.012, z0 + 1.5] }),
    box(64, 0.16, 0.18, c("#c3c0b8"), { pos: [0, -0.02, z0 + 4.05] }),
    box(64, 0.05, 5.6, c("#8d97a6"), { pos: [0, -0.07, z0 + 6.9] }),
    box(64, 0.1, 1.6, c("#ded6c8"), { pos: [0, -0.05, z0 + 10.4] }),
  ];
  for (let x = -30; x <= 30; x += 3)
    parts.push(box(1.5, 0.02, 0.14, c("#f6f5ee"), { pos: [x, -0.035, z0 + 6.9] }));
  const leaf = LEAF[season];
  for (let i = 0; i < 9; i += 1) {
    const x = -26 + i * 6.5;
    const z = z0 + 3.3;
    parts.push(cyl(0.11, 2.2, c("#8a6552"), { pos: [x, 1.1, z] }, 6));
    for (let j = 0; j < 4; j += 1)
      parts.push(
        paint(new THREE.IcosahedronGeometry(0.72 + r() * 0.3, 1), c(pick(leaf, r()))).translate(
          x + (r() - 0.5) * 1.3,
          2.6 + r() * 0.9,
          z + (r() - 0.5) * 1.1,
        ),
      );
    parts.push(
      box(4.2, 0.55, 0.6, c(i % 2 ? "#7fb765" : "#8cc56f"), { pos: [x, 0.27, z0 + 10.6] }),
    );
  }
  return merge(parts);
}

/**
 * 窓口の ある 店や 役所の 外。窓からも、かべの 横からも、同じ 通りと 町が 見える。
 * front を 書くと、手前の かべの 前に 歩道と 道を 置く（窓に 絵を はらない）。
 */
export function ShopOutside({
  front,
  evening = false,
  seed = 31,
}: {
  front?: number;
  evening?: boolean;
  seed?: number;
}) {
  const season = useSceneSeason();
  const road = useMemo(
    () => (front === undefined ? null : buildRoad(front, evening, season)),
    [front, evening, season],
  );
  useEffect(() => () => road?.dispose(), [road]);
  return (
    <>
      {evening ? <SkyDome top="#4a3f78" bottom="#f0a078" /> : <SkyDome />}
      {road && <mesh geometry={road} material={FLAT} raycast={() => null} />}
      <TownBackdrop
        kind="city"
        y={-0.12}
        near={20}
        far={62}
        rise={0.6}
        haze={evening ? "#a77a8c" : "#dff2fb"}
        mist={0.1}
        ground={evening ? "#8d7c8c" : "#d3d8c4"}
        night={evening}
        seed={seed}
      />
    </>
  );
}
