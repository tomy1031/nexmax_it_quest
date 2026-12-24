import { Suspense, useEffect, useMemo } from "react";
import { useTexture } from "@react-three/drei";
import * as THREE from "three";
import { box, merge, paint } from "./kit";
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

// 木目と光は場面ごとに一度だけ焼き込む。長さの単位はワールドと同じ m。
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

function parquet(c: Paper, room: Room, low: boolean, evening: boolean, sunny: boolean) {
  const rand = seed();
  const [width, depth] = sizes[room];
  const colors = evening
    ? ["#a77458", "#c38b65", "#b67e5f", "#aa7b61"]
    : ["#d3a276", "#e1b687", "#d6ac85", "#dbb389", "#eac298"];
  const unit = 0.186;
  c.save();
  c.rotate(Math.PI / 4);
  c.scale(unit, unit);
  const extent = Math.ceil(Math.hypot(width, depth) / unit / 2);
  for (let k = -extent - 5; k <= extent; k++) {
    for (let left = -extent + ((extent - k) % 10) - 10; left < extent; left += 10) {
      for (const turn of [false, true]) {
        c.save();
        c.translate(left + (turn ? 6 : 0), k);
        if (turn) c.rotate(Math.PI / 2);
        c.fillStyle = colors[Math.floor(rand() * colors.length)]!;
        c.fillRect(0, 0, 5.04, 1.04);
        c.fillStyle = "#88573948";
        c.fillRect(0, 0, 5, 0.045);
        c.fillRect(0, 0, 0.04, 1);
        c.fillStyle = "#fff7c94a";
        c.fillRect(0, 0.052, 5, 0.045);
        if (!low)
          for (let j = 0; j < 6; j++) {
            c.fillStyle = rand() > 0.5 ? "#78452310" : "#fffdeb20";
            c.fillRect(rand() * 0.8, 0.1 + rand() * 0.82, 1 + rand() * 3.2, 0.022 + rand() * 0.026);
          }
        c.restore();
      }
    }
  }
  c.restore();
  // 外光が窓枠の所だけ欠けるようにし、机の脚や席の下には接地陰を残す。
  c.save();
  if (room === "lobby" || room === "neon") c.rotate(room === "neon" ? Math.PI / 2 : -Math.PI / 2);
  c.transform(1, -0.39, 0, 1, 0, 0);
  const sun = c.createLinearGradient(-width * 0.42, 0, width * 0.45, 0);
  sun.addColorStop(0, evening ? "#ffbe7040" : "#fff5cf85");
  sun.addColorStop(1, "#ffebbe00");
  c.fillStyle = sun;
  // くもり・雨の 日は 床に 日が 差さない
  if (sunny)
    for (let i = -2; i <= 3; i++) c.fillRect(-width * 0.41, 2.44 * i - 0.66, width * 0.88, 2.26);
  c.restore();
  c.save();
  c.scale(width / 2, depth / 2);
  const edge = c.createRadialGradient(0, 0, 0.42, 0, 0, 1.3);
  edge.addColorStop(0, "#43303400");
  edge.addColorStop(0.72, "#56302b1d");
  edge.addColorStop(1, "#4427305e");
  c.fillStyle = edge;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
  if (room === "lobby") {
    wash(c, -3.2, -0.08, 2.3, 0.64, "#ffbb58e0");
    wash(c, 4.5, -4.75, 3, 0.65, "#47252181");
  }
  if (room === "hall")
    for (const side of [-1, 1])
      for (let i = 1; i <= 4; i++)
        for (let row = 0; row < 5; row++) {
          wash(c, 0.8 * i * side, 1.25 * row - 2.75, 0.5, 0.51, "#39212a68");
        }
  if (room === "meeting" || room === "neon") {
    wash(c, width * 0.5, 0, 0.88, depth * 0.78, "#ffdb92d0");
    if (room === "meeting") wash(c, 0, -depth * 0.5, width * 0.8, 0.58, "#ffdb92dd");
  }
  if (room === "office") wash(c, 0.6, 4.68, 1.56, 0.94, "#683b21ac");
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

function paving(c: Paper) {
  const rand = seed();
  c.fillStyle = "#9a8f81";
  c.fillRect(-18, -12, 36, 24);
  const tones = ["#cec4b4", "#d9cfc0", "#ded5cb", "#d6cdc0"];
  for (let j = 0; j < 30; j++) {
    for (let i = -1; i < 23; i++) {
      const x = 1.8 * i - 18 + (j % 2) * 0.9,
        z = 0.8 * j - 11.8;
      c.fillStyle = tones[Math.floor(rand() * tones.length)]!;
      c.fillRect(x, z, 1.775, 0.775);
      c.fillStyle = "#fff9f1aa";
      c.fillRect(x, z, 1.77, 0.024);
    }
  }
  for (let i = 0; i < 27; i++) {
    c.fillStyle = i % 2 ? "#ddb799" : "#e5c1a9";
    c.fillRect(-1.8, -9.8 + 0.8 * i, 3.6, 0.778);
    c.fillStyle = "#b88a6f";
    c.fillRect(i % 2 ? -0.55 : 0.55, -9.8 + 0.8 * i, 0.024, 0.78);
  }
  for (const s of [-1, 1]) {
    c.fillStyle = "#537574";
    c.fillRect(1.86 * s, -9.8, 0.115 * s, 21.6);
    c.fillStyle = "#f2d79b";
    c.fillRect(2.01 * s, -9.8, 0.064 * s, 21.6);
    for (const x of [9, 15])
      for (const z of [-4.8, 2.2]) {
        wash(c, x * s, z, 3.1, 1.92, "#30273c84");
        for (let j = 0; j < 52; j++)
          wash(c, x * s + rand() * 3.8, z + rand() * 1.8 - 0.6, rand() * 0.64, 0.34, "#21422428");
      }
    for (const z of [-1.3, 5.7]) wash(c, 5.2 * s, z, 1.12, 1.59, "#30273ca1");
    wash(c, 6.2 * s, -10.6, 3.7, 1.1, "#30273c80");
  }
  // 水磨きの石の斑と、広場に落ちる葉影。
  for (let i = 0; i < 18000; i++) {
    c.fillStyle = i % 2 ? "#64493419" : "#fffde232";
    c.fillRect(rand() * 26 - 13, rand() * 21.6 - 10.8, rand() * 0.063, 0.028);
  }
  for (const side of [-1, 1])
    for (let i = 0; i < 160; i++) {
      const x = rand() * 5.2 + 2.6;
      wash(
        c,
        side * x,
        1.16 * x - 1.65 + rand() * 3.6,
        rand() * 0.73 + 0.09,
        rand() * 0.44 + 0.06,
        "#4136441c",
      );
    }
  wash(c, 2.7, 0.2, 0.95, 0.46, "#30273c89");
  wash(c, 0, -11.75, 8.6, 4.2, "#493748ad");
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
  const add = (pos: Vec, size: Vec, color: string) => parts.push(box(...size, color, { pos }));
  const oak = "#b97448",
    bronze = "#735146",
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
        i % 3 ? oak : "#cc8c60",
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
      add([x, 1.1, z], [0.019, 2.2, 0.027], dark);
      for (const s of [-1, 1])
        for (let j = 0; j < 7; j++) {
          add(
            [x + (s * (j + 0.5) * w) / 14, 1.1, z],
            [w / 14, 2.2, 0.018],
            ["#95999c", "#a3a5a7", "#b5b7b7", "#bdbebc", "#adb2b8", "#9fa7aa", "#959b9f"][j]!,
          );
        }
    }
  }
  if (room === "lobby") {
    flutes(-3.2, -0.151, 0.4, 2.78, 0.56);
    add([-3.2, 0.047, -0.411], [2.73, 0.094, 0.45], bronze);
    for (const x of [1.35, 3.08]) add([x, 1.1, -4.99], [0.53, 2.22, 0.137], "#c6b8ab");
    add([-3.2, 0.68, -0.126], [2.87, 0.047, 0.102], gold);
    add([-3.2, 0.102, -0.136], [2.78, 0.044, 0.069], led);
    add([-3.2, 0.417, -0.096], [1.99, 0.393, 0.043], gold);
    add([-3.2, 0.417, -0.068], [1.96, 0.372, 0.018], "#fffaf2");
    add([-3.2, 0.648, -0.124], [2.77, 0.018, 0.038], led);
    add([0.1, 1.67, -5.18], [1.01, 3.34, 0.04], dark);
    flutes(0.1, -5.12, 1.67, 0.97, 3.34);
    add([0.1, 0.1, -5.085], [0.98, 0.04, 0.016], led);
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
        add([x, 0.896, 0.045 * s], [3.1, 0.31, 0.012], evening ? "#52757a" : "#5a9797");
      }
      add([x, 1.063, 0], [3.12, 0.023, 0.116], gold);
      for (let i = -4; i <= 4; i++)
        add([x + i * 0.353, 3.221, 0], [0.148, 0.049, 9.76], i % 3 ? "#cd9870" : "#d6ae83");
    }
    for (const z of [-3.4, -1, 1.4, 3.8]) add([-6.879, 1.8, z], [0.022, 1.75, 0.052], gold);
  }
  // 窓辺の近景だけを軒・季節の木・深緑の層にして奥のビルや雲を残す。
  if (room === "office" || room === "meeting" || room === "hall") {
    const [x, span, y, center] =
      room === "office"
        ? [-7.023, 10, 0.91, -2.14]
        : room === "hall"
          ? [-5.03, 12, 0.91, -2.7]
          : [-4.1, 7, 0.85, -1.24];
    for (let i = 0; i < 4; i++) {
      const z = center,
        height = y + 0.22 + i * 0.186,
        width = 0.97 - i * 0.145;
      add([x, height, z], [0.014, 0.178, width], evening ? "#d5a489" : "#f8f4ec");
      add([x + 0.008, height + 0.078, z], [0.018, 0.048, width + 0.18], gold);
      add([x + 0.011, height + 0.118, z], [0.019, 0.06, width + 0.241], "#376e76");
      for (const s of [-1, 1]) {
        const roof = box(0.014, 0.04, width * 0.57, "#376e76", {
          pos: [x + 0.012, height + 0.18, z + s * width * 0.241],
          rot: [s * 0.257, 0, 0],
        });
        parts.push(roof);
        add(
          [x + 0.014, height, z + s * width * 0.26],
          [0.014, 0.057, 0.072],
          evening ? "#ffd590" : "#56798a",
        );
      }
    }
    const leaves = WINDOW_TREES[season][evening ? "evening" : "day"];
    const n = low ? 24 : 52;
    for (let i = 0; i < n; i++) {
      const base = paint(
        new THREE.IcosahedronGeometry(0.99),
        leaves[Math.floor(i / 4) % leaves.length]!,
      );
      parts.push(
        base
          .scale(0.006, 0.1 + rand() * 0.14, (span / n) * 0.98)
          .translate(x + 0.025, y + 0.05 + rand() * 0.07, span * ((i + 0.5) / n - 0.5)),
      );
    }
  }
  if (room === "hall") {
    for (const s of [-1, 1]) {
      add([3.2 + 0.607 * s, 1.68, 6.39], [0.041, 3.36, 0.224], oak);
      add([3.2 + 0.584 * s, 1.68, 6.38], [0.013, 3.36, 0.116], gold);
      add([3.2 + 0.571 * s, 1.68, 6.37], [0.012, 3.36, 0.027], led);
      add([s * 4.87, 0.129, 0.14], [0.052, 0.258, 12.28], bronze);
      add([s * 4.845, 0.22, 0.14], [0.024, 0.022, 12.26], gold);
      add([s * 3.26, 3.16, -5.93], [2.02, 0.042, 0.025], led);
    }
    // 入室時はカメラが壁の外にある。画面を横断する上枠は付けない。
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
    for (let i = -2; i <= 2; i++) add([1.5 * i, 1.5, -3.425], [0.036, 2.72, 0.039], dark);
    // 窓から下を見たとき、中央の大通り・川・遠くの山が隠れないよう外側だけに置く。
    for (const x of [-36, -28, -20, 20, 28, 36]) {
      const h = 22 + rand() * 6;
      add([x, -40 + h / 2, -38], [4.95, h, 4.2], x < 0 ? "#b6cddb" : "#b8c5d9");
      add([x, -39.47 + h, -38], [2.03, 1.16, 2.9], "#c1cdda");
      for (let j = 0; j < (low ? 3 : 11); j++)
        add([x, -40.5 + h - j * 1.17, -35.883], [4.16, 0.49, 0.048], "#dceaf2");
    }
  }
  if (room === "tower") {
    for (const s of [-1, 1]) {
      for (const z of [-3, 4])
        for (const x of [9, 15]) {
          const ring = paint(new THREE.CylinderGeometry(1.262, 1.262, 0.24, 16, 1, true), oak);
          parts.push(ring.translate(x * s, 0.248, z));
        }
      for (let i = 0; i < 5; i++) {
        const x = s * (2.04 + i * 2.08);
        add([x, 2.31, -9.882], [0.17, 4.62, 0.15], dark);
        add([x, 2.31, -9.791], [0.045, 4.61, 0.035], gold);
      }
      add([s * 1.272, 1.39, -9.84], [0.133, 2.77, 0.24], dark);
      add([s * 1.336, 1.39, -9.71], [0.03, 2.77, 0.022], led);
      add([s * 6.2, 0.31, -8.46], [5.07, 0.564, 0.12], bronze);
      add([s * 6.2, 0.585, -8.46], [5.09, 0.04, 0.143], gold);
      flutes(s * 6.2, -8.38, 0.31, 5, 0.48);
      for (let i = 0; i < (low ? 12 : 33); i++) {
        const x = 6.2 * s - 2.25 + rand() * 4.5;
        const plant = paint(
          new THREE.IcosahedronGeometry(1),
          ["#689256", "#487c67", "#96ac62", "#4e8a5b"][i % 4]!,
        );
        parts.push(
          plant
            .scale(0.306, 0.18 + rand() * 0.17, 0.292)
            .translate(x, 0.671 + rand() * 0.12, -8.875 + rand() * 0.197),
        );
      }
      for (let i = 0; i < 4; i++) {
        const x = s * (4.59 + 2 * i);
        add([x, 53, -9.68], [0.24, 96, 0.32], dark);
        add([x, 53, -9.49], [0.074, 96, 0.082], gold);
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
  sunny = true,
  rug = false,
}: {
  room: Room;
  low: boolean;
  evening: boolean;
  sunny?: boolean;
  rug?: boolean;
}) {
  const [w, d, cz] = sizes[room];
  const [width, depth, x, y, z] = rug
    ? rugs[room]!
    : ([w, d, 0, room === "tower" ? 0.037 : 0.001, cz] as const);
  const map = useMemo(() => {
    const canvas = document.createElement("canvas");
    const scale = Math.min((low ? 512 : 1280) / Math.max(width, depth), rug ? 180 : 112);
    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(depth * scale);
    const c = canvas.getContext("2d")!;
    c.translate(canvas.width / 2, canvas.height / 2);
    c.scale(canvas.width / width, canvas.height / depth);
    if (rug) textile(c, width, depth, room);
    else if (room === "tower") paving(c);
    else parquet(c, room, low, evening, sunny);
    const result = new THREE.CanvasTexture(canvas);
    result.anisotropy = low ? 1 : 4;
    result.colorSpace = THREE.SRGBColorSpace;
    return result;
  }, [width, depth, room, low, evening, sunny, rug]);
  useEffect(() => () => map.dispose(), [map]);
  return (
    <>
      <mesh position={[x, y, z]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <planeGeometry args={[width, depth]} />
        <meshBasicMaterial map={map} toneMapped={false} />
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

export function OfficeDesign({
  room,
  evening = false,
  sunny = true,
}: {
  room: Room;
  evening?: boolean;
  sunny?: boolean;
}) {
  const low = useSettings((s) => s.quality) === "low";
  const season = useSceneSeason();
  const g = useMemo(() => details(room, low, evening, season), [room, low, evening, season]);
  useEffect(() => () => g.dispose(), [g]);
  return (
    <>
      <Surface low={low} room={room} evening={evening} sunny={sunny} />
      {rugs[room] && <Surface low={low} room={room} evening={evening} rug />}
      <mesh geometry={g} raycast={() => null}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
      {room === "lobby" && (
        <Suspense fallback={null}>
          <Logo />
        </Suspense>
      )}
    </>
  );
}
