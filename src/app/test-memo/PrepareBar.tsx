import { usePrepare } from "@/lib/offline/prepare";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const mb = (n: number) => Math.round(n / 1_000_000);

/** 準備の 進み具合（準備の 画面と、ほかの 画面の 小さな 窓で 同じ 物を 出す）。 */
export function PrepareBar() {
  const { state, erased } = usePrepare();
  if (state.step !== "working" && state.step !== "waiting") return null;
  const part = state.total ? (state.done / state.total) * 100 : 0;
  const waiting = state.step === "waiting";
  return (
    <div className="flex flex-col gap-2" data-testid="offline-working" data-step={state.step}>
      <p className="font-extrabold tabular-nums">
        <RubyText
          text={
            state.total
              ? t("offline.working", {
                  done: mb(state.done),
                  total: mb(state.total),
                  pct: Math.floor(part),
                })
              : t("offline.looking")
          }
        />
      </p>
      <div className="h-4 overflow-hidden rounded-full bg-[#d5deec]" aria-hidden>
        <div
          className={`h-full ${waiting ? "bg-[#c07300]" : "bg-[#1979c8]"}`}
          style={{ width: `${part}%` }}
        />
      </div>
      {erased && (
        <p className="font-bold" data-testid="offline-erased">
          <RubyText text={t("offline.erased")} />
        </p>
      )}
      <p className="font-bold">
        <RubyText text={t(waiting ? "offline.waiting" : "offline.workingHelp")} />
      </p>
    </div>
  );
}
