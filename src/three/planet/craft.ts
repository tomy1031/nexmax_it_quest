import * as T from "three";
import { latLonToVec3, PLANET_RADIUS as R } from "./planet-layout";
export type Point = [number, number, number];
export type Site = [number, number];
export const rad = Math.PI / 180;
export const earth = ([x, y]: Site, h = 0) => latLonToVec3(y, x, R + h);
export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
/**
 * ミニチュアの見付けを確保するための段丘。地面・水面・橋は球面に沿うが
 * 建物の基礎だけ斜面に半分埋め、下半球でも玄関が逆さにならないようにする。
 */
export function frame(site: Site, yaw = 0, lift = 0.05, tilt = 54) {
  const [lon] = site;
  return new T.Matrix4()
    .makeRotationY(lon * rad)
    .multiply(new T.Matrix4().makeRotationX((90 - tilt) * rad))
    .multiply(new T.Matrix4().makeRotationY(yaw * rad))
    .setPosition(earth(site, lift));
}
const colors = new Map<string, T.Color>();
const shade = new T.Color();
const v = new T.Vector3();
const white = new T.Color("#ffffff");
const moon = new T.Color(0.25, 0.34, 0.58);
/**
 * Static solid miniatures. Vertex colours bake local fill, sunlight, contact and
 * window glow once. All the geometry in a district shares a single draw call.
 */
export class Craft {
  m = new T.Matrix4();
  private vertices: number[] = [];
  private shades: number[] = [];
  private indices: number[] = [];
  night: boolean;
  low: boolean;
  constructor(night: boolean, low: boolean) {
    this.night = night;
    this.low = low;
  }
  at(site: Site, yaw = 0, lift = 0.05, tilt = 54, s = 1) {
    this.m = frame(site, yaw, lift, tilt).scale(new T.Vector3(s, s, s));
  }
  build() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.vertices, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.shades, 3));
    g.setIndex(this.indices);
    g.computeBoundingSphere();
    return g;
  }
  face(c: string, light: number, points: Point[], shadeBase = 1) {
    const start = this.vertices.length / 3;
    const lit = c[0] === "!";
    if (!colors.has(c)) colors.set(c, new T.Color(lit ? c.slice(1) : c));
    shade
      .copy(colors.get(c)!)
      .multiply(lit || !this.night ? white : moon)
      .multiplyScalar(light);
    for (let i = 0; i < points.length; i++) {
      const p = points[i]!;
      v.set(...p).applyMatrix4(this.m);
      this.vertices.push(v.x, v.y, v.z);
      const a = i < 2 ? shadeBase : 1;
      this.shades.push(shade.r * a, shade.g * a, shade.b * a);
      if (i > 1) this.indices.push(start, start + i - 1, start + i);
    }
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string,
    shadeBase = 0.84,
    bevel = 0,
  ) {
    this.frustum(x, y - h / 2, z, w, d, w, d, h, c, shadeBase, bevel);
  }
  frustum(
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    wt: number,
    dt: number,
    h: number,
    c: string,
    shadeBase = 0.78,
    bevel = 0,
    cap = true,
  ) {
    const ring = (a: number, b: number, l: number): Point[] => {
      const L = x - a / 2,
        R = x + a / 2,
        B = z - b / 2,
        F = z + b / 2;
      const r = Math.min(bevel, a * 0.45, b * 0.45);
      return r > 0
        ? [
            [L + r, l, F],
            [R - r, l, F],
            [R, l, F - r],
            [R, l, B + r],
            [R - r, l, B],
            [L + r, l, B],
            [L, l, B + r],
            [L, l, F - r],
          ]
        : [
            [L, l, F],
            [R, l, F],
            [R, l, B],
            [L, l, B],
          ];
    };
    const bottom = ring(w, d, y),
      top = ring(wt, dt, y + h);
    const f = [0.98, 0.74, 0.52, 0.54, 0.64, 0.76, 0.92, 1.09];
    const bright = wt < w ? 0.13 : 0;
    for (let i = 0; i < bottom.length; i++) {
      const j = (i + 1) % bottom.length;
      this.face(
        c,
        f[i * (bevel ? 1 : 2)]! + bright,
        [bottom[i]!, bottom[j]!, top[j]!, top[i]!],
        shadeBase,
      );
    }
    if (cap) this.face(c, 1.14, top);
    if (!this.low) this.face(c, 0.35, bottom);
  }
  // Raised mullions, window reveals or illuminated signs: front and end elevations.
  pane(x: number, y: number, z: number, w: number, h: number, c: string, side = 0, base = 1.12) {
    const u = w / 2,
      v = h / 2;
    const dx = side ? 0 : u,
      dz = side ? u : 0;
    this.face(
      c,
      side > 0 ? 0.68 : side < 0 ? 0.92 : 0.99,
      [
        [x - dx, y - v, z - dz],
        [x + dx, y - v, z + dz],
        [x + dx, y + v, z + dz],
        [x - dx, y + v, z - dz],
      ],
      base,
    );
  }
  beam(a: Point, b: Point, width: number, c: string) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b);
    const dir = end.clone().sub(start);
    const before = this.m;
    this.m = before
      .clone()
      .multiply(new T.Matrix4().makeTranslation(...start.clone().lerp(end, 0.5).toArray()))
      .multiply(
        new T.Matrix4().makeRotationFromQuaternion(
          new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.clone().normalize()),
        ),
      );
    // 細い 棒の 先の ふたは、軽い 画質では 描かない
    const long = dir.length() + width * 0.32;
    this.frustum(0, -long / 2, 0, width, width, width, width, long, c, 0.84, 0, !this.low);
    this.m = before;
  }
  drum(x: number, y: number, z: number, r: number, h: number, c: string, n = 12, rt = r) {
    if (this.low) n = Math.min(n, 8);
    const pts: Point[] = [];
    const p = (t: number, a: number, v: number): Point => [
      x + a * Math.sin(t),
      v,
      z + a * Math.cos(t),
    ];
    for (let i = 0; i < n; i++) {
      const t = (i * Math.PI * 2) / n,
        s = ((i + 1) * Math.PI * 2) / n;
      pts.push(p(t, rt, y + h));
      this.face(
        c,
        0.78 + 0.3 * Math.cos(t + 0.9),
        [p(t, r, y), p(s, r, y), p(s, rt, y + h), p(t, rt, y + h)],
        0.73,
      );
    }
    this.face(c, 1.16, pts);
  }
  /** 丸い 物（たこの 頭・提灯・木の 山）。sy で たてに つぶす。 */
  ball(x: number, y: number, z: number, r: number, c: string, sy = 1, n = this.low ? 6 : 10) {
    const rows = this.low ? 3 : 6;
    const p = (i: number, j: number): Point => {
      const a = (i / n) * Math.PI * 2,
        b = (j / rows) * Math.PI;
      return [
        x + r * Math.sin(b) * Math.sin(a),
        y + r * Math.cos(b) * sy,
        z + r * Math.sin(b) * Math.cos(a),
      ];
    };
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n) * Math.PI * 2,
          b = ((j + 0.5) / rows) * Math.PI;
        // 左上から 日が 当たる
        const light =
          0.8 + 0.28 * Math.cos(b) + 0.12 * Math.sin(b) * (Math.cos(a) - 0.6 * Math.sin(a));
        this.face(c, light, [p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), p(i, j)]);
      }
  }
}
