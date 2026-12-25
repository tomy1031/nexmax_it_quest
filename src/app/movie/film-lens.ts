import { advance, type RootState } from "@react-three/fiber";
import { BloomEffect, Effect, EffectPass, ShaderPass } from "postprocessing";
import * as THREE from "three";
import { ramp } from "@/app/movie/film-time";
import { makeCanvas } from "@/factory/text-canvas";

/**
 * 動画の レンズ（開発用。/factory?film= の 時だけ 読む）。1コマの 作り方:
 *   1. 時間を 少しずつ、カメラを 1画素の 中で 少しずつ ずらして 何回か 描き、重ねる（動きの ぶれ・ふちの なめらかさ）。
 *      重ねる 時に、くっきりの 層・遠くの 層・手前の 層に 分ける（人の ふちに 後ろの ぼけが 混ざらない）
 *   2. 遠くの 層と 手前の 層を ぼかして もどす（ピント）
 *   3. 光の にじみ・色の 調子・ふちの 陰（postprocessing）
 */

type Vec3 = [number, number, number];
type At<T> = T | ((t: number) => T);
/** 場面ごとの 写り方。長さは m、ぼけは 900px の 高さの ときの px。 */
type Lens = {
  /** ピントの 合う 所（人の 顔・町）。 */
  at: At<Vec3>;
  /** そこから 何m 後ろ・手前まで くっきり 見えるか。front が 無い 場面は、手前を ぼかさない。 */
  behind: number;
  front?: number;
  /** 物が 速く 動く 間の、重ねる 回数（書かなければ カメラの 速さで 決める）。 */
  shots?: (t: number) => number;
  /** 光の 入る 穴の 大きさ（とても 遠い 所の ぼけの 半径）。0 は ぼかさない。 */
  open: At<number>;
  /** 光の にじみ: 強さ・どの 明るさから・広がり。 */
  glow: number;
  glowFrom?: number;
  glowWide?: number;
  /** 暗い 所・明るい 所に かける 色。 */
  shade: Vec3;
  light: Vec3;
  /** 色の こさ（1 = そのまま）。 */
  rich?: number;
  /** ふちの 陰（0〜1）。 */
  edge: number;
  /** 左右に 分けた 場面の、画面の 中の 場所 [左はし, 幅]。 */
  half?: [number, number];
};

/** 夜の 大阪: 暗い 所は 紺、明るい 所は 電球の 色。 */
const NIGHT_TONE: Pick<Lens, "shade" | "light" | "rich"> = {
  shade: [0.96, 0.97, 1.06],
  light: [1.05, 1.0, 0.93],
  rich: 1.05,
};
const ROOM: Omit<Lens, "half"> = {
  at: [0, 0.95, -0.2],
  behind: 0.3,
  open: 44,
  glow: 0.45,
  glowFrom: 0.55,
  shade: [1.02, 0.97, 1.0],
  light: [1.05, 1.0, 0.93],
  edge: 0.42,
};
const PHONE: Omit<Lens, "half"> = {
  at: [0, 0, -0.62],
  behind: 0.5,
  open: 9,
  glow: 0.35,
  glowFrom: 0.55,
  shade: [1, 1, 1.02],
  light: [1.01, 1, 0.99],
  edge: 0.05,
};
/** 場面の 名前は film-shots.tsx の FILM_SHOTS と 同じ。 */
const LENSES: Record<string, Lens> = {
  "room-f": { ...ROOM, half: [0, 0.5] },
  "room-m": { ...ROOM, half: [0.5, 0.5] },
  "phone-f": { ...PHONE, half: [0, 0.5] },
  "phone-m": { ...PHONE, half: [0.5, 0.5] },
  // 観覧車・塔・城の 形が 分かる くらいに ぼかす
  pair: {
    ...NIGHT_TONE,
    at: [0, 1.2, 0],
    behind: 0.4,
    open: 9,
    glow: 0.5,
    glowFrom: 0.62,
    edge: 0.4,
  },
  // 言葉の ページは 全部 くっきり。町が 立つ 時は、小さい 模型を 近くで 見る ように 手前と 奥を ぼかす
  book: {
    // 丸い 町に なったら、いちばん 手前の 面に 合わせる
    at: (t) => [0, 0.4 + ramp(t, 7.6, 10), 2.3 * ramp(t, 7.6, 9.4)],
    behind: 1.1,
    front: 1.2,
    open: (t) => 16 * ramp(t, 4.3, 5.6),
    // ページを めくる 間
    shots: (t) => ((t > 0.95 && t < 1.65) || (t > 2.25 && t < 2.95) ? 10 : 0),
    glow: 0.12,
    glowFrom: 0.85,
    shade: [1.02, 0.99, 1.03],
    light: [1.01, 1, 0.98],
    edge: 0.16,
  },
  "globe-day": {
    at: [0, 0.2, 1.2],
    behind: 1.4,
    front: 1.4,
    open: (t) => 14 * (1 - ramp(t, 3.9, 4.6)),
    glow: 0.12,
    glowFrom: 0.85,
    shade: [1.02, 1, 1.05],
    light: [1.01, 1, 0.99],
    edge: 0.12,
  },
  please: {
    at: [1.0, 1.0, -0.6],
    behind: 0.9,
    open: 15,
    glow: 0.16,
    glowFrom: 0.8,
    shade: [1.03, 0.99, 1.0],
    light: [1.02, 1, 0.96],
    edge: 0.18,
  },
  "first-light": {
    ...NIGHT_TONE,
    at: [0, 0.3, 1.5],
    behind: 0.7,
    open: 9,
    glow: 1.2,
    glowFrom: 0.36,
    edge: 0.36,
  },
  // 人の 話を 聞く 間だけ、後ろの 画面が やわらかく なる
  work: {
    at: [0, 1.1, 0.1],
    behind: 0.6,
    open: (t) => 16 * (ramp(t, 2.3, 3.1) - ramp(t, 9.0, 9.8)),
    glow: 0.12,
    glowFrom: 0.8,
    shade: [1.02, 1, 1.04],
    light: [1.02, 1, 0.97],
    edge: 0.14,
  },
  finale: {
    ...NIGHT_TONE,
    at: [0, 0.3, 1.5],
    behind: 0.7,
    open: 0,
    shots: (t) => (t > 3.1 && t < 5.7 ? 11 : 0),
    glow: 1.0,
    glowFrom: 0.4,
    edge: 0.34,
  },
  promise: {
    ...NIGHT_TONE,
    at: [0, 1.0, 0],
    behind: 0.4,
    open: 12,
    glow: 0.5,
    glowFrom: 0.62,
    edge: 0.4,
  },
  merge: {
    at: [0, 0.9, 0],
    behind: 1,
    open: 0,
    glow: 0.15,
    glowFrom: 0.75,
    shade: [1, 1, 1.03],
    light: [1.01, 1, 0.98],
    edge: 0.14,
  },
};

/** 1コマの 間に シャッターが 開いて いる 長さ（秒）。 */
const SHUTTER = 0.55 / 24;
/** いちばん 大きい ぼけの 半径（900px の 高さの とき）。 */
const MAX_BLUR = 18;

/** 1コマに 描く 回数の 上限。 */
const MAX_SHOTS = 16;

const VERT = `out vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,1.,1.); }`;
/** 1回 描いた 絵を、ピントからの 遠さで 層に 分けて 足す。uClip は カメラの near・far、uKeep は くっきり 見える 手前・奥（m）。 */
const SPLIT = `
layout(location=0) out vec4 oSharp;
layout(location=1) out vec4 oFar;
#ifdef NEAR
layout(location=2) out vec4 oNear;
layout(location=3) out vec4 oNearSize;
#endif
in vec2 vUv;
uniform sampler2D uShot, uDepth;
uniform vec2 uClip, uKeep;
uniform float uOpen, uMax, uWeight;
void main(){
  vec3 c = texture(uShot, vUv).rgb;
  c = mix(c/12.92, pow((c+.055)/1.055, vec3(2.4)), step(.04045, c));
  float d = uClip.x*uClip.y / (uClip.y - texture(uDepth, vUv).r*(uClip.y-uClip.x));
  float far = min(uMax, uOpen*max(0., 1.-uKeep.y/d));
  float mf = smoothstep(.4, 1.8, far);
  oSharp = vec4(c*(1.-mf), mf*far)*uWeight;
  oFar = vec4(c, 1.)*mf*uWeight;
#ifdef NEAR
  float near = min(uMax, uOpen*max(0., uKeep.x/d-1.));
  float mn = smoothstep(.4, 1.8, near);
  oNear = vec4(c, 1.)*mn*uWeight;
  oNearSize = vec4(mn*near)*uWeight;
#endif
}`;
/** 半分の 大きさに して、ぼけの 半径を まわりまで 広げる。 */
const SHRINK = `
layout(location=0) out vec4 oColor;
layout(location=1) out vec4 oSize;
in vec2 vUv;
uniform sampler2D uLayer, uSize;
uniform vec2 uPx;
void main(){
  oColor = texture(uLayer, vUv);
  float r = 0., own = 0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 at = vUv + vec2(x,y)*uPx*3.;
    float s = texture(uSize, at).a / max(texture(uLayer, at).a, 1e-3);
    r = max(r, s); if(x==0&&y==0) own = s;
  }
  oSize = vec4(own, r, 0., 1.);
}`;
/** 丸い 穴の ぼけ。明るい 所は 少し 重く して、光が 丸く 見える ように する。手前の ぼけは 外へ はみ出すので、いつも いちばん 広く さがす。 */
const BLUR = `
out vec4 oColor;
in vec2 vUv;
uniform sampler2D uLayer, uSize;
uniform vec2 uPx;
uniform float uNear, uMax;
void main(){
  float r = mix(texture(uSize, vUv).g, uMax, uNear);
  vec4 sum = texture(uLayer, vUv)*(1.-uNear);
  if(r > .5) for(int i=1;i<TAPS;i++){
    float k = sqrt(float(i)/float(TAPS))*r;
    float a = float(i)*2.39996;
    vec2 at = vUv + vec2(cos(a),sin(a))*k*uPx;
    vec4 c = texture(uLayer, at);
    float s = texture(uSize, at).r;
    float w = clamp(s - k + 1.5, 0., 1.);
    sum += c*w*mix(1.+1.6*dot(c.rgb, vec3(.3,.59,.11)), r*r/(max(s*s,1.)*float(TAPS)), uNear);
  }
  oColor = sum / mix(1., max(1., sum.a), uNear);
}`;
const JOIN = `
out vec4 oColor;
in vec2 vUv;
uniform sampler2D uSharp, uFar, uFarBlur, uNearBlur;
void main(){
  vec3 c = texture(uSharp, vUv).rgb;
  float a = texture(uFar, vUv).a;
  vec4 f = texture(uFarBlur, vUv);
  c += a * f.rgb / max(f.a, 1e-4);
#ifdef NEAR
  vec4 n = texture(uNearBlur, vUv);
  c = c*(1.-clamp(n.a, 0., 1.)) + n.rgb;
#endif
  oColor = vec4(c, 1.);
}`;

/** 色の 調子と ふちの 陰。暗い 所・明るい 所に 少しだけ 色を かけ、画面の すみを むらさきに 寄せる。 */
class LookEffect extends Effect {
  constructor(lens: Lens) {
    super(
      "FilmLook",
      `uniform vec3 uShade, uLight; uniform float uEdge, uRich; uniform vec2 uHalf;
      void mainImage(const in vec4 i, const in vec2 uv, out vec4 o){
        vec3 c = i.rgb;
        float l = dot(c, vec3(.2126,.7152,.0722));
        c *= mix(uShade, uLight, smoothstep(.0,.8,sqrt(l)));
        c = max(vec3(0.), mix(vec3(l), c, uRich));
        vec2 p = (vec2(uv.x*uHalf.y+uHalf.x, uv.y)-.5)*vec2(1.9,1.7);
        c *= mix(vec3(1.), vec3(.42,.36,.62), uEdge*smoothstep(.45,1.35,length(p)));
        o = vec4(c, 1.);
      }`,
      {
        uniforms: new Map<string, THREE.Uniform>([
          ["uShade", new THREE.Uniform(new THREE.Vector3(...lens.shade))],
          ["uLight", new THREE.Uniform(new THREE.Vector3(...lens.light))],
          ["uEdge", new THREE.Uniform(lens.edge)],
          ["uRich", new THREE.Uniform(lens.rich ?? 1)],
          ["uHalf", new THREE.Uniform(new THREE.Vector2(...(lens.half ?? [0, 1])))],
        ]),
      },
    );
  }
}

/** 明るさを 細かく おぼえる 絵。 */
const layers = (w: number, h: number, count: number) =>
  new THREE.WebGLRenderTarget(w, h, {
    count,
    type: THREE.HalfFloatType,
    depthBuffer: false,
    generateMipmaps: false,
  });
const shader = (fragmentShader: string, names: string[], defines = {}, add = false) =>
  new ShaderPass(
    new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: VERT,
      fragmentShader,
      defines,
      uniforms: Object.fromEntries(names.map((n) => [n, { value: null }])),
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      ...(add
        ? {
            blending: THREE.CustomBlending,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.OneFactor,
          }
        : { blending: THREE.NoBlending }),
    }),
  );
const halton = (i: number, b: number) => {
  let f = 1;
  let r = 0;
  for (let n = i; n > 0; n = Math.floor(n / b)) {
    f /= b;
    r += f * (n % b);
  }
  return r;
};

/** 画面の すみが 1コマの シャッターの 間に 何 px 動くか（カメラの 動き だけ）。 */
class Pan {
  private last = new THREE.Matrix4();
  private at = -99;
  private p = new THREE.Vector3();
  private q = new THREE.Vector3();
  px(cam: THREE.PerspectiveCamera, t: number, focus: number, H: number) {
    cam.updateMatrixWorld();
    const dt = t - this.at;
    let far = 0;
    for (const [x, y] of dt > 0 && dt < 0.2 ? CORNERS : []) {
      this.p.set(x!, y!, 0.5).unproject(cam).sub(cam.position);
      this.p.multiplyScalar(focus / this.p.dot(cam.getWorldDirection(this.q))).add(cam.position);
      this.q.copy(this.p).project(cam);
      this.p.applyMatrix4(this.last);
      far = Math.max(far, Math.hypot((this.p.x - this.q.x) * cam.aspect, this.p.y - this.q.y));
    }
    this.last.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.at = t;
    return (far * (H / 2) * SHUTTER) / Math.max(dt, 1e-3);
  }
}
const CORNERS = [
  [-0.8, -0.8],
  [0.8, 0.8],
  [-0.8, 0.8],
];

const eye = new THREE.Vector3();
const to = new THREE.Vector3();
/** ピントを 合わせる 所までの、カメラの 向きに はかった 遠さ（m）。 */
const reach = (cam: THREE.Camera, at: Vec3) =>
  to
    .set(...at)
    .sub(cam.position)
    .dot(cam.getWorldDirection(eye));

/** 場面 id の レンズを 作る。返す 式に 秒を わたすと、その 1コマの 絵（JPEG）が 返る。samples は 重ねる 回数（0 は 時間を 進める だけ）。 */
export function openLens(id: string, { gl, get }: Pick<RootState, "gl" | "get">) {
  const lens = LENSES[id] ?? LENSES["globe-day"]!;
  const near = lens.front !== undefined;
  const { width: W, height: H } = gl.domElement;
  const px = H / 900;
  const max = MAX_BLUR * px;

  const shot = new THREE.WebGLRenderTarget(W, H, {
    depthTexture: new THREE.DepthTexture(W, H),
    colorSpace: THREE.SRGBColorSpace,
    generateMipmaps: false,
  });
  // 画面に じかに 描く 時と 同じ 色・同じ 重なり方に する（three は この 印の ある 所へは 画面と 同じ 色で 描く）
  shot.texture.internalFormat = "RGBA8";
  Object.assign(shot, { isXRRenderTarget: true });
  const tiny = new THREE.WebGLRenderTarget(8, 8);
  const sum = layers(W, H, near ? 4 : 2);
  const [w2, h2] = [Math.round(W / 2), Math.round(H / 2)];
  const small = layers(w2, h2, 2);
  const blurs = [layers(w2, h2, 1), layers(w2, h2, 1)];
  const flat = layers(W, H, 1);

  const defs = near ? { NEAR: "" } : {};
  const split = shader(
    SPLIT,
    ["uShot", "uDepth", "uClip", "uKeep", "uOpen", "uMax", "uWeight"],
    defs,
    true,
  );
  const shrink = shader(SHRINK, ["uLayer", "uSize", "uPx"]);
  const blur = shader(BLUR, ["uLayer", "uSize", "uPx", "uNear", "uMax"], { TAPS: 44 });
  const join = shader(JOIN, ["uSharp", "uFar", "uFarBlur", "uNearBlur"], defs);
  const bloom = new BloomEffect({
    luminanceThreshold: lens.glowFrom ?? 0.62,
    luminanceSmoothing: 0.3,
    intensity: lens.glow,
    radius: lens.glowWide ?? 0.78,
    levels: 7,
  });
  const finish = new EffectPass(get().camera, bloom, new LookEffect(lens));
  finish.initialize(gl, false, THREE.HalfFloatType);
  finish.setSize(W, H);
  finish.renderToScreen = true;

  const run = (pass: ShaderPass, out: THREE.WebGLRenderTarget, values: Record<string, unknown>) => {
    const u = (pass.fullscreenMaterial as THREE.ShaderMaterial).uniforms;
    for (const [k, v] of Object.entries(values)) u[k]!.value = v;
    pass.render(gl, null, out);
  };
  const blurLayer = (
    layer: THREE.Texture,
    size: THREE.Texture,
    out: THREE.WebGLRenderTarget,
    front: boolean,
  ) => {
    const uPx = new THREE.Vector2(1 / W, 1 / H);
    run(shrink, small, { uLayer: layer, uSize: size, uPx });
    const [uLayer, uSize] = small.textures;
    run(blur, out, { uLayer, uSize, uPx, uNear: front ? 1 : 0, uMax: max });
  };

  const pan = new Pan();
  const focusAt = (cam: THREE.Camera, t: number) =>
    reach(cam, typeof lens.at === "function" ? lens.at(t) : lens.at);

  return async (t: number, samples = 5): Promise<string> => {
    // 時間を 前へ もどす 時（はじめの -2秒など）は、間の 時間を 0に する（引き算が マイナスに なると、人の 体が あばれる）
    const { clock } = get();
    if (t < clock.elapsedTime) clock.elapsedTime = t;
    // 時間を 進めて、React の 部品を 入れかえる（絵は 使わないので、小さい 絵に 描く）
    gl.setRenderTarget(tiny);
    advance(t);
    await new Promise((r) => setTimeout(r, 0));
    const cam = get().camera as THREE.PerspectiveCamera;
    const speed = pan.px(cam, t, Math.max(0.3, focusAt(cam, t)), H);
    if (samples < 1) return "";
    // カメラが 速く 動く コマは、残像が とびとびに ならない ように 回数を ふやす
    const n = Math.round(
      Math.min(MAX_SHOTS, Math.max(samples, lens.shots?.(t) ?? 0, speed / (5 * px))),
    );
    gl.autoClear = false;
    gl.setRenderTarget(sum);
    gl.setClearColor(0, 0);
    gl.clear();
    let open = 0;
    for (let i = 0; i < n; i += 1) {
      const at = t + (SHUTTER * i) / n;
      cam.setViewOffset(W, H, halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5, W, H);
      gl.autoClear = true;
      gl.setRenderTarget(shot);
      advance(at);
      gl.autoClear = false;
      const focus = focusAt(cam, at);
      open = typeof lens.open === "function" ? lens.open(at) : lens.open;
      run(split, sum, {
        uShot: shot.texture,
        uDepth: shot.depthTexture,
        uClip: new THREE.Vector2(cam.near, cam.far),
        uKeep: new THREE.Vector2(Math.max(0, focus - (lens.front ?? 0)), focus + lens.behind),
        uOpen: open * px,
        uMax: max,
        uWeight: 1 / n,
      });
    }
    cam.clearViewOffset();
    const [sharp, far, nearLayer, nearSize] = sum.textures;
    if (open > 0.01) {
      blurLayer(far!, sharp!, blurs[0]!, false);
      if (near) blurLayer(nearLayer!, nearSize!, blurs[1]!, true);
    }
    run(join, flat, {
      uSharp: sharp,
      uFar: far,
      uFarBlur: open > 0.01 ? blurs[0]!.texture : far,
      uNearBlur: open > 0.01 ? blurs[1]!.texture : (nearLayer ?? null),
    });
    finish.render(gl, flat, null, 0);
    gl.setRenderTarget(null);
    gl.autoClear = true;
    return save(gl.domElement);
  };
}

/** 画面の 絵を JPEG に する（すける 所の 無い 絵に 写してから）。 */
let copy: ReturnType<typeof makeCanvas> | null = null;
function save(from: HTMLCanvasElement) {
  copy ??= makeCanvas(from.width, from.height);
  copy[1].drawImage(from, 0, 0);
  return copy[0].toDataURL("image/jpeg", 0.96);
}
