import { useEffect, useMemo, useRef, useState } from "react";
import reportsJson from "@content/reports.json";
import type { WrapReportData } from "@/content/schema";
import { judgeWrapReport } from "@/lib/ai/decisions";
import { playSfx } from "@/lib/audio";
import { useGame, useSettings } from "@/lib/store";
import { t } from "@/lib/t";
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

  // 不合格の 文が 見える 所まで スクロールする
  const verdictRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (phase === "checked") verdictRef.current?.scrollIntoView({ block: "nearest" });
  }, [phase]);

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
    if (ok) pass("one", [oneText.trim()]);
    else {
      setPhase("checked");
      playSfx("ng");
    }
  };

  const sendThree = async () => {
    setPhase("checking");
    const res = await judgeWrapReport(useSettings.getState().geminiKey, report, texts);
    setResult(res);
    if (res.passed)
      pass(
        "three",
        WRAP_ITEM_IDS.map((id) => texts[id].trim()),
      );
    else {
      setPhase("checked");
      playSfx("ng");
    }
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
      className="glass-light pop text-ink flex h-[min(86vh,720px)] w-full max-w-2xl flex-col overflow-hidden rounded-[28px]"
      data-testid="wrap-report"
    >
      <header className="bg-teal-btn border-teal-deep flex items-center gap-3 border-b-2 px-5 py-3 text-white">
        <Avatar who={report.who} />
        <span className="flex flex-col">
          <span className="text-lg font-extrabold">
            <RubyText text={t("speaker.hendy")} />
          </span>
          <span className="text-base font-bold">
            <RubyText text={report.title} />
          </span>
        </span>
      </header>

      <div className="soft-scroll flex-1 overflow-y-auto px-5 py-4">
        <div className="cream-box mb-3 rounded-[20px] p-4">
          <p className="text-xl leading-[1.9] font-extrabold">
            <GlossText text={report.ask} />
          </p>
          {report.note && (
            <p className="text-cocoa text-base leading-[1.9] font-bold">
              <GlossText text={report.note} />
            </p>
          )}
        </div>

        {memo && (
          <div className="bg-amber-soft border-line-2 mb-4 rounded-[20px] border-2 border-dashed p-4">
            <p className="pill pill-amber mb-1.5 text-sm">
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
          <div className="flex flex-col gap-3">
            <p className="text-lg font-extrabold">
              <RubyText text={t("wrap.chooseTitle")} />
            </p>
            <button
              type="button"
              className="btn btn-primary min-h-[88px] flex-col !items-start gap-0.5 rounded-[20px] px-6 text-left"
              onClick={() => choose("one")}
              data-testid="wrap-choose-one"
            >
              <span className="text-xl font-extrabold">
                <RubyText text={t("wrap.one")} />
              </span>
              <span className="text-base font-bold">
                <RubyText text={t("wrap.oneSub")} />
              </span>
            </button>
            <button
              type="button"
              className="btn btn-teal min-h-[88px] flex-col !items-start gap-0.5 rounded-[20px] px-6 text-left"
              onClick={() => choose("three")}
              data-testid="wrap-choose-three"
            >
              <span className="text-xl font-extrabold">
                <RubyText text={t("wrap.three")} />
              </span>
              <span className="text-base font-bold">
                <RubyText text={t("wrap.threeSub")} />
              </span>
            </button>
          </div>
        )}

        {mode === "one" && report.one && !passed && (
          <div className="flex flex-col gap-2">
            <p className="text-lg leading-[1.9] font-bold">
              <GlossText text={report.one.help} />
            </p>
            <p className="text-cocoa text-base font-bold">
              <RubyText text={t("wrap.frame")} />
              {"："}
              <RubyText text={report.one.frame} />
            </p>
            <textarea
              className={`input min-h-24 w-full text-lg ${phase === "checked" ? "!border-coral-btn" : ""}`}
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
          <div className="flex flex-col gap-4">
            {report.three.map((item, n) => {
              const status = result?.items[item.id];
              const ng = phase === "checked" && status && status !== "ok";
              return (
                <div key={item.id} className="flex gap-3">
                  <span
                    aria-hidden
                    className="bg-teal-btn mt-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-full text-base font-extrabold text-white"
                  >
                    {n + 1}
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <p className="text-lg font-extrabold">
                      <RubyText text={item.label} />
                    </p>
                    <p className="text-base leading-[1.9] font-bold">
                      <GlossText text={item.help} />
                    </p>
                    <p className="text-cocoa text-base font-bold">
                      <RubyText text={t("wrap.frame")} />
                      {"："}
                      <RubyText text={item.frame} />
                    </p>
                    <textarea
                      className={`input w-full text-lg ${item.id === "result" ? "min-h-24" : "min-h-[52px]"} ${ng ? "!border-coral-btn" : ""}`}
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
                        className={`fade-in flex items-start gap-2 text-base leading-[1.9] font-extrabold ${status === "ok" ? "text-leaf-deep" : "text-coral-deep"}`}
                        data-testid={`wrap-item-${item.id}`}
                        data-status={status}
                      >
                        <span
                          className={`mt-1 grid h-6 w-6 shrink-0 place-items-center rounded-full text-sm text-white ${status === "ok" ? "bg-leaf-btn" : status === "partial" ? "bg-amber-btn" : "bg-coral-btn"}`}
                        >
                          {MARK[status]}
                        </span>{" "}
                        {/* 欄ごとの 直す こと（データに あれば）。無ければ ふつうの 文 */}
                        <RubyText
                          text={status !== "ok" && item.fix ? item.fix : t(STATUS_KEY[status])}
                        />
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
            {phase === "checked" && result && (
              <p
                className={`fade-in cream-box flex flex-wrap items-center gap-2 rounded-2xl px-3 py-2 text-base leading-[1.9] font-extrabold ${result.polite ? "text-leaf-deep" : "text-coral-deep"}`}
                data-testid="wrap-polite"
                data-ok={result.polite ? "true" : "false"}
              >
                <RubyText text={t("wrap.polite")} />{" "}
                <span
                  className={`grid h-6 w-6 place-items-center rounded-full text-sm text-white ${result.polite ? "bg-leaf-btn" : "bg-coral-btn"}`}
                >
                  {result.polite ? "○" : "✕"}
                </span>{" "}
                <RubyText text={result.polite ? t("wrap.politeOk") : t("wrap.politeNg")} />
              </p>
            )}
          </div>
        )}

        {busy && (
          <p className="text-cocoa mt-3 text-lg font-extrabold" data-testid="wrap-checking">
            <RubyText text={t("wrap.checking")} />
          </p>
        )}

        {phase === "checked" && (
          <div ref={verdictRef} className="fade-in mt-4 flex flex-col gap-1">
            <p className="flex items-start gap-2">
              <span className="pill pill-amber mt-1 shrink-0 text-sm">
                <RubyText text={t("incident.notYet")} />
              </span>
              <span
                className="text-coral-deep text-lg leading-[1.9] font-extrabold"
                data-testid="wrap-verdict"
                data-ok="false"
              >
                <RubyText text={mode === "one" && report.one ? report.one.miss : t("wrap.fail")} />
              </span>
            </p>
            {mode === "three" && result && <SourceNote source={result.source} />}
          </div>
        )}

        {passed && (
          <>
            <div className="mb-1 flex items-center justify-end gap-2">
              <span className="text-cocoa text-sm font-extrabold">
                <RubyText text={t("wrap.sent")} />
              </span>
              <span className="pill pill-leaf stamp text-sm">
                <span aria-hidden>✓</span>
                <RubyText text={t("mail.sent")} />
              </span>
            </div>
            <div className="mb-3 flex justify-end">
              {/* 自分が 書いた 文にも、読みが 分かる 漢字には ふりがなを 付ける（読み直す 助け） */}
              <p className="bg-leaf-soft text-ink border-leaf-btn/30 max-w-[85%] rounded-2xl rounded-br-sm border-2 px-4 py-2 text-lg leading-[2.2] font-bold">
                {sent.lines.map((line, i) => (
                  <span key={i} className="block">
                    <RubyText text={line} />
                  </span>
                ))}
              </p>
            </div>
            <p className="mb-2 flex items-center gap-2">
              <span className="pill pill-leaf stamp text-sm">
                <RubyText text={t("panel.pass")} />
              </span>
              <span
                className="text-leaf-deep text-lg font-extrabold"
                data-testid="wrap-verdict"
                data-ok="true"
              >
                <RubyText text={t("wrap.pass")} />
              </span>
            </p>
            {sent.mode === "three" && result && <SourceNote source={result.source} />}
            <div className="pop mt-2 mb-3 flex gap-2" data-testid="wrap-reply">
              <Avatar who={report.who} />
              <div className="cream-box rounded-2xl rounded-bl-sm px-4 py-2 text-lg leading-[2.2] font-bold">
                {((sent.mode === "one" && report.reply.one) || report.reply.three).map(
                  (line, i) => (
                    <span key={i} className="block">
                      <RubyText text={line} />
                    </span>
                  ),
                )}
              </div>
            </div>
          </>
        )}
      </div>

      <footer className="bg-paper-2 border-line flex flex-wrap items-center justify-end gap-3 border-t-2 px-5 py-3">
        {passed ? (
          <>
            {sent.mode === "one" && (
              <button
                type="button"
                className="btn btn-sub min-h-[52px]"
                onClick={tryThree}
                data-testid="wrap-try-three"
              >
                <RubyText text={t("wrap.tryThree")} />
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary min-h-[52px] px-7 text-lg"
              onClick={onDone}
              data-testid="wrap-next"
            >
              <RubyText text={t("hud.next")} /> <span className="next-nudge">▶</span>
            </button>
          </>
        ) : (
          mode && (
            <>
              {!threeOnly && (
                <button
                  type="button"
                  className="btn btn-sub min-h-[52px]"
                  onClick={reselect}
                  data-testid="wrap-reselect"
                >
                  <RubyText text={t("wrap.reselect")} />
                </button>
              )}
              <button
                type="button"
                className="btn btn-primary min-h-[52px] px-7 text-lg"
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
