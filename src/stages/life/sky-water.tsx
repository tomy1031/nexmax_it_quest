import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { look } from "@/factory/look";
import { splashes, SPLASHES } from "@/stages/life/splash";
import type { V3 } from "@/three/layout";

/**
 * 川の 水（夏祭り・花見）。空の 3つの 色・むこう岸の かげと 明かり・花火が、さざ波に ゆれて うつる。
 * 昼は 日の きらきら（sparkle）。四角 1まい・1回で 描く。計算だけで 出すので、絵は 使わない。
 */

export interface SkyColors {
  top: string;
  mid: string;
  bottom: string;
}

export function SkyWater({
  size,
  position,
  sky,
  deep,
  city,
  lights = 0,
  sparkle = 0,
}: {
  size: readonly [number, number];
  position: V3;
  /** 空の 色（SkyDome に わたした 物と 同じ）。 */
  sky: SkyColors;
  /** 真上から 見た 水の 色。 */
  deep: string;
  /** むこう岸の 町の かげの 色。 */
  city: string;
  /** 町の 明かりの うつりこみ（0〜1）。 */
  lights?: number;
  /** 水の 上の 日の きらきら（0〜1。昼だけ）。 */
  sparkle?: number;
}) {
  const { top, mid, bottom } = sky;
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          ...splashes,
          lookTime: look.lookTime,
          top: { value: new THREE.Color(top) },
          mid: { value: new THREE.Color(mid) },
          low: { value: new THREE.Color(bottom) },
          deep: { value: new THREE.Color(deep) },
          city: { value: new THREE.Color(city) },
          lights: { value: lights },
          sparkle: { value: sparkle },
        },
        vertexShader: `
          varying vec3 vP;
          void main() {
            vec4 p = modelMatrix * vec4(position, 1.0);
            vP = p.xyz;
            gl_Position = projectionMatrix * viewMatrix * p;
          }`,
        fragmentShader: `
          uniform vec3 top, mid, low, deep, city;
          uniform float lights, sparkle, lookTime;
          uniform vec4 burstAt[${SPLASHES}];
          uniform vec4 burstC[${SPLASHES}];
          varying vec3 vP;
          float hash(float n) { return fract(sin(n * 91.345) * 47453.545); }
          void main() {
            vec3 ray = vP - cameraPosition;
            float far = length(ray);
            ray /= far;
            // さざ波（遠くは ならす）
            vec2 p = vP.xz;
            float t = lookTime;
            vec2 s = vec2(cos(p.x * 1.1 + p.y * 0.7 + t * 0.8), cos(p.y * 1.6 - p.x * 0.5 + t * 0.6));
            s += 0.6 * vec2(cos(p.x * 3.1 - p.y * 2.3 - t * 1.2), cos(p.y * 4.3 + p.x * 1.4 + t * 1.4));
            s += 0.45 * vec2(cos(p.x * 6.3 + p.y * 7.1 + t * 1.9), cos(p.y * 11.0 - p.x * 4.7 - t * 1.7));
            s *= 0.05 / (1.0 + far * 0.02);
            vec3 n = normalize(vec3(-s.x, 1.0, -s.y));
            vec3 r = reflect(ray, n);
            r.y = abs(r.y);
            float up = 1.0 - max(dot(-ray, n), 0.0);
            float f = 0.2 + 0.8 * up * up * up;
            // うつる 空
            vec3 c = mix(low, mid, smoothstep(0.0, 0.26, r.y));
            c = mix(c, top, smoothstep(0.12, 0.85, r.y));
            // 町の かげと、たてに のびる 明かり
            float line = r.x / max(-r.z, 0.2);
            c = mix(c, city, smoothstep(0.17, 0.05, r.y) * 0.75);
            float cell = floor(line * 46.0);
            float k = hash(cell);
            float reach = 0.06 + 0.3 * hash(cell + 7.0);
            float lamp = smoothstep(0.5, 0.08, abs(fract(line * 46.0) - 0.5)) * step(0.45, k);
            c += mix(vec3(1.0, 0.42, 0.12), vec3(1.0, 0.72, 0.38), hash(cell + 3.0)) * lamp
              * smoothstep(reach, 0.01, r.y) * lights * (0.34 + 4.0 * abs(s.y) + 0.22 * sin(p.y * 2.7 + k * 20.0 + t));
            c = mix(deep, c, f);
            // 花火
            for (int i = 0; i < ${SPLASHES}; i++) {
              float b = burstAt[i].w;
              if (b < 0.01) continue;
              vec3 q = burstAt[i].xyz - vP;
              vec3 d = q - r * max(dot(q, r), 0.0);
              float w = burstC[i].w * 0.62;
              float g = exp(-dot(d * vec3(1.0, 0.42, 0.42), d) / (w * w));
              c += burstC[i].rgb * g * b * (0.35 + 0.65 * f) * 1.25;
            }
            // 波の 頭の 小さい 光
            c += low * smoothstep(0.06, 0.12, s.x + s.y) * 0.2 / (1.0 + far * 0.05);
            // 日の きらきら（またたく 小さい 光。遠いほど こまかく 重なる）
            if (sparkle > 0.0) {
              vec2 g = p * vec2(3.6, 6.4) + s * 9.0;
              vec2 id = floor(g);
              float h = hash(id.x * 0.71 + id.y * 1.93);
              float wink = pow(max(sin(t * (1.0 + h * 1.8) + h * 60.0), 0.0), 7.0);
              vec2 o = (fract(g) - 0.5) * vec2(1.0, 1.7);
              c += vec3(1.0, 0.98, 0.9) * smoothstep(0.3, 0.0, length(o)) * step(0.55, h) * wink * sparkle;
            }
            gl_FragColor = vec4(min(c, vec3(1.0)), 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [top, mid, bottom, deep, city, lights, sparkle],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <mesh material={mat} position={position} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
      <planeGeometry args={[size[0], size[1]]} />
    </mesh>
  );
}
