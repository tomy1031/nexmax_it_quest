import {
  Float32BufferAttribute,
  MathUtils,
  Matrix4,
  type BufferGeometry,
  type Material,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { AvatarConfig, HairStyle } from "@/lib/store";
import { ACCESSORIES } from "@/three/avatar/accessories";
import { BAGS } from "@/three/avatar/bags";
import { CALF, HEEL, bareLeg, foldLeg, foldedFoot, foot } from "@/three/avatar/body";
import { BOTTOMS } from "@/three/avatar/bottoms";
import { PARTS } from "@/three/avatar/catalog";
import { COSTUMES } from "@/three/avatar/costume";
import {
  JOINT,
  TORSO,
  atDetail,
  curve,
  frontOf,
  join,
  mirror,
  place,
  type Detail,
  type P2,
} from "@/three/avatar/form";
import { castOf, type CastId } from "@/three/avatar/cast";
import { GLASSES } from "@/three/avatar/glasses";
import { CAST_HAIR } from "@/three/avatar/hair/cast";
import { thicknessOf } from "@/three/avatar/bag-fit";
import { clearHair, pressHair, seatOnHair } from "@/three/avatar/hair/fit";
import { HAIRS } from "@/three/avatar/hair/index";
import { HATS } from "@/three/avatar/hats";
import { KIGURUMI } from "@/three/avatar/kigurumi";
import { MARKS } from "@/three/avatar/marks";
import { hairMaterial, paint } from "@/three/avatar/materials";
import { NECKWEAR, neckStraps } from "@/three/avatar/neckwear";
import { patternMaterial } from "@/three/avatar/patterns";
import { inside, kneel, tuckIn } from "@/three/avatar/sew";
import { SHOES, SOCKS } from "@/three/avatar/shoes";
import { SUITS } from "@/three/avatar/suits";
import { TOPS } from "@/three/avatar/tops";
import { perch } from "@/three/avatar/tops-kit";
import {
  on,
  sides,
  type HairClear,
  type HairPress,
  type Joint,
  type PartArgs,
  type PartDef,
  type Piece,
} from "@/three/avatar/types";
import { socksColorOf, wear, type Worn, type WornKind } from "@/three/avatar/wear";

/**
 * 設定 → 描く 物。wear.ts が 決めた 部品を 作り、同じ 関節・同じ 材質の 物を 1つに まとめる（1つ = 1回で 描く）。
 * 部品の 形と、まとめた 形を それぞれ ためて 使い回す（あふれたら 古い 物から 捨てる）。
 */

const { smoothstep } = MathUtils;
const TABLES: Record<WornKind, Partial<Record<string, PartDef>>> = {
  top: TOPS,
  suit: SUITS,
  costume: COSTUMES,
  kigurumi: KIGURUMI,
  bottom: BOTTOMS,
  shoe: SHOES,
  bag: BAGS,
  neckwear: NECKWEAR,
  hat: HATS,
  glasses: GLASSES,
  accessory: ACCESSORIES,
};

export interface Layer {
  key: string;
  on: Joint;
  geo: BufferGeometry;
  mat: Material;
  /** いすに 座った ときの 形。 */
  sit?: BufferGeometry;
  /** 足だけ: くつを ぬいだ 足（くつした）。要る 時に 作る。 */
  socks?: () => BufferGeometry;
  /** 正座の 形（足は ひざで 折る・体は ひざの 上の 布）。要る 時に 作る。 */
  seiza?: () => BufferGeometry;
  /** 上の 2つで もう 作った 形（いっしょに 捨てる）。 */
  made: BufferGeometry[];
}
/** fold = 足の 部品の 印（正座で 折る 前に 形を 変える 物）・lounge = いすの 形が ない 上着の、正座の もとの 形。 */
type Sewn = Piece & { fold?: "shorts" | "skin" | "socks"; lounge?: () => BufferGeometry };
export interface Built {
  layers: Layer[];
  /** 頭（headGeometry）を のぞく 三角形の 数。 */
  tris: number;
}

/** 使った 順に 並ぶ ためて おく 箱。 */
function shelf<T>(max: number, drop: (v: T) => void = () => {}) {
  const map = new Map<string, T>();
  return (key: string, make: () => T): T => {
    const hit = map.get(key) ?? make();
    map.delete(key);
    map.set(key, hit);
    if (map.size > max) {
      const [old, v] = map.entries().next().value!;
      map.delete(old);
      drop(v);
    }
    return hit;
  };
}
/** まとめた 形は 画面の 人の 数より 多く、部品の 形は 着がえで 何度も 選び直す 分だけ。 */
const people = shelf<Built>(80, (b) =>
  b.layers.forEach((l) => (l.geo.dispose(), l.sit?.dispose(), l.made.forEach((g) => g.dispose()))),
);
const pieces = shelf<Piece[]>(200);

/** 着ぐるみの フードの 上に のせる 分（ヘッドホンは 耳の 後ろ）。 */
const OVER_HOOD: Partial<Record<string, Matrix4>> = {
  headphones: new Matrix4().makeScale(1.12, 1.1, 1.05).setPosition(0, 0.02, -0.03),
};
/** 王かん・花かんむりを 上げる 高さ（毛の 玉が 高い 着ぐるみは もっと 上）。 */
const ON_HOOD: Partial<Record<string, number>> = { sheep: 0.054 };
const onHood = (kig: string) => new Matrix4().makeTranslation(0, ON_HOOD[kig] ?? 0.034, 0);

/** 長い コートの 内がわの 広さ。すそより 下は 少しずつ 広く する（のぞく すそが 急に しぼまない）。 */
function roomIn(cover: P2[]): (y: number) => number {
  const inner = curve(cover);
  const hem = cover[0]![0];
  return (y) => inner(y) - 0.0075 + 0.6 * Math.max(0, hem - y);
}

const SKIRTS = new Set<string>(PARTS.bottomStyle.groups.skirts.split(" "));

/** 正座で 折る 前の 足: 短パンの すそは ひざの 手前まで 上がり（はだの ももは ふっくら）、長い くつしたは ひざの 下まで 下がる。 */
function beforeFold({ geo, fold }: Sewn, open: boolean): BufferGeometry {
  if (!fold) return geo;
  const g = geo.clone();
  const pos = g.getAttribute("position");
  const top = CALF - 0.004;
  const long = Math.max(0, geo.boundingBox!.max.y - top) / (geo.boundingBox!.max.y - HEEL);
  for (let i = 0; i < pos.count; i += 1) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    if (fold === "socks") pos.setY(i, y - (y - HEEL) * long);
    else if (fold === "shorts") {
      const k = 1 - 0.2 * smoothstep(-y, 0.05, 0.15);
      pos.setXYZ(i, x * k, y < 0 ? y * 0.78 : y, z * k);
    } else {
      // つけ根は、上に はく 物の おしりから 出ない 長さに する
      const k = open
        ? 1 + 0.2 * (1 - smoothstep(-y, 0.12, 0.165))
        : 0.8 + 0.2 * smoothstep(-y, 0.05, 0.12);
      pos.setXYZ(i, x * k, y > 0 ? y * (open ? 0.6 : 0.2) : y, z * k);
    }
  }
  if (fold === "skin") {
    // 服の 中で 見えない ももは 作らない
    const top = open ? -0.02 : -0.09;
    const all = Array.from(g.index!.array);
    g.setIndex(
      all.filter((_, i) => {
        const at = i - (i % 3);
        return Math.min(...all.slice(at, at + 3).map((v) => pos.getY(v))) < top;
      }),
    );
  }
  return g;
}

/** 出す 髪型。ぼうし（サンタの 服の ぼうしも）を かぶると 形が 変わる 髪は、かぶった ときの id に する。 */
function hairOf(w: Worn): HairStyle {
  const id = w.hair ?? "model";
  const under = HAIRS[id]?.hat;
  return under && w.parts.some((p) => defOf(p.kind, p.id)?.press) ? under : id;
}
/** その 部品の 形の 作り方。 */
export const defOf = (kind: WornKind, id: string): PartDef | undefined => TABLES[kind][id];

/** leg = 足の 長さの 倍率（Chibi の build.leg）。足を のばしても くつは のばさない。 */
export function buildAvatar(cfg: AvatarConfig, detail: Detail, leg = 1): Built {
  const w = wear(cfg);
  const socks = socksColorOf(cfg);
  return people(JSON.stringify([w, socks, detail, leg]), () =>
    atDetail(detail, () => sew(w, socks, detail, leg)),
  );
}

/** 胸の 前に カードを 下げる ための 形: 服の 上を 通る ひもと、服（ボタンや えりも）に うまらない カードの 奥行き。 */
export function hangCard(
  cfg: AvatarConfig,
  { y, half, color }: { y: number; half: [number, number]; color: string },
): { straps: BufferGeometry; z: number } {
  const all = wear(cfg);
  const kinds = ["top", "suit", "costume"];
  const w = { ...all, parts: all.parts.filter((p) => kinds.includes(p.kind)) };
  const t = TORSO[w.figure];
  const geos = sew(w, "#ffffff", "normal", 1).layers.flatMap((l) =>
    l.on === "body" ? [l.geo] : [],
  );
  let z = frontOf(t, 0, y, 0.0235).z;
  for (const g of geos) {
    const pos = g.getAttribute("position");
    for (let i = 0; i < pos.count; i += 1)
      if (Math.abs(pos.getX(i)) < half[0] && Math.abs(pos.getY(i) - y) < half[1])
        z = Math.max(z, pos.getZ(i));
  }
  z += 0.006;
  const top = y + half[1];
  const lift = z - frontOf(t, 0, top, 0).z;
  return {
    straps: join(neckStraps(t, thicknessOf(geos, t), [0.0035, top], lift, color)),
    z,
  };
}

function sew(w: Worn, sockColor: string, detail: Detail, leg: number) {
  const t = TORSO[w.figure];
  const { parts, ...rest } = w;
  const all: Sewn[] = [];
  const kig = parts.find((p) => p.kind === "kigurumi")?.id;
  const defs = parts.map((p) => ({ ...p, def: defOf(p.kind, p.id) }));

  // ── 髪（ぼうしに おさえられ、かばんや 首もとの 外を 通る）──
  const press: HairPress | undefined = defs.find((p) => p.def?.press)?.def?.press;
  const clears: HairClear[] = defs.flatMap((p) => (p.def?.clear ? [p.def.clear] : []));
  let hairGeo: BufferGeometry | null = null;
  let hairKey = "";
  const hairId = hairOf(w);
  if (w.hair) {
    hairKey = JSON.stringify([
      castOf(w.face) ? w.face : hairId,
      w.tip,
      press,
      clears,
      w.figure,
      detail,
    ]);
    const [hair, more] = pieces(`hair|${hairKey}`, () => {
      const made = (castOf(w.face) ? CAST_HAIR[w.face as CastId] : HAIRS[hairId]!).make(w.tip);
      const g = clearHair(press ? pressHair(made.hair, press) : made.hair, t, clears);
      return [on("head", [g]), on("head", made.more.length ? made.more : [g])];
    }) as [Piece, Piece];
    hairGeo = hair.geo;
    all.push({ ...hair, mat: hairMaterial(w.hairColor, w.hair2) });
    if (more.geo !== hair.geo) all.push(more);
  }

  // ── 身に つける 物 ──
  const base: PartArgs = {
    ...rest,
    id: "",
    color: "#ffffff",
    t,
    hair: hairId,
    detail,
    onHair: (deg, y, lift = 0) =>
      hairGeo ? seatOnHair(hairGeo, deg, y, lift, press) : new Matrix4(),
    over: () => 0,
  };
  const whole = defs.some((p) => p.def?.whole);
  const top = defs.find((p) => p.kind === "top");
  const cover = top?.def?.cover;
  const lap = !whole && defs.some((p) => p.kind === "bottom" && SKIRTS.has(p.id));
  let bare = whole;
  // かばんと 首もとの ひもは、着て いる 服の 上を 通る（服が 変わったら 作り直す）
  let worn: { key: string; geos: BufferGeometry[] } = { key: "", geos: [] };
  for (const p of defs) {
    if (!p.def || (p.kind === "bottom" && whole)) continue;
    if (p.kind === "bottom") bare = !!p.def.bare;
    const { def, kind, ...own } = p;
    const strap = kind === "bag" || kind === "neckwear";
    // ほかの 部品に 合わせて 形が 変わる 物は、その 部品も 鍵に 入れる（めがねの ベルトは 髪の 上を 通る）
    const fit =
      kind === "accessory" || kind === "glasses"
        ? hairKey
        : strap
          ? worn.key
          : kind === "bottom" && cover;
    const key = JSON.stringify([kind, own, rest, detail, fit]);
    let made = pieces(key, () =>
      def!.make({
        ...base,
        ...own,
        ...(strap && { over: thicknessOf(worn.geos, t) }),
        ...(kind === "bottom" && cover && { room: roomIn(cover) }),
      }),
    );
    if (kind === "top" || kind === "suit" || kind === "costume")
      worn = { key, geos: made.filter((q) => q.on === "body").map((q) => q.geo) };
    if (kig && kind === "hat")
      made = made.map((q) => ({
        ...q,
        geo: place(q.geo.clone(), OVER_HOOD[p.id] ?? onHood(kig)),
      }));
    // スカートで 座ると、こしまでの 上着の すそは スカートの 中に 入る
    if ((kind === "top" || kind === "suit") && lap && !def.cover)
      made = pieces(`tuck|${key}`, () =>
        made.map((q) => (q.on === "body" && q.sit ? { ...q, sit: tuckIn(q.sit, t) } : q)),
      );
    // 長い 服は、おじぎで すその うらが 見える（座った 形では 口が とじて いる）。スカートは bottoms.ts の dress
    if (detail !== "far" && (def.cover || def.whole || kind === "costume"))
      made = pieces(`in|${key}`, () => {
        const geo = inside(join(made.filter((q) => q.on === "body").map((q) => q.geo)));
        return geo ? [...made, on("body", [geo], { sit: geo.clone().scale(0, 0, 0) })] : made;
      });
    // いすの 形が ない 上着も、正座では すそを ももの 上に のせる
    if (kind === "costume")
      made = made.map((q): Sewn => {
        if (q.on !== "body" || q.sit) return q;
        return { ...q, lounge: () => (lap ? tuckIn(q.geo, t) : perch(q.geo)) };
      });
    all.push(
      ...(kind === "bottom" && def.bare ? made.map((q): Sewn => ({ ...q, fold: "shorts" })) : made),
    );
  }
  const at = top?.def?.markAt;
  if (at && w.mark !== "none") {
    const mark = MARKS[w.mark]!;
    const geos = mark((x, y, layer = 0) =>
      frontOf(t, at.x + x * at.size, at.y + y * at.size, 0.0105 + 0.0022 * layer),
    );
    all.push(on("body", geos));
  }

  // ── 足（はだの 見える 服・はだし）──
  if (bare) {
    all.push(...sides("leg", () => [bareLeg(w.legs)]).map((q): Sewn => ({ ...q, fold: "skin" })));
    if (w.socks !== "none")
      all.push(...SOCKS[w.socks]!.make(base).map((q): Sewn => ({ ...q, fold: "socks" })));
  }
  if (!kig && !parts.some((p) => p.kind === "shoe"))
    all.push(...sides("leg", () => [foot(w.skin)], { off: true }));

  // もようは、もようの 表に ある 物だけ 材質が かわる
  const print =
    top && w.pattern !== "none"
      ? patternMaterial(w.pattern, top.color, top.color2 ?? "#fff8ea")
      : null;
  return merge(all, print, sockColor, detail, leg);
}

/** もようの まわりの くり返しの 数（右うでは −。materials.ts が うでの 曲がりを 左右で 分ける）。 */
const AROUND: Record<Joint, number> = { body: 8, head: 8, armL: 3, armR: -3, legL: 4, legR: 4 };

/** ひざの 先まで かぶさる 布か（こしまでの 上着は、ももの 上で 終わる）。 */
function overKnee({ sit }: Piece): boolean {
  const pos = sit?.getAttribute("position");
  for (let i = 0; i < (pos?.count ?? 0); i += 1)
    if (pos!.getZ(i) > 0.17 && pos!.getY(i) < 0.3) return true;
  return false;
}

/** 関節 × 材質で 1つに まとめる。 */
function merge(
  all: Sewn[],
  print: Material | null,
  sockColor: string,
  detail: Detail,
  leg: number,
): Built {
  const cloth = paint();
  const matOf = (p: Piece) => p.mat ?? (p.print && print ? print : cloth);
  const groups = new Map<string, { on: Joint; mat: Material; list: Sewn[] }>();
  for (const p of all) {
    let mat = matOf(p);
    // もようの 材質は ふつうの 色も 描ける ので、同じ 関節の 布は そちらに まとめる
    if (mat === cloth)
      mat =
        all.find((q) => q.on === p.on && matOf(q).userData.print)?.mat ??
        (print && all.some((q) => q.on === p.on && q.print) ? print : cloth);
    const key = `${p.on}|${mat.uuid}`;
    const g = groups.get(key) ?? { on: p.on, mat, list: [] };
    g.list.push(p);
    groups.set(key, g);
  }
  // 足を のばしても、くつは 元の 大きさの まま ゆかに つく
  const keep = new Matrix4()
    .makeScale(1, 1 / leg, 1)
    .setPosition(0, -JOINT.hip[1] * (1 - 1 / leg), 0);
  const covered = new Set(all.filter(overKnee));
  const open = !covered.size && all.some((p) => p.fold === "shorts");
  const shod = new Set<Joint>();
  const layers = [...groups].map(([key, { on: joint, mat, list }]): Layer => {
    const limb = joint.startsWith("leg");
    const parts = list.map((p) =>
      limb && p.off && leg !== 1 ? { ...p, geo: place(p.geo.clone(), keep) } : p,
    );
    const sum = <P extends Piece>(from: P[], pick: (p: P) => BufferGeometry) => {
      const geos = from.map(pick);
      const g = join(geos);
      if (mat.userData.print) {
        const v = from.flatMap((p, i) =>
          new Array<number>(geos[i]!.getAttribute("position").count).fill(
            p.print ? AROUND[joint] : 0,
          ),
        );
        g.setAttribute("print", new Float32BufferAttribute(v, 1));
        // もようの 位置は、座った 形でも 立った 形の 所で 決める（折った 布で もようが のびない）
        const at = from.flatMap((p, i) => {
          const [a, b] = [p.geo.getAttribute("position"), geos[i]!.getAttribute("position")];
          return Array.from((a.count === b.count ? a : b).array);
        });
        g.setAttribute("printAt", new Float32BufferAttribute(at, 3));
      }
      return g;
    };
    const layer: Layer = { key, on: joint, mat, geo: sum(parts, (p) => p.geo), made: [] };
    if (parts.some((p) => p.sit)) layer.sit = sum(parts, (p) => p.sit ?? p.geo);
    /** はじめて 使う 時に 1回だけ 作る。 */
    const later = (make: () => BufferGeometry) => {
      let g: BufferGeometry | undefined;
      return () => {
        if (!g) layer.made.push((g = atDetail(detail, make)));
        return g;
      };
    };
    if (limb) {
      const legs = parts.filter((p) => !p.off);
      if (mat === cloth || mat.userData.legs)
        layer.socks = later(() =>
          join([...legs.map((p) => p.geo), place(foot(sockColor).scale(1.12, 1, 1.06), keep)]),
        );
      // 正座（座敷。docs/design/08_ランチと飲み会.md §3-5）: 足の 先は、どれか 1つに 付ける
      const first = !shod.has(joint);
      shod.add(joint);
      layer.seiza = later(() => {
        const bent = foldLeg(
          sum(legs, (p) => beforeFold(p, open)),
          covered.size > 0,
        );
        if (!first) return bent;
        const toes = foldedFoot(sockColor);
        if (joint === "legR") mirror(toes);
        const n = toes.getAttribute("position").count;
        if (bent.hasAttribute("print")) {
          toes.setAttribute("print", new Float32BufferAttribute(new Float32Array(n), 1));
          toes.setAttribute("printAt", toes.getAttribute("position").clone());
        }
        return mergeGeometries([bent, toes]);
      });
    } else if (parts.some((p) => p.sit || p.lounge))
      layer.seiza = later(() =>
        sum(parts, (p) => {
          const from = p.sit ? (p.sit.userData.seiza?.() ?? p.sit) : p.lounge?.();
          return from ? kneel(from, covered.has(p)) : p.geo;
        }),
      );
    return layer;
  });
  const tris = layers.reduce((n, l) => n + l.geo.index!.count / 3, 0);
  return { layers, tris };
}
