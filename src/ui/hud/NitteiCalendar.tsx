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
  const cellH = compact ? "min-h-[3.4rem]" : "min-h-[7rem]";
  const text = compact ? "text-xs" : "text-base";
  return (
    <div className="flex flex-col gap-1" data-testid={testid}>
      <div className="flex flex-wrap items-center gap-2 text-sm font-extrabold">
        {task.people.map((p) => (
          <span key={p.id} className="flex items-center gap-1">
            <span
              aria-hidden
              className="inline-block h-3 w-5 rounded-sm"
              style={{ background: p.color }}
            />
            <RubyText text={p.name} />
          </span>
        ))}
      </div>
      <div
        className="grid gap-[3px] rounded-xl border-2 border-[#c9d6e3] bg-[#c9d6e3] p-[3px]"
        style={{
          gridTemplateColumns: `${compact ? "3.6rem" : "5.2rem"} repeat(5, minmax(0, 1fr))`,
        }}
      >
        <div className="grid place-items-center rounded-md bg-[#1d3557] text-xs font-extrabold text-white">
          <RubyText text={t("nittei.time")} />
        </div>
        {days.map((day) => {
          const p = dayParts(task.weekAfter, day, year);
          return (
            <div
              key={day}
              className={`flex flex-col items-center rounded-md bg-[#1d3557] px-0.5 py-0.5 leading-[1.5] font-extrabold text-white ${compact ? "text-xs" : "text-sm"}`}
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
              className={`grid place-items-center rounded-md bg-[#eef4fa] text-center font-extrabold text-[#1d3557] ${compact ? "text-[0.7rem]" : "text-sm"}`}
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
                        className={`flex flex-1 items-center justify-center rounded-[4px] px-0.5 leading-[1.6] font-extrabold ${text} ${b ? "text-white" : ""}`}
                        style={b ? { background: person.color } : undefined}
                      >
                        {b && <RubyText text={b.what} />}
                      </span>
                    );
                  })}
                  {(isFound || isAdded) && (
                    <span
                      className={`absolute inset-0 grid place-items-center rounded-md font-extrabold ${isAdded ? "bg-[#b8336a] text-white" : "border-[3px] border-[#1f9b6c] bg-[#e8f8ef]/85 text-[#1f7a4d]"}`}
                    >
                      {isAdded ? (
                        <span className={`px-0.5 text-center leading-[1.6] ${text}`}>
                          <RubyText text={task.event} />
                        </span>
                      ) : (
                        <span className={compact ? "text-xl" : "text-5xl"}>○</span>
                      )}
                    </span>
                  )}
                </>
              );
              const cls = `relative flex ${cellH} flex-col gap-[2px] rounded-md bg-white p-[2px]`;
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
