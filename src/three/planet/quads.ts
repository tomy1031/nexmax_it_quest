import * as THREE from "three";

const BASE = import.meta.env.BASE_URL;

/** 地球儀の 看板の 板（docs/design/14_地球儀の配置.md §6）。同じ 画像を 貼る 板は 1つの 形に まとめて 1回で 描く。 */

/** 看板の 板 1枚（m: 板の 置き場所。大きさは m の 拡大で 決める。uv: 画像の どの 部分を 貼るか [左, 下, 右, 上]）。 */
export type Quad = { m: THREE.Matrix4; uv?: [number, number, number, number] };

/** 看板の 板を 1つの 形に まとめる（同じ 画像を 貼る 板は 1回で 描く）。 */
export function buildQuads(quads: readonly Quad[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nrm: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const v = new THREE.Vector3();
  const nm = new THREE.Matrix3();
  const n = new THREE.Vector3();
  const c = new THREE.Vector3();
  const north = new THREE.Vector3();
  quads.forEach((q, i) => {
    nm.getNormalMatrix(q.m);
    n.set(0, 0, 1).applyMatrix3(nm).normalize();
    // 南半球の 北向きの 板は、カメラ（いつも 北より）から 見ると 上下が 逆に なる。絵だけ 180° 回して 読めるように する
    c.setFromMatrixPosition(q.m);
    const up = c.clone().normalize();
    north.set(0, 1, 0).addScaledVector(up, -up.y);
    const turn = c.y < 0 && n.dot(north) > 0;
    const [a0, b0, a1, b1] = q.uv ?? [0, 0, 1, 1];
    const [u0, v0, u1, v1] = turn ? [a1, b1, a0, b0] : [a0, b0, a1, b1];
    const corners: [number, number, number, number][] = [
      [-0.5, -0.5, u0, v0],
      [0.5, -0.5, u1, v0],
      [0.5, 0.5, u1, v1],
      [-0.5, 0.5, u0, v1],
    ];
    for (const [x, y, cu, cv] of corners) {
      v.set(x, y, 0).applyMatrix4(q.m);
      pos.push(v.x, v.y, v.z);
      nrm.push(n.x, n.y, n.z);
      uv.push(cu, cv);
    }
    const b = i * 4;
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const texCache = new Map<string, THREE.Texture>();

/** public/img/globe/ の 看板の 画像を 1回だけ 読む（Suspense を 使わない。読めるまでは 白い 板）。 */
export function loadSignTexture(file: string): THREE.Texture {
  const hit = texCache.get(file);
  if (hit) return hit;
  const t = new THREE.TextureLoader().load(`${BASE}img/globe/${file}`);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(file, t);
  return t;
}

/** 板の 置き場所（base の 上で、x,y,z へ 動かし、横 w × たて h。tilt は うしろへ 寝かせる 角度）。 */
export function quadAt(
  base: THREE.Matrix4,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  opts: { tilt?: number; yaw?: number } = {},
): THREE.Matrix4 {
  const m = base.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z));
  if (opts.yaw) m.multiply(new THREE.Matrix4().makeRotationY(opts.yaw));
  if (opts.tilt) m.multiply(new THREE.Matrix4().makeRotationX(-opts.tilt));
  return m.multiply(new THREE.Matrix4().makeScale(w, h, 1));
}
