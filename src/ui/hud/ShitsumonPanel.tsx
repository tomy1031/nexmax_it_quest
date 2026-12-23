import { useEffect, useRef, useState } from "react";
import shiryoJson from "@content/shiryo.json";
import type {
  ShiryoFile,
  ShitsumonField,
  ShitsumonSpecTask,
  ShitsumonTask,
} from "@/content/schema";
import { writeReply } from "@/lib/ai/reply-writer";
import { judgeShitsumon, judgeShitsumonFollow } from "@/lib/ai/shitsumon-decision";
import { logAnswer } from "@/lib/answers";
import { FREE_PREFIX } from "@/lib/answers-rules";
import { playSfx } from "@/lib/audio";
import { runTyped, tidyCommand } from "@/lib/shell";
import {
  freeFixOne,
  freePassed,
  freeTexts,
  lastError,
  parseShitsumonMode,
  pickFollow,
  SHITSUMON_FIELD_MAX,
  shitsumonFixOne,
  specTaskOf,
  termBefore,
  termLines,
  useShitsumon,
  type ShitsumonFollow,
  type ShitsumonItem,
  type ShitsumonJudgeResult,
  type ShitsumonStatus,
  type ShitsumonStep,
  type TermLine,
} from "@/lib/shitsumon";
import { spliceReply } from "@/lib/smart-reply";
import { useGame, useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { GlossText } from "@/ui/GlossText";
import { Avatar } from "@/ui/hud/NMChat";
import { StuckModel } from "@/ui/hud/StuckModel";
import { RubyText } from "@/ui/RubyText";

const MARK: Record<ShitsumonStatus, string> = { ok: "○", partial: "△", missing: "✕" };
const MARK_COLOR: Record<ShitsumonStatus, string> = {
  ok: "text-[#1f7a4d]",
  partial: "text-[#8a5a00]",
  missing: "text-[#b03a2e]",
};
/** ターミナルの 行が 1行ずつ 出る 間（ms）。 */
const LINE_MS = 70;

/**
 * チャットで 先輩に 質問する（台本の panel "shitsumon"、mode「id:step」。docs/design/09_チケットと朝礼.md §12）。
 * 左に ターミナル（濃い 地に 白い 字。英語の まま）、右に NMChat の ダイレクト メッセージ（ヘンディさん）。
 *   run:    npm run dev を 押す → 1つ目の エラー
 *   fix:    自分で 直す コマンドを 選ぶ（読む 確認）→ もう 一度 動かす → 2つ目の エラー
 *   ask:    質問を 5つの 部分に 分けて 自分で 書く（選択式に しない）。エラーの 文は ターミナルから 貼る
 *   setup:  ヘンディさんの 返事を 読んで コマンドを 選ぶ → npm run dev → 動いた
 *   thanks: お礼を 自分で 書く（何で 直ったかも）
 */
export function ShitsumonPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  // 仕様書の 質問（ターミナルの ない 形。相手は お客さまの 会社の 人。docs/design/19_案件の構成.md §10-1）
  const spec = specTaskOf(mode);
  if (spec) return <SpecAskStep task={spec} onDone={onDone} />;
  return <TermOrWrite mode={mode} onDone={onDone} />;
}

function TermOrWrite({ mode, onDone }: { mode: string; onDone: () => void }) {
  const { task, step } = parseShitsumonMode(mode);
  // 上級: 1つの 箱で 質問を 書き、先輩が 1つ 聞き返す（docs/design/09_チケットと朝礼.md §12-8）
  if (step === "ask" && task.ask.free) return <FreeAskStep task={task} onDone={onDone} />;
  return step === "ask" || step === "thanks" ? (
    <WriteStep task={task} step={step} onDone={onDone} />
  ) : (
    <TermStep task={task} step={step} onDone={onDone} />
  );
}

// ── 共通の 枠 ──

function Frame({
  task,
  ask,
  phase,
  children,
  footer,
}: {
  task: ShitsumonTask;
  ask: string;
  phase: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <div
      className="pop flex h-[min(96vh,var(--panel-h),720px)] w-full max-w-6xl flex-col overflow-hidden rounded-[24px] border-[3px] border-[#c9d6e3] bg-white text-[#1f2328] shadow-2xl"
      data-testid="shitsumon"
      data-phase={phase}
    >
      <header className="flex items-center gap-3 bg-[#235d6e] px-4 py-2 text-white">
        <span aria-hidden className="text-2xl">
          💬
        </span>
        <span className="text-lg font-extrabold">
          <RubyText text={task.title} />
        </span>
        <span className="font-mono text-sm font-bold text-white">{task.repo}</span>
        <span className="font-bold">
          <RubyText text={ask} />
        </span>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">{children}</div>
      <footer className="flex min-h-[4.5rem] items-center justify-end gap-3 border-t-2 border-[#d0d7de] bg-[#f6f8fa] px-4 py-1.5">
        {footer}
      </footer>
    </div>
  );
}

/** 何回 ✕でも 行き止まりに しない（3回で お手本と「つぎへ 進む」）。 */
const STUCK_AFTER = 3;

function StuckBox({ models, onSkip }: { models: string[]; onSkip: () => void }) {
  return (
    <div
      className="mb-1 flex flex-col gap-1 rounded-xl border-2 border-[#e0a25a] bg-[#fff4e0] p-2"
      data-testid="shitsumon-stuck"
    >
      <p className="text-sm font-extrabold text-[#b45a0c]">
        <RubyText text={t("shitsumon.stuck")} />
      </p>
      <div className="text-ink text-sm font-bold" data-testid="shitsumon-stuck-model">
        <RubyText text={t("talk.stuck.model")} />
        {models.map((m, i) => (
          <p key={i} className="whitespace-pre-wrap">
            <GlossText text={m} />
          </p>
        ))}
      </div>
      <div>
        <button
          type="button"
          className="btn btn-ghost !min-h-8 !py-1 text-sm"
          onClick={onSkip}
          data-testid="shitsumon-stuck-skip"
        >
          <RubyText text={t("talk.stuck.skip")} /> ▶
        </button>
      </div>
    </div>
  );
}

/** ✕の ときの 直す こと。です・ます は、どの 行かを 見せる。 */
function fixTextOf(item: ShitsumonItem): string | null {
  if (!item.impolite) return item.fix;
  const line = item.badLines?.[0]?.slice(0, 40);
  return line ? t("shitsumon.politeFixLine", { line }) : t("shitsumon.politeFix");
}

// ── ターミナル ──

function Terminal({
  lines,
  repo,
  onCopy,
  copied,
  children,
}: {
  lines: TermLine[];
  repo: string;
  /** エラーの 行の 横に「コピー」を 出す。 */
  onCopy?: (text: string) => void;
  copied?: string;
  children?: React.ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lines.length]);
  // 下に ヒントや 見本が 出て せまく なっても、いちばん 新しい 行を 見せる
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(() => (el.scrollTop = el.scrollHeight));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  // コピーは いちばん 新しい エラーだけ（前の エラーを 貼って ✕に なる のを 防ぐ）
  const lastErrorAt = lines.map((l) => l.kind).lastIndexOf("error");
  return (
    <section
      className="flex min-h-0 flex-1 flex-col border-r border-[#0d1117] bg-[#161b22] text-white"
      data-testid="shitsumon-terminal"
    >
      <p className="flex items-center gap-1.5 bg-[#0d1117] px-3 py-1.5 text-sm font-bold text-white">
        <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
        <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
        <span className="h-3 w-3 rounded-full bg-[#28c840]" />
        <span className="ml-2 font-mono">zsh — ~/work/{repo}</span>
      </p>
      <div
        ref={box}
        className="min-h-0 flex-1 overflow-y-auto px-3 py-2 font-mono text-[15px] leading-relaxed"
      >
        {lines.map((l, i) => (
          <div
            key={i}
            className={`flex items-start gap-2 break-words whitespace-pre-wrap ${
              l.kind === "error"
                ? "rounded bg-[#5c1f24] px-1.5 py-0.5"
                : l.kind === "ok"
                  ? "rounded bg-[#1f5c3a] px-1.5"
                  : ""
            }`}
            data-kind={l.kind}
          >
            {l.kind === "cmd" && <span className="shrink-0 font-bold text-white">$</span>}
            {l.kind === "error" && <span className="shrink-0 font-black">✕</span>}
            {l.kind === "ok" && <span className="shrink-0 font-black">✓</span>}
            <span className={`min-w-0 flex-1 ${l.kind === "cmd" ? "font-bold" : ""}`}>
              {l.text || " "}
            </span>
            {onCopy && l.kind === "error" && i === lastErrorAt && (
              <button
                type="button"
                className="shrink-0 rounded-md border border-white/70 bg-[#0d1117] px-2 py-0.5 font-sans text-sm font-extrabold text-white hover:bg-[#30363d]"
                onClick={() => onCopy(l.text)}
                data-testid="shitsumon-copy"
              >
                📋{" "}
                <RubyText text={copied === l.text ? t("shitsumon.copied") : t("shitsumon.copy")} />
              </button>
            )}
          </div>
        ))}
      </div>
      {children}
    </section>
  );
}

/** コマンドを 押す 列（ターミナルの 下）。 */
function CommandRow({
  cmds,
  disabled,
  onRun,
  wrong,
}: {
  cmds: string[];
  disabled: boolean;
  onRun: (cmd: string, i: number) => void;
  wrong?: Set<number>;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-[#30363d] bg-[#0d1117] px-3 py-2">
      <span className="font-mono font-bold text-white">$</span>
      {cmds.map((c, i) => (
        <button
          key={c}
          type="button"
          className={`rounded-lg border-2 px-3 py-1.5 font-mono text-[15px] font-bold text-white disabled:opacity-60 ${
            wrong?.has(i)
              ? "border-[#b03a2e] bg-[#3d1d20]"
              : "border-[#58a6ff] bg-[#1f3b5c] hover:bg-[#2a4f7a]"
          }`}
          disabled={disabled}
          onClick={() => onRun(c, i)}
          data-testid={`shitsumon-cmd-${i}`}
          data-cmd={c}
        >
          {c}
        </button>
      ))}
    </div>
  );
}

/** ヒントを 出す ボタン（1つ目 = どの コマンドか、2つ目 = 形）。 */
function TipBox({ tips, shown, onMore }: { tips: string[]; shown: number; onMore: () => void }) {
  if (tips.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-white">
      {shown < tips.length && (
        <button
          type="button"
          className="rounded-lg border border-white/60 bg-[#5a3f1c] px-3 py-1 font-extrabold text-white hover:bg-[#76542a]"
          onClick={onMore}
          data-testid="shitsumon-tip"
        >
          💡 <RubyText text={t("shitsumon.tip")} />
        </button>
      )}
      {tips.slice(0, shown).map((x, i) => (
        <span key={i} className="leading-loose" data-testid={`shitsumon-tip-${i}`}>
          <RubyText text={x} />
        </span>
      ))}
    </div>
  );
}

/** コマンドを 自分で 打つ 行（ターミナルの 下。Enter で 動かす。↑↓ で 前に 打った コマンド）。 */
function TypeRow({ disabled, onRun }: { disabled: boolean; onRun: (raw: string) => void }) {
  const [text, setText] = useState("");
  const history = useRef<string[]>([]);
  const at = useRef(0);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!disabled) box.current?.focus();
  }, [disabled]);
  const run = () => {
    if (disabled || !text.trim()) return;
    history.current.push(text);
    at.current = history.current.length;
    onRun(text);
    setText("");
  };
  const recall = (step: -1 | 1) => {
    const next = Math.min(history.current.length, Math.max(0, at.current + step));
    at.current = next;
    setText(history.current[next] ?? "");
  };
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run();
      }}
    >
      <span className="font-mono text-lg font-bold text-white">$</span>
      <input
        ref={box}
        className="min-w-0 flex-1 rounded-lg border-2 border-[#58a6ff] bg-[#161b22] px-3 py-1.5 font-mono text-lg font-bold text-white outline-none focus:border-white"
        value={text}
        maxLength={120}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
          e.preventDefault();
          recall(e.key === "ArrowUp" ? -1 : 1);
        }}
        aria-label={t("shitsumon.typeLabel")}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        lang="en"
        data-testid="shitsumon-type"
      />
      <button
        type="submit"
        className="rounded-lg border-2 border-[#58a6ff] bg-[#1f3b5c] px-3 py-1.5 font-extrabold text-white hover:bg-[#2a4f7a] disabled:opacity-60"
        disabled={disabled || !text.trim()}
        data-testid="shitsumon-type-run"
      >
        Enter ⏎
      </button>
    </form>
  );
}

/** 行を 1行ずつ 出す（ターミナルらしく）。 */
function useTyper(initial: TermLine[]) {
  const [lines, setLines] = useState<TermLine[]>(initial);
  const [busy, setBusy] = useState(false);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((x) => window.clearTimeout(x)), []);
  const push = (add: TermLine[], done?: () => void, delay = 0) => {
    setBusy(true);
    add.forEach((l, i) =>
      timers.current.push(
        window.setTimeout(() => setLines((prev) => [...prev, l]), delay + i * LINE_MS),
      ),
    );
    timers.current.push(
      window.setTimeout(
        () => {
          setBusy(false);
          done?.();
        },
        delay + add.length * LINE_MS + 150,
      ),
    );
  };
  return { lines, busy, push, clear: () => setLines([]) };
}

const cmdLine = (c: string): TermLine => ({ kind: "cmd", text: c });

function TermStep({
  task,
  step,
  onDone,
}: {
  task: ShitsumonTask;
  step: Exclude<ShitsumonStep, "ask" | "thanks">;
  onDone: () => void;
}) {
  const { lines, busy, push, clear } = useTyper(termBefore(task, step));
  // "choose": コマンドを 選ぶ / "rerun": もう 一度 npm run dev を 押す / "done": 次へ
  const [phase, setPhase] = useState<"choose" | "rerun" | "done">("choose");
  const [wrong, setWrong] = useState<Set<number>>(new Set());
  const [hint, setHint] = useState<{ ok: boolean | null; text: string } | null>(null);
  const base = step === "fix" ? task.fix : step === "setup" ? task.setup : null;
  // 上級: 正しい コマンドの あとに、もう 1回 選ぶ（起動元の 確認と、先輩と 対応した あとの 再確認）
  const [round, setRound] = useState<0 | 1>(0);
  const spec = round === 1 && base?.then ? base.then : base;
  // 自分で 打つか（上級は いつも。初級は 学生が えらぶ。docs/design/09_チケットと朝礼.md §12-9）
  const [typing, setTyping] = useState(task.shell.typing === "always");
  /** 打って 合わなかった 回数（3回で 見本と「つぎへ 進む」）と、出した ヒントの 数。正しく 打てたら 0に もどす。 */
  const [misses, setMisses] = useState(0);
  const [tipCount, setTipCount] = useState(0);

  const finish = () => {
    setPhase("done");
    if (step === "run") useShitsumon.setState({ screen: "error1" });
    if (step === "fix") useShitsumon.setState({ screen: "error2" });
    if (step === "setup") {
      useShitsumon.setState({ screen: "ready" });
      playSfx("ok");
    } else playSfx("ng");
  };

  const runDev = (out: readonly string[]) => {
    push([cmdLine(task.run.cmd), ...termLines(out)], finish);
  };

  /** 正しい コマンドの あと（shown: 見本を 見て 進んだ とき。「正解です」とは 言わない）。 */
  const accept = (text: string, shown = false) => {
    setHint({ ok: shown ? null : true, text });
    if (!shown) playSfx("ok");
    if (round === 0 && base?.then) {
      setRound(1);
      setWrong(new Set());
      return;
    }
    // 自分で 直した あとは、もう 一度 npm run dev を 動かす
    setPhase("rerun");
  };

  const choose = (c: string, i: number) => {
    if (step === "run") {
      runDev(task.run.out);
      return;
    }
    const opt = spec!.options[i]!;
    logAnswer({
      kind: "choice",
      itemId: `shitsumon:${task.id}:${step}-${round}`,
      label: spec!.ask,
      answer: c,
      result: opt.ok ? "ok" : "ng",
    });
    push([cmdLine(c), ...termLines(opt.out)]);
    if (opt.ok) accept(opt.hint ?? "");
    else {
      setWrong((prev) => new Set(prev).add(i));
      setHint({ ok: false, text: opt.hint ?? "" });
      playSfx("ng");
    }
  };

  const runPhase = phase === "rerun" || step === "run";
  const runOut = step === "run" ? task.run.out : rerunOut(task, step);
  const nextTask = () => {
    setMisses(0);
    setTipCount(0);
  };
  const type = (raw: string) => {
    const reply = runTyped(raw, task, {
      phase: runPhase ? "run" : "choose",
      spec,
      // 直す 前に もう 一度 動かしても、出る エラーは 今までと 同じ
      runOut: runPhase ? runOut : step === "setup" ? task.fix.rerun : task.run.out,
    });
    if (reply.result === "empty") return;
    // 見る だけの コマンド（pwd・ls など）は、正解・不正解の ない 入力と して 残す
    const looked = reply.result === "look";
    const item = `shitsumon:${task.id}:${step}-${runPhase ? "run" : round}-type`;
    logAnswer({
      kind: "write",
      itemId: looked ? `${FREE_PREFIX}${item}` : item,
      label: ask,
      answer: raw,
      result: reply.result === "ng" ? "ng" : "ok",
    });
    if (reply.clear) {
      clear();
      setHint(null);
      return;
    }
    if (reply.result === "ok") {
      nextTask();
      if (runPhase) {
        setHint(null);
        push([cmdLine(tidyCommand(raw)), ...termLines(reply.out)], finish);
        return;
      }
      push([cmdLine(tidyCommand(raw)), ...termLines(reply.out)]);
      accept(reply.hint);
      return;
    }
    push([cmdLine(raw.trim()), ...termLines(reply.out)]);
    setHint({ ok: reply.result === "look" ? null : false, text: reply.hint });
    if (reply.result === "ng") {
      setMisses((n) => n + 1);
      playSfx("ng");
    }
  };
  /** 3回 だめな ときの 見本の コマンド。 */
  const model = runPhase ? task.run.cmd : spec!.options.find((o) => o.ok)!.cmd;
  const skip = () => {
    nextTask();
    if (runPhase) {
      setHint(null);
      push([cmdLine(model), ...termLines(runOut)], finish);
      return;
    }
    const right = spec!.options.find((o) => o.ok)!;
    push([cmdLine(model), ...termLines(right.out)]);
    accept(right.hint ?? "", true);
  };
  const tips = (runPhase ? task.run.tips : spec?.tips) ?? [];

  const cmds =
    phase === "rerun" || step === "run" ? [task.run.cmd] : spec!.options.map((o) => o.cmd);
  const ask =
    step !== "run" && phase === "choose"
      ? typing
        ? (spec!.askTyped ?? spec!.ask)
        : spec!.ask
      : typing
        ? t(phase === "rerun" ? "shitsumon.typeAgain" : "shitsumon.typeHint")
        : t("shitsumon.runHint");

  return (
    <Frame
      task={task}
      ask={ask}
      phase={phase}
      footer={
        <>
          <div className="min-w-0 flex-1 font-extrabold" data-testid="shitsumon-hint">
            {phase === "done" ? (
              <p className={step === "setup" ? "text-[#1f7a4d]" : "text-[#b03a2e]"}>
                <RubyText text={step === "setup" ? t("shitsumon.ready") : t("shitsumon.error2")} />
              </p>
            ) : (
              hint && (
                <p data-ok={String(hint.ok)} data-testid="shitsumon-verdict">
                  {hint.ok !== null && (
                    <span className={hint.ok ? "text-[#1f7a4d]" : "text-[#b03a2e]"}>
                      <RubyText
                        text={hint.ok ? t("shitsumon.cmdOk") : t("shitsumon.cmdWrong")}
                      />{" "}
                    </span>
                  )}
                  {hint.text && <GlossText text={hint.text} />}
                </p>
              )
            )}
          </div>
          {phase === "done" && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={onDone}
              data-testid="shitsumon-next"
            >
              <RubyText text={t("hud.next")} />
            </button>
          )}
        </>
      }
    >
      <Terminal lines={lines} repo={task.repo}>
        {phase !== "done" && typing && (
          <div className="flex flex-col gap-2 border-t border-[#30363d] bg-[#0d1117] px-3 py-2">
            {misses >= STUCK_AFTER && !busy ? (
              <div className="text-ink">
                <StuckModel code lines={[model]} onSkip={skip} testid="shitsumon-type" />
              </div>
            ) : (
              <TipBox tips={tips} shown={tipCount} onMore={() => setTipCount((n) => n + 1)} />
            )}
            <TypeRow disabled={busy} onRun={type} />
          </div>
        )}
        {phase !== "done" && !typing && (
          <CommandRow
            cmds={cmds}
            disabled={busy}
            wrong={phase === "choose" ? wrong : undefined}
            onRun={(c, i) => (phase === "rerun" ? runDev(rerunOut(task, step)) : choose(c, i))}
          />
        )}
        {phase !== "done" && task.shell.typing === "optional" && (
          <div className="bg-[#0d1117] px-3 pb-2">
            <button
              type="button"
              className="rounded-lg border border-white/60 bg-[#30363d] px-3 py-1 text-sm font-extrabold text-white hover:bg-[#444c56]"
              onClick={() => setTyping((v) => !v)}
              disabled={busy}
              data-testid="shitsumon-type-toggle"
            >
              {typing ? "👆" : "⌨️"}{" "}
              <RubyText text={t(typing ? "shitsumon.typeOff" : "shitsumon.typeOn")} />
            </button>
          </div>
        )}
      </Terminal>
      <ChatPane task={task} upto={step} />
    </Frame>
  );
}

function rerunOut(task: ShitsumonTask, step: ShitsumonStep): readonly string[] {
  return step === "setup" ? task.setup.rerun : task.fix.rerun;
}

/** お礼を AI で 見る ときの 場面の 説明（先輩の 返事の とおりに して 直った こと。AI だけが 読む 英語）。 */
function thanksContext(task: ShitsumonTask): string {
  if (!task.setup.then)
    return `${task.ask.context} Hendy then told them to run \`nvm install 20\` and \`npm run dev\` again, and the dev server started. Now the learner writes a short thank-you reply.`;
  const cmds = [task.setup.options, task.setup.then.options]
    .map((opts) => opts.find((o) => o.ok)?.cmd)
    .filter(Boolean)
    .map((c) => `\`${c}\``)
    .join(" and ");
  return `${task.ask.context} They verified the earlier API belonged to them and closed it with Hendy. They used these commands to check the process and the freed port: ${cmds} and \`${task.run.cmd}\` again, and the server started. Now the learner writes a short thank-you reply.`;
}

// ── チャット（NMChat の ダイレクト メッセージ） ──

/** `…` を コードに して 出す。 */
function ChatLine({ text }: { text: string }) {
  const parts = text.split("`");
  return (
    <p className="text-lg leading-[2.05] break-words">
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <code
            key={i}
            className="mx-0.5 rounded-md bg-[#1f2328] px-2 py-0.5 font-mono text-base font-bold text-white"
          >
            {p}
          </code>
        ) : (
          p && <GlossText key={i} text={p} />
        ),
      )}
    </p>
  );
}

function Msg({
  who,
  name,
  time,
  children,
  testId,
}: {
  who: string;
  name: string;
  time: string;
  children: React.ReactNode;
  testId?: string;
}) {
  return (
    <div className="mb-3 flex gap-3" data-testid={testId}>
      <Avatar who={who} />
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-2">
          <span className="font-extrabold">
            <RubyText text={name} />
          </span>
          <span className="text-cocoa/70 text-xs font-bold">{time}</span>
        </p>
        {children}
      </div>
    </div>
  );
}

/** 質問の 部分を 1つの メッセージに する（エラーの 文は コードの 箱）。 */
function QuestionBody({ task, texts }: { task: ShitsumonTask; texts: Record<string, string> }) {
  // 上級は 1つの 箱（free）に 全部 書いて ある
  const ids = task.ask.free ? ["free"] : task.ask.fields.map((f) => f.id);
  const lines = (v: string, key: string) =>
    v
      .split("\n")
      .filter((l) => l.trim())
      .map((l, i) => <ChatLine key={`${key}-${i}`} text={l.trim()} />);
  return (
    <>
      {ids.map((id) => {
        const v = (texts[id] ?? "").trim();
        if (!v) return null;
        const err = lastError(termBefore(task, "ask"));
        if (err && v.includes(err)) {
          const [before, after] = v.split(err);
          return (
            <div key={id}>
              {before?.trim() && lines(before, `${id}-b`)}
              <pre className="my-1 rounded-lg bg-[#1f2328] px-3 py-2 font-mono text-sm font-bold whitespace-pre-wrap text-white">
                {err}
              </pre>
              {after?.trim() && lines(after, `${id}-a`)}
            </div>
          );
        }
        return lines(v, id);
      })}
    </>
  );
}

function ChatPane({
  task,
  upto,
  sent,
  replyShown,
  followShown,
  back,
  children,
}: {
  task: ShitsumonTask;
  /** どの step まで 進んだか（質問・返事・お礼を 出すか）。 */
  upto: ShitsumonStep;
  /** この step で 送った 文（書いて いる 間は null）。 */
  sent?: boolean;
  replyShown?: boolean;
  /** 上級: 先輩の 聞き返しを 出したか（質問の step の 間だけ 使う）。 */
  followShown?: boolean;
  /** 足りない 情報が ある とき、先輩が 1つ 聞く 文（まだ 送り直して いない 間だけ）。 */
  back?: readonly string[] | null;
  children?: React.ReactNode;
}) {
  const question = useShitsumon((s) => s.question);
  const follow = useShitsumon((s) => s.follow);
  const written = useShitsumon((s) => s.reply);
  const thanks = useShitsumon((s) => s.thanks);
  const reply = spliceReply(
    task.ask.reply,
    `shitsumon:${task.id}:ask`,
    written?.id === task.id ? written.lines : null,
  );
  const adv = Boolean(task.ask.free);
  const showFollow = adv && follow !== null && (upto !== "ask" || Boolean(followShown));
  const typingAsk = adv
    ? Boolean(sent) && (!followShown || (Boolean(follow?.answer) && !replyShown))
    : Boolean(sent) && !replyShown;
  const nickname = useGame((s) => s.profile.nickname || s.profile.name) || t("ticket.you");
  const hendy = t("speaker.hendy");
  const box = useRef<HTMLDivElement>(null);
  const showQuestion = (upto === "ask" && sent) || upto === "setup" || upto === "thanks";
  const showReply = (upto === "ask" && replyShown) || upto === "setup" || upto === "thanks";
  const showThanks = upto === "thanks" && sent;
  const showThanksReply = upto === "thanks" && replyShown;
  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [
    showQuestion,
    showReply,
    showThanks,
    showThanksReply,
    upto,
    showFollow,
    follow?.answer,
    back,
  ]);
  return (
    <section className="flex min-h-0 flex-col bg-[#fffdf7]" data-testid="shitsumon-chat">
      <header className="flex items-center gap-2 border-b-2 border-[#efe2c6] bg-[#fff9ec] px-4 py-2">
        <span className="font-extrabold">
          @ <RubyText text={hendy} />
        </span>
        <span className="h-2.5 w-2.5 rounded-full bg-[#1f9b6c]" aria-hidden />
        <span className="text-cocoa text-sm font-bold">
          <RubyText text={t("shitsumon.online")} />
        </span>
        <span className="text-cocoa ml-auto text-sm font-bold">
          NMChat · <RubyText text={t("shitsumon.dm")} />
        </span>
      </header>
      <div ref={box} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-3">
        <Msg who="hendy" name={hendy} time="09:30">
          {task.intro.map((l, i) => (
            <ChatLine key={i} text={l} />
          ))}
        </Msg>
        {back && back.length > 0 && (
          <Msg who="hendy" name={hendy} time={task.ask.time} testId="shitsumon-back">
            {back.map((l, i) => (
              <ChatLine key={i} text={l} />
            ))}
          </Msg>
        )}
        {showQuestion && question && (
          <Msg who="me" name={nickname} time={task.ask.time} testId="shitsumon-sent">
            <QuestionBody task={task} texts={question} />
          </Msg>
        )}
        {showFollow && follow && (
          <Msg who="hendy" name={hendy} time={task.ask.time} testId="shitsumon-follow">
            <ChatLine text={follow.ask} />
          </Msg>
        )}
        {showFollow && follow?.answer && (
          <Msg who="me" name={nickname} time={task.ask.time} testId="shitsumon-follow-answer">
            {follow.answer.split("\n").map((l, i) => (
              <ChatLine key={i} text={l} />
            ))}
          </Msg>
        )}
        {upto === "ask" && typingAsk && (
          <p className="text-cocoa mb-2 text-sm font-bold" data-testid="shitsumon-typing">
            <RubyText text={t("shitsumon.typing", { who: hendy })} />
          </p>
        )}
        {showReply && (
          <Msg who="hendy" name={hendy} time={task.ask.time} testId="shitsumon-reply">
            {reply.map((l, i) => (
              <ChatLine key={i} text={l} />
            ))}
          </Msg>
        )}
        {showThanks && thanks && (
          <Msg who="me" name={nickname} time="10:58" testId="shitsumon-thanks-sent">
            {thanks.split("\n").map((l, i) => (
              <ChatLine key={i} text={l} />
            ))}
          </Msg>
        )}
        {upto === "thanks" && sent && !replyShown && (
          <p className="text-cocoa mb-2 text-sm font-bold">
            <RubyText text={t("shitsumon.typing", { who: hendy })} />
          </p>
        )}
        {showThanksReply && (
          <Msg who="hendy" name={hendy} time="10:59" testId="shitsumon-thanks-reply">
            {task.thanks.reply.map((l, i) => (
              <ChatLine key={i} text={l} />
            ))}
          </Msg>
        )}
      </div>
      {children}
    </section>
  );
}

// ── 書く（質問・お礼） ──

/** 先輩が 返事を 書く 間（ミリ秒）。 */
const TYPING_MS = 1100;

/** 画面が 閉じたか（返事を 待って いる 間に 閉じた とき、何も しない）。 */
function useAlive() {
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  return alive;
}

/** 合格した 質問に 合わせた 先輩の 返事を 書いて、つぎの 画面でも 使えるように 残す（§14）。 */
async function writeAskReply(task: ShitsumonTask, texts: Record<string, string>) {
  const res = await writeReply(useSettings.getState().geminiKey, `shitsumon:${task.id}:ask`, {
    texts,
  });
  useShitsumon.setState({ reply: { id: task.id, lines: res.lines } });
}

/** 聞き返す 欄（大事な 順。声を かける・お願いは 直す ことの 文だけ）。 */
const ASK_BACK_FIELDS = ["error", "tameshita", "shitai"] as const;

/** 足りない 情報（エラーの 文・試した こと など）を、先輩が 1つ 聞く（§14）。合格・不合格は 変えない。 */
function useAskBack(task: ShitsumonTask) {
  const [back, setBack] = useState<string[] | null>(null);
  const turn = useRef(0);
  const alive = useAlive();
  const clearBack = () => {
    turn.current += 1;
    setBack(null);
  };
  const askBack = async (res: ShitsumonJudgeResult, texts: Record<string, string>) => {
    // ていねいさだけの ✕は 聞き返さない（直す ことの 文で 分かる）
    const miss = ASK_BACK_FIELDS.find((id) => {
      const item = res.items[id];
      return item?.status === "missing" && !item.impolite;
    });
    if (!miss) return;
    const mine = turn.current;
    const written = await writeReply(
      useSettings.getState().geminiKey,
      `shitsumon:${task.id}:back`,
      {
        texts,
        miss,
      },
    );
    if (alive.current && turn.current === mine) setBack(written.lines);
  };
  return { back, askBack, clearBack };
}

type WritePhase = "write" | "checking" | "checked" | "passed";

function WriteStep({
  task,
  step,
  onDone,
}: {
  task: ShitsumonTask;
  step: "ask" | "thanks";
  onDone: () => void;
}) {
  const fields: ShitsumonField[] = step === "ask" ? task.ask.fields : [task.thanks];
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.id, ""])),
  );
  const [phase, setPhase] = useState<WritePhase>("write");
  const [result, setResult] = useState<ShitsumonJudgeResult | null>(null);
  const [replyShown, setReplyShown] = useState(false);
  const [copied, setCopied] = useState("");
  const [fails, setFails] = useState(0);
  const timer = useRef<number | undefined>(undefined);
  const alive = useAlive();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const lines = termBefore(task, step);
  const { back, askBack, clearBack } = useAskBack(task);

  /** 3回 ✕の ときの お手本（欄ごと）。エラーの 欄は、貼る エラーを 足す。 */
  const modelTexts = (): Record<string, string> =>
    Object.fromEntries(
      fields.map((f) => [
        f.id,
        f.id === "error" && !f.model
          ? `${t("shitsumon.errorModelLead")}\n${lastError(lines)}`
          : (f.model ?? ""),
      ]),
    );
  const skip = () => {
    const m = modelTexts();
    if (step === "ask") useShitsumon.setState({ question: m, reply: null });
    else useShitsumon.setState({ thanks: m[task.thanks.id] ?? "" });
    onDone();
  };

  const check = async () => {
    setPhase("checking");
    clearBack();
    // お礼の ときは、先輩の 返事の とおりに して 直った ことを 足して わたす（AI だけが 読む 英語）
    const context = step === "ask" ? task.ask.context : thanksContext(task);
    const res = await judgeShitsumon(useSettings.getState().geminiKey, context, fields, texts);
    setResult(res);
    // 先生の 画面へ: 欄ごとに 1行
    for (const f of fields) {
      const st = res.items[f.id]?.status;
      logAnswer({
        kind: "write",
        itemId: `shitsumon:${task.id}:${step}-${f.id}`,
        label: f.label,
        answer: texts[f.id] ?? "",
        result: st === "ok" ? "ok" : st === "partial" ? "part" : "ng",
        ...(res.source === "ai" ? { judge: "ai" as const } : {}),
      });
    }
    if (res.passed) {
      if (step === "ask") useShitsumon.setState({ question: texts, reply: null });
      else useShitsumon.setState({ thanks: texts[task.thanks.id] ?? "" });
      setPhase("passed");
      playSfx("ok");
      // 先輩が「入力中…」の あと、質問に 合わせて 返事を する
      const from = Date.now();
      if (step === "ask") await writeAskReply(task, texts);
      if (!alive.current) return;
      timer.current = window.setTimeout(
        () => setReplyShown(true),
        Math.max(0, TYPING_MS - (Date.now() - from)),
      );
    } else {
      setPhase("checked");
      setFails((n) => n + 1);
      playSfx("ng");
      if (step === "ask") void askBack(res, texts);
    }
  };

  const edit = (id: string, v: string) => {
    setTexts((prev) => ({ ...prev, [id]: v }));
    if (phase === "checked") setPhase("write");
  };

  const copy = (text: string) => {
    setCopied(text);
    void navigator.clipboard?.writeText(text).catch(() => undefined);
  };
  const paste = (id: string) => {
    if (!copied) return;
    setTexts((prev) => {
      const cur = prev[id] ?? "";
      return { ...prev, [id]: cur ? `${cur.replace(/\s+$/, "")}\n${copied}` : copied };
    });
    if (phase === "checked") setPhase("write");
  };

  const busy = phase === "checking";
  const shown = phase === "checked" || phase === "passed";
  const canCheck = !busy && Object.values(texts).some((v) => v.trim().length > 0);
  const fix = phase === "checked" && result ? shitsumonFixOne(result, fields) : null;
  const fixText = fix ? fixTextOf(fix.item) : null;

  return (
    <Frame
      task={task}
      ask={step === "ask" ? t("shitsumon.compose") : t("shitsumon.composeThanks")}
      phase={phase}
      footer={
        <>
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
                    data-testid="shitsumon-verdict"
                    data-ok={String(result.passed)}
                  >
                    <RubyText text={result.passed ? t("shitsumon.pass") : t("shitsumon.fail")} />
                  </span>{" "}
                  <span
                    className="text-sm font-bold text-[#57606a]"
                    data-testid="shitsumon-source"
                    data-source={result.source}
                  >
                    <RubyText text={result.source === "ai" ? t("wrap.byAi") : t("wrap.byRule")} />
                  </span>
                </p>
                {fixText && (
                  <p className="font-extrabold" data-testid="shitsumon-fix">
                    <RubyText text={t("mail.fixLabel")} />
                    {"："}
                    <GlossText text={fixText} />
                  </p>
                )}
              </div>
            )}
          </div>
          {phase === "passed" ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={!replyShown}
              onClick={onDone}
              data-testid="shitsumon-next"
            >
              <RubyText text={t("hud.next")} />
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              disabled={!canCheck}
              onClick={() => void check()}
              data-testid="shitsumon-send"
            >
              <span aria-hidden>📨</span> <RubyText text={t("shitsumon.send")} />
            </button>
          )}
        </>
      }
    >
      <div className="flex min-h-0 flex-col">
        <Terminal
          lines={lines}
          repo={task.repo}
          onCopy={step === "ask" && phase !== "passed" ? copy : undefined}
          copied={copied}
        />
        {/* よく ない 質問の 例（架空の 山田さん。名前の ある 社員には させない） */}
        {step === "ask" && task.ask.draft && (
          <section
            className="shrink-0 border-t-2 border-[#d0d7de] bg-[#f6f8fa] px-3 py-2"
            data-testid="shitsumon-draft"
          >
            <p className="mb-1 text-sm font-extrabold text-[#57606a]">
              <RubyText text={t("shitsumon.example")} />
            </p>
            <div className="flex items-start gap-2">
              <span className="shrink-0 rounded-full bg-[#6e7781] px-2 py-0.5 text-xs font-extrabold text-white">
                <RubyText text={task.ask.draft.who} />
              </span>
              <span className="rounded-2xl rounded-tl-sm bg-white px-3 py-0.5 text-lg leading-[2] font-bold">
                <GlossText text={task.ask.draft.text} />
              </span>
              <span className="shrink-0 rounded-full bg-[#235d6e] px-2 py-0.5 text-xs font-extrabold text-white">
                <RubyText text={t("speaker.hendy")} />
              </span>
              <span className="rounded-2xl rounded-tl-sm bg-[#e6f2ec] px-3 py-0.5 text-lg leading-[2] font-bold">
                <GlossText text={task.ask.draft.reply} />
              </span>
            </div>
            <p className="text-sm font-extrabold text-[#b03a2e]">
              <RubyText text={task.ask.draft.note} />
            </p>
          </section>
        )}
      </div>

      <ChatPane
        task={task}
        upto={step}
        sent={phase === "passed"}
        replyShown={replyShown}
        back={back}
      >
        {phase !== "passed" && (
          <div
            className="max-h-[62%] shrink-0 overflow-y-auto border-t-2 border-[#efe2c6] bg-white px-3 py-2"
            data-testid="shitsumon-compose"
          >
            {fails >= STUCK_AFTER && (
              <StuckBox
                models={fields.map((f) => modelTexts()[f.id]!).filter((m) => m)}
                onSkip={skip}
              />
            )}
            {fields.map((f) => {
              const item = shown ? result?.items[f.id] : undefined;
              const status = item?.status;
              const Input = f.multiline ? "textarea" : "input";
              return (
                <div
                  key={f.id}
                  className="flex items-start gap-2 border-b border-dashed border-[#e6d4b3] py-1"
                >
                  <span className="w-[6.5rem] shrink-0 pt-1.5 text-sm font-extrabold text-[#235d6e]">
                    <GlossText text={f.label} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex items-start gap-1">
                      <Input
                        className="input w-full !bg-white !py-1"
                        maxLength={SHITSUMON_FIELD_MAX}
                        rows={f.multiline ? 2 : undefined}
                        value={texts[f.id] ?? ""}
                        onChange={(e) => edit(f.id, e.target.value)}
                        data-testid={`shitsumon-input-${f.id}`}
                      />
                      {step === "ask" && f.multiline && (
                        <button
                          type="button"
                          className="btn btn-sub shrink-0 !px-2 !py-1 text-sm"
                          disabled={!copied}
                          onClick={() => paste(f.id)}
                          data-testid={`shitsumon-paste-${f.id}`}
                        >
                          📋 <RubyText text={t("shitsumon.paste")} />
                        </button>
                      )}
                    </span>
                    <span className="text-sm leading-[1.9] font-bold text-[#57606a]">
                      <RubyText text={t("mail.frame")} />
                      {"："}
                      <RubyText text={f.frame} />
                    </span>
                  </span>
                  <span
                    className={`w-8 shrink-0 pt-1 text-center font-extrabold ${status ? MARK_COLOR[status] : ""}`}
                    data-testid={`shitsumon-item-${f.id}`}
                    data-status={status ?? ""}
                  >
                    {status && <span className="text-2xl">{MARK[status]}</span>}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </ChatPane>
    </Frame>
  );
}

// ── 上級: 1つの 箱で 質問を 書く → 先輩が 聞き返す → 答える（docs/design/09_チケットと朝礼.md §12-8） ──

/**
 * write:    質問 全体を 1つの 箱に 書く（5つの 部分の 欄は 出さない）
 * sent:     送った。先輩が 入力中
 * follow:   先輩の 聞き返しに 答えを 書く
 * done:     答えを 送った。先輩の 返事（直し方）が 来る
 */
type FreePhase = "write" | "checking" | "sent" | "follow" | "done";

function FreeAskStep({ task, onDone }: { task: ShitsumonTask; onDone: () => void }) {
  const free = task.ask.free!;
  const fields = task.ask.fields;
  const [text, setText] = useState("");
  const [answer, setAnswer] = useState("");
  const [phase, setPhase] = useState<FreePhase>("write");
  const [verdict, setVerdict] = useState<{
    ok: boolean;
    fix: string | null;
    source: "ai" | "rule";
  } | null>(null);
  const [followShown, setFollowShown] = useState(false);
  const [replyShown, setReplyShown] = useState(false);
  const [copied, setCopied] = useState("");
  const [fails, setFails] = useState(0);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((x) => window.clearTimeout(x)), []);
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  const lines = termBefore(task, "ask");
  const follow = useShitsumon((s) => s.follow);
  const followItem = useRef<ShitsumonFollow | null>(null);
  const alive = useAlive();
  const { back, askBack, clearBack } = useAskBack(task);

  const sendQuestion = async () => {
    setPhase("checking");
    clearBack();
    const res = await judgeShitsumon(
      useSettings.getState().geminiKey,
      task.ask.context,
      fields,
      freeTexts(text, fields),
    );
    logAnswer({
      kind: "write",
      itemId: `shitsumon:${task.id}:free`,
      label: t("shitsumonAdv.compose"),
      answer: text,
      result: freePassed(res, free) ? "ok" : "ng",
      ...(res.source === "ai" ? { judge: "ai" as const } : {}),
    });
    if (!freePassed(res, free)) {
      const fix = freeFixOne(res, fields, free);
      setVerdict({
        ok: false,
        fix: fix ? fixTextOf(fix.item) : null,
        source: res.source,
      });
      setPhase("write");
      setFails((n) => n + 1);
      playSfx("ng");
      void askBack(res, { free: text });
      return;
    }
    // いちばん 弱い 部分を 先輩が 聞き返す
    const f = pickFollow(res, text, free);
    followItem.current = f;
    useShitsumon.setState({
      question: { free: text },
      follow: { ask: f.ask, answer: null },
      reply: null,
    });
    setVerdict({ ok: true, fix: null, source: res.source });
    setPhase("sent");
    playSfx("ok");
    later(() => {
      setFollowShown(true);
      setPhase("follow");
      setVerdict(null);
    }, 1100);
  };

  const sendAnswer = async () => {
    const f = followItem.current;
    if (!f) return;
    setPhase("checking");
    const res = await judgeShitsumonFollow(
      useSettings.getState().geminiKey,
      task.ask.context,
      f,
      text,
      answer,
    );
    logAnswer({
      kind: "write",
      itemId: `shitsumon:${task.id}:follow`,
      label: f.ask,
      answer,
      result: res.status === "ok" ? "ok" : res.status === "partial" ? "part" : "ng",
      ...(res.source === "ai" ? { judge: "ai" as const } : {}),
    });
    if (res.status !== "ok") {
      setVerdict({
        ok: false,
        fix: fixTextOf(res),
        source: res.source,
      });
      setPhase("follow");
      playSfx("ng");
      return;
    }
    useShitsumon.setState({ follow: { ask: f.ask, answer } });
    setVerdict({ ok: true, fix: null, source: res.source });
    setPhase("done");
    playSfx("ok");
    const from = Date.now();
    await writeAskReply(task, { question: text, follow: answer });
    if (!alive.current) return;
    later(() => setReplyShown(true), Math.max(0, TYPING_MS - (Date.now() - from)));
  };

  /** 3回 ✕の ときの お手本（エラーの 文は、貼る エラーを 足す）。 */
  const modelText = (free.model ?? "%error%").replace(
    "%error%",
    `${t("shitsumon.errorModelLead")}\n${lastError(lines)}`,
  );
  const skip = () => {
    useShitsumon.setState({ question: { free: modelText }, follow: null, reply: null });
    onDone();
  };

  const copy = (v: string) => {
    setCopied(v);
    void navigator.clipboard?.writeText(v).catch(() => undefined);
  };
  const paste = () => {
    if (!copied) return;
    setText((cur) => (cur ? `${cur.replace(/\s+$/, "")}\n${copied}\n` : `${copied}\n`));
    if (verdict && !verdict.ok) setVerdict(null);
  };

  const busy = phase === "checking";
  const writingQ = phase === "write" || (busy && !followShown);
  const writingA = phase === "follow" || (busy && followShown);
  const value = writingQ ? text : answer;
  const setValue = (v: string) => {
    if (writingQ) setText(v);
    else setAnswer(v);
    if (verdict && !verdict.ok) setVerdict(null);
  };

  return (
    <Frame
      task={task}
      ask={
        writingA || phase === "done" ? t("shitsumonAdv.answerFollow") : t("shitsumonAdv.compose")
      }
      phase={phase}
      footer={
        <>
          <div className="min-w-0 flex-1">
            {busy && (
              <p className="font-extrabold">
                <RubyText text={t("mail.checking")} />
              </p>
            )}
            {verdict && !busy && (
              <div className="flex flex-col">
                <p className="font-extrabold">
                  <span
                    className={`text-lg ${verdict.ok ? "text-[#1f7a4d]" : "text-[#b03a2e]"}`}
                    data-testid="shitsumon-verdict"
                    data-ok={String(verdict.ok)}
                  >
                    <RubyText text={verdict.ok ? t("shitsumon.pass") : t("shitsumon.fail")} />
                  </span>{" "}
                  <span
                    className="text-sm font-bold text-[#57606a]"
                    data-testid="shitsumon-source"
                    data-source={verdict.source}
                  >
                    <RubyText text={verdict.source === "ai" ? t("wrap.byAi") : t("wrap.byRule")} />
                  </span>
                </p>
                {verdict.fix && (
                  <p className="font-extrabold" data-testid="shitsumon-fix">
                    <RubyText text={t("mail.fixLabel")} />
                    {"："}
                    <GlossText text={verdict.fix} />
                  </p>
                )}
              </div>
            )}
          </div>
          {phase === "done" || phase === "sent" ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={!replyShown}
              onClick={onDone}
              data-testid="shitsumon-next"
            >
              <RubyText text={t("hud.next")} />
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy || !value.trim()}
              onClick={() => void (writingQ ? sendQuestion() : sendAnswer())}
              data-testid="shitsumon-send"
            >
              <span aria-hidden>📨</span> <RubyText text={t("shitsumon.send")} />
            </button>
          )}
        </>
      }
    >
      <div className="flex min-h-0 flex-col">
        <Terminal
          lines={lines}
          repo={task.repo}
          onCopy={writingQ ? copy : undefined}
          copied={copied}
        />
      </div>

      <ChatPane
        task={task}
        upto="ask"
        sent={phase !== "write" && !(busy && !followShown)}
        replyShown={replyShown}
        followShown={followShown}
        back={back}
      >
        {(writingQ || writingA) && (
          <div
            className="shrink-0 border-t-2 border-[#efe2c6] bg-white px-3 py-2"
            data-testid="shitsumon-compose"
            data-target={writingQ ? "question" : "follow"}
          >
            {writingQ && fails >= STUCK_AFTER && <StuckBox models={[modelText]} onSkip={skip} />}
            {writingA && follow && (
              <p className="mb-1 text-sm font-extrabold text-[#235d6e]">
                ↩ <GlossText text={follow.ask} />
              </p>
            )}
            <span className="flex items-start gap-1">
              <textarea
                className="input w-full !bg-white !py-1"
                maxLength={writingQ ? 600 : SHITSUMON_FIELD_MAX}
                rows={writingQ ? 6 : 2}
                value={value}
                disabled={busy}
                onChange={(e) => setValue(e.target.value)}
                data-testid={writingQ ? "shitsumon-input-free" : "shitsumon-input-follow"}
              />
              {writingQ && (
                <button
                  type="button"
                  className="btn btn-sub shrink-0 !px-2 !py-1 text-sm"
                  disabled={!copied}
                  onClick={paste}
                  data-testid="shitsumon-paste-free"
                >
                  📋 <RubyText text={t("shitsumon.paste")} />
                </button>
              )}
            </span>
            {writingQ && (
              <p className="text-sm leading-[1.9] font-bold text-[#57606a]">
                <RubyText text={t("shitsumonAdv.pasteNote")} />
              </p>
            )}
          </div>
        )}
      </ChatPane>
    </Frame>
  );
}

// ── 仕様書の 質問（ターミナルの ない 形。docs/design/19_案件の構成.md §10-1） ──

const SHIRYO = shiryoJson as ShiryoFile;

/**
 * 左に 仕様書の 本文と 見つけた こと（テストの 新しい 行）、右に 相手（木村さん）との ダイレクト メッセージ。
 * 質問は 欄に 分けて 自分で 書く（選択式に しない）。判定は ターミナルの 課題の 質問と 同じ（欄ごとに ○△✕ と 直す こと 1つ）。
 */
function SpecAskStep({ task, onDone }: { task: ShitsumonSpecTask; onDone: () => void }) {
  const fields = task.fields;
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.id, ""])),
  );
  const [phase, setPhase] = useState<WritePhase>("write");
  const [result, setResult] = useState<ShitsumonJudgeResult | null>(null);
  const [replyShown, setReplyShown] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const nickname = useGame((s) => s.profile.nickname || s.profile.name) || t("ticket.you");
  const to = t(`speaker.${task.to}` as Parameters<typeof t>[0]);
  const section = SHIRYO.sections.find((x) => x.no === task.spec);
  const tocRow = SHIRYO.toc.find((r) => r.no === task.spec);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [phase, replyShown]);

  const check = async () => {
    setPhase("checking");
    const res = await judgeShitsumon(useSettings.getState().geminiKey, task.context, fields, texts);
    setResult(res);
    for (const f of fields) {
      const st = res.items[f.id]?.status;
      logAnswer({
        kind: "write",
        itemId: `shitsumon:${task.id}:ask-${f.id}`,
        label: f.label,
        answer: texts[f.id] ?? "",
        result: st === "ok" ? "ok" : st === "partial" ? "part" : "ng",
        ...(res.source === "ai" ? { judge: "ai" as const } : {}),
      });
    }
    if (res.passed) {
      setPhase("passed");
      playSfx("ok");
      timer.current = window.setTimeout(() => setReplyShown(true), 1100);
    } else {
      setPhase("checked");
      playSfx("ng");
    }
  };
  const edit = (id: string, v: string) => {
    setTexts((prev) => ({ ...prev, [id]: v }));
    if (phase === "checked") setPhase("write");
  };

  const busy = phase === "checking";
  const shown = phase === "checked" || phase === "passed";
  const canCheck = !busy && Object.values(texts).some((v) => v.trim().length > 0);
  const fix = phase === "checked" && result ? shitsumonFixOne(result, fields) : null;
  const fixText = fix ? fixTextOf(fix.item) : null;

  return (
    <div
      className="pop flex h-[min(96vh,720px)] w-full max-w-6xl flex-col overflow-hidden rounded-[24px] border-[3px] border-[#c9d6e3] bg-white text-[#1f2328] shadow-2xl"
      data-testid="shitsumon"
      data-phase={phase}
      data-spec="1"
    >
      <header className="flex items-center gap-3 bg-[#235d6e] px-4 py-2 text-white sm:pr-36">
        <span aria-hidden className="text-2xl">
          💬
        </span>
        <span className="text-lg font-extrabold">
          <RubyText text={task.title} />
        </span>
        <span className="font-bold">
          <RubyText text={t("shitsumon.compose")} />
        </span>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* 左: 仕様書の 本文・見つけた こと・よく ない 例 */}
        <div className="flex min-h-0 flex-col overflow-y-auto border-r-2 border-[#d0d7de] bg-[#f6f8fa]">
          <section className="m-3 flex flex-col gap-1 rounded-2xl border-2 border-[#d0d7de] bg-white p-3">
            <p className="text-sm font-extrabold text-[#57606a]">
              📄 <RubyText text={t("shitsumon.specLabel")} />
            </p>
            <p className="text-xl font-extrabold">
              <span className="mr-2 font-mono text-[#0969da]">{task.spec}</span>
              {tocRow && <RubyText text={tocRow.title} />}
            </p>
            <ul className="flex list-disc flex-col gap-0.5 pl-6">
              {section?.lines.map((l) => (
                <li key={l} className="text-lg leading-[2.05] font-bold">
                  <RubyText text={l} />
                </li>
              ))}
            </ul>
          </section>
          <section
            className="mx-3 mb-3 rounded-2xl border-2 border-[#d4a72c] bg-[#fff8c5] p-3"
            data-testid="shitsumon-found"
          >
            <p className="text-lg leading-[2.05] font-extrabold">
              🏷️ <RubyText text={task.found} />
            </p>
          </section>
          <section
            className="mt-auto shrink-0 border-t-2 border-[#d0d7de] bg-[#f6f8fa] px-3 py-2"
            data-testid="shitsumon-draft"
          >
            <p className="mb-1 text-sm font-extrabold text-[#57606a]">
              <RubyText text={t("shitsumon.example")} />
            </p>
            <div className="flex flex-wrap items-start gap-2">
              <span className="shrink-0 rounded-full bg-[#6e7781] px-2 py-0.5 text-xs font-extrabold text-white">
                <RubyText text={task.draft.who} />
              </span>
              <span className="rounded-2xl rounded-tl-sm bg-white px-3 py-0.5 text-lg leading-[2] font-bold">
                <GlossText text={task.draft.text} />
              </span>
              <span className="shrink-0 rounded-full bg-[#235d6e] px-2 py-0.5 text-xs font-extrabold text-white">
                <RubyText text={to} />
              </span>
              <span className="rounded-2xl rounded-tl-sm bg-[#e6f2ec] px-3 py-0.5 text-lg leading-[2] font-bold">
                <GlossText text={task.draft.reply} />
              </span>
            </div>
            <p className="text-sm font-extrabold text-[#b03a2e]">
              <RubyText text={task.draft.note} />
            </p>
          </section>
        </div>

        {/* 右: 相手との ダイレクト メッセージ */}
        <section className="flex min-h-0 flex-col bg-[#fffdf7]" data-testid="shitsumon-chat">
          <header className="flex items-center gap-2 border-b-2 border-[#efe2c6] bg-[#fff9ec] px-4 py-2">
            <span className="font-extrabold">
              @ <RubyText text={to} />
            </span>
            <span className="h-2.5 w-2.5 rounded-full bg-[#1f9b6c]" aria-hidden />
            <span className="text-cocoa text-sm font-bold">
              <RubyText text={t("shitsumon.online")} />
            </span>
            <span className="text-cocoa ml-auto text-sm font-bold">
              NMChat · <RubyText text={t("shitsumon.dm")} />
            </span>
          </header>
          <div
            ref={box}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-3"
          >
            <Msg who={task.to} name={to} time="09:30">
              {task.intro.map((l, i) => (
                <ChatLine key={i} text={l} />
              ))}
            </Msg>
            {phase === "passed" && (
              <Msg who="me" name={nickname} time={task.time} testId="shitsumon-sent">
                {fields.map((f) =>
                  (texts[f.id] ?? "").trim() ? (
                    <ChatLine key={f.id} text={(texts[f.id] ?? "").trim()} />
                  ) : null,
                )}
              </Msg>
            )}
            {phase === "passed" && !replyShown && (
              <p className="text-cocoa mb-2 text-sm font-bold" data-testid="shitsumon-typing">
                <RubyText text={t("shitsumon.typing", { who: to })} />
              </p>
            )}
            {replyShown && (
              <Msg who={task.to} name={to} time={task.time} testId="shitsumon-reply">
                {task.reply.map((l, i) => (
                  <ChatLine key={i} text={l} />
                ))}
              </Msg>
            )}
          </div>
          {phase !== "passed" && (
            <div
              className="max-h-[62%] shrink-0 overflow-y-auto border-t-2 border-[#efe2c6] bg-white px-3 py-2"
              data-testid="shitsumon-compose"
            >
              {fields.map((f) => {
                const status = shown ? result?.items[f.id]?.status : undefined;
                return (
                  <div
                    key={f.id}
                    className="flex items-start gap-2 border-b border-dashed border-[#e6d4b3] py-1"
                  >
                    <span className="w-[6.5rem] shrink-0 pt-1.5 text-sm font-extrabold text-[#235d6e]">
                      <GlossText text={f.label} />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <input
                        className="input w-full !bg-white !py-1"
                        maxLength={SHITSUMON_FIELD_MAX}
                        value={texts[f.id] ?? ""}
                        onChange={(e) => edit(f.id, e.target.value)}
                        data-testid={`shitsumon-input-${f.id}`}
                      />
                      <span className="text-sm leading-[1.9] font-bold text-[#57606a]">
                        <RubyText text={t("mail.frame")} />
                        {"："}
                        <RubyText text={f.frame} />
                      </span>
                    </span>
                    <span
                      className={`w-8 shrink-0 pt-1 text-center font-extrabold ${status ? MARK_COLOR[status] : ""}`}
                      data-testid={`shitsumon-item-${f.id}`}
                      data-status={status ?? ""}
                    >
                      {status && <span className="text-2xl">{MARK[status]}</span>}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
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
                  data-testid="shitsumon-verdict"
                  data-ok={String(result.passed)}
                >
                  <RubyText text={result.passed ? t("shitsumon.pass") : t("shitsumon.fail")} />
                </span>{" "}
                <span
                  className="text-sm font-bold text-[#57606a]"
                  data-testid="shitsumon-source"
                  data-source={result.source}
                >
                  <RubyText text={result.source === "ai" ? t("wrap.byAi") : t("wrap.byRule")} />
                </span>
              </p>
              {fixText && (
                <p className="font-extrabold" data-testid="shitsumon-fix">
                  <RubyText text={t("mail.fixLabel")} />
                  {"："}
                  <GlossText text={fixText} />
                </p>
              )}
            </div>
          )}
        </div>
        {phase === "passed" ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled={!replyShown}
            onClick={onDone}
            data-testid="shitsumon-next"
          >
            <RubyText text={t("hud.next")} />
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary"
            disabled={!canCheck}
            onClick={() => void check()}
            data-testid="shitsumon-send"
          >
            <span aria-hidden>📨</span> <RubyText text={t("shitsumon.send")} />
          </button>
        )}
      </footer>
    </div>
  );
}
