import { MathUtils, Matrix4, Quaternion, Ray, Vector3, type BufferGeometry } from "three";
import {
  SKULL,
  HEAD_SIZE,
  atHeight,
  headToBody,
  onBody,
  reach,
  smoothNormals,
  type Torso,
} from "@/three/avatar/form";
import type { HairClear, HairPress } from "@/three/avatar/types";

/** 髪と ほかの 物の 当たり（ぼうし・かばん・フード・えり・かざり）。どの 髪型にも 同じ 式で かける。 */
const { smoothstep, lerp } = MathUtils;
const RAD = Math.PI / 180;

/** ぼうしの ふちの 高さ（前・横・後ろを なめらかに つなぐ）。 */
export function rimAt(press: HairPress, phi: number): number {
  const c = Math.cos(phi);
  const [front, side, back] = press.rim;
  return lerp(side, c > 0 ? front : back, c * c);
}
/** ぼうしの 下に なる 髪を、頭の 表から lift までに 平らに する。 */
export function pressHair(g: BufferGeometry, press: HairPress): BufferGeometry {
  const pos = g.getAttribute("position");
  const p = new Vector3();
  for (let i = 0; i < pos.count; i += 1) {
    p.fromBufferAttribute(pos, i);
    const phi = Math.atan2(p.x, p.z);
    const rim = rimAt(press, phi);
    const k = smoothstep(p.y, rim - 0.035, rim + 0.004);
    const r = p.length();
    if (!k || r < 1e-4) continue;
    const most = reach(SKULL, phi, Math.acos(MathUtils.clamp(p.y / r, -1, 1))) + press.lift;
    if (r > most) p.multiplyScalar(lerp(1, most / r, k));
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  return smoothNormals(g);
}

/** せなかの かばんの 下に 入れる 度合い（0〜1）。 */
function tuck(p: Vector3, y: number, clears: HairClear[]): number {
  let k = 0;
  for (const {
    y: [low, high],
    under,
  } of clears)
    if (under && p.z < 0)
      k = Math.max(
        k,
        smoothstep(y, low - 0.05, low) *
          (1 - smoothstep(y, high + 0.005, high + 0.09)) *
          (1 - smoothstep(Math.abs(p.x) * HEAD_SIZE, under, under + 0.05)) *
          smoothstep(-p.z, 0.03, 0.1),
      );
  return k;
}
/** 長い 髪を、体・服・かばんの 外へ 出す（めりこまない）。 */
export function clearHair(g: BufferGeometry, t: Torso, clears: HairClear[]): BufferGeometry {
  const pos = g.getAttribute("position");
  const p = new Vector3();
  let moved = false;
  for (let i = 0; i < pos.count; i += 1) {
    p.fromBufferAttribute(pos, i);
    const y = headToBody(p.y);
    // 体の 上の はしより 上は、首なので そのまま（かばんの 下へ 入る 髪だけ、頭の すぐ 下から 寄せはじめる）
    if (y > 0.64) {
      const k = y < 0.7 && tuck(p, y, clears);
      if (!k) continue;
      const near = Math.hypot(p.x, p.z);
      const s = onBody(t, Math.atan2(p.x, p.z), 0.6, 0.02);
      const to = lerp(near, Math.min(near, Math.hypot(s.x, s.z) / HEAD_SIZE), k);
      pos.setXYZ(i, (p.x * to) / near, p.y, (p.z * to) / near);
      moved = true;
      continue;
    }
    const a = Math.atan2(p.x, p.z);
    let out = 0.008 * smoothstep(-y, -0.64, -0.6);
    for (const c of clears) {
      if (c.back && Math.cos(a) > 0.25) continue;
      const k = smoothstep(y, c.y[0] - 0.05, c.y[0]) * (1 - smoothstep(y, c.y[1], c.y[1] + 0.05));
      out = Math.max(out, c.out * k);
    }
    const s = onBody(t, a, Math.max(0.27, y), out);
    let want = Math.hypot(s.x, s.z) / HEAD_SIZE;
    const have = Math.hypot(p.x, p.z);
    if (have < 1e-4) continue;
    if (have >= want) {
      // かばんの はばの 髪は、せなかへ 寄せて かばんの 下に 入れる（束の 前後の 順は 残す）
      const k = tuck(p, y, clears);
      if (!k) continue;
      want = lerp(have, want + (have - want) * 0.12, k);
    }
    pos.setXYZ(i, (p.x * want) / have, p.y, (p.z * want) / have);
    moved = true;
  }
  return moved ? smoothNormals(g) : g;
}

/** 髪の 表面の 所（角度は 度・高さは m）に、上が 髪の 上・前（z）が 外を 向く ように 置く 行列。 */
export function seatOnHair(
  hair: BufferGeometry,
  deg: number,
  y: number,
  lift: number,
  press?: HairPress,
): Matrix4 {
  const phi = deg * RAD;
  // ぼうしの 中に 入る 所なら、ふちの 下へ 出す
  const at = atHeight(SKULL, phi, press ? Math.min(y, rimAt(press, phi) - 0.03) : y);
  const dir = at.clone().normalize();
  const ray = new Ray(new Vector3(), dir);
  const pos = hair.getAttribute("position");
  const idx = hair.index!;
  const [a, b, c, hit] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  let r = at.length();
  for (let i = 0; i < idx.count; i += 3) {
    a.fromBufferAttribute(pos, idx.getX(i));
    b.fromBufferAttribute(pos, idx.getX(i + 1));
    c.fromBufferAttribute(pos, idx.getX(i + 2));
    if (ray.intersectTriangle(a, b, c, false, hit)) r = Math.max(r, hit.length());
  }
  const side = new Vector3(0, 1, 0).cross(dir).normalize();
  const up = dir.clone().cross(side);
  const m = new Matrix4().makeBasis(side, up, dir);
  return new Matrix4().compose(
    dir.multiplyScalar(r + lift),
    new Quaternion().setFromRotationMatrix(m),
    new Vector3(1, 1, 1),
  );
}
