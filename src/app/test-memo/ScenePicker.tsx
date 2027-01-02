import { useEffect, useState } from "react";
import { ADMIN_STAGES } from "@/app/admin/stages";
import { seenKey, useSeen } from "@/app/test-memo/seen";
import { Sheet } from "@/app/test-memo/Sheet";
import { useMemos } from "@/lib/test-memo/memo";
import { openSection } from "@/lib/test-memo/skip";
import { t } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import { RubyText } from "@/ui/RubyText";

const ALL = ADMIN_STAGES.reduce((n, s) => n + s.sections.length, 0);

/** 全部の ステージと 場面。どこまで 確かめたかが 見えて、押すと その 場面が 始めから 開く。 */
export function ScenePicker({ onClose }: { onClose: () => void }) {
  const seen = useSeen((s) => s.seen);
  const mark = useSeen((s) => s.mark);
  const memos = useMemos((s) => s.list);
  const here = usePlay((s) => s.stageId);
  const [open, setOpen] = useState<string | null>(here || null);
  const [rest, setRest] = useState(false);
  useEffect(() => {
    document.querySelector(`[data-scene-stage="${here}"]`)?.scrollIntoView({ block: "center" });
  }, [here]);
  const done = (id: string, list: { id: string }[]) =>
    list.filter((x) => seen[seenKey(id, x.id)]).length;
  const count = ADMIN_STAGES.reduce((n, s) => n + done(s.id, s.sections), 0);
  const notes = (stageId: string, sectionId?: string) =>
    memos.filter(
      (m) => m.where.stageId === stageId && (!sectionId || m.where.sectionId === sectionId),
    ).length;
  return (
    <Sheet title="tmemo.scenes" onClose={onClose} wide testid="tmemo-scenes">
      <div className="flex flex-wrap items-center gap-3">
        <p className="font-extrabold" data-testid="tmemo-seen">
          <RubyText text={t("tmemo.seen", { n: count, total: ALL })} />
        </p>
        <button
          type="button"
          className={`btn min-h-11 text-sm ${rest ? "btn-primary" : "btn-sub"}`}
          aria-pressed={rest}
          onClick={() => setRest(!rest)}
        >
          <RubyText text={t("tmemo.restOnly")} />
        </button>
      </div>
      <ul className="flex flex-col gap-2">
        {ADMIN_STAGES.filter((s) => !rest || done(s.id, s.sections) < s.sections.length).map(
          (s) => {
            const n = done(s.id, s.sections);
            const memo = notes(s.id);
            return (
              <li
                key={s.id}
                className="rounded-xl border-2 border-[#d5deec]"
                data-scene-stage={s.id}
              >
                <button
                  type="button"
                  className="flex min-h-12 w-full items-center gap-3 px-3 py-2 text-left font-extrabold"
                  aria-expanded={open === s.id}
                  onClick={() => setOpen(open === s.id ? null : s.id)}
                  data-testid={`tmemo-stage-${s.id}`}
                >
                  <span className="grow">
                    {s.no}. <RubyText text={s.title} />
                  </span>
                  {memo > 0 && (
                    <span className="text-sm whitespace-nowrap">
                      <RubyText text={t("tmemo.memoN", { n: memo })} />
                    </span>
                  )}
                  <span
                    className={`rounded-full px-3 py-0.5 text-sm whitespace-nowrap text-white ${n === s.sections.length ? "bg-[#0b6b3a]" : "bg-[#5b6b84]"}`}
                  >
                    {n} / {s.sections.length}
                  </span>
                </button>
                {open === s.id && (
                  <ul className="flex flex-col gap-1 border-t-2 border-[#d5deec] p-2">
                    {s.sections.map((x) => {
                      const on = Boolean(seen[seenKey(s.id, x.id)]);
                      const m = notes(s.id, x.id);
                      return (
                        <li key={x.id} className="flex items-center gap-2">
                          <label className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center">
                            <input
                              type="checkbox"
                              className="h-7 w-7 accent-[#0b6b3a]"
                              aria-label={t("tmemo.seenMark", { title: x.title })}
                              checked={on}
                              onChange={() => mark(s.id, x.id, !on)}
                              data-testid={`tmemo-seen-${s.id}-${x.id}`}
                            />
                          </label>
                          <button
                            type="button"
                            className="btn btn-sub min-h-11 grow justify-start text-left text-sm"
                            onClick={() => openSection(s.id, x.id)}
                            data-testid={`tmemo-open-${s.id}-${x.id}`}
                          >
                            <RubyText text={x.title} />
                            {m > 0 && (
                              <span className="ml-2">
                                <RubyText text={t("tmemo.memoN", { n: m })} />
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          },
        )}
      </ul>
    </Sheet>
  );
}
