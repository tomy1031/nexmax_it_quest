import horensoJson from "@content/horenso.json";
import type { HorensoBoxId, HorensoData } from "@/content/schema";
import { fetchMine, readMine, type MineEntry } from "@/lib/answers";
import { t, type UiKey } from "@/lib/t";

/**
 * 3つの 伝え方（台本の panel "horenso"。docs/design/19_案件の構成.md §5）。データは content/horenso.json。
 * 画面に よらない 計算（前に 書いた 文を 選ぶ・書いた 文の 判定）は ここ（tests/horenso.test.ts）。
 */
export const HORENSO = horensoJson as HorensoData;

export type HorensoCard = HorensoData["cards"][number];
export type HorensoScene = HorensoData["scenes"][number];
export type HorensoBox = HorensoData["boxes"][number];

export function boxOf(id: HorensoBoxId): HorensoBox {
  return HORENSO.boxes.find((b) => b.id === id)!;
}

/** 前に 書いた 文の カード（mine = 自分が 書いた 文。false なら 見本）。 */
export interface PastCard {
  card: HorensoCard;
  text: string;
  mine: boolean;
}

/** カードで さがす 答えの id（全部）。 */
export function pastItemIds(cards: readonly HorensoCard[] = HORENSO.cards): string[] {
  return [...new Set(cards.flatMap((c) => c.parts.flat()))];
}

/**
 * カードごとに、前に 書いた 文を 選ぶ。parts の 1つずつで、前から 順に さがして 見つかった 物を つなげる。
 * 1つでも 見つからない parts が あれば、そのカードは 見本の 文に する（半分だけの 文を 出さない）。
 * 端末の 記録（local）を 先に、無ければ DB（db）。合格した 文が あれば そちらを 使う。
 */
export function pickPast(
  cards: readonly HorensoCard[],
  local: Readonly<Record<string, MineEntry>>,
  db: Readonly<Record<string, MineEntry>> = {},
): PastCard[] {
  const best = (id: string): MineEntry | undefined => {
    const a = local[id];
    const b = db[id];
    if (a && b) return b.ok && !a.ok ? b : a;
    return a ?? b;
  };
  return cards.map((card) => {
    const found = card.parts.map((ids) => {
      const hits = ids.map(best).filter((x): x is MineEntry => Boolean(x?.a.trim()));
      return (hits.find((h) => h.ok) ?? hits[0])?.a.trim();
    });
    if (found.every(Boolean)) return { card, text: found.join(" "), mine: true };
    return { card, text: card.sample, mine: false };
  });
}

/** 端末と DB から、前に 書いた 文を 読む（足りない 時だけ DB を 見る）。 */
export async function loadPast(cards: readonly HorensoCard[] = HORENSO.cards): Promise<PastCard[]> {
  const local = readMine();
  const first = pickPast(cards, local);
  if (first.every((p) => p.mine)) return first;
  const db = await fetchMine(pastItemIds(cards));
  return pickPast(cards, local, db);
}

/** 名前の 札を 付ける 文（おわりの 1枚。docs/design/24_レクチャーの時間.md §12-1）。week が null なら 今日 書いた 文。 */
export interface FudaCard {
  id: string;
  box: HorensoBoxId;
  text: string;
  mine: boolean;
  week: number | null;
}

/**
 * 自分の 文に 名前が 付く 1枚の カード: 名前ごとに 2つまで（前に 書いた 文を 1つ・今日 合格した 文を 1つ）。
 * 自分の 文を 先に 選ぶ。今日の 文が 無い 名前は、前の 週の 文で うめる。
 */
export function fudaCards(
  past: readonly PastCard[],
  written: Readonly<Record<string, string>>,
): FudaCard[] {
  return HORENSO.boxes.flatMap((b) => {
    const before = past
      .filter((p) => p.card.box === b.id)
      .sort((x, y) => Number(y.mine) - Number(x.mine))
      .map((p) => ({ id: p.card.id, box: b.id, text: p.text, mine: p.mine, week: p.card.week }));
    const today = HORENSO.scenes
      .filter((s) => s.box === b.id && written[s.id])
      .map((s) => ({ id: s.id, box: b.id, text: written[s.id]!, mine: true, week: null }));
    return [...before.slice(0, 1), ...today, ...before.slice(1)].slice(0, 2);
  });
}

/** 書いた 最初の 1文の 足りない 所（無ければ 空）。 */
export type KotobaMiss = "name" | "call" | "polite" | "tilde" | "topic";
const MISS_KEY: Record<KotobaMiss, UiKey> = {
  tilde: "horenso.miss.tilde",
  topic: "horenso.miss.topic",
  name: "horenso.miss.name",
  call: "horenso.miss.call",
  polite: "horenso.miss.polite",
};

/**
 * 最初の 1文を 決まりで 見る（AI は 使わない）: 選んだ 名前（報告・連絡・相談）・だれに 言うか（〜さん・みなさん）・
 * 「です」「ます」「ました」などで 終わるか。足りない 所を 前から 順に 返す。
 * 型の「〜」が 残って いたら、それだけ 返す。keys（場面の ことば）が あれば、どれか 1つ 入って いるかも 見る。
 */
export function judgeKotoba(
  text: string,
  box: HorensoBoxId,
  keys?: readonly string[],
): KotobaMiss[] {
  const s = text.replace(/\s+/g, "");
  if (/[〜～~]/.test(s)) return ["tilde"];
  const out: KotobaMiss[] = [];
  if (!s.includes(boxOf(box).name) && !s.includes(boxOf(box).kana)) out.push("name");
  if (!/さん|みなさん|皆さん|みんな|皆様|みなさま/.test(s)) out.push("call");
  if (keys && !keys.some((k) => s.includes(k))) out.push("topic");
  if (
    !/(です|ます|ました|でした|ません|ください|でしょうか|ましょう|ますか|ですか)[ねよ]?[。．.!！?？]*$/.test(
      s,
    )
  )
    out.push("polite");
  return out;
}

/** 足りない 所の 直し方（1つ 1行）。 */
export function missText(miss: KotobaMiss, box: HorensoBoxId): string {
  return t(MISS_KEY[miss], { name: boxOf(box).name });
}
