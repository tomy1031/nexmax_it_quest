import foodsJson from "@content/foods.json";
import type { FoodEntry } from "@/content/schema";

/**
 * 料理の データ（content/foods.json。docs/design/08_ランチと飲み会.md §2）。
 * 画面は src/ui/hud/FoodMenu.tsx（メニューの 画面・料理の カード・料理が 来る 画面・食べ物ずかん）。
 */
export const FOODS = foodsJson.foods as FoodEntry[];

const BY_ID = new Map(FOODS.map((f) => [f.id, f]));

export function foodById(id: string): FoodEntry | undefined {
  return BY_ID.get(id);
}

/** 社員食堂の メニュー（料理と、この 会社の 食堂の ねだん。docs/design/19_案件の構成.md §2）。データの 順番の まま。 */
export function shokudoMenu(): { food: FoodEntry; price: number }[] {
  const list = (foodsJson as { shokudo?: { id: string; price: number }[] }).shokudo ?? [];
  return list.flatMap((m) => {
    const food = BY_ID.get(m.id);
    return food ? [{ food, price: m.price }] : [];
  });
}

/** メニューに 出す 料理（初級は basic、上級は advanced）。データの 順番の まま。 */
export function menuFoods(level: FoodEntry["level"], all: readonly FoodEntry[] = FOODS) {
  return all.filter((f) => f.level === level);
}

/**
 * 絵と 説明を かくすか。「？」の 料理は、たのむまで 名前だけ 出す。
 * 1度 たのんだ（食べ物ずかんに 入った）料理は、もう かくさない。
 */
export function isHidden(food: FoodEntry, eaten: readonly string[]): boolean {
  return food.mystery === true && !eaten.includes(food.id);
}

/**
 * 「調べる」の かぎ（content/research.json の サイトは food-<かぎ>。調べた 印も この かぎで 残す）。
 * 居酒屋の からあげと からあげ定食のように、同じ 料理は 同じ サイトを 使う（research）。
 */
export function researchKey(food: FoodEntry): string {
  return food.research ?? food.id;
}

/** 食べ物ずかんの 数（たのんだ 数・全部の 数・まだ うまって いない「？」の 数）。 */
export function foodBookCount(eaten: readonly string[], all: readonly FoodEntry[] = FOODS) {
  const got = all.filter((f) => eaten.includes(f.id)).length;
  const mysteryLeft = all.filter((f) => isHidden(f, eaten)).length;
  return { got, total: all.length, mysteryLeft };
}

/**
 * 声の 会話（content/talks.json）の 判定の ことばの 組の 中の「%food%」を、メニューで 決めた 料理の
 * 聞こえ方（heard。漢字でも かなでも よい）に 置きかえる。料理が 決まって いない ときは、その 組を 外す。
 */
export function fillFoodCheck(
  groups: readonly (readonly string[])[],
  vars: Record<string, string>,
): string[][] {
  const food = vars.foodid ? foodById(vars.foodid) : undefined;
  const out: string[][] = [];
  for (const g of groups) {
    if (!g.includes("%food%")) out.push([...g]);
    else if (food) out.push([...food.heard, ...g.filter((x) => x !== "%food%")]);
  }
  return out;
}

/**
 * 上級の ランチで、はじめに たのんだ 料理が 売り切れに なるか（docs/design/08_ランチと飲み会.md §2）。
 * はじめて 遊ぶ ときは、いつも 売り切れ（たのみ直す 練習を 全員が する）。2回目からは、売り切れない ことも ある。
 * roll は 0 以上 1 未満の でたらめな 数。
 */
export function soldOutNow(clearedBefore: boolean, roll: number): boolean {
  return !clearedBefore || roll < 0.5;
}
