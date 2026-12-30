import { useEffect, useRef, useState } from "react";
import type { CodeCase, CodeParam, CodeTask, MakeTask } from "@/content/schema";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { judgeCode, readValue, runCode, sameValue, type CodeVerdict } from "@/lib/code-run";
import { codeMode, isMake, startOf, useMyCode } from "@/lib/code-shigoto";
import { t } from "@/lib/t";
import { TALK_STUCK_AFTER } from "@/lib/talk-feedback";
import { BtnIcon } from "@/ui/BtnIcon";
import { EmojiPic } from "@/ui/EmojiPic";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { JibunWrite, WorkLead } from "@/ui/hud/JibunWrite";
import { PanelHead } from "@/ui/hud/panel-parts";
import { StuckModel } from "@/ui/hud/StuckModel";
import { RubyText } from "@/ui/RubyText";

/**
 * チケットを 1人で 進める 画面（台本の panel "code"、mode は「<id>:kiku|tsukuru|dasu」。docs/design/32_1人で進める仕事.md）。
 * kiku: チケットに 足りない 所を 自分で 見つけて 聞く。tsukuru: コードと テストを 自分で 書いて、動かして 確かめる。
 * dasu: した ことと 確かめた ことを 書いて 出す。文の 型は 出さない（はじめての チケットで 練習した あと）。
 */
export function CodePanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  const m = codeMode(mode);
  if (!m) return null;
  const { task, step } = m;
  const write = step === "tsukuru" ? undefined : task[step];
  return (
    <div
      className="pop text-ink laptop flex max-h-[min(96vh,var(--panel-h))] w-full max-w-6xl flex-col overflow-hidden"
      data-testid="code"
      data-mode={task.id}
      data-step={step}
    >
      <PanelHead icon="🎫" title={task.title}>
        <span className="ml-auto rounded-full bg-black/20 px-3 pt-2 pb-0.5 text-base font-extrabold text-white">
          #{task.no}
        </span>
      </PanelHead>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-5">
        <WorkLead text={write?.lead ?? task.tsukuru?.lead ?? ""} />
        <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
          <Ticket task={task} notes={step !== "kiku"} code={step === "dasu"} />
          {write ? (
            <JibunWrite
              id={`code:${task.id}:${step}`}
              title={task.title}
              write={write}
              onDone={onDone}
            />
          ) : (
            isMake(task) && <Tsukuru task={task} onDone={onDone} />
          )}
        </div>
      </div>
    </div>
  );
}

/** チケットの 文と、聞いて 分かった こと（出す 時は、自分の コードも）。 */
function Ticket({ task, notes, code }: { task: CodeTask; notes: boolean; code: boolean }) {
  const mine = useMyCode((s) => s.done[task.id]);
  return (
    <section
      className="paper-card min-w-0 px-5 pt-4 pb-3 lg:sticky lg:top-0"
      data-hint-target="code-ticket"
    >
      {task.body.map((l) => (
        <p key={l} className="text-lg leading-[2.1] font-bold">
          <GlossText text={l} />
        </p>
      ))}
      {task.code && (
        <pre
          className="mt-2 overflow-x-auto rounded-2xl bg-[#1b2a31] px-4 py-3 font-mono text-base leading-7 font-bold text-white"
          data-testid="code-others"
        >
          {task.code.map((l, i) => `${i + 1}  ${l}`).join("\n")}
        </pre>
      )}
      {notes && task.notes && (
        <ul className="mt-2 rounded-2xl bg-[#ffeeb8] px-4 pt-2 pb-1" data-testid="code-notes">
          {task.notes.map((l) => (
            <li key={l} className="text-lg leading-[2.1] font-bold">
              <EmojiPic ch="📌" /> <GlossText text={l} />
            </li>
          ))}
        </ul>
      )}
      {code && mine && (
        <>
          <pre className="mt-2 overflow-x-auto rounded-2xl bg-[#1b2a31] px-4 py-3 font-mono text-base leading-6 font-bold text-white">
            {mine.code}
          </pre>
          <ul className="mt-2 font-mono text-base leading-7 font-bold" data-testid="code-mine">
            {mine.cases.map((c, i) => (
              <li key={i}>
                ✓ {task.tsukuru?.fn}({c.args.join(", ")}) → {String(c.want)}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

interface Row {
  args: string[];
  want: string;
}
const rowsOf = (cases: readonly CodeCase[]): Row[] =>
  cases.map((c) => ({ args: c.args.map(String), want: String(c.want) }));
/** 全部 入って いる 行だけ テストに する。 */
function casesOf(
  rows: readonly Row[],
  params: readonly CodeParam[],
  choice: boolean,
): (CodeCase | null)[] {
  return rows.map((r) => {
    const args = params.map((p, i) => readValue(r.args[i] ?? "", Boolean(p.options)));
    const want = readValue(r.want, choice);
    if (want === null || args.some((a) => a === null)) return null;
    return { args: args as (string | number)[], want };
  });
}

function Tsukuru({ task, onDone }: { task: MakeTask; onDone: () => void }) {
  const T = task.tsukuru;
  const save = useMyCode((s) => s.save);
  const [start] = useState(() => startOf(task, useMyCode.getState().done));
  const blank = (): Row => ({
    args: T.params.map((p) => p.options?.[0] ?? ""),
    want: T.outOptions?.[0] ?? "",
  });
  const [code, setCode] = useState(start.code);
  const [rows, setRows] = useState<Row[]>(() =>
    start.cases.length > 0 ? rowsOf(start.cases) : [blank()],
  );
  /** 行ごとの 出た 値（undefined = エラー）。コードか テストを 変えたら 消す。 */
  const [got, setGot] = useState<(string | undefined)[] | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string; error?: string } | null>(null);
  const [fails, setFails] = useState(0);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const noteRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (note) noteRef.current?.scrollIntoView({ block: "nearest" });
  }, [note, fails]);

  const cases = casesOf(rows, T.params, Boolean(T.outOptions));
  const own = cases.filter((c) => c !== null);
  const full = own.length === rows.length && rows.length > 0;
  const touch = () => {
    setGot(null);
    setNote(null);
  };
  const setRow = (i: number, next: Row) => {
    setRows((rs) => rs.map((r, k) => (k === i ? next : r)));
    touch();
  };

  const say: Record<Exclude<CodeVerdict, { ok: true }>["why"], string> = {
    error: t("code.error"),
    own: t("code.ownNg"),
    must: "",
    check: "",
  };
  const go = async (send: boolean) => {
    if (busy || done || !full) return;
    setBusy(true);
    const r = await runCode(
      code,
      T.fn,
      [...own, ...T.checks].map((c) => c.args),
    );
    setBusy(false);
    const mine = { error: r.error, got: r.got.slice(0, own.length) };
    setGot(r.error ? null : mine.got);
    const v = judgeCode(task, own, mine, { got: r.got.slice(own.length) });
    // 「動かす」は 自分の テストの 結果だけ。出す 前に 自分で 考える（足りない テストは まだ 言わない）
    if (!send && (v.ok || v.why === "must" || v.why === "check")) {
      playSfx("ok");
      setNote({ ok: true, text: t("code.green") });
      return;
    }
    logAnswer({
      kind: "write",
      itemId: `code:${task.id}:${send ? "tsukuru" : "ugokasu"}`,
      label: task.title,
      answer: `${code}\n// ${own.map((c) => `${c.args.join(", ")} → ${c.want}`).join(" / ")}`.slice(
        0,
        1400,
      ),
      result: v.ok ? "ok" : "ng",
    });
    if (v.ok) {
      playSfx("ok");
      save(task.id, { code, cases: own });
      setNote({ ok: true, text: T.ok });
      setDone(true);
      return;
    }
    playSfx("ng");
    setNote({
      ok: false,
      text: v.why === "must" || v.why === "check" ? v.text! : say[v.why],
      error: v.why === "error" ? (v.text === "timeout" ? t("code.timeout") : v.text) : undefined,
    });
    setFails((n) => n + 1);
  };
  const skip = () => {
    const model = { code: T.model.join("\n"), cases: T.modelCases };
    setCode(model.code);
    setRows(rowsOf(model.cases));
    save(task.id, model);
    setGot(model.cases.map((c) => String(c.want)));
    setFails(0);
    setNote({ ok: true, text: T.ok });
    setDone(true);
  };

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="overflow-hidden rounded-[1.2rem] bg-[#1b2a31] text-white focus-within:outline-3 focus-within:outline-[#1d7a86]">
        <p className="flex flex-wrap gap-x-6 bg-[#24363e] px-4 py-1.5 font-mono text-base font-bold">
          {T.file}
          {/* 選ぶ 値は、コードに コピー できる 形で 出す（ふりがなを 付けない） */}
          {T.params.map(
            (p) =>
              p.options && (
                <span key={p.id} className="select-text" data-testid={`code-values-${p.id}`}>
                  {p.id}: {p.options.map((o) => `"${o}"`).join(" | ")}
                </span>
              ),
          )}
        </p>
        <textarea
          value={code}
          readOnly={done}
          onChange={(e) => {
            setCode(e.target.value);
            touch();
          }}
          onKeyDown={(e) => {
            // Tab で 字下げ（Esc の あとの Tab は、次の 欄へ 動く）
            if (e.key !== "Tab" || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            const el = e.currentTarget;
            const at = el.selectionStart;
            const next = `${code.slice(0, at)}  ${code.slice(el.selectionEnd)}`;
            setCode(next);
            touch();
            requestAnimationFrame(() => el.setSelectionRange(at + 2, at + 2));
          }}
          rows={Math.max(6, code.split("\n").length + 1)}
          wrap="off"
          maxLength={1200}
          lang="en"
          spellCheck={false}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          aria-label={t("code.code")}
          className="block w-full resize-none overflow-x-auto overflow-y-hidden bg-transparent px-4 py-3 font-mono text-base leading-6 font-bold whitespace-pre text-white caret-white outline-none"
          data-testid="code-input"
        />
      </div>
      <section className="paper-card px-4 pt-3 pb-3" data-testid="code-tests">
        <h3 className="text-lg leading-[2.1] font-extrabold">
          <EmojiPic ch="🧪" /> <GlossText text={t("code.tests")} />
        </h3>
        <ol className="flex flex-col gap-2">
          {rows.map((r, i) => {
            const c = cases[i];
            const k = got && c ? got[i] : undefined;
            const ok = got && c ? sameValue(k, c.want) : null;
            return (
              <li
                key={i}
                className={`flex flex-wrap items-end gap-x-3 gap-y-1 rounded-2xl px-3 pt-2 pb-2 ${ok === null ? "bg-[#f6f1e4]" : ok ? "bg-[#cdeedb]" : "bg-[#ffdcd6]"}`}
                data-testid={`code-row-${i}`}
                data-ok={ok === null ? "" : ok ? "1" : "0"}
              >
                {T.params.map((p, n) => (
                  <label key={p.id} className="flex flex-col text-base font-bold">
                    <span className="leading-[2]">
                      <RubyText text={p.label} />
                    </span>
                    {p.options ? (
                      <select
                        className="input min-h-12 !w-auto !bg-white text-lg"
                        disabled={done}
                        value={r.args[n]}
                        onChange={(e) =>
                          setRow(i, {
                            ...r,
                            args: r.args.map((a, x) => (x === n ? e.target.value : a)),
                          })
                        }
                        data-testid={`code-arg-${i}-${n}`}
                      >
                        {p.options.map((o) => (
                          <option key={o}>{o}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        className="input min-h-12 !w-28 !bg-white text-lg"
                        inputMode="numeric"
                        disabled={done}
                        value={r.args[n]}
                        onChange={(e) =>
                          setRow(i, {
                            ...r,
                            args: r.args.map((a, x) => (x === n ? e.target.value : a)),
                          })
                        }
                        data-testid={`code-arg-${i}-${n}`}
                      />
                    )}
                  </label>
                ))}
                <span aria-hidden className="pb-3 text-xl font-extrabold">
                  →
                </span>
                <label className="flex flex-col text-base font-bold">
                  <span className="leading-[2]">
                    <RubyText text={T.out} />
                  </span>
                  {T.outOptions ? (
                    <select
                      className="input min-h-12 !w-auto !bg-white text-lg"
                      disabled={done}
                      value={r.want}
                      onChange={(e) => setRow(i, { ...r, want: e.target.value })}
                      data-testid={`code-want-${i}`}
                    >
                      {T.outOptions.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className="input min-h-12 !w-28 !bg-white text-lg"
                      inputMode="numeric"
                      disabled={done}
                      value={r.want}
                      onChange={(e) => setRow(i, { ...r, want: e.target.value })}
                      data-testid={`code-want-${i}`}
                    />
                  )}
                </label>
                {ok !== null && (
                  <span className="pt-2 pb-2 text-lg leading-snug font-extrabold">
                    {ok ? "✓ " : "✕ "}
                    <RubyText
                      text={ok ? t("code.ok") : t("code.got", { v: k ?? t("code.gotError") })}
                    />
                  </span>
                )}
                {!done && rows.length > 1 && (
                  <button
                    type="button"
                    className="btn btn-coral ml-auto min-h-11 px-4 pt-2 pb-1 text-base"
                    onClick={() => {
                      setRows((rs) => rs.filter((_, x) => x !== i));
                      touch();
                    }}
                    data-testid={`code-del-${i}`}
                  >
                    <BtnIcon name="trash" />
                    <RubyText text={t("code.del")} />
                  </button>
                )}
              </li>
            );
          })}
        </ol>
        {!done && rows.length < 8 && (
          <button
            type="button"
            className="btn btn-sub mt-3 min-h-12 px-5 text-lg"
            onClick={() => {
              setRows((rs) => [...rs, blank()]);
              touch();
            }}
            data-testid="code-add"
          >
            <BtnIcon name="plus" />＋ <RubyText text={t("code.add")} />
          </button>
        )}
      </section>
      <GlossChips texts={[T.out, ...T.params.map((p) => p.label)]} />
      <div ref={noteRef} className="flex flex-col gap-3">
        {note && (
          <div
            className={`pop text-lg leading-relaxed ${note.ok ? "say-ok" : "say-ng"}`}
            role="status"
            data-testid="code-note"
            data-ok={note.ok ? "1" : "0"}
          >
            {note.ok ? "✓ " : "✕ "}
            <GlossText text={note.text} />
            {note.error && <p className="font-mono text-base font-bold">{note.error}</p>}
          </div>
        )}
        {!done && fails >= TALK_STUCK_AFTER && (
          <StuckModel code lines={T.model} onSkip={skip} testid="code" />
        )}
        <div className="flex flex-wrap items-center gap-3">
          {done ? (
            <button
              type="button"
              autoFocus
              className="btn btn-primary pop ml-auto min-h-14 px-8 text-xl"
              onClick={onDone}
              data-testid="code-next"
            >
              <RubyText text={t("ai.next")} /> <BtnIcon name="next" end />
            </button>
          ) : (
            <>
              <HintLadder ladder={T.ladder} />
              {!full && (
                <p className="min-w-0 flex-1 text-base leading-[2] font-bold">
                  <RubyText text={t("code.fill")} />
                </p>
              )}
              <button
                type="button"
                className="btn btn-sub ml-auto min-h-14 px-6 text-lg"
                disabled={busy || !full}
                onClick={() => void go(false)}
                data-testid="code-run"
              >
                <BtnIcon name="play" />
                <RubyText text={t("code.run")} />
              </button>
              <button
                type="button"
                className="btn btn-primary min-h-14 px-7 text-lg"
                disabled={busy || !full}
                onClick={() => void go(true)}
                data-testid="code-send"
              >
                <BtnIcon name="send" />
                <RubyText text={t("code.send")} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
