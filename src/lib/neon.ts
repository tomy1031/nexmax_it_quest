/**
 * ネオンモールの 仕事（SES「ポイントの 計算」）の 画面の 計算だけ（画面に よらない。tests/neon.test.ts）。
 * docs/design/29_ネオンモールの仕事.md。文は content/neon.json、ポイントの 決まりは src/lib/kumitate.ts（仕様書 1.4）。
 */
import neonJson from "@content/neon.json";
import type { NeonFile } from "@/content/schema";
import { pointsBySpec, type Day } from "@/lib/kumitate";
import { normalizeJa } from "@/lib/voice-check";

export const NEON = neonJson as unknown as NeonFile;

/** 桁を 区切った 数（1,000）。 */
export const comma = (n: number): string => n.toLocaleString("en-US");

/** はらった 金額の ポイント（仕様書 1.4）。火曜日は 2倍。 */
export const pointOf = (yen: number, day: Day = "wed"): number =>
  pointsBySpec({ id: "neon", yen, day, expected: null }, "1.4") ?? 0;

// ── 木村さんに 見せる 買い物（火曜日） ──

export type Kaimono = NeonFile["miseru"]["kinds"][number];
/** 見せる 番（台本の mode toosu:<a・b・c>。han は あとから 見せる 半額の 商品）。 */
export const MISE_SLOTS = ["a", "b", "c"] as const;
export type MiseSlot = (typeof MISE_SLOTS)[number] | "han";

export const kaimonoById = (id: string): Kaimono | undefined =>
  NEON.miseru.kinds.find((k) => k.id === id);

export const isHangaku = (k: Kaimono): boolean => k.price !== undefined && k.price !== k.yen;

/** 選ぶ・やめる（押した 順番が 見せる 順番。3つまで）。 */
export function pickMise(picked: readonly string[], id: string): string[] {
  if (picked.includes(id)) return picked.filter((x) => x !== id);
  return picked.length >= MISE_SLOTS.length ? [...picked] : [...picked, id];
}

/** 選んだ 3つを、台本の 変数に する（misea = 600円の 時の「n600」など。han = 半額を 選んだ）。 */
export function miseVars(picked: readonly string[]): Record<string, string> {
  const out: Record<string, string> = { misehan: picked.includes("han") ? "1" : "" };
  MISE_SLOTS.forEach((slot, i) => {
    out[`mise${slot}`] = picked[i] ?? "";
  });
  return out;
}

/** 台本の mode（toosu:a など）から、レジに 通す 買い物。選んで いない（途中から 始めた）ときは はじめの 物。 */
export function kaimonoFor(slot: string, vars: Readonly<Record<string, string>>): Kaimono {
  const id = slot === "han" ? "han" : vars[`mise${slot}`];
  const i = Math.max(0, (MISE_SLOTS as readonly string[]).indexOf(slot));
  return kaimonoById(id ?? "") ?? NEON.miseru.kinds[i]!;
}

/** レジの 画面に 出す 数（台本の 変数。%rejien%円・%rejipt%ポイント。rejiyen は 桁を 区切らない 数）。見せる 日は 火曜日。 */
export function rejiVars(k: Kaimono): Record<string, string> {
  return {
    rejien: comma(k.yen),
    rejiyen: String(k.yen),
    rejipt: String(pointOf(k.yen, "tue")),
    rejiid: k.id,
  };
}

// ── カードが 無い 時に する こと（時計が 進む） ──

/** 気づいた 時刻（12時55分）を 0分と する。 */
export const KIZUITA = 12 * 60 + 55;
/** 1か所 さがす 時間・言ってから 止まるまで・受付へ 行ってから 止まるまで（分）。 */
export const SAGASU_MIN = 5;
export const IU_MIN = 1;
export const UKETSUKE_MIN = 3;

export type TokeiAct = "iu" | "uketsuke" | "sagasu";
export interface TokeiState {
  /** 今の 時刻（分）。 */
  now: number;
  /** さがした 回数。 */
  sagashita: number;
  /** 決まった 道（まだなら null）。 */
  michi: "iu" | "uketsuke" | "osoi" | null;
  /** カードが 止まった 時刻（分）。 */
  tomaru: number | null;
}

export const startTokei = (): TokeiState => ({
  now: KIZUITA,
  sagashita: 0,
  michi: null,
  tomaru: null,
});

/** 1つ する。2か所 さがすと 1時5分に なり、奥田さんが 来て、そこで 言う。 */
export function actTokei(s: TokeiState, act: TokeiAct): TokeiState {
  if (s.michi) return s;
  if (act === "iu") return { ...s, michi: "iu", tomaru: s.now + IU_MIN };
  if (act === "uketsuke") return { ...s, michi: "uketsuke", tomaru: s.now + UKETSUKE_MIN };
  const now = s.now + SAGASU_MIN;
  const sagashita = s.sagashita + 1;
  if (sagashita < NEON.tokei.sagashita.length) return { ...s, now, sagashita };
  return { now, sagashita, michi: "osoi", tomaru: now + IU_MIN };
}

export const hhmm = (min: number): { h: number; m: number } => ({
  h: Math.floor(min / 60) > 12 ? Math.floor(min / 60) - 12 : Math.floor(min / 60),
  m: min % 60,
});

/** 「12時56分」「1時6分」（昼なので 1時と 言う）。 */
export function clockJa(min: number): string {
  const { h, m } = hhmm(min);
  return NEON.tokei.clock.replace("%h%", String(h)).replace("%m%", String(m));
}

/** 台本の 変数（michi = する ことの 道・tomaru = 止まった 時刻・nagasa = 気づいてから 止まるまでの 分）。 */
export function tokeiVars(s: TokeiState): Record<string, string> {
  const tomaru = s.tomaru ?? KIZUITA + IU_MIN;
  return {
    michi: s.michi ?? "iu",
    tomaru: String(tomaru),
    nagasa: String(tomaru - KIZUITA),
  };
}

// ── 夕方の エレベーターの 1分 ──

export type IchipunKey = keyof NeonFile["ichipun"]["replies"];

const HAS_NUMBER = /12000|12千|いちまん|1万2/;

/** 学生の 文から、松井社長の 返事を 1つ 決める。1つの 返事は 1回だけ（said に ある 物は もう 言わない）。 */
export function ichipunKey(text: string, said: readonly IchipunKey[]): IchipunKey {
  const s = normalizeJa(text);
  if (!/[ぁ-ん一-龠a-z0-9]{2}/.test(s)) return "wakaranai";
  const found: IchipunKey[] = [];
  if (HAS_NUMBER.test(s)) found.push("kazu");
  if (/(?:まちがい|間違い|みす|えら)(?:は|が|も)?(?:0|ぜろ|ありませ|無|な)/.test(s))
    found.push("zero");
  if (/(?:入館証|にゅうかんしょう|か[あー]?どを?(?:なく|無く|落と|おと)|なくし)/.test(s))
    found.push("card");
  if (
    /(?:困|こま(?:り|った)|(?:聞|き)(?:きました|いた)|質問|しつもん|相談|そうだん|割引|わりびき|(?:書|か)いて(?:い|あり)?(?:ません|ない|なかった)|分からな|わからな)/.test(
      s,
    )
  )
    found.push("komatta");
  if (/(?:お?店|おみせ|みんな|お客さん|食堂).*(?:使|つか)|(?:使|つか)(?:って|われ)/.test(s))
    found.push("tsukau");
  // 「計算の まちがいが ありました」には「いいですね」と 言わない
  const machigai = /(?:まちがい|間違い|みす|えら)(?:は|が|も)?あり(?:ました|ます)/.test(s);
  if (!machigai && /(?:ぽいんと|計算|けいさん|(?:作|つく)り|でき(?!ません|ない|なかった))/.test(s))
    found.push("dekita");
  return found.find((k) => !said.includes(k)) ?? "hai";
}

/** 書いた 文を 話す 時間（秒）。声で 話す 人と 同じ くらいに 数える。 */
export const typedSeconds = (text: string): number =>
  Math.max(2, [...text.replace(/\s/g, "")].length * NEON.ichipun.secondsPerChar);

/** 残りの 秒から、今の 階（はじめは floors 階、0秒で 1階）。 */
export function floorAt(left: number): number {
  const { floors, seconds } = NEON.ichipun;
  const k = Math.min(1, Math.max(0, left / seconds));
  return 1 + Math.ceil(k * (floors - 1));
}

/** 言った 文の 数（「〜ました。〜です。」は 2つ）。1つだけで おわった 人には、もう 1つ 聞く。 */
export const sentenceCount = (texts: readonly string[]): number =>
  texts
    .join("。")
    .split(/[。．！？!?\n]+/)
    .filter((x) => normalizeJa(x).length >= 2).length;
