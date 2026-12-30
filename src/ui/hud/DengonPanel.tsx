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
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossText } from "@/ui/GlossText";
import { DenwaCallPanel } from "@/ui/hud/DenwaCallPanel";
import { PanelHead } from "@/ui/hud/panel-parts";
import { RubyText } from "@/ui/RubyText";
import { EmojiPic } from "@/ui/EmojiPic";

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
      className="pop clip-board text-ink flex h-[min(96vh,var(--panel-h),700px)] w-full max-w-6xl flex-col overflow-hidden"
      data-testid="dengon"
      data-phase={phase}
    >
      <PanelHead icon="☎️" title={memo.title} paper>
        <span className="font-bold">
          <RubyText text={memo.ask} />
        </span>
      </PanelHead>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] max-md:auto-rows-max max-md:grid-cols-1 max-md:overflow-y-auto">
        {/* 左: 電話で 聞いた こと と、山田さんの だめな メモ（上級は 自分の メモだけ） */}
        <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto px-4 pt-3 pb-4">
          {memo.noCrib && (
            <section className="notebook shrink-0 py-3 pr-3 pl-9" data-testid="dengon-notes">
              <p className="flex items-center gap-2 text-lg font-extrabold text-[#17697a]">
                <span aria-hidden>
                  <EmojiPic ch="✏️" />
                </span>
                <RubyText text={t("denwaAdv.myNotes")} />
              </p>
              <p className="min-h-16 py-1 font-mono text-lg leading-[1.8] font-bold whitespace-pre-wrap">
                {notes.trim() || "—"}
              </p>
              <p className="text-sm font-extrabold text-[#6b5a4a]">
                <RubyText text={t("denwaAdv.noCrib")} />
              </p>
            </section>
          )}
          {!memo.noCrib && (
            <section className="cream-box shrink-0 rounded-[1.6rem] p-3" data-testid="dengon-call">
              <p className="tag tag-green text-base">
                <span aria-hidden>
                  <EmojiPic ch="📞" />
                </span>
                <RubyText text={t("denwa.callLog")} />
              </p>
              <ol className="flex flex-col gap-2 pt-2">
                {memo.call.map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="tag tag-coral mt-1.5 shrink-0">
                      <RubyText text={t(`speaker.${memo.caller ?? "yamamoto"}`)} />
                    </span>
                    <span className="rounded-2xl rounded-tl-sm bg-white px-3 pt-1 text-lg leading-[1.9] font-bold">
                      <GlossText text={line} />
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {memo.draft && (
            <section className="sticky-note shrink-0 px-4 pt-5 pb-3" data-testid="dengon-draft">
              <p className="flex items-center gap-2 font-extrabold">
                <span aria-hidden>
                  <EmojiPic ch="📝" />
                </span>
                <RubyText text={t("denwa.draftOf", { who: memo.draft.who })} />
              </p>
              <p className="py-1 text-xl leading-[1.9] font-bold">
                <GlossText text={memo.draft.text} />
              </p>
              <p className="text-base leading-snug font-extrabold text-[#a33c29]">
                <RubyText text={memo.draft.note} />
              </p>
            </section>
          )}
        </aside>

        {/* 右: ピンクの 伝言メモの 紙 */}
        <section className="flex min-h-0 flex-col items-center overflow-y-auto px-4 pt-3 pb-4">
          <div
            className="w-full max-w-xl rotate-[-0.6deg] rounded-xl border-t-[16px] border-[#ee93a4] bg-[#fff1f3] px-5 pt-4 pb-4 shadow-[var(--lift-s)]"
            data-testid="dengon-paper"
          >
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-extrabold text-[#a33a52]">
                <RubyText text={memo.title} />
              </span>
              <span className="text-lg font-extrabold">
                <RubyText text={t("denwa.memoTo", { who: memo.to })} />
              </span>
            </div>
            <dl className="grid grid-cols-[auto_1fr_auto_1fr] gap-x-2 py-1 text-sm font-bold text-[#6b5a4a]">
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
            {memo.fields.map((f) => {
              const status = shown ? result?.items[f.id] : undefined;
              return (
                <div
                  key={f.id}
                  className="flex items-start gap-2 border-t-2 border-dotted border-[#f3c0ca] pt-2 pb-0.5"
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
                    <span className="pl-3 text-sm leading-[1.9] font-bold text-[#6b5a4a]">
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
                      <span className="block text-sm">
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

      <footer className="low:min-h-0 low:pt-1 low:pb-1.5 flex min-h-16 items-center justify-end gap-3 px-5 pt-2 pb-4">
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
                  className={`inline-block text-lg ${result.passed ? "say-ok" : "say-ng"}`}
                  data-testid="dengon-verdict"
                  data-ok={String(result.passed)}
                >
                  <RubyText text={result.passed ? t("denwa.pass") : t("denwa.fail")} />
                </span>{" "}
                <span hidden data-testid="dengon-source" data-source={result.source} />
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
            className="btn btn-primary min-h-14 px-7 text-xl"
            onClick={onDone}
            data-testid="dengon-next"
          >
            <RubyText text={t("hud.next")} />
            <BtnIcon name="next" end />
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary min-h-14 px-7 text-xl"
            disabled={!canCheck}
            onClick={() => void check()}
            data-testid="dengon-check"
          >
            <BtnIcon name="check" />
            <RubyText text={t("denwa.check")} />
          </button>
        )}
      </footer>
    </div>
  );
}
