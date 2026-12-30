import { useEffect, useRef, useState } from "react";
import type { AiAnswerLine, AiTask } from "@/content/schema";
import { aiTaskOf, judgeAiFix, secretIds, wrongLines } from "@/lib/ai-shigoto";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { TALK_STUCK_AFTER } from "@/lib/talk-feedback";
import { BtnIcon } from "@/ui/BtnIcon";
import { EmojiPic } from "@/ui/EmojiPic";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { PanelHead } from "@/ui/hud/panel-parts";
import { StuckModel } from "@/ui/hud/StuckModel";
import { TellWrite } from "@/ui/hud/TsutaeruPanel";
import { RubyText } from "@/ui/RubyText";

type Step = "hide" | "ask" | "check";
const WAIT_MS = 1100;

/**
 * 会社の AIと 働く（台本の panel "ai"、mode は content/ai-shigoto.json の id。docs/design/31_AIと働く.md）。
 * 1. hide: AIに 渡す 文から、お客さまの 情報を 押して 消す（ある 仕事だけ）。
 * 2. ask: 何を して ほしいか・守って ほしい ことを 自分で 書く（選ぶ 形に しない）。
 * 3. check: AIの 答えを 元の 物と くらべて、まちがいの 行を 押し、自分で 直す。
 * 直した わけを 話すのは、次の panel "tsutaeru"。
 */
export function AiShigotoPanel({ id, onDone }: { id: string; onDone: () => void }) {
  const task = aiTaskOf(id);
  const [step, setStep] = useState<Step>(task?.hide ? "hide" : "ask");
  if (!task) return null;
  const steps: Step[] = [
    ...(task.hide ? (["hide"] as const) : []),
    "ask",
    ...(task.answer.kurabe ? (["check"] as const) : []),
  ];
  return (
    <div
      className="pop text-ink laptop flex max-h-[min(96vh,var(--panel-h))] w-full max-w-6xl flex-col overflow-hidden"
      data-testid="ai"
      data-mode={id}
      data-step={step}
    >
      <PanelHead icon="🤖" title={task.title}>
        <ol className="ml-auto flex gap-1.5">
          {steps.map((s, i) => (
            <li
              key={s}
              aria-current={s === step ? "step" : undefined}
              className={`rounded-full px-3 pt-2 pb-0.5 text-sm leading-snug font-extrabold ${s === step ? "bg-[#a8620c] text-white" : "bg-black/20 text-white"}`}
            >
              {i + 1}. <RubyText text={t(`ai.step.${s}`)} />
            </li>
          ))}
        </ol>
      </PanelHead>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-5">
        {step === "hide" && <Hide task={task} onDone={() => setStep("ask")} />}
        {step === "ask" && (
          <Ask task={task} onDone={() => (task.answer.kurabe ? setStep("check") : onDone())} />
        )}
        {step === "check" && <Kurabe task={task} onDone={onDone} />}
      </div>
    </div>
  );
}

function Lead({ text }: { text: string }) {
  return (
    <p className="lead-band -mx-4 -mt-3 mb-3 px-5 pt-3.5 pb-1.5 text-lg leading-snug font-extrabold">
      <GlossText text={text} />
    </p>
  );
}

function Note({ ok, text }: { ok: boolean; text: string }) {
  return (
    <p
      className={`pop text-lg leading-relaxed ${ok ? "say-ok" : "say-ng"}`}
      role="status"
      data-testid="ai-note"
      data-ok={ok ? "1" : "0"}
    >
      {ok ? "✓ " : "✕ "}
      <GlossText text={text} />
    </p>
  );
}

function Next({ onClick }: { onClick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  // 書く 欄と 答えが 長い ときも、次に 押す 所が 画面の 中に 見える ように する
  useEffect(() => {
    ref.current?.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <button
      ref={ref}
      type="button"
      className="btn btn-primary pop min-h-14 scroll-mb-5 self-end px-8 text-xl"
      onClick={onClick}
      data-testid="ai-next"
    >
      <RubyText text={t("ai.next")} /> <BtnIcon name="next" end />
    </button>
  );
}

// ── 1. お客さまの 情報を 消す ──

function Hide({ task, onDone }: { task: AiTask; onDone: () => void }) {
  const H = task.hide!;
  const all = secretIds(task);
  const [gone, setGone] = useState<string[]>([]);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const done = gone.length === all.length;
  const press = (p: (typeof H.lines)[number][number]) => {
    if (!p.id || done || gone.includes(p.id)) return;
    const ok = Boolean(p.secret);
    logAnswer({
      kind: "choice",
      itemId: `ai:${task.id}:hide:${p.id}`,
      label: H.ask,
      answer: p.text,
      result: ok ? "ok" : "ng",
    });
    playSfx(ok ? "ok" : "ng");
    if (ok) setGone((g) => [...g, p.id!]);
    setNote({ ok, text: p.why ?? "" });
  };
  return (
    <div className="flex flex-col gap-3">
      <Lead text={H.ask} />
      <div className="paper-card flex flex-col gap-1 px-6 pt-4 pb-3 text-xl font-bold">
        {H.lines.map((line, i) => (
          <p key={i} className="flex flex-wrap items-center gap-2 leading-[2.1]">
            {line.map((p, k) =>
              !p.id ? (
                <GlossText key={k} text={p.text} />
              ) : gone.includes(p.id) ? (
                <span
                  key={k}
                  className="rounded-lg bg-[#33454f] px-3 text-white"
                  data-testid={`ai-hide-${p.id}`}
                  data-gone="1"
                >
                  <RubyText text={p.mask ?? t("ai.hidden")} />
                </span>
              ) : (
                <button
                  key={k}
                  type="button"
                  disabled={done}
                  className="rounded-lg border-2 border-dashed border-[#1d7a86] bg-white px-3 pt-1.5 leading-[2.1] transition enabled:hover:bg-[#d6eef7]"
                  onClick={() => press(p)}
                  data-testid={`ai-hide-${p.id}`}
                >
                  <RubyText text={p.text} />
                </button>
              ),
            )}
          </p>
        ))}
      </div>
      <GlossChips texts={H.lines.flat().map((p) => (p.id ? p.text : null))} />
      <div className="flex min-h-16 flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1 basis-56">
          {done ? <Note ok text={H.ok} /> : note && <Note ok={note.ok} text={note.text} />}
        </div>
        {done ? (
          <Next onClick={onDone} />
        ) : (
          <p className="text-lg font-extrabold" data-testid="ai-hide-left">
            <RubyText text={t("ai.left", { n: String(all.length - gone.length) })} />
          </p>
        )}
      </div>
    </div>
  );
}

// ── 2. 頼む ──

function AiSay({ lines }: { lines: readonly string[] }) {
  return (
    <div className="pop flex items-start gap-3" data-testid="ai-say">
      <span aria-hidden className="text-4xl">
        <EmojiPic ch="🤖" />
      </span>
      <div className="min-w-0 flex-1 rounded-[1.4rem] rounded-tl-sm bg-white px-4 pt-2.5 pb-1 shadow-[var(--lift-s)]">
        <p className="text-sm font-extrabold text-[#17697a]">
          <RubyText text={t("ai.ai")} />
        </p>
        {lines.map((l) => (
          <p key={l} className="text-lg leading-[2] font-bold">
            <GlossText text={l} />
          </p>
        ))}
      </div>
    </div>
  );
}

function Ask({ task, onDone }: { task: AiTask; onDone: () => void }) {
  const [phase, setPhase] = useState<"write" | "wait" | "said">("write");
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const sent = () => {
    playSfx("ok");
    setPhase("wait");
    timer.current = window.setTimeout(() => setPhase("said"), WAIT_MS);
  };
  return (
    <div className="flex flex-col gap-3">
      <Lead text={task.ask.lead} />
      {task.ask.memo && (
        <ol className="flex flex-wrap gap-3" data-testid="ai-memo">
          {task.ask.memo.map((m) => (
            <li key={m} className="sticky-note px-5 pt-3.5 pb-1.5 text-lg font-bold">
              <GlossText text={m} />
            </li>
          ))}
        </ol>
      )}
      <TellWrite
        id={task.id}
        itemId={`ai:${task.id}:ask`}
        heading={t("ai.step.ask")}
        title={task.title}
        context={task.ask.context}
        fields={task.ask.fields}
        autoNote={false}
        model={task.ask.model}
        done={phase !== "write"}
        onPass={sent}
      />
      {phase === "wait" && (
        <p className="animate-pulse text-lg font-extrabold" data-testid="ai-wait">
          <EmojiPic ch="🤖" /> <RubyText text={t("ai.wait")} />
        </p>
      )}
      {phase === "said" && (
        <>
          <AiSay lines={task.answer.say} />
          <Next onClick={onDone} />
        </>
      )}
    </div>
  );
}

// ── 3. まちがいを 見つけて 直す ──

function Kurabe({ task, onDone }: { task: AiTask; onDone: () => void }) {
  const K = task.answer.kurabe!;
  const code = K.kind === "code";
  const wrong = wrongLines(task);
  /** 直した 行の 番号 → 直した 文。 */
  const [fixed, setFixed] = useState<Record<number, string>>({});
  const [open, setOpen] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [fails, setFails] = useState(0);
  const [done, setDone] = useState(false);
  const left = wrong.filter((n) => !(n in fixed));
  const line = K.lines.find((l) => l.no === open);

  const log = (what: string, answer: string, ok: boolean) =>
    logAnswer({
      kind: what === "fix" ? "write" : "choice",
      itemId: `ai:${task.id}:${what}`,
      label: K.lead,
      answer,
      result: ok ? "ok" : "ng",
    });
  const miss = (text: string) => {
    playSfx("ng");
    setNote({ ok: false, text });
    setFails((n) => n + 1);
  };
  const pick = (l: AiAnswerLine) => {
    if (done || l.no in fixed) return;
    log("find", `${l.no}: ${l.text.trim()}`, Boolean(l.wrong));
    if (!l.wrong) {
      setOpen(null);
      miss(K.right);
      return;
    }
    playSfx("click");
    setNote(null);
    setFails(0);
    setDraft(l.text);
    setOpen(l.no);
  };
  const settle = (l: AiAnswerLine, text: string) => {
    setFixed((f) => ({ ...f, [l.no]: text }));
    setOpen(null);
    setFails(0);
    setNote({ ok: true, text: l.wrong!.ok });
  };
  const fix = () => {
    if (!line?.wrong) return;
    const ok = judgeAiFix(line, draft);
    log("fix", draft.trim() || "—", ok);
    if (!ok) return miss(line.wrong.miss);
    playSfx("ok");
    settle(line, draft);
  };
  const finish = () => {
    log("all", String(wrong.length - left.length), left.length === 0);
    if (left.length > 0) return miss(K.rest);
    playSfx("ok");
    setOpen(null);
    setNote({ ok: true, text: K.done });
    setDone(true);
  };
  /** 見つからない ときは、まちがいの 行を 1つ 開く。直せない ときは 見本で 直す。 */
  const skip = () => {
    if (line?.wrong) return settle(line, line.wrong.model);
    const next = K.lines.find((l) => l.no === left[0]);
    if (!next) return;
    setNote(null);
    setFails(0);
    setDraft(next.text);
    setOpen(next.no);
  };
  const editRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open !== null) editRef.current?.scrollIntoView({ block: "nearest" });
  }, [open, note, fails]);
  const stuck = K.lines.find((l) => l.no === left[0]);
  const font = code
    ? "font-mono whitespace-pre-wrap [overflow-wrap:anywhere] text-base leading-7 sm:whitespace-pre sm:text-lg"
    : "text-lg leading-[2.2] pt-1.5";

  return (
    <div className="flex flex-col gap-3">
      <Lead text={K.lead} />
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <section className="paper-card min-w-0 overflow-hidden" data-hint-target="ai-source">
          <h3 className="bg-[#f7ebd0] px-4 pt-2.5 pb-1 text-base font-extrabold">
            <GlossText text={K.source.title} />
          </h3>
          <div className="overflow-x-auto px-4 pt-2 pb-2 font-bold" data-testid="ai-source">
            {K.source.lines.map((l, i) => (
              <p key={i} className={font}>
                {code ? l : <GlossText text={l} />}
              </p>
            ))}
          </div>
        </section>
        <section className="paper-card min-w-0 overflow-hidden">
          <h3 className="bg-[#d6eef7] px-4 pt-2.5 pb-1 text-base font-extrabold">
            <EmojiPic ch="🤖" /> <RubyText text={t("ai.answer")} />
          </h3>
          <div className="overflow-x-auto py-1" data-testid="ai-lines">
            {K.lines.map((l) => {
              const isFixed = l.no in fixed;
              const text = isFixed ? fixed[l.no]! : l.text;
              const gone = isFixed && !text.trim();
              return (
                <button
                  key={l.no}
                  type="button"
                  disabled={done || isFixed}
                  onClick={() => pick(l)}
                  className={`flex w-full items-center gap-2 px-3 text-left font-bold transition ${code ? "min-w-0 sm:min-w-max" : "min-w-0"} ${isFixed ? "bg-[#cdeedb]" : open === l.no ? "bg-[#ffeeb8]" : l.sign === "+" ? "bg-[#e9f7ee] enabled:hover:bg-[#d6eef7]" : "enabled:hover:bg-[#d6eef7]"}`}
                  data-testid={`ai-line-${l.no}`}
                  data-fixed={isFixed ? "1" : "0"}
                >
                  <span className="w-6 shrink-0 text-right text-base text-[#6b5a4a]">{l.no}</span>
                  {code && <span className="w-4 shrink-0 text-[#1a7f37]">{l.sign ?? ""}</span>}
                  <span className={`${font} ${gone ? "line-through opacity-60" : ""}`}>
                    {code ? text : <RubyText text={gone ? l.text : text} />}
                  </span>
                  {isFixed && (
                    <span className="ml-auto shrink-0 text-[#14523a]">
                      ✓<span className="sr-only">{t("ai.fixed")}</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      </div>
      {!code && <GlossChips texts={K.lines.map((l) => l.text)} />}
      {line?.wrong && (
        <div
          ref={editRef}
          className="cream-box rounded-[1.4rem] px-4 pt-3 pb-3"
          data-testid="ai-edit"
        >
          <div className="flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-1 basis-56 pt-2 text-lg leading-snug font-extrabold">
              <GlossText text={line.wrong.ask} />
            </p>
            <HintLadder ladder={K.ladder} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <textarea
              rows={2}
              lang={code ? "en" : "ja"}
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="off"
              value={draft}
              maxLength={80}
              onChange={(e) => {
                setDraft(e.target.value.replace(/\n/g, ""));
                setNote(null);
              }}
              onKeyDown={(e) => {
                if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                e.preventDefault();
                fix();
              }}
              className={`input min-h-13 min-w-0 flex-1 basis-64 resize-none !bg-white text-lg ${code ? "font-mono" : ""}`}
              aria-label={t("ai.edit")}
              data-testid="ai-edit-input"
            />
            <button
              type="button"
              className="btn btn-primary min-h-13 px-7 text-lg"
              onClick={fix}
              data-testid="ai-edit-fix"
            >
              <BtnIcon name="wrench" />
              <RubyText text={t("ai.fix")} />
            </button>
          </div>
          {note && (
            <div className="pt-2">
              <Note ok={note.ok} text={note.text} />
            </div>
          )}
        </div>
      )}
      {!done && fails >= TALK_STUCK_AFTER && stuck?.wrong && (
        <StuckModel
          code={code}
          lines={[line?.wrong ? line.wrong.model || t("ai.hidden") : `${stuck.no}. ${stuck.text}`]}
          onSkip={skip}
          testid="ai"
        />
      )}
      {!line && (
        <div className="flex min-h-14 flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1 basis-56">
            {note && <Note ok={note.ok} text={note.text} />}
          </div>
          {done ? (
            <Next onClick={onDone} />
          ) : (
            <>
              <HintLadder ladder={K.ladder} />
              <button
                type="button"
                className="btn btn-sub min-h-14 px-6 text-lg"
                onClick={finish}
                data-testid="ai-all"
              >
                <BtnIcon name="good" />
                <RubyText text={t("ai.all")} />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
