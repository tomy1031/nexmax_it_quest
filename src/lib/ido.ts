import type { IdoData, IdoPlace } from "@/content/schema";
import type { IdoRoad, IdoTree, Rect2, XZ } from "@/stages/ido/castle-layout";

/**
 * IDO の スマホの 画面（src/ui/hud/IdoPanel.tsx）の 画面に よらない 計算（tests/ido.test.ts）。
 * docs/design/19_案件の構成.md §23-3。
 */

/** 台本の panel "ido" の mode。 */
export type IdoMode =
  | { kind: "start" }
  | { kind: "story"; id: string }
  | { kind: "ticket" }
  | { kind: "map" }
  | { kind: "write" };

/** 物語の id が ある 場所（無ければ 最初の 場所）。 */
export function idoPlaceOfStory(data: IdoData, storyId: string): IdoPlace {
  return data.places.find((p) => p.stories.some((s) => s.id === storyId)) ?? data.places[0]!;
}

const JA = /[぀-ヿ一-鿿]/g;

/**
 * 「どこが 見たいですか」の 1文が 足りないか。正解の ない 入力なので、日本語が 4字より 少ない ときだけ 足りないと する
 * （どの 場所を 書いても よい。英語だけ・空白だけは 書き直して もらう）。
 */
export function idoWriteMiss(text: string): boolean {
  return (text.match(JA) ?? []).length < 4;
}

// ── 現地調査（ido-chosa）。立て札の 置ける 所と、前を 通る 人の 数（docs/design/19_案件の構成.md §24-2） ──

/** 置けない 理由。far は 危なくは ないが、スポットの 丸の 外。 */
export type IdoBlock = "kaidan" | "michi" | "hori" | "mono" | "far";

export interface IdoGround {
  roads: readonly IdoRoad[];
  stairs: readonly Rect2[];
  water: readonly Rect2[];
  solids: readonly Rect2[];
  trees: readonly IdoTree[];
}

const inRect = (r: Rect2, x: number, z: number) =>
  x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;

/** 点から 線分への 近さと、いちばん 近い 点。 */
export function nearestOnRoad(
  road: Pick<IdoRoad, "from" | "to">,
  x: number,
  z: number,
): { d: number; at: [number, number] } {
  const [ax, az] = road.from;
  const [bx, bz] = road.to;
  const dx = bx - ax;
  const dz = bz - az;
  const len2 = dx * dx + dz * dz || 1;
  const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len2));
  const px = ax + dx * u;
  const pz = az + dz * u;
  return { d: Math.hypot(x - px, z - pz), at: [px, pz] };
}

/** 道の 真ん中と する 幅（中心線からの 近さ）。広い 道は 0.8m、細い 道は 幅の 6割。 */
export function roadMiddle(road: Pick<IdoRoad, "half">): number {
  return Math.min(0.8, road.half * 0.6);
}

/**
 * その 点に 立て札を 置けるか。置けない ときは 理由（階段の 途中 → 道の 真ん中 → 堀 → 物 → 丸の 外 の 順に 見る）。
 * 正解の 場所は 決めない（判定するのは 置けない 所だけ。§24-1）。
 */
export function idoBlocked(
  g: IdoGround,
  zone: { at: XZ; r: number },
  x: number,
  z: number,
): IdoBlock | null {
  if (g.stairs.some((r) => inRect(r, x, z))) return "kaidan";
  if (g.roads.some((r) => nearestOnRoad(r, x, z).d < roadMiddle(r))) return "michi";
  if (g.water.some((r) => inRect(r, x, z))) return "hori";
  if (g.solids.some((r) => inRect(r, x, z))) return "mono";
  if (g.trees.some((t) => Math.hypot(x - t.at[0], z - t.at[1]) < t.trunk + 0.15)) return "mono";
  if (Math.hypot(x - zone.at[0], z - zone.at[1]) > zone.r) return "far";
  return null;
}

/** 道から 離れると 見える 人が 減る（1.2m まで 全員・6m で 0）。 */
export function idoSeeRate(d: number): number {
  if (d <= 1.2) return 1;
  if (d >= 6) return 0;
  return (6 - d) / 4.8;
}

/** 立て札と 道の 間に 木が あるか（木の 中心が 線分の 間に あり、葉の 広がりより 近い）。 */
export function idoTreeBetween(
  trees: readonly IdoTree[],
  from: readonly [number, number],
  to: readonly [number, number],
): boolean {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const len2 = dx * dx + dz * dz;
  if (len2 < 1e-6) return false;
  return trees.some((t) => {
    const u = ((t.at[0] - from[0]) * dx + (t.at[1] - from[1]) * dz) / len2;
    if (u <= 0.05 || u >= 0.95) return false;
    const px = from[0] + dx * u;
    const pz = from[1] + dz * u;
    return Math.hypot(t.at[0] - px, t.at[1] - pz) < t.r;
  });
}

/** 木の うしろの 立て札は、見る 人が 3割に なる。 */
export const IDO_TREE_RATE = 0.3;

/**
 * 立て札の 前を 通って、立て札が 目に 入る 人の 数（1時間。ゲームの 中の 作り物の 数）。5人ごとに まるめる。
 * 道ごとに「通る 人 × 近さ（× 木の うしろなら 0.3）」を 出し、いちばん 多い 道の 数に する（同じ 人を 2回 数えない）。
 */
export function idoPassers(g: IdoGround, x: number, z: number): number {
  let best = 0;
  for (const r of g.roads) {
    const { d, at } = nearestOnRoad(r, x, z);
    let n = r.flow * idoSeeRate(d);
    if (n > 0 && idoTreeBetween(g.trees, [x, z], at)) n *= IDO_TREE_RATE;
    best = Math.max(best, n);
  }
  return Math.round(best / 5) * 5;
}
