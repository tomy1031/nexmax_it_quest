import type { ListeningFile } from "@/content/schema";
import { LISTENINGS } from "@/lib/listening/content";
import type { LineProgress, WholeProgress } from "@/lib/listening/lines";

/** 「聞く 練習」の 一覧に 出る もの（全体を 聞いて うめる 練習で、どの ステージの 物か 分かる もの）。 */
export type PracticeFile = ListeningFile & {
  place: NonNullable<ListeningFile["place"]>;
  lines: NonNullable<ListeningFile["lines"]>;
};

const isPractice = (f: ListeningFile): f is PracticeFile => Boolean(f.place && f.lines);

/** 一覧（週の 順。同じ 週は id の 順）。 */
export const PRACTICES: readonly PracticeFile[] = Object.values(LISTENINGS)
  .filter(isPractice)
  .sort((a, b) => a.place.week - b.place.week || a.id.localeCompare(b.id));

export const practiceById = (id: string): PracticeFile | undefined =>
  PRACTICES.find((f) => f.id === id);

/** 週ごとの かたまり（一覧の 画面と 宿題の 一覧）。 */
export function practiceWeeks(
  files: readonly PracticeFile[] = PRACTICES,
): { week: number; files: PracticeFile[] }[] {
  const out: { week: number; files: PracticeFile[] }[] = [];
  for (const f of files) {
    const last = out.at(-1);
    if (last?.week === f.place.week) last.files.push(f);
    else out.push({ week: f.place.week, files: [f] });
  }
  return out;
}

/** もう 聞けるか（その ステージを 終えた、または 一度でも 打った）。 */
export function canPractice(
  f: PracticeFile,
  stages: Readonly<Record<string, { cleared?: boolean } | undefined>>,
  progress: Readonly<Record<string, Record<number, LineProgress>>>,
): boolean {
  return Boolean(stages[f.place.stage]?.cleared) || Object.keys(progress[f.id] ?? {}).length > 0;
}

/** 文ごとの いちばん 高い ％（まだは 0）。 */
export function lineBests(f: PracticeFile, mine: Record<number, LineProgress> = {}): number[] {
  return f.script.map((_, i) => mine[i]?.best ?? 0);
}

/** 話 全体の いちばん 高い ％。前の 形（1文ずつ）の 記録だけの ときは、文の ％を 平均する。 */
export function wholeBest(
  f: PracticeFile,
  whole: WholeProgress | undefined,
  mine: Record<number, LineProgress> | undefined,
): number {
  if (whole?.best !== undefined) return whole.best;
  const bests = lineBests(f, mine);
  return Math.floor(bests.reduce((a, b) => a + b, 0) / bests.length);
}
