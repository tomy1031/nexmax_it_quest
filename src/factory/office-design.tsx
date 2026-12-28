import { Suspense, useEffect, useMemo } from "react";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { artTexture, ArtQuads, type ArtItem } from "./art";
import { FLAT, box, merge, paint, shade } from "./kit";
import { addSurface, floorMaterial, type SurfaceName } from "./surface-atlas";
import { useSceneSeason, type SceneSeason } from "@/lib/season";
import { useSettings } from "@/lib/store";
import { FloorShadow } from "@/three/FloorShadow";

type Room = "lobby" | "hall" | "office" | "meeting" | "neon" | "tower";
type Vec = [number, number, number];
type Paper = CanvasRenderingContext2D;
const sizes: Record<Room, [number, number, number]> = {
  lobby: [12, 10, 0],
  hall: [9.8, 12.3, 0.15],
  office: [14, 10, 0],
  meeting: [8, 7, 0],
  neon: [9, 7.3, 0.15],
  tower: [36, 23.6, 1.8],
};
const rugs: Partial<Record<Room, [number, number, number, number, number]>> = {
  lobby: [1.6, 8, 0, 0.017, 0.6],
  hall: [1.16, 3, 3.2, 0.002, 4.75],
  meeting: [3.4, 5.2, 0, 0.0137, -0.2],
  neon: [5.6, 4.4, 0, 0.012, -0.5],
};

// 床の絵は場面ごとに一度だけ描く。長さの単位はワールドと同じ m。
function seed() {
  let state = 15479;
  return () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
}
function wash(c: Paper, x: number, z: number, w: number, h: number, ink: string) {
  c.save();
  c.translate(x, z);
  c.scale(w, h);
  const g = c.createRadialGradient(0, 0, 0.05, 0, 0, 1);
  g.addColorStop(0, ink);
  g.addColorStop(1, "transparent");
  c.fillStyle = g;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}

/** 寄せ木の 1まい 分の 大きさ（m）。左右 上下に つながるので、くり返して はる。 */
const PARQUET_M = 0.125 * Math.SQRT2 * 20;

/** ヘリンボーンの 寄せ木（1枚 はば 12.5cm・長さ 62cm）。光と かげは room-light.tsx が 上から のせる。 */
function parquet(c: Paper, low: boolean, evening: boolean) {
  const colors = evening
    ? ["#c4966f", "#cda27b", "#c89b74", "#d0a680", "#bf906a"]
    : ["#e0bb92", "#e8c8a1", "#e3c099", "#ebcdaa", "#dcb58a"];
  const unit = 0.125;
  const half = PARQUET_M / 2;
  // 同じ 板（上下左右に くり返した 先）は 同じ 色に なる ように、場所から 数を 作る
  const seedAt = (x: number, z: number) => {
    const wrap = (v: number) =>
      Math.round((((v % PARQUET_M) + PARQUET_M) % PARQUET_M) * 90) % Math.round(PARQUET_M * 90);
    return (wrap(x) * 73856093) ^ (wrap(z) * 19349663);
  };
  c.save();
  c.rotate(Math.PI / 4);
  c.scale(unit, unit);
  const extent = Math.ceil((half * Math.SQRT2) / unit) + 6;
  for (let k = -extent; k <= extent; k++) {
    for (let left = -extent + ((((extent - k) % 10) + 10) % 10) - 10; left < extent; left += 10) {
      for (const turn of [false, true]) {
        // 板の まん中（回した あとの 場所）
        const [u, v] = turn ? [left + 5.5, k + 2.5] : [left + 2.5, k + 0.5];
        const [wx, wz] = [((u - v) * unit) / Math.SQRT2, ((u + v) * unit) / Math.SQRT2];
        if (Math.abs(wx) > half + 0.45 || Math.abs(wz) > half + 0.45) continue;
        let state = seedAt(wx, wz) >>> 0;
        const rand = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296;
        rand();
        c.save();
        c.translate(left + (turn ? 6 : 0), k);
        if (turn) c.rotate(Math.PI / 2);
        c.beginPath();
        c.rect(0, 0, 5, 1);
        c.clip();
        c.fillStyle = colors[Math.floor(rand() * colors.length)]!;
        c.fillRect(0, 0, 5, 1);
        // 木目（ゆるく 波うつ 細い 線）
        for (let j = 0; j < (low ? 5 : 11); j++) {
          const y = rand();
          const bend = (rand() - 0.5) * 0.22;
          c.strokeStyle = rand() > 0.42 ? "#8a57301f" : "#fff6de2e";
          c.lineWidth = 0.012 + rand() * 0.034;
          c.beginPath();
          c.moveTo(-0.1, y);
          c.bezierCurveTo(1.6, y + bend, 3.4, y - bend * 0.6, 5.1, y + bend * 0.4);
          c.stroke();
        }
        // 目地と、板の はしの 光
        c.fillStyle = "#7d4f322e";
        c.fillRect(0, 0, 5, 0.03);
        c.fillRect(0, 0, 0.03, 1);
        c.fillStyle = "#fff7df4a";
        c.fillRect(0.03, 0.03, 5, 0.03);
        c.restore();
      }
    }
  }
  c.restore();
}

function textile(c: Paper, w: number, d: number, room: Room) {
  const rand = seed(),
    runner = room === "lobby" || room === "hall";
  c.fillStyle = runner ? "#225462" : room === "neon" ? "#4c8882" : "#47636b";
  c.fillRect(-w / 2, -d / 2, w, d);
  for (let j = 0; j < d * 130; j++) {
    c.fillStyle = rand() < 0.5 ? "#11344b30" : "#dbf9e71c";
    c.fillRect(-w / 2, j / 130 - d / 2, w, 0.005);
  }
  // 水の都を意識した、流れの刺繍と二重の縁取り。
  c.lineWidth = 0.006;
  for (const side of [-1, 1]) {
    c.save();
    c.translate((side * w) / 2, -d / 2);
    c.scale(-side, 1);
    for (let j = 0; j < 10; j++) {
      c.strokeStyle = runner ? "#b2ebe638" : "#cffff93f";
      c.beginPath();
      for (let i = -1; i < d * 50 + 1; i++) {
        const v = i / 50;
        c.lineTo(0.228 + 0.02 * j + Math.sin(v * 2.7 + j * 0.29) * 0.115, v);
      }
      c.stroke();
    }
    c.restore();
  }
  for (const p of [0.05, 0.088]) {
    c.strokeStyle = p === 0.05 ? "#f3cd8d" : "#d0af69";
    c.lineWidth = p === 0.05 ? 0.019 : 0.008;
    c.strokeRect(-w / 2 + p, -d / 2 + p, w - 2 * p, d - 2 * p);
  }
  if (!runner) wash(c, 0, 0, w * 0.53, d * 0.52, "#13253568");
  else wash(c, 0, 0, w, d * 0.36, "#68cec030");
}

/** 本社の 前の 広場: 明るい みかげ石の 板と、入口へ まっすぐ のびる さくら色の 石の 道。 */
function paving(c: Paper) {
  const rand = seed();
  c.fillStyle = "#c3b6a8";
  c.fillRect(-18, -12, 36, 24);
  const tones = ["#efe5d7", "#f6ede1", "#e9ddcc", "#f1e7dc", "#ecdfd2"];
  for (let j = 0; j < 30; j++) {
    for (let i = -1; i < 23; i++) {
      const x = 1.8 * i - 18 + (j % 2) * 0.9;
      const z = 0.8 * j - 11.8;
      c.fillStyle = tones[Math.floor(rand() * tones.length)]!;
      c.fillRect(x, z, 1.778, 0.778);
      c.fillStyle = "#ffffffb0";
      c.fillRect(x, z, 1.77, 0.026);
      c.fillRect(x, z, 0.022, 0.77);
    }
  }
  // 広場を 4つに 分ける、こい 石の 細い 帯
  for (const z of [-7.8, -1.0, 5.8]) {
    c.fillStyle = "#cdbfb0";
    c.fillRect(-18, z, 36, 0.36);
    c.fillStyle = "#ffffff70";
    c.fillRect(-18, z, 36, 0.024);
  }
  // 道: 1まいずつ 色の ちがう 石と、まん中の ひし形の かざり
  for (let i = 0; i < 27; i++) {
    const z = -9.8 + 0.8 * i;
    c.fillStyle = ["#f2d3c0", "#f7dfcf", "#eecbb6"][i % 3]!;
    c.fillRect(-1.8, z, 3.6, 0.782);
    c.fillStyle = "#c99f8a70";
    c.fillRect(i % 2 ? -0.62 : 0.6, z, 0.02, 0.78);
    c.fillStyle = "#ffffff90";
    c.fillRect(-1.8, z, 3.6, 0.024);
    if (i % 3 === 1) {
      c.save();
      c.translate(0, z + 0.39);
      c.rotate(Math.PI / 4);
      c.fillStyle = "#5f9d98";
      c.fillRect(-0.2, -0.2, 0.4, 0.4);
      c.fillStyle = "#fbeccb";
      c.fillRect(-0.12, -0.12, 0.24, 0.24);
      c.restore();
    }
  }
  for (const s of [-1, 1]) {
    c.fillStyle = "#5a8f8c";
    c.fillRect(1.86 * s, -9.8, 0.13 * s, 21.6);
    c.fillStyle = "#f6dca2";
    c.fillRect(2.03 * s, -9.8, 0.07 * s, 21.6);
  }
  // みがいた 石の 斑
  for (let i = 0; i < 16000; i++) {
    c.fillStyle = i % 2 ? "#6449341a" : "#fffde245";
    c.fillRect(rand() * 36 - 18, rand() * 21.6 - 10.8, rand() * 0.06, 0.026);
  }
  // ベンチと 街灯の 足もと・ひさしの かげ（木の かげは 場面の RoomLight が のせる）
  for (const s of [-1, 1]) {
    for (const z of [-1.3, 5.7]) wash(c, 5.2 * s - 0.15, z - 0.1, 1.15, 0.95, "#4a3c7a70");
    wash(c, 6.2 * s, -10.7, 4.2, 1.5, "#4a3c7a58");
  }
  wash(c, 2.6, 0.15, 0.95, 0.5, "#4a3c7a66");
  wash(c, 0, -11.75, 7, 2.8, "#4a3c7a66");
}

/** エレベーターの 戸の 色（どの 場面も 同じ 銀色）。 */
export const LIFT_DOOR = "#cbd1d4";
/** 同じ 銀色に 見える、details() の 外の 色（details() は 色を 明るく して 焼くので、その分）。 */
export const LIFT_FACE = "#dcdfe1";

/** 光の 計算を しない 素材（頂点の 色＋面の 模様）。details() と、エレベーターの 戸が 使う。 */
export const PLAIN = (() => {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  m.onBeforeCompile = (shader, renderer) => {
    addSurface(shader, renderer, "vertex");
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      "#include <color_fragment>\n  diffuseColor.rgb *= surfK;",
    );
  };
  m.customProgramCacheKey = () => "office-plain";
  return m;
})();

/** 日の あたる 葉（少し 黄色く 明るい）。 */
const sunny = (color: string) => `#${new THREE.Color(color).lerp(SUN, 0.22).getHexString()}`;
const SUN = new THREE.Color("#fff2a8");

/** ふちが もこもこの 葉の かたまり（平たい 円の ふちを 波に する）。 */
function clump(r: number, n: number, phase: number): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(r, n);
  const p = g.getAttribute("position");
  for (let i = 1; i < p.count; i += 1) {
    const a = ((i - 1) / n) * Math.PI * 2;
    const k = 1 + 0.13 * Math.cos(a * 5 + phase) + 0.05 * Math.sin(a * 3 + phase);
    p.setXY(i, p.getX(i) * k, p.getY(i) * k);
  }
  return g;
}

/** かべの 内がわ だけの 面（外から 見ると すける。カメラが かべの 外に 出る 場面で、視界を ふさがない）。 */
export function innerWall(
  w: number,
  h: number,
  color: string,
  pos: Vec,
  yaw = Math.PI,
  surf: SurfaceName | null = null,
): THREE.BufferGeometry {
  return paint(new THREE.PlaneGeometry(w, h), color, surf)
    .rotateY(yaw)
    .translate(...pos);
}

/** 7階の 窓の 外の 町（左の かべの 窓の すぐ 外に はる 1まいの 絵。空は 場面が 出す）。 */
export function CityView({
  x,
  w,
  top,
  bottom,
  tone,
}: {
  x: number;
  /** はる はば（z の 向き）。 */
  w: number;
  /** 窓の 上・下の 高さ（見える 所だけ はる）。 */
  top: number;
  bottom: number;
  /** かける 色（夕方・雨の 日）。 */
  tone?: string;
}) {
  const items = useMemo<ArtItem[]>(() => {
    // 絵は 横 4：たて 1。地平線（上から 47%）を 目の 高さ 1.85m に
    const h = w / 4;
    const t = (1.85 + h * 0.47 - top) / h;
    const b = (1.85 + h * 0.47 - bottom) / h;
    return [
      {
        at: [x, (top + bottom) / 2, 0],
        size: [w, top - bottom],
        yaw: Math.PI / 2,
        crop: [0, Math.max(0, t), 1, Math.min(1, b)],
      },
    ];
  }, [x, w, top, bottom]);
  return <ArtQuads name="city-7f" items={items} cutout tone={tone} />;
}

/** かべの 絵（office-art の 4まいから cell を 選ぶ）。at は 絵の 面の 中心、yaw は 向き。動かない 一覧を わたす。 */
export type OfficePicture = { at: [number, number, number]; yaw: number; cell: number };
export function OfficePictures({ list }: { list: readonly OfficePicture[] }) {
  const items = useMemo<ArtItem[]>(() => list.map((p) => ({ ...p, size: [0.54, 0.72] })), [list]);
  const frames = useMemo(
    () =>
      merge(
        list.flatMap(({ at: [x, y, z], yaw }) =>
          (
            [
              [0.7, 0.88, "#b98350", 0.02],
              [0.64, 0.82, "#fffaf0", 0.012],
            ] as const
          ).map(([w, h, c, back]) =>
            box(w, h, 0.022, c)
              .rotateY(yaw)
              .translate(x - Math.sin(yaw) * back, y, z - Math.cos(yaw) * back),
          ),
        ),
      ),
    [list],
  );
  useEffect(() => () => frames.dispose(), [frames]);
  return (
    <>
      <mesh geometry={frames} material={FLAT} raycast={() => null} />
      <ArtQuads name="office-art" items={items} grid={[4, 1]} />
    </>
  );
}

/** 30階の 窓の 奥の 遠い 町と 山（上の はしは 空へ とけこむ。「かるい」では 出さない）。 */
export function HighriseView() {
  const low = useSettings((s) => s.quality) === "low";
  const mat = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({
      map: artTexture("horizon-highrise"),
      transparent: true,
      fog: false,
      depthWrite: false,
    });
    // 絵の クリーム色の 空を 朝の 青に、町と 山を すこし あざやかに する（絵は そのまま）
    m.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        float gray = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
        vec3 vivid = max(mix(vec3(gray), diffuseColor.rgb, 1.55), 0.0);
        vivid *= mix(vec3(0.74, 0.82, 0.84), vec3(1.0), smoothstep(0.12, 0.45, vMapUv.y));
        float up = smoothstep(0.4, 0.78, vMapUv.y);
        diffuseColor.rgb = vivid * mix(vec3(0.93, 1.0, 1.1), vec3(0.42, 0.82, 1.75), up);`,
      );
    };
    m.customProgramCacheKey = () => "highrise-view";
    return m;
  }, []);
  useEffect(() => () => mat.dispose(), [mat]);
  if (low) return null;
  return (
    <mesh position={[0, -2, -74]} material={mat} raycast={() => null}>
      <planeGeometry args={[180, 38]} />
    </mesh>
  );
}

/** 窓のすぐ外の木の色（季節ごと。昼は5色・夕方は4色）。 */
const WINDOW_TREES: Record<SceneSeason, { day: string[]; evening: string[] }> = {
  spring: {
    day: ["#7daca0", "#82b787", "#edb5be", "#f2c0b6", "#a7b579"],
    evening: ["#846a6b", "#bf8298", "#d0928f", "#70795a"],
  },
  hazakura: {
    day: ["#7daca0", "#82b787", "#a9cf74", "#f0c3c6", "#8cbd5e"],
    evening: ["#846a6b", "#8b9058", "#c78f92", "#70795a"],
  },
  fresh: {
    day: ["#7fb08a", "#8fcb5c", "#b3e07a", "#9fd36a", "#74b64c"],
    evening: ["#7c7a5e", "#9a9a58", "#b3a865", "#70795a"],
  },
  summer: {
    day: ["#5c9a78", "#5f9e4a", "#78b45c", "#6aa84f", "#4b8a3c"],
    evening: ["#64685a", "#6d7a4c", "#878a56", "#58664a"],
  },
  autumn: {
    day: ["#9a8f52", "#e8a22a", "#d9622b", "#f0c14a", "#b8512c"],
    evening: ["#8a5b45", "#c76f33", "#b94f2f", "#a98640"],
  },
  winter: {
    day: ["#8a9a92", "#a39a8c", "#b7a898", "#c9c4bc", "#7f9484"],
    evening: ["#7a6a6b", "#94807a", "#a68c80", "#6f7466"],
  },
};

// 真鍮の見切り・格子・間接照明はまとめて1ドロー。表示専用で当たり判定はない。
function details(room: Room, low: boolean, evening: boolean, season: SceneSeason) {
  const parts: THREE.BufferGeometry[] = [];
  const add = (pos: Vec, size: Vec, color: string, surf?: SurfaceName | null, round?: number) =>
    parts.push(box(...size, color, { pos, surf, round }));
  const oak = "#c98d5c",
    bronze = "#8a6248",
    dark = "#244451",
    gold = "#eab778",
    led = "#fff0ba";
  const rand = seed();
  function flutes(x: number, z: number, y: number, w: number, h: number, front = 1) {
    const n = Math.ceil(w / (low ? 0.18 : 0.096));
    add([x, y, z], [w, h, 0.018], bronze);
    for (let i = 0; i < n; i++) {
      add(
        [x - w / 2 + ((i + 0.5) * w) / n, y, z + 0.019 * front],
        [(w / n) * 0.75, h, 0.028],
        i % 3 ? oak : "#d69e6e",
        undefined,
        // 広場の 花だんの 格子は 遠くから 見るので、かどを 丸めない（三角形を へらす）
        room === "tower" ? 0 : undefined,
      );
    }
  }
  function vine(x: number, y: number, z: number) {
    add([x, y, z], [0.22, 0.16, 0.19], "#d2b897");
    for (let i = 0; i < (low ? 8 : 21); i++) {
      const leaf = paint(
        new THREE.IcosahedronGeometry(1),
        ["#538259", "#7daa56", "#86b974", "#477261"][i % 4]!,
      );
      const t = i * 2.4;
      parts.push(
        leaf
          .scale(0.084, 0.027, 0.054)
          .rotateZ(0.25 + rand() * 0.85)
          .rotateY(t)
          .translate(x + Math.cos(t) * 0.15, y + 0.19 - i * 0.022, z + Math.sin(t) * 0.1),
      );
    }
  }
  function lift(x: number, z: number, front: number, w: number) {
    for (const s of [-1, 1]) {
      add([x + s * (w / 2 + 0.045), 1.12, z], [0.09, 2.24, 0.095], dark);
      add([x + s * (w / 2 + 0.015), 1.1, z + 0.05 * front], [0.019, 2.19, 0.014], gold);
    }
    add([x, 2.24, z], [w + 0.18, 0.09, 0.11], dark);
    add([x, 2.192, z + 0.034 * front], [w, 0.016, 0.018], led);
    // 静止した扉のみ。操作する左の昇降機には敷居と枠以外は足さない。
    if (room === "office" || x === 4.4) {
      add([x, 1.1, z], [w, 2.2, 0.018], LIFT_DOOR, "metal");
      add([x, 1.1, z + 0.004 * front], [0.012, 2.2, 0.014], "#8a949c");
      // 下の けとばし板
      add([x, 0.11, z + 0.005 * front], [w - 0.04, 0.2, 0.012], shade(LIFT_DOOR, 0.9), "metal");
    }
  }
  if (room === "lobby") {
    flutes(-3.2, -0.151, 0.4, 2.78, 0.56);
    add([-3.2, 0.047, -0.411], [2.73, 0.094, 0.45], bronze);
    add([-3.2, 0.68, -0.126], [2.87, 0.047, 0.102], gold);
    add([-3.2, 0.102, -0.136], [2.78, 0.044, 0.069], led);
    add([-3.2, 0.417, -0.096], [1.99, 0.393, 0.043], gold);
    add([-3.2, 0.417, -0.068], [1.96, 0.372, 0.018], "#fffaf2");
    add([-3.2, 0.648, -0.124], [2.77, 0.018, 0.038], led);
    flutes(0.1, -4.885, 1.67, 0.97, 3.34);
    add([0.1, 0.1, -4.84], [0.98, 0.04, 0.016], led);
    for (const x of [2.2, 4.4]) lift(x, -4.812, 1, x === 2.2 ? 1.15 : 1.04);
    for (const s of [-1, 1]) {
      add([5.874 * s, 0.12, 0], [0.04, 0.24, 9.8], bronze);
      add([5.854 * s, 0.231, 0], [0.02, 0.022, 9.8], led);
      add([-3.2 + s * 1.724, 1.29, -2.44], [0.043, 2.58, 0.142], gold);
      add([-3.2 + s * 0.852, 1.29, -2.371], [0.027, 2.58, 0.021], led);
      add([-3.2 + s * 1.08, 0.39, -0.113], [0.022, 0.54, 0.016], gold);
    }
  }
  if (room === "office") {
    lift(3.2, 4.834, -1, 1.2);
    flutes(0.73, 4.894, 1.625, 2.26, 3.22, -1);
    add([0.93, 2.21, 4.736], [1.89, 0.061, 0.33], bronze);
    add([0.93, 2.17, 4.613], [1.84, 0.025, 0.038], led);
    for (const x of [0.32, 0.62, 1.42, 1.58]) vine(x, 2.31, 4.695);
    add([0.62, 0.025, 4.55], [1.54, 0.05, 0.42], bronze);
    for (const x of [-3.4, 1]) {
      for (const s of [-1, 1]) {
        add([x, 0.675, 0.793 * s], [3.13, 0.033, 0.021], oak);
        add([x + 1.59 * s, 0.679, 0], [0.022, 0.042, 1.56], oak);
        // 視線を遮らない、低い吸音フェルト。
        add([x, 0.896, 0.045 * s], [3.1, 0.31, 0.012], evening ? "#5f8a88" : "#7cbcb2");
      }
      add([x, 1.063, 0], [3.12, 0.023, 0.116], gold);
      for (let i = -4; i <= 4; i++)
        add([x + i * 0.353, 3.221, 0], [0.148, 0.049, 9.76], i % 3 ? "#cf9f74" : "#d9b288");
    }
    for (const z of [-3.4, -1, 1.4, 3.8]) add([-6.879, 1.8, z], [0.022, 1.75, 0.052], gold);
  }
  // 窓の すぐ 外の 木の こずえ（季節の 色）。丸い 葉の かたまりを 3つの 明るさで 重ねる。奥の 町は CityView の 絵
  if (room === "office" || room === "meeting" || room === "hall") {
    const [x, span, y] =
      room === "office" ? [-7.023, 10, 0.86] : room === "hall" ? [-5.03, 12, 0.84] : [-4.1, 7, 0.8];
    const leaves = WINDOW_TREES[season][evening ? "evening" : "day"];
    const n = low ? 14 : 26;
    const puff = (r: number, color: string, py: number, z: number, dx: number) =>
      parts.push(
        paint(clump(r, low ? 10 : 20, py * 40 + z * 9), color, "leaf")
          .rotateY(Math.PI / 2)
          .translate(x + dx, py, z),
      );
    for (let i = 0; i < n; i++) {
      const color = leaves[Math.floor(i / 3) % leaves.length]!;
      const r = 0.13 + rand() * 0.07;
      const z = span * ((i + 0.5) / n - 0.5) + (rand() - 0.5) * 0.12;
      const py = y + 0.02 + rand() * 0.1;
      puff(r, shade(color, 0.86), py, z, 0.004);
      puff(r * 0.74, color, py + r * 0.2, z + r * 0.12, 0.008);
      if (!low) puff(r * 0.42, sunny(color), py + r * 0.42, z + r * 0.22, 0.012);
    }
  }
  if (room === "hall") {
    for (const s of [-1, 1]) {
      add([s * 4.87, 0.129, 0.14], [0.052, 0.258, 12.28], bronze);
      add([s * 4.845, 0.22, 0.14], [0.024, 0.022, 12.26], gold);
      add([s * 3.26, 3.16, -5.93], [2.02, 0.042, 0.025], led);
    }
  }
  if (room === "meeting") {
    for (const z of [-3.1, -1.985, -0.85, 0.3, 1.44, 2.57])
      add([3.916, 1.75, z], [0.04, 1.13, 0.024], gold);
    add([3.918, 1.168, -0.27], [0.044, 0.043, 5.73], bronze);
    add([3.913, 0.102, 0], [0.06, 0.2, 7], bronze);
    add([3.895, 0.207, 0], [0.046, 0.02, 7], gold);
    add([0, 0.717, -3.437], [7.91, 0.018, 0.023], led);
    add([3.892, 0.198, 0], [0.026, 0.018, 7], led);
  }
  if (room === "neon") {
    for (const s of [-1, 1]) {
      add([4.42, 1.355, -0.5 + s * 1.514], [0.098, 1.98, 0.042], gold);
      add([4.42, 1.355 + 0.966 * s, -0.5], [0.1, 0.041, 3.03], gold);
      add([4.457, 0.055, -0.5 + s * 1.44], [0.053, 0.024, 2.87], led);
      for (let i = 0; i < (low ? 4 : 9); i++) {
        const z = -0.5 + s * (1.61 + i * (low ? 0.232 : 0.115));
        add([4.449, 1.41, z], [0.088, 2.82, low ? 0.14 : 0.075], i % 3 ? oak : "#cc8c60");
      }
    }
    add([0, 0.382, -3.15], [8.97, 0.052, 0.08], bronze);
    add([0, 0.419, -3.131], [8.97, 0.024, 0.042], gold);
    // 窓の わく（上の ブラインドの 下まで）
    for (let i = -2; i <= 2; i++) add([1.5 * i, 1.45, -3.425], [0.036, 2.02, 0.039], "#8b9ea6");
    // 窓から下を見たとき、中央の大通り・川・遠くの山が隠れないよう外側だけに置く。
    for (const x of [-36, -28, -20, 20, 28, 36]) {
      const h = 22 + rand() * 6;
      add([x, -40 + h / 2, -38], [4.95, h, 4.2], x < 0 ? "#efe4d4" : "#e4e8e6");
      add([x, -39.47 + h, -38], [2.03, 1.16, 2.9], "#d8d2c8");
      for (let j = 0; j < (low ? 3 : 11); j++)
        add([x, -40.5 + h - j * 1.17, -35.883], [4.16, 0.49, 0.048], "#a9cbda");
    }
  }
  if (room === "tower") {
    for (const s of [-1, 1]) {
      for (const z of [-3, 4])
        for (const x of [9, 15]) {
          const ring = paint(new THREE.CylinderGeometry(1.262, 1.262, 0.24, 16, 1, true), oak);
          parts.push(ring.translate(x * s, 0.248, z));
        }
      add([s * 1.272, 1.39, -9.84], [0.133, 2.77, 0.24], dark);
      add([s * 1.336, 1.39, -9.71], [0.03, 2.77, 0.022], led);
      add([s * 6.2, 0.31, -8.46], [5.07, 0.564, 0.12], bronze);
      add([s * 6.2, 0.585, -8.46], [5.09, 0.04, 0.143], gold);
      flutes(s * 6.2, -8.38, 0.31, 5, 0.48);
      for (let i = 0; i < (low ? 12 : 15); i++) {
        const x = 6.2 * s - 2.25 + ((i + rand()) / (low ? 12 : 15)) * 4.5;
        const plant = paint(
          new THREE.IcosahedronGeometry(1, low ? 0 : 1),
          ["#6fae58", "#549a62", "#94c46a", "#5fa35c"][i % 4]!,
        );
        parts.push(
          plant
            .scale(0.33, 0.24 + rand() * 0.12, 0.3)
            .translate(x, 0.671 + rand() * 0.12, -8.875 + rand() * 0.197),
        );
      }
    }
    add([0, 2.784, -9.84], [2.68, 0.13, 0.24], dark);
    add([0, 3.853, -8.7], [7.02, 0.044, 2.64], dark);
    for (let j = 0; j < 15; j++)
      add([0, 3.808, -9.884 + j * 0.166], [6.91, 0.065, 0.113], j % 5 === 0 ? led : oak);
    add([0, 3.818, -7.35], [7.09, 0.074, 0.102], dark);
    add([0, 3.895, -7.338], [7.09, 0.054, 0.069], gold);
  }
  const g = merge(parts);
  // 標準素材と異なる照明に左右されず、LED と金属は同じ明度を保つ。
  g.computeVertexNormals();
  const normals = g.getAttribute("normal"),
    colors = g.getAttribute("color"),
    color = new THREE.Color();
  for (let i = 0; i < colors.count; i++) {
    const f = 0.9 + 0.14 * normals.getY(i) - 0.13 * Math.abs(normals.getX(i));
    color.fromBufferAttribute(colors, i).convertLinearToSRGB().multiplyScalar(f);
    colors.setXYZ(i, color.r, color.g, color.b);
  }
  g.deleteAttribute("normal");
  return g;
}

function Surface({
  room,
  low,
  evening,
  rug = false,
}: {
  room: Room;
  low: boolean;
  evening: boolean;
  rug?: boolean;
}) {
  const [w, d, cz] = sizes[room];
  const [width, depth, x, y, z] = rug
    ? rugs[room]!
    : ([w, d, 0, room === "tower" ? 0.037 : 0.001, cz] as const);
  const map = useMemo(() => {
    const canvas = document.createElement("canvas");
    const tile = !rug && room !== "tower";
    const [w, d] = tile ? [PARQUET_M, PARQUET_M] : [width, depth];
    const scale = tile
      ? (low ? 512 : 1024) / PARQUET_M
      : Math.min((low ? 512 : 1280) / Math.max(w, d), rug ? 180 : 112);
    canvas.width = Math.ceil(w * scale);
    canvas.height = Math.ceil(d * scale);
    const c = canvas.getContext("2d")!;
    c.translate(canvas.width / 2, canvas.height / 2);
    c.scale(canvas.width / w, canvas.height / d);
    if (rug) textile(c, width, depth, room);
    else if (tile) parquet(c, low, evening);
    else paving(c);
    const result = new THREE.CanvasTexture(canvas);
    result.anisotropy = low ? 2 : 8;
    if (tile) {
      result.wrapS = result.wrapT = THREE.RepeatWrapping;
      result.repeat.set(width / PARQUET_M, depth / PARQUET_M);
    }
    result.colorSpace = THREE.SRGBColorSpace;
    return result;
  }, [width, depth, room, low, evening, rug]);
  const mat = useMemo(
    () => floorMaterial(map, null, rug ? null : room === "tower" ? "stone" : "wood"),
    [map, rug, room],
  );
  useEffect(
    () => () => {
      map.dispose();
      mat.dispose();
    },
    [map, mat],
  );
  return (
    <>
      <mesh
        position={[x, y, z]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={mat}
        raycast={() => null}
      >
        <planeGeometry args={[width, depth]} />
      </mesh>
      {!rug && <FloorShadow size={[width, depth]} position={[x, y + 0.006, z]} opacity={0.24} />}
    </>
  );
}

// 公式サイトのロゴ原本。描き直しや縦横の引き伸ばしをせず、そのままプレートに載せる。
// https://nextmake.site/wp-content/themes/nextmake-future-theme_20261210/assets/images/common/nextlogo.png
function Logo() {
  const map = useTexture(import.meta.env.BASE_URL + "img/office-design/nextlogo.png");
  return (
    <mesh position={[-3.2, 0.417, -0.054]} raycast={() => null}>
      <planeGeometry args={[1.76, (1.76 * 43) / 361]} />
      <meshBasicMaterial transparent map={map} toneMapped={false} />
    </mesh>
  );
}

export function OfficeDesign({ room, evening = false }: { room: Room; evening?: boolean }) {
  const low = useSettings((s) => s.quality) === "low";
  const season = useSceneSeason();
  const g = useMemo(() => details(room, low, evening, season), [room, low, evening, season]);
  useEffect(() => () => g.dispose(), [g]);
  return (
    <>
      <Surface low={low} room={room} evening={evening} />
      {rugs[room] && <Surface low={low} room={room} evening={evening} rug />}
      <mesh geometry={g} material={PLAIN} raycast={() => null} />
      {room === "lobby" && (
        <Suspense fallback={null}>
          <Logo />
        </Suspense>
      )}
    </>
  );
}
