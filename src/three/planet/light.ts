import * as T from "three";
import type { MeshBasicMaterialParameters } from "three";

/**
 * 地球儀の 光。日の 向きは 画面に 止まり、町を 回すと 日なたと 日かげが 動く。
 * ふちは 空の 色へ とける。影も 後の 処理も 使わないので、軽い 画質でも 同じ 見た目に なる。
 */
const HEAD_V = `varying vec3 vBall; varying vec3 vView; varying vec3 vLocal;\n`;
const BODY_V = `
{
  vec4 wp = modelMatrix * vec4(transformed, 1.0);
  vBall = wp.xyz - modelMatrix[3].xyz;
  vView = cameraPosition - wp.xyz;
  vLocal = transformed;
}
`;
const HEAD_F = `varying vec3 vBall; varying vec3 vView; varying vec3 vLocal; uniform float uTime; uniform float uNight; uniform float uHaze;\n`;
/** 日なた・日かげ・ふちの 空の 色（vBall・vView・uNight・uHaze を 使う）。動画の 地球儀も 同じ 光に する。 */
export const LIGHT = `
{
  vec3 n = normalize(vBall);
  float sun = smoothstep(-0.45, 0.8, dot(n, normalize(vec3(-0.5, 0.62, 0.62))));
  vec3 day = mix(vec3(0.60, 0.66, 0.86), vec3(1.08, 1.045, 0.97), sun);
  vec3 dusk = mix(vec3(0.86, 0.88, 1.0), vec3(1.06), sun);
  gl_FragColor.rgb *= mix(day, dusk, uNight);
  float edge = pow(1.0 - clamp(dot(n, normalize(vView)), 0.0, 1.0), 3.2);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(vec3(0.70, 0.88, 1.0), vec3(0.22, 0.30, 0.62), uNight), edge * uHaze);
}
`;
/** 水の 光。ゆっくり 動く 細い きらめき。 */
const WATER = `
{
  vec3 p = vLocal;
  vec3 q = p + 0.05 * sin(p.yzx * 17.0 + uTime * 0.35);
  float a = sin(dot(q, vec3(33.0, 13.0, -20.0)) + uTime * 0.6);
  float b = sin(dot(q, vec3(-16.0, 41.0, 22.0)) - uTime * 0.5);
  float d = sin(dot(q, vec3(24.0, -29.0, 32.0)) + uTime * 0.4);
  float crest = (1.0 - smoothstep(0.0, 0.15, abs(a + b + d))) * smoothstep(-0.2, 0.9, a * b + d);
  float soft = 0.5 + 0.5 * sin(dot(p, vec3(9.0, 13.0, -7.0)) + uTime * 0.2);
  gl_FragColor.rgb *= 0.94 + 0.12 * soft;
  gl_FragColor.rgb += mix(vec3(0.24, 0.27, 0.24), vec3(0.26, 0.20, 0.12), uNight) * crest;
}
`;
export type Clock = { value: number };
export function sunlit(
  night: boolean,
  params: MeshBasicMaterialParameters,
  /** ふちで 空の 色へ とける 強さ（地面は 強く、建物は 名所の 色が 残るように 弱く）。 */
  haze: number,
  water?: Clock,
): T.MeshBasicMaterial {
  const m = new T.MeshBasicMaterial({ toneMapped: false, ...params });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = water ?? { value: 0 };
    s.uniforms.uHaze = { value: haze };
    s.uniforms.uNight = { value: night ? 1 : 0 };
    s.vertexShader = s.vertexShader
      .replace("void main() {", `${HEAD_V}void main() {`)
      .replace("#include <project_vertex>", `#include <project_vertex>${BODY_V}`);
    s.fragmentShader = s.fragmentShader
      .replace("void main() {", `${HEAD_F}void main() {`)
      .replace(
        "#include <opaque_fragment>",
        `#include <opaque_fragment>${water ? WATER : ""}${LIGHT}`,
      );
  };
  m.customProgramCacheKey = () => (water ? "planet-water" : "planet-sun");
  return m;
}
