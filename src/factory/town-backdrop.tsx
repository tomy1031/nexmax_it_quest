import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { Panorama } from "@/factory/art";
import { box, cyl, FLAT, merge, paint, shade } from "@/factory/kit";
import { SkyDome } from "@/factory/props";
import { useSceneSeason, type SceneSeason } from "@/lib/season";

/**
 * 場面の まわりに 見える 日本の 町（空の 下の 何も ない 所を うめる。docs/design/28_画面の見た目の底上げ.md §3）。
 * 近くの 家（かわらの 屋根）・ビル（屋上の タンク）・電柱と 電線・木は 1つの 形に まとめて 1回で 描く。
 * いちばん 遠い 町と 山は、横長の 絵 1まい（tex/art/horizon-*.webp。昼の 町・夜の 町・里の 山）を まわりに はる。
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
  /** いちばん 遠い 絵に かける 色（あらしの 前など。書かなければ かすみの 色から 決める）。 */
  tone?: string;
}

type V3 = [number, number, number];

const WALLS = ["#fff4e0", "#f7e6cf", "#f3ded0", "#e7ecec", "#fdf0d8", "#ead9c4", "#e3ebe0"];
const ROOFS = ["#5f7f9e", "#56708c", "#7d8b99", "#a7644f", "#8a5a48", "#6a7f86"];
// 日かげの 面は 青く しずむ（kit.ts）ので、はじめから 明るい 色に する
const TOWERS = ["#fbf5ea", "#f1f3f0", "#f6e4cf", "#eaf1ea", "#f6e7e1", "#eef0f2"];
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
  return paint(g, color, "kawara");
}

/** 遠くの 箱（かどの 丸みは 見えないので、ふつうの 箱で 軽く する）。 */
const flat: typeof box = (w, h, d, color, o) => box(w, h, d, color, { ...o, round: 0 });

/** 窓などの うすい 面（+z を 向く）。 */
function pane(w: number, h: number, color: string, at: V3, yaw = 0): THREE.BufferGeometry {
  const g = paint(new THREE.PlaneGeometry(w, h), color);
  g.translate(...at);
  return yaw ? g.rotateY(yaw) : g;
}

/** 窓の ガラス（空が うつって 上ほど 明るい）。 */
function glassPane(w: number, h: number, color: string, at: V3, yaw = 0): THREE.BufferGeometry {
  const g = paint(new THREE.PlaneGeometry(w, h), color);
  const y = g.getAttribute("position");
  const c = g.getAttribute("color");
  for (let i = 0; i < y.count; i += 1) {
    const k = y.getY(i) > 0 ? 0.55 : 0;
    c.setXYZ(
      i,
      ...([c.getX(i), c.getY(i), c.getZ(i)].map((v) => v + (1 - v) * k) as [
        number,
        number,
        number,
      ]),
    );
  }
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
    flat(w, h, d, wall, { pos: [0, h / 2, 0], surf: "stucco" }),
    flat(w + 0.06, 0.5, d + 0.06, shade(wall, 0.72), { pos: [0, 0.25, 0] }),
    gable(w + 1, 1.35 + r() * 0.5, d + 1.1, roof).translate(0, h, 0),
    flat(w * 0.55, 0.12, 1.1, roof, { pos: [w * 0.12, 2.5, d / 2 + 0.45], rot: [0.22, 0, 0] }),
    // げんかん
    pane(0.95, 1.95, "#8a5f48", [w * 0.22, 0.98, d / 2 + 0.02]),
  ];
  const lit: THREE.BufferGeometry[] = [];
  const glass = night ? "#50628a" : "#a9d6ea";
  const win = (ww: number, hh: number, at: V3, yaw = 0) => {
    body.push(pane(ww + 0.18, hh + 0.18, "#ffffff", [at[0], at[1], at[2] - 0.01], yaw));
    const on = night && r() < 0.6;
    (on ? lit : body).push(
      (night ? pane : glassPane)(
        ww,
        hh,
        night ? (lit.length % 2 ? "#ffe2a6" : "#ffd488") : glass,
        at,
        yaw,
      ),
    );
    // まん中の さん
    body.push(pane(0.07, hh, "#ffffff", [at[0], at[1], at[2] + 0.02], yaw));
  };
  win(1.5, 1.1, [-w * 0.24, 1.55, d / 2 + 0.03]);
  if (h > 4) {
    win(1.5, 1.05, [-w * 0.24, 3.55, d / 2 + 0.03]);
    win(1.2, 1.05, [w * 0.24, 3.55, d / 2 + 0.03]);
    // ベランダと せんたく物
    body.push(flat(2, 0.62, 0.7, shade(wall, 0.9), { pos: [-w * 0.24, 2.95, d / 2 + 0.36] }));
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
    flat(w, h, d, wall, { pos: [0, h / 2, 0] }),
    flat(w + 0.3, 0.5, d + 0.3, shade(wall, 0.86), { pos: [0, h, 0] }),
    flat(w * 0.32, 1.5, d * 0.36, shade(wall, 0.92), { pos: [w * 0.18, h + 0.9, -d * 0.1] }),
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
        (night ? pane : glassPane)(
          pw * (split === 1 ? 1 : 0.8),
          1.35,
          on ? pick(["#ffe2a6", "#fff0cd", "#ffd488"], r()) : glass,
          [x, y, d / 2 + 0.03],
        ),
      );
    }
    for (const yaw of [Math.PI / 2, -Math.PI / 2])
      body.push((night ? pane : glassPane)(d * 0.8, 1.35, glass, [0, y, w / 2 + 0.03], yaw));
  }
  return { body, lit };
}

function tree(r: () => number, season: SceneSeason): THREE.BufferGeometry[] {
  const s = 1.3 + r() * 1.1;
  const leaf = pick(LEAF[season], r());
  const crown = (k: number, at: V3, c: string) =>
    paint(new THREE.IcosahedronGeometry(s * k, 1), c, "leaf").translate(...at);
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
      p.push(flat(0.16, R * 2, 0.16, "#ffffff", { pos: [0, R + 4, 0], rot: [0, 0, a] }));
      p.push(
        flat(1.7, 1.9, 1.7, gondola[i % 4]!, {
          pos: [Math.cos(a) * (R + 0.8), R + 4 + Math.sin(a) * (R + 0.8), 0],
        }),
      );
    }
    for (const s of [-1, 1])
      p.push(
        flat(0.8, R + 7, 0.8, "#f4f7fa", { pos: [s * 4.4, (R + 4) / 2, 0], rot: [0, 0, s * 0.3] }),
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
    p.push(flat(w, h, w, wall, { pos: [0, y + h / 2, 0] }));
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

  // 3列目からは 絵（TownBackdrop の Panorama）
  const rows = 2;
  for (let row = 0; row < rows; row += 1) {
    const dist = near + ((far - near) * row) / (kind === "sato" ? 1 : 2) + 3;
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
      const big = kind === "city" ? roll > 0.3 : kind === "machi" && row === 1 && roll > 0.72;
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
          flat(1.7, 0.12, 0.12, "#8f8a86", { pos: [0, 7.3, 0] }),
          flat(1.3, 0.12, 0.12, "#8f8a86", { pos: [0, 6.7, 0] }),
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
        [-0.6, 0, 0.6].map((dz) => flat(span, 0.035, 0.035, "#6f7078", { pos: [0, 7.36, dz] })),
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
  const far = o.far ?? 74;
  const sato = o.kind === "sato";
  // 絵の 色を、その 場面の 空の 色に 少し 寄せる（くもり・夕方・季節）
  const tone = useMemo(() => {
    const c = new THREE.Color("#ffffff");
    if (o.haze) c.lerp(new THREE.Color(o.haze), o.night ? 0.2 : 0.5);
    if (sato && season === "autumn") c.multiply(new THREE.Color("#ffeed4"));
    return `#${c.getHexString()}`;
  }, [o.haze, o.night, sato, season]);
  // 空と 雲（props.tsx の SkyDome）より 内がわに 置く
  const wide = Math.min(158, far + 46);
  const tall = ((Math.PI * 2 * wide) / 3 / 4) * (sato ? 1 : 0.55 + 0.45 * Math.min(1, o.rise ?? 1));
  return (
    <group position={[x, o.y ?? 0, z]} userData={{ noShadow: true }}>
      <mesh geometry={town} material={FLAT} raycast={() => null} />
      {lights && (
        <mesh geometry={lights} raycast={() => null}>
          <meshBasicMaterial vertexColors toneMapped={false} />
        </mesh>
      )}
      <Panorama
        name={o.night ? "horizon-night" : sato ? "horizon-satoyama" : "horizon-day"}
        radius={wide}
        height={tall}
        y={-0.09 * tall}
        repeat={3}
        tone={o.tone ?? tone}
      />
    </group>
  );
}

/** 窓口の ある 所の 外（空と 町だけ。手前に 道も 見せる 時は shop-street.tsx の ShopOutside）。 */
export function ShopOutside({ seed = 31 }: { seed?: number }) {
  return (
    <>
      <SkyDome />
      <TownBackdrop
        kind="city"
        y={-0.12}
        near={20}
        far={62}
        rise={0.6}
        haze="#dff2fb"
        mist={0.1}
        ground="#d3d8c4"
        seed={seed}
      />
    </>
  );
}
