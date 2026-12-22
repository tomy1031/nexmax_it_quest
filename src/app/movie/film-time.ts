import { useFrame } from "@react-three/fiber";
import { useState } from "react";
import * as THREE from "three";

/** 動画の 場面の 時間（秒）の 道具。どの 動きも「何秒目か」だけで 決まる ので、1コマずつ 撮っても ずれない。 */
export const clamp01 = (x: number) => THREE.MathUtils.clamp(x, 0, 1);
/** a 秒から b 秒まで で 0 → 1（なめらか）。 */
export const ramp = (t: number, a: number, b: number) => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};
/** ぽんっと 出る（少し 行きすぎて もどる）。 */
export const pop = (t: number, a: number, d = 0.45) => {
  const x = clamp01((t - a) / d);
  if (x <= 0) return 0;
  const s = 1.9;
  const y = x - 1;
  return 1 + (s + 1) * y * y * y + s * y * y;
};
export const mix = THREE.MathUtils.lerp;

/** 時間で 変わる 値を React の 状態に する（変わった ときだけ 描き直す）。 */
export function useAt<T extends string | number | boolean>(pick: (t: number) => T): T {
  const [v, setV] = useState<T>(() => pick(0));
  useFrame((s) => {
    const n = pick(s.clock.elapsedTime);
    if (n !== v) setV(n);
  });
  return v;
}

export type Key = {
  t: number;
  pos: [number, number, number];
  look: [number, number, number];
  fov?: number;
};

const a = new THREE.Vector3();
const b = new THREE.Vector3();
/** カメラの 道すじ（時間・位置・見る 所）。 */
export function FilmCamera({ keys }: { keys: Key[] }) {
  useFrame(({ camera, clock }) => {
    const t = clock.elapsedTime;
    let i = 0;
    while (i < keys.length - 2 && t > keys[i + 1]!.t) i += 1;
    const p = keys[i]!;
    const n = keys[Math.min(i + 1, keys.length - 1)]!;
    const k = p === n ? 0 : ramp(t, p.t, n.t);
    const cam = camera as THREE.PerspectiveCamera;
    cam.position.copy(a.set(...p.pos)).lerp(b.set(...n.pos), k);
    a.set(...p.look).lerp(b.set(...n.look), k);
    cam.fov = mix(p.fov ?? 40, n.fov ?? 40, k);
    cam.near = 0.02;
    cam.far = 400;
    cam.updateProjectionMatrix();
    cam.lookAt(a);
  });
  return null;
}
