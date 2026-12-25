import * as THREE from "three";
import { pastelize } from "@/factory/kit";
import { gradientOf } from "@/three/avatar/materials";

/**
 * ぼうしと 着ぐるみの 布の 手ざわり。材質は 1つだけ（1回で 描ける）で、どの 布かは 頂点の 色に 入れる
 * （赤に 2 × 番号を 足す。ふつうの 色は 0〜1 なので まざらない）。もようは 頭の まん中からの 場所で 決める。
 */
const KINDS = ["plain", "knit", "rib", "straw", "gloss", "plush", "terry"] as const;
export type Fabric = (typeof KINDS)[number];

/** 形に 布の 種類を 書く（色を ぬった 後・join の 前）。 */
export function woven<T extends THREE.BufferGeometry>(kind: Fabric, geos: T[]): T[] {
  const k = KINDS.indexOf(kind) * 2;
  for (const g of geos) {
    const c = g.getAttribute("color");
    for (let i = 0; i < c.count; i += 1) c.setX(i, Math.min(1, c.getX(i)) + k);
  }
  return geos;
}

const VERTEX = `
varying vec3 vAt;
varying vec3 vSide;
varying vec3 vDown;
void main() {`;
/** around(n) = 頭を まわる 角度を n こに 分けた 場所（後ろの つなぎ目で ぼけない）。 */
const HEAD = `
varying vec3 vAt;
varying vec3 vSide;
varying vec3 vDown;
float kind;
vec2 around(float n) {
  float t = atan(vAt.x, vAt.z) / 6.2831853;
  float back = fract(t);
  float f = min(fwidth(t), fwidth(back));
  return vec2(back * n, f * n);
}
void main() {`;
/**
 * 色の こさ（k）と 面の かたむき（tilt = 横・下）を 決める。kind = KINDS の 番号:
 * 1 編み目（V の 形が たてに ならぶ）・2 ゴム編み（太い うね）・3 麦わら（細い 編みひもが ぐるぐる まく）・4 つや・5〜 もこもこと タオル（細かい むらと、少し 大きい 毛の 流れ）。
 */
const COLOR = `
  float k = 1.0;
  vec2 tilt = vec2(0.0);
  float fuzz = 0.0;
  float gloss = 0.0;
  {
    vec3 c = vColor.rgb;
    kind = floor(c.r * 0.5 + 0.01);
    c.r -= kind * 2.0;
    float r = length(vAt.xz);
    if (kind == 1.0) {
      vec2 s = around(r > 0.115 ? 48.0 : 24.0);
      float x = fract(s.x) - 0.5;
      float ax = abs(x);
      float w = acos(clamp(normalize(vAt).y, -1.0, 1.0)) * 21.0 - ax * 0.95;
      float y = fract(w);
      float see = (1.0 - smoothstep(0.35, 0.8, s.y)) * smoothstep(0.012, 0.04, r);
      k = 1.0 - see * (0.26 * smoothstep(0.33, 0.5, ax) + 0.15 * (1.0 - smoothstep(0.0, 0.13, ax)) + 0.2 * pow(abs(y - 0.5) * 2.0, 3.0));
      tilt = see * vec2(x * 1.1, (y - 0.5) * 0.45);
    } else if (kind == 2.0) {
      vec2 s = around(34.0);
      float x = fract(s.x) - 0.5;
      float see = 1.0 - smoothstep(0.35, 0.8, s.y);
      k = 1.0 - see * 0.34 * smoothstep(0.22, 0.5, abs(x));
      tilt = see * vec2(x * 1.7, 0.0);
    } else if (kind == 3.0) {
      float w = (r - vAt.y) * 74.0;
      float row = floor(w);
      float y = fract(w) - 0.5;
      vec2 s = around(76.0);
      float z = fract(s.x + abs(y) * 0.9 + row * 0.37) - 0.5;
      float see = 1.0 - smoothstep(0.35, 0.85, fwidth(w));
      float fine = see * (1.0 - smoothstep(0.35, 0.8, s.y));
      k = 1.0 - see * 0.3 * smoothstep(0.28, 0.5, abs(y)) - fine * 0.17 * smoothstep(0.2, 0.5, abs(z));
      tilt = vec2(fine * z * 0.5, see * y * 0.8);
    } else if (kind == 4.0) {
      gloss = 1.0;
    } else if (kind >= 5.0) {
      vec3 q = vAt * (kind == 5.0 ? 430.0 : 620.0);
      float see = 1.0 - smoothstep(0.7, 1.9, length(fwidth(q)));
      float n = sin(q.x + 1.7 * sin(q.y * 0.6)) * sin(q.y * 1.1 + 1.3 * sin(q.z * 0.7)) * sin(q.z * 0.9 + 1.9 * sin(q.x * 0.5));
      vec3 b = q * 0.31;
      float far = 1.0 - smoothstep(0.7, 1.9, length(fwidth(b)));
      float tuft = sin(b.x + 1.6 * sin(b.y * 0.7)) * sin(b.y * 0.8 + 1.5 * sin(b.z * 0.6)) * sin(b.z + 1.7 * sin(b.x * 0.5));
      k = 1.0 + see * n * (kind == 5.0 ? 0.11 : 0.16) + far * tuft * 0.055;
      tilt = see * vec2(n, sin(q.x * 0.7 + q.y)) * 0.13;
      fuzz = kind == 5.0 ? 1.0 : 0.6;
    }
    diffuseColor.rgb *= c * k;
  }`;
let one: THREE.Material | null = null;
export function fabric(): THREE.Material {
  if (one) return one;
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradientOf("cloth") });
  pastelize(m, { lift: 0.02, sat: 1.22, tint: "#fffaf2" });
  const pastel = m.onBeforeCompile;
  m.customProgramCacheKey = () => "avatar-fabric-2";
  m.onBeforeCompile = (shader, renderer) => {
    pastel.call(m, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace("void main() {", VERTEX).replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      vAt = position;
      vec3 turn = normalize(vec3(position.z, 0.0, -position.x) + vec3(1e-5, 0.0, 0.0));
      vSide = normalMatrix * turn;
      vDown = normalMatrix * cross(turn, normal);`,
    );
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", HEAD)
      .replace("#include <color_fragment>", COLOR)
      .replace(
        "#include <normal_fragment_begin>",
        `#include <normal_fragment_begin>
        normal = normalize(normal + normalize(vSide) * tilt.x + normalize(vDown) * tilt.y);`,
      )
      // もこもこは ふちが 明るい・ヘルメットは 光る
      .replace(
        "#include <opaque_fragment>",
        `
        float edge = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0);
        outgoingLight += fuzz * (diffuseColor.rgb * 0.34 + vec3(0.035, 0.032, 0.028)) * edge * edge;
        outgoingLight += gloss * (0.62 * smoothstep(0.955, 0.985, dot(normal, normalize(vec3(-0.42, 0.66, 0.62)))) + 0.10 * edge * edge);
        #include <opaque_fragment>`,
      );
  };
  one = m;
  return m;
}
