import { useState } from "react";
import type { DengonFieldId } from "@/content/schema";
import { judgeDengon } from "@/lib/ai/dengon-decision";
import { logAnswer } from "@/lib/answers";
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
import { callOfMode, useCallNotes } from "@/lib/denwa-call";
import { useGame, useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { GlossText } from "@/ui/GlossText";
import { DenwaCallPanel } from "@/ui/hud/DenwaCallPanel";
import { RubyText } from "@/ui/RubyText";

type Phase = "write" | "checking" | "checked" | "passed";

const MARK: Record<DengonStatus, string> = { ok: "○", partial: "△", missing: "✕" };
const MARK_COLOR: Record<DengonStatus, string> = {
  ok: "text-[#1f7a4d]",
  partial: "text-[#8a5a00]",
  missing: "text-[#b03a2e]",
};

/**
 * 電話の 伝言メモ（台本の panel "dengon"。docs/design/09_チケットと朝礼.md §11）。
 * 左に 電話で 聞いた こと（相手の ふきだし）と 架空の 山田さんの だめな メモ、右に ピンクの 伝言メモの 紙。
 * だれから・何の 件・折り返しの 番号・何時までに を 自分で 書く（選択式に しない）。欄ごとに ○△✕、直す ことは 1つだけ。
 * 合格すると、書いた メモが 3D の ヘンディさんの 机の 上の 紙にも 出る。
 */
export function DengonPanel({ memoId, onDone }: { memoId: string; onDone: () => void }) {
  // 上級の 電話（mode「call:id」）は、電話の 画面（聞いて 答える）
  const call = callOfMode(memoId);
  if (call) return <DenwaCallPanel call={call} onDone={onDone} />;
  return <DengonMemo memoId={memoId} onDone={onDone} />;
}

/**
 * 伝言メモの 紙。上級（noCrib）は 左に「電話で 聞いた こと」と 山田さんの メモを 出さず、
 * 電話の 間に 自分で 書いた メモだけを 出す（docs/design/09_チケットと朝礼.md §11-7）。
 */
function DengonMemo({ memoId, onDone }: { memoId: string; onDone: () => void }) {
  const memo = DENGON_MEMOS.find((m) => m.id === memoId) ?? DENGON_MEMOS[0]!;
  const notes = useCallNotes((s) => s.text);
  const profile = useGame((s) => s.profile);
  const name = profile.name || profile.nickname || t("ticket.you");
  const [texts, setTexts] = useState<DengonTexts>(EMPTY_DENGON);
  const [phase, setPhase] = useState<Phase>("write");
  const [result, setResult] = useState<DengonJudgeResult | null>(null);

  const check = async () => {
    setPhase("checking");
    const res = await judgeDengon(useSettings.getState().geminiKey, memo, texts);
    setResult(res);
    // 先生の 画面へ: 欄ごとに 1行
    for (const f of memo.fields) {
      const st = res.items[f.id];
      logAnswer({
        kind: "write",
        itemId: `dengon:${memo.id}:${f.id}`,
        label: f.label,
        answer: texts[f.id] ?? "",
        result: st === "ok" ? "ok" : st === "partial" ? "part" : "ng",
        ...(res.source === "ai" ? { judge: "ai" as const } : {}),
      });
    }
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
      className="pop flex h-[min(96vh,var(--panel-h),700px)] w-full max-w-6xl flex-col overflow-hidden rounded-[24px] border-[3px] border-[#c9d6e3] bg-white text-[#1f2328] shadow-2xl"
      data-testid="dengon"
      data-phase={phase}
    >
      <header className="flex items-center gap-3 bg-[#1d3557] px-4 py-2 text-white">
        <span aria-hidden className="text-2xl">
          ☎️
        </span>
        <span className="text-lg font-extrabold">
          <RubyText text={memo.title} />
        </span>
        <span className="font-bold">
          <RubyText text={memo.ask} />
        </span>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {/* 左: 電話で 聞いた こと と、山田さんの だめな メモ（上級は 自分の メモだけ） */}
        <aside className="flex min-h-0 flex-col gap-2 overflow-y-auto border-r border-[#d0d7de] bg-[#f6f8fa] p-3">
          {memo.noCrib && (
            <section
              className="shrink-0 overflow-hidden rounded-xl border border-[#d0d7de] bg-white"
              data-testid="dengon-notes"
            >
              <p className="flex items-center gap-2 bg-[#5b4a8b] px-3 py-1 font-extrabold text-white">
                <span aria-hidden>✏️</span>
                <RubyText text={t("denwaAdv.myNotes")} />
              </p>
              <p className="min-h-16 px-3 py-2 font-mono text-lg leading-[1.8] font-bold whitespace-pre-wrap">
                {notes.trim() || "—"}
              </p>
              <p className="border-t border-[#eaeef2] px-3 py-1 text-sm font-extrabold text-[#57606a]">
                <RubyText text={t("denwaAdv.noCrib")} />
              </p>
            </section>
          )}
          {!memo.noCrib && (
            <section
              className="shrink-0 overflow-hidden rounded-xl border border-[#d0d7de] bg-white"
              data-testid="dengon-call"
            >
              <p className="flex items-center gap-2 bg-[#2f5d50] px-3 py-1 font-extrabold text-white">
                <span aria-hidden>📞</span>
                <RubyText text={t("denwa.callLog")} />
              </p>
              <ol className="flex flex-col gap-1.5 px-3 py-2">
                {memo.call.map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="shrink-0 rounded-full bg-[#2f5d50] px-2 py-0.5 text-xs font-extrabold text-white">
                      <RubyText text={t("speaker.yamamoto")} />
                    </span>
                    <span className="rounded-2xl rounded-tl-sm bg-[#e6f2ec] px-3 py-0.5 text-lg leading-[2] font-bold">
                      <GlossText text={line} />
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {memo.draft && (
            <section
              className="shrink-0 overflow-hidden rounded-xl border border-[#d0d7de] bg-white"
              data-testid="dengon-draft"
            >
              <p className="flex items-center gap-2 border-b border-[#d0d7de] bg-[#fff4e5] px-3 py-1 font-extrabold">
                <span aria-hidden>📝</span>
                <RubyText text={t("denwa.draftOf", { who: memo.draft.who })} />
              </p>
              <p className="px-3 py-2 text-xl leading-[2] font-bold">
                <GlossText text={memo.draft.text} />
              </p>
              <p className="border-t border-[#eaeef2] px-3 py-1 text-sm font-extrabold text-[#b03a2e]">
                <RubyText text={memo.draft.note} />
              </p>
            </section>
          )}
        </aside>

        {/* 右: ピンクの 伝言メモの 紙 */}
        <section className="flex min-h-0 flex-col items-center overflow-y-auto bg-[#eef1f4] px-4 py-3">
          <div
            className="w-full max-w-xl rotate-[-0.6deg] rounded-md border-t-[14px] border-[#e8889a] bg-[#fff3f5] px-5 py-3 shadow-lg"
            data-testid="dengon-paper"
          >
            <div className="flex items-baseline justify-between border-b-2 border-[#e8a7b3] pb-1">
              <span className="text-2xl font-extrabold text-[#a33a52]">
                <RubyText text={memo.title} />
              </span>
              <span className="text-lg font-extrabold">
                <RubyText text={t("denwa.memoTo", { who: memo.to })} />
              </span>
            </div>
            <dl className="grid grid-cols-[auto_1fr_auto_1fr] gap-x-2 py-1 text-sm font-bold text-[#57606a]">
              <dt>
                <RubyText text={t("denwa.memoAt")} />
              </dt>
              <dd className="text-[#1f2328]">{memo.time}</dd>
              <dt>
                <RubyText text={t("denwa.memoTaken")} />
              </dt>
              <dd className="text-[#1f2328]" data-testid="dengon-taken">
                <RubyText text={name} />
              </dd>
            </dl>
            {memo.fields.map((f) => {
              const status = shown ? result?.items[f.id] : undefined;
              return (
                <div
                  key={f.id}
                  className="flex items-start gap-2 border-b border-dashed border-[#e8a7b3] py-1"
                >
                  <span className="w-[7.5rem] shrink-0 pt-1.5 font-extrabold text-[#a33a52]">
                    <GlossText text={f.label} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <input
                      className="input w-full !bg-white !py-1"
                      maxLength={DENGON_FIELD_MAX}
                      value={texts[f.id]}
                      disabled={phase === "passed"}
                      inputMode={f.digits !== undefined ? "tel" : undefined}
                      onChange={(e) => edit(f.id, e.target.value)}
                      data-testid={`dengon-input-${f.id}`}
                    />
                    <span className="text-sm leading-[1.9] font-bold text-[#57606a]">
                      <RubyText text={t("mail.frame")} />
                      {"："}
                      <RubyText text={f.frame} />
                    </span>
                  </span>
                  <span
                    className={`w-14 shrink-0 pt-1 text-center font-extrabold ${status ? MARK_COLOR[status] : ""}`}
                    data-testid={`dengon-item-${f.id}`}
                    data-status={status ?? ""}
                  >
                    {status && <span className="text-2xl">{MARK[status]}</span>}
                    {status === "partial" && (
                      <span className="block text-xs">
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

      <footer className="flex min-h-[4.5rem] items-center justify-end gap-3 border-t-2 border-[#d0d7de] bg-[#f6f8fa] px-4 py-1.5">
        <div className="min-w-0 flex-1">
          {busy && (
            <p className="font-extrabold">
              <RubyText text={t("mail.checking")} />
            </p>
          )}
          {shown && result && (
            <div className="flex flex-col">
              <p className="font-extrabold">
                <span
                  className={`text-lg ${result.passed ? "text-[#1f7a4d]" : "text-[#b03a2e]"}`}
                  data-testid="dengon-verdict"
                  data-ok={String(result.passed)}
                >
                  <RubyText text={result.passed ? t("denwa.pass") : t("denwa.fail")} />
                </span>{" "}
                <span
                  className="text-sm font-bold text-[#57606a]"
                  data-testid="dengon-source"
                  data-source={result.source}
                >
                  <RubyText text={result.source === "ai" ? t("wrap.byAi") : t("wrap.byRule")} />
                </span>
              </p>
              {fix && (
                <p className="font-extrabold" data-testid="dengon-fix">
                  <RubyText text={t("mail.fixLabel")} />
                  {"："}
                  <GlossText text={fix.fix} />
                </p>
              )}
            </div>
          )}
        </div>
        {phase === "passed" ? (
          <button
            type="button"
            className="btn btn-primary"
            onClick={onDone}
            data-testid="dengon-next"
          >
            <RubyText text={t("hud.next")} />
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary"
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
