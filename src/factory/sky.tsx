import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { look } from "@/factory/look";
import { surfaceTexture } from "@/factory/surface-textures";

/**
 * 空（大きな 球 1つ。描く 回数は 1回）。docs/design/33_3Dの光と空気.md §3
 *
 * - 上・まん中・地平線の 3つの 色の グラデーション。地平線の 近くは うすく かすむ。
 * - 太陽の まわりの 光の わと、雲の ふちの 明るさ。雲は 絵（tex/sky-clouds.webp）で、とても ゆっくり 流れる。
 * - 上の 色が 暗い ときは 夜。星と 月が 出る。
 * 太陽の 向きは、場面の いちばん 強い 光に 合わせる（かげの 向きと そろう）。高さだけは、見える 低さに する。
 */

const NO_CLOUDS = new THREE.DataTexture(new Uint8Array(4), 1, 1);
NO_CLOUDS.needsUpdate = true;

const DAY_TOP = "#52b7f7";

const linear = (c: string) => {
  const k = new THREE.Color(c);
  return new THREE.Vector3(k.r, k.g, k.b);
};

function skyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: new THREE.Vector3() },
      mid: { value: new THREE.Vector3() },
      low: { value: new THREE.Vector3() },
      sunC: { value: new THREE.Vector3() },
      cloudC: { value: new THREE.Vector3() },
      cloudShade: { value: new THREE.Vector3() },
      cloudK: { value: 0 },
      night: { value: 0 },
      glow: { value: 1 },
      clouds: { value: NO_CLOUDS as THREE.Texture },
      lookTime: look.lookTime,
      lookSun: look.lookSun,
    },
    vertexShader: `
      varying vec3 vDir;
      varying vec2 vUv;
      void main() {
        vDir = position;
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 top, mid, low, sunC, cloudC, cloudShade, lookSun;
      uniform float cloudK, night, glow, lookTime;
      uniform sampler2D clouds;
      varying vec3 vDir;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vDir);
        float h = max(d.y, 0.0);
        vec3 c = mix(low, mid, smoothstep(0.0, 0.26, h));
        c = mix(c, top, smoothstep(0.12, 0.85, h));
        // 太陽（夜は 月）の 向き。高い 太陽も、見える 高さまで 下げる
        vec3 s = normalize(vec3(lookSun.x, min(lookSun.y, 0.62 * length(lookSun.xz) + 0.05), lookSun.z));
        float a = max(dot(d, s), 0.0);
        float halo = pow(a, 5.0) * 0.42 + pow(a, 40.0) * 0.35 + pow(a, 900.0) * 1.2;
        if (night > 0.5) {
          // 星。目の 大きさが そろわない ように、明るさを ばらばらに する
          vec2 g = vec2(vUv.x * 150.0, d.y * 62.0);
          vec2 id = floor(g);
          float n = hash(id);
          vec2 at = vec2(hash(id + 3.1), hash(id + 7.7)) * 0.6 + 0.2;
          float r = length((fract(g) - at) * vec2(sqrt(max(1.0 - d.y * d.y, 0.05)) * 1.35, 1.0));
          float tw = 0.75 + 0.25 * sin(lookTime * (1.0 + n * 2.0) + n * 40.0);
          float star = step(0.86, n) * smoothstep(0.11 + (n - 0.86) * 0.5, 0.0, r);
          c += vec3(1.0, 0.96, 0.86) * star * tw * smoothstep(0.03, 0.3, h) * 0.85;
          // 月
          float disc = smoothstep(0.99905, 0.99925, dot(d, s));
          halo = pow(a, 14.0) * 0.16 + pow(a, 220.0) * 0.3;
          c = mix(c, vec3(1.0, 0.95, 0.80), disc * 0.96);
        }
        c += sunC * halo * glow;
        if (cloudK > 0.0) {
          float y = d.y / max(length(d.xz), 0.05);
          float v = (y * 172.0 + 12.0) / 112.0;
          if (v < 1.0) {
            vec4 k = texture2D(clouds, vec2(vUv.x * 4.0 + lookTime * 0.00045, clamp(v, 0.01, 0.99)));
            float body = dot(k.rgb, vec3(0.333));
            vec3 cc = mix(cloudShade, cloudC, smoothstep(0.62, 1.0, body));
            // 太陽の 近くの 雲は 明るく、遠い 雲は 空の 色に とける
            cc += sunC * pow(a, 6.0) * 0.28 * glow;
            float far = smoothstep(0.0, 0.16, h);
            cc = mix(mix(low, cc, 0.72), cc, far);
            c = mix(c, cc, k.a * cloudK * smoothstep(1.0, 0.86, v));
          }
        }
        gl_FragColor = vec4(min(c, vec3(1.0)), 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/**
 * 空。晴れの 昼は 何も 渡さなくて よい。くもり・夜・夕方は top と bottom を 渡す
 * （雲を 出したい ときは clouds（こさ 0〜1））。
 */
export function SkyDome({
  top = DAY_TOP,
  bottom = "#eefaff",
  mid,
  clouds = top === DAY_TOP ? 0.95 : 0,
  cloudColor = "#ffffff",
  sun,
  night: dark,
}: {
  top?: string;
  bottom?: string;
  /** まん中の 色（書かなければ top と bottom から 決める）。 */
  mid?: string;
  clouds?: number;
  cloudColor?: string;
  /** 太陽（夜は 月）の まわりの 光の 色。 */
  sun?: string;
  /** 星と 月を 出すか。書かなければ、上の 色の 暗さで 決める（台風の 前の ような 暗い 昼は false）。 */
  night?: boolean;
}) {
  const mat = useMemo(() => {
    const m = skyMaterial();
    const u = m.uniforms;
    const day = top === DAY_TOP;
    const t = linear(top);
    const b = linear(bottom);
    const night = dark ?? t.dot(new THREE.Vector3(0.3, 0.59, 0.11)) < 0.09;
    // 晴れの 昼は、上を もう少し こい 青に して、ぬけるような 空に する
    (u.top!.value as THREE.Vector3).copy(day ? linear("#2f9bee") : t);
    (u.mid!.value as THREE.Vector3).copy(
      mid ? linear(mid) : day ? linear("#8fd3fb") : t.clone().lerp(b, 0.45),
    );
    (u.low!.value as THREE.Vector3).copy(b);
    (u.sunC!.value as THREE.Vector3).copy(
      linear(sun ?? (night ? "#cfd8ff" : day ? "#fff3cf" : bottom)),
    );
    const cc = linear(cloudColor);
    (u.cloudC!.value as THREE.Vector3).copy(cc);
    // 雲の 下の かげは、空の 色を まぜた うすい 青むらさき
    (u.cloudShade!.value as THREE.Vector3).copy(
      day ? linear("#c4d9f2") : cc.clone().multiplyScalar(0.72).lerp(t, 0.25),
    );
    u.cloudK!.value = clouds;
    u.night!.value = night ? 1 : 0;
    u.glow!.value = sun || day || night ? 1 : 0.25;
    if (clouds > 0)
      u.clouds!.value = surfaceTexture("sky-clouds.webp", { color: true, clampY: true });
    return m;
  }, [top, bottom, mid, clouds, cloudColor, sun, dark]);
  const geo = useMemo(() => new THREE.SphereGeometry(180, 40, 20), []);
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => () => mat.dispose(), [mat]);
  // さいごに、ほかの 物に かくれて いない 所だけ ぬる（部屋の 中では ほとんど ぬらない）
  return <mesh geometry={geo} material={mat} raycast={() => null} renderOrder={90} />;
}
