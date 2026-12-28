import * as THREE from "three";
import { addLook, LOOK_PARS } from "@/factory/look";

/**
 * 店・役所・病院の 光（docs/design/33_3Dの光と空気.md）。
 *
 * - Paints … かべ・天井・床・たなに ぬる「暖かい 光」と「すずしい かげ」。いくつ ぬっても 1回で 描く。
 *   1つ 三角形 2まい。ぼかしは 面の 中の 計算だけ（絵を 読まない）。画質「かるい」でも 出す。
 * - floorSheen … 床の 目地や 日だまりの 絵（すける 絵）に、みがいた 床の うつりこみを 足す 素材。
 *
 * どれも 押せない・当たらない・かげを 落とさない。読む 字の 前には ぬらない（かべの すぐ 上に ぬるので、
 * かべから 1cm より はなれた 札や 絵は、そのまま 手前に 見える）。
 */

export type V3 = readonly [number, number, number];

/** すずしい かげの 色（うすい むらさき）と、暖かい 光の 色。 */
export const COOL = "#8f7fa6";
export const WARM = "#ffe2a8";

const tmp = new THREE.Color();
const rgb = { r: 0, g: 0, b: 0 };

/** 形の 種類（ぼかし方）。 */
const DISC = 0;
const BAND = 1;
const PATCH = 2;
/** BAND と 同じで、線の 両はしも やわらかく 消える（光だけ）。 */
const SOFT = 3;

/**
 * 光と かげの ぬり絵。座標は 場面の m。k は こさ（0〜1）。
 * add = 光（足す）。書かなければ かげ（うすい 色を かぶせる）。
 */
export class Paints {
  private pos: number[] = [];
  private col: number[] = [];
  private q: number[] = [];
  private idx: number[] = [];

  private quad(
    p: V3[],
    q: [number, number][],
    kind: number,
    color: string,
    k: number,
    add: boolean,
  ) {
    tmp.set(color).getRGB(rgb, THREE.SRGBColorSpace);
    const base = this.pos.length / 3;
    p.forEach((v, i) => {
      this.pos.push(...v);
      this.col.push(rgb.r * k, rgb.g * k, rgb.b * k, add ? 0 : k);
      this.q.push(q[i]![0], q[i]![1], kind);
    });
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  private round(kind: number, c: V3, u: V3, v: V3, color: string, k: number, add: boolean): this {
    const at = (a: number, b: number): V3 => [
      c[0] + u[0] * a + v[0] * b,
      c[1] + u[1] * a + v[1] * b,
      c[2] + u[2] * a + v[2] * b,
    ];
    this.quad(
      [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)],
      [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ],
      kind,
      color,
      k,
      add,
    );
    return this;
  }

  /** 丸い 光。c = まん中、u・v = 横と たての 半径の 向き。 */
  pool(c: V3, u: V3, v: V3, k: number, color = WARM): this {
    return this.round(DISC, c, u, v, color, k, true);
  }
  /** 丸い かげ。 */
  dim(c: V3, u: V3, v: V3, k: number, color = COOL): this {
    return this.round(DISC, c, u, v, color, k, false);
  }
  /** 四角い 日だまり（ふちだけ 少し ぼける）。 */
  patch(c: V3, u: V3, v: V3, k: number, color = WARM): this {
    return this.round(PATCH, c, u, v, color, k, true);
  }

  private band(a: V3, b: V3, out: V3, color: string, k: number, add: boolean): this {
    const far = (p: V3): V3 => [p[0] + out[0], p[1] + out[1], p[2] + out[2]];
    this.quad(
      [a, b, far(b), far(a)],
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
      add ? SOFT : BAND,
      color,
      k,
      add,
    );
    return this;
  }
  /** a〜b の 線から out の 向きへ 消えて いく 光（間接照明・たなの 明かり）。 */
  glow(a: V3, b: V3, out: V3, k: number, color = WARM): this {
    return this.band(a, b, out, color, k, true);
  }
  /** a〜b の 線から out の 向きへ 消えて いく かげ（部屋の すみ・天井の きわ・たなの 下）。 */
  shade(a: V3, b: V3, out: V3, k: number, color = COOL): this {
    return this.band(a, b, out, color, k, false);
  }

  /**
   * 四角い 部屋の すみの かげ。かべの 上と 下・4つの すみ・天井の まわりを、やわらかく しずめる。
   * open に 書いた かべは ぬらない（ガラスの かべなど）。
   */
  room(
    [x0, z0, x1, z1]: readonly [number, number, number, number],
    h: number,
    {
      k = 0.3,
      open = [],
      top = 0.9,
      foot = 0.5,
      side = 1.1,
      ceiling = true,
      color = COOL,
    }: {
      k?: number;
      open?: ("x0" | "x1" | "z0" | "z1")[];
      top?: number;
      foot?: number;
      side?: number;
      ceiling?: boolean;
      color?: string;
    } = {},
  ): this {
    const e = 0.006;
    const y0 = 0.02;
    const walls: ["x0" | "x1" | "z0" | "z1", V3, V3, V3][] = [
      ["z0", [x0, 0, z0 + e], [x1, 0, z0 + e], [0, 0, 1]],
      ["z1", [x0, 0, z1 - e], [x1, 0, z1 - e], [0, 0, -1]],
      ["x0", [x0 + e, 0, z0], [x0 + e, 0, z1], [1, 0, 0]],
      ["x1", [x1 - e, 0, z0], [x1 - e, 0, z1], [-1, 0, 0]],
    ];
    for (const [name, a, b, into] of walls) {
      if (open.includes(name)) continue;
      const up = (p: V3, y: number): V3 => [p[0], y, p[2]];
      this.shade(up(a, h - 0.004), up(b, h - 0.004), [0, -top, 0], k, color);
      if (foot > 0) this.shade(up(a, y0), up(b, y0), [0, foot, 0], k * 0.7, color);
      // すみ（かべの 左右の はし）
      const along: V3 = [Math.sign(b[0] - a[0]) * side, 0, Math.sign(b[2] - a[2]) * side];
      this.shade(up(a, y0), up(a, h - 0.004), along, k * 0.8, color);
      this.shade(up(b, y0), up(b, h - 0.004), [-along[0], 0, -along[2]], k * 0.8, color);
      if (ceiling)
        this.shade(
          up(a, h - e),
          up(b, h - e),
          [into[0] * side, 0, into[2] * side],
          k * 0.75,
          color,
        );
    }
    return this;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("tint", new THREE.Float32BufferAttribute(this.col, 4));
    g.setAttribute("q", new THREE.Float32BufferAttribute(this.q, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

/** Paints を 描く 素材（全部の 店で 1つ）。 */
export const paintMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  // 光（足す）と かげ（かぶせる）を 1回で 描く
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  // ななめに 見た ときに、かべの 前の 札より 手前に 出ない ように、うかせる 量は ごく 少し
  polygonOffset: true,
  polygonOffsetFactor: 0,
  polygonOffsetUnits: -1,
  vertexShader: `
    attribute vec4 tint;
    attribute vec3 q;
    varying vec4 vTint;
    varying vec2 vQ;
    flat varying float vKind;
    void main() {
      vTint = tint;
      vQ = q.xy;
      vKind = q.z;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    varying vec4 vTint;
    varying vec2 vQ;
    flat varying float vKind;
    void main() {
      float f;
      if (vKind < 0.5) {
        float r = max(1.0 - dot(vQ, vQ), 0.0);
        f = r * r;
      } else if (vKind < 1.5) {
        float r = 1.0 - vQ.y;
        f = r * r;
      } else if (vKind > 2.5) {
        float r = 1.0 - vQ.y;
        f = r * r * smoothstep(0.0, 0.05, vQ.x) * smoothstep(1.0, 0.95, vQ.x);
      } else {
        vec2 e = smoothstep(vec2(1.0), vec2(0.82), abs(vQ));
        f = e.x * e.y;
      }
      // うすい ぬりの しまが 見えない ように、ほんの 少し ざらっと させる
      float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
      f += f > 0.0 ? n * 0.012 : 0.0;
      gl_FragColor = vTint * max(f, 0.0);
    }`,
});

/**
 * すける 床の 絵（目地・日だまり・家具の かげ）に、みがいた 床の うつりこみを 足す 素材。
 * 下の 床が 受ける 光と かげは そのまま。明るい 物は 足し、暗い 物は しずめる。描く 回数は ふえない。
 * gloss は つやの 強さ、blur は うつりの ぼけ（小さい ほど はっきり）。
 */
export function floorSheen(map: THREE.Texture, gloss = 0.8, blur = 1): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    premultipliedAlpha: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  m.onBeforeCompile = (shader) => {
    addLook(shader);
    shader.vertexShader = shader.vertexShader
      .replace("void main() {", "varying vec3 vFloorP;\nvoid main() {")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n  vFloorP = (modelMatrix * vec4(position, 1.0)).xyz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", `varying vec3 vFloorP;\n${LOOK_PARS}\nvoid main() {`)
      .replace(
        "#include <dithering_fragment>",
        `{
          float shine = ${gloss.toFixed(2)} * lookEnvAt.w;
          if (shine > 0.01) {
            vec3 ray = normalize(vFloorP - cameraPosition);
            float up = 1.0 - abs(ray.y);
            float f = shine * (0.35 + 0.85 * up * up) * (1.0 - lookGround(vFloorP) * 0.5);
            vec3 r = vec3(ray.x, abs(ray.y), ray.z);
            // たてに 少し のばす（みがいた 床の うつり方）
            vec3 seen = lookMirror(vFloorP, r, ${blur.toFixed(1)}) * 0.6
              + lookMirror(vFloorP, normalize(r + vec3(0.0, 0.13, 0.0)), ${(blur + 1).toFixed(1)}) * 0.4;
            vec3 light = max(seen, vec3(0.0)) * f;
            float dark = min(max(-dot(seen, vec3(0.3, 0.59, 0.11)), 0.0) * f, 0.6);
            // 暗い 物は、その 色の ほうへ しずめる
            vec3 tone = clamp(vec3(0.56, 0.5, 0.62) + (seen - dot(seen, vec3(0.3, 0.59, 0.11))) * 1.6, 0.0, 1.0);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, tone, dark) + light;
            gl_FragColor.a += (1.0 - gl_FragColor.a) * dark;
          }
        }
        #include <dithering_fragment>`,
      );
  };
  m.customProgramCacheKey = () => `shop-floor1-${gloss}-${blur}`;
  return m;
}
