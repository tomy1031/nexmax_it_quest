import { withSplitSections } from "@/lib/section-splits";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import { IconCheck } from "@/ui/icons";

/**
 * 場面の一覧（復習）。章ごとに、その章の場面を ならべる（docs/design/06_報告と復習.md 2章）。
 * 場面の 行は、章の ボタンより 小さく・左に そろえる（濃い 色に 白い 字。必ず守るルール2）。
 * 左の 丸は、終えた 場面で 緑の ✓ に なる。右は、その 場面の ことばの ★の 数。
 */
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
  const saved = useGame((s) => s.stages[stageId]?.done);
  const done = withSplitSections(stageId, saved ?? []);
  const words = useGame((s) => s.words);

  return (
    <div
      className="pretty-scroll flex max-h-72 flex-col gap-2.5 overflow-y-auto rounded-[var(--r-box)] bg-[var(--paper-2)] p-3"
      data-testid="scene-list"
    >
      <p className="text-cocoa text-xs font-extrabold">
        <RubyText text={t("select.reviewHelp")} />
      </p>
      {chapters.map((c) => {
        const inChapter = sections.filter((s) => s.chapter === c.no);
        const first = inChapter[0];
        return (
          <div key={c.no} className="flex flex-col gap-1">
            <button
              type="button"
              className="btn btn-sky min-h-11 justify-start pt-2.5 pb-1.5 text-base leading-snug"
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
              const isDone = done.includes(section.id);
              const all = section.words?.length ?? 0;
              const ok = (section.words ?? []).filter((id) => words[id]?.ok === true).length;
              return (
                <button
                  key={section.id}
                  type="button"
                  className="pick-card ml-3 items-center gap-2 rounded-[1.1rem] px-3 pt-1.5 pb-0.5 text-left text-sm font-extrabold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#235d6e]"
                  onClick={() => go(section.id)}
                  data-testid={`scene-${section.id}`}
                  data-done={isDone ? "true" : undefined}
                >
                  <span
                    className={`grid h-5 w-5 shrink-0 place-items-center rounded-full ${
                      isDone ? "bg-[var(--c-green)] text-white" : "border-2 border-[#d9c39d]"
                    }`}
                  >
                    {isDone && <IconCheck className="h-3.5 w-3.5" />}
                  </span>
                  {isDone && (
                    <span className="sr-only">
                      <RubyText text={t("select.sceneDone")} />
                    </span>
                  )}
                  <span className="min-w-0 flex-1 leading-[1.9]">
                    <RubyText text={section.title} />
                  </span>
                  {all > 0 && (
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-xs whitespace-nowrap ${
                        ok === all ? "bg-[var(--c-green)] text-white" : "bg-[var(--paper-2)]"
                      }`}
                    >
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
