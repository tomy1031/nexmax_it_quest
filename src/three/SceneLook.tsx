import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import * as THREE from "three";
import { clearLook, look, mirrorTarget } from "@/factory/look";
import { isDevTools } from "@/lib/env";
import { pickQuality } from "@/lib/quality-auto";
import { useSettings } from "@/lib/store";
import { useLayout } from "@/three/layout";
import { player } from "@/three/player";

/**
 * 場面の 空気を 1回だけ 作る（docs/design/33_3Dの光と空気.md）。物が 出そろったら、
 *
 * 1. 足もとの かげ: 床の 下から 上を 見て、床に 近い 物の 形を 小さい 絵 1まいに 写し、ぼかす。
 *    家具・柱・箱の まわりの 床が すこし こく なり、物が 床に のって 見える。画質「かるい」でも 出す。
 * 2. うつりこみ: 自分の いる 所から まわりを 6まいの 小さい 絵に 写す（1こまに 1まいずつ。引っかからない）。
 *    石・タイル・木の 床と、金属・タイルの 部品に、まわりの 色が うっすら うつる。画面カードの 無い PC では 作らない。
 * 3. 床の 明かり: 場面の 点の 光から、強い 物 3つ。
 *
 * 作り直すのは、物が ふえた／へった とき・自分が 遠くへ 歩いた ときだけ。毎こまの 計算は 風の 時間 1つ。
 */

const SCAN_S = 0.4;
const AO_SIZE = 512;
/** 足もとの かげを 写す 広さ（m）。 */
const AO_SPAN = 40;
const AO_STRENGTH = 0.8;
const ENV_SIZE = 128;
const ENV_SIZE_LOW = 64;
/** 自分が これだけ 離れたら、写し直す（m）。 */
const AO_FAR = 11;
const ENV_FAR = 16;
const FADE_S = 0.7;
/** 動きを 減らす ときに 見せる 時刻（0 だと、花びらや 湯気が まだ 出て いない）。 */
const STILL_AT = 7;
/** まだ 写して いない ときの、空の 絵。 */
const blank = look.lookEnv.value;
/** 足もとの かげに 入れる 物だけの 番号（カメラの layers）。 */
const LAYER = 7;

/** 床の 下から 見た、床に 近い ほど 白い 色。 */
const heightMaterial = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  vertexShader: `
    varying float vY;
    void main() {
      vec4 p = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        p = instanceMatrix * p;
      #endif
      p = modelMatrix * p;
      vY = p.y;
      gl_Position = projectionMatrix * viewMatrix * p;
    }`,
  fragmentShader: `
    varying float vY;
    void main() {
      float k = vY < 0.9 ? mix(1.0, 0.42, vY / 0.9) : 0.42 * (1.0 - (vY - 0.9) / 1.3);
      gl_FragColor = vec4(vec3(clamp(k, 0.0, 1.0)), 1.0);
    }`,
});

/** 横か たてに ぼかす。せまい ぼけ（足もと）と 広い ぼけ（まわり）を まぜる。 */
const blurMaterial = new THREE.ShaderMaterial({
  depthTest: false,
  depthWrite: false,
  uniforms: { map: { value: null }, dir: { value: new THREE.Vector2() } },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `
    uniform sampler2D map;
    uniform vec2 dir;
    varying vec2 vUv;
    void main() {
      float sum = 0.0;
      float all = 0.0;
      for (int i = -9; i <= 9; i++) {
        float x = float(i);
        float w = exp(-x * x / 5.0) * 0.8 + exp(-x * x / 50.0) * 0.45;
        sum += texture2D(map, vUv + dir * x).r * w;
        all += w;
      }
      gl_FragColor = vec4(vec3(sum / all), 1.0);
    }`,
});

const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blurMaterial);
quad.frustumCulled = false;
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

/** 床に 置く 物か（人・半透明・光る 物・空は 入れない）。 */
function solid(o: THREE.Object3D): o is THREE.Mesh {
  const mesh = o as THREE.Mesh;
  if (!mesh.isMesh || (o as THREE.SkinnedMesh).isSkinnedMesh || Array.isArray(mesh.material))
    return false;
  const m = mesh.material as THREE.MeshPhysicalMaterial;
  return m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial && !m.transparent;
}

function target(size: number, mip = false): THREE.WebGLRenderTarget {
  return new THREE.WebGLRenderTarget(size, size, {
    depthBuffer: !mip,
    minFilter: THREE.LinearFilter,
    generateMipmaps: false,
  });
}

/** かげ・うつりこみの 絵を 描く 間だけ、いつもの 設定を どけて おく。 */
function aside(gl: THREE.WebGLRenderer, draw: () => void): void {
  const before = gl.getRenderTarget();
  const color = gl.getClearColor(new THREE.Color());
  const alpha = gl.getClearAlpha();
  const auto = gl.autoClear;
  const shadow = gl.shadowMap.needsUpdate;
  gl.shadowMap.needsUpdate = false;
  gl.autoClear = true;
  draw();
  gl.setRenderTarget(before);
  gl.setClearColor(color, alpha);
  gl.autoClear = auto;
  gl.shadowMap.needsUpdate = shadow;
}

const lum = (c: THREE.Color) => c.r * 0.3 + c.g * 0.59 + c.b * 0.11;

/**
 * 場面の 明かりを 読む。返すのは 空の 光の 強さ（消えた・ついた が 分かる）。
 * 花火の ように 一瞬だけ 光る 間（userData.flash）は 読まない（床の 明かりが カクカク 変わる）。
 */
function readLights(scene: THREE.Object3D): number | null {
  let sky = 0;
  let flash = false;
  const lamps: THREE.PointLight[] = [];
  let sun: THREE.DirectionalLight | null = null;
  scene.traverseVisible((o) => {
    if (
      (o as THREE.HemisphereLight).isHemisphereLight ||
      (o as THREE.AmbientLight).isAmbientLight
    ) {
      const l = o as THREE.AmbientLight;
      sky += l.intensity * lum(l.color);
    }
    const d = o as THREE.DirectionalLight;
    if (d.isDirectionalLight && (!sun || d.intensity > sun.intensity)) sun = d;
    if (o.userData.flash) flash = true;
    const p = o as THREE.PointLight;
    if (p.isPointLight && p.intensity > 0.5 && p.distance > 0 && !p.userData.moves) lamps.push(p);
  });
  if (flash) return null;
  if (sun) {
    const s = sun as THREE.DirectionalLight;
    look.lookSun.value
      .setFromMatrixPosition(s.matrixWorld)
      .sub(tmp.setFromMatrixPosition(s.target.matrixWorld))
      .normalize();
    look.lookSunK.value = THREE.MathUtils.clamp(s.intensity / 1.7, 0.3, 1);
  }
  // 暗い 場面ほど、明かりの 下が はっきり 明るく なる
  const dark = THREE.MathUtils.clamp((2.3 - sky) / 1.3, 0, 1);
  lamps.sort((a, b) => b.intensity * b.distance - a.intensity * a.distance);
  look.lookLamp.value.forEach((v, i) => {
    const l = lamps[i];
    if (!l) {
      v.set(0, 0, 0, 0);
      return;
    }
    l.getWorldPosition(tmp);
    v.set(tmp.x, tmp.y, tmp.z, l.distance * 0.85);
    const k = Math.min(l.intensity, 14) * (0.012 + 0.05 * dark);
    look.lookLampC.value[i]!.set(l.color.r * k, l.color.g * k, l.color.b * k);
  });
  return sky;
}

const tmp = new THREE.Vector3();
const ray = new THREE.Raycaster();
const UP = new THREE.Vector3(0, 1, 0);
const side = new THREE.Vector3();

/** 頭の 上と、その まわり。かべの むこうの 点は 数えず、屋根の ある 点が 無い 点より 多ければ 屋根の 下。 */
const AROUND = [
  [0, 0],
  [1.4, 0.9],
  [-1.2, 1.1],
  [0.8, -1.5],
  [-1.5, -0.8],
] as const;

/** 頭の 上に 屋根や 天井が あるか（あれば 高さ）。 */
function roof(list: Iterable<THREE.Mesh>, x: number, z: number): number | null {
  let near = Infinity;
  ray.set(tmp.set(x, 1.6, z), UP);
  ray.far = 12;
  for (const m of list) {
    const hits: THREE.Intersection[] = [];
    const proto = (m as THREE.InstancedMesh).isInstancedMesh
      ? THREE.InstancedMesh.prototype
      : THREE.Mesh.prototype;
    proto.raycast.call(m, ray, hits);
    for (const h of hits) if (Number.isFinite(h.point.y)) near = Math.min(near, h.point.y);
  }
  return Number.isFinite(near) ? near : null;
}

/** (x, z) から (dx, dz) の 所までの 間に かべが あるか（小さい 部屋の かどで、かべの むこうを「外」と 数えない）。 */
function walled(list: Iterable<THREE.Mesh>, x: number, z: number, dx: number, dz: number): boolean {
  const far = Math.hypot(dx, dz);
  if (far === 0) return false;
  ray.set(tmp.set(x, 1.6, z), side.set(dx / far, 0, dz / far));
  ray.far = far;
  for (const m of list) {
    const hits: THREE.Intersection[] = [];
    const proto = (m as THREE.InstancedMesh).isInstancedMesh
      ? THREE.InstancedMesh.prototype
      : THREE.Mesh.prototype;
    proto.raycast.call(m, ray, hits);
    if (hits.length > 0) return true;
  }
  return false;
}

export function SceneLook() {
  const { scene, gl } = useThree();
  const quality = useSettings((s) => s.quality);
  /** 端末の「動きを 減らす」設定。水・葉・花びら・湯気は 全部 lookTime で 動くので、ここで 止める。 */
  const [still] = useState(
    () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true,
  );
  const st = useRef({
    next: 0,
    count: -1,
    still: 0,
    ready: false,
    ax: 1e9,
    az: 1e9,
    ex: 1e9,
    ez: 1e9,
    /** つぎに 写す うつりこみの 面（6 は おわり）。 */
    face: 6,
    mirror: false,
    ao: null as [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget] | null,
    /** うつりこみの 絵 2つ（見せて いる 物と、つぎに 写す 物）。 */
    env: null as [THREE.WebGLCubeRenderTarget, THREE.WebGLCubeRenderTarget] | null,
    cube: null as THREE.CubeCamera | null,
    sky: 0,
  });

  useLayoutEffect(() => {
    if (isDevTools) Object.assign(window, { __look: look, __scene: scene, __gl: gl });
    const s = st.current;
    const ctx = gl.getContext();
    const ext = ctx.getExtension("WEBGL_debug_renderer_info");
    const name = ext ? (ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL) as unknown) : undefined;
    const software = typeof name === "string" && pickQuality({ renderer: name }) === "low";
    s.mirror = !(software && quality === "low");
    return () => {
      clearLook();
      s.ready = false;
      s.count = -1;
      s.still = 0;
      s.ax = s.ex = 1e9;
      s.face = 6;
      s.env?.forEach((t) => t.dispose()); // 画質で 大きさが ちがう
      s.env = null;
    };
  }, [gl, quality, scene]);

  useEffect(
    () => () => {
      const s = st.current;
      s.ao?.forEach((t) => t.dispose());
      s.ao = null;
    },
    [],
  );

  useFrame((state, dt) => {
    const s = st.current;
    look.lookTime.value = still ? STILL_AT : state.clock.elapsedTime % 1000;
    if (s.ready) {
      const step = Math.min(dt, 0.1) / FADE_S;
      const a = look.lookAoAt.value;
      a.w = Math.min(AO_STRENGTH, a.w + step);
      const e = look.lookEnvAt.value;
      if (look.lookEnv.value !== blank) e.w = Math.min(1, e.w + step);
    }

    // うつりこみは 1こまに 1面ずつ。見せて いない 方の 絵へ 写し、6面 そろったら 入れかえる（つやが 消えない）
    if (s.face < 6 && s.env && s.cube) {
      const [, to] = s.env;
      const at = look.lookEnvAt.value;
      const shown = at.w;
      at.w = 0;
      const hidden: THREE.Object3D[] = [];
      scene.traverseVisible((o) => {
        if (o.userData.person) hidden.push(o);
      });
      hidden.forEach((o) => (o.visible = false));
      const cam = s.cube.children[s.face] as THREE.PerspectiveCamera;
      to.texture.generateMipmaps = s.face === 5;
      aside(gl, () => {
        gl.setRenderTarget(to, s.face);
        gl.render(scene, cam);
      });
      hidden.forEach((o) => (o.visible = true));
      at.w = shown;
      s.face += 1;
      if (s.face === 6) {
        s.env.reverse();
        look.lookEnv.value = to.texture;
        at.set(s.cube.position.x, s.cube.position.y, s.cube.position.z, shown);
      }
    }

    const now = state.clock.elapsedTime;
    if (now < s.next) return;
    s.next = now + SCAN_S;

    // 物が 出そろうまで 待つ
    const list: THREE.Mesh[] = [];
    const visit = (o: THREE.Object3D) => {
      if (!o.visible || o.userData.noShadow || o.userData.moves) return;
      if (solid(o)) list.push(o);
      for (const c of o.children) visit(c);
    };
    visit(scene);
    if (list.length !== s.count) {
      s.count = list.length;
      s.still = 0;
    } else if (s.still < 2) s.still += 1;
    const settled = s.still === 2;
    if (settled) s.still = 3;
    if (!s.ready && !settled) return;
    // 明かりは 物の 数が 変わらなくても つく・消える
    const sky = readLights(scene);
    if (sky !== null) {
      if (Math.abs(sky - s.sky) > 0.3) s.ex = 1e9;
      s.sky = sky;
    }
    const px = player.pos.x;
    const pz = player.pos.z;
    const farA = Math.hypot(px - s.ax, pz - s.az) > AO_FAR;
    const farE = Math.hypot(px - s.ex, pz - s.ez) > ENV_FAR;
    if (!settled && !farA && !farE) return;

    if (settled || farA) {
      s.ao ??= [target(AO_SIZE), target(AO_SIZE, true)];
      const [sharp, half] = s.ao;
      const h = AO_SPAN / 2;
      // 地面から 10cm までは 見ない（歩道の 段や、床の 上の 敷物を「物の 下」と まちがえない）
      const cam = new THREE.OrthographicCamera(-h, h, h, -h, 0.1, 2.25);
      cam.position.set(px, 0, pz);
      // 下から 上を 見る。絵の 上が −z、右が ＋x に なる ように、左右を 入れかえる
      cam.up.set(0, 0, -1);
      cam.lookAt(px, 1, pz);
      cam.left = h;
      cam.right = -h;
      cam.updateProjectionMatrix();
      cam.layers.set(LAYER);
      for (const m of list) m.layers.enable(LAYER);
      const over = scene.overrideMaterial;
      const back = scene.background;
      aside(gl, () => {
        gl.setClearColor(0x000000, 1);
        scene.overrideMaterial = heightMaterial;
        scene.background = null;
        gl.setRenderTarget(sharp);
        gl.render(scene, cam);
        scene.overrideMaterial = over;
        scene.background = back;
        const u = blurMaterial.uniforms;
        u.map!.value = sharp.texture;
        (u.dir!.value as THREE.Vector2).set(1 / AO_SIZE, 0);
        gl.setRenderTarget(half);
        gl.render(quad, quadCam);
        u.map!.value = half.texture;
        (u.dir!.value as THREE.Vector2).set(0, 1 / AO_SIZE);
        gl.setRenderTarget(sharp);
        gl.render(quad, quadCam);
      });
      for (const m of list) m.layers.disable(LAYER);
      look.lookAo.value = sharp.texture;
      const w = s.ready ? look.lookAoAt.value.w : 0;
      look.lookAoAt.value.set(px, pz, 1 / AO_SPAN, w);
      s.ax = px;
      s.az = pz;
    }

    if (settled) {
      // 1本だけだと、店の 前の 大きい 傘の 下でも「へやの 中」に なる。まわりも 見て 決める
      const tops: number[] = [];
      let open = 0;
      for (const [dx, dz] of AROUND) {
        const y = roof(list, px + dx, pz + dz);
        if (y !== null) tops.push(y);
        else if (!walled(list, px, pz, dx, dz)) open += 1;
      }
      const top = tops.length > open ? Math.max(...tops) : null;
      const b = useLayout.getState().bounds;
      const wide = b ? 0.6 : 40;
      look.lookBoxA.value.set((b?.minX ?? px) - wide, -0.05, (b?.minZ ?? pz) - wide);
      look.lookBoxB.value.set(
        (b?.maxX ?? px) + wide,
        top ?? (b ? b.maxY + 0.4 : 30),
        (b?.maxZ ?? pz) + wide,
      );
      look.lookWind.value = top === null ? 1 : 0;
      look.lookFloor.value.x = top === null ? 0.3 : 1;
    }

    if (s.mirror && s.face >= 6 && (farE || (settled && !s.ready))) {
      const size = quality === "low" ? ENV_SIZE_LOW : ENV_SIZE;
      s.env ??= [mirrorTarget(size), mirrorTarget(size)];
      if (!s.cube) {
        s.cube = new THREE.CubeCamera(0.2, 200, s.env[0]);
        s.cube.coordinateSystem = gl.coordinateSystem;
        s.cube.updateCoordinateSystem();
      }
      s.cube.position.set(px, 1.25, pz);
      s.cube.updateMatrixWorld();
      s.face = 0;
      s.ex = px;
      s.ez = pz;
    }
    s.ready = true;
  });

  return null;
}
