import * as THREE from "three";
import { pastelize, type PastelOpts } from "@/factory/kit";
import { FUWA } from "@/three/avatar/fuwa";

/**
 * アバターの 材質。色は 頂点に 入れるのが 基本（paint()）。同じ 材質の 形は 1つに まとまって 1回で 描ける。
 * 材質を ふやすと 描く 回数が ふえるので、絵の もよう・すける レンズ だけに する。
 */

const matCache = new Map<string, THREE.Material>();

const gradients = new Map<string, THREE.DataTexture>();

/** 陰の だんかい。はだは 明るい まま（あごの下が よごれて 見えない）、服と 髪は 丸みが 分かる くらいに 落とす。 */
const STEPS = {
  skin: [92, 96, 108, 132, 172, 218, 244, 252],
  cloth: [48, 52, 62, 88, 138, 204, 244, 255],
} as const;

export function gradientOf(tone: "cloth" | "hair" | "skin"): THREE.DataTexture {
  const key = tone === "skin" ? "skin" : "cloth";
  const hit = gradients.get(key);
  if (hit) return hit;
  // Three.js の トゥーンは 赤成分だけを 読む
  const d = new Uint8Array(STEPS[key]);
  const g = new THREE.DataTexture(d, d.length, 1, THREE.RedFormat);
  g.minFilter = THREE.LinearFilter;
  g.magFilter = THREE.LinearFilter;
  g.needsUpdate = true;
  gradients.set(key, g);
  return g;
}

/**
 * 強い 光が 当たっても 色あいを 変えない（赤だけ 先に いっぱいに なって、明るい はだが 黄色く 見えるのを 防ぐ）。
 * 白い 服は 白く 光った まま（色の うすい 所には 効かない）。
 */
export function keepHue(m: THREE.Material): void {
  const before = m.onBeforeCompile;
  const key = m.customProgramCacheKey();
  m.customProgramCacheKey = () => key + "-hue";
  m.onBeforeCompile = (shader, renderer) => {
    before.call(m, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
      float hueTop = max(max(outgoingLight.r, outgoingLight.g), outgoingLight.b);
      if (hueTop > .94) {
        float hueHi = max(max(diffuseColor.r, diffuseColor.g), diffuseColor.b);
        float hueLo = min(min(diffuseColor.r, diffuseColor.g), diffuseColor.b);
        vec3 kept = outgoingLight / hueTop * (1.0 - .06 * exp((.94 - hueTop) / .06));
        outgoingLight = mix(outgoingLight, kept, smoothstep(.12, .3, 1.0 - hueLo / max(hueHi, .0001)));
      }
      #include <opaque_fragment>`,
    );
  };
}

/** 服・髪の色の パステル（はだは そのまま。はだの色を白くしない）。 */
const PASTEL_CLOTH: PastelOpts = { lift: 0.02, sat: 1.22, tint: "#fffaf2" };

const PASTEL_HAIR: PastelOpts = { lift: 0.01, sat: 1.18, tint: "#fff7ee" };

/** やわらかい陰（4だん）の素材。色ごとに1つだけ作って、みんなで使う。 */
export function softMaterial(
  color: string,
  vertexColors = false,
  tone: "cloth" | "hair" | "skin" = "skin",
): THREE.Material {
  const key = `${color}|${vertexColors}|${tone}`;
  const hit = matCache.get(key);
  if (hit) return hit;
  const m = new THREE.MeshToonMaterial({
    color,
    gradientMap: gradientOf(tone),
    vertexColors,
    // 髪の みぞで 裏を 向いた 細い 三角から、はだが 点々に もれない ように する
    side: tone === "hair" ? THREE.DoubleSide : THREE.FrontSide,
  });
  if (tone !== "skin") pastelize(m, tone === "hair" ? PASTEL_HAIR : PASTEL_CLOTH);
  if (tone === "hair") {
    // 毛の流れに沿う広い反射と縁の反射。テクスチャや追加の光源は不要。
    const pastel = m.onBeforeCompile;
    const baseKey = m.customProgramCacheKey();
    m.customProgramCacheKey = () => baseKey + "-satin";
    m.onBeforeCompile = (shader, renderer) => {
      pastel.call(m, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
        vec3 eyeDir = normalize(vViewPosition);
        float edge = 1.0 - max(dot(normal, eyeDir), 0.0);
        float highlight = max(dot(normal, normalize(vec3(-.44, .71, .55))), 0.0);
        outgoingLight += vec3(1., .81, .64) * (.064 * pow(highlight, 13.) + .041 * edge * edge);
        #include <opaque_fragment>`,
      );
    };
  }
  if (tone !== "hair") keepHue(m);
  matCache.set(key, m);
  return m;
}

/** ふつうの 部品の 材質（色は 頂点）。 */
export const paint = () => softMaterial("#ffffff", true, "cloth");

/** 見本の つや: 左右の ひたいの 上に、ななめに 切れた 窓の 形（絵の つやの 描き方）。 */
const FUWA_SHINE = `
        {
          float az = atan(vHairAt.x, vHairAt.z);
          float hi = normalize(vHairAt).y + .10 * abs(az);
          float band = smoothstep(.50, .515, hi) * (1.0 - smoothstep(.665, .68, hi));
          float sx = abs(az);
          float win = smoothstep(.40, .415, sx) * (1.0 - smoothstep(1.0, 1.015, sx));
          float cut = abs(fract(sx * 3.4 + hi * .9) - .5);
          win *= smoothstep(.075, .095, cut);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 2.1 + mix(vec3(.16, .09, .045), vec3(.085, .078, .092), dark), band * win * .8);
        }`;

// ── 髪 ─────────────────────────────────────────────
// 頂点の 色の 使い方: r = 明るさ（みぞは 暗い）・g = つやの 強さ（1 = ふつう・0 = なし）・b = 2つ目の 色（hair2）の 量。

const hairMats = new Map<string, THREE.Material>();
/** 髪の 材質。つやは 形の 向きから 出す 1本の 帯（束を またぐ）。むらに ならない ように、頂点の 色では 描かない。 */
export function hairMaterial(color: string, color2 = color): THREE.Material {
  const key = `${color}|${color2}`;
  const hit = hairMats.get(key);
  if (hit) return hit;
  const m = new THREE.MeshToonMaterial({
    color,
    vertexColors: true,
    gradientMap: gradientOf("hair"),
    side: THREE.DoubleSide,
  });
  m.customProgramCacheKey = () => "avatar-hair-d4";
  m.onBeforeCompile = (shader) => {
    shader.uniforms.hair2 = { value: new THREE.Color(color2) };
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "varying vec3 vHairAt;\nvarying vec3 vHairUp;\nvoid main() {")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n vHairAt = position;\n vHairUp = normal;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        "uniform vec3 hair2;\nvarying vec3 vHairAt;\nvarying vec3 vHairUp;\nvoid main() {",
      )
      // dark = 黒い 髪でも 束の 丸みが 読める ように 束の 上だけ 少し 持ち上げる。ring = つやの 帯（頭の まん中から 見た 高さに、面の 向きを 少し まぜる）
      .replace(
        "#include <color_fragment>",
        `
        diffuseColor.rgb = mix(diffuseColor.rgb, hair2, clamp(vColor.b, 0.0, 1.0));
        float hairLum = dot(diffuseColor.rgb, vec3(.3, .59, .11));
        float dark = 1.0 - smoothstep(0.0, .10, hairLum);
        diffuseColor.rgb = diffuseColor.rgb * vColor.r + vec3(.0145, .0112, .0108) * dark * smoothstep(.72, 1.0, vColor.r);
        float lat = mix(normalize(vHairAt).y, normalize(vHairUp).y, .42);
        float ring = smoothstep(.555, .625, lat) * (1.0 - smoothstep(.70, .775, lat));
        float shine = ring * vColor.g * smoothstep(.66, .96, vColor.r) * (.72 + .28 * normalize(vHairAt).z);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.9 + mix(vec3(.085, .060, .046), vec3(.06, .045, .05), dark), shine);
        ${FUWA && location.search.includes("mado") ? FUWA_SHINE : ""}
        ${FUWA ? "diffuseColor.rgb = pow(diffuseColor.rgb, vec3(.93));" : ""}
        float tipK = 1.0 - smoothstep(-.17, .10, vHairAt.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * ${FUWA ? "mix(1.75, 1.3, dark) + mix(vec3(.075, .036, .022), vec3(.008, .007, .009), dark)" : "1.45 + vec3(.055, .028, .016)"}, tipK * .75);`,
      )
      .replace(
        "#include <normal_fragment_begin>",
        // うら返った 細い 面が 点々に 光らない ように、向きは いつも 外がわ
        "#include <normal_fragment_begin>\n normal = normalize(vNormal);",
      )
      .replace(
        "#include <opaque_fragment>",
        `
        float edge = 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0);
        outgoingLight += vec3(1., .90, .82) * (.028 * edge * edge);
        #include <opaque_fragment>`,
      );
  };
  hairMats.set(key, m);
  return m;
}
/** 髪の 頂点の 色。shade = 明るさ、gloss = つや、tip = hair2 の 量。 */
export const hairPaint = (shade: number, gloss = 1, tip = 0) => new THREE.Color(shade, gloss, tip);

// ── もよう ──────────────────────────────────────────

/** もようを 1ます（正方形・くり返す）に 描く 式。何も ぬらない 所は 服の 色が 見える。 */
export type Ink = (
  g: CanvasRenderingContext2D,
  size: number,
  color2: string,
  color: string,
) => void;
const prints = new Map<string, THREE.Material>();
/**
 * もようの 材質。服の 形は 頂点の 色の まま、もようだけを 上に のせる（影も つく）。
 * 貼り方は 式（体の まわりの 角度と 高さ）で 決めるので、部品は uv を 作らなくて よい。
 * o.tile = 1ますの 大きさ（1 = 約 10cm）。
 * もようを 貼る 所は、部品が { print: true } で 知らせる（build.ts が 頂点の 値 print に まわりの くり返しの 数を 入れる。右うでは −）。
 * tile は 0.6・0.8・1.2 だと、胴・うで・足で もようの 大きさが そろう（まわりを 整数で 分けるので）。
 */
export function printMaterial(
  id: string,
  ink: Ink,
  color: string,
  color2: string,
  o: { tile?: number } = {},
): THREE.Material {
  const key = `${id}|${color}|${color2}`;
  const hit = prints.get(key);
  if (hit) return hit;
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d");
  if (g) ink(g, S, color2, color);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const m = new THREE.MeshToonMaterial({
    color: "#ffffff",
    vertexColors: true,
    gradientMap: gradientOf("cloth"),
  });
  pastelize(m, PASTEL_CLOTH);
  const pastel = m.onBeforeCompile;
  m.customProgramCacheKey = () => "avatar-print-3";
  m.onBeforeCompile = (shader, renderer) => {
    // もようは 服の 色が 入った 後、あわい 色に する 前に のせる。
    // うでは 曲がった まん中の 線から、胴は 前の まん中と せなかの まん中から はかる（肩で 細く なる 分は、わきの 腕に かくれる 所で 合わせる）
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
      if (abs(vPrint) > .5) {
        vec3 at = vPrintAt;
        float many = abs(vPrint);
        if (many < 3.5) {
          float q = clamp(-at.y, -.02, .28);
          at.x -= sign(vPrint) * (.62 * q - .012 - 1.85 * q * q);
          at.z -= .24 * q * q;
          many = 2.5;
        } else if (many < 4.5) many = 3.4;
        float turn = atan(at.x, at.z) / 6.2831853;
        float high = many > 7. ? max(0., at.y - .5) : 0.;
        float slim = max(.3, 1. - 28. * high * high);
        float mid = abs(turn) < .25 ? 0. : sign(turn) * .5;
        vec2 uv = vec2((mid + (turn - mid) * slim) * max(1., floor(many / printTile + .5)), at.y * 9.5 / printTile);
        vec2 dx = dFdx(uv);
        vec2 dy = dFdy(uv);
        dx.x -= floor(dx.x + .5);
        dy.x -= floor(dy.x + .5);
        vec4 ink = textureGrad(printMap, uv, dx, dy);
        diffuseColor.rgb = mix(diffuseColor.rgb, ink.rgb, ink.a);
      }`,
    );
    pastel.call(m, shader, renderer);
    shader.uniforms.printMap = { value: tex };
    shader.uniforms.printTile = { value: o.tile ?? 1 };
    shader.vertexShader = shader.vertexShader
      .replace(
        "void main() {",
        "attribute float print;\nattribute vec3 printAt;\nvarying float vPrint;\nvarying vec3 vPrintAt;\nvoid main() {",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n vPrint = print;\n vPrintAt = printAt;",
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      "void main() {",
      "uniform sampler2D printMap;\nuniform float printTile;\nvarying float vPrint;\nvarying vec3 vPrintAt;\nvoid main() {",
    );
  };
  m.userData.print = true;
  prints.set(key, m);
  return m;
}

const glasses = new Map<string, THREE.Material>();
/**
 * レンズ・画面・光る 物の 材質（すける。1つの 小物に 1つ）。頂点の 色の 使い方:
 * r = 白い 光の 量・g = こさ（1 = すけない）・b = 2つ目の 色の 量。glow = 2つ目の 色が 自分で 光る 強さ。
 */
export function glassMaterial(color: string, color2 = color, glow = 0): THREE.Material {
  const key = `${color}|${color2}|${glow}`;
  const hit = glasses.get(key);
  if (hit) return hit;
  const m = new THREE.MeshLambertMaterial({ color, vertexColors: true, transparent: true });
  m.customProgramCacheKey = () => "avatar-glass-1";
  m.onBeforeCompile = (shader) => {
    shader.uniforms.glass2 = { value: new THREE.Color(color2) };
    shader.uniforms.glassGlow = { value: glow };
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "uniform vec3 glass2;\nuniform float glassGlow;\nvoid main() {")
      .replace(
        "#include <color_fragment>",
        `
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, glass2, vColor.b), vec3(1.0), vColor.r);
        diffuseColor.a = vColor.g;
        totalEmissiveRadiance += diffuseColor.rgb * (.25 + glassGlow * vColor.b + .5 * vColor.r);`,
      );
  };
  glasses.set(key, m);
  return m;
}

/**
 * 織った 布（クロマー・ストール・マフラー・バンダナ）。もようは 絵で なく 式で 描くので、近くでも 遠くでも きれい。
 * 頂点の 色の 使い方: r・g = 布の 上の 場所（1 = もよう 1つ分）・b = 明るさ（1 を 足すと、もようの 無い 帯に なる）。
 */
export type Weave = "krama" | "plaid" | "knit" | "dots";
const WEAVES: Record<Weave, string> = {
  // 赤と 白の こまかい 格子: たてと よこの しまが かさなる 所が いちばん こい
  krama: `
    float a = wave(at.x), b = wave(at.y);
    vec3 ink = mix(two, one, (a + b) * .5 + .12 * (a * b - .5 * (a + b)));
    float thread = (line(at.x + .25, .07) + line(at.y + .25, .07)) * .3;
    ink = mix(ink, one * .62, thread * (.35 + .65 * a * b));`,
  // 大きい 格子: 地の 色に、明るい 太い 帯と こい 細い 線
  plaid: `
    float a = line(at.x, .3), b = line(at.y, .3);
    vec3 ink = mix(one, two, (a + b) * .36);
    ink = mix(ink, one * vec3(.5, .4, .36), max(line(at.x + .5, .07), line(at.y + .5, .07)) * .75);
    ink = mix(ink, one * vec3(.5, .4, .36), max(line(at.x, .05), line(at.y, .05)) * .4);`,
  // 編み目: V の 字が たてに つづく
  knit: `
    float c = abs(fract(at.x) - .5) * 2.;
    float v = at.y + c * .45;
    float far = clamp(fwidth(at.y) * 1.6 - .25, 0., 1.);
    float loop = abs(fract(v) - .5) * 2.;
    float k = mix(smoothstep(.0, .55, loop) * (1. - .55 * smoothstep(.72, 1., c)) * (.75 + .25 * smoothstep(0., .22, c)), .82, far);
    vec3 ink = one * mix(.62, 1.06, k);`,
  // みずたま
  dots: `
    vec2 q = fract(at + vec2(floor(at.y) * .5, 0.)) - .5;
    float w = fwidth(at.y) * .8 + .001;
    vec3 ink = mix(two, one, smoothstep(.2 - w, .2 + w, length(q)));`,
};
const weaves = new Map<string, THREE.Material>();
export function weaveMaterial(kind: Weave, color: string, color2 = "#fff8ea"): THREE.Material {
  const key = `${kind}|${color}|${color2}`;
  const hit = weaves.get(key);
  if (hit) return hit;
  const m = new THREE.MeshToonMaterial({
    color: "#ffffff",
    vertexColors: true,
    gradientMap: gradientOf("cloth"),
    side: THREE.DoubleSide,
  });
  pastelize(m, PASTEL_CLOTH);
  const pastel = m.onBeforeCompile;
  m.customProgramCacheKey = () => `avatar-weave-${kind}`;
  m.onBeforeCompile = (shader, renderer) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "void main() {",
        `uniform vec3 one;
        uniform vec3 two;
        float wave(float x) {
          float w = fwidth(x) + .0001;
          return mix(smoothstep(.5 - w, .5 + w, abs(fract(x) - .5) * 2.), .5, clamp(w * 1.6 - .4, 0., 1.));
        }
        float line(float x, float half_) {
          float w = fwidth(x) + .0001;
          return (1. - smoothstep(half_ - w, half_ + w, .5 - abs(fract(x) - .5))) * min(1., half_ * 3. / w);
        }
        void main() {`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        {
          vec2 at = vColor.xy;
          ${WEAVES[kind]}
          float band = step(1.5, vColor.b);
          diffuseColor.rgb = mix(ink, ${kind === "krama" ? "one" : "two"}, band) * (vColor.b - band);
        }`,
      );
    pastel.call(m, shader, renderer);
    shader.uniforms.one = { value: new THREE.Color(color) };
    shader.uniforms.two = { value: new THREE.Color(color2) };
  };
  weaves.set(key, m);
  return m;
}
