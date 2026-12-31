import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useSettings } from "@/lib/store";
import { addLook, LOOK_PARS, LOOK_SWAY } from "@/factory/look";
import { addSurface, surfCode, type Grain, type SurfaceName } from "@/factory/surface-atlas";

/**
 * グラフィック工場の道具。polyfork のモデルと同じ「角ばった低ポリゴン・頂点の色・1つの素材」で
 * 日本の駅の部品（券売機・改札・信号など）を組み立てる。部品ごとに1つの形にまとめ、描画の回数を減らす。
 */

/**
 * 色合いを パステルに寄せる（tomy さん 2026-11-23「色彩感のベースはどう森を意識したい」「全般パステルで柔らかさを感じるもの」）。
 * 素材の色（頂点の色・絵）を、少し淡くして（sat）、あたたかい白に近づける（lift）。黒っぽい色も こい灰色まで上がる。
 * polyfork の部品も、工場で作った部品も、同じ素材を通すので、ここ1か所で全体の色合いが そろう。
 */
export interface PastelOpts {
  /** 白に近づける量（0〜1）。 */
  lift: number;
  /** 色の こさ（1 で そのまま）。 */
  sat: number;
  /** 近づける白（少し あたたかい）。 */
  tint?: string;
  /**
   * 光が当たったあとの色も整える（いちばん暗い所を うすい ラベンダーの灰色に、いちばん明るい所を クリーム色に）。
   * コントラストが やわらかくなり、黒が出なくなる。町・駅の部品（FLAT）だけに使う。
   * 2026-12-24 から、いっしょに 3つ する（画質「軽い」でも 出る。docs/design/28_画面の見た目の底上げ.md §2）。
   * - 立っている 面の 足もと（床から 0.55m）を 少し こくする（床に ちゃんと 立って 見える）。
   * - 横から 見える 面の ふちに、空の 色を うすく のせる（形が はっきりする）。
   * - 光が 強すぎる 所を つぶさない（白い かべの 段差が 見える）。
   */
  grade?: boolean;
  /** 頂点の 番号（surf）で 木目などの 模様を のせる（surface-atlas.ts）。この 工場の 部品（FLAT）だけ。 */
  surf?: boolean;
}

export const PASTEL: PastelOpts = { lift: 0.015, sat: 1.3, tint: "#fffaf0", grade: true };

/** 模様の 番号の はんい（頂点の surf は 番号 × 4 ＋ 向き）。 */
const range = (n: SurfaceName) => [surfCode(n, "x") - 0.5, surfCode(n, "up") + 0.5] as const;
const [LEAF_LO, LEAF_HI] = range("leaf");
const [TILE_LO, TILE_HI] = range("tile");
const [METAL_LO, METAL_HI] = range("metal");
const [STONE_LO, STONE_HI] = range("stone");
const [WOOD_LO, WOOD_HI] = range("wood");

export function pastelize<T extends THREE.Material>(mat: T, o: PastelOpts = PASTEL): T {
  const tint = new THREE.Color(o.tint ?? "#fffaf0");
  mat.onBeforeCompile = (shader, renderer) => {
    if (o.grade) {
      addLook(shader);
      shader.fragmentShader = shader.fragmentShader.replace(
        "void main() {",
        `${LOOK_PARS}\nvoid main() {`,
      );
    }
    if (o.surf) {
      addSurface(shader, renderer, "vertex");
      // 丸い 物・かどを 丸めた 箱は なめらかに、向きの データの 無い 形は 面ごとの 陰影に する
      shader.vertexShader = shader.vertexShader
        .replace("void main() {", `${LOOK_SWAY}\nvarying vec3 vRound;\nvoid main() {`)
        .replace(
          "#include <project_vertex>",
          `if (surf > ${LEAF_LO.toFixed(1)} && surf < ${LEAF_HI.toFixed(1)}) transformed += lookSway(transformed);
  #include <project_vertex>`,
        )
        .replace(
          "#include <defaultnormal_vertex>",
          "#include <defaultnormal_vertex>\n  vRound = transformedNormal;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("void main() {", "varying vec3 vRound;\nvoid main() {")
        .replace(
          "#include <normal_fragment_begin>",
          `#include <normal_fragment_begin>
          if (dot(vRound, vRound) > 0.0001) normal = normalize(vRound) * (gl_FrontFacing ? 1.0 : -1.0);`,
        );
    }
    shader.uniforms.pastelTint = { value: new THREE.Vector3(tint.r, tint.g, tint.b) };
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "uniform vec3 pastelTint;\nvoid main() {")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        {
          vec3 pc = sqrt(max(diffuseColor.rgb, vec3(0.0)));
          float pl = dot(pc, vec3(0.299, 0.587, 0.114));
          pc = mix(vec3(pl), pc, ${o.sat.toFixed(3)});
          pc = mix(pc, sqrt(pastelTint), ${o.lift.toFixed(3)});${o.surf ? "\n          pc *= surfK;" : ""}
          diffuseColor.rgb = pc * pc;
        }`,
      );
    if (o.grade) {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        // 日の あたる 面は あたたかく 明るく、うらの 面は 青むらさきに しずむ（面の 向きが はっきり わかる）
        // 明るい 所は あたたかく、暗い 所は すずしく（まん中の 明るさは 変えない）
        // 日かげの 色は、町では 紫がかった やわらかい 色、部屋の 中（room）では 白い かべが そまらない うすい 色
        `{
          vec3 upView = viewMatrix[1].xyz;
          float flatness = abs(dot(upView, normal));
          float worldY = cameraPosition.y - dot(upView, vViewPosition);
          vec3 wp = cameraPosition - vViewPosition * mat3(viewMatrix);
          float foot = (1.0 - smoothstep(0.0, 0.55, worldY)) * step(-0.05, worldY);
          float ground = (1.0 - smoothstep(0.05, 0.12, abs(worldY))) * step(0.8, flatness);
          float ao = ground > 0.0 ? lookGround(wp) * ground : 0.0;
          float side = 1.0 - smoothstep(0.35, 0.8, flatness);
          vec3 gc = sqrt(max(outgoingLight, vec3(0.0)));
          gc *= mix(vec3(1.0), vec3(0.85, 0.82, 0.83), foot * side);
          float sunny = smoothstep(-0.35, 0.85, dot(normal, (viewMatrix * vec4(lookSun, 0.0)).xyz));
          float room = smoothstep(0.3, 1.0, lookFloor.x);
          vec3 shade = mix(vec3(0.80, 0.765, 0.94), vec3(0.885, 0.893, 0.965), room);
          gc *= mix(vec3(1.0), mix(shade, vec3(1.05, 1.028, 0.985), sunny), lookSunK);
          gc *= mix(vec3(1.0), mix(vec3(0.66, 0.57, 0.78), vec3(0.71, 0.66, 0.75), room), ao);${
            o.surf
              ? `
          float shine = 0.0;
          if (vSurf > ${METAL_LO.toFixed(1)} && vSurf < ${METAL_HI.toFixed(1)}) shine = 0.42;
          else if (vSurf > ${TILE_LO.toFixed(1)} && vSurf < ${TILE_HI.toFixed(1)}) shine = 0.3;
          else if (ground > 0.0 && vSurf > ${STONE_LO.toFixed(1)} && vSurf < ${STONE_HI.toFixed(1)}) shine = 0.5 * lookFloor.x;
          else if (ground > 0.0 && vSurf > ${WOOD_LO.toFixed(1)} && vSurf < ${WOOD_HI.toFixed(1)}) shine = 0.42 * lookFloor.x;
          shine = max(shine, lookFloor.y * ground * 0.8) * lookEnvAt.w;
          if (shine > 0.01) {
            vec3 wn = normalize(normal * mat3(viewMatrix));
            vec3 ray = normalize(wp - cameraPosition);
            float graze = 1.0 - min(abs(dot(ray, wn)), 1.0);
            float f = shine * (0.45 + 0.75 * graze * graze) * (1.0 - ao * 0.5);
            gc += f * lookMirror(wp, reflect(ray, wn), 2.0);
          }`
              : ""
          }
          float rim = 1.0 - min(abs(dot(vViewPosition, normal)) * inversesqrt(dot(vViewPosition, vViewPosition)), 1.0);
          gc += vec3(0.045, 0.06, 0.075) * (rim * rim * rim * side);
          vec3 over = max(gc - 0.84, vec3(0.0));
          gc = min(gc, vec3(0.84)) + over / (1.0 + over * 6.25);
          float gl = dot(gc, vec3(0.299, 0.587, 0.114));
          gc += (gl - 0.55) * vec3(0.050, 0.020, -0.045);
          gc = mix(gc, gc * gc * (3.0 - 2.0 * gc), 0.22);
          gc = mix(vec3(0.170, 0.146, 0.156), vec3(1.0, 0.990, 0.958), clamp(gc, 0.0, 1.0));
          outgoingLight = gc * gc;
        }
        #include <opaque_fragment>`,
      );
    }
  };
  mat.customProgramCacheKey = () =>
    `pastel9-${o.lift}-${o.sat}-${o.tint ?? ""}-${o.grade ?? false}-${o.surf ?? false}`;
  mat.userData.pastel = Boolean(o.grade);
  mat.needsUpdate = true;
  return mat;
}

/** polyfork と同じ見た目の素材（頂点の色・面ごとの陰影）。全部の部品でこれを1つだけ使う。 */
export const FLAT = pastelize(
  new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.82,
    metalness: 0.02,
  }),
  { ...PASTEL, surf: true },
);

/** 光る部品（ランプ・画面のふち）。 */
export function glowMaterial(color: string, intensity = 1.6): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: new THREE.Color(color),
    emissiveIntensity: intensity,
    roughness: 0.4,
    toneMapped: false,
  });
}

const tmpColor = new THREE.Color();

/** 頂点の 向きを 小さい 数（1つ 3バイト）に する。向きの 無い 形は 0（面ごとの 陰影に なる）。 */
function smallNormal(g: THREE.BufferGeometry): void {
  const n = g.getAttribute("position").count;
  const from = g.getAttribute("normal");
  const to = new Int8Array(n * 3);
  if (from)
    for (let i = 0; i < n; i += 1) {
      to[i * 3] = Math.round(from.getX(i) * 127);
      to[i * 3 + 1] = Math.round(from.getY(i) * 127);
      to[i * 3 + 2] = Math.round(from.getZ(i) * 127);
    }
  g.setAttribute("normal", new THREE.BufferAttribute(to, 3, true));
}

/** 全部の 頂点に 同じ 模様の 番号を 付ける。 */
function setSurf(g: THREE.BufferGeometry, code: number): THREE.BufferGeometry {
  const n = g.getAttribute("position").count;
  g.setAttribute("surf", new THREE.BufferAttribute(new Uint8Array(n).fill(code), 1));
  return g;
}

/** 形に1色を塗る（頂点の色）。色は sRGB で書く。surf を 渡すと 模様も のる。 */
export function paint(
  geo: THREE.BufferGeometry,
  color: string,
  surf?: SurfaceName | null,
  grain?: Grain,
): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  tmpColor.set(color).convertSRGBToLinear();
  const n = g.getAttribute("position").count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) {
    arr[i * 3] = tmpColor.r;
    arr[i * 3 + 1] = tmpColor.g;
    arr[i * 3 + 2] = tmpColor.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
  g.deleteAttribute("uv");
  smallNormal(g);
  return setSurf(g, surfCode(surf ?? null, grain));
}

type Vec3 = [number, number, number];

export interface PartOpts {
  pos?: Vec3;
  rot?: Vec3;
  /** かどの 丸み（m）。書かなければ 大きさから 決める。0 で 丸めない。 */
  round?: number;
  /** 面の 模様（木目・しっくいなど）。書かなければ 大きさと 色から 決める（autoSurface）。null は 模様なし。 */
  surf?: SurfaceName | null;
}

const hsl = { h: 0, s: 0, l: 0 };

/**
 * 大きさと 色から、合う 模様を 決める（書いて ない ときの はじめの 値）。
 * - 茶色で 40cm より 長い 物 → 木目（長い 向きに 流れる）。
 * - 白っぽい 大きい 面（かべ・天井）→ しっくい。
 * 食べ物・小物・看板の ような 小さい 物や、はっきりした 色の 物には 付けない。
 */
export function autoSurface(color: string, w: number, h: number, d: number): SurfaceName | null {
  const [, mid, long] = [w, h, d].sort((a, b) => a - b) as Vec3;
  if (long < 0.4) return null;
  tmpColor.set(color).getHSL(hsl, THREE.SRGBColorSpace);
  const deg = hsl.h * 360;
  if (deg >= 14 && deg <= 42 && hsl.s >= 0.22 && hsl.l >= 0.2 && hsl.l <= 0.78) return "wood";
  // 白に 近い 色は、色みの 強さ（いちばん 明るい 色と 暗い 色の 差）で 見る
  const tint = (1 - Math.abs(2 * hsl.l - 1)) * hsl.s;
  if (long >= 2 && mid >= 1.4 && hsl.l >= 0.72 && tint <= 0.3) return "plaster";
  return null;
}

/** 木目の 向き＝いちばん 長い 向き（回した あとの 向きで）。 */
function grainOf(w: number, h: number, d: number, rot?: Vec3): Grain {
  const v = new THREE.Vector3(
    w >= h && w >= d ? 1 : 0,
    h > w && h >= d ? 1 : 0,
    d > w && d > h ? 1 : 0,
  );
  if (rot) v.applyEuler(new THREE.Euler(...rot));
  const [x, y, z] = [Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)];
  return x >= y && x >= z ? "x" : y >= z ? "y" : "z";
}

const GRAINED = new Set<SurfaceName>(["wood", "plank", "metal", "fabric"]);

function finish(
  g: THREE.BufferGeometry,
  color: string,
  size: Vec3,
  o: PartOpts,
): THREE.BufferGeometry {
  const surf = o.surf === undefined ? autoSurface(color, ...size) : o.surf;
  const grain = surf && GRAINED.has(surf) ? grainOf(...size, o.rot) : "up";
  return place(paint(g, color, surf, grain), o);
}

function place(g: THREE.BufferGeometry, o: PartOpts): THREE.BufferGeometry {
  const m = new THREE.Matrix4();
  const e = new THREE.Euler(...(o.rot ?? [0, 0, 0]));
  m.compose(
    new THREE.Vector3(...(o.pos ?? [0, 0, 0])),
    new THREE.Quaternion().setFromEuler(e),
    new THREE.Vector3(1, 1, 1),
  );
  g.applyMatrix4(m);
  return g;
}

/** 輪（ドーナツの形）。輪は XY の面にある（+z の方から見ると まるい）。r は輪の半径、tube は太さ。 */
export function ring(
  r: number,
  tube: number,
  color: string,
  o: PartOpts = {},
  seg = 20,
): THREE.BufferGeometry {
  return place(paint(new THREE.TorusGeometry(r, tube, 6, seg), color, o.surf), o);
}

/**
 * かどを 丸めた 箱（三角形 44）。面の 向きを かどの 頂点に 持たせて、間を なめらかに つなぐ ので、
 * 細かく 分けなくても 丸く 見える。小さすぎる 物・大きい かべ・画質「かるい」では ふつうの 箱（12）。
 * 置いて ある 物は ころんと 丸く、1.9m より 長い 物（かべ・ゆか・はり）は つなぎ目が あかない ように 少しだけ。
 */
function softBox(w: number, h: number, d: number, round?: number): THREE.BufferGeometry {
  const [thin, mid, long] = [w, h, d].sort((a, b) => a - b) as Vec3;
  const r =
    round ??
    (thin < 0.024 || long < 0.09 || long > 4.2 || mid > 2.3
      ? 0
      : long > 1.9
        ? Math.min(0.03, thin * 0.24)
        : Math.min(0.085, thin * 0.44));
  if (r <= 0 || useSettings.getState().quality === "low") return new THREE.BoxGeometry(w, h, d);
  const half = [w / 2, h / 2, d / 2] as const;
  const pos: number[] = [];
  const nor: number[] = [];
  // かど（sx, sy, sz）の、面 axis の 上の 点
  const put = (s: Vec3, axis: number) => {
    for (let k = 0; k < 3; k += 1) {
      pos.push(s[k]! * (half[k]! - (k === axis ? 0 : r)));
      nor.push(k === axis ? s[k]! : 0);
    }
  };
  type Corner = [Vec3, number];
  const tri = (a: Corner, b: Corner, c: Corner) => {
    // 外を 向く ように 並べる（かどの まん中の 向きと くらべる）
    const p = [a, b, c].map(([s, ax]) => s.map((v, k) => v * (half[k]! - (k === ax ? 0 : r))));
    const u = p[1]!.map((v, k) => v - p[0]![k]!);
    const v = p[2]!.map((q, k) => q - p[0]![k]!);
    const nx = u[1]! * v[2]! - u[2]! * v[1]!;
    const ny = u[2]! * v[0]! - u[0]! * v[2]!;
    const nz = u[0]! * v[1]! - u[1]! * v[0]!;
    const m = [0, 1, 2].map(
      (k) =>
        (a[1] === k ? a[0][k]! : 0) + (b[1] === k ? b[0][k]! : 0) + (c[1] === k ? c[0][k]! : 0),
    );
    const out = nx * m[0]! + ny * m[1]! + nz * m[2]! >= 0;
    for (const [s, ax] of out ? [a, b, c] : [a, c, b]) put(s, ax);
  };
  for (let axis = 0; axis < 3; axis += 1) {
    const [i, j] = [(axis + 1) % 3, (axis + 2) % 3] as const;
    const at = (sa: number, si: number, sj: number): Vec3 => {
      const s: Vec3 = [0, 0, 0];
      s[axis] = sa;
      s[i] = si;
      s[j] = sj;
      return s;
    };
    for (const sa of [-1, 1]) {
      // 面
      tri([at(sa, -1, -1), axis], [at(sa, 1, -1), axis], [at(sa, 1, 1), axis]);
      tri([at(sa, -1, -1), axis], [at(sa, 1, 1), axis], [at(sa, -1, 1), axis]);
    }
    for (const si of [-1, 1])
      for (const sj of [-1, 1]) {
        // ふち（axis の 向きに のびる。面 i と 面 j の 間）
        const a = at(-1, si, sj);
        const b = at(1, si, sj);
        tri([a, i], [b, i], [b, j]);
        tri([a, i], [b, j], [a, j]);
      }
  }
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      for (const z of [-1, 1]) tri([[x, y, z], 0], [[x, y, z], 1], [[x, y, z], 2]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

/** 箱。pos は箱の中心。 */
export function box(
  w: number,
  h: number,
  d: number,
  color: string,
  o: PartOpts = {},
): THREE.BufferGeometry {
  return finish(softBox(w, h, d, o.round), color, [w, h, d], o);
}

/** 床に置く箱（pos の y は箱の下の面）。 */
export function block(
  w: number,
  h: number,
  d: number,
  color: string,
  o: PartOpts = {},
): THREE.BufferGeometry {
  const [x, y, z] = o.pos ?? [0, 0, 0];
  return box(w, h, d, color, { ...o, pos: [x, y + h / 2, z] });
}

export function cyl(
  r: number,
  h: number,
  color: string,
  o: PartOpts = {},
  seg = 8,
): THREE.BufferGeometry {
  return finish(new THREE.CylinderGeometry(r, r, h, seg), color, [r * 2, h, r * 2], o);
}

/** いくつもの形を1つにまとめる（1回の描画で出る）。 */
export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  // 模様の 番号の 無い 形が まざって いたら、「模様なし」に そろえる（そろって いないと まとめられない）
  if (parts.some((g) => g.getAttribute("surf")))
    for (const g of parts) {
      if (!g.getAttribute("surf")) setSurf(g, 0);
      const nor = g.getAttribute("normal") as THREE.BufferAttribute | undefined;
      if (!nor || !(nor.array instanceof Int8Array)) smallNormal(g);
    }
  const merged = mergeGeometries(parts, false);
  if (!merged) throw new Error("merge failed");
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

/** 階段（上り）。段の数・幅・高さ。z のマイナス方向へ上る。 */
export function stairs(
  steps: number,
  width: number,
  rise: number,
  run: number,
  color: string,
  o: PartOpts = {},
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < steps; i += 1) {
    parts.push(
      block(width, rise * (i + 1), run, i % 2 === 0 ? color : shade(color, 0.92), {
        pos: [0, 0, -i * run - run / 2],
      }),
    );
  }
  return place(merge(parts), o);
}

/** 色を少し暗く・明るくする。 */
export function shade(color: string, k: number): string {
  const c = new THREE.Color(color);
  c.r = Math.min(1, c.r * k);
  c.g = Math.min(1, c.g * k);
  c.b = Math.min(1, c.b * k);
  return `#${c.getHexString()}`;
}
