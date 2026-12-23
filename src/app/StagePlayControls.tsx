import { useId, useRef, type ReactNode } from "react";
import { ADMIN_STAGES } from "@/app/admin/stages";
import { playSfx } from "@/lib/audio";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { GameIcon } from "@/ui/GameIcon";
import { IconPlay } from "@/ui/icons";
import { GlossOff } from "@/ui/GlossOff";
import { RubyText } from "@/ui/RubyText";

export function StagePlayControls({
  stageId,
  unlocked = true,
  startKey = "select.start",
  onPlay,
  onHover,
  optional = false,
  status,
  describedBy,
  children,
}: {
  stageId: string;
  unlocked?: boolean;
  startKey?: UiKey;
  onPlay: (sectionId?: string) => void;
  onHover?: (hovered: boolean) => void;
  optional?: boolean;
  status?: ReactNode;
  describedBy?: string;
  children?: ReactNode;
}) {
  const savedSectionId = useGame((s) => s.stages[stageId]?.section);
  const stage = ADMIN_STAGES.find((item) => item.id === stageId);
  const resume = stage?.sections.find((section) => section.id === savedSectionId);
  const modal = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const headingId = useId();
  const bodyId = useId();

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <button
        type="button"
        // まだ 開いて いない ときは、うすい 金色では なく 平らな 灰色と 鍵の 印に する（押せる ように 見せない）
        className={`btn min-h-12 w-full gap-2 py-2.5 text-left ${
          unlocked
            ? optional
              ? "btn-sub"
              : "btn-gold"
            : "border-2 border-dashed border-[#c9bfb3] bg-[#7d7269] text-white disabled:opacity-100"
        }`}
        disabled={!unlocked}
        aria-describedby={describedBy}
        onClick={() => onPlay(resume?.id)}
        onMouseEnter={() => onHover?.(unlocked)}
        onMouseLeave={() => onHover?.(false)}
        data-testid={`${stageId}-${resume && !optional ? "continue" : "start"}`}
        data-resume-section={resume?.id}
      >
        {unlocked ? (
          <IconPlay className="h-5 w-5 shrink-0" />
        ) : (
          <GameIcon name="lock" className="h-5 w-5 shrink-0" />
        )}
        <span className="min-w-0">
          <span className="block font-extrabold">
            <RubyText text={t(resume ? "select.continue" : startKey)} />
          </span>
          {resume && (
            <span
              className="block text-sm leading-relaxed font-bold"
              data-testid={`${stageId}-resume-section`}
            >
              <RubyText text={resume.title} />
            </span>
          )}
        </span>
        {status}
      </button>
      {((resume && unlocked) || children) && (
        <div className="flex flex-wrap items-center gap-2">
          {children}
          {resume && unlocked && (
            <button
              type="button"
              className="btn btn-ghost min-h-11 text-sm"
              data-testid={`${stageId}-restart`}
              aria-haspopup="dialog"
              onClick={() => {
                playSfx("click");
                modal.current?.showModal();
                cancel.current?.focus();
              }}
            >
              <RubyText text={t("select.restart")} />
            </button>
          )}
        </div>
      )}
      {resume && unlocked && (
        <dialog
          ref={modal}
          className="text-ink m-auto w-[calc(100%_-_2rem)] max-w-sm rounded-3xl border-2 border-[#e4c993] bg-[#fff9ec] p-5 shadow-2xl backdrop:bg-[#34241d]/60"
          aria-labelledby={headingId}
          aria-describedby={bodyId}
          data-testid={`${stageId}-restart-dialog`}
        >
          {/* ブラウザの dialog は どの 画面よりも 上に 出て、ことばの カードが 下に かくれるので 押せなく する */}
          <GlossOff>
            <h3 id={headingId} className="text-lg leading-relaxed font-black">
              <RubyText text={t("select.restartQuestion")} />
            </h3>
            <p id={bodyId} className="text-cocoa mt-2 text-sm leading-relaxed font-bold">
              <RubyText text={t("select.restartNotice")} />
            </p>
          </GlossOff>
          <div className="mt-4 flex flex-wrap gap-2 sm:justify-end">
            <button
              type="button"
              ref={cancel}
              className="btn btn-sub min-h-11 flex-1 sm:flex-none"
              data-testid={`${stageId}-restart-cancel`}
              onClick={() => modal.current?.close()}
            >
              <RubyText text={t("select.restartCancel")} />
            </button>
            <button
              type="button"
              className="btn btn-gold min-h-11 flex-1 sm:flex-none"
              data-testid={`${stageId}-restart-confirm`}
              onClick={() => {
                modal.current?.close();
                useGame.getState().resetStage(stageId);
                onPlay();
              }}
            >
              <RubyText text={t("select.restart")} />
            </button>
          </div>
        </dialog>
      )}
    </div>
  );
}
