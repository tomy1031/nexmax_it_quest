import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import { IconCheck } from "@/ui/icons";

/** 場面の一覧（復習）。章ごとに、その章の場面をボタンで並べる（docs/design/06_報告と復習.md 2章）。 */
export function SceneList({
  stageId,
  chapters,
  sections,
  go,
}: {
  stageId: string;
  chapters: { no: number; title: string }[];
  sections: { id: string; chapter: number; title: string; words?: string[] }[];
  go: (sectionId: string) => void;
}) {
  const done = useGame((s) => s.stages[stageId]?.done);
  const words = useGame((s) => s.words);

  return (
    <div className="cream-box flex max-h-64 flex-col gap-2 overflow-y-auto rounded-2xl p-3">
      <p className="text-cocoa text-xs font-extrabold">
        <RubyText text={t("select.reviewHelp")} />
      </p>
      {chapters.map((c) => {
        const inChapter = sections.filter((s) => s.chapter === c.no);
        const first = inChapter[0];
        return (
          <div key={c.no} className="flex flex-col gap-1.5">
            <button
              type="button"
              className="btn btn-ghost justify-start disabled:opacity-60"
              onClick={() => first && go(first.id)}
              disabled={!first}
              data-testid={`chapter-${c.no}`}
            >
              <RubyText text={t("hud.chapter", { no: c.no })} />
              <RubyText text={c.title} />
              {!first && (
                <span className="ml-auto rounded-full bg-white/20 px-2 py-0.5 text-sm text-white">
                  <RubyText text={t("select.soon")} />
                </span>
              )}
            </button>
            {inChapter.map((section) => {
              const isDone = Boolean(done?.includes(section.id));
              const all = section.words?.length ?? 0;
              const ok = (section.words ?? []).filter((id) => words[id]?.ok === true).length;
              return (
                <button
                  key={section.id}
                  type="button"
                  className="btn btn-ghost ml-4 min-h-9 justify-start px-3 py-1 text-sm"
                  onClick={() => go(section.id)}
                  data-testid={`scene-${section.id}`}
                  data-done={isDone ? "true" : undefined}
                >
                  {isDone && (
                    <span className="flex items-center gap-1">
                      <IconCheck className="h-4 w-4" />
                      <RubyText text={t("select.sceneDone")} />
                    </span>
                  )}
                  <RubyText text={section.title} />
                  {all > 0 && (
                    <span className="ml-auto whitespace-nowrap">
                      <RubyText text={t("select.sceneWords", { ok, all })} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
