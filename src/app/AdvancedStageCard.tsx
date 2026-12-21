import { useId } from "react";
import { StagePlayControls } from "@/app/StagePlayControls";
import { useLocation } from "wouter";
import type { StageStars } from "@/lib/stage-stars";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";
import { StarRating } from "@/ui/StarRating";

const LEARNING_PAIRS = {
  "lunch-adv": ["select.challenge.lunchBasic", "select.challenge.lunchAdvanced"],
  "nomikai-adv": ["select.challenge.nomikaiBasic", "select.challenge.nomikaiAdvanced"],
  "denwa-adv": ["select.challenge.phoneBasic", "select.challenge.phoneAdvanced"],
  "shitsumon-adv": ["select.challenge.chatBasic", "select.challenge.chatAdvanced"],
  "stage3-adv": ["select.challenge.meetingBasic", "select.challenge.meetingAdvanced"],
} as const satisfies Record<string, readonly [UiKey, UiKey]>;

/** Stage-detail advanced challenge card unlocked after clearing the basic stage. */
export function AdvancedStageCard({
  id,
  unlocked,
  cleared,
  stars,
}: {
  id: keyof typeof LEARNING_PAIRS;
  unlocked: boolean;
  cleared: boolean;
  stars?: StageStars;
}) {
  const [, navigate] = useLocation();
  const heading = useId();
  const description = useId();
  const [basic, advanced] = LEARNING_PAIRS[id];

  return (
    <section
      className="glass pop flex min-w-0 flex-col gap-3 rounded-[22px] p-4 text-left"
      aria-labelledby={heading}
      data-testid={`${id}-challenge`}
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 id={heading} className="text-ink text-base font-extrabold">
          <RubyText text={t("select.challenge.heading")} />
        </h3>
        <span className="rounded-full bg-[#f5debb] px-2.5 pt-2 pb-1 text-xs leading-snug font-extrabold text-[#603529]">
          <RubyText text={t("select.challenge.optional")} />
        </span>
      </div>
      <dl className="grid gap-2 sm:grid-cols-2">
        <div className="cream-box min-w-0 rounded-xl px-3 py-2">
          <dt className="text-ink text-sm leading-relaxed font-extrabold">
            <RubyText text={t("select.challenge.basic")} />
          </dt>
          <dd className="text-cocoa text-sm leading-relaxed font-bold">
            <RubyText text={t(basic)} />
          </dd>
        </div>
        <div className="min-w-0 rounded-xl border border-[#d4ad7b] bg-[#fff2db] px-3 py-2">
          <dt className="text-ink text-sm leading-relaxed font-extrabold">
            <RubyText text={t("select.challenge.advanced")} />
          </dt>
          <dd id={description} className="text-cocoa text-sm leading-relaxed font-bold">
            <RubyText text={t(advanced)} />
          </dd>
        </div>
      </dl>
      <div className="flex flex-col gap-2">
        {!unlocked && (
          <p className="text-cocoa text-sm font-bold" data-testid={`${id}-locked`}>
            <RubyText text={t("select.challenge.locked")} />
          </p>
        )}
        <StagePlayControls
          stageId={id}
          unlocked={unlocked}
          startKey="life.adv"
          optional
          describedBy={description}
          onPlay={(sectionId) =>
            navigate(
              sectionId ? `/stage/${id}?from=${encodeURIComponent(sectionId)}` : `/stage/${id}`,
            )
          }
          status={
            cleared && (
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <span
                  className="rounded-full bg-[#e0f2e9] px-2.5 py-0.5 text-xs font-extrabold text-[#18573e]"
                  data-testid={`${id}-cleared`}
                >
                  <span aria-hidden="true">✓ </span>
                  <RubyText text={t("select.cleared")} />
                </span>
                <StarRating stars={stars ?? 5} size="sm" testid={`${id}-stars`} />
              </span>
            )
          }
        />
      </div>
    </section>
  );
}
