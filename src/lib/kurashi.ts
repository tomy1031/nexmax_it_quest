import kurashiJson from "@content/kurashi.json";
import type { KurashiDoc, KurashiField, KurashiFile, KurashiStepOf } from "@/content/schema";
import { withClient } from "@/lib/clients";
import { hasAny } from "@/lib/renraku";
import { readMarineNumber } from "@/lib/marine";

/**
 * 生活の ステージ（国際郵便・台風・出張・年末調整）の 作業の 資料と 判定（content/kurashi.json。
 * docs/design/25_生活のステージ2.md §4）。画面に よらない（tests/kurashi.test.ts）。
 * 選ぶ・分ける・1文 書く・数字は 受託の 作業（src/lib/marine.ts）と 同じ 判定を 使い、ここには 足りない 形だけ 置く。
 */
export const KURASHI = withClient(kurashiJson as unknown as KurashiFile);

export type KurashiWork = KurashiFile["works"][number];

export function kurashiWork(id: string): KurashiWork {
  return KURASHI.works.find((w) => w.id === id) ?? KURASHI.works[0]!;
}

export function kurashiDocOf(id: string | undefined): KurashiDoc | null {
  return KURASHI.docs.find((d) => d.id === id) ?? null;
}

const bare = (s: string) =>
  s
    .normalize("NFKC")
    .replace(/[\s。、.,!！]/g, "")
    .toLowerCase();

/** 1つの 欄。fix は ✕の ときの 直す こと 1つ。 */
export function judgeField(f: KurashiField, text: string): { ok: boolean; fix: string } {
  const ng = (fix: string) => ({ ok: false, fix });
  if (!text.trim()) return ng(f.fix);
  if (f.kind === "num")
    return readMarineNumber(text) === f.answer ? { ok: true, fix: "" } : ng(f.fix);
  const s = text.normalize("NFKC");
  // 英語の 欄に 日本語の 字が ある
  if (f.kind === "latin" && !/^[\x20-\x7e]+$/.test(s)) return ng(f.fix);
  if (f.tooShort?.anyOf.some((w) => bare(w) === bare(s))) return ng(f.tooShort.fix);
  const has = (anyOf: string[]) =>
    f.kind === "latin" ? anyOf.some((w) => bare(s).includes(bare(w))) : hasAny(s, anyOf);
  const lack = f.need?.find((n) => !has(n.anyOf));
  return lack ? ng(lack.fix) : { ok: true, fix: "" };
}

export type SeatStep = KurashiStepOf<"seat">;
export const SEAT_COLS = ["A", "B", "C", "D", "E"] as const;
export type SeatCol = (typeof SEAT_COLS)[number];

export function judgeSeat(step: SeatStep, col: SeatCol): { ok: boolean; text: string } {
  if (col === step.col) return { ok: true, text: step.ok };
  return { ok: false, text: col === "A" || col === "E" ? step.fixSide : step.fixAisle };
}
