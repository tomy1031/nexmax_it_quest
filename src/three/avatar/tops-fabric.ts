import * as THREE from "three";
import { pastelize } from "@/factory/kit";
import { ARM } from "@/three/avatar/body";
import { detailNow } from "@/three/avatar/form";
import { gradientOf } from "@/three/avatar/materials";
import type { PartArgs } from "@/three/avatar/types";

/**
 * 上着の 布の 手ざわり（編み目・デニム・コーデュロイ・しま・つや）。小さい 絵を くり返して、頂点の 色に かける。
 * 1着 = 材質 1つなので、描く 回数は ふえない。もよう（topPattern）を 選んだ 人は、もようの 材質に なる。
 */

/** 1ます（256×256・約 10cm・上下左右に くり返す）を 描く 式。c1・c2 = 服の 2つの 色（しま・チェックだけ 使う）。 */
type Weave = (g: CanvasRenderingContext2D, S: number, c1: string, c2: string) => void;
const TAU = Math.PI * 2;
/** 明るさの 元（この 灰色が 服の 色 そのまま）。 */
const BASE = "#dcdcdc";
const base = (g: CanvasRenderingContext2D, S: number, c = BASE) => {
  g.globalAlpha = 1;
  g.fillStyle = c;
  g.fillRect(0, 0, S, S);
};
/** はしで 切れない ように、となりの ますにも 描く。 */
const around = (S: number, x: number, y: number, draw: (x: number, y: number) => void) => {
  for (const i of [-S, 0, S]) for (const j of [-S, 0, S]) draw(x + i, y + j);
};
const leaf = (
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  turn: number,
  fill: string,
) => {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, TAU);
  g.fill();
};
/** 編み目（V が ならぶ）。n = 横の 数。 */
const stitches = (g: CanvasRenderingContext2D, S: number, n: number, x0 = 0, x1 = S) => {
  const w = S / n;
  const rows = Math.round(n * 1.25);
  const h = S / rows;
  for (let i = 0; i < n; i += 1) {
    const x = (i + 0.5) * w;
    if (x < x0 || x > x1) continue;
    for (let j = -1; j <= rows; j += 1)
      for (const s of [-1, 1])
        leaf(g, x + s * w * 0.235, (j + 0.5) * h, w * 0.2, h * 0.62, s * 0.5, "#e9e9e9");
  }
};
const knit: Weave = (g, S) => {
  base(g, S, "#bdbdbd");
  stitches(g, S, 8);
};
/** なわ編み: ますの はし（正面の まん中）に 1本。間は うら目（小さい つぶ）。 */
const cable: Weave = (g, S) => {
  base(g, S, "#cbcbcb");
  const n = 14;
  const d = S / n;
  for (let i = 0; i < n; i += 1)
    for (let j = 0; j < n; j += 1) {
      const x = (i + 0.5 + (j % 2) * 0.5) * d;
      if (x > S * 0.27 && x < S * 0.73) leaf(g, x, (j + 0.5) * d, d * 0.44, d * 0.32, 0, "#dfdfdf");
    }
  const W = S * 0.19;
  g.fillStyle = "#a6a6a6";
  for (const x of [0, S]) g.fillRect(x - W * 1.16, 0, W * 2.32, S);
  // 同じ 向きに ねじれた 太い 束を 下から 重ねる
  const m = 4;
  const h = S / m;
  for (let j = -1; j <= m; j += 1)
    for (const x of [0, S]) {
      const y = (j + 0.5) * h;
      leaf(g, x, y + h * 0.1, W * 1.06, h * 0.5, -0.62, "#8f8f8f");
      leaf(g, x, y, W * 1.02, h * 0.45, -0.62, "#dcdcdc");
      leaf(g, x - W * 0.08, y - h * 0.1, W * 0.78, h * 0.24, -0.62, "#f4f4f4");
    }
};
/** たての うね（コーデュロイ・リブ）。 */
const wales =
  (n: number, dark: string, light: string): Weave =>
  (g, S) => {
    const w = S / n;
    base(g, S);
    for (let i = 0; i < n; i += 1) {
      const k = g.createLinearGradient(i * w, 0, (i + 1) * w, 0);
      k.addColorStop(0, dark);
      k.addColorStop(0.32, light);
      k.addColorStop(0.66, light);
      k.addColorStop(1, dark);
      g.fillStyle = k;
      g.fillRect(i * w, 0, w + 1, S);
    }
  };
/** きまった 乱数（いつも 同じ 布に なる）。 */
const seeded = (s: number) => () => {
  s = (s * 16807) % 2147483647;
  return s / 2147483647;
};
/** デニム: ななめの あやと、洗った 白い むら。 */
const denim: Weave = (g, S) => {
  base(g, S, "#d2d2d2");
  const r = seeded(7);
  for (let i = 0; i < 26; i += 1) {
    const [x, y, s] = [r() * S, r() * S, 10 + r() * 26];
    g.globalAlpha = 0.09;
    around(S, x, y, (a, b) => leaf(g, a, b, s, s * 1.5, 0, i % 3 ? "#ffffff" : "#9c9c9c"));
  }
  g.lineWidth = 2.6;
  for (let i = -32; i < 64; i += 1) {
    g.globalAlpha = 0.34;
    g.strokeStyle = i % 2 ? "#f6f6f6" : "#a2a2a2";
    g.beginPath();
    g.moveTo(i * 8, S);
    g.lineTo(i * 8 + S / 2, 0);
    g.stroke();
  }
};
/** ふわっと 毛ばだった 布（フリース・厚い ウール）。 */
const wool: Weave = (g, S) => {
  base(g, S);
  const r = seeded(11);
  for (let i = 0; i < 260; i += 1) {
    const [x, y, s] = [r() * S, r() * S, 3 + r() * 5];
    g.globalAlpha = 0.3;
    around(S, x, y, (a, b) => leaf(g, a, b, s, s * 0.7, r() * 3, i % 2 ? "#ffffff" : "#b4b4b4"));
  }
};
/** かのこ（ポロシャツ）。 */
const pique: Weave = (g, S) => {
  base(g, S, "#d0d0d0");
  const n = 14;
  const d = S / n;
  for (let i = 0; i <= n; i += 1)
    for (let j = 0; j < n; j += 1)
      leaf(g, (i + (j % 2) * 0.5) * d, (j + 0.5) * d, d * 0.36, d * 0.36, 0, "#e6e6e6");
};
/** 太い よこの しま。 */
const stripes: Weave = (g, S, c1, c2) => {
  base(g, S, c1);
  g.fillStyle = c2;
  for (let i = 0; i < 2; i += 1) g.fillRect(0, (i + 0.27) * (S / 2), S, S * 0.23);
};
/** ネルシャツの チェック（太い 帯 2色・細い 白い 線）。 */
const flannel: Weave = (g, S, c1, c2) => {
  base(g, S, c1);
  const band = (at: number, w: number, c: string, alpha: number) => {
    g.globalAlpha = alpha;
    g.fillStyle = c;
    g.fillRect(at * S, 0, w * S, S);
    g.fillRect(0, at * S, S, w * S);
  };
  band(0.3, 0.4, c2, 0.62);
  band(0.08, 0.035, "#fff4e2", 0.85);
  band(0.42, 0.02, c1, 0.7);
  band(0.56, 0.02, c1, 0.7);
};
/** アーガイル（ひし形と 細い ななめの 線）。ますの はしが 正面の まん中。 */
const argyle: Weave = (g, S, c1, c2) => {
  base(g, S, c1);
  const dia = (x: number, y: number, c: string) => {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(x, y - S * 0.5);
    g.lineTo(x + S * 0.25, y);
    g.lineTo(x, y + S * 0.5);
    g.lineTo(x - S * 0.25, y);
    g.fill();
  };
  for (const x of [0, S]) dia(x, S * 0.5, c2);
  g.strokeStyle = "#fffaf0";
  g.globalAlpha = 0.75;
  g.lineWidth = 4;
  g.setLineDash([10, 7]);
  for (const x of [-S * 0.5, 0, S * 0.5, S])
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(x + (s < 0 ? S * 0.5 : 0), 0);
      g.lineTo(x + (s < 0 ? 0 : S * 0.5), S);
      g.stroke();
    }
  g.setLineDash([]);
};
/** 綿の やわらかい 目（ほとんど 見えない）。 */
const jersey: Weave = (g, S) => {
  base(g, S, "#d8d8d8");
  const r = seeded(5);
  for (let i = 0; i < 120; i += 1) {
    const [x, y, s] = [r() * S, r() * S, 4 + r() * 9];
    g.globalAlpha = 0.07;
    around(S, x, y, (a, b) => leaf(g, a, b, s * 1.6, s * 0.5, 0, i % 2 ? "#ffffff" : "#b9b9b9"));
  }
};
/** 細い たての 編み目（パーカー・トレーナー）。近くで 見た ときだけ うすく 見える。 */
const fleece: Weave = (g, S) => {
  base(g, S, "#d6d6d6");
  const n = 18;
  const w = S / n;
  for (let i = 0; i < n; i += 1)
    for (let j = 0; j < 20; j += 1)
      for (const s of [-1, 1])
        leaf(g, (i + 0.5) * w + s * w * 0.21, (j + 0.5) * (S / 20), w * 0.17, S / 38, s * 0.3, "#dfdfdf"); // prettier-ignore
};
/** スーツの ななめの 織り（ごく うすく）。 */
const twill: Weave = (g, S) => {
  base(g, S, "#dadada");
  g.lineWidth = 3.2;
  for (let i = -26; i < 26; i += 1) {
    g.strokeStyle = i % 2 ? "#e6e6e6" : "#cfcfcf";
    g.beginPath();
    g.moveTo((i * S) / 26, S);
    g.lineTo((i * S) / 26 + S, 0);
    g.stroke();
  }
};
/** 細い たての しま（シャツ）。 */
const pin: Weave = (g, S, c1, c2) => {
  base(g, S, c1);
  g.fillStyle = c2;
  g.globalAlpha = 0.75;
  for (let i = 0; i < 5; i += 1) g.fillRect((i + 0.4) * (S / 5), 0, S * 0.05, S);
};
/** 小さい 水玉（ワンピース）。 */
const dots: Weave = (g, S, c1, c2) => {
  base(g, S, c1);
  const d = S / 3;
  for (let i = 0; i <= 3; i += 1)
    for (let j = 0; j < 4; j += 1)
      leaf(g, (i + (j % 2) * 0.5) * d, (j + 0.5) * (S / 4), S * 0.042, S * 0.042, 0, c2);
};
/** むじ（つやや リブだけ 使う 服）。 */
const plain: Weave = (g, S) => base(g, S);

const WEAVES = {
  plain,
  jersey,
  knit,
  cable,
  cord: wales(11, "#b0b0b0", "#e2e2e2"),
  denim,
  wool,
  fleece,
  twill,
  pique,
  stripes,
  flannel,
  argyle,
  pin,
  dots,
  fold: wales(6, "#a8a8a8", "#e2e2e2"),
};
export type WeaveId = keyof typeof WEAVES;
/** 服の 2色で 描く 物（頂点の 色は 白に して おく）。 */
const COLORED: readonly WeaveId[] = ["stripes", "flannel", "argyle", "pin", "dots"];

export interface Fabric {
  weave: WeaveId;
  /** 1ますの 大きさ（1 = 約 10cm）。 */
  tile?: number;
  /** つやの 強さ（0〜1）。 */
  gloss?: number;
  /** たての リブ（ゴムの みぞ）に する 高さの 範囲 [下, 上] × 2（体の すそ・えり）。 */
  rib?: [number, number, number, number];
  /** 袖口の リブ: うでの この 所（0 = 肩・1 = 手首）より 先。 */
  ribArm?: number;
  /** 横の 線（リブの 2本線など）: 色・体の 高さ・うでの 所（0〜1）。2つずつ まで。 */
  lines?: { c: string; body?: number[]; arm?: number[]; w?: number };
  /** 布の 絵を 出す 高さの 上の はし（ボーダーの 肩を むじに する）。 */
  upTo?: number;
}

const inks = new Map<string, THREE.Texture>();
function weaveTexture(id: WeaveId, c1: string, c2: string): THREE.Texture {
  const key = COLORED.includes(id) ? `${id}|${c1}|${c2}` : id;
  const hit = inks.get(key);
  if (hit) return hit;
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d");
  if (g) WEAVES[id](g, S, c1, c2);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  inks.set(key, tex);
  return tex;
}

const mats = new Map<string, THREE.Material>();
function fabricMaterial(f: Fabric, c1: string, c2: string): THREE.Material {
  const colored = COLORED.includes(f.weave);
  const key = JSON.stringify([f, colored && [c1, c2]]);
  const hit = mats.get(key);
  if (hit) return hit;
  const m = new THREE.MeshToonMaterial({
    color: "#ffffff",
    vertexColors: true,
    gradientMap: gradientOf("cloth"),
  });
  pastelize(m, { lift: 0.02, sat: 1.22, tint: "#fffaf2" });
  const pastel = m.onBeforeCompile;
  m.customProgramCacheKey = () => "avatar-tops-fabric-2";
  m.onBeforeCompile = (shader, renderer) => {
    // 体（vPrint = 8）は まわりの 角度と 高さ、うで（3。右は −3）は 面の 向きと 高さで 貼る（uv は いらない）。
    // 目の みぞは 暖かい かげに する
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        if (abs(vPrint) > .5) {
          float many = abs(vPrint);
          bool arm = many < 5.;
          vec2 dir = arm ? vPrintUp.xz : vPrintAt.xz;
          float turn = atan(dir.x, dir.y) / 6.2831853;
          float turn2 = fract(turn + .5) - .5;
          float back = fract(turn);
          float round1 = fwidth(back) < fwidth(turn2) ? back : turn2;
          float high = arm ? (vPrintAt.y + .587) : vPrintAt.y;
          float down = vPrintAt.y * .98877 - sign(vPrint) * vPrintAt.x * .14944;
          float ribs = arm ? 1. - smoothstep(fabRib2.x - .001, fabRib2.x + .001, down)
            : smoothstep(fabRib.x - .001, fabRib.x + .001, high) * (1. - smoothstep(fabRib.y - .001, fabRib.y + .001, high))
            + smoothstep(fabRib.z - .001, fabRib.z + .001, high) * (1. - smoothstep(fabRib.w - .001, fabRib.w + .001, high));
          vec3 cloth = texture2D(fabMap, vec2(round1 * max(1., floor(many / fabTile + .5)), high * 9.5 / fabTile)).rgb;
          float line = round1 * (arm ? 14. : (high > .58 ? 26. : 44.));
          float groove = .5 + .5 * cos(line * 6.2831853);
          float sharp = 1. - smoothstep(.25, .6, fwidth(line));
          vec3 ribbed = mix(vec3(.94, .92, .89), mix(vec3(.8, .745, .68), vec3(1.07), smoothstep(.06, .62, groove)), sharp) * (fabRib2.z > .5 ? fabFlat : vec3(.716));
          cloth = mix(cloth, fabFlat, arm ? 0. : step(fabRib2.y, high));
          cloth = mix(cloth, ribbed, clamp(ribs, 0., 1.));
          if (fabRib2.z < .5) cloth *= mix(vec3(1.1, 1., .9), vec3(1.), smoothstep(.4, .72, cloth.g));
          diffuseColor.rgb *= fabRib2.z > .5 ? cloth : cloth * 1.397;
          vec2 off = abs(vec2(arm ? down : high) - (arm ? fabLineAt.zw : fabLineAt.xy));
          float soft1 = fwidth(high) + .0002;
          float on = 1. - smoothstep(fabLine.w - soft1, fabLine.w + soft1, min(off.x, off.y));
          diffuseColor.rgb = mix(diffuseColor.rgb, fabLine.rgb * (.82 + .18 * clamp(cloth.g * 1.397, 0., 1.)), on);
        }`,
      )
      .replace(
        "#include <opaque_fragment>",
        `if (abs(vPrint) > .5 && fabGloss > 0.) {
          vec3 eye = normalize(vViewPosition);
          float hit = dot(normal, normalize(vec3(-.42, .62, .66)));
          float edge = 1. - max(dot(normal, eye), 0.);
          outgoingLight += (outgoingLight * .5 + vec3(.22, .215, .2)) * fabGloss * (smoothstep(.9, .975, hit) + .55 * edge * edge * edge);
        }
        #include <opaque_fragment>`,
      );
    pastel.call(m, shader, renderer);
    const line = new THREE.Color(f.lines?.c ?? "#ffffff");
    const yb = f.lines?.body ?? [];
    const ya = (f.lines?.arm ?? []).map((v) => ARM(v).y);
    Object.assign(shader.uniforms, {
      fabMap: { value: weaveTexture(f.weave, c1, c2) },
      fabTile: { value: f.tile ?? 1 },
      fabGloss: { value: f.gloss ?? 0 },
      fabRib: { value: new THREE.Vector4(...(f.rib ?? [-9, -9, -9, -9])) },
      fabRib2: {
        value: new THREE.Vector3(f.ribArm ? ARM(f.ribArm).y : -9, f.upTo ?? 9, colored ? 1 : 0),
      },
      fabFlat: { value: new THREE.Color(colored ? c1 : BASE) },
      fabLine: { value: new THREE.Vector4(line.r, line.g, line.b, f.lines?.w ?? 0.0042) },
      fabLineAt: { value: new THREE.Vector4(yb[0] ?? -9, yb[1] ?? -9, ya[0] ?? -9, ya[1] ?? -9) },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        "void main() {",
        "attribute float print;\nvarying float vPrint;\nvarying vec3 vPrintAt;\nvarying vec3 vPrintUp;\nvoid main() {",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n vPrint = print;\n vPrintAt = position;\n vPrintUp = normal;",
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      "void main() {",
      `uniform sampler2D fabMap;
      uniform float fabTile;
      uniform float fabGloss;
      uniform vec4 fabRib;
      uniform vec3 fabRib2;
      uniform vec3 fabFlat;
      uniform vec4 fabLine;
      uniform vec4 fabLineAt;
      varying float vPrint;
      varying vec3 vPrintAt;
      varying vec3 vPrintUp;
      void main() {`,
    );
  };
  m.userData.print = true;
  // 足の 布に 使っても、くつを ぬいだ 足を 作れる
  m.userData.legs = true;
  mats.set(key, m);
  return m;
}

/** 布の 使い方: mat = Piece に 入れる 材質・c = 布を 貼る 所の 頂点の 色。 */
export interface Cloth {
  mat?: THREE.Material;
  c: string;
}
/**
 * その 服の 布。もようを 選んで いる 人は、もようの 材質に まかせる（mat なし・服の 色）。
 * 遠くの 人（far）は、2色の 布の ほかは 手ざわりを はぶく。
 */
export function clothOf(a: PartArgs, f: Fabric, c1 = a.color, c2 = a.color2 ?? c1): Cloth {
  const colored = COLORED.includes(f.weave);
  if (a.pattern !== "none" || (detailNow() === "far" && !colored && !f.lines)) return { c: c1 };
  return { mat: fabricMaterial(f, c1, c2), c: colored ? "#ffffff" : c1 };
}
