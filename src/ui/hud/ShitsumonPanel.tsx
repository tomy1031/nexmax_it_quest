import { useEffect, useRef, useState } from "react";
import type { ShitsumonField, ShitsumonTask } from "@/content/schema";
import { judgeShitsumon } from "@/lib/ai/shitsumon-decision";
import { playSfx } from "@/lib/audio";
import {
  lastError,
  parseShitsumonMode,
  SHITSUMON_FIELD_MAX,
  shitsumonFixOne,
  termBefore,
  termLines,
  useShitsumon,
  type ShitsumonJudgeResult,
  type ShitsumonStatus,
  type ShitsumonStep,
  type TermLine,
} from "@/lib/shitsumon";
import { useGame, useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { GlossText } from "@/ui/GlossText";
import { Avatar } from "@/ui/hud/NMChat";
import { RubyText } from "@/ui/RubyText";
import { VerdictPill } from "@/ui/hud/GitHubParts";
import { GH_FRAME } from "@/ui/hud/github-style";

const MARK: Record<ShitsumonStatus, string> = { ok: "○", partial: "△", missing: "✕" };
const MARK_COLOR: Record<ShitsumonStatus, string> = {
  ok: "text-leaf-deep",
  partial: "text-amber-deep",
  missing: "text-coral-deep",
};
/** ○△✕ の 丸（色＋記号）。 */
const MARK_CLASS: Record<ShitsumonStatus, string> = {
  ok: "mark-ok",
  partial: "mark-partial",
  missing: "mark-ng",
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
  const { task, step } = parseShitsumonMode(mode);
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
      className={`${GH_FRAME} h-[min(96vh,720px)] w-full max-w-6xl`}
      data-testid="shitsumon"
      data-phase={phase}
    >
      <header className="panel-header py-2 sm:pr-36">
        <span aria-hidden className="text-2xl">
          💬
        </span>
        <span className="text-lg font-extrabold">
          <RubyText text={task.title} />
        </span>
        <span className="rounded-full bg-white/20 px-2.5 font-mono text-base font-bold text-white">
          {task.repo}
        </span>
        <span className="font-bold">
          <RubyText text={ask} />
        </span>
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">{children}</div>
      <footer className="border-line bg-paper-2 flex min-h-[4.5rem] items-center justify-end gap-3 border-t-2 px-4 py-1.5">
        {footer}
      </footer>
    </div>
  );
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
  return (
    <section
      className="border-line bg-cocoa-deep flex min-h-0 flex-1 flex-col border-r-2 text-white"
      data-testid="shitsumon-terminal"
    >
      <p className="bg-cocoa-btn flex items-center gap-1.5 px-3 py-1.5 text-sm font-bold text-white">
        <span className="bg-coral-btn h-3 w-3 rounded-full" />
        <span className="bg-sun h-3 w-3 rounded-full" />
        <span className="bg-leaf-btn h-3 w-3 rounded-full" />
        <span className="ml-2 font-mono">zsh — ~/work/{repo}</span>
      </p>
      <div
        ref={box}
        className="soft-scroll min-h-0 flex-1 overflow-y-auto px-3 py-2 font-mono text-[15px] leading-relaxed"
      >
        {lines.map((l, i) => (
          <div
            key={i}
            className={`flex items-start gap-2 break-words whitespace-pre-wrap ${
              l.kind === "error"
                ? "bg-coral-deep rounded-lg px-1.5 py-0.5"
                : l.kind === "ok"
                  ? "bg-leaf-deep rounded-lg px-1.5"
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
            {onCopy && l.kind === "error" && (
              <button
                type="button"
                className="btn btn-amber min-h-11 shrink-0 px-3 py-0.5 font-sans text-sm"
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
    <div className="border-cocoa-btn bg-cocoa-deep flex flex-wrap items-center gap-2 border-t px-3 py-2">
      <span className="font-mono font-bold text-white">$</span>
      {cmds.map((c, i) => (
        <button
          key={c}
          type="button"
          className={`min-h-11 rounded-xl border-2 px-3 py-1.5 font-mono text-[15px] font-bold text-white transition disabled:opacity-60 ${
            wrong?.has(i)
              ? "border-coral-btn bg-coral-deep"
              : "bg-teal-btn border-white/60 hover:brightness-110"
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
  return { lines, busy, push };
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
  const { lines, busy, push } = useTyper(termBefore(task, step));
  // "choose": コマンドを 選ぶ / "rerun": もう 一度 npm run dev を 押す / "done": 次へ
  const [phase, setPhase] = useState<"choose" | "rerun" | "done">("choose");
  const [wrong, setWrong] = useState<Set<number>>(new Set());
  const [hint, setHint] = useState<{ ok: boolean; text: string } | null>(null);
  const spec = step === "fix" ? task.fix : step === "setup" ? task.setup : null;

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

  const choose = (c: string, i: number) => {
    if (step === "run") {
      runDev(task.run.out);
      return;
    }
    const opt = spec!.options[i]!;
    push([cmdLine(c), ...termLines(opt.out)]);
    if (opt.ok) {
      setHint({ ok: true, text: t("shitsumon.cmdOk") });
      playSfx("ok");
      // 自分で 直した あとは、もう 一度 npm run dev を 押す
      setPhase("rerun");
    } else {
      setWrong((prev) => new Set(prev).add(i));
      setHint({ ok: false, text: opt.hint ?? "" });
      playSfx("ng");
    }
  };

  const cmds =
    phase === "rerun" || step === "run" ? [task.run.cmd] : spec!.options.map((o) => o.cmd);
  const ask =
    step === "run"
      ? t("shitsumon.runHint")
      : phase === "choose"
        ? spec!.ask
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
              <p className="text-lg leading-[1.9]">
                <VerdictPill ok={step === "setup"}>
                  <RubyText
                    text={step === "setup" ? t("shitsumon.ready") : t("shitsumon.error2")}
                  />
                </VerdictPill>
              </p>
            ) : (
              hint && (
                <p
                  className="text-lg leading-[1.9]"
                  data-ok={String(hint.ok)}
                  data-testid="shitsumon-verdict"
                >
                  <VerdictPill ok={hint.ok}>
                    <RubyText text={hint.ok ? t("shitsumon.cmdOk") : t("shitsumon.cmdWrong")} />
                  </VerdictPill>{" "}
                  {!hint.ok && <GlossText text={hint.text} />}
                </p>
              )
            )}
          </div>
          {phase === "done" && (
            <button
              type="button"
              className="btn btn-primary min-h-[52px] px-7 text-xl"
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
        {phase !== "done" && (
          <CommandRow
            cmds={cmds}
            disabled={busy}
            wrong={phase === "choose" ? wrong : undefined}
            onRun={(c, i) => (phase === "rerun" ? runDev(rerunOut(task, step)) : choose(c, i))}
          />
        )}
      </Terminal>
      <ChatPane task={task} upto={step} />
    </Frame>
  );
}

function rerunOut(task: ShitsumonTask, step: ShitsumonStep): readonly string[] {
  return step === "setup" ? task.setup.rerun : task.fix.rerun;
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
            className="bg-cocoa-deep mx-0.5 rounded-md px-2 py-0.5 font-mono text-base font-bold text-white"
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
          <span className="text-cocoa/70 text-sm font-bold">{time}</span>
        </p>
        {children}
      </div>
    </div>
  );
}

/** 質問の 部分を 1つの メッセージに する（エラーの 文は コードの 箱）。 */
function QuestionBody({ task, texts }: { task: ShitsumonTask; texts: Record<string, string> }) {
  return (
    <>
      {task.ask.fields.map((f) => {
        const v = (texts[f.id] ?? "").trim();
        if (!v) return null;
        const err = lastError(termBefore(task, "ask"));
        if (err && v.includes(err)) {
          const [before, after] = v.split(err);
          return (
            <div key={f.id}>
              {before?.trim() && <ChatLine text={before.trim()} />}
              <pre className="bg-cocoa-deep my-1 rounded-lg px-3 py-2 font-mono text-sm font-bold whitespace-pre-wrap text-white">
                {err}
              </pre>
              {after?.trim() && <ChatLine text={after.trim()} />}
            </div>
          );
        }
        return v.split("\n").map((l, i) => <ChatLine key={`${f.id}-${i}`} text={l} />);
      })}
    </>
  );
}

function ChatPane({
  task,
  upto,
  sent,
  replyShown,
  children,
}: {
  task: ShitsumonTask;
  /** どの step まで 進んだか（質問・返事・お礼を 出すか）。 */
  upto: ShitsumonStep;
  /** この step で 送った 文（書いて いる 間は null）。 */
  sent?: boolean;
  replyShown?: boolean;
  children?: React.ReactNode;
}) {
  const question = useShitsumon((s) => s.question);
  const thanks = useShitsumon((s) => s.thanks);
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
  }, [showQuestion, showReply, showThanks, showThanksReply, upto]);
  return (
    <section className="bg-paper flex min-h-0 flex-col" data-testid="shitsumon-chat">
      <header className="border-line bg-paper-2 flex items-center gap-2 border-b-2 px-4 py-2">
        <span className="font-extrabold">
          @ <RubyText text={hendy} />
        </span>
        <span className="bg-leaf-btn h-2.5 w-2.5 rounded-full" aria-hidden />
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
        {showQuestion && question && (
          <Msg who="me" name={nickname} time={task.ask.time} testId="shitsumon-sent">
            <QuestionBody task={task} texts={question} />
          </Msg>
        )}
        {upto === "ask" && sent && !replyShown && (
          <p className="text-cocoa mb-2 text-sm font-bold" data-testid="shitsumon-typing">
            <RubyText text={t("shitsumon.typing", { who: hendy })} />
          </p>
        )}
        {showReply && (
          <Msg who="hendy" name={hendy} time={task.ask.time} testId="shitsumon-reply">
            {task.ask.reply.map((l, i) => (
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
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const lines = termBefore(task, step);

  const check = async () => {
    setPhase("checking");
    // お礼の ときは、先輩の 返事の とおりに して 直った ことを 足して わたす（AI だけが 読む 英語）
    const context =
      step === "ask"
        ? task.ask.context
        : `${task.ask.context} Hendy then told them to run \`nvm install 20\` and \`npm run dev\` again, and the dev server started. Now the learner writes a short thank-you reply.`;
    const res = await judgeShitsumon(useSettings.getState().geminiKey, context, fields, texts);
    setResult(res);
    if (res.passed) {
      if (step === "ask") useShitsumon.setState({ question: texts });
      else useShitsumon.setState({ thanks: texts[task.thanks.id] ?? "" });
      setPhase("passed");
      playSfx("ok");
      // 先輩が「入力中…」の あと 返事を する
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
  const fixText = fix ? (fix.item.impolite ? t("shitsumon.politeFix") : fix.item.fix) : null;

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
                  <VerdictPill
                    ok={result.passed}
                    data-testid="shitsumon-verdict"
                    data-ok={String(result.passed)}
                  >
                    <RubyText text={result.passed ? t("shitsumon.pass") : t("shitsumon.fail")} />
                  </VerdictPill>{" "}
                  <span
                    className="text-cocoa text-sm font-bold"
                    data-testid="shitsumon-source"
                    data-source={result.source}
                  >
                    <RubyText text={result.source === "ai" ? t("wrap.byAi") : t("wrap.byRule")} />
                  </span>
                </p>
                {fixText && (
                  <p className="text-lg leading-[1.9] font-extrabold" data-testid="shitsumon-fix">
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
              className="btn btn-primary min-h-[52px] px-7 text-xl"
              disabled={!replyShown}
              onClick={onDone}
              data-testid="shitsumon-next"
            >
              <RubyText text={t("hud.next")} />
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary min-h-[52px] px-7 text-xl"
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
        {step === "ask" && (
          <section
            className="border-line bg-paper-2 shrink-0 border-t-2 px-3 py-2"
            data-testid="shitsumon-draft"
          >
            <p className="text-cocoa mb-1 text-base leading-[1.9] font-extrabold">
              <RubyText text={t("shitsumon.example")} />
            </p>
            <div className="flex items-start gap-2">
              <span className="bg-cocoa-btn shrink-0 rounded-full px-2 py-0.5 text-sm font-extrabold text-white">
                <RubyText text={task.ask.draft.who} />
              </span>
              <span className="bg-paper rounded-2xl rounded-tl-sm px-3 py-0.5 text-lg leading-[2] font-bold">
                <GlossText text={task.ask.draft.text} />
              </span>
              <span className="bg-teal-btn shrink-0 rounded-full px-2 py-0.5 text-sm font-extrabold text-white">
                <RubyText text={t("speaker.hendy")} />
              </span>
              <span className="bg-leaf-soft rounded-2xl rounded-tl-sm px-3 py-0.5 text-lg leading-[2] font-bold">
                <GlossText text={task.ask.draft.reply} />
              </span>
            </div>
            <p className="text-coral-deep mt-1 flex items-center gap-1.5 text-base leading-[1.9] font-extrabold">
              <span aria-hidden className="mark-ng text-sm">
                ✕
              </span>
              <span>
                <RubyText text={task.ask.draft.note} />
              </span>
            </p>
          </section>
        )}
      </div>

      <ChatPane task={task} upto={step} sent={phase === "passed"} replyShown={replyShown}>
        {phase !== "passed" && (
          <div
            className="soft-scroll border-line bg-paper max-h-[62%] shrink-0 overflow-y-auto border-t-2 px-3 py-2"
            data-testid="shitsumon-compose"
          >
            {fields.map((f) => {
              const item = shown ? result?.items[f.id] : undefined;
              const status = item?.status;
              const Input = f.multiline ? "textarea" : "input";
              return (
                <div
                  key={f.id}
                  className="border-line flex items-start gap-2 border-b border-dashed py-1"
                >
                  <span className="text-teal-deep w-[6.5rem] shrink-0 pt-1.5 text-sm font-extrabold">
                    <GlossText text={f.label} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="flex items-start gap-1">
                      <Input
                        className="input w-full !py-1"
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
                    <span className="text-cocoa text-sm leading-[1.9] font-bold">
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
                    {status && (
                      <span className={`${MARK_CLASS[status]} stamp text-base`}>
                        {MARK[status]}
                      </span>
                    )}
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
