import data from "@content/day-clock.json";
import type { UiKey } from "@/lib/t";
import { STAGE_ORDER, type SavedStages, type StageNode } from "@/app/stage-order";
import type { AreaTheme } from "@/three/town-layout";

/**
 * 1日の 時計（docs/design/12_1日目の流れ.md §7-2）。画面に よらない 計算だけ（tests/day-clock.test.ts）。
 * 日ごとの データは content/day-clock.json（どの エリアか・時刻・絵・短い 題）、並びは stage-order.ts の STAGE_ORDER。
 * ここで 並びを 作らない（京都など、ほかの 人が STAGE_ORDER に 足しても、その まま ついて くる）。
 */

export interface ClockStep {
  node: StageNode;
  /** 時刻（H:MM）。データに 無い ステージは 空。 */
  time: string;
  /** public/ からの 絵の 道。データに 無い ステージは null（ステージの 絵文字を 出す）。 */
  img: string | null;
  labelKey: UiKey;
}

export interface DayClockDef {
  id: string;
  dayKey: UiKey;
  areas: readonly AreaTheme[];
  steps: readonly ClockStep[];
}

const daysOf = (order: readonly StageNode[]): readonly DayClockDef[] =>
  data.days.map((d) => {
    const steps = d.steps as Record<string, { time: string; img: string; labelKey: string }>;
    const areas = d.areas as AreaTheme[];
    return {
      id: d.id,
      dayKey: d.dayKey as UiKey,
      areas,
      steps: order
        // 前の 日の 準備は、1日目の 時計に 入れない
        .filter((n) => areas.includes(n.area) && !n.warmup)
        .map((node) => {
          const s = steps[node.save];
          return {
            node,
            time: s?.time ?? "",
            img: s ? `img/ui/flow/${s.img}.webp` : null,
            labelKey: (s?.labelKey ?? node.labelKey) as UiKey,
          };
        }),
    };
  });

/** 元の 並びの 時計。 */
export const DAY_CLOCKS: readonly DayClockDef[] = daysOf(STAGE_ORDER);

/** その ステージ（保存の id）が 入って いる 日の 時計。無ければ undefined。 */
export function dayClockOfSave(
  save: string,
  order: readonly StageNode[] = STAGE_ORDER,
): DayClockDef | undefined {
  return daysOf(order).find((d) => d.steps.some((s) => s.node.save === save));
}

/** その エリアが 入って いる 日の 時計。 */
export function dayClockOfArea(
  area: AreaTheme,
  order: readonly StageNode[] = STAGE_ORDER,
): DayClockDef | undefined {
  return daysOf(order).find((d) => d.areas.includes(area));
}

export type StepMark = "done" | "now" | "later";

/**
 * 時計の 1つずつの 印。done = クリアした（スタンプ）・now = 今 / 次（光る。いつも 1つまで）・later = まだ。
 * now: 渡されれば その ステージ、無ければ まだ クリアして いない いちばん 前の ステージ（全部 クリアなら 無し）。
 * allDone: その 日の 最後の 場面（台本の day-clock complete）。今の ステージも 終わった ものと して 数える。
 */
export function stepMarks(
  day: DayClockDef,
  saved: SavedStages,
  opts: { now?: string; allDone?: boolean } = {},
): StepMark[] {
  if (opts.allDone)
    return day.steps.map(({ node }) =>
      saved[node.save]?.cleared || node.save === opts.now ? "done" : "later",
    );
  const nowSave =
    opts.now ??
    day.steps.find((s) => !s.node.optionalExperience && !saved[s.node.save]?.cleared)?.node.save ??
    null;
  return day.steps.map((s) =>
    s.node.save === nowSave ? "now" : saved[s.node.save]?.cleared ? "done" : "later",
  );
}

/** 時刻を 分に（「8:30」→ 510）。空なら null。 */
export function minutesOf(time: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** 夕方（17時）から あとは 月、その 前は 太陽（今の 印の 絵）。 */
export function isEvening(time: string): boolean {
  const m = minutesOf(time);
  return m !== null && m >= 17 * 60;
}
