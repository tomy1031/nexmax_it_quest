import type { NitteiCell, NitteiTask } from "@/content/schema";
import { busyAt, cellKey, dayParts } from "@/lib/nittei";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

/**
 * 来週の 予定の 表（月〜金 × 1日 3こま。docs/design/09_チケットと朝礼.md §13）。
 * こまの 上が 自分の がわ（ヘンディさん。青）、下が お客さま（山本社長。オレンジ）。予定が ある 所に 色と 予定の 名前。
 * 見つけた こまは 緑の ○、決まった こまは 予定の 名前（濃い ピンク）。3D の かべの 画面（mail-parts.tsx）と 同じ 色。
 * 濃い 色の 上の 字と ふりがなは 白。
 */
export function NitteiCalendar({
  task,
  year,
  found = [],
  added = null,
  onCell,
  compact = false,
  testid = "nittei-calendar",
}: {
  task: NitteiTask;
  year: number;
  found?: readonly string[];
  added?: NitteiCell | null;
  onCell?: (cell: NitteiCell) => void;
  compact?: boolean;
  testid?: string;
}) {
  const days = [1, 2, 3, 4, 5];
  const cellH = compact ? "min-h-[5rem]" : "min-h-[7rem]";
  const text = compact ? "text-sm" : "text-base";
  return (
    <div className="flex flex-col gap-1" data-testid={testid}>
      <div className="flex flex-wrap items-center gap-2 text-base font-extrabold">
        {task.people.map((p) => (
          <span key={p.id} className="flex items-center gap-1">
            <span
              aria-hidden
              className="inline-block h-4 w-4 rounded-full"
              style={{ background: p.color }}
            />
            <RubyText text={p.name} />
          </span>
        ))}
      </div>
      <div
        className="grid gap-1 rounded-[1.1rem] bg-[#cfe3e2] p-1.5"
        style={{
          gridTemplateColumns: `${compact ? "3.6rem" : "5.2rem"} repeat(5, minmax(0, 1fr))`,
        }}
      >
        <div className="grid place-items-center rounded-[0.7rem] bg-[#c4465b] text-xs font-extrabold text-white">
          <RubyText text={t("nittei.time")} />
        </div>
        {days.map((day) => {
          const p = dayParts(task.weekAfter, day, year);
          return (
            <div
              key={day}
              className={`flex flex-col items-center rounded-[0.7rem] bg-[#c4465b] px-0.5 pt-1 pb-0.5 leading-[1.5] font-extrabold text-white ${compact ? "text-xs" : "text-base"}`}
              data-testid={`nittei-day-${day}`}
            >
              <RubyText text={p.md} />
              <RubyText text={p.w} />
            </div>
          );
        })}
        {task.slots.map((slot) => (
          <Row key={slot.id}>
            <div
              className={`grid place-items-center rounded-[0.7rem] bg-[#eef8f7] text-center font-extrabold text-[#1a5560] ${compact ? "text-xs" : "text-sm"}`}
            >
              <span>
                {slot.start}
                <br />
                {t("nittei.wave")}
                {slot.end}
              </span>
            </div>
            {days.map((day) => {
              const cell = { day, slot: slot.id };
              const key = cellKey(cell);
              const busy = busyAt(task, cell);
              const isFound = found.includes(key);
              const isAdded = added ? cellKey(added) === key : false;
              const content = (
                <>
                  {task.people.map((person) => {
                    const b = person.busy.find((x) => x.day === day && x.slot === slot.id);
                    return (
                      <span
                        key={person.id}
                        className={`flex flex-1 items-center justify-center rounded-[0.5rem] px-0.5 leading-[1.6] font-extrabold ${text} ${b ? "text-white" : ""}`}
                        style={b ? { background: person.color } : undefined}
                      >
                        {b && <RubyText text={b.what} />}
                      </span>
                    );
                  })}
                  {(isFound || isAdded) && (
                    <span
                      className={`absolute inset-0 grid place-items-center rounded-[0.7rem] font-extrabold ${isAdded ? "bg-[#c4465b] text-white" : "border-4 border-[#2f9b6e] bg-[#dff5ea]/90 text-[#1f7a4d]"}`}
                    >
                      {isAdded ? (
                        <span className={`px-0.5 text-center leading-[1.6] ${text}`}>
                          <RubyText text={task.event} />
                        </span>
                      ) : (
                        <span className={compact ? "text-3xl" : "text-5xl"}>○</span>
                      )}
                    </span>
                  )}
                </>
              );
              const cls = `relative flex ${cellH} flex-col gap-[2px] rounded-[0.7rem] bg-[#fffefa] p-[3px]`;
              return onCell ? (
                <button
                  key={key}
                  type="button"
                  className={`${cls} cursor-pointer transition hover:outline-3 hover:outline-[#1f9b6c]`}
                  onClick={() => onCell(cell)}
                  data-testid={`nittei-cell-${key}`}
                  data-busy={busy.length}
                  data-found={isFound ? "true" : "false"}
                  data-added={isAdded ? "true" : "false"}
                >
                  {content}
                </button>
              ) : (
                <div
                  key={key}
                  className={cls}
                  data-testid={`nittei-cell-${key}`}
                  data-busy={busy.length}
                  data-found={isFound ? "true" : "false"}
                  data-added={isAdded ? "true" : "false"}
                >
                  {content}
                </div>
              );
            })}
          </Row>
        ))}
      </div>
    </div>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
