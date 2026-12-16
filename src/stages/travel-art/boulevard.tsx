import * as THREE from "three";
import { paint } from "@/factory/kit";
import { currentSeason } from "@/lib/season";
import { Detail, Surface } from "./surfaces";
import { useCallback } from "react";
import { crown, flowers, shade, storeEaves } from "./garden";
import { b, bud, post, random, pool, terrazzo, type Parts, type PaintFloor } from "./drawing";

function frontage(p: Parts, x: number, z: number, w: number) {
  p.push(b(x, 1.45, z, w, 2.7, 0.08, "#644140"));
  const bays = Math.round(w / 0.9);
  for (let i = 0; i < bays; i++) {
    const u = x - w * 0.5 + ((i + 0.5) * w) / bays,
      width = w / bays - 0.075;
    p.push(
      b(u, 1.54, z + 0.06, width, 1.8, 0.04, i % 3 ? "#7ca3b0" : "#648e9c"),
      b(u, 2.13, z + 0.09, width, 0.54, 0.03, "#b7e0e3"),
      b(u, 0.81, z + 0.09, width, 0.31, 0.03, "#507481"),
      b(u, 1.75, z + 0.11, width, 0.04, 0.04, "#815943"),
      b(u, 0.44, z + 0.11, width, 0.35, 0.09, "#986e4d"),
    );
  }
  p.push(
    b(x, 0.2, z + 0.11, w, 0.26, 0.12, "#ad9b83"),
    b(x, 2.48, z + 0.11, w, 0.052, 0.12, "#ffc46c"),
  );
}

function street(low: boolean) {
  const p: Parts = [],
    rnd = random(712);
  for (const x of [10, 20]) crown(p, x, 3.12, 2.95, 1.02, low);
  for (const x of [-10, -2, 6, 14, 22]) crown(p, x, 3.57, 11.6, 1.15, low);
  // 玄関を塞がないよう両側に格子と花台。つるの長さを変えて窓に陰影をつける。
  for (const sign of [-1, 1]) {
    const x = sign * 3.65;
    p.push(
      b(x, 2.83, -0.12, 3.9, 0.26, 0.45, "#754631"),
      b(x, 2.65, -0.08, 3.96, 0.052, 0.45, "#f8ce84"),
    );
    for (let i = 0; i < (low ? 10 : 24); i++) {
      const cx = x + (rnd() - 0.5) * 3.9,
        h = rnd() * 0.72;
      for (let j = 0; j <= Math.floor(6 * h) + 1; j++)
        p.push(
          bud(
            cx + 0.04 * Math.sin(j * 1.5),
            3.05 - 0.121 * j + (rnd() - 0.5) * 0.098,
            0.092 + rnd() * 0.058,
            0.088 + 0.025 * rnd(),
            0.1 + 0.053 * rnd(),
            0.107,
            ["#4b7f51", "#76a553", "#99b664", "#44795b"][Math.floor(rnd() * 4)]!,
            i,
          ),
        );
    }
    for (let k = 0; k < 9; k++)
      p.push(
        b(
          sign * (1.74 + k * 0.105),
          1.34,
          -0.286,
          0.064,
          2.54,
          0.11,
          k % 3 ? "#965e46" : "#825439",
        ),
      );
    if (!low) flowers(p, sign * 2.2, 0.67, 0.1, low);
  }
  storeEaves(p, 7.32, -0.33, 2.58, "#bf5240");
  storeEaves(p, 11.77, -0.35, 2.93, "#387965");
  storeEaves(p, 22, 13.46, 3.2, "#386366", -1);
  for (const x of [14.9, 21.2]) if (!low) flowers(p, x, 0.41, 0, low);
  return p;
}

function sidewalk(ctx: CanvasRenderingContext2D, rain: boolean) {
  const rnd = random(198);
  terrazzo(ctx, 28, 3.5, rain ? "#aaaeb8" : "#e2cfb7", 0.64);
  // 建物際の石の縁と2列の差し色。点字ブロック・横断歩道は元の3Dモデルをそのまま見せる。
  for (const z of [0.13, 2.75]) {
    ctx.fillStyle = "#90766978";
    ctx.fillRect(-6, z, 34, 0.047);
    ctx.fillStyle = "#fff8e4bc";
    ctx.fillRect(-6, z + 0.055, 34, 0.022);
  }
  pool(ctx, 5, -0.2, 60, 1.21, "#4d3e5ccc");
  for (const x of [-2.2, 2.2, 7.1, 8.27, 14.9, 17.5, 21.2])
    pool(ctx, x, 0.17, 0.75, 0.61, "#523b45be");
  for (const x of [10, 20]) {
    shade(ctx, x - 0.58, 2.2, 2.81, true);
    pool(ctx, x, 2.95, 0.68, 0.6, "#3e333ac0");
  }
  for (const x of [-0.48, 5.2, 15.7, 23.7]) shade(ctx, x, 3.42, 2.55, true);
  if (!rain) return;
  // 雨の日の空や店先を映す薄い水膜。既存の雨の表現より下に置く。
  for (let i = 0; i < 17; i++) {
    const x = rnd() * 33 - 5,
      z = rnd() * 2.83,
      w = 0.18 + rnd() * 0.8,
      d = 0.14 + rnd() * 0.47;
    pool(ctx, x, z, w * 1.33, d * 1.55, "#d2e7ff81");
    ctx.beginPath();
    for (let j = 0; j < 24; j++) {
      const a = (j * Math.PI) / 12,
        r = 0.77 + 0.21 * Math.sin(3 * a + i) + 0.16 * rnd();
      ctx.lineTo(x + Math.cos(a) * w * r, z + Math.sin(a) * d * r);
    }
    ctx.closePath();
    ctx.fillStyle = i % 3 ? "#d4edff32" : "#8190a222";
    ctx.fill();
    ctx.lineWidth = 0.018;
    ctx.strokeStyle = "#e2eeff48";
    ctx.stroke();
    ctx.fillStyle = "#ffffffad";
    for (let k = 0; k < 4; k++)
      ctx.fillRect(x - 0.43 * w + rnd() * 0.7 * w, z + (rnd() - 0.5) * d, 0.024, 0.32 * d);
  }
  for (const x of [0, 6.8, 8.2, 14.5, 18.2, 21.4]) pool(ctx, x, 0.8, 0.7, 1.76, "#ffe1a3c4");
}
export function Boulevard({ rain }: { rain: boolean }) {
  const draw = useCallback<PaintFloor>((ctx) => sidewalk(ctx, rain), [rain]);
  return (
    <>
      <Detail make={street} />
      <Surface extent={[-5.8, -0.4, 27.68, 3.145]} y={0.088} draw={draw} />
    </>
  );
}

// 防災公園の木はどの歩行地点からも離れている。枝・花色・樹形を残し、小さな立体を重ねすぎない。
function districtTree(p: Parts, x: number, z: number, low: boolean, evergreen: boolean) {
  const season = currentSeason();
  const palette =
    evergreen || season === "summer"
      ? ["#366b64", "#56865e", "#76a966", "#b1c778"]
      : season === "spring"
        ? ["#ca6982", "#e991a5", "#ffbed1", "#fff2ee"]
        : season === "autumn"
          ? ["#b45039", "#d17642", "#ea9955", "#ffc869"]
          : ["#507664", "#749581", "#a3b594", "#d7e4d8"];
  const rnd = random(Math.round((x + 100) * 71 + (z + 100) * 135));
  const y = 3.67;
  p.push(post(x, y / 2, z, 0.162, y, "#744736", 6));
  for (let i = 0; i < (low ? 6 : 8); i++) {
    const a = i * 2.4,
      u = Math.sin(a),
      v = Math.cos(a),
      r = 0.55 + 0.69 * rnd();
    const dx = x + r * u,
      dz = z + r * v,
      dy = y + rnd() - 0.4,
      w = 0.645 + 0.39 * rnd();
    if (i < 4)
      p.push(
        post(0, 0, 0, 0.09, 2.08, "#674231", 5)
          .rotateZ(-0.64)
          .rotateY(a - Math.PI / 2)
          .translate(x + 0.62 * u, dy - 0.63, z + 0.62 * v),
      );
    p.push(bud(dx, dy, dz, w, 0.74 * w, 0.91 * w, palette[i % 2]!, a));
    p.push(
      paint(new THREE.OctahedronGeometry(1), palette[2]!)
        .rotateY(a)
        .rotateZ(0.25 * Math.sin(a))
        .scale(w * 0.9, w * 0.59, w * 0.8)
        .translate(dx + 0.21 * u * w, dy + 0.32 * w, dz + 0.2 * v * w),
    );
    if (!low && i % 2 === 0) {
      const d = 0.19 + 0.15 * rnd();
      p.push(
        paint(new THREE.OctahedronGeometry(1), palette[3]!)
          .rotateZ(0.45)
          .scale(d, d * 0.62, d)
          .rotateY(a)
          .translate(dx + 0.76 * u * w, dy + 0.42 * w, dz + 0.77 * v * w),
      );
    }
  }
  p.push(bud(x, y + 0.46, z, 0.98, 0.8, 0.98, palette[2]!));
}
// 遠景窓の奥行きは外壁と庇で出す。壁に埋まって目に見えない箱の面は作らない。
function distantGlass(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  color: string,
  rotation: number,
) {
  return paint(new THREE.PlaneGeometry(w, h), color).rotateY(rotation).translate(x, y, z);
}

function district(low: boolean) {
  const p: Parts = [],
    rnd = random(78);
  // 空で切れてしまう道路の奥を、商店街・街路樹・遠景のビルでつなぐ。
  p.push(b(21, -0.12, 3, 20, 0.136, 40, "#c6bfb5"), b(0, -0.25, 0, 82, 0.26, 62, "#beb79a"));
  for (let i = -5; i <= 5; i++) {
    const z = i * 4.88,
      floors = 2 + Math.floor(rnd() * 4),
      h = 2.92 * floors,
      x = 24 + rnd() * 3;
    p.push(
      b(x, h / 2, z, 5, h, 4.76, ["#c49a7a", "#bbc8c7", "#e8d5b5", "#f5e7cf"][Math.abs(i) % 4]!),
      b(x, h + 0.06, z, 5.27, 0.22, 4.91, "#776a63"),
      b(x + 0.8, h + 0.69, z + 0.32, 2.67, 1.2, 2, "#aab1b3"),
    );
    for (let f = 0; f < floors; f++) {
      p.push(b(x - 2.6, f * 2.92 + 2.6, z, 0.36, 0.15, 4.86, "#aa937c"));
      for (let j = -1; j < 2; j++)
        p.push(
          distantGlass(
            x - 2.592,
            f * 2.92 + 1.6,
            z + 1.38 * j,
            1.08,
            1.51,
            f === 0 ? "#fedc93" : j ? "#80afbf" : "#6494a3",
            -Math.PI / 2,
          ),
        );
    }
  }
  for (const x of [14.23, 19.28]) {
    p.push(
      b(x, 3.72, 14.31, 4.99, 7.45, 5.31, "#f3d7b8"),
      b(x, 7.46, 14.31, 5.09, 0.29, 5.58, "#564355"),
    );
    for (let j = -1; j <= 1; j++) {
      for (let f = 0; f < 3; f++)
        p.push(
          distantGlass(
            x + j * 1.44,
            1.39 + f * 2.25,
            11.535,
            1.17,
            1.54,
            f ? "#6e9ea4" : "#ffcb82",
            Math.PI,
          ),
        );
    }
    storeEaves(p, x, 11.54, 4.72, x < 18 ? "#ae4130" : "#32817c", -1);
  }
  for (const [x, z] of [
    [-3, 10],
    [2.8, 10.2],
    [9.6, 10.26],
    [15, 9.71],
    [14, -0.76],
    [13, -5.5],
    [8, -9.52],
    [4, -9.3],
  ] as const)
    districtTree(p, x, z, low, x < 0 || z < 0);
  // 会社の外壁。建物の表示や既存の入口に重ねない。
  frontage(p, -7.05, -2.94, 4.21);
  frontage(p, 0.17, -2.94, 3.91);
  p.push(
    b(-3.7, 2.88, -2.06, 12.61, 0.19, 0.121, "#805c42"),
    b(-3.7, 2.77, -2.13, 12.56, 0.045, 0.1, "#fdd688"),
  );
  for (let i = 0; i < 25; i++)
    p.push(b(-9.78 + i * 0.505, 2.76, -2.54, 0.081, 0.09, 0.87, "#916b50"));
  for (const x of [-9.2, -7.5, -5.1, -1.2, 1.24]) {
    p.push(post(x, 2.64, -2.54, 0.138, 0.12, "#ffd995"));
  }
  return p;
}
const plaza: PaintFloor = (ctx) => {
  terrazzo(ctx, 14, 3.2, "#dfd1c1", 0.83);
  pool(ctx, -3.7, -3, 10.32, 1.83, "#4935499a");
  pool(ctx, 4.5, 1.63, 1.93, 0.47, "#55466c99");
  for (const x of [2, 6.65, 10.6]) shade(ctx, x, 1.4, 2.13, true);
  ctx.clearRect(3.4, -3, 7.8, 3.9);
};
export function ParkStreet() {
  return (
    <>
      <Detail make={district} />
      <Surface draw={plaza} extent={[-12, -2.99, 13, 2.6]} y={0.003} />
    </>
  );
}
