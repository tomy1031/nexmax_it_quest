import type { IdoData } from "@/content/schema";
import { splitTeamShop } from "@/lib/ido-plan";
import { TEAM_SAVE_PREFIX } from "@/lib/team/sync";
import { t } from "@/lib/t";
import idoJson from "@content/ido.json";

/**
 * チームの 発表の「自分が 言う 文」の カード（第22週の 宿題。docs/design/04_ことばと読む補助.md §15）。
 * 企画シート（docs/design/11_三つの働き方.md §4-4 の IdoPlan）から、発表の 順に 自分の 担当の 文だけを 出す。
 * 文は 学生が 教室で 書いた 物。AI が 文を 作る 機能は 付けない（決まった つなぎの 文だけ ui.json に 置く）。
 * 画面に よらない 計算だけ（tests/happyo.test.ts）。画面は src/app/HappyoCardScreen.tsx。
 *
 * 企画シートは、発表の カードで 読みこんだ ファイルの 控え（PLAN_KEY）と「チームの 企画シート」（/ido-team）の
 * 保存の、新しい ほうを 読む（docs/design/19_案件の構成.md §26-5）。ステージの 企画（大阪城）は チームの 企画では
 * ないので、自動では 読まない（その ファイルを 選べば 読む）。
 * チームの 発表の 画面（/ido-happyo）も 同じ まとまりを スライドに する。
 */

/** 企画シート（IdoPlan）の うち、発表に 使う 所。 */
export interface HappyoPlan {
  placeId: string;
  teamName: string;
  spots: { id: string; name: string; story: string[] }[];
  freeSpotId: string;
  price: number;
  shops: string[];
  reward: string;
  /** だれに 来て ほしいか・値段の 理由（発表の 画面で 書く。無くても よい）。 */
  who?: string;
  priceReason?: string;
}

/** 発表の 1つの まとまり（はじめ・だれに・スポット・無料・値段・店・ごほうび・おわり）。 */
export interface HappyoPart {
  id: string;
  title: string;
  lines: string[];
}

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** 店の 名前だけに する（チームの 企画シートは「種類:名前」、大阪城は 用意した 店の id で 持って いる）。 */
function shopName(key: string): string {
  for (const p of (idoJson as IdoData).places) {
    const hit = p.shops.find((x) => x.id === key);
    if (hit) return hit.name;
  }
  return splitTeamShop(key).name.trim();
}

/** 読んだ 物を 形に 合わせる（ファイルや 端末の 保存は 形が くずれて いる かも しれない）。読めなければ null。 */
export function cleanPlan(v: unknown): HappyoPlan | null {
  if (!v || typeof v !== "object") return null;
  let o = v as Record<string, unknown>;
  // 企画シートの ファイル（{ plan }）・端末の 保存（{ state: { plan } }）は 中の plan を 読む
  for (const wrap of [o.state, o]) {
    const inner = (wrap as { plan?: unknown } | undefined)?.plan;
    if (inner && typeof inner === "object") {
      o = inner as Record<string, unknown>;
      break;
    }
  }
  const spots = Array.isArray(o.spots)
    ? o.spots
        .map((s, i) => {
          const x = (s ?? {}) as Record<string, unknown>;
          const story = Array.isArray(x.story) ? x.story.map(str).filter(Boolean).slice(0, 3) : [];
          return { id: str(x.id) || `spot-${i + 1}`, name: str(x.name), story };
        })
        .filter((s) => s.name)
    : [];
  if (spots.length === 0) return null;
  const price = typeof o.price === "number" && Number.isFinite(o.price) ? Math.round(o.price) : 0;
  return {
    placeId: str(o.placeId),
    teamName: str(o.teamName),
    spots,
    freeSpotId: str(o.freeSpotId),
    price: Math.max(0, price),
    shops: Array.isArray(o.shops) ? o.shops.map((x) => shopName(str(x))).filter(Boolean) : [],
    reward: str(o.reward),
    who: str(o.who),
    priceReason: str(o.priceReason),
  };
}

/** 場所の 名前（企画シートの placeId）。知らない 場所は 空。 */
function placeName(placeId: string): string {
  if (placeId === "phnom-penh") return t("happyo.placePhnomPenh");
  if (placeId === "osaka-castle") return t("happyo.placeOsaka");
  return "";
}

/**
 * 発表の 順の まとまり。決まった つなぎの 文（「1つ目は 〜です。」など）と、学生が 書いた 文を 並べる。
 * 書いて いない 所（物語・店・ごほうびが 空）は 出さない。
 */
export function happyoParts(plan: HappyoPlan): HappyoPart[] {
  const parts: HappyoPart[] = [];
  const place = placeName(plan.placeId);
  parts.push({
    id: "open",
    title: t("happyo.partOpen"),
    lines: [
      ...(plan.teamName ? [t("happyo.open1", { team: plan.teamName })] : []),
      place ? t("happyo.open2", { place }) : t("happyo.open2any"),
    ],
  });
  if (plan.who) parts.push({ id: "who", title: t("happyo.partWho"), lines: [plan.who] });
  plan.spots.forEach((s, i) =>
    parts.push({
      id: `spot:${s.id}`,
      title: t("happyo.partSpot", { n: i + 1, name: s.name }),
      lines: [t("happyo.spot", { n: i + 1, name: s.name }), ...s.story],
    }),
  );
  const free = plan.spots.find((s) => s.id === plan.freeSpotId);
  if (free)
    parts.push({
      id: "free",
      title: t("happyo.partFree"),
      lines: [t("happyo.free", { name: free.name })],
    });
  if (plan.price > 0)
    parts.push({
      id: "price",
      title: t("happyo.partPrice"),
      lines: [
        t("happyo.price", { price: plan.price.toLocaleString("ja-JP") }),
        ...(plan.priceReason ? [plan.priceReason] : []),
      ],
    });
  if (plan.shops.length > 0)
    parts.push({
      id: "shop",
      title: t("happyo.partShop"),
      lines: [t("happyo.shop", { shops: plan.shops.join(t("skit.sep")) })],
    });
  if (plan.reward)
    parts.push({
      id: "reward",
      title: t("happyo.partReward"),
      lines: [t("happyo.reward"), plan.reward],
    });
  parts.push({ id: "close", title: t("happyo.partClose"), lines: [t("happyo.close")] });
  return parts;
}

/** カードの 1つ（自分の まとまり。前の 人の 最後の 文が 合図）。 */
export interface HappyoCardItem {
  /** 発表の 中の 順（1から）。 */
  order: number;
  part: HappyoPart;
  /** 前の まとまりを ほかの 人が 言う ときの、その 最後の 文（自分が 続けて 言う ときと 最初は null）。 */
  cue: string | null;
}

/** 自分の 担当の まとまりだけを、発表の 順に 出す。 */
export function myCard(parts: readonly HappyoPart[], mine: ReadonlySet<string>): HappyoCardItem[] {
  const out: HappyoCardItem[] = [];
  parts.forEach((part, i) => {
    if (!mine.has(part.id)) return;
    const prev = parts[i - 1];
    out.push({
      order: i + 1,
      part,
      cue: prev && !mine.has(prev.id) ? (prev.lines[prev.lines.length - 1] ?? null) : null,
    });
  });
  return out;
}

// ── 端末の 保存 ──

/** 読みこんだ ファイルの 控え。savedAt で、チームの 企画シートの 保存と 新しい ほうを 使う。 */
export const PLAN_KEY = "nexmax-it-quest:happyo-plan";
/** 前の 名前（これで 残して いた 端末の ために 読む）。 */
const OLD_PLAN_KEY = "nexmax-it-quest:ido-plan:phnom-penh";
/** チームの 企画シート（/ido-team）の 端末の 保存。 */
export const TEAM_PLAN_KEY = `${TEAM_SAVE_PREFIX}phnom-penh`;
const MINE_KEY = "nexmax-it-quest:happyo-mine";

function readPlan(key: string): { plan: HappyoPlan; at: string } | null {
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? "null") as unknown;
    const plan = cleanPlan(raw);
    return plan ? { plan, at: str((raw as { savedAt?: unknown }).savedAt) } : null;
  } catch {
    return null;
  }
}

export function loadPlan(): HappyoPlan | null {
  const file = readPlan(PLAN_KEY) ?? readPlan(OLD_PLAN_KEY);
  const team = readPlan(TEAM_PLAN_KEY);
  if (file && team) return (team.at > file.at ? team : file).plan;
  return (file ?? team)?.plan ?? null;
}

export function savePlan(plan: HappyoPlan): void {
  try {
    localStorage.setItem(PLAN_KEY, JSON.stringify({ plan, savedAt: new Date().toISOString() }));
  } catch {
    // 残せなくても 画面の 中では 使える
  }
}

export function loadMine(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(MINE_KEY) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function saveMine(ids: readonly string[]): void {
  try {
    localStorage.setItem(MINE_KEY, JSON.stringify(ids));
  } catch {
    // 残せなくても 画面の 中では 使える
  }
}

// ── チームの 発表の 画面（/ido-happyo。docs/design/19_案件の構成.md §26-5） ──

/** スライド 1まい。 */
export interface HappyoSlide {
  id: string;
  icon: string;
  title: string;
  /** スライドに いつも 出す 短い 物（場所・値段・店の 名前など）。 */
  big: string;
  /** 言う 文（はじめは かくす。紙を 見ないで 言う ため）。 */
  lines: string[];
  /** 地図の 点（まわる 順の 名前）。 */
  pins?: string[];
}

const SLIDE_ICON: Record<string, string> = {
  open: "🎤",
  who: "🙋",
  spot: "📍",
  free: "🎁",
  price: "🎟️",
  shop: "🗺️",
  reward: "🏅",
  close: "🙇",
};

/** 企画シートから、発表の スライドを 自動で 作る（決まった 形。AI は 使わない）。 */
export function happyoSlides(plan: HappyoPlan): HappyoSlide[] {
  const place = placeName(plan.placeId);
  const free = plan.spots.find((s) => s.id === plan.freeSpotId)?.name ?? "";
  const big = (id: string): string => {
    if (id === "open") return [place, "IDO"].filter(Boolean).join(" ");
    if (id.startsWith("spot:")) return plan.spots.find((s) => `spot:${s.id}` === id)?.name ?? "";
    if (id === "free") return free;
    if (id === "price") return t("ido.price", { price: plan.price.toLocaleString("en-US") });
    if (id === "shop") return plan.shops.join(t("skit.sep"));
    return "";
  };
  const slides = happyoParts(plan).map<HappyoSlide>((p) => ({
    id: p.id,
    icon: SLIDE_ICON[p.id.split(":")[0]!] ?? "📄",
    title: p.title,
    big: big(p.id),
    lines: p.lines,
  }));
  const at = slides.findIndex((s) => s.id.startsWith("spot:"));
  if (at >= 0)
    slides.splice(at, 0, {
      id: "map",
      icon: "🗺️",
      title: t("happyo.partMap"),
      big: "",
      lines: [t("happyo.map", { n: plan.spots.length })],
      pins: plan.spots.map((s) => s.name),
    });
  return slides;
}

/** 残り時間の 表示（3分の 時計。0 より 下は 出さない）。 */
export const HAPPYO_SECONDS = 180;
export function clockText(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
