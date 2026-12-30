import { useState } from "react";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { allPassed, type FieldResult } from "@/lib/paper-form";
import { t, type UiKey } from "@/lib/t";
import {
  checkRedeliver,
  groupDigits,
  REDELIVER_DATES,
  SLOTS,
  type RedeliverResult,
  type SlotId,
  TRACKING_DIGITS,
} from "@/lib/yubin";
import { usePlay } from "@/stages/play-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { RubyText } from "@/ui/RubyText";
import { HeadIcon } from "@/ui/hud/panel-parts";

const GREEN = "#2f7d5b";

/**
 * スマホで 再配達を たのむ（台本の panel "redeliver"。docs/design/08_ランチと飲み会.md §5-7）。
 * 不在票の QR コードから 開いた 作り物の サイト。画面の 右に スマホを 出し、左に 3D の 不在票が 見える（画面を 暗くしない）。
 * 番号は QR コードで 入って いる（打たない）。日と 時間帯は、自分の 予定を 見て 自分で 決める（家に いる 時間なら どれでも よい）。
 * 「たしかめる」で ○✕。✕ には その 時間に どこに いるか を 出す。全部 ○ で 確認 → 申し込む → 受付 完了。
 */
export function RedeliverPanel({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<"form" | "confirm" | "done">("form");
  const [date, setDate] = useState<number | null>(null);
  const [slot, setSlot] = useState<SlotId | null>(null);
  const [result, setResult] = useState<RedeliverResult | null>(null);

  const check = () => {
    const r = checkRedeliver({ date, slot });
    setResult(r);
    // 先生の 画面へ: 日と 時間帯は 選ぶ 答え
    logAnswer({
      kind: "choice",
      itemId: "redeliver:form:date",
      label: t("rd.date"),
      answer: date === null ? "" : t(REDELIVER_DATES[date] as UiKey),
      result: r.date.ok ? "ok" : "ng",
    });
    logAnswer({
      kind: "choice",
      itemId: "redeliver:form:slot",
      label: t("rd.slot"),
      answer: slot === null ? "" : t(`rd.slot.${slot}` as UiKey),
      result: r.slot.ok ? "ok" : "ng",
    });
    if (allPassed(r)) {
      playSfx("ok");
      setStep("confirm");
    } else playSfx("ng");
  };
  const clear = () => result && setResult(null);

  return (
    <div className="pointer-events-auto absolute inset-y-0 right-0 z-20 flex items-center px-3 pt-[var(--hud-bar)] pb-3 sm:pr-8">
      <div
        className="pop text-ink phone-body flex h-[min(94vh,var(--panel-h),690px)] w-[410px] flex-col overflow-hidden"
        data-testid="redeliver"
        data-step={step}
      >
        <header
          className="flex items-center gap-3 px-5 pt-3.5 pb-2 text-white"
          style={{ background: GREEN }}
        >
          <HeadIcon icon="📮" />
          <span className="pt-1.5 text-xl leading-snug font-black">
            <RubyText text={t("rd.site")} />
          </span>
        </header>

        {step === "form" && (
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-3 pb-3">
            <p className="lead-band rounded-full px-4 pt-3 pb-1.5 text-base leading-snug font-extrabold">
              <RubyText text={t("rd.help")} />
            </p>
            {/* 自分の 予定（スマホの カレンダー） */}
            <div className="sticky-note mt-1 px-4 pt-4 pb-2" data-testid="rd-plan">
              <p className="text-base font-extrabold text-[#8a3b22]">
                <RubyText text={t("rd.plan")} />
              </p>
              <p className="pt-1.5 text-lg leading-snug font-bold">
                <RubyText text={t("rd.plan1")} />
              </p>
              <p className="pt-1.5 text-lg leading-snug font-bold">
                <RubyText text={t("rd.plan2")} />
              </p>
            </div>

            <p
              className="paper-card flex flex-wrap items-baseline gap-x-3 px-4 pt-3 pb-2 text-base font-bold"
              data-testid="rd-number"
            >
              <span className="text-[#4d7a62]">
                <RubyText text={t("rd.number")} />
              </span>
              <span className="font-mono text-lg">{groupDigits(TRACKING_DIGITS)}</span>
            </p>

            <Field label="rd.date" r={result?.date} id="date">
              <div className="flex flex-wrap gap-2">
                {REDELIVER_DATES.map((k, i) => (
                  <button
                    key={k}
                    type="button"
                    className="pick-card min-h-12 items-center px-3 text-base font-extrabold"
                    data-on={date === i ? "true" : undefined}
                    onClick={() => {
                      setDate(i);
                      clear();
                    }}
                    data-testid={`rd-date-${i}`}
                  >
                    <RubyText text={t(k)} />
                  </button>
                ))}
              </div>
            </Field>

            <Field label="rd.slot" r={result?.slot} id="slot">
              <div className="grid grid-cols-2 gap-2">
                {SLOTS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="pick-card min-h-12 items-center px-3 text-base font-extrabold"
                    data-on={slot === s ? "true" : undefined}
                    onClick={() => {
                      setSlot(s);
                      clear();
                    }}
                    data-testid={`rd-slot-${s}`}
                  >
                    <RubyText text={t(`rd.slot.${s}` as UiKey)} />
                  </button>
                ))}
              </div>
            </Field>
          </div>
        )}

        {step === "confirm" && (
          <div className="flex flex-1 flex-col gap-3 p-4" data-testid="rd-confirm">
            <p className="text-xl font-black">
              <RubyText text={t("rd.confirm")} />
            </p>
            <dl className="paper-card grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 p-5 text-lg font-bold">
              <dt className="text-sm text-[#4d7a62]">
                <RubyText text={t("rd.number")} />
              </dt>
              <dd className="font-mono">{groupDigits(TRACKING_DIGITS)}</dd>
              <dt className="text-sm text-[#4d7a62]">
                <RubyText text={t("rd.date")} />
              </dt>
              <dd>
                <RubyText text={t(REDELIVER_DATES[date ?? 0]!)} />
              </dd>
              <dt className="text-sm text-[#4d7a62]">
                <RubyText text={t("rd.slot")} />
              </dt>
              <dd>
                <RubyText text={t(`rd.slot.${slot ?? "19"}` as UiKey)} />
              </dd>
            </dl>
          </div>
        )}

        {step === "done" && (
          <div
            className="flex flex-1 flex-col items-center justify-center gap-3 p-4 text-center"
            data-testid="rd-done"
          >
            <span
              aria-hidden
              className="stamp grid h-28 w-28 place-items-center rounded-full bg-[#2f7d5b] text-6xl text-white shadow-[var(--lift)]"
            >
              ✓
            </span>
            <p className="text-2xl font-black text-[#1f7a4d]">
              <RubyText text={t("rd.done")} />
            </p>
            <p className="font-bold">
              <RubyText text={t("rd.doneNote")} />
            </p>
          </div>
        )}

        <footer className="flex flex-col gap-2 px-5 pt-2 pb-4">
          {step === "form" && result && !allPassed(result) && (
            <p className="say-ng text-center" data-testid="rd-ng">
              <RubyText text={t("rd.ng")} />
            </p>
          )}
          {step === "form" && (
            <button
              type="button"
              className="btn btn-primary min-h-14 text-xl"
              onClick={check}
              disabled={date === null && slot === null}
              data-testid="rd-check"
            >
              <BtnIcon name="check" />
              <RubyText text={t("rd.check")} />
            </button>
          )}
          {step === "confirm" && (
            <div className="flex gap-2">
              <button
                type="button"
                className="btn btn-sub min-h-14 flex-1"
                onClick={() => setStep("form")}
                data-testid="rd-back"
              >
                <BtnIcon name="back" />
                <RubyText text={t("rd.back")} />
              </button>
              <button
                type="button"
                className="btn btn-primary min-h-14 flex-[2] text-xl"
                onClick={() => {
                  playSfx("chime");
                  // えらんだ 日を おぼえる（スマホの 受付の 画面と、受け取る 夜の カレンダーに 出す）
                  usePlay.setState((s) => ({ vars: { ...s.vars, rdDate: String(date ?? 0) } }));
                  setStep("done");
                }}
                data-testid="rd-send"
              >
                <BtnIcon name="send" />
                <RubyText text={t("rd.send")} />
              </button>
            </div>
          )}
          {step === "done" && (
            <button
              type="button"
              className="btn btn-primary min-h-14 text-xl"
              onClick={onDone}
              data-testid="rd-close"
            >
              <BtnIcon name="close" />
              <RubyText text={t("rd.close")} />
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}

function Field({
  label,
  r,
  id,
  children,
}: {
  label: UiKey;
  r?: FieldResult;
  id: string;
  children: React.ReactNode;
}) {
  return (
    <section className="paper-card px-4 pt-3 pb-3" data-testid={`rd-field-${id}`}>
      <div className="mb-1 flex items-center gap-2">
        <span className="text-lg font-extrabold">
          <RubyText text={t(label)} />
        </span>
        <span
          className={`ml-auto text-xl font-extrabold ${r ? (r.ok ? "text-[#1f7a4d]" : "text-[#b03a2e]") : "text-transparent"}`}
          data-testid={`rd-mark-${id}`}
        >
          {r ? (r.ok ? "○" : "✕") : t("yform.blank")}
        </span>
      </div>
      {children}
      {r && !r.ok && (
        <p className="mt-1 text-sm font-extrabold text-[#b03a2e]" data-testid={`rd-fix-${id}`}>
          <RubyText text={t(r.fix)} />
        </p>
      )}
    </section>
  );
}
