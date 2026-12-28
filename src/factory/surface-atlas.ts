import * as THREE from "three";
import { pickQuality } from "@/lib/quality-auto";
import { useSettings } from "@/lib/store";
import { addLook, LOOK_PARS } from "@/factory/look";

/**
 * 材質の 模様の 束（docs/design/28_画面の見た目の底上げ.md §8）。
 *
 * 箱や 筒の 部品（kit.ts）は 1色で ぬって ある。そこに 木目・しっくい・れんが などの 模様を、
 * **描く 回数を ふやさずに** のせる。
 * - 模様は 灰色の 絵 1まいずつ（public/img/tex/surf/<名前>.webp。512x512）。まん中の 灰色は「色を 変えない」。
 *   色は 今までどおり 部品の 色で 決まる ので、絵を 差しかえても 町の 色合いは くずれない。
 * - 全部を 1つの 束（DataArrayTexture）に して、共通の 素材 FLAT が 1回だけ 読む。
 * - どの 模様かは 頂点の 番号（surf）が 持つ。0 は 模様なし（模様の 計算も しない）。
 * - 貼る 向きは 面の 向きから その場で 決める（UV を 作らなくて よい）。
 *
 * 絵は 画像生成で 作る（docs/codex/材質と景色の絵.md）。できるまでは tools/textures/make_placeholder.py の 仮の 絵。
 * 同じ 名前で 置けば そのまま 替わる。
 */

/** 名前: [1まいが 何 m ぶんか, こさ（1 で 絵の まま）]。並びの 順が 束の 番号。足す ときは 最後に。 */
export const SURFACES = {
  wood: [1.3, 1],
  plank: [1.6, 0.9],
  plaster: [2, 0.45],
  stucco: [1.8, 0.9],
  concrete: [1.8, 0.85],
  brick: [1.2, 0.85],
  tile: [1.2, 0.8],
  siding: [1.8, 1],
  metal: [1.6, 0.9],
  fabric: [0.5, 0.9],
  leaf: [1.3, 0.9],
  grass: [1.8, 0.7],
  stone: [2, 0.9],
  carpet: [1, 0.9],
  facade: [15, 1.1],
  kawara: [1.5, 1.1],
  asphalt: [2.4, 0.6],
  tatami: [0.9, 1],
  ceiling: [2.4, 0.9],
  ballast: [1.4, 1],
  tenji: [0.6, 1],
  moquette: [0.6, 1],
  bark: [0.9, 1],
} as const satisfies Record<string, readonly [number, number]>;

export type SurfaceName = keyof typeof SURFACES;
export const SURFACE_NAMES = Object.keys(SURFACES) as SurfaceName[];

/** 模様の 長い 向き（木目など）。up は「かべなら 上が 上」。 */
export type Grain = "x" | "y" | "z" | "up";
const GRAIN: Record<Grain, number> = { x: 0, y: 1, z: 2, up: 3 };

/** 頂点に 持たせる 番号（模様の 番号 × 4 ＋ 向き）。模様なしは 0。 */
export function surfCode(name: SurfaceName | null, grain: Grain = "up"): number {
  return name ? (SURFACE_NAMES.indexOf(name) + 1) * 4 + GRAIN[grain] : 0;
}

const COUNT = SURFACE_NAMES.length;
const SIZE = 512;
const SIZE_LOW = 256;

/** 絵が とどくまでの 灰色 1点。 */
function blank(): THREE.DataArrayTexture {
  const t = new THREE.DataArrayTexture(new Uint8Array(4).fill(128), 1, 1, 4);
  t.format = THREE.RedFormat;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}

const uniforms = {
  surfMap: { value: blank() },
  /** 0 なら 模様なし（絵が とどく 前・画面カードの 無い PC の「かるい」）。 */
  surfOn: { value: 0 },
  surfInfo: {
    value: SURFACE_NAMES.map((n) => new THREE.Vector2(1 / SURFACES[n][0], SURFACES[n][1])),
  },
};

async function readGray(name: SurfaceName, size: number): Promise<Uint8Array | null> {
  const img = new Image();
  img.src = `${import.meta.env.BASE_URL}img/tex/surf/${name}.webp`;
  try {
    await img.decode();
  } catch {
    return null;
  }
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, size, size);
  const px = ctx.getImageData(0, 0, size, size).data;
  const out = new Uint8Array(size * size);
  for (let i = 0; i < out.length; i += 1) out[i] = px[i * 4]!;
  return out;
}

let started = false;
let software = false;
let loaded = false;

function refresh(): void {
  const low = useSettings.getState().quality === "low";
  uniforms.surfOn.value = loaded && !(low && software) ? 1 : 0;
}

/** 束を 1回だけ 読む（はじめて 素材を 使う ときに 呼ばれる）。 */
async function load(gl: WebGL2RenderingContext): Promise<void> {
  const ext = gl.getExtension("WEBGL_debug_renderer_info");
  const name = ext ? (gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) as unknown) : undefined;
  software = typeof name === "string" && pickQuality({ renderer: name }) === "low";
  const low = useSettings.getState().quality === "low";
  if (low && software) {
    // 「ふつう」に もどした ときに 読む
    const stop = useSettings.subscribe((s) => {
      if (s.quality === "low") return;
      stop();
      void fill(SIZE);
    });
    return;
  }
  await fill(low ? SIZE_LOW : SIZE);
}

async function fill(size: number): Promise<void> {
  const layers = await Promise.all(SURFACE_NAMES.map((n) => readGray(n, size)));
  const data = new Uint8Array(size * size * COUNT).fill(128);
  layers.forEach((px, i) => px && data.set(px, i * size * size));
  const t = new THREE.DataArrayTexture(data, size, size, COUNT);
  t.format = THREE.RedFormat;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = size === SIZE ? 4 : 1;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  const before = uniforms.surfMap.value;
  uniforms.surfMap.value = t;
  before.dispose();
  loaded = true;
  refresh();
  useSettings.subscribe(refresh);
}

/**
 * 自分の 素材（FLAT では ない 物。絵を はった かべ・GLB の 床 など）に、模様を 1つ のせる。
 * 模様は 世界の 座標で 貼るので、動かない 物だけに 使う。同じ 素材に 2回 かけない。
 */
export function surfaced<T extends THREE.Material>(mat: T, name: SurfaceName, grain?: Grain): T {
  const code = surfCode(name, grain);
  const before = mat.onBeforeCompile.bind(mat);
  const key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    addSurface(shader, renderer, code);
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      "#include <color_fragment>\n  diffuseColor.rgb *= surfK * surfK;",
    );
  };
  mat.customProgramCacheKey = () => `${key()}|surf-${code}`;
  mat.needsUpdate = true;
  return mat;
}

/** 模様の 絵を 読む 式（GLSL）。surfDetail は 0.5 が「変えない」で、こさを かけた あとの 倍率を 返す。 */
const READ = `
uniform mediump sampler2DArray surfMap;
uniform float surfOn;
uniform vec2 surfInfo[${COUNT}];
varying vec3 vSurfP;
float surfDetail(float code, vec3 dx, vec3 dy) {
  if (surfOn < 0.5 || code < 3.5) return 1.0;
  int id = int(code * 0.25 + 0.01) - 1;
  float grain = code - float(id + 1) * 4.0;
  vec3 n = abs(cross(dx, dy));
  vec2 p, px, py;
  bool turn;
  if (n.x >= n.y && n.x >= n.z) {
    p = vSurfP.zy; px = dx.zy; py = dy.zy; turn = abs(grain - 1.0) < 0.1;
  } else if (n.y >= n.z) {
    p = vSurfP.xz; px = dx.xz; py = dy.xz; turn = abs(grain - 2.0) < 0.1;
  } else {
    p = vSurfP.xy; px = dx.xy; py = dy.xy; turn = abs(grain - 1.0) < 0.1;
  }
  if (turn) { p = p.yx; px = px.yx; py = py.yx; }
  vec2 k = vec2(1.0, -1.0) * surfInfo[id].x;
  float t = textureGrad(surfMap, vec3(p * k, float(id)), px * k, py * k).r;
  return 1.0 + (t - 0.5) * 2.0 * surfInfo[id].y;
}
`;

type Shader = Parameters<THREE.Material["onBeforeCompile"]>[0];

/**
 * 素材に 模様を 足す。code は 頂点の 番号（"vertex"）か、素材 全体で 1つの 番号。
 * 色に かける 式は `surfK`（倍率）。呼ぶ 側が 色の 計算に 入れる。
 */
export function addSurface(
  shader: Shader,
  renderer: THREE.WebGLRenderer,
  code: "vertex" | number,
): void {
  if (!started) {
    started = true;
    void load(renderer.getContext() as WebGL2RenderingContext);
  }
  Object.assign(shader.uniforms, uniforms);
  const perVertex = code === "vertex";
  shader.vertexShader = shader.vertexShader
    .replace(
      "void main() {",
      `varying vec3 vSurfP;\n${perVertex ? "attribute float surf;\nflat varying float vSurf;\n" : ""}void main() {`,
    )
    .replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>\n  vSurfP = ${perVertex ? "position" : "(modelMatrix * vec4(position, 1.0)).xyz"};${perVertex ? "\n  vSurf = surf;" : ""}`,
    );
  shader.fragmentShader = shader.fragmentShader.replace(
    "void main() {",
    `${READ}${perVertex ? "flat varying float vSurf;\n" : ""}void main() {
  float surfK = surfDetail(${perVertex ? "vSurf" : code.toFixed(1)}, dFdx(vSurfP), dFdy(vSurfP));`,
  );
}

/** 床の つや（まわりの 景色が うつる 強さ と、うつりの ぼけ）。書いて ない 物は うつらない。 */
export const GLOSS: Partial<Record<SurfaceName, readonly [number, number]>> = {
  stone: [0.46, 1.5],
  tile: [0.55, 1.2],
  wood: [0.38, 2],
  plank: [0.28, 2.4],
  concrete: [0.1, 3],
  metal: [0.4, 1.6],
};

/**
 * 床の 絵（1まいの 絵を 貼った 板）に、同じ 模様を 細かく 重ねる 素材。絵の 荒さが 目立たなく なる。
 * 足もとの かげ・床に 落ちる 明かり・うつりこみ（look.ts）も ここで 出す。
 */
export function floorMaterial(
  map: THREE.Texture,
  surf: SurfaceName | null,
  /** 模様は 重ねずに、つやだけ この 材質に する（絵に もう 木目が ある 床など）。 */
  like: SurfaceName | null = surf,
): THREE.MeshBasicMaterial {
  return floorLook(
    new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, toneMapped: false }),
    surf,
    like,
  );
}

/** 自分で 作った 床の 素材に、floorMaterial と 同じ 見え方を 足す（素材を 作った 直後に 1回だけ）。 */
export function floorLook<T extends THREE.Material>(
  m: T,
  surf: SurfaceName | null,
  like: SurfaceName | null = surf,
): T {
  const code = surfCode(surf, "x");
  const [gloss, blur] = (like && GLOSS[like]) || [0, 3];
  m.onBeforeCompile = (shader, renderer) => {
    addSurface(shader, renderer, code);
    addLook(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", `${LOOK_PARS}\nvoid main() {`)
      .replace(
        "#include <opaque_fragment>",
        `{
          outgoingLight *= surfK;
          float ao = lookGround(vSurfP);
          outgoingLight *= mix(vec3(1.0), vec3(0.50, 0.43, 0.56), ao);
          outgoingLight += outgoingLight * lookPool(vSurfP);
          float shine = max(${gloss.toFixed(2)} * lookFloor.x, lookFloor.y * 0.8) * lookEnvAt.w;
          if (shine > 0.01) {
            vec3 ray = normalize(vSurfP - cameraPosition);
            float up = 1.0 - abs(ray.y);
            float f = shine * (0.45 + 0.75 * up * up) * (0.4 + 0.6 * surfK) * (1.0 - ao * 0.5);
            outgoingLight += f * lookMirror(vSurfP, vec3(ray.x, abs(ray.y), ray.z), mix(${blur.toFixed(1)}, 1.0, lookFloor.y));
          }
        }
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `floor4-${code}-${gloss}`;
  return m;
}
