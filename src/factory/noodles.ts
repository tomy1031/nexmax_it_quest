import * as THREE from "three";
import { pastelize } from "@/factory/kit";

/**
 * 食品サンプルの めん（docs/design/12_1日目の流れ.md §8-2）。
 * 細い 管（TubeGeometry）を 少ない 分け方で 何本か 作り、料理の 形に まとめる（描く 回数は 増えない）。
 * 1本の 管は「めんの 束」。表面に 小さい 絵（めんの 筋と 影）を はって、何本もの めんに 見せる。
 * 絵は プログラムで 作る（画像の ファイルを 足さない）。絵の 上の 帯は まっ白で、めんで ない 部品は そこを 使う（色は 頂点の 色の まま）。
 */

type V3 = [number, number, number];

/** 画面の きれいさ（設定の quality）。かるい（low）は 本数・分け方を 減らす。 */
export interface NoodleLod {
  low: boolean;
}

/** めんで ない 部品が 使う、絵の まっ白な 所。 */
export const WHITE_UV: [number, number] = [0.5, 0.92];
/** めんの 筋の 絵が ある 所（v の 下と 上）。上の 帯（白）と 間を あける。 */
const STRAND_V0 = 0.02;
const STRAND_V1 = 0.76;

/** 決まった 並びの 乱数（毎回 同じ 形に なる）。 */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const tmp = new THREE.Color();

/**
 * 点を 通る めんの 束（管）。頂点の 色・なめらかな 向き（normal）・絵の 位置（uv）つき。
 * 管の まわりの 向きに 筋が 4本 ならぶ ので、1本の 管が 4本の めんに 見える。
 */
export function noodle(
  points: V3[],
  color: string,
  radius: number,
  lod: NoodleLod,
  segPerPoint = 3,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const tubular = Math.max(
    4,
    Math.round((points.length - 1) * (lod.low ? segPerPoint / 2 : segPerPoint)),
  );
  const g = new THREE.TubeGeometry(curve, tubular, radius, lod.low ? 3 : 5, false).toNonIndexed();
  const n = g.getAttribute("position").count;
  const uv = g.getAttribute("uv") as THREE.BufferAttribute;
  for (let i = 0; i < n; i += 1) uv.setY(i, STRAND_V0 + uv.getY(i) * (STRAND_V1 - STRAND_V0));
  tmp.set(color).convertSRGBToLinear();
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) {
    col[i * 3] = tmp.r;
    col[i * 3 + 1] = tmp.g;
    col[i * 3 + 2] = tmp.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

/** めんで ない 部品に、面の 向き（角ばった 見た目の まま）と、白い 所の uv を 付ける。 */
export function asPlain(g: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!g.getAttribute("normal")) g.computeVertexNormals();
  if (!g.getAttribute("uv")) {
    const n = g.getAttribute("position").count;
    const uv = new Float32Array(n * 2);
    for (let i = 0; i < n; i += 1) {
      uv[i * 2] = WHITE_UV[0];
      uv[i * 2 + 1] = WHITE_UV[1];
    }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  }
  return g;
}

/** めんの 筋の 絵（256×256）。上の 帯は まっ白。下は 4本の 筋（まずプログラムで描き、あとで画像をのせる）。 */
function strandTexture(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, S, S);
  // 絵の 上が v=1（flipY）。筋は v の 0.02〜0.76 → キャンバスの 下から
  const top = Math.round(S * (1 - STRAND_V1));
  const bottom = Math.round(S * (1 - STRAND_V0));
  const strands = 4;
  const h = (bottom - top) / strands;
  const rand = rng(7);
  for (let s = 0; s < strands; s += 1) {
    const y0 = top + s * h;
    const grad = ctx.createLinearGradient(0, y0, 0, y0 + h);
    grad.addColorStop(0, "#9c9690");
    grad.addColorStop(0.2, "#e2ddd6");
    grad.addColorStop(0.45, "#ffffff");
    grad.addColorStop(0.75, "#d6d0c8");
    grad.addColorStop(1, "#8a847e");
    ctx.fillStyle = grad;
    ctx.fillRect(0, y0, S, h);
  }
  // 小さい つや と ざらざら（本物の めんの 少し ちがう 太さ）
  for (let i = 0; i < 180; i += 1) {
    const x = rand() * S;
    const y = top + rand() * (bottom - top);
    ctx.fillStyle = rand() < 0.5 ? "rgba(255,255,255,0.55)" : "rgba(120,110,100,0.25)";
    ctx.fillRect(x, y, 4 + rand() * 14, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  // 小さい 絵なので ミップマップは 作らない（白い 帯に 筋の 色が まざらない）
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.RepeatWrapping;

  const img = new Image();
  img.onload = () => {
    ctx.drawImage(img, 0, 0, S, S);
    // WHITE_UV がある上の帯は必ずまっ白のままにする
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, S, Math.ceil(S * 0.22));
    tex.needsUpdate = true;
  };
  img.src = `${import.meta.env.BASE_URL}img/tex/noodle-strands.webp`;
  return tex;
}

let material: THREE.MeshStandardMaterial | undefined;

/**
 * 食品サンプルの 素材（1つだけ）。工場の FLAT と 同じ 色の 整え方・つやで、めんの 絵だけ 足した もの。
 * めんで ない 部品は 面の 向きを 持つ ので、FLAT と 同じ 角ばった 見た目に なる。
 */
export function sampleMaterial(): THREE.MeshStandardMaterial {
  material ??= pastelize(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: strandTexture(),
      roughness: 0.82,
      metalness: 0.02,
    }),
  );
  return material;
}
