import * as THREE from "three";
import { box, cyl, paint } from "@/factory/kit";

export type V = [number, number, number];
export type Parts = THREE.BufferGeometry[];

export function b(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  c: string,
  r?: V,
) {
  return box(w, h, d, c, { pos: [x, y, z], rot: r });
}
export function post(x: number, y: number, z: number, r: number, h: number, c: string, n = 8) {
  return cyl(r, h, c, { pos: [x, y, z] }, n);
}
export function bud(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  c: string,
  angle = 0,
) {
  return paint(new THREE.IcosahedronGeometry(1), c)
    .scale(w, h, d)
    .rotateY(angle)
    .translate(x, y, z);
}
export function random(seed: number) {
  let n = seed;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

type Ctx = CanvasRenderingContext2D;
export function pool(ctx: Ctx, x: number, z: number, w: number, d: number, color: string) {
  ctx.save();
  ctx.translate(x, z);
  ctx.scale(w, d);
  const bloom = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  bloom.addColorStop(0, color);
  bloom.addColorStop(1, color.slice(0, 7) + "00");
  ctx.fillStyle = bloom;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

export type PaintFloor = (ctx: Ctx) => void;

export function terrazzo(ctx: Ctx, w: number, d: number, c: string, step = 0.82) {
  const rnd = random(313);
  ctx.fillStyle = c;
  ctx.fillRect(-w, -d, w * 2, d * 2);
  if (step > 0) {
    ctx.lineWidth = 0.012;
    ctx.strokeStyle = "#70605b6a";
    for (let i = -Math.ceil(w / step); i < w / step; i++)
      for (let j = -Math.ceil(d / step); j < d / step; j++) {
        const x = i * step,
          z = j * step;
        ctx.fillStyle = rnd() < 0.48 ? "#f8ecdd27" : "#7d718b12";
        ctx.fillRect(x, z, step, step);
        ctx.strokeRect(x, z, step, step);
        ctx.fillStyle = "#fff8e8a8";
        ctx.fillRect(x + 0.012, z + 0.012, step - 0.024, 0.014);
      }
  }
  // 石目を繰り返す小さな粒。カメラが寄っても無地にならない。
  for (let i = 0; i < Math.min(26000, w * d * 380); i++) {
    ctx.fillStyle = rnd() < 0.5 ? "#ffffff4a" : "#60546520";
    ctx.fillRect(
      (rnd() - 0.5) * 2 * w,
      (rnd() - 0.5) * 2 * d,
      0.009 + 0.018 * rnd(),
      0.008 + 0.02 * rnd(),
    );
  }
}
