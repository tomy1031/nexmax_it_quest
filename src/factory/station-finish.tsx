import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { PASTEL, pastelize } from "@/factory/kit";
import { addLook, LOOK_PARS } from "@/factory/look";
import { floorMaterial, surfaced, type SurfaceName } from "@/factory/surface-atlas";
import { FloorShadow } from "@/three/FloorShadow";
import { useSettings } from "@/lib/store";

/**
 * 駅の 光（docs/design/33_3Dの光と空気.md の「駅」）。みがかれた 床と タイルの かべに、天井の 明かりが うつる。
 *
 * 描く 回数は ふやさない: 天井の 明かりの ならびを 上から 見た 小さい 絵（CeilingPlan）に 1回だけ 描き、
 * 床と かべの 素材が「はねかえった 先の 天井」を その絵から 読む。人や 物が 動いても 描き直さない。
 * 画面カードの 無い PC の「かるい」でも 出る（絵を 1回 読むだけ）。
 */

type Ctx = CanvasRenderingContext2D;
type V3 = [number, number, number];

export interface CeilingPlan {
  /** 図の はんい（m）: x0, z0, x1, z1。 */
  extent: [number, number, number, number];
  /** 天井の 高さ（床から）。 */
  h: number;
  /** 黒い 地に 明かりを 描く。座標は 場面の x・z（m）。 */
  draw: (ctx: Ctx) => void;
  /** 水たまりに うつる 天井の 色。 */
  sky?: string;
}

/** 明かり 1つ（四角）。 */
export function lampRect(ctx: Ctx, x: number, z: number, w: number, d: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x - w / 2, z - d / 2, w, d);
}

interface PlanUniforms {
  ceilMap: { value: THREE.Texture };
  ceilAt: { value: THREE.Vector4 };
  ceilK: { value: THREE.Vector4 };
}

type PlanMap = { map: THREE.CanvasTexture; ppm: number };
const plans = new WeakMap<CeilingPlan, { fine?: PlanMap; low?: PlanMap }>();

/** 図を 絵に する（1つの 図に つき 1回）。画質「かるい」は 絵を 読む 回数が 半分に なる 作り。 */
function planTexture(plan: CeilingPlan, low: boolean): PlanMap {
  const kept = plans.get(plan) ?? {};
  plans.set(plan, kept);
  const hit = low ? kept.low : kept.fine;
  if (hit) return hit;
  const [x0, z0, x1, z1] = plan.extent;
  const [w, d] = [x1 - x0, z1 - z0];
  const ppm = Math.min(26, 1024 / Math.max(w, d));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * ppm);
  canvas.height = Math.round(d * ppm);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(canvas.width / w, canvas.height / d);
  ctx.translate(-x0, -z0);
  plan.draw(ctx);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  if (low) map.minFilter = THREE.LinearMipmapNearestFilter;
  const made = { map, ppm };
  kept[low ? "low" : "fine"] = made;
  return made;
}

function planUniforms(
  plan: CeilingPlan,
  strength: number,
  rough: number,
  low = false,
): PlanUniforms {
  const { map, ppm } = planTexture(plan, low);
  const [x0, z0, x1, z1] = plan.extent;
  return {
    ceilMap: { value: map },
    ceilAt: { value: new THREE.Vector4(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0)) },
    ceilK: { value: new THREE.Vector4(plan.h, ppm, strength, rough) },
  };
}

const CEIL_PARS = `
uniform sampler2D ceilMap;
uniform vec4 ceilAt;
uniform vec4 ceilK;
/** p で はねかえって 向き r に 見える、天井の 明かり。rough が 大きい ほど ぼける。 */
vec3 ceilLight(vec3 p, vec3 r, float rough) {
  if (r.y < 0.02) return vec3(0.0);
  float t = (ceilK.x - p.y) / r.y;
  vec2 q = (p.xz + r.xz * t - ceilAt.xy) * ceilAt.zw;
  vec2 e = smoothstep(vec2(-0.03), vec2(0.0), q) * smoothstep(vec2(1.03), vec2(1.0), q);
  if (e.x * e.y <= 0.0) return vec3(0.0);
  return textureLod(ceilMap, vec2(q.x, 1.0 - q.y), log2(max(t * rough * ceilK.y, 1.0))).rgb * (e.x * e.y);
}
`;

/** まわりの 景色の うつりこみ。こい 色の 看板は、床の よごれに 見えない ように うすく うつす。 */
const SOFT_MIRROR = `
vec3 softMirror(vec3 p, vec3 r, float lod) {
  vec3 d = lookMirror(p, r, lod);
  return max(d, d * 0.3);
}
`;

/** ceilLight の、画質「かるい」の 作り（ぼけの 強さは 1つに 決めて、計算を へらす）。 */
const CEIL_PARS_LOW = `
uniform sampler2D ceilMap;
uniform vec4 ceilAt;
uniform vec4 ceilK;
vec3 ceilLight(vec3 p, vec3 r, float lod) {
  vec2 q = (p.xz + r.xz * ((ceilK.x - p.y) / max(r.y, 0.02)) - ceilAt.xy) * ceilAt.zw;
  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return vec3(0.0);
  return textureLod(ceilMap, vec2(q.x, 1.0 - q.y), lod).rgb;
}
`;

/** つやの 強さと、うつりの ぼけ。 */
export interface Polish {
  k?: number;
  rough?: number;
}

/** 床に うつる 柱（まん中の x・z と、太さの 半分・帯の 色）。画質「きれい」だけ。 */
export interface Posts {
  list: readonly (readonly [x: number, z: number])[];
  half: number;
  band: string;
  /** 柱の 地の 色（光の あたった 色）。 */
  color: string;
}

/** 床に うつる、正面の 建物（z の 場所に 立つ 絵）。座標は x・y（m）。 */
export interface Front {
  z: number;
  /** 絵の はんい（m）: x0, y0, x1, y1。 */
  extent: [number, number, number, number];
  draw: (ctx: Ctx) => void;
  /** うつりの 強さ（0〜1）。 */
  k: number;
}

const FRONT_PARS = `
uniform sampler2D frontMap;
uniform vec4 frontAt;
uniform vec2 frontK;
/** p で はねかえった 先の 正面の 建物。a は 見えるか。 */
vec4 frontLight(vec3 p, vec3 r) {
  float t = (frontK.x - p.z) / min(r.z, -1e-3);
  if (r.z > -1e-3 || t < 0.0) return vec4(0.0);
  vec2 q = (vec2(p.x + r.x * t, p.y + r.y * t) - frontAt.xy) * frontAt.zw;
  float e = smoothstep(0.0, 0.03, q.x) * smoothstep(1.0, 0.97, q.x) * smoothstep(1.0, 0.94, q.y);
  return vec4(textureLod(frontMap, q, log2(max(t * 0.42, 1.0))).rgb, e);
}
`;
const fronts = new WeakMap<Front, THREE.CanvasTexture>();
function frontTexture(front: Front): THREE.CanvasTexture {
  const hit = fronts.get(front);
  if (hit) return hit;
  const [x0, y0, x1, y1] = front.extent;
  const s = Math.min(24, 768 / (x1 - x0));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round((x1 - x0) * s);
  canvas.height = Math.round((y1 - y0) * s);
  const ctx = canvas.getContext("2d")!;
  // y は 上が 大きい
  ctx.translate(0, canvas.height);
  ctx.scale(s, -s);
  ctx.translate(-x0, -y0);
  front.draw(ctx);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  fronts.set(front, map);
  return map;
}

const postPars = (n: number) => `
uniform vec2 postAt[${n}];
uniform float postHalf;
uniform vec3 postCol;
uniform vec3 postBand;
/** p で はねかえった 先の 柱。a は 見えるか。 */
vec4 postLight(vec3 p, vec3 r) {
  vec2 inv = 1.0 / (r.xz + vec2(1e-4) * (step(vec2(0.0), r.xz) * 2.0 - 1.0));
  float best = 1e3;
  float cover = 0.0;
  for (int i = 0; i < ${n}; i++) {
    vec2 a = (postAt[i] - postHalf - p.xz) * inv;
    vec2 b = (postAt[i] + postHalf - p.xz) * inv;
    float tn = max(min(a.x, b.x), min(a.y, b.y));
    float tf = min(max(a.x, b.x), max(a.y, b.y));
    float k = smoothstep(0.0, 0.05, tf - tn) * step(0.0, tn);
    if (k > 0.0 && tn < best) { best = tn; cover = k; }
  }
  float y = p.y + r.y * best;
  float band = smoothstep(0.98, 1.04, y) * smoothstep(1.26, 1.2, y);
  vec3 c = mix(postCol, postBand, band * 0.62) * mix(0.62, 1.0, smoothstep(0.12, 0.3, y));
  return vec4(c, cover * smoothstep(3.6, 2.4, y));
}
`;

/**
 * みがいた 床の 素材。床の 絵の すける 所（alpha 0.75）は ぬれた 所として、くっきり うつす
 * （canvas の destination-out で 0.25 だけ けずる。wetSpot）。
 */
function polishedFloor(
  map: THREE.Texture,
  surf: SurfaceName | null,
  plan: CeilingPlan,
  { k = 0.95, rough = 0.024 }: Polish,
  posts: Posts | undefined,
  front: Front | undefined,
  cheap: boolean,
): THREE.MeshBasicMaterial {
  const m = floorMaterial(map, surf);
  const [compile, key] = [m.onBeforeCompile.bind(m), m.customProgramCacheKey.bind(m)];
  const n = posts?.list.length ?? 0;
  const uniforms = {
    ...planUniforms(plan, k, rough, cheap),
    wetSky: { value: new THREE.Color(plan.sky ?? "#e9dcc6") },
    ...(posts && n
      ? {
          postAt: { value: posts.list.map(([x, z]) => new THREE.Vector2(x, z)) },
          postHalf: { value: posts.half },
          postCol: { value: new THREE.Color(posts.color) },
          postBand: { value: new THREE.Color(posts.band) },
        }
      : {}),
    ...(front
      ? {
          frontMap: { value: frontTexture(front) },
          frontAt: {
            value: new THREE.Vector4(
              front.extent[0],
              front.extent[1],
              1 / (front.extent[2] - front.extent[0]),
              1 / (front.extent[3] - front.extent[1]),
            ),
          },
          frontK: { value: new THREE.Vector2(front.z, front.k) },
        }
      : {}),
  };
  // 画質「かるい」: 絵を 読むのは 1回だけ（正面の 建物が うつる 床は、建物だけ）
  const lod = Math.log2(Math.max(rough * planTexture(plan, cheap).ppm * plan.h * 2.2, 1)).toFixed(
    1,
  );
  const cheapLight = `{
          vec3 cray = normalize(vSurfP - cameraPosition);
          vec3 cr = vec3(cray.x, abs(cray.y), cray.z);
          float low = 1.0 - cr.y;
          ${
            front
              ? `float t = (frontK.x - vSurfP.z) / min(cr.z, -1e-3);
          vec2 q = (vec2(vSurfP.x + cr.x * t, cr.y * t) - frontAt.xy) * frontAt.zw;
          if (cr.z < 0.0 && t > 0.0 && q.x > 0.0 && q.x < 1.0 && q.y < 1.0)
            outgoingLight = mix(outgoingLight, textureLod(frontMap, q, 1.0).rgb, smoothstep(1.0, 0.94, q.y) * frontK.y * (0.22 + 0.78 * low * low));`
              : `float wet = clamp((1.0 - diffuseColor.a) * 4.0, 0.0, 1.0);
          outgoingLight = mix(outgoingLight, wetSky * 0.9, wet * (0.3 + 0.4 * low));
          outgoingLight += ceilLight(vSurfP, cr, ${lod} * (1.0 - wet)) * ceilK.z * (0.3 + 0.7 * low * low) * (1.25 + wet) * max(vec3(1.06) - outgoingLight, vec3(0.0));`
          }
        }
        #include <opaque_fragment>`;
  m.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    if (cheap) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "void main() {",
          front
            ? "uniform sampler2D frontMap;\nuniform vec4 frontAt;\nuniform vec2 frontK;\nvoid main() {"
            : `${CEIL_PARS_LOW}\nuniform vec3 wetSky;\nvoid main() {`,
        )
        .replace("#include <opaque_fragment>", cheapLight);
      return;
    }
    shader.fragmentShader = shader.fragmentShader
      .replace("f * lookMirror(", "f * softMirror(")
      .replace(
        "void main() {",
        `${CEIL_PARS}${SOFT_MIRROR}\nuniform vec3 wetSky;\n${n ? postPars(n) : ""}\n${front ? FRONT_PARS : ""}\nvoid main() {`,
      )
      .replace(
        "#include <opaque_fragment>",
        `{
          vec3 cray = normalize(vSurfP - cameraPosition);
          vec3 cr = vec3(cray.x, abs(cray.y), cray.z);
          float wet = clamp((1.0 - diffuseColor.a) * 4.0, 0.0, 1.0);
          // 石の わずかな うねりで、うつりが すこし ゆれる
          cr.x += (surfK - 1.0) * 0.05 * (1.0 - wet);
          float low = 1.0 - cr.y;
          float ground = 1.0 - lookGround(vSurfP) * 0.75;
          float cf = ceilK.z * (0.3 + 0.7 * low * low) * ground;
          // 水たまり: 天井の 色を かがみの ように うつす
          outgoingLight = mix(outgoingLight, wetSky * 0.9, wet * (0.3 + 0.4 * low));
          vec3 seen = ceilLight(vSurfP, cr, mix(ceilK.w, 0.006, wet));
          ${
            n
              ? `vec4 post = postLight(vSurfP, cr);
          outgoingLight = mix(outgoingLight, post.rgb, post.a * ground * (0.13 + 0.5 * low * low + 0.2 * wet));
          seen *= 1.0 - post.a;`
              : ""
          }
          ${
            front
              ? `vec4 ahead = frontLight(vSurfP, cr);
          outgoingLight = mix(outgoingLight, ahead.rgb, ahead.a * ground * frontK.y * (0.22 + 0.78 * low * low));
          seen *= 1.0 - ahead.a;`
              : ""
          }
          outgoingLight += seen * cf * (1.0 + wet * 0.7) * max(vec3(1.06) - outgoingLight, vec3(0.0)) * 1.25;
        }
        #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `${key()}|polish5-${cheap ? `low${lod}` : n}-${front ? 1 : 0}`;
  return m;
}

/** 床の 絵の、ぬれた 所を けずる（Polish の 床だけで 使う）。 */
export function wetSpot(ctx: Ctx, draw: () => void) {
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = "rgba(0,0,0,0.25)";
  draw();
  ctx.restore();
}

/**
 * 駅の 床（1まいの 絵）。travel-art の Surface と 同じ 作りに、天井の 明かりの うつりを 足した 物。
 * 絵の 座標は 場面の x・z（m）。
 */
export function PolishedFloor({
  extent,
  y,
  draw,
  plan,
  polish,
  posts,
  front,
  surf = "stone",
}: {
  extent: [number, number, number, number];
  y: number;
  draw: (ctx: Ctx) => void;
  plan: CeilingPlan;
  polish?: Polish;
  /** 床に うつる 柱（部品の 外で 作るか useMemo で とっておく）。 */
  posts?: Posts;
  /** 床に うつる 正面の 建物（部品の 外で 作る）。 */
  front?: Front;
  surf?: SurfaceName | null;
}) {
  const [x0, z0, x1, z1] = extent;
  const low = useSettings((s) => s.quality === "low");
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    const [w, d] = [x1 - x0, z1 - z0];
    const s = Math.min(low ? 64 : 110, (low ? 768 : 1536) / Math.max(w, d));
    canvas.width = Math.round(w * s);
    canvas.height = Math.round(d * s);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(canvas.width / w, canvas.height / d);
    ctx.translate(-x0, -z0);
    draw(ctx);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = low ? 1 : 4;
    return map;
  }, [x0, z0, x1, z1, low, draw]);
  useEffect(() => () => texture.dispose(), [texture]);
  const [k, rough] = [polish?.k, polish?.rough];
  const material = useMemo(
    () => polishedFloor(texture, surf, plan, { k, rough }, low ? undefined : posts, front, low),
    [texture, surf, plan, k, rough, posts, front, low],
  );
  useEffect(() => () => material.dispose(), [material]);
  const at: V3 = [(x0 + x1) / 2, y, (z0 + z1) / 2];
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={at} material={material} raycast={none}>
        <planeGeometry args={[x1 - x0, z1 - z0]} />
      </mesh>
      <FloorShadow size={[x1 - x0, z1 - z0]} position={[at[0], y + 0.004, at[2]]} />
    </>
  );
}

const none = () => null;

/** かべ 1まい: まん中・向き・大きさ（m）。正面は +z。 */
export interface WallSpec {
  at: V3;
  yaw: number;
  size: [number, number];
}

/** かべの 光の 色。上から さす 光（wash）・まん中・足もと。1 で そのまま。 */
export interface WallTone {
  wash: V3;
  mid: V3;
  low: V3;
}
export const DAY_WALL: WallTone = {
  wash: [0.3, 0.23, 0.1],
  mid: [1.06, 1.02, 0.97],
  low: [0.93, 0.92, 1.0],
};
export const NIGHT_WALL: WallTone = {
  wash: [1.1, 0.74, 0.28],
  mid: [0.82, 0.7, 0.74],
  low: [0.6, 0.6, 0.86],
};

/** 絵を 照らす 小さい 明かり: かべに そった 位置の はじめ・間（m）・明かりの 高さ・強さ。 */
export type WallSpots = readonly [from: number, step: number, y: number, k: number];

/**
 * 駅の かべを まとめて 1回で 描く（つやの ある タイル、または しっくい）。
 * 上から 明かりが さして 上ほど 明るく、足もとは すずしい 色。天井の 明かりと まわりの 景色が うっすら うつる。
 */
export function GlossWalls({
  walls,
  map,
  color = "#ffffff",
  surf,
  tile = 0.2,
  y,
  plan,
  tone = DAY_WALL,
  spots,
  gloss = 1,
}: {
  walls: readonly WallSpec[];
  /** タイル 4×4 まいの 絵（surf の ときは 使わない）。 */
  map?: THREE.Texture;
  color?: string;
  surf?: SurfaceName;
  tile?: number;
  /** かべの 下と 上の 高さ。 */
  y: readonly [number, number];
  plan: CeilingPlan;
  tone?: WallTone;
  spots?: WallSpots;
  gloss?: number;
}) {
  const low = useSettings((st) => st.quality === "low");
  const key = JSON.stringify(walls);
  const geo = useMemo(() => {
    const pos: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    const p = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    for (const { at, yaw, size } of walls) {
      const base = pos.length / 3;
      for (const [sx, sy] of [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.5, 0.5],
        [-0.5, 0.5],
      ] as const) {
        p.set(sx * size[0], sy * size[1], 0).applyAxisAngle(up, yaw);
        pos.push(p.x + at[0], p.y + at[1], p.z + at[2]);
        nor.push(Math.sin(yaw), 0, Math.cos(yaw));
        uv.push(((sx + 0.5) * size[0]) / (tile * 4), ((sy + 0.5) * size[1]) / (tile * 4));
      }
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tile]);
  useEffect(() => () => geo.dispose(), [geo]);
  const [y0, y1] = y;
  const [s0, s1, s2, s3] = spots ?? [0, 0, 0, 0];
  const mat = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({
      map: surf ? null : (map ?? null),
      color,
      roughness: surf ? 0.85 : 0.35,
      metalness: 0.02,
    });
    if (surf) surfaced(m, surf);
    const [compile, cache] = [m.onBeforeCompile.bind(m), m.customProgramCacheKey.bind(m)];
    const uniforms = {
      ...planUniforms(plan, 0.5 * gloss, 0.05, low),
      wallY: { value: new THREE.Vector2(y0, y1) },
      wallWash: { value: new THREE.Vector3(...tone.wash) },
      wallMid: { value: new THREE.Vector3(...tone.mid) },
      wallLow: { value: new THREE.Vector3(...tone.low) },
      wallSpot: { value: new THREE.Vector4(s0, s1, s2, s3) },
    };
    m.onBeforeCompile = (shader, renderer) => {
      compile(shader, renderer);
      if (!low) addLook(shader);
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "void main() {",
          `${low ? "" : `${LOOK_PARS}\n${CEIL_PARS}`}
uniform vec2 wallY;
uniform vec3 wallWash, wallMid, wallLow;
uniform vec4 wallSpot;
void main() {`,
        )
        .replace(
          "#include <opaque_fragment>",
          `{
            vec3 wp = cameraPosition - vViewPosition * mat3(viewMatrix);
            vec3 wn = normalize(normal * mat3(viewMatrix));
            float up = clamp((wp.y - wallY.x) / (wallY.y - wallY.x), 0.0, 1.0);
            vec3 tone = mix(wallLow, wallMid, smoothstep(0.0, 0.6, up));
            tone += wallWash * exp(-(wallY.y - wp.y) * 0.95);
            if (wallSpot.w > 0.0) {
              // 絵の 上の 小さい 明かり（下へ ひろがる 光）
              float d = (fract((wp.z - wallSpot.x) / wallSpot.y + 0.5) - 0.5) * wallSpot.y;
              float drop = wallSpot.z - wp.y;
              float wide = 0.2 + 0.72 * sqrt(max(drop, 0.0));
              float cone = (1.0 - smoothstep(wide * 0.2, wide, abs(d))) * smoothstep(-0.02, 0.1, drop) * exp(-max(drop, 0.0) * 0.62) * step(0.5, abs(wn.x));
              tone += vec3(1.0, 0.8, 0.46) * cone * wallSpot.w;
            }
            outgoingLight *= tone;
            ${
              low
                ? "" // 画質「かるい」では、かべに うつる 明かりは 計算しない
                : `vec3 ray = normalize(wp - cameraPosition);
            float graze = 1.0 - min(abs(dot(ray, wn)), 1.0);
            float f = 0.2 + 0.8 * graze * graze;
            vec3 r = reflect(ray, wn);
            outgoingLight += ceilLight(wp, r, ceilK.w) * ceilK.z * f * max(vec3(1.0) - outgoingLight, vec3(0.0));
            if (lookEnvAt.w > 0.01) outgoingLight += lookMirror(wp, r, 1.6) * lookEnvAt.w * f * ${(0.34 * gloss).toFixed(3)};`
            }
            // 明るい 所を つぶさない（タイルの 目地が 見える）
            vec3 over = max(outgoingLight - 0.78, vec3(0.0));
            outgoingLight = min(outgoingLight, vec3(0.78)) + over / (1.0 + over * 2.6);
          }
          #include <opaque_fragment>`,
        );
    };
    m.customProgramCacheKey = () => `${cache()}|gloss2-${gloss}-${low ? "low" : "fine"}`;
    return m;
  }, [map, color, surf, plan, y0, y1, tone, s0, s1, s2, s3, gloss, low]);
  useEffect(() => () => mat.dispose(), [mat]);
  return <mesh geometry={geo} material={mat} raycast={none} receiveShadow={false} />;
}

const linear = new THREE.Color();

/**
 * 光る 面を ためて 1つの 形に する（明かりの 本体・明かりで そまった 天井・光の もや）。
 * 色は かどごとに 決められるので、明かりの まわりが なめらかに 明るく なる。
 */
export class LightSheet {
  private pos: number[] = [];
  private col: number[] = [];
  private pow: number[] = [];

  /** 四角 1まい。かどは 正面から 見て 左まわり。色は 1つか 4つ。power は もやの 強さ（0〜1）。 */
  quad(p: readonly [V3, V3, V3, V3], color: string | readonly string[], power?: number[]): this {
    const c = Array.from({ length: 4 }, (_, i) =>
      linear.set(typeof color === "string" ? color : color[i]!).toArray(),
    );
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.pos.push(...p[i]!);
      this.col.push(...(c[i] as V3));
      this.pow.push(power?.[i] ?? 1);
    }
    return this;
  }

  /** 天井に ついた 平らな 明かり（下から 見える 面だけ）。まん中・はば・長さ。 */
  down(x: number, y: number, z: number, w: number, d: number, color: string | readonly string[]) {
    const [a, b, c, e] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2];
    return this.quad(
      [
        [a, y, c],
        [b, y, c],
        [b, y, e],
        [a, y, e],
      ],
      color,
    );
  }

  /** かべに そった 横の 帯（下の 高さ y0・上の 高さ y1）。色は 上・下。 */
  band(wall: WallSpec, y0: number, y1: number, out: number, top: string, bottom: string): this {
    const { at, yaw, size } = wall;
    const [nx, nz] = [Math.sin(yaw), Math.cos(yaw)];
    const at2 = (u: number, y: number): V3 => [
      at[0] + nz * u * size[0] + nx * out,
      y,
      at[2] - nx * u * size[0] + nz * out,
    ];
    return this.quad(
      [at2(-0.5, y0), at2(0.5, y0), at2(0.5, y1), at2(-0.5, y1)],
      [bottom, bottom, top, top],
    );
  }

  /** もや（光の にじみ）: 線 a→b の まわりに はば w で ひろがる。面は 上か 下を 向く。 */
  haze(a: V3, b: V3, w: number, color: string, k: number): this {
    const side = new THREE.Vector3(b[2] - a[2], 0, a[0] - b[0]).normalize().multiplyScalar(w);
    for (const s of [-1, 1])
      this.quad(
        [
          a,
          b,
          [b[0] + side.x * s, b[1], b[2] + side.z * s],
          [a[0] + side.x * s, a[1], a[2] + side.z * s],
        ],
        color,
        [k, k, 0, 0],
      );
    return this;
  }

  get empty(): boolean {
    return this.pos.length === 0;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute("power", new THREE.Float32BufferAttribute(this.pow, 1));
    return g;
  }
}

/** 光る 面の 素材（色は 絵の まま）。 */
const GLOW = new THREE.MeshBasicMaterial({
  vertexColors: true,
  toneMapped: false,
  side: THREE.DoubleSide,
});

/** もやの 素材（足し算で うすく 重ねる）。 */
const HAZE = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.AdditiveBlending,
  vertexShader: `
    attribute vec3 color;
    attribute float power;
    varying vec3 vCol;
    varying float vK;
    void main() {
      vCol = color;
      vK = power;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    varying vec3 vCol;
    varying float vK;
    void main() { gl_FragColor = vec4(vCol * vK * vK, 1.0); }`,
});

/** 光る 面・もやを 1回で 描く。make は 部品の 外で 作るか useCallback で とっておく。 */
export function Lit({ make, haze = false }: { make: () => LightSheet; haze?: boolean }) {
  const geo = useMemo(() => make().build(), [make]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh
      geometry={geo}
      material={haze ? HAZE : GLOW}
      raycast={none}
      renderOrder={haze ? 5 : 0}
      userData={{ noShadow: true }}
    />
  );
}

/** 色を かける（夜の 電球の 色・かげの 色）。 */
export function tone(hex: string, k: readonly [number, number, number]): string {
  const c = new THREE.Color(hex);
  return `#${c.setRGB(Math.min(1, c.r * k[0]), Math.min(1, c.g * k[1]), Math.min(1, c.b * k[2])).getHexString()}`;
}
const mixHex = (a: string, b: string, k: number) =>
  `#${new THREE.Color(a).lerp(new THREE.Color(b), Math.min(1, Math.max(0, k))).getHexString()}`;

// ---------- 駅の ひろい 部屋の 天井 ----------

/** 天井の 作り: wood = 木の 細い 板と 長い 明かり ／ glass = ガラスの 大きい アーチの 屋根。 */
export type Roof = "wood" | "glass";
/** 長い 明かりの ならび（4m ごと）。 */
const lampXs = (width: number) =>
  Array.from({ length: Math.floor(width / 4) }, (_, i) => -width / 2 + 2 + i * 4);
/** ガラスの 屋根の ふくらみ（m）。 */
const GLASS_RISE = 4.6;

const hallPlans = new Map<string, CeilingPlan>();
/** 部屋の 天井の 明かりの 図。同じ 大きさなら 使い回す（床と かべが 同じ 図を 読む）。 */
export function hallPlan(width: number, depth: number, height: number, roof: Roof): CeilingPlan {
  const key = `${width}|${depth}|${height}|${roof}`;
  const hit = hallPlans.get(key);
  if (hit) return hit;
  const [w, d] = [width / 2, depth / 2];
  const plan: CeilingPlan = {
    extent: [-w, -d, w, d],
    h: roof === "glass" ? height + GLASS_RISE * 0.7 : height,
    sky: roof === "glass" ? "#dcecf6" : "#efe2cb",
    draw: (ctx) => {
      if (roof === "glass") {
        const g = ctx.createLinearGradient(-w, 0, w, 0);
        g.addColorStop(0, "#8b9dac");
        g.addColorStop(0.5, "#c8dcea");
        g.addColorStop(0.72, "#fff2d2");
        g.addColorStop(1, "#a8a496");
        ctx.fillStyle = g;
        ctx.fillRect(-w, -d, width, depth);
        ctx.fillStyle = "#1d1f22";
        for (let z = -d; z <= d; z += GLASS_BAY) ctx.fillRect(-w, z - 0.09, width, 0.18);
        for (let i = 1; i < 10; i += 1)
          ctx.fillRect(-Math.cos((i / 10) * Math.PI) * w - 0.05, -d, 0.1, depth);
        return;
      }
      for (const x of lampXs(width)) {
        lampRect(ctx, x, 0, 2.3, depth, "#4c4231");
        lampRect(ctx, x, 0, 0.3, depth - 0.8, "#fff4da");
      }
    },
  };
  hallPlans.set(key, plan);
  return plan;
}

/** 木の 細い 板の 天井: 長い 明かり・クリーム色の 板・木の ルーバー（明かりの 近くほど 明るい）。 */
export function woodCeiling(
  width: number,
  depth: number,
  y: number,
  low: boolean,
  wood = "#d09a5e",
  /** 明かりの 場所（x）と、明かりから 木の 板の おわり までの はば。書かなければ 4m ごと。 */
  { xs = lampXs(width), half = 2 }: { xs?: number[]; half?: number } = {},
): LightSheet {
  const L = new LightSheet();
  const dark = tone(wood, [0.42, 0.36, 0.36]);
  const lit = mixHex(wood, "#fff0cc", 0.42);
  const [w, d] = [width / 2, depth];
  const strip = (x0: number, x1: number, h: number, a: string, b: string) =>
    L.quad(
      [
        [x0, h, -d / 2],
        [x1, h, -d / 2],
        [x1, h, d / 2],
        [x0, h, d / 2],
      ],
      [a, b, b, a],
    );
  for (const x of xs) {
    for (const s of [-1, 1]) {
      // 明かりの みぞ（ななめの 面が 光る）と、クリーム色の 板
      strip(x + s * 0.17, x + s * 0.3, y - 0.05, "#fffdf4", "#fff3d8");
      strip(x + s * 0.3, x + s * 1.12, y - 0.05, "#fff5e0", "#ecd9bb");
      // 木の 板の 間の くぼみ
      strip(x + s * 1.12, x + s * half, y + 0.04, tone(wood, [0.62, 0.56, 0.54]), dark);
      const step = low ? 0.29 : 0.176;
      for (let u = 1.16; u < half; u += step) {
        const k = 1 - (u - 1.16) / (half - 1.16);
        const [a, b] = [x + s * u, x + s * (u + 0.075)];
        strip(a, b, y - 0.08, mixHex(wood, lit, k), mixHex(wood, lit, k * 0.8));
        // 明かりの がわの 横の 面
        L.quad(
          [
            [a, y - 0.08, -d / 2],
            [a, y - 0.08, d / 2],
            [a, y + 0.04, d / 2],
            [a, y + 0.04, -d / 2],
          ],
          [lit, lit, wood, wood],
        );
      }
    }
    L.down(x, y - 0.045, 0, 0.34, d - 0.5, "#ffffff");
    for (let z = -d / 2 + 2; z < d / 2; z += 2) L.down(x, y - 0.053, z, 2.24, 0.02, "#dcc8a8");
  }
  // かべぎわ（かべを 照らす 明かりの みぞ）
  const edge = w - (xs.length ? xs[xs.length - 1]! + half : 0);
  if (edge > 0.01)
    for (const s of [-1, 1]) strip(s * (w - edge), s * w, y - 0.05, "#ecd9bb", "#fff6e2");
  for (const s of [-1, 1]) {
    const z = s * (d / 2 - 0.13);
    L.down(0, y - 0.086, z, width, 0.26, "#fffaf0");
    L.down(0, y - 0.09, s * (d / 2 - 0.29), width, 0.06, wood);
  }
  return L;
}

const GLASS_BAY = 1.75;
const glassSeg = 10;

/** ガラスの 大きい アーチの 屋根（空の 色の ガラスと、白い 鉄の 骨）。 */
export function glassRoof(width: number, depth: number, y: number): LightSheet {
  const L = new LightSheet();
  const [w, d] = [width / 2, depth / 2];
  const at = (u: number, k = 1): [number, number] => [
    -Math.cos(u * Math.PI) * w * k,
    y + Math.sin(u * Math.PI) * GLASS_RISE * k,
  ];
  // ガラス: 右の 上に 太陽。すそは 白く、てっぺんは 青い
  const sky = (u: number) => {
    const e = Math.sin(u * Math.PI);
    const sun = Math.exp(-((u - 0.68) ** 2) / 0.012);
    return mixHex(mixHex("#eef6f8", "#8cc4ec", e * 0.95), "#fff6d8", sun * 0.85);
  };
  for (let i = 0; i < glassSeg; i += 1) {
    const [u0, u1] = [i / glassSeg, (i + 1) / glassSeg];
    const [[xa, ya], [xb, yb]] = [at(u0), at(u1)];
    L.quad(
      [
        [xa, ya, -d],
        [xb, yb, -d],
        [xb, yb, d],
        [xa, ya, d],
      ],
      [sky(u0), sky(u1), sky(u1), sky(u0)],
    );
    // 横の 細い 骨
    if (i) {
      const [x, h] = at(u0, 0.992);
      L.down(x, h, 0, 0.07, depth, "#f7f4ec");
    }
    // アーチの 骨（下の 面と、両がわの 面）
    const [[xc, yc], [xe, ye]] = [at(u0, 0.965), at(u1, 0.965)];
    const lit = mixHex("#cdd3d8", "#fff8e8", (u0 + u1) / 2);
    for (let z = -d + GLASS_BAY; z < d - 0.1; z += GLASS_BAY) {
      L.quad(
        [
          [xc, yc, z - 0.07],
          [xe, ye, z - 0.07],
          [xe, ye, z + 0.07],
          [xc, yc, z + 0.07],
        ],
        lit,
      );
      for (const s of [-1, 1])
        L.quad(
          [
            [xa, ya, z + s * 0.07],
            [xb, yb, z + s * 0.07],
            [xe, ye, z + s * 0.07],
            [xc, yc, z + s * 0.07],
          ],
          "#fdfbf4",
        );
    }
  }
  return L;
}

/** ガラスの 屋根の つきあたりの 窓（空・雲・遠くの 山と まち・鉄の わく）。 */
function gableTexture(): THREE.CanvasTexture {
  if (gable) return gable;
  const [W, H] = [1024, 288];
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#7fbcea");
  sky.addColorStop(0.55, "#bfe0f4");
  sky.addColorStop(1, "#fff1da");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  // やわらかい 雲
  for (const [x, y, r] of [
    [180, 150, 46],
    [250, 162, 58],
    [330, 158, 42],
    [600, 96, 34],
    [660, 90, 46],
    [730, 100, 32],
    [860, 176, 40],
    [920, 184, 50],
  ] as const) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.5);
    g.addColorStop(0, "rgba(255,255,255,0.95)");
    g.addColorStop(0.6, "rgba(255,252,244,0.55)");
    g.addColorStop(1, "rgba(255,250,240,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - r * 1.5, y - r * 1.5, r * 3, r * 3);
  }
  // 東山の ような 低い 山なみ（遠いほど うすい）と、五重の塔の かげ
  for (const [k, base, amp, c] of [
    [0, 250, 18, "#b4d0e2"],
    [1, 264, 13, "#9cc0c4"],
    [2, 277, 8, "#8fb39a"],
  ] as const) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 16)
      ctx.lineTo(x, base - amp * (Math.sin(x * 0.0092 + k * 2) + 0.5 * Math.sin(x * 0.021 + k)));
    ctx.lineTo(W, H);
    ctx.fill();
  }
  const tower = (x: number, foot: number, s: number) => {
    ctx.fillStyle = "#6f7890";
    for (let i = 0; i < 5; i += 1) {
      const [half, y] = [(17 - i * 1.9) * s, foot - i * 15 * s];
      ctx.beginPath();
      ctx.moveTo(x - half, y);
      ctx.quadraticCurveTo(x - half * 0.5, y - 2 * s, x - half * 0.42, y - 7 * s);
      ctx.lineTo(x + half * 0.42, y - 7 * s);
      ctx.quadraticCurveTo(x + half * 0.5, y - 2 * s, x + half, y);
      ctx.fill();
      ctx.fillRect(x - half * 0.44, y - 15 * s, half * 0.88, 15 * s);
    }
    ctx.fillRect(x - s, foot - 104 * s, 2 * s, 40 * s);
  };
  tower(424, 280, 0.9);
  // 鉄の わく
  ctx.fillStyle = "#f7f4ec";
  for (let x = 0; x <= W; x += W / 12) ctx.fillRect(x - 2.5, 0, 5, H);
  for (const y of [0.36, 0.7]) ctx.fillRect(0, H * y - 2, W, 4);
  ctx.lineWidth = 12;
  ctx.strokeStyle = "#fffaf0";
  ctx.beginPath();
  ctx.ellipse(W / 2, H, W / 2 - 4, H - 4, 0, Math.PI, 0);
  ctx.stroke();
  gable = new THREE.CanvasTexture(canvas);
  gable.colorSpace = THREE.SRGBColorSpace;
  gable.anisotropy = 4;
  return gable;
}
let gable: THREE.CanvasTexture | null = null;

/** つきあたりの 半円の 窓 2つ（奥と 手前）。まとめて 1回で 描く。 */
export function GlassGables({ width, depth, y }: { width: number; depth: number; y: number }) {
  const geo = useMemo(() => {
    const pos: number[] = [];
    const uv: number[] = [];
    const n = 24;
    for (const s of [-1, 1])
      for (let i = 0; i < n; i += 1)
        for (const u of [null, i / n, (i + 1) / n]) {
          const [cx, cy] = u === null ? [0, 0] : [-Math.cos(u * Math.PI), Math.sin(u * Math.PI)];
          pos.push((cx * width) / 2, y + cy * GLASS_RISE, s * (depth / 2 - 0.02));
          uv.push(0.5 + (cx * -s) / 2, cy);
        }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    return g;
  }, [width, depth, y]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} raycast={none}>
      <meshBasicMaterial map={gableTexture()} side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  );
}

// ---------- トンネルの 口 ----------

let tunnel: THREE.CanvasTexture | null = null;

/** トンネルの 中（あい色の おく・ならぶ 電球・レール・みどりの 信号）。黒く しない。 */
function tunnelTexture(): THREE.CanvasTexture {
  if (tunnel) return tunnel;
  const [W, H] = [336, 416];
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  // 目の 高さの まん中へ すぼまる
  const [cx, cy] = [W * 0.5, H * 0.46];
  const arch = (s: number, pad = 0) => {
    const [x0, x1] = [cx - (cx - pad) * s, cx + (W - cx - pad) * s];
    const [top, bottom] = [cy - (cy - pad) * s, cy + (H - cy) * s];
    const r = ((x1 - x0) / 2) * 0.86;
    ctx.beginPath();
    ctx.moveTo(x0, bottom);
    ctx.lineTo(x0, top + r);
    ctx.quadraticCurveTo(x0, top, x0 + r, top);
    ctx.lineTo(x1 - r, top);
    ctx.quadraticCurveTo(x1, top, x1, top + r);
    ctx.lineTo(x1, bottom);
    ctx.closePath();
    return { x0, x1, top, bottom };
  };
  arch(1);
  ctx.fillStyle = "#f6ead6";
  ctx.fill();
  arch(1, 7);
  ctx.fillStyle = "#cdb698";
  ctx.fill();
  arch(1, 12);
  ctx.save();
  ctx.clip();
  const rings = 13;
  for (let i = 0; i <= rings; i += 1) {
    const s = 1 / (1 + i * 0.42);
    const k = i / rings;
    const c = new THREE.Color("#7d86b8").lerp(new THREE.Color("#27305e"), Math.min(1, k * 2.1));
    arch(s, 12);
    ctx.fillStyle = `#${c.getHexString()}`;
    ctx.fill();
    ctx.lineWidth = 3.4 * s;
    ctx.strokeStyle = `rgba(214,220,255,${0.32 * (1 - k)})`;
    ctx.stroke();
  }
  // 床と レール
  const floor = ctx.createLinearGradient(0, H, 0, cy);
  floor.addColorStop(0, "#a08a7c");
  floor.addColorStop(0.45, "#5c5a7c");
  floor.addColorStop(1, "#27305e");
  ctx.fillStyle = floor;
  ctx.beginPath();
  ctx.moveTo(12, H);
  ctx.lineTo(cx, cy + 6);
  ctx.lineTo(W - 12, H);
  ctx.fill();
  for (const u of [-0.32, 0.32]) {
    ctx.strokeStyle = "#ffe9c4";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx + u * W, H);
    ctx.lineTo(cx, cy + 8);
    ctx.stroke();
  }
  // 天井の 電球 2れつ（おくほど 小さい）
  for (let i = 1; i < rings; i += 1) {
    const s = 1 / (1 + i * 0.42);
    for (const u of [-1, 1]) {
      const [x, y] = [cx + u * cx * 0.36 * s, cy - (cy - 34) * s];
      const r = 40 * s;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, "rgba(255,240,200,0.95)");
      g.addColorStop(0.14, "rgba(255,214,140,0.62)");
      g.addColorStop(1, "rgba(255,190,110,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }
  const sig = ctx.createRadialGradient(cx + 30, cy + 4, 0, cx + 30, cy + 4, 13);
  sig.addColorStop(0, "rgba(214,255,232,1)");
  sig.addColorStop(0.25, "rgba(90,235,170,0.85)");
  sig.addColorStop(1, "rgba(60,210,150,0)");
  ctx.fillStyle = sig;
  ctx.fillRect(cx + 14, cy - 12, 32, 32);
  ctx.restore();
  tunnel = new THREE.CanvasTexture(canvas);
  tunnel.colorSpace = THREE.SRGBColorSpace;
  tunnel.anisotropy = 4;
  return tunnel;
}

/** トンネルの 口（線路の 両はしの かべに はる 絵。まとめて 1回で 描く）。 */
export function TunnelMouths({
  xs,
  z,
  size = [3.44, 4.26],
  y0 = -1.2,
}: {
  xs: readonly number[];
  z: number;
  size?: [number, number];
  y0?: number;
}) {
  const key = xs.join();
  const [w, h] = size;
  const geo = useMemo(() => {
    const pos: number[] = [];
    const uv: number[] = [];
    for (const x of xs)
      for (const s of [-1, 1]) {
        const at = (u: number, v: number) => {
          pos.push(x + (u - 0.5) * w * -s, y0 + v * h, s * z);
          uv.push(u, v);
        };
        for (const [u, v] of [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 0],
          [1, 1],
          [0, 1],
        ] as const)
          at(u, v);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    return g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, z, w, h, y0]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} raycast={none}>
      <meshBasicMaterial map={tunnelTexture()} alphaTest={0.5} toneMapped={false} />
    </mesh>
  );
}

// ---------- 電車の 車体 ----------

const bodies = new Map<string, THREE.MeshStandardMaterial>();

/**
 * 電車の みがいた 車体。FLAT と 同じ 色の 作りに、上ほど 明るい 光と、ホームの うつりこみ
 * （黄色い 線・明るい 床）を 足す。lineX は 黄色い 線の 場所（まん中から）。
 */
export function trainBody(night: boolean, lineX = 3.15): THREE.MeshStandardMaterial {
  const id = `${night}|${lineX}`;
  const hit = bodies.get(id);
  if (hit) return hit;
  const m = pastelize(
    new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.6 }),
    { ...PASTEL, surf: true },
  );
  const [compile, key] = [m.onBeforeCompile.bind(m), m.customProgramCacheKey.bind(m)];
  const [lo, hi, floor, line] = night
    ? ["0.8, 0.74, 0.96", "1.14, 1.0, 0.86", "0.72, 0.6, 0.5", "1.0, 0.66, 0.12"]
    : ["0.92, 0.9, 0.98", "1.12, 1.08, 1.0", "0.95, 0.9, 0.82", "1.0, 0.78, 0.12"];
  m.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `{
        vec3 tp = cameraPosition - vViewPosition * mat3(viewMatrix);
        vec3 tn = normalize(normal * mat3(viewMatrix));
        float side = 1.0 - smoothstep(0.35, 0.8, abs(tn.y));
        outgoingLight *= mix(vec3(1.0), mix(vec3(${lo}), vec3(${hi}), smoothstep(-0.7, 1.5, tp.y)), side);
        vec3 tray = normalize(tp - cameraPosition);
        vec3 tr = reflect(tray, tn);
        float graze = 1.0 - abs(dot(tray, tn));
        if (tr.y < -0.02 && tp.y > 0.0) {
          float x = abs(tp.x - tr.x * tp.y / tr.y);
          float on = 1.0 - smoothstep(3.7, 4.2, x);
          vec3 seen = mix(vec3(${floor}), vec3(${line}), smoothstep(0.34, 0.1, abs(x - ${lineX.toFixed(2)})));
          outgoingLight = mix(outgoingLight, seen, on * side * (0.03 + 0.2 * graze * graze));
        }
      }
      #include <opaque_fragment>`,
    );
  };
  m.customProgramCacheKey = () => `${key()}|train1-${id}`;
  bodies.set(id, m);
  return m;
}

// ---------- 光 ----------

/**
 * 駅の 光。共通の Lights（underground・night）より、上からの 光を 強く、まわりの 光を 弱く して、
 * 日の あたる 面と かげの 面が 分かれる ように する。明るさの 合計は 同じ くらい。
 * sun は ガラスの 屋根から 日が さす 駅（京都）。
 */
export function StationLights({ night = false, sun = false }: { night?: boolean; sun?: boolean }) {
  if (sun)
    return (
      <>
        <hemisphereLight args={["#f2f8ff", "#e0d3dc", 1.75]} />
        <directionalLight position={[5, 8, 2.6]} intensity={2.7} color="#fff0cf" />
        <ambientLight intensity={0.5} color="#eef2ff" />
      </>
    );
  return night ? (
    <>
      <hemisphereLight args={["#ffe2b4", "#9a96cc", 1.72]} />
      <directionalLight position={[0.8, 8, 4.4]} intensity={1.75} color="#ffd9a0" />
      <ambientLight intensity={0.5} color="#cfcdf2" />
    </>
  ) : (
    <>
      <hemisphereLight args={["#fff8ec", "#e2dae6", 2.0]} />
      <directionalLight position={[0.8, 8, 4.4]} intensity={2.05} color="#fff1da" />
      <ambientLight intensity={0.6} color="#f7f1f8" />
    </>
  );
}
