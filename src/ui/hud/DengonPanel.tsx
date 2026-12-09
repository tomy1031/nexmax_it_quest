import { useState } from "react";
import type { DengonFieldId } from "@/content/schema";
import { judgeDengon } from "@/lib/ai/dengon-decision";
import { playSfx } from "@/lib/audio";
import {
  DENGON_FIELD_MAX,
  DENGON_MEMOS,
  dengonFixOne,
  EMPTY_DENGON,
  useDengonMemo,
  type DengonJudgeResult,
  type DengonStatus,
  type DengonTexts,
} from "@/lib/dengon";
import { useGame, useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";

type Phase = "write" | "checking" | "checked" | "passed";

const MARK: Record<DengonStatus, string> = { ok: "○", partial: "△", missing: "✕" };
const MARK_COLOR: Record<DengonStatus, string> = {
  ok: "bg-leaf-btn",
  partial: "bg-amber-btn",
  missing: "bg-coral-btn",
};

/**
 * 電話の 伝言メモ（台本の panel "dengon"。docs/design/09_チケットと朝礼.md §11）。
 * 左に 電話で 聞いた こと（相手の ふきだし）と 架空の 山田さんの だめな メモ、右に ピンクの 伝言メモの 紙。
 * だれから・何の 件・折り返しの 番号・何時までに を 自分で 書く（選択式に しない）。欄ごとに ○△✕、直す ことは 1つだけ。
 * 合格すると、書いた メモが 3D の ヘンディさんの 机の 上の 紙にも 出る。
 */
export function DengonPanel({ memoId, onDone }: { memoId: string; onDone: () => void }) {
  const memo = DENGON_MEMOS.find((m) => m.id === memoId) ?? DENGON_MEMOS[0]!;
  const profile = useGame((s) => s.profile);
  const name = profile.name || profile.nickname || t("ticket.you");
  const [texts, setTexts] = useState<DengonTexts>(EMPTY_DENGON);
  const [phase, setPhase] = useState<Phase>("write");
  const [result, setResult] = useState<DengonJudgeResult | null>(null);

  const check = async () => {
    setPhase("checking");
    const res = await judgeDengon(useSettings.getState().geminiKey, memo, texts);
    setResult(res);
    if (res.passed) {
      useDengonMemo.setState({ texts });
      setPhase("passed");
      playSfx("ok");
    } else {
      setPhase("checked");
      playSfx("ng");
    }
  };

  const edit = (id: DengonFieldId, v: string) => {
    setTexts((prev) => ({ ...prev, [id]: v }));
    if (phase === "checked") setPhase("write");
  };

  const busy = phase === "checking";
  const shown = phase === "checked" || phase === "passed";
  const canCheck = !busy && Object.values(texts).some((v) => v.trim().length > 0);
  const fix = phase === "checked" && result ? dengonFixOne(result, memo) : null;

  return (
    <div
      className="glass-light pop text-ink flex h-[min(96vh,700px)] w-full max-w-6xl flex-col overflow-hidden rounded-[28px]"
      data-testid="dengon"
      data-phase={phase}
    >
      <header className="bg-teal-btn border-teal-deep flex items-center gap-3 border-b-2 px-5 py-2.5 text-white sm:pr-36">
        <span aria-hidden className="text-2xl">
          ☎️
        </span>
        <span className="text-xl font-extrabold">
          <RubyText text={memo.title} />
        </span>
        <span className="text-base font-bold">
          <RubyText text={memo.ask} />
        </span>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {/* 左: 電話で 聞いた こと と、山田さんの だめな メモ */}
        <aside className="soft-scroll bg-paper-2 border-line flex min-h-0 flex-col gap-3 overflow-y-auto border-r-2 p-4">
          <section
            className="bg-paper border-line shrink-0 overflow-hidden rounded-[20px] border-2"
            data-testid="dengon-call"
          >
            <p className="border-line flex items-center gap-2 border-b px-3.5 py-2">
              <span className="pill pill-teal text-sm">
                <span aria-hidden>📞</span>
                <RubyText text={t("denwa.callLog")} />
              </span>
            </p>
            <ol className="flex flex-col gap-2 px-3.5 py-3">
              {memo.call.map((line, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="pill pill-cocoa mt-1.5 shrink-0 text-sm">
                    <RubyText text={t("speaker.yamamoto")} />
                  </span>
                  <span className="bg-paper-3 border-line rounded-2xl rounded-tl-sm border px-3 py-0.5 text-lg leading-[2] font-bold">
                    <GlossText text={line} />
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section
            className="bg-paper border-line shrink-0 overflow-hidden rounded-[20px] border-2"
            data-testid="dengon-draft"
          >
            <p className="bg-amber-soft text-amber-deep border-line flex items-center gap-2 border-b px-3.5 py-2 font-extrabold">
              <span aria-hidden>📝</span>
              <RubyText text={t("denwa.draftOf", { who: memo.draft.who })} />
            </p>
            <p className="px-3.5 py-2 text-xl leading-[2] font-bold">
              <GlossText text={memo.draft.text} />
            </p>
            <p className="text-coral-deep border-line border-t px-3.5 py-2 text-base leading-[1.9] font-extrabold">
              <RubyText text={memo.draft.note} />
            </p>
          </section>
        </aside>

        {/* 右: 伝言メモの 紙 */}
        <section className="soft-scroll bg-paper-3 flex min-h-0 flex-col items-center overflow-y-auto px-5 py-4">
          <div
            className="bg-paper border-line border-t-coral-btn w-full max-w-xl rotate-[-0.6deg] rounded-[18px] border-2 border-t-[12px] px-5 py-3 shadow-[0_8px_20px_rgb(var(--shadow-rgb)/0.16)]"
            data-testid="dengon-paper"
          >
            <div className="border-line-2 flex items-baseline justify-between border-b-2 pb-1">
              <span className="text-coral-deep text-2xl font-extrabold">
                <RubyText text={memo.title} />
              </span>
              <span className="text-lg font-extrabold">
                <RubyText text={t("denwa.memoTo", { who: memo.to })} />
              </span>
            </div>
            <dl className="text-cocoa grid grid-cols-[auto_1fr_auto_1fr] gap-x-2 py-1 text-sm font-bold">
              <dt>
                <RubyText text={t("denwa.memoAt")} />
              </dt>
              <dd className="text-ink">{memo.time}</dd>
              <dt>
                <RubyText text={t("denwa.memoTaken")} />
              </dt>
              <dd className="text-ink" data-testid="dengon-taken">
                <RubyText text={name} />
              </dd>
            </dl>
            {memo.fields.map((f, n) => {
              const status = shown ? result?.items[f.id] : undefined;
              return (
                <div
                  key={f.id}
                  className="border-line flex items-start gap-2.5 border-b border-dashed py-2 last:border-b-0"
                >
                  <span
                    aria-hidden
                    className="bg-teal-btn mt-2.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-extrabold text-white"
                  >
                    {n + 1}
                  </span>
                  <span className="w-[6.5rem] shrink-0 pt-2 font-extrabold">
                    <GlossText text={f.label} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <input
                      className={`input min-h-[52px] w-full ${status && status !== "ok" ? "!border-coral-btn" : ""}`}
                      maxLength={DENGON_FIELD_MAX}
                      value={texts[f.id]}
                      disabled={phase === "passed"}
                      inputMode={f.digits !== undefined ? "tel" : undefined}
                      onChange={(e) => edit(f.id, e.target.value)}
                      data-testid={`dengon-input-${f.id}`}
                    />
                    {fix && fix.id === f.id ? (
                      <span
                        className="fade-in text-coral-deep text-base leading-[1.9] font-extrabold"
                        data-testid="dengon-fix"
                      >
                        <RubyText text={t("mail.fixLabel")} />
                        {"："}
                        <GlossText text={fix.fix} />
                      </span>
                    ) : (
                      <span className="text-cocoa text-sm leading-[1.9] font-bold">
                        <RubyText text={t("mail.frame")} />
                        {"："}
                        <RubyText text={f.frame} />
                      </span>
                    )}
                  </span>
                  <span
                    className="flex w-14 shrink-0 flex-col items-center pt-2 text-center font-extrabold"
                    data-testid={`dengon-item-${f.id}`}
                    data-status={status ?? ""}
                  >
                    {status && (
                      <span
                        className={`stamp grid h-9 w-9 place-items-center rounded-full text-xl text-white ${MARK_COLOR[status]}`}
                      >
                        {MARK[status]}
                      </span>
                    )}
                    {status === "partial" && (
                      <span className="text-amber-deep block text-sm leading-tight">
                        <RubyText text={t("mail.itemPartial")} />
                      </span>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <footer className="bg-paper-2 border-line flex min-h-[4.75rem] items-center justify-end gap-3 border-t-2 px-5 py-2">
        <div className="min-w-0 flex-1">
          {busy && (
            <p className="text-cocoa text-lg font-extrabold">
              <RubyText text={t("mail.checking")} />
            </p>
          )}
          {shown && result && (
            <p className="fade-in flex flex-wrap items-center gap-x-3 gap-y-1 font-extrabold">
              <span
                className={`pill shrink-0 text-sm ${result.passed ? "pill-leaf" : "pill-amber"}`}
              >
                <RubyText text={t(result.passed ? "panel.pass" : "incident.notYet")} />
              </span>
              <span
                className={`text-lg ${result.passed ? "text-leaf-deep" : "text-coral-deep"}`}
                data-testid="dengon-verdict"
                data-ok={String(result.passed)}
              >
                <RubyText text={result.passed ? t("denwa.pass") : t("denwa.fail")} />
              </span>
              <span
                className="text-cocoa text-sm font-bold"
                data-testid="dengon-source"
                data-source={result.source}
              >
                <RubyText text={result.source === "ai" ? t("wrap.byAi") : t("wrap.byRule")} />
              </span>
            </p>
          )}
        </div>
        {phase === "passed" ? (
          <button
            type="button"
            className="btn btn-primary min-h-14 px-7 text-lg"
            onClick={onDone}
            data-testid="dengon-next"
          >
            <RubyText text={t("hud.next")} /> <span className="next-nudge">▶</span>
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary min-h-14 px-7 text-lg"
            disabled={!canCheck}
            onClick={() => void check()}
            data-testid="dengon-check"
          >
            <span aria-hidden>✅</span> <RubyText text={t("denwa.check")} />
          </button>
        )}
      </footer>
    </div>
  );
}
