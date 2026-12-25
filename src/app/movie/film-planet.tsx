import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { PLANET_RADIUS } from "@/three/planet/planet-layout";
import { LIGHT } from "@/three/planet/light";
import { scenery } from "@/three/planet/RiverTown";
import { signAtlas } from "@/three/planet/signs";

/**
 * 動画の 町（ステージ選択の 地球儀と 同じ 形）。頂点を「経度・緯度・高さ」に 直して おき、
 *   bend 0 = 平らな 紙の 地図、1 = 丸い 町
 *   grow 0 = 紙に 描いた 絵、1 = 建物が 立ち上がった 町（真ん中から 外へ 広がる）
 *   ink  0 = 鉛筆の 線、1 = 色が ついた 町
 *   light 0 = 夜の 暗い 町、1 = 全部の 窓に 明かり（区画ごとに 1つずつ つく）
 * の 4つで 形と 色を 変える。
 */
export type PlanetState = { bend: number; grow: number; ink: number; light: number };

type Uniforms = Record<"uBend" | "uGrow" | "uInk" | "uLight" | "uTime", { value: number }>;

/** 三角形ごとに 経度を つなげて、開いた ときに 端で 絵が のびない ように する。 */
function unroll(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  const p = g.getAttribute("position");
  const geo = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) {
    let cx = 0;
    let cz = 0;
    for (let k = 0; k < 3; k += 1) {
      cx += p.getX(i + k);
      cz += p.getZ(i + k);
    }
    const mid = Math.atan2(cx, cz);
    for (let k = 0; k < 3; k += 1) {
      const x = p.getX(i + k);
      const y = p.getY(i + k);
      const z = p.getZ(i + k);
      const r = Math.hypot(x, y, z);
      let lon = Math.hypot(x, z) < 1e-4 ? mid : Math.atan2(x, z);
      if (lon - mid > Math.PI) lon -= Math.PI * 2;
      if (lon - mid < -Math.PI) lon += Math.PI * 2;
      geo[(i + k) * 3] = lon;
      geo[(i + k) * 3 + 1] = Math.asin(THREE.MathUtils.clamp(y / r, -1, 1));
      geo[(i + k) * 3 + 2] = r - PLANET_RADIUS;
    }
  }
  g.setAttribute("aGeo", new THREE.BufferAttribute(geo, 3));
  return g;
}

const VERT_HEAD = `
attribute vec3 aGeo;
uniform float uBend; uniform float uGrow;
varying vec2 vLL; varying float vFar; varying float vTall; varying vec3 vBall; varying vec3 vView;
vec3 bent(vec3 g){
  float far = length(vec2(g.x, g.y*1.6))/3.6;
  vFar = far; vLL = g.xy; vTall = g.z;
  float k = clamp((uGrow*1.7 - far)/0.55, 0.0, 1.0);
  float y = k-1.0; float up = k<=0.0 ? 0.0 : 1.0 + 2.6*y*y*y + 1.6*y*y;
  float h = g.z>0.0 ? g.z*up : g.z;
  if(uBend>0.999){ return vec3(cos(g.y)*sin(g.x), sin(g.y), cos(g.y)*cos(g.x))*(R+h); }
  float b = max(uBend, 0.003); float rb = R/b;
  float lo = g.x*b; float la = g.y*b;
  return vec3(cos(la)*sin(lo), sin(la), cos(la)*cos(lo))*(rb+h) - vec3(0.0,0.0,rb-R*uBend);
}
`;
const FRAG_HEAD = `
uniform float uBend; uniform float uInk; uniform float uLight; uniform float uNight; uniform float uTime; uniform float uHaze;
varying vec2 vLL; varying float vFar; varying float vTall; varying vec3 vBall; varying vec3 vView;
float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
`;
/**
 * 南の 海は、紙の 上では 出さず、町が 丸く なるに つれて 出す。
 * 昼の 町は、丸く なるに つれて 日なたと 日かげが つく（ステージ選択の 地球儀と 同じ 光）。
 */
const FRAG_BODY = `
if(uBend<0.98 && abs(vLL.y)>1.5) discard;
if(vLL.y < mix(-0.62, -1.6, smoothstep(0.03, 0.6, uBend))) discard;
#include <opaque_fragment>
{
  vec3 c = gl_FragColor.rgb;
  if(uNight>0.5){
    float glow = smoothstep(0.42, 0.62, c.r) ;
    vec2 cell = floor(vLL*vec2(6.5,7.5));
    float at = 0.04 + 0.9*hash2(cell);
    float pool = 1.0-smoothstep(0.1, 0.5, length(fract(vLL*vec2(6.5,7.5))-0.5));
    float on = smoothstep(at, at+0.02, uLight)*mix(pool, 1.0, smoothstep(0.02, 0.06, vTall));
    float flash = on*(1.0-smoothstep(at+0.02, at+0.10, uLight));
    vec3 off = c*vec3(0.12,0.17,0.32);
    c = mix(c*mix(0.62,1.0,on), mix(off, c*(1.05+flash*0.9), on), glow);
    c += vec3(1.0,0.72,0.3)*flash*0.10;
    c = mix(c, c*vec3(1.35,1.18,0.95)+vec3(0.05,0.03,0.0), on*0.8);
  }
  if(uNight<0.5 && uBend>0.0){
    gl_FragColor.rgb = c;
    ${LIGHT}
    c = mix(c, gl_FragColor.rgb, uBend);
  }
  float ik = clamp((uInk*1.8 - vFar)/0.5, 0.0, 1.0);
  float lum = dot(c, vec3(0.3,0.59,0.11));
  vec3 pencil = mix(vec3(0.20,0.17,0.24), vec3(0.93,0.87,0.74), smoothstep(0.02,0.62,lum));
  gl_FragColor.rgb = mix(pencil, c, ik);
}
`;

function filmMaterial(
  u: Uniforms,
  night: boolean,
  o: THREE.MeshBasicMaterialParameters,
  haze = 0.13,
): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false, ...o });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, { uNight: { value: night ? 1 : 0 }, uHaze: { value: haze } });
    s.vertexShader = s.vertexShader
      .replace(
        "void main() {",
        `const float R=${PLANET_RADIUS.toFixed(4)};${VERT_HEAD}void main() {`,
      )
      .replace("#include <begin_vertex>", "vec3 transformed = bent(aGeo);")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
{ vec4 wp = modelMatrix * vec4(transformed, 1.0); vBall = wp.xyz - modelMatrix[3].xyz; vView = cameraPosition - wp.xyz; }`,
      );
    s.fragmentShader = s.fragmentShader
      .replace("void main() {", `${FRAG_HEAD}void main() {`)
      .replace("#include <opaque_fragment>", FRAG_BODY);
  };
  m.customProgramCacheKey = () => "film-planet";
  return m;
}

export function FilmPlanet({
  night = false,
  state,
}: {
  night?: boolean;
  state: (t: number) => PlanetState;
}) {
  const u = useMemo<Uniforms>(
    () => ({
      uBend: { value: 1 },
      uGrow: { value: 1 },
      uInk: { value: 1 },
      uLight: { value: 1 },
      uTime: { value: 0 },
    }),
    [],
  );
  const parts = useMemo(() => {
    const s = scenery(night, false, "spring");
    const colored = filmMaterial(u, night, { vertexColors: true });
    const list = [s.town, s.water, ...s.buildings.map((b) => b.shape)].map((g) => ({
      geo: unroll(g),
      mat: colored,
    }));
    const ground = unroll(new THREE.SphereGeometry(PLANET_RADIUS, 100, 64));
    list.push({ geo: ground, mat: filmMaterial(u, night, { map: s.surface }, 0.36) });
    list.push({
      geo: unroll(s.foliage.geometry),
      mat: filmMaterial(u, night, {
        map: s.foliage.map,
        vertexColors: true,
        alphaTest: 0.33,
        color: night ? "#909adb" : "#ffffff",
      }),
    });
    // 看板の 絵（走る 人・たこ焼きの のれんなど）
    list.push({
      geo: unroll(s.signs),
      mat: filmMaterial(u, night, { map: signAtlas(), color: night ? "#c9cdf0" : "#ffffff" }),
    });
    return list;
  }, [night, u]);
  useEffect(() => () => parts.forEach((p) => p.geo.dispose()), [parts]);
  const st = useRef(state);
  st.current = state;
  useFrame(({ clock }) => {
    const s = st.current(clock.elapsedTime);
    u.uBend.value = s.bend;
    u.uGrow.value = s.grow;
    u.uInk.value = s.ink;
    u.uLight.value = s.light;
    u.uTime.value = clock.elapsedTime;
  });
  return (
    <>
      {parts.map((p, i) => (
        <mesh key={i} geometry={p.geo} material={p.mat} frustumCulled={false} />
      ))}
    </>
  );
}
