import * as THREE from "three";

/**
 * 場面の 空気（docs/design/33_3Dの光と空気.md）。床の うつりこみ・物の 足もとの かげ・明かりの 色だまり・風を、
 * **描く 回数を ふやさずに** 出す ための、共通の 値と 式。
 *
 * - 値は 場面が 出た とき 1回だけ 作る（src/three/SceneLook.tsx）。毎こま 変わるのは 風の 時間だけ。
 * - 使う 素材は 2つ。床の 絵（surface-atlas.ts の floorMaterial）と、工場の 部品（kit.ts の FLAT）。
 * - 値が とどく 前と、画面カードの 無い PC では、うつりこみを 計算しない（足もとの かげは 出る）。
 */

function blankTexture(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  t.needsUpdate = true;
  return t;
}

function blankCube(): THREE.CubeTexture {
  // 1点の 絵 6まい（three は、絵の 代わりに DataTexture を そのまま 受けとる）
  const side = () =>
    new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1) as unknown as HTMLImageElement;
  const t = new THREE.CubeTexture(Array.from({ length: 6 }, side));
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

export const LAMPS = 3;
/** 風で 葉が ゆれる 大きさ（m）。 */
const SWAY = 0.028;

const blankMap = blankTexture();
const blankEnv = blankCube();

/** 全部の 素材が いっしょに 見る 値。 */
export const look = {
  /** 足もとの かげの 絵（上から 見た 場面。白い ほど 物が 近い）。 */
  lookAo: { value: blankMap as THREE.Texture },
  /** 絵の まん中 x・z、1m が 絵の 何分の1か、こさ。 */
  lookAoAt: { value: new THREE.Vector4(0, 0, 1, 0) },
  /** まわりの 景色（うつりこみ用の 小さい 絵 6まい）。 */
  lookEnv: { value: blankEnv as THREE.Texture },
  /** 景色を とった 所（x・y・z）と こさ。0 なら 計算しない。 */
  lookEnvAt: { value: new THREE.Vector4(0, 1.3, 0, 0) },
  /** 部屋の 大きさ（うつる 場所を 合わせる）。 */
  lookBoxA: { value: new THREE.Vector3(-60, -1, -60) },
  lookBoxB: { value: new THREE.Vector3(60, 40, 60) },
  /** x: 床の つや（外は 小さい）。y: ぬれた 地面（雨の 日。0〜1）。 */
  lookFloor: { value: new THREE.Vector2(1, 0) },
  /** 床に 落ちる 明かり（場所と とどく 長さ・色）。 */
  lookLamp: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, 0, 0, 0)) },
  lookLampC: { value: Array.from({ length: LAMPS }, () => new THREE.Vector3()) },
  /** 太陽の 向き（場面の いちばん 強い 光）と、日なたと 日かげの 差（0〜1）。 */
  lookSun: { value: new THREE.Vector3(8, 5, 6).normalize() },
  lookSunK: { value: 0 },
  lookTime: { value: 0 },
  /** 風の 強さ（部屋の 中は 0）。 */
  lookWind: { value: 0 },
};

/**
 * うつりこみの 絵。画面と 同じ 色の 出し方（sRGB）に する。ちがう 出し方だと、three が 全部の 素材の 計算式を
 * もう 1組 作り、歩きはじめに 画面が 止まる（isXRRenderTarget は、その 出し方を 絵の 側で 決める 印）。
 */
export function mirrorTarget(size: number): THREE.WebGLCubeRenderTarget {
  const t = new THREE.WebGLCubeRenderTarget(size, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearMipmapLinearFilter,
    colorSpace: THREE.SRGBColorSpace,
  });
  return Object.assign(t, { isXRRenderTarget: true });
}

/** はじめの 値に もどす（場面が かわる とき）。 */
export function clearLook(): void {
  look.lookAo.value = blankMap;
  look.lookAoAt.value.set(0, 0, 1, 0);
  look.lookEnv.value = blankEnv;
  look.lookEnvAt.value.w = 0;
  look.lookFloor.value.x = 1;
  look.lookWind.value = 0;
  look.lookSun.value.set(8, 5, 6).normalize();
  look.lookSunK.value = 0;
  for (const v of look.lookLamp.value) v.set(0, 0, 0, 0);
}

/**
 * 式で 使う 値と 関数。lookEnv は 画面の 色（sRGB）なので、2回 かけて 光の 量に もどす。
 *
 * - lookGround: 足もとの かげ（0〜1）。
 * - lookMirror: 向き r に 見える 景色の、まわりの 平均との ちがい（明るい 所は +、暗い 所は −）。平均を 引くので、
 *   うつりこみを 足しても 床や 金属の 明るさは 変わらない。部屋の かべの 所まで のばして、うつる 場所を 合わせる。
 *   lod が 大きい ほど ぼける。
 * - lookSheen: 床に うつる 景色。暗い 物（紺の 看板など）は よごれに 見えるので、弱く うつす。
 * - lookPool: 床に 落ちる 明かりの 色。
 */
export const LOOK_PARS = `
uniform sampler2D lookAo;
uniform vec4 lookAoAt;
uniform samplerCube lookEnv;
uniform vec4 lookEnvAt;
uniform vec3 lookBoxA;
uniform vec3 lookBoxB;
uniform vec2 lookFloor;
uniform vec3 lookSun;
uniform float lookSunK;
uniform vec4 lookLamp[${LAMPS}];
uniform vec3 lookLampC[${LAMPS}];

float lookGround(vec3 p) {
  vec2 q = (p.xz - lookAoAt.xy) * lookAoAt.z;
  vec2 e = smoothstep(vec2(0.5), vec2(0.42), abs(q));
  return texture2D(lookAo, vec2(q.x + 0.5, 0.5 - q.y)).r * lookAoAt.w * e.x * e.y;
}

vec3 lookMirror(vec3 p, vec3 r, float lod) {
  vec3 inv = 1.0 / (r + vec3(1e-4) * (step(vec3(0.0), r) * 2.0 - 1.0));
  vec3 far3 = max((lookBoxB - p) * inv, (lookBoxA - p) * inv);
  vec3 q = p + r * min(min(far3.x, far3.y), far3.z) - lookEnvAt.xyz;
  vec3 seen = min(textureLod(lookEnv, q, lod).rgb, vec3(1.22));
  vec3 mean = min(textureLod(lookEnv, r, 6.0).rgb, vec3(1.22));
  return seen * seen - mean * mean;
}

vec3 lookSheen(vec3 p, vec3 r, float lod) {
  vec3 d = lookMirror(p, r, lod);
  return max(d, d * 0.3);
}

vec3 lookPool(vec3 p) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${LAMPS}; i++) {
    if (lookLamp[i].w <= 0.0) continue;
    vec3 d = lookLamp[i].xyz - p;
    float k = clamp(1.0 - dot(d, d) / (lookLamp[i].w * lookLamp[i].w), 0.0, 1.0);
    sum += lookLampC[i] * (k * k);
  }
  return sum;
}
`;

/** 葉の ゆれ（たての 計算）。p は 世界の 場所。 */
export const LOOK_SWAY = `
uniform float lookTime;
uniform float lookWind;
vec3 lookSway(vec3 p) {
  float a = lookTime * 1.7 + p.x * 0.55 + p.z * 0.4;
  float b = lookTime * 3.1 + p.x * 1.9 - p.y * 2.3 + p.z * 1.3;
  return vec3(sin(a) + sin(b) * 0.35, sin(b) * 0.3, cos(a * 0.8) * 0.6) * (${SWAY} * lookWind);
}
`;

type Shader = Parameters<THREE.Material["onBeforeCompile"]>[0];

export function addLook(shader: Shader): void {
  Object.assign(shader.uniforms, look);
}
