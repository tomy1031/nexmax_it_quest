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
} from "@/lib/yubin";
import { RubyText } from "@/ui/RubyText";

const GREEN = "#2f7d5b";

/**
 * スマホで 再配達を たのむ（台本の panel "redeliver"。docs/design/08_ランチと飲み会.md §5-7）。
 * 不在票の QR コードから 開いた 作り物の サイト。画面の 右に スマホを 出し、左に 3D の 不在票が 見える（画面を 暗くしない）。
 * お問い合わせ番号は 自分で 打つ（選択式に しない）。日と 時間帯は 自分の 予定（仕事は 18時まで・家に 着くのは 19時ごろ）を 見て 選ぶ。
 * 「たしかめる」で ○✕。✕ には 直す こと 1つ（答えは 出さない）。全部 ○ で 確認 → 申し込む → 受付 完了。
 */
export function RedeliverPanel({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<"form" | "confirm" | "done">("form");
  const [number, setNumber] = useState("");
  const [date, setDate] = useState<number | null>(null);
  const [slot, setSlot] = useState<SlotId | null>(null);
  const [result, setResult] = useState<RedeliverResult | null>(null);

  const check = () => {
    const r = checkRedeliver({ number, date, slot });
    setResult(r);
    // 先生の 画面へ: 番号は 書く 答え、日と 時間帯は 選ぶ 答え
    logAnswer({
      kind: "write",
      itemId: "redeliver:form:number",
      label: t("rd.number"),
      answer: number,
      result: r.number.ok ? "ok" : "ng",
    });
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
        className="pop text-ink flex h-[min(94vh,var(--panel-h),680px)] w-[360px] flex-col overflow-hidden rounded-[34px] border-[6px] border-[#2b3440] bg-[#f6faf8] shadow-2xl"
        data-testid="redeliver"
        data-step={step}
      >
        <header
          className="flex items-center gap-2 px-4 pt-3 pb-2 text-white"
          style={{ background: GREEN }}
        >
          <span aria-hidden className="text-xl">
            📮
          </span>
          <span className="text-lg font-extrabold">
            <RubyText text={t("rd.site")} />
          </span>
        </header>

        {step === "form" && (
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3">
            <p className="rounded-xl bg-[#e6f4ec] px-3 py-1 text-sm font-extrabold text-[#1f5c40]">
              <RubyText text={t("rd.help")} />
            </p>
            {/* 自分の 予定（スマホの カレンダー） */}
            <div
              className="rounded-xl border-2 border-dashed border-[#9cc9b0] bg-white px-3 py-1"
              data-testid="rd-plan"
            >
              <p className="text-sm font-extrabold text-[#4d7a62]">
                <RubyText text={t("rd.plan")} />
              </p>
              <p className="font-bold">
                <RubyText text={t("rd.plan1")} />
              </p>
              <p className="font-bold">
                <RubyText text={t("rd.plan2")} />
              </p>
            </div>

            <Field label="rd.number" hint="rd.numberHint" r={result?.number} id="number">
              <input
                className="input w-full font-mono text-lg tracking-wider"
                inputMode="numeric"
                value={number}
                placeholder="0000-0000-0000"
                onChange={(e) => {
                  setNumber(e.target.value);
                  clear();
                }}
                onBlur={() =>
                  setNumber((v) =>
                    v.replace(/[^0-9０-９]/g, "").length === 12 ? groupDigits(v) : v,
                  )
                }
                data-testid="rd-number"
              />
            </Field>

            <Field label="rd.date" r={result?.date} id="date">
              <div className="flex flex-wrap gap-1">
                {REDELIVER_DATES.map((k, i) => (
                  <button
                    key={k}
                    type="button"
                    className={`rounded-lg border-2 px-2 py-1 text-sm font-extrabold ${
                      date === i
                        ? "border-[#2f7d5b] bg-[#2f7d5b] text-white"
                        : "border-[#cfe0d6] bg-white"
                    }`}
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
              <div className="grid grid-cols-2 gap-1">
                {SLOTS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`rounded-lg border-2 px-2 py-1.5 font-extrabold ${
                      slot === s
                        ? "border-[#2f7d5b] bg-[#2f7d5b] text-white"
                        : "border-[#cfe0d6] bg-white"
                    }`}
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
            <p className="text-lg font-extrabold">
              <RubyText text={t("rd.confirm")} />
            </p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 rounded-xl bg-white p-3 font-bold">
              <dt className="text-sm text-[#4d7a62]">
                <RubyText text={t("rd.number")} />
              </dt>
              <dd className="font-mono">{groupDigits(number)}</dd>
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
              className="grid h-16 w-16 place-items-center rounded-full bg-[#2f7d5b] text-4xl text-white"
            >
              ✓
            </span>
            <p className="text-xl font-extrabold text-[#1f7a4d]">
              <RubyText text={t("rd.done")} />
            </p>
            <p className="font-bold">
              <RubyText text={t("rd.doneNote")} />
            </p>
          </div>
        )}

        <footer className="flex flex-col gap-2 border-t-2 border-[#d9ebe1] bg-white p-3">
          {step === "form" && result && !allPassed(result) && (
            <p className="text-center font-extrabold text-[#b03a2e]" data-testid="rd-ng">
              <RubyText text={t("rd.ng")} />
            </p>
          )}
          {step === "form" && (
            <button
              type="button"
              className="btn btn-primary min-h-12 text-lg"
              onClick={check}
              disabled={!number.trim() && date === null && slot === null}
              data-testid="rd-check"
            >
              <RubyText text={t("rd.check")} />
            </button>
          )}
          {step === "confirm" && (
            <div className="flex gap-2">
              <button
                type="button"
                className="btn min-h-12 flex-1"
                onClick={() => setStep("form")}
                data-testid="rd-back"
              >
                <RubyText text={t("rd.back")} />
              </button>
              <button
                type="button"
                className="btn btn-primary min-h-12 flex-[2] text-lg"
                onClick={() => {
                  playSfx("chime");
                  setStep("done");
                }}
                data-testid="rd-send"
              >
                <RubyText text={t("rd.send")} />
              </button>
            </div>
          )}
          {step === "done" && (
            <button
              type="button"
              className="btn btn-primary min-h-12 text-lg"
              onClick={onDone}
              data-testid="rd-close"
            >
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
  hint,
  r,
  id,
  children,
}: {
  label: UiKey;
  hint?: UiKey;
  r?: FieldResult;
  id: string;
  children: React.ReactNode;
}) {
  return (
    <section
      className="rounded-xl border-2 border-[#d9ebe1] bg-white p-2"
      data-testid={`rd-field-${id}`}
    >
      <div className="mb-1 flex items-center gap-2">
        <span className="font-extrabold">
          <RubyText text={t(label)} />
        </span>
        {hint && (
          <span className="text-xs font-bold text-[#57606a]">
            <RubyText text={t(hint)} />
          </span>
        )}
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
