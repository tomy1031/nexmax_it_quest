import { type BufferGeometry, MathUtils, Float32BufferAttribute } from "three";
import {
  SKULL,
  ball,
  dirOf,
  faceZ,
  grid,
  join,
  nape,
  onLump,
  atDetail,
  cuts,
  detailNow,
  type Detail,
  type Lump,
  type P3,
  atHeight,
  curve,
  type P2,
} from "@/three/avatar/form";
import { CAST, castOf, type CastId } from "@/three/avatar/cast";
import { FUWA } from "@/three/avatar/fuwa";
import { faceShapeOf, type AvatarConfig, type FaceShape } from "@/lib/store";

const { smoothstep, lerp, clamp } = MathUtils;

/** フードの開口は従来の形に合わせ、着替えれば選択した形に戻す。 */
export function wornFaceShape(cfg: Pick<AvatarConfig, "outfit" | "faceShape">): FaceShape {
  return cfg.outfit === "kigurumi" ? "classic" : faceShapeOf(cfg.faceShape);
}

/** 耳とピアスを同じだけ内に寄せる。 */
export function earScale(shape: FaceShape): number {
  return (SKULLS[shape].w / SKULL.w) * jawIn(shape, EAR[1]);
}

const castSkulls = Object.fromEntries(
  Object.entries(CAST).map(([id, { head }]) => [
    id,
    { ...SKULL, w: SKULL.w * head.w, low: head.low, down: 2.2 },
  ]),
) as Record<CastId, Lump>;
/** 顔の 形ごとの 頭（tomy さん 2026-12-22「輪郭が 不自然」）。classic = ふっくら。目の 高さは みんな 同じ。 */
export const SKULLS: Record<FaceShape, Lump> = {
  ...castSkulls,
  classic: FUWA ? { ...SKULL, low: -0.23, down: 2.3 } : SKULL,
  oval: { ...SKULL, w: 0.219, low: FUWA ? -0.246 : -0.224, down: 2.1 },
  softTaper: { ...SKULL, w: 0.225, low: FUWA ? -0.238 : -0.221, down: 2.2 },
};
/** 目より 下の 輪郭: ほおと あごを 内へ 寄せる 量（顔の 形の 見せ場。髪の 下の 頭は 同じ なので 髪型は そのまま 合う）。 */
const JAW: Record<Exclude<FaceShape, CastId>, { cheek: number; chin: number }> = {
  classic: { cheek: 0, chin: 0 },
  oval: { cheek: 0.08, chin: 0 },
  softTaper: { cheek: 0.012, chin: 0.155 },
};
/** 目の 高さより 下で 横はばを 細く する 割合。 */
const MARU: Record<Exclude<FaceShape, CastId>, { cheek: number; chin: number; w: number }> = {
  classic: { cheek: 0.055, chin: 0, w: 0.96 },
  oval: { cheek: 0.02, chin: 0.12, w: 0.965 },
  softTaper: { cheek: 0.04, chin: 0.13, w: 0.98 },
};
/** 学生の 顔の 形（卵形・細めの あご）の、ほおから あごへの 線。まるい 顔は 下の 式の まま。 */
const LINES: Partial<Record<FaceShape, P2[]>> = {
  oval: [
    [0, 0.206],
    [-0.05, 0.207],
    [-0.1, 0.199],
    [-0.14, 0.181],
    [-0.175, 0.153],
    [-0.205, 0.117],
    [-0.226, 0.078],
    [-0.238, 0.045],
    [-0.244, 0.02],
  ],
  softTaper: [
    [0, 0.21],
    [-0.05, 0.212],
    [-0.09, 0.204],
    [-0.125, 0.185],
    [-0.16, 0.155],
    [-0.19, 0.118],
    [-0.212, 0.08],
    [-0.227, 0.047],
    [-0.236, 0.021],
  ],
};
const lineOf = (shape: FaceShape): readonly P2[] | undefined =>
  castOf(shape)?.head.line ?? (FUWA ? LINES[shape] : undefined);
/** 線の ある 顔（登場人物は 元の 絵から 測った 線）: その 高さの よこはばを、線に 合わせて 直す 割合。 */
const lines = new Map<FaceShape, (y: number) => number>();
function byLine(shape: FaceShape, line: readonly P2[], y: number): number {
  let f = lines.get(shape);
  if (!f) {
    const l = SKULLS[shape];
    const natural = (h: number) => atHeight(l, Math.PI / 2, Math.max(h, l.low + 0.002)).x;
    f = curve(line.map(([h, half]): P2 => [-h, half / natural(h)]));
    lines.set(shape, f);
  }
  return f(clamp(-y, 0, -line.at(-1)![0]));
}
function jawIn(shape: FaceShape, y: number): number {
  const line = lineOf(shape);
  if (line) return byLine(shape, line, y);
  if (FUWA) {
    // ほお（目の 下）が いちばん 広く、そこから あごへ 1本の 丸い 線
    const m = MARU[shape as Exclude<FaceShape, CastId>];
    const low = clamp((-y - 0.06) / 0.16, 0, 1);
    return (
      m.w * (1 + m.cheek * Math.exp(-(((y + 0.082) / 0.082) ** 2))) * (1 - m.chin * low ** 1.7)
    );
  }
  const { cheek, chin } = JAW[shape as Exclude<FaceShape, CastId>];
  // あごは 下へ 行くほど 少しずつ 強く（まっすぐな 線に ならず、外へ ふくらんだ 弧に なる）
  const down = clamp((-y - 0.05) / 0.15, 0, 1);
  return 1 - cheek * smoothstep(-y, 0.025, 0.11) - chin * down ** 1.35;
}

/** 顔の 絵が うける はば（m）。正面から まっすぐ 投影する（目鼻口が ゆがまない）。 */
export const FACE_SPAN = 0.5;
/** 目・鼻・口・ほおの 置き場所（m。頭の まん中から。chibi.ts も 使う）。 */
export const FACE = FUWA
  ? {
      eyeX: 0.098,
      eyeY: -0.034,
      browY: 0.036,
      noseY: -0.078,
      mouthY: -0.118,
      cheekX: 0.152,
      cheekY: -0.1,
    }
  : {
      eyeX: 0.086,
      eyeY: -0.044,
      browY: 0.037,
      noseY: -0.086,
      mouthY: -0.114,
      cheekX: 0.1375,
      cheekY: -0.1,
    };
/** 耳の 場所（めがねの つる・ピアス・かみの 毛が 合わせる）。 */
export const EAR: P3 = [0.224, -0.058, -0.01];

/** 頭の 形は 半径 0.29 の 大きさで 作り、Chibi が 1 / HEAD_RAW に 縮めて 体に のせる。 */
export const HEAD_RAW = 1.385;
const heads = new Map<string, BufferGeometry>();
/**
 * 輪郭の 形（顔・鼻・耳まで 1つ。輪郭ごと・くわしさごとに 1つ 共有する）。
 * classic は 形だけ、ほかの 形は ふちに やわらかい 陰の 色が つく。鼻は 顔の 絵を そのまま 受け（形は avatar/face/noses.ts が 描く）、耳の 中の 赤みは 絵の 角に ぬる（FLUSH）。
 */
export function avatarHeadGeometry(shape: FaceShape, detail: Detail = "normal"): BufferGeometry {
  const key = `${shape}|${detail}`;
  const hit = heads.get(key);
  if (hit) return hit;
  const g = atDetail(detail, () => makeHead(shape));
  if (shape === "classic") g.deleteAttribute("color");
  else tint(g);
  g.scale(HEAD_RAW, HEAD_RAW, HEAD_RAW);
  heads.set(key, g);
  return g;
}
/** 顔の 絵の 左上の 角: はだの 色（u = from）から 赤み（u = to）へ ぼかした 帯。耳が ここを 使う（chibi.ts が ぬる）。 */
export const FLUSH = { from: 0.02, to: 0.12, v: 0.975 };

/** 肌の 陰: ふちと あごの 下・前髪の 下に 暖かい 色。目の まわり・鼻・耳は ぬらない。 */
function tint(g: BufferGeometry) {
  const pos = g.getAttribute("position");
  const uv = g.getAttribute("uv");
  const col = new Float32Array(pos.count * 3).fill(1);
  for (let i = 0; i < pos.count; i += 1) {
    if (Math.abs(uv.getY(i) - FLUSH.v) < 1e-4 && uv.getX(i) <= FLUSH.to + 1e-4) continue;
    const [x, y] = [pos.getX(i), pos.getY(i)];
    const edge =
      0.05 * smoothstep(Math.abs(x), 0.15, 0.225) +
      0.08 * smoothstep(-y, 0.14, 0.21) +
      0.13 * smoothstep(y, 0.055, 0.125);
    col.set([1 - edge * 0.2, 1 - edge, 1 - edge * 1.15], i * 3);
  }
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
}

function makeHead(shape: FaceShape): BufferGeometry {
  const l = SKULLS[shape];
  const uv: number[] = [];
  // 大写しでは、りんかくの 線に なる ほおから あごを 細かく 分ける（v = 0 が あごの 下）
  const near = detailNow() === "close";
  const head = grid(
    (u, v) => {
      const p = nape(onLump(l, dirOf((u - 0.5) * 2 * Math.PI, (1 - v) * Math.PI)));
      p.x *= jawIn(shape, p.y);
      const s = clamp(0.5 + p.x / FACE_SPAN, 0.01, 0.99);
      const k = smoothstep(-p.z, -0.015, 0.015);
      uv.push(lerp(s, u < 0.5 ? 0.005 : 0.995, k), clamp(0.5 + p.y / FACE_SPAN, 0.005, 0.995));
      return p;
    },
    near ? 42 : 38,
    near ? 34 : 21,
    near ? { exact: true, vs: cuts(34).map((v) => v ** 1.16) } : {},
  );
  // 髪の 下に いつも かくれる 所（てっぺんと 後ろの 上）は 面を 消す
  const pos = head.getAttribute("position");
  const keep: number[] = [];
  const hid = (i: number) => pos.getY(i) > 0.168 || (pos.getZ(i) < -0.045 && pos.getY(i) > 0.005);
  for (let i = 0; i < head.index!.count; i += 3) {
    const t = [0, 1, 2].map((k) => head.index!.getX(i + k));
    if (!t.every(hid)) keep.push(...t);
  }
  head.setIndex(keep);
  const wx = earScale(shape);
  const cast = castOf(shape);
  const noseY = cast?.place.noseY ?? FACE.noseY;
  const big = cast?.nose === "bridge";
  const parts = [
    head,
    ball(
      [0, noseY + (big ? 0.004 : 0), faceZ(0, noseY) - (FUWA ? 0.002 : 0.004)],
      big ? [0.0185, 0.0165, 0.017] : cast ? [0.013, 0.011, 0.011] : [0.015, 0.0118, 0.0112],
      10,
      6,
    ),
    ...[1, -1].map((s) =>
      ball([s * EAR[0] * wx, EAR[1], EAR[2]], [0.024, 0.04, 0.031], near ? 11 : 9, near ? 8 : 6),
    ),
  ];
  // 鼻は 顔と 同じ 正面からの 投影、耳は 外がわの くぼみだけ 赤み
  const flush = (k: number) => uv.push(lerp(FLUSH.from, FLUSH.to, k), FLUSH.v);
  const nose = parts[1]!.getAttribute("position");
  for (let i = 0; i < nose.count; i += 1)
    uv.push(0.5 + nose.getX(i) / FACE_SPAN, 0.5 + nose.getY(i) / FACE_SPAN);
  for (const ear of parts.slice(2)) {
    const p = ear.getAttribute("position");
    for (let i = 0; i < p.count; i += 1) {
      const d = Math.hypot((p.getY(i) - EAR[1]) / 0.027, (p.getZ(i) - EAR[2] - 0.005) / 0.02);
      const out = smoothstep(Math.abs(p.getX(i)), 0.229 * wx, 0.241 * wx);
      flush((1 - smoothstep(d, 0.35, 0.95)) * out);
    }
  }
  const g = join(parts);
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  return g;
}
