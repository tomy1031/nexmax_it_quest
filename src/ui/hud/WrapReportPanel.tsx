import { useEffect, useMemo, useRef, useState } from "react";
import reportsJson from "@content/reports.json";
import type { WrapReportData } from "@/content/schema";
import { judgeWrapReport } from "@/lib/ai/decisions";
import { writeReply } from "@/lib/ai/reply-writer";
import { logAnswer, logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { isQuestion, ruleLines, smartReplyById, spliceReply } from "@/lib/smart-reply";
import { useGame, useSettings } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { TALK_STUCK_AFTER } from "@/lib/talk-feedback";
import {
  judgeWrapOne,
  WRAP_ITEM_IDS,
  WRAP_ONE_MAX,
  WRAP_THREE_MAX,
  type WrapJudgeResult,
  type WrapStatus,
  type WrapTexts,
} from "@/lib/wrap-report";
import { usePlay } from "@/stages/play-store";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { Avatar } from "@/ui/hud/NMChat";
import { StuckModel } from "@/ui/hud/StuckModel";

const REPORTS = (reportsJson as unknown as { reports: WrapReportData[] }).reports;

type Mode = "one" | "three";
type Phase = "write" | "checking" | "checked" | "passed";

const EMPTY: WrapTexts = { result: "", reason: "", next: "" };
const MARK: Record<WrapStatus, string> = { ok: "○", partial: "△", missing: "✕" };
const STATUS_KEY = {
  ok: "wrap.itemOk",
  partial: "wrap.itemPartial",
  missing: "wrap.itemMissing",
} as const;

/**
 * 章の おわりの 報告（docs/design/06_報告と復習.md）。NMChat の 形。
 * 1文か 3文（結論・理由・次に する こと）を 自分で 書く（選択式に しない）。何回でも 送れる。
 * 合格すると ヘンディさんの 返事が 出て、「つぎへ」で 台本が 先へ 進む。
 * 返事の 中の 決まった 行は、書いた 中身に 合わせて 変わる（content/replies.json の wrap:<id>。日報の「困って いる こと」に
 * ヘンディさんが 1つ 聞き返す）。聞き返しには 答えても 答えなくても 先へ 進める。
 * 1文の 報告が 無い 報告（朝礼の 報告 chorei-standup: 昨日・今日・困って いる こと）は、選ぶ 画面を 出さずに 3つの 欄から 始める。
 */
export function WrapReportPanel({ reportId, onDone }: { reportId: string; onDone: () => void }) {
  const report = useMemo(() => REPORTS.find((r) => r.id === reportId), [reportId]);
  const memo = usePlay((s) => s.memos.find((m) => m.id === report?.memo));
  const setWrapReport = useGame((s) => s.setWrapReport);

  // 1文の 報告が 無いときは、はじめから 3つの 欄（選ぶ 画面も「選び直す」も 出さない）
  const threeOnly = !report?.one;
  const [mode, setMode] = useState<Mode | null>(threeOnly ? "three" : null);
  const [oneText, setOneText] = useState("");
  const [texts, setTexts] = useState<WrapTexts>(EMPTY);
  const [phase, setPhase] = useState<Phase>("write");
  const [result, setResult] = useState<WrapJudgeResult | null>(null);
  const [sent, setSent] = useState<{ mode: Mode; lines: string[] } | null>(null);
  const [fails, setFails] = useState(0);
  // 書いた 中身に 合わせた 返事の 行（3つの 欄の 報告だけ）と、聞き返しへの 学生の 答え
  const [words, setWords] = useState<string[] | null>(null);
  const [answer, setAnswer] = useState("");
  const [answered, setAnswered] = useState<{ text: string; lines: string[] } | null>(null);

  // 不合格の 文が 見える 所まで スクロールする
  const verdictRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (phase === "checked") verdictRef.current?.scrollIntoView({ block: "nearest" });
  }, [phase]);
  // 聞き返しに 答えた あとの 返事が 見える 所まで スクロールする
  const answerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (answered) answerRef.current?.scrollIntoView({ block: "end" });
  }, [answered]);

  if (!report) return null;

  const choose = (m: Mode) => {
    setMode(m);
    setPhase("write");
    setResult(null);
    setSent(null);
  };

  const reselect = () => {
    setMode(null);
    setPhase("write");
    setResult(null);
  };

  const pass = (m: Mode, lines: string[]) => {
    setSent({ mode: m, lines });
    setWrapReport(report.id, m, lines.join("\n"));
    setPhase("passed");
    playSfx("ok");
  };

  const sendOne = () => {
    if (!report.one) return;
    const ok = judgeWrapOne(oneText, report.one.keywords, report.one.need);
    logAnswer({
      kind: "write",
      itemId: `wrap:${report.id}:one`,
      label: report.one.help,
      answer: oneText,
      result: ok ? "ok" : "ng",
    });
    if (ok) pass("one", [oneText.trim()]);
    else {
      setPhase("checked");
      setFails((n) => n + 1);
      playSfx("ng");
    }
  };

  const sendThree = async () => {
    setPhase("checking");
    const res = await judgeWrapReport(useSettings.getState().geminiKey, report, texts);
    const written = res.passed
      ? await writeReply(useSettings.getState().geminiKey, `wrap:${report.id}`, { texts })
      : null;
    setWords(written?.lines ?? null);
    setResult(res);
    // 先生の 画面へ: 3つの 欄ごとに 1行
    for (const item of report.three) {
      const st = res.items[item.id];
      logAnswer({
        kind: "write",
        itemId: `wrap:${report.id}:${item.id}`,
        label: item.label,
        answer: texts[item.id],
        result: st === "ok" ? "ok" : st === "partial" ? "part" : "ng",
        ...(res.source === "ai" ? { judge: "ai" as const } : {}),
      });
    }
    if (res.passed)
      pass(
        "three",
        WRAP_ITEM_IDS.map((id) => texts[id].trim()),
      );
    else {
      setPhase("checked");
      setFails((n) => n + 1);
      playSfx("ng");
    }
  };

  const smart = smartReplyById(`wrap:${report.id}`);
  const asksBack = Boolean(smart?.after && words && words.some(isQuestion));
  const sendAnswer = () => {
    const text = answer.trim();
    if (!text || !smart?.after) return;
    logInput({
      kind: "write",
      itemId: `wrap:${report.id}:answer`,
      label: words?.find(isQuestion) ?? "",
      answer: text,
    });
    setAnswered({ text, lines: ruleLines(smart.after, { texts: { answer: text } }) });
    playSfx("ok");
  };

  const tryThree = () => {
    setMode("three");
    setPhase("write");
    setResult(null);
    setSent(null);
  };

  const passed = phase === "passed" && sent;
  const busy = phase === "checking";
  const canSendOne = oneText.trim().length > 0 && !busy;
  const canSendThree = WRAP_ITEM_IDS.some((id) => texts[id].trim().length > 0) && !busy;

  return (
    <div
      className="glass-rainbow pop text-ink flex h-[min(84vh,var(--panel-h),700px)] w-full max-w-2xl flex-col overflow-hidden rounded-[30px]"
      data-testid="wrap-report"
    >
      <header className="flex items-center gap-3 bg-gradient-to-r from-[#22859c] via-[#1f758e] to-[#235d6e] px-4 py-3 text-white shadow-sm">
        <Avatar who={report.who} />
        <span className="flex flex-col">
          <span className="text-lg font-extrabold">
            <RubyText text={t(`speaker.${report.who}` as UiKey)} />
          </span>
          <span className="font-bold">
            <RubyText text={report.title} />
          </span>
        </span>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-3">
        <div className="cream-box mb-3 rounded-2xl p-3.5">
          <p className="text-lg font-extrabold">
            <GlossText text={report.ask} />
          </p>
          {report.note && (
            <p className="text-cocoa font-bold">
              <GlossText text={report.note} />
            </p>
          )}
        </div>

        {memo && (
          <div className="mb-3 rounded-2xl border-2 border-dashed border-[#d9c49a] bg-[#fffaf0] p-3.5">
            <p className="text-cocoa mb-1 text-sm font-extrabold">
              <RubyText text={t("wrap.memo")} />
            </p>
            <p className="font-extrabold">
              <GlossText text={memo.title} />
            </p>
            {/* メモは「 / 」で つないで あるので、1つずつ 行に 分ける（かたまりの 文に しない） */}
            <ul className="grid gap-x-5 font-bold sm:grid-cols-2" data-testid="wrap-memo">
              {memo.text
                .split(/\s+\/\s+|\n/)
                .filter((line) => line.trim().length > 0)
                .map((line, i) => (
                  <li key={i} className="leading-[2.1]">
                    <GlossText text={line} />
                  </li>
                ))}
            </ul>
          </div>
        )}

        {!mode && (
          <div className="flex flex-col gap-2.5">
            <p className="font-extrabold">
              <RubyText text={t("wrap.chooseTitle")} />
            </p>
            <button
              type="button"
              className="btn btn-primary flex-col !items-start text-left"
              onClick={() => choose("one")}
              data-testid="wrap-choose-one"
            >
              <span className="text-lg font-extrabold">
                <RubyText text={t("wrap.one")} />
              </span>
              <span className="font-bold">
                <RubyText text={report.oneSub ?? t("wrap.oneSub")} />
              </span>
            </button>
            <button
              type="button"
              className="btn btn-primary flex-col !items-start text-left"
              onClick={() => choose("three")}
              data-testid="wrap-choose-three"
            >
              <span className="text-lg font-extrabold">
                <RubyText text={t("wrap.three")} />
              </span>
              <span className="font-bold">
                <RubyText text={report.threeSub ?? t("wrap.threeSub")} />
              </span>
            </button>
          </div>
        )}

        {mode === "one" && report.one && !passed && (
          <div className="flex flex-col gap-2">
            <p className="font-bold">
              <GlossText text={report.one.help} />
            </p>
            <p className="text-cocoa font-bold">
              <RubyText text={t("wrap.frame")} />
              {"："}
              <RubyText text={report.one.frame} />
            </p>
            <textarea
              className="input min-h-24 w-full"
              rows={3}
              maxLength={WRAP_ONE_MAX}
              value={oneText}
              onChange={(e) => {
                setOneText(e.target.value);
                if (phase === "checked") setPhase("write");
              }}
              data-testid="wrap-one-input"
            />
          </div>
        )}

        {mode === "three" && !passed && (
          <div className="flex flex-col gap-3">
            {report.three.map((item) => {
              const status = result?.items[item.id];
              return (
                <div key={item.id} className="flex flex-col gap-1">
                  <p className="font-extrabold">
                    <RubyText text={item.label} />
                  </p>
                  <p className="font-bold">
                    <GlossText text={item.help} />
                  </p>
                  <p className="text-cocoa font-bold">
                    <RubyText text={t("wrap.frame")} />
                    {"："}
                    <RubyText text={item.frame} />
                  </p>
                  <textarea
                    className="input w-full"
                    rows={item.id === "result" ? 2 : 1}
                    maxLength={WRAP_THREE_MAX}
                    value={texts[item.id]}
                    onChange={(e) => {
                      const v = e.target.value;
                      setTexts((prev) => ({ ...prev, [item.id]: v }));
                      if (phase === "checked") setPhase("write");
                    }}
                    data-testid={`wrap-three-input-${item.id}`}
                  />
                  {phase === "checked" && status && (
                    <p
                      className={`font-extrabold ${status === "ok" ? "text-[#1f7a4d]" : "text-[#b03a2e]"}`}
                      data-testid={`wrap-item-${item.id}`}
                      data-status={status}
                    >
                      {MARK[status]}{" "}
                      {/* 欄ごとの 直す こと（データに あれば）。無ければ ふつうの 文 */}
                      <RubyText
                        text={status !== "ok" && item.fix ? item.fix : t(STATUS_KEY[status])}
                      />
                    </p>
                  )}
                </div>
              );
            })}
            {phase === "checked" && result && (
              <p
                className={`font-extrabold ${result.polite ? "text-[#1f7a4d]" : "text-[#b03a2e]"}`}
                data-testid="wrap-polite"
                data-ok={result.polite ? "true" : "false"}
              >
                <RubyText text={t("wrap.polite")} /> {result.polite ? "○" : "✕"}{" "}
                <RubyText text={result.polite ? t("wrap.politeOk") : t("wrap.politeNg")} />
              </p>
            )}
          </div>
        )}

        {busy && (
          <p className="mt-3 font-extrabold" data-testid="wrap-checking">
            <RubyText text={t("wrap.checking")} />
          </p>
        )}

        {phase === "checked" && (
          <div ref={verdictRef} className="mt-3 flex flex-col gap-1">
            <p
              className="text-lg font-extrabold text-[#b03a2e]"
              data-testid="wrap-verdict"
              data-ok="false"
            >
              <RubyText text={mode === "one" && report.one ? report.one.miss : t("wrap.fail")} />
            </p>
            {mode === "three" && result && <SourceNote source={result.source} />}
            {report.model && fails >= TALK_STUCK_AFTER && (
              <StuckModel lines={report.model} onSkip={onDone} testid="wrap" />
            )}
          </div>
        )}

        {passed && (
          <>
            <p className="text-sm font-extrabold text-[#235d6e]">
              <RubyText text={t("wrap.sent")} />
            </p>
            <div className="mb-3 flex justify-end">
              {/* 自分が 書いた 文にも、読みが 分かる 漢字には ふりがなを 付ける（読み直す 助け） */}
              <p className="text-ink max-w-[85%] rounded-2xl rounded-br-sm border border-[#a8e2c4] bg-[#dff7ea] px-4 py-2 text-lg leading-[2.2] font-bold">
                {sent.lines.map((line, i) => (
                  <span key={i} className="block">
                    <RubyText text={line} />
                  </span>
                ))}
              </p>
            </div>
            <p className="mb-2 text-lg font-extrabold text-[#1f7a4d]">
              <span data-testid="wrap-verdict" data-ok="true">
                <RubyText text={t("wrap.pass")} />
              </span>
            </p>
            {sent.mode === "three" && result && <SourceNote source={result.source} />}
            <div className="pop mt-2 mb-3 flex gap-2" data-testid="wrap-reply">
              <Avatar who={report.who} />
              <div className="cream-box rounded-2xl rounded-bl-sm px-4 py-2 text-lg leading-[2.2] font-bold">
                {(
                  (sent.mode === "one" && report.reply.one) ||
                  spliceReply(report.reply.three, `wrap:${report.id}`, words)
                ).map((line, i) => (
                  <span key={i} className="block">
                    <GlossText text={line} />
                  </span>
                ))}
              </div>
            </div>
            {/* ヘンディさんの 聞き返しに 答える（答えなくても 先へ 進める） */}
            {asksBack && !answered && (
              <div className="mb-3 flex flex-col gap-1" data-testid="wrap-answer">
                <p className="font-extrabold">
                  ↩ <RubyText text={t("wrap.answer")} />
                </p>
                <div className="flex items-center gap-2">
                  <input
                    className="input w-full"
                    maxLength={WRAP_THREE_MAX}
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    aria-label={t("wrap.answer")}
                    data-testid="wrap-answer-input"
                  />
                  <button
                    type="button"
                    className="btn shrink-0"
                    disabled={!answer.trim()}
                    onClick={sendAnswer}
                    data-testid="wrap-answer-send"
                  >
                    <RubyText text={t("wrap.send")} />
                  </button>
                </div>
                <p className="text-cocoa text-sm font-bold">
                  <RubyText text={t("wrap.answerNote")} />
                </p>
              </div>
            )}
            {answered && (
              <>
                <div className="mb-3 flex justify-end">
                  <p className="text-ink max-w-[85%] rounded-2xl rounded-br-sm border border-[#a8e2c4] bg-[#dff7ea] px-4 py-2 text-lg leading-[2.2] font-bold">
                    <RubyText text={answered.text} />
                  </p>
                </div>
                <div
                  ref={answerRef}
                  className="pop mb-3 flex gap-2"
                  data-testid="wrap-answer-reply"
                >
                  <Avatar who={report.who} />
                  <div className="cream-box rounded-2xl rounded-bl-sm px-4 py-2 text-lg leading-[2.2] font-bold">
                    {answered.lines.map((line, i) => (
                      <span key={i} className="block">
                        <GlossText text={line} />
                      </span>
                    ))}
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>

      <footer className="flex flex-wrap items-center justify-end gap-2 border-t-2 border-[#efe2c6] bg-[#fff9ec] p-3">
        {passed ? (
          <>
            {sent.mode === "one" && (
              <button type="button" className="btn" onClick={tryThree} data-testid="wrap-try-three">
                <RubyText text={t("wrap.tryThree")} />
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary"
              onClick={onDone}
              data-testid="wrap-next"
            >
              <RubyText text={t("hud.next")} />
            </button>
          </>
        ) : (
          mode && (
            <>
              {!threeOnly && (
                <button
                  type="button"
                  className="btn"
                  onClick={reselect}
                  data-testid="wrap-reselect"
                >
                  <RubyText text={t("wrap.reselect")} />
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary"
                disabled={mode === "one" ? !canSendOne : !canSendThree}
                onClick={() => (mode === "one" ? sendOne() : void sendThree())}
                data-testid="wrap-send"
              >
                <RubyText text={t("wrap.send")} />
              </button>
            </>
          )
        )}
      </footer>
    </div>
  );
}

function SourceNote({ source }: { source: "ai" | "rule" }) {
  return (
    <p className="text-cocoa text-sm font-bold" data-testid="wrap-source" data-source={source}>
      <RubyText text={source === "ai" ? t("wrap.byAi") : t("wrap.byRule")} />
    </p>
  );
}
