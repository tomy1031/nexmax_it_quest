import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { useSettings } from "@/lib/store";
import { player } from "@/three/player";

/**
 * 場面の かげ（docs/design/28_画面の見た目の底上げ.md §2）。物が 床に ちゃんと 立って 見える ように、うすい かげを 落とす。
 *
 * 弱い PC でも 重く ならない ように、毎こまは 描かない:
 * - 画質「軽い」では 何も しない（かげの 計算も 素材に 入らない）。
 * - 場面の いちばん 強い 光 1つだけ。1024 の 絵 1まい。
 * - 描き直すのは、場面が 出た とき・物が ふえた／へった とき・自分が 6m くらい 歩いた ときだけ。
 * - 動く 物（電車・車・ドア）は、動いた と 分かったら かげから 外す（止まった かげが 残らない）。
 * - 人と ネクマックスは 入れない（足もとの かげは foot-shadow.ts。動くたびに 描き直さない ため）。
 * - 天井が ある 場面は、天井より 上を かげに 入れない（部屋の 中が 全部 暗く ならない）。
 *   天井を さがし終わるまでは かげを 出さず、分かったら ふわっと 出す（はじめに 床が 全部 暗く ならない）。
 *
 * かげの こさは STRENGTH_* の とおり（色は うすい むらさき）。黒い かげは 出さない（docs/決まり/画面と3D.md）。
 */

/**
 * かげの ふちの ぼかしを 軽く する。three.js の はじめの 作りは、1つの 点に つき 5回（向きの 計算つき）読む。
 * GPU の 中の ぼかしが 1回で 4つ 分を 読むので、ななめに 2回で 足りる（弱い PC で 1こまの 時間が 短く なる）。
 */
export const LIGHT_SHADOW_TAPS = `shadow = (
					texture( shadowMap, vec3( shadowCoord.xy + vec2( 0.55, 0.3 ) * texelSize, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy - vec2( 0.55, 0.3 ) * texelSize, shadowCoord.z ) )
				) * 0.5;`;
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(
  /float phi = interleavedGradientNoise\([\s\S]*?\) \* 0\.2;/,
  LIGHT_SHADOW_TAPS,
);

const MAP = 1024;
const SCAN_S = 0.4;
/** 止まったと みなす 回数（SCAN_S ごと）。 */
const SETTLE = 6;
/** かげを 描く 広さ（半分。m）。 */
const HALF_OUT = 21;
const HALF_IN = 11;
const STRENGTH_OUT = 0.6;
const STRENGTH_IN = 0.45;
/** かげが 出て くる 速さ（1秒に 進む 割合）。 */
const FADE = 3;

interface Tracked {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  r: number;
  /** かげを 落とす 素材か（半透明・切りぬき・光る 物は 落とさない）。 */
  solid: boolean;
  /** 動いて いる 間は 0 から 数える（SETTLE 回 止まって いたら、また かげに 入れる）。 */
  still: number;
}

/** 天井より 上を 描かない かげの 素材。 */
function cutDepth(top: { value: number }): THREE.MeshDepthMaterial {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.BasicDepthPacking });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.cutTop = top;
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "varying float vCutY;\nvoid main() {")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
        {
          vec4 cutPos = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            cutPos = instanceMatrix * cutPos;
          #endif
          vCutY = (modelMatrix * cutPos).y;
        }`,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      "void main() {",
      "uniform float cutTop;\nvarying float vCutY;\nvoid main() {\n  if (vCutY > cutTop) discard;",
    );
  };
  m.customProgramCacheKey = () => "quest-cut-depth";
  return m;
}

const ray = new THREE.Raycaster();
const UP = new THREE.Vector3(0, 1, 0);
const from = new THREE.Vector3();
const dir = new THREE.Vector3();
const center = new THREE.Vector3();
const right = new THREE.Vector3();
const above = new THREE.Vector3();

function lit(o: THREE.Object3D): o is THREE.Mesh {
  const mesh = o as THREE.Mesh;
  if (!mesh.isMesh || (o as THREE.SkinnedMesh).isSkinnedMesh) return false;
  const m = mesh.material as THREE.MeshPhysicalMaterial;
  return !Array.isArray(mesh.material) && m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial;
}

function place(t: Tracked): void {
  const e = t.mesh.matrixWorld.elements;
  t.x = e[12]!;
  t.y = e[13]!;
  t.z = e[14]!;
  t.r = e[0]! + e[2]! + e[8]!;
}

function moved(t: Tracked): boolean {
  const e = t.mesh.matrixWorld.elements;
  return (
    Math.abs(t.x - e[12]!) > 0.02 ||
    Math.abs(t.y - e[13]!) > 0.02 ||
    Math.abs(t.z - e[14]!) > 0.02 ||
    Math.abs(t.r - e[0]! - e[2]! - e[8]!) > 0.02
  );
}

/** 場面の いちばん 強い 光（弱い 光しか 無ければ かげは 出さない）。 */
function strongest(scene: THREE.Object3D): THREE.DirectionalLight | null {
  let best: THREE.DirectionalLight | null = null;
  let power = 0.3;
  scene.traverseVisible((o) => {
    const l = o as THREE.DirectionalLight;
    if (l.isDirectionalLight && l.intensity > power) {
      best = l;
      power = l.intensity;
    }
  });
  return best;
}

function attach(scene: THREE.Object3D, light: THREE.DirectionalLight): void {
  light.userData.home = light.position.clone();
  light.castShadow = true;
  light.shadow.mapSize.set(MAP, MAP);
  light.shadow.bias = -0.0006;
  light.shadow.normalBias = 0.03;
  light.shadow.radius = 2.4;
  light.shadow.intensity = 0;
  scene.add(light.target);
}

function detach(light: THREE.DirectionalLight): void {
  light.castShadow = false;
  light.position.copy(light.userData.home as THREE.Vector3);
  light.target.position.set(0, 0, 0);
  light.target.removeFromParent();
  light.shadow.map?.dispose();
  light.shadow.map = null;
}

export function SceneShadows() {
  const { scene, gl } = useThree();
  const on = useSettings((s) => s.quality) !== "low";
  const st = useRef({
    light: null as THREE.DirectionalLight | null,
    tracked: new Map<number, Tracked>(),
    next: 0,
    cx: 1e9,
    cz: 1e9,
    top: { value: 1e6 },
    depth: null as THREE.MeshDepthMaterial | null,
    /** 天井を まだ さがして いない（場面の 形が そろってから 1回）。 */
    looked: 0,
    /** 天井を 1回は さがし終わった（ここまで かげは 出さない）。 */
    ready: false,
    redraw: 0,
  });

  // さいしょの 1まいを 描く 前に 光の 設定を 決める（あとから 変えると、素材を 全部 作り直す）
  useLayoutEffect(() => {
    if (!on) return;
    const s = st.current;
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    gl.shadowMap.autoUpdate = false;
    s.depth ??= cutDepth(s.top);
    s.light = strongest(scene);
    if (s.light) attach(scene, s.light);
    const tracked = s.tracked;
    return () => {
      if (s.light) detach(s.light);
      for (const t of tracked.values()) {
        t.mesh.castShadow = false;
        t.mesh.receiveShadow = false;
      }
      tracked.clear();
      s.light = null;
      s.looked = 0;
      s.ready = false;
      s.cx = 1e9;
    };
  }, [on, scene, gl]);

  useEffect(() => () => st.current.depth?.dispose(), []);

  useFrame((state, dt) => {
    const s = st.current;
    if (!on || !s.depth) return;
    // こさは 数字 1つ なので、毎こま 変えても 描き直しは いらない
    if (s.light && s.ready) {
      const goal = s.top.value < 100 ? STRENGTH_IN : STRENGTH_OUT;
      const now = s.light.shadow.intensity;
      const step = goal * FADE * Math.min(dt, 0.1);
      s.light.shadow.intensity =
        now < goal ? Math.min(goal, now + step) : Math.max(goal, now - step);
    }
    const now = state.clock.elapsedTime;
    if (now < s.next) return;
    s.next = now + SCAN_S;
    // 場面が 光を 入れかえた とき（電気を 消すなど）は、新しい 光に うつす
    const best = strongest(scene);
    let changed = false;
    if (best !== s.light) {
      if (s.light) detach(s.light);
      s.light = best;
      if (best) attach(scene, best);
      changed = true;
    }
    const light = s.light;
    if (!light) return;

    // 物を さがす（ふえた・へった・動いた）
    const seen = new Set<number>();
    const visit = (o: THREE.Object3D) => {
      if (o.userData.noShadow || !o.visible) return;
      if (lit(o)) {
        let t = s.tracked.get(o.id);
        if (!t) {
          o.updateWorldMatrix(true, false);
          const mat = o.material as THREE.MeshStandardMaterial;
          const glow = mat.emissiveIntensity * mat.emissive.r > 0.9;
          t = { mesh: o, x: 0, y: 0, z: 0, r: 0, still: SETTLE, solid: false };
          t.solid = !mat.transparent && !(mat.alphaTest > 0) && !glow;
          place(t);
          s.tracked.set(o.id, t);
          o.castShadow = t.solid;
          o.receiveShadow = true;
          o.customDepthMaterial = s.depth!;
          changed = true;
        } else if (moved(t)) {
          place(t);
          if (t.still >= SETTLE && t.solid) {
            o.castShadow = false;
            changed = true;
          }
          t.still = 0;
        } else if (t.still < SETTLE) {
          t.still += 1;
          if (t.still === SETTLE && t.solid) {
            o.castShadow = true;
            changed = true;
          }
        }
        seen.add(o.id);
      }
      for (const c of o.children) visit(c);
    };
    for (const c of scene.children) visit(c);
    if (seen.size !== s.tracked.size) {
      for (const id of s.tracked.keys()) if (!seen.has(id)) s.tracked.delete(id);
      changed = true;
    }

    // 天井を さがす（場面の 形が ふえなくなってから。自分の 頭の 上と まわり）
    if (changed) s.looked = 0;
    else if (s.looked < 2) {
      s.looked += 1;
      if (s.looked === 2) {
        s.ready = true;
        let top = 1e6;
        let hits = 0;
        for (const [dx, dz] of [
          [0, 0],
          [1.4, 0.9],
          [-1.2, 1.1],
          [0.8, -1.5],
          [-1.5, -0.8],
        ] as const) {
          ray.set(from.set(player.pos.x + dx, 1.5, player.pos.z + dz), UP);
          ray.far = 9;
          let near = 1e6;
          for (const t of s.tracked.values()) {
            if (!t.mesh.castShadow) continue;
            const list: THREE.Intersection[] = [];
            const proto = (t.mesh as THREE.InstancedMesh).isInstancedMesh
              ? THREE.InstancedMesh.prototype
              : THREE.Mesh.prototype;
            proto.raycast.call(t.mesh, ray, list);
            // 数で ない 場所（回転の まちがいなど）は 数えない（天井が 見つからず、床が 全部 暗く なる）
            for (const h of list) if (Number.isFinite(h.point.y)) near = Math.min(near, h.point.y);
          }
          if (near < 1e6) hits += 1;
          top = Math.min(top, near);
        }
        const next = hits >= 3 ? top - 0.12 : 1e6;
        if (Math.abs(next - s.top.value) > 0.05) {
          s.top.value = next;
          changed = true;
        }
      }
    }

    // 自分の 少し 前を まん中に して、離れたら 動かす
    const indoor = s.top.value < 100;
    const half = indoor ? HALF_IN : HALF_OUT;
    state.camera.getWorldDirection(dir);
    const px = player.pos.x + dir.x * half * 0.4;
    const pz = player.pos.z + dir.z * half * 0.4;
    const far = Math.hypot(px - s.cx, pz - s.cz) > half * 0.34;
    if (!changed && !far && s.redraw <= 0) return;
    if (far || changed) s.redraw = 2;
    s.redraw -= 1;
    if (far) {
      s.cx = px;
      s.cz = pz;
    }
    const cam = light.shadow.camera;
    cam.left = -half;
    cam.right = half;
    cam.top = half;
    cam.bottom = -half;
    cam.near = 1;
    cam.far = 110;
    cam.updateProjectionMatrix();
    // 光の 向きは そのままで、場所だけ 動かす。絵の 1ますに そろえる（かげの ふちが ちらつかない）
    const home = light.userData.home as THREE.Vector3;
    dir.copy(home).normalize();
    right.crossVectors(UP, dir).normalize();
    above.crossVectors(dir, right);
    const texel = (half * 2) / MAP;
    center.set(s.cx, 0, s.cz);
    const u = Math.round(center.dot(right) / texel) * texel;
    const v = Math.round(center.dot(above) / texel) * texel;
    const w = center.dot(dir);
    center.set(0, 0, 0).addScaledVector(right, u).addScaledVector(above, v).addScaledVector(dir, w);
    light.target.position.copy(center);
    light.position.copy(center).addScaledVector(dir, 55);
    light.updateMatrixWorld();
    light.target.updateMatrixWorld();
    gl.shadowMap.needsUpdate = true;
  });

  return null;
}
