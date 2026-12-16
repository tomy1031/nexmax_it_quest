import { t } from "@/lib/t";

/**
 * チームの 発表の「自分が 言う 文」の カード（第22週の 宿題。docs/design/04_ことばと読む補助.md §15）。
 * 企画シート（docs/design/11_三つの働き方.md §4-4 の IdoPlan）から、発表の 順に 自分の 担当の 文だけを 出す。
 * 文は 学生が 教室で 書いた 物。AI が 文を 作る 機能は 付けない（決まった つなぎの 文だけ ui.json に 置く）。
 * 画面に よらない 計算だけ（tests/happyo.test.ts）。画面は src/app/HappyoCardScreen.tsx。
 *
 * つなぐ 時に合わせる: 企画シートの 画面（ido-kikaku）が まだ 本体に 無い。形は §4-4 の とおりに 置き、
 * 端末の 保存の 名前（PLAN_KEY）と ファイルの 形は、企画シートの 画面が できたら そちらに そろえる。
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
}

/** 発表の 1つの まとまり（はじめ・スポット・無料・値段・店・ごほうび・おわり）。 */
export interface HappyoPart {
  id: string;
  title: string;
  lines: string[];
}

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** 読んだ 物を 形に 合わせる（ファイルや 端末の 保存は 形が くずれて いる かも しれない）。読めなければ null。 */
export function cleanPlan(v: unknown): HappyoPlan | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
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
    shops: Array.isArray(o.shops) ? o.shops.map(str).filter(Boolean) : [],
    reward: str(o.reward),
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
      lines: [t("happyo.price", { price: plan.price.toLocaleString("ja-JP") })],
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

/** 企画シートの 保存の 名前（つなぐ 時に合わせる。チームの 課題は プノンペン）。 */
export const PLAN_KEY = "nexmax-it-quest:ido-plan:phnom-penh";
const MINE_KEY = "nexmax-it-quest:happyo-mine";

export function loadPlan(): HappyoPlan | null {
  try {
    return cleanPlan(JSON.parse(localStorage.getItem(PLAN_KEY) ?? "null"));
  } catch {
    return null;
  }
}

export function savePlan(plan: HappyoPlan): void {
  try {
    localStorage.setItem(PLAN_KEY, JSON.stringify(plan));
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
