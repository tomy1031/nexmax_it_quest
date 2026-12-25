import * as THREE from "three";
import { pastelize } from "@/factory/kit";
import { gradientOf } from "@/three/avatar/materials";

/**
 * 下の 服と くつの 布の 手ざわり（デニム・キャンバス・スウェット・うね・起毛・つや）。
 * 材質は 1つだけ なので、足 1本は 布が 何種類でも 1回で 描ける。どの 布かは 頂点の 色に 入れる
 * （赤に 2 × 番号を 足す。ふつうの 色は 0〜1 なので まざらない）。もようは 場所（m）から 式で 出す。
 */
const KINDS = ["plain", "denim", "canvas", "sweat", "cord", "fleece", "leather", "wet"] as const;
export type LegFabric = (typeof KINDS)[number];

/** 形に 布の 種類を 書く（色を ぬった 後・sides の 前）。 */
export function woven<T extends THREE.BufferGeometry>(kind: LegFabric, geos: T[]): T[] {
  const k = KINDS.indexOf(kind) * 2;
  for (const g of geos) {
    const c = g.getAttribute("color");
    // もう 書いて ある 形は そのまま（中の 部品だけ ちがう 布に できる）
    if (c.getX(0) > 1.5) continue;
    for (let i = 0; i < c.count; i += 1) c.setX(i, Math.min(1, c.getX(i)) + k);
  }
  return geos;
}

const VARY = "varying vec3 vAt;\nvarying vec3 vFace;\n";
/** legLine = 細い 線。小さく 写る ときは 自動で 消える（ちらつかない）。 */
const HEAD = `${VARY}
float kind;
float legHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 9871.7); }
float legNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(legHash(i), legHash(i + vec2(1., 0.)), f.x), mix(legHash(i + vec2(0., 1.)), legHash(i + vec2(1., 1.)), f.x), f.y);
}
float legLine(float x) {
  return (0.5 + 0.5 * cos(x * 6.2831853) - 0.5) * (1.0 - smoothstep(0.28, 0.6, fwidth(x)));
}
void main() {`;
/** 面の 向き（n）で、横から・正面から・上から 見た 場所（q）を 使い分けて、布ごとの 目を 描く。 */
const COLOR = `{
  vec3 c = vColor.rgb;
  kind = floor(c.r * 0.5 + 0.01);
  c.r -= kind * 2.0;
  float k = 1.0;
  if (kind > 0.5) {
    vec3 n = abs(vFace);
    vec2 q = n.y > 0.82 ? vAt.xz : (n.z > n.x ? vAt.xy : vAt.zy);
    q *= 100.0;
    if (kind < 1.5) k = 1.0 + 0.1 * legLine((q.x + q.y) / 0.62) + 0.13 * (legNoise(q * vec2(1.1, 0.55)) - 0.5) + 0.08 * (legNoise(q * vec2(5.0, 1.2)) - 0.5);
    else if (kind < 2.5) k = 1.0 + 0.045 * legLine(q.x / 0.6) + 0.045 * legLine(q.y / 0.6);
    else if (kind < 3.5) k = 1.0 + 0.07 * legLine(q.x / 0.7) * (0.6 + 0.4 * legLine(q.y / 0.55)) + 0.07 * (legNoise(q * 3.2) - 0.5);
    else if (kind < 4.5) k = 0.97 + 0.17 * legLine(q.x / 0.95);
    else if (kind < 5.5) k = 1.0 + 0.2 * (legNoise(q * 1.9) - 0.5) + 0.12 * (legNoise(q * 4.6) - 0.5);
  }
  diffuseColor.rgb = c * k;
}`;
/** つや（革は 弱く、ぬれた ような 物は 強く）と、起毛の ふちの 光。 */
const SHINE = `
if (kind > 4.5) {
  float hit = dot(normal, normalize(vec3(-.42, .66, .62)));
  float edge = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0);
  if (kind < 5.5) outgoingLight += (outgoingLight * .5 + .06) * .5 * edge * edge;
  else {
    float wet = kind > 6.5 ? 1.0 : .42;
    outgoingLight += (outgoingLight * .55 + vec3(.2, .19, .18)) * wet * (smoothstep(.86, .97, hit) + .4 * edge * edge * edge);
  }
}
#include <opaque_fragment>`;

let mat: THREE.Material | undefined;
/** 足の 布の 材質（legs = 足の 形なので、くつを ぬいだ 形も この 材質で 作る。print = 同じ 関節の ほかの 布も いっしょに 描く）。 */
export function legMaterial(): THREE.Material {
  if (mat) return mat;
  const m = new THREE.MeshToonMaterial({
    color: "#ffffff",
    vertexColors: true,
    gradientMap: gradientOf("cloth"),
  });
  pastelize(m, { lift: 0.02, sat: 1.22, tint: "#fffaf2" });
  const pastel = m.onBeforeCompile;
  m.customProgramCacheKey = () => "avatar-legs-1";
  m.onBeforeCompile = (shader, renderer) => {
    pastel.call(m, shader, renderer);
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", HEAD)
      .replace("#include <color_fragment>", COLOR)
      .replace("#include <opaque_fragment>", SHINE);
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", `${VARY}void main() {`)
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n vAt = position;\n vFace = normal;",
      );
  };
  m.userData = { print: true, legs: true };
  return (mat = m);
}
