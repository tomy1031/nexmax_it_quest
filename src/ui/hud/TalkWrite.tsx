import { useRef, useState } from "react";
import type { Talk } from "@/content/schema";
import { logAnswer, logInput } from "@/lib/answers";
import { useGame } from "@/lib/store";
import { fill, t, type UiKey } from "@/lib/t";
import {
  conflictsWithTask,
  isTalkPattern,
  requestsReplay,
  talkRetryCue,
  TALK_STUCK_AFTER,
} from "@/lib/talk-feedback";
import { usePlay } from "@/stages/play-store";
import { looksJapanese, repeatOk } from "@/lib/voice-check";
import { firstKeiken, useSkillSheet } from "@/lib/skillsheet";
import { matchedReply, sesReplyCue, talkReply } from "@/lib/ses-replies";
import { setYoyakuVar } from "@/lib/yoyaku-store";
import { judgeWorkplaceReply, politePracticeModel } from "@/lib/workplace-replies";
import { RubyText } from "@/ui/RubyText";
import { TalkPolitePractice } from "@/ui/hud/TalkPolitePractice";

/**
 * 声の 会話（Gemini Live）の 代わりに「書いて 伝える」形（content/talks.json の write）。
 * Gemini の キーが 無い 人は、声の 会話の 代わりに 自分で 文を 書く。選択式に しない（必ず守るルール3）。
 * 書いた 文に、決まった ことばの 組が need こ 入って いれば 伝わる。入って いなければ、直す こと 1つ（retry）を 出す。
 * docs/design/08_ランチと飲み会.md §5-4（ごみの ステージの 管理人さんへの あいさつと 質問）。
 */
export function TalkWrite({ talk, onDone }: { talk: Talk; onDone: () => void }) {
  const w = talk.write!;
  /** 判定しない 会話（答えられなくても 進む）。 */
  const free = w.check.length === 0;
  const profile = useGame((s) => s.profile);
  const playVars = usePlay((s) => s.vars);
  const vars = { ...playVars, name: profile.name, nickname: profile.nickname };
  // 見本: 自分の スキルシートの 経験から 作る 質問は、書いて 伝える ときも 同じ（docs/design/12 §8）
  const step = talk.steps[w.step ?? 0];
  const own =
    step?.kind === "answer" && step.hintFrom === "skillsheet-exp"
      ? firstKeiken(useSkillSheet.getState().sheet)
      : null;
  const model = fill(own ?? w.hint, vars);
  const showPattern = Boolean(talk.asking) && isTalkPattern(model);
  const [text, setText] = useState("");
  /** あと 1つだけ 足りない ときの 文（talk.cues。無ければ いつもの retry）。 */
  const [cue, setCue] = useState<string | null>(null);
  const retryCue = talkRetryCue(fill(cue ?? w.retry ?? "", vars), model, true);
  const [hint, setHint] = useState(false);
  const [result, setResult] = useState<"ok" | "retry" | "replay" | null>(null);
  const lastWrittenAnswer = useRef("");
  const entry = useRef<HTMLInputElement>(null);
  /** うまく いかなかった 回数（3回で お手本と「つぎへ 進む」を 出す。行き止まりに しない）。 */
  const [fails, setFails] = useState(0);
  const practiceModel =
    result === "ok" ? politePracticeModel(talk, 0, text, profile.name, true) : null;

  const check = () => {
    // 聞き返しは答えではない。問い・進み具合・最後の下書きはそのままにする。
    if (requestsReplay(text)) {
      setResult("replay");
      setText(lastWrittenAnswer.current);
      entry.current?.focus();
      return;
    }
    lastWrittenAnswer.current = text;
    const at = w.step ?? 0;
    const ok = free
      ? looksJapanese(text)
      : !conflictsWithTask(talk.id, at, text) &&
        (judgeWorkplaceReply(talk.id, at, text, profile.name, true, profile.nickname) ??
          repeatOk(text, w.check, w.need));
    setCue(ok ? null : sesReplyCue(talk, at, text, [profile.name, profile.nickname]));
    const answer = {
      kind: "write" as const,
      itemId: `talkwrite:${talk.id}:text`,
      label: fill(w.ask, vars),
      answer: text,
    };
    // check が 空の 会話は 判定しない（答えの 記録にも 点を 付けない）
    if (!free) logAnswer({ ...answer, result: ok ? "ok" : "ng" });
    else logInput(answer);
    if (!ok) setFails((n) => n + 1);
    // この 返事に なった ことを、あとの 台本の ために 覚える
    const set = ok ? matchedReply(talk, text)?.set : undefined;
    if (set) setYoyakuVar(set);
    setResult(ok ? "ok" : "retry");
  };

  return (
    <div
      className="pointer-events-auto absolute right-0 bottom-0 left-0 z-20 flex justify-center p-3 sm:p-5"
      data-testid="talk-write"
    >
      <div
        className={`glass-rainbow pop text-ink relative flex w-full max-w-4xl flex-col gap-3 rounded-[30px] p-4 sm:p-5 ${practiceModel ? "pretty-scroll max-h-[var(--panel-h)] overflow-y-auto overscroll-contain [&>*]:shrink-0" : ""}`}
      >
        {/* 相手 */}
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm font-extrabold">
            <span className="inline-flex items-center rounded-full bg-gradient-to-b from-[#ea7a48] to-[#cb5827] px-3.5 py-0.5 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.32),0_2px_0_#9b3f19]">
              <RubyText text={t(`speaker.${talk.partner}` as UiKey)} />
            </span>
          </p>
          <p
            className="text-ink text-xl leading-[2.3] font-extrabold sm:text-2xl"
            data-testid="talk-write-ask"
          >
            <RubyText text={fill(w.ask, vars)} />
          </p>
        </div>

        {/* すること */}
        <div className="cream-box flex flex-col gap-2 rounded-2xl p-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <p className="inline-flex items-center gap-2 rounded-full bg-[#c47a14] px-3 py-0.5 text-sm font-extrabold text-white">
              <span aria-hidden>✏️</span>
              <RubyText text={talk.asking ? t("talk.write.askBadge") : t("talk.write.badge")} />
            </p>
            {showPattern ? (
              <p className="text-ink text-lg font-bold" data-testid="talk-pattern">
                <RubyText text={`${t("talk.pattern")} ${model}`} />
              </p>
            ) : (
              <button
                type="button"
                className="btn btn-ghost min-h-9 px-3 py-1 text-sm"
                onClick={() => setHint((h) => !h)}
                aria-expanded={hint}
                data-testid="talk-write-hint"
              >
                <RubyText text={t("talk.hint")} />
              </button>
            )}
            <span className="text-cocoa text-sm font-bold">
              <RubyText text={t(talk.asking ? "talk.feedback.writeQuestion" : "talk.write.help")} />
            </span>
          </div>
          {hint && !showPattern && (
            <p className="text-ink text-lg font-bold">
              <RubyText text={`${t("talk.hintLead")} ${model}`} />
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={entry}
              type="text"
              lang="ja"
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-describedby={
                result === "retry" || result === "replay" ? "talk-write-feedback" : undefined
              }
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.nativeEvent.isComposing &&
                  text.trim() &&
                  result !== "ok"
                )
                  check();
              }}
              disabled={result === "ok"}
              className="text-ink min-h-12 min-w-0 flex-1 basis-full rounded-2xl border-2 border-[#e6d4b3] bg-white px-4 text-xl font-bold outline-none focus:border-[#c47a14] sm:basis-0"
              data-testid="talk-write-input"
              aria-label={t(talk.asking ? "talk.write.askBadge" : "talk.write.badge")}
            />
            {result !== "ok" && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={!text.trim()}
                onClick={check}
                data-testid="talk-write-check"
              >
                <RubyText
                  text={t(talk.asking ? "talk.feedback.sendQuestion" : "talk.write.check")}
                />
              </button>
            )}
          </div>
          {result === "replay" && (
            <p
              id="talk-write-feedback"
              role="status"
              className="text-cocoa text-base font-bold"
              data-testid="talk-replay"
            >
              <RubyText text={t("talk.feedback.repeat")} />
            </p>
          )}
          {result === "retry" && (
            <p
              id="talk-write-feedback"
              role="status"
              className="text-lg font-extrabold text-[#b45a0c]"
              data-testid="talk-write-retry"
            >
              <RubyText text={retryCue || t("talk.feedback.reviseText")} />
            </p>
          )}
        </div>

        {result !== "ok" && fails >= TALK_STUCK_AFTER && (
          <div
            className="flex flex-col gap-2 rounded-2xl border-2 border-[#e0a25a] bg-[#fff4e0] p-3.5"
            data-testid="talk-stuck"
          >
            <p className="text-lg font-extrabold text-[#b45a0c]">
              <RubyText text={t("talk.stuck.typed")} />
            </p>
            <p className="text-ink text-lg font-bold" data-testid="talk-stuck-model">
              <RubyText text={`${t("talk.stuck.model")} ${model}`} />
            </p>
            <div>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={onDone}
                data-testid="talk-stuck-skip"
              >
                <RubyText text={t("talk.stuck.skip")} /> ▶
              </button>
            </div>
          </div>
        )}

        {/* 学生の 質問への 答え（木村さんが その場で 答える） */}
        {result === "ok" && talk.replies && (
          <p className="text-ink text-xl font-extrabold" data-testid="talk-write-reply">
            <RubyText text={fill(talkReply(talk, text) ?? "", vars)} />
          </p>
        )}
        {result === "ok" && (
          <div className="flex flex-wrap items-center gap-3">
            <p
              className="text-lg font-extrabold text-[#157a4e]"
              data-testid="talk-write-ok"
              role="status"
            >
              <RubyText text={t(free ? "talk.feedback.practice" : "talk.write.ok")} />
            </p>
            <button
              type="button"
              className="btn btn-primary ml-auto"
              onClick={onDone}
              data-testid="talk-write-next"
            >
              <RubyText text={t("talk.next")} /> ▶
            </button>
            {practiceModel && <TalkPolitePractice model={practiceModel} />}
          </div>
        )}
      </div>
    </div>
  );
}
