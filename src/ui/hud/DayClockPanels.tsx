import { useState } from "react";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { dayClockOfSave, stepMarks } from "@/app/day-clock";
import { useStageOrder } from "@/app/use-stage-order";
import { playActions, usePlay } from "@/stages/play-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { DayClock } from "@/ui/DayClock";
import { RubyText } from "@/ui/RubyText";

/**
 * 台本の day-clock（docs/design/12_1日目の流れ.md §7-2）。今の ステージの 日の 時計を 大きく 出す。
 * today = 今日の 流れ（今の ステージに「今」）。complete = その 日の 最後（スタンプが 1つずつ そろい、「1日目 クリア！」）。
 * 次に 押す 所は「つぎへ」1つだけ（complete は スタンプが そろってから 光る）。
 */
export function DayClockOverlay() {
  const mode = usePlay((s) => s.dayClock);
  // 出る たびに 作り直す（「つぎへ」が 光る までの 待ちを 毎回 はじめから）
  return mode ? <ClockOverlay key={mode} mode={mode} /> : null;
}

function ClockOverlay({ mode }: { mode: "today" | "complete" }) {
  const stageId = usePlay((s) => s.stageId);
  const saved = useGame((s) => s.stages);
  const [ready, setReady] = useState(false);
  const day = dayClockOfSave(stageId, useStageOrder());
  const complete =
    mode === "complete" &&
    Boolean(
      day?.steps.every(
        ({ node }) => node.optionalExperience || node.save === stageId || saved[node.save]?.cleared,
      ),
    );
  const canGo = !complete || ready || !day;
  return (
    <div className="pointer-events-auto absolute inset-0 grid place-items-center bg-[radial-gradient(circle,rgba(205,238,255,0.55),rgba(74,52,38,0.45))] p-4">
      <div
        className="pop glass-light flex flex-col items-center gap-5 rounded-[3rem] px-8 py-7 shadow-[var(--lift)]"
        data-testid="day-clock-overlay"
        data-mode={mode}
      >
        {day && (
          <DayClock
            day={day}
            size="big"
            marks={stepMarks(
              day,
              saved,
              mode === "complete" ? { allDone: true, now: stageId } : { now: stageId },
            )}
            nowKey="clock.now"
            complete={complete}
            onSequenceEnd={() => setReady(true)}
            testid="day-clock-big"
          />
        )}
        <button
          type="button"
          className={`btn btn-primary min-h-12 px-8 text-lg ${canGo ? "" : "opacity-60"}`}
          disabled={!canGo}
          onClick={() => playActions.advance()}
          data-testid="day-clock-next"
        >
          <RubyText text={t("hud.next")} /> <BtnIcon name="next" end />
        </button>
      </div>
    </div>
  );
}

/**
 * 修了証の 上に 出す 小さい 時計（1日目の ステージの 終わり）。今 クリアした 所に スタンプが ぽんと 押され、
 * 次の ステージが 水色に 光る（§7-1「ステージの 最後には 次は 〇〇」）。その 日に 入らない ステージでは 何も 出さない。
 */
export function DayClockAfter({ stageId }: { stageId: string }) {
  const saved = useGame((s) => s.stages);
  const day = dayClockOfSave(stageId, useStageOrder());
  if (!day) return null;
  return (
    <div className="glass pop w-full max-w-[820px] rounded-[24px] px-4 py-2">
      <DayClock
        day={day}
        marks={stepMarks(day, saved)}
        justDone={stageId}
        testid="day-clock-cert"
      />
    </div>
  );
}
