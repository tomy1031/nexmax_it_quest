import { Fragment, useEffect, useRef, useState } from "react";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import {
  judgeCommentLine,
  judgeReply,
  parseMyPullMode,
  REPLY_MAX,
  saveMyPullReply,
  stepAtLeast,
  useMyPullReplies,
  type ReplyResult,
} from "@/lib/my-pulls";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { TALK_STUCK_AFTER } from "@/lib/talk-feedback";
import { RubyText } from "@/ui/RubyText";
import { GhBranches, GhComment, GhDiffRow, GhFilesHead, GhTopBar } from "@/ui/hud/GitHubParts";
import { LINE_MARK } from "@/ui/hud/github-style";

type Verdict = { ok: boolean; no: number };
type Ci = "success" | "pending";

/**
 * 自分の プルリクエストの 画面（台本の panel "mypull"。docs/design/09_チケットと朝礼.md §10）。
 * 学生が 出した プルリクエストに、ヘンディさんが 行の コメントを 2つ 付けた（Changes requested）。
 * mode「id:step」で、する ことを 1つずつ 開く（前の step で した ことは、終わった 形で 見せる）:
 *   read  = コメントを 読んで、どの 行の 話か 押す（読む 確認）
 *   fix   = 直し方を 選ぶ（コードは 英語）→ プッシュ → CI が もう一度 走る
 *   reply = 2つの コメントに 自分で 返事を 書く（選択式に しない。よく ない 例は 架空の 山田さん）
 *   merge = もう一度 見て もらった（Approve）→ CI が 緑 → Merge pull request → Merged
 * 判定は ぼかさない（正解・不正解・合格・不合格を 書き、次に する ことを 1つ 添える）。何回でも やり直せる。
 */
export function MyPullPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  const { pull, step } = parseMyPullMode(mode);
  const nickname = useGame((s) => s.profile.nickname);
  const me = nickname || t("ticket.you");
  const reviewer = t(`speaker.${pull.reviewer}` as UiKey);
  const saved = useMyPullReplies((s) => s.replies);

  // read: どの 行の 話か
  const [at, setAt] = useState(0);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [found, setFound] = useState(step === "read" ? 0 : pull.comments.length);
  // fix: 直し方
  const [fixMiss, setFixMiss] = useState<number | null>(null);
  const [fixed, setFixed] = useState(step !== "read" && step !== "fix");
  const [ci, setCi] = useState<Ci>("success");
  // reply: 返事
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Record<string, ReplyResult>>({});
  /** 返事が 合格しなかった 回数（3回で お手本と「つぎへ 進む」を 出す。行き止まりに しない）。 */
  const [fails, setFails] = useState<Record<string, number>>({});
  // 前の step で 書いた 返事（?from= で 途中から 始めた ときは 無い）
  const [sent, setSent] = useState<Record<string, string>>(() =>
    step === "merge" ? { ...saved } : {},
  );
  // merge
  const [merge, setMerge] = useState<"idle" | "confirm" | "merged">("idle");

  // 正解の あと、少し 見せてから 次の コメントへ
  useEffect(() => {
    if (!verdict?.ok) return;
    const id = window.setTimeout(() => {
      setVerdict(null);
      setFound((n) => Math.max(n, at + 1));
      if (at + 1 < pull.comments.length) setAt(at + 1);
    }, 1400);
    return () => window.clearTimeout(id);
  }, [verdict, at, pull.comments.length]);

  // プッシュの あと、CI が 少し 走ってから 緑に なる
  useEffect(() => {
    if (ci !== "pending") return;
    const id = window.setTimeout(() => {
      setCi("success");
      playSfx("ok");
    }, 1600);
    return () => window.clearTimeout(id);
  }, [ci]);

  const diff = fixed ? pull.after : pull.before;
  const lineOf = (c: (typeof pull.comments)[number]) => (fixed ? c.afterLine : c.line);
  const repliedAll = pull.comments.every((c) => sent[c.id]);
  const merged = merge === "merged";
  const complete =
    step === "read"
      ? found >= pull.comments.length
      : step === "fix"
        ? fixed && ci === "success"
        : step === "reply"
          ? repliedAll
          : merged;
  const current = step === "read" && !complete ? pull.comments[at] : undefined;
  const showList = step === "read" || step === "fix";
  // 今 する ことの 所（左の 列の 中で 見える 所まで 動かす）
  const focusRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    focusRef.current?.scrollIntoView({ block: "nearest" });
  }, [at, verdict, fixMiss, fixed, ci, sent, results, merge]);

  const pickLine = (no: number) => {
    if (!current || verdict?.ok) return;
    const ok = judgeCommentLine(current, no);
    logAnswer({
      kind: "choice",
      itemId: `mypull:${pull.id}:${current.id}:line`,
      label: current.text,
      answer: `${no}: ${diff.find((l) => l.no === no)?.code ?? ""}`,
      result: ok ? "ok" : "ng",
    });
    playSfx(ok ? "ok" : "click");
    setVerdict({ ok, no });
  };
  const pickFix = (i: number) => {
    if (fixed) return;
    const opt = pull.fix.options[i]!;
    logAnswer({
      kind: "choice",
      itemId: `mypull:${pull.id}:fix`,
      label: pull.fix.ask,
      answer: opt.code.join(" "),
      result: opt.correct ? "ok" : "ng",
    });
    if (!opt.correct) {
      playSfx("ng");
      setFixMiss(i);
      return;
    }
    playSfx("ok");
    setFixMiss(null);
    setFixed(true);
    setCi("pending");
  };
  const sendReply = (id: string) => {
    const c = pull.comments.find((x) => x.id === id)!;
    const text = (drafts[id] ?? "").trim();
    const res = judgeReply(text, c.checks);
    setResults((r) => ({ ...r, [id]: res }));
    logAnswer({
      kind: "write",
      itemId: `mypull:${pull.id}:${id}:reply`,
      label: c.text,
      answer: text,
      result: res.passed ? "ok" : "ng",
    });
    if (!res.passed) {
      playSfx("ng");
      setFails((f) => ({ ...f, [id]: (f[id] ?? 0) + 1 }));
      return;
    }
    playSfx("ok");
    saveMyPullReply(id, text);
    setSent((s) => ({ ...s, [id]: text }));
  };
  /** お手本の 返事で 先へ 進む（3回 まちがえた あと。答えの 記録は 不合格の まま）。 */
  const skipReply = (id: string, model: string) => {
    playSfx("click");
    saveMyPullReply(id, model);
    setSent((s) => ({ ...s, [id]: model }));
  };

  const lead = complete
    ? step === "merge"
      ? t("mypr.lead.done")
      : t("mypr.lead.next")
    : t(`mypr.lead.${step}` as UiKey);
  const approved = step === "merge";
  const checksOk = ci === "success";

  return (
    <div
      className="pop flex h-full max-h-[900px] w-full max-w-6xl flex-col overflow-hidden rounded-[24px] border-[3px] border-[#e6d4b3] bg-white text-[#1f2328] shadow-2xl"
      data-testid="mypull"
      data-step={step}
      data-complete={complete}
    >
      <GhTopBar repo={pull.repo} prCount={merged ? 0 : 1} />

      {/* 今 する こと */}
      <p
        className={`px-4 py-2 text-xl leading-[2.1] font-extrabold text-white ${complete ? "bg-[#1f7a55]" : "bg-[#8f6626]"}`}
        role="status"
        data-testid="mypr-lead"
      >
        {complete ? "🎉" : "👉"} <RubyText text={lead} />
      </p>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 sm:p-4 lg:overflow-hidden">
        <h3 className="text-2xl leading-[2.1] font-extrabold">
          <RubyText text={pull.title} />{" "}
          <span className="font-bold text-[#57606a]">#{pull.no}</span>
        </h3>
        <p className="flex flex-wrap items-center gap-2 border-b border-[#d0d7de] pb-3 text-base font-bold">
          <span
            className={`rounded-full px-3.5 py-1 font-extrabold text-white ${merged ? "bg-[#8250df]" : "bg-[#1f883d]"}`}
            data-testid="mypr-state"
            data-state={merged ? "merged" : "open"}
          >
            {merged ? "✔ Merged" : "● Open"}
          </span>
          <span className="font-extrabold">
            <RubyText text={me} />
          </span>
          <span className="text-[#57606a]">{merged ? "merged into" : "wants to merge into"}</span>
          <GhBranches base={pull.base} branch={pull.branch} />
          <span className="text-lg leading-[2]">
            🔗 <RubyText text={t("pr.issue", { no: pull.issue })} />
          </span>
        </p>

        <div className="grid gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          {/* 左: 会話（説明・レビュー・する こと・マージの 箱） */}
          <div className="flex flex-col gap-3 lg:min-h-0 lg:overflow-y-auto lg:pr-1 [&>*]:shrink-0">
            <GhComment who="me" name={me} text={pull.body} tag={<GhTag>Author</GhTag>} />

            {/* レビュー（Changes requested。コメント 2つ） */}
            <section
              className="overflow-hidden rounded-xl border-2 border-[#cf222e]/50"
              data-testid="mypr-review"
            >
              <p className="flex flex-wrap items-center gap-2 bg-[#ffebe9] px-3 py-1.5 text-base font-extrabold text-[#82071e]">
                <span aria-hidden>✕</span>
                <RubyText text={reviewer} /> <span>requested changes</span>
                {!showList && (
                  <span className="font-bold text-[#57606a]">
                    · {pull.comments.length} comments
                  </span>
                )}
              </p>
              {/* コメントの 一覧は 読む・直す 場面だけ（あとは 右の 行の 下と、返事の 箱に 出る） */}
              <ol className={`flex flex-col gap-2 p-2 ${showList ? "" : "hidden"}`}>
                {pull.comments.map((c, i) => {
                  const isNow = current?.id === c.id;
                  const placed = i < found;
                  return (
                    <li
                      key={c.id}
                      className={`rounded-xl border p-2 ${isNow ? "border-[#8f6626] bg-[#fff8e6]" : "border-[#d0d7de]"}`}
                      data-testid={`mypr-comment-${c.id}`}
                    >
                      <p className="flex flex-wrap items-center gap-2 text-sm font-extrabold text-[#57606a]">
                        <RubyText text={t("mypr.commentNo", { n: i + 1 })} />
                        <span
                          className={`rounded-full px-2 py-0.5 text-white ${c.kind === "change" ? "bg-[#b3261e]" : "bg-[#0969da]"}`}
                        >
                          <RubyText text={t(`mypr.kind.${c.kind}` as UiKey)} />
                        </span>
                        {placed && (
                          <span className="font-mono">
                            📍 <RubyText text={t("mypr.at", { no: lineOf(c) })} />
                          </span>
                        )}
                        {placed && c.kind === "change" && fixed && <GhTag>Outdated</GhTag>}
                      </p>
                      <p className="text-xl leading-[2.1] font-bold">
                        <RubyText text={c.text} />
                      </p>
                      {/* read: どの 行の 話か（今の コメントの すぐ 下に 出す） */}
                      {isNow && (
                        <div ref={focusRef} className="mt-2 flex flex-col gap-2">
                          {current && (
                            <div className="rounded-2xl bg-[#8f6626] px-3 py-2 text-white">
                              <p
                                className="text-xl leading-[2.1] font-extrabold"
                                data-testid="mypr-question"
                              >
                                <RubyText text={t("mypr.whichLine")} />
                              </p>
                              <p className="text-base leading-[2] font-bold">
                                👆 <RubyText text={t("mypr.howLine")} />
                              </p>
                            </div>
                          )}
                          {step === "read" && verdict && (
                            <p
                              className={`rounded-2xl px-3 py-2 text-lg leading-[2] font-extrabold text-white ${verdict.ok ? "bg-[#1f7a55]" : "bg-[#a3352c]"}`}
                              role="status"
                              data-testid="mypr-verdict"
                              data-ok={verdict.ok}
                            >
                              <RubyText
                                text={
                                  verdict.ok
                                    ? t("mypr.lineOk", { no: verdict.no })
                                    : (current?.miss ?? "")
                                }
                              />
                            </p>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>

            {/* fix: 直し方を 選ぶ */}
            {step === "fix" && !fixed && (
              <div
                ref={focusRef}
                className="flex flex-col gap-2 rounded-2xl border-2 border-[#8f6626] p-3"
              >
                <p className="text-xl leading-[2.1] font-extrabold">
                  <RubyText text={pull.fix.ask} />
                </p>
                {pull.fix.options.map((o, i) => (
                  <button
                    type="button"
                    key={i}
                    className={`overflow-x-auto rounded-xl border-2 bg-[#f6f8fa] px-3 py-2 text-left font-mono text-base leading-8 font-bold hover:border-[#0969da] ${fixMiss === i ? "border-[#a3352c]" : "border-[#d0d7de]"}`}
                    onClick={() => pickFix(i)}
                    data-testid={`mypr-fix-${i}`}
                  >
                    {o.code.map((line, j) => (
                      <span key={j} className="block whitespace-pre">
                        {line}
                      </span>
                    ))}
                  </button>
                ))}
                {fixMiss !== null && (
                  <p
                    className="rounded-xl bg-[#a3352c] px-3 py-2 text-lg leading-[2] font-extrabold text-white"
                    role="status"
                    data-testid="mypr-fix-miss"
                  >
                    <RubyText text={pull.fix.options[fixMiss]?.miss ?? ""} />
                  </p>
                )}
              </div>
            )}
            {stepAtLeast(step, "fix") && fixed && (
              <>
                {step === "fix" && (
                  <p
                    className="rounded-2xl bg-[#1f7a55] px-3 py-2 text-lg leading-[2] font-extrabold text-white"
                    role="status"
                    data-testid="mypr-fix-ok"
                  >
                    <RubyText text={t("mypr.fixOk")} />
                  </p>
                )}
                <p
                  className="flex flex-wrap items-center gap-2 text-base font-bold text-[#57606a]"
                  data-testid="mypr-commit"
                >
                  <span aria-hidden>⎇</span>
                  <RubyText text={me} /> <span>pushed 1 commit</span>
                  <code className="rounded bg-[#f6f8fa] px-1.5 font-mono text-[#1f2328]">
                    {pull.fix.commit}
                  </code>
                </p>
              </>
            )}

            {/* reply: よく ない 例（山田さん）と、返事を 書く 所 */}
            {step === "reply" && (
              <section
                className="flex flex-col gap-2 rounded-xl bg-[#eaeef2] p-3"
                data-testid="mypr-bad"
              >
                <p className="text-lg leading-[2] font-extrabold">
                  ✕ <RubyText text={t("mypr.bad.title")} />{" "}
                  <span className="text-base text-[#57606a]">
                    <RubyText text={t("mypr.bad.lead")} />
                  </span>
                </p>
                {pull.bad.map((b, i) => (
                  <div key={i} className="flex flex-col gap-1">
                    <GhComment
                      who="yamada"
                      name={t("speaker.yamada")}
                      text={b.text}
                      icon="👤"
                      tone="bad"
                    />
                    <p className="pl-14 text-base leading-[2] font-extrabold text-[#82071e]">
                      → <RubyText text={b.why} />
                    </p>
                  </div>
                ))}
              </section>
            )}
            {step === "reply" &&
              pull.comments.map((c, i) => {
                const res = results[c.id];
                const done = Boolean(sent[c.id]);
                const firstOpen = pull.comments.find((x) => !sent[x.id])?.id === c.id;
                return (
                  <div
                    key={c.id}
                    ref={firstOpen ? focusRef : undefined}
                    className={`flex flex-col gap-2 rounded-xl border-2 p-3 ${done ? "border-[#1f7a55]" : "border-[#0969da]"}`}
                    data-testid={`mypr-reply-${c.id}`}
                    data-done={done}
                  >
                    <p className="text-base font-extrabold text-[#57606a]">
                      💬 <RubyText text={t("mypr.commentNo", { n: i + 1 })} />
                      {" · "}
                      <RubyText text={t("mypr.replyTitle")} />
                    </p>
                    <p className="border-l-4 border-[#d0d7de] pl-2 text-lg leading-[2] font-bold text-[#57606a]">
                      <RubyText text={c.text} />
                    </p>
                    {!done && (
                      <>
                        <p className="text-base font-bold text-[#57606a]">
                          ✏️ <RubyText text={c.frame} />
                        </p>
                        <textarea
                          value={drafts[c.id] ?? ""}
                          onChange={(e) => setDrafts((d) => ({ ...d, [c.id]: e.target.value }))}
                          rows={2}
                          maxLength={REPLY_MAX}
                          aria-label={t("ticket.write")}
                          className="rounded-xl border-2 border-[#d0d7de] bg-white px-3 py-2 text-xl font-bold focus:border-[#0969da] focus:outline-none"
                          data-testid={`mypr-reply-input-${c.id}`}
                        />
                        {res && !res.passed && <ReplyMiss result={res} checks={c.checks} />}
                        {c.model && (fails[c.id] ?? 0) >= TALK_STUCK_AFTER && (
                          <div
                            className="flex flex-col gap-2 rounded-xl border-2 border-[#e0a25a] bg-[#fff4e0] p-3"
                            data-testid={`mypr-stuck-${c.id}`}
                          >
                            <p className="text-lg leading-[2] font-extrabold text-[#b45a0c]">
                              <RubyText text={t("talk.stuck.typed")} />
                            </p>
                            <p className="text-lg leading-[2] font-bold">
                              <RubyText text={`${t("talk.stuck.model")} ${c.model}`} />
                            </p>
                            <button
                              type="button"
                              className="min-h-11 self-end rounded-xl border-2 border-[#d0d7de] bg-white px-5 text-base font-extrabold hover:bg-[#f6f8fa]"
                              onClick={() => skipReply(c.id, c.model!)}
                              data-testid={`mypr-stuck-skip-${c.id}`}
                            >
                              <RubyText text={t("talk.stuck.skip")} /> ▶
                            </button>
                          </div>
                        )}
                        <button
                          type="button"
                          className="min-h-11 self-end rounded-xl bg-[#1f883d] px-5 text-base font-extrabold text-white hover:bg-[#1a7f37] disabled:opacity-50"
                          disabled={(drafts[c.id] ?? "").trim().length === 0}
                          onClick={() => sendReply(c.id)}
                          data-testid={`mypr-reply-send-${c.id}`}
                        >
                          Reply
                        </button>
                      </>
                    )}
                    {done && (
                      <p
                        className="rounded-xl bg-[#1f7a55] px-3 py-1.5 text-lg leading-[2] font-extrabold text-white"
                        role="status"
                        data-testid={`mypr-reply-ok-${c.id}`}
                      >
                        <RubyText text={t("mypr.reply.ok")} />
                      </p>
                    )}
                  </div>
                );
              })}

            {/* merge: もう一度 見て もらった */}
            {approved && (
              <>
                <p className="flex flex-wrap items-center gap-2 text-base font-extrabold text-[#1a7f37]">
                  <span aria-hidden>✔</span>
                  <RubyText text={reviewer} /> <span>approved these changes</span>
                </p>
                <GhComment who={pull.reviewer} name={reviewer} text={pull.approve} />
              </>
            )}

            {/* マージの 箱（レビューの 状態・CI・マージの ボタン） */}
            <div ref={(step === "fix" && fixed) || step === "merge" ? focusRef : undefined}>
              <MergeBox
                approved={approved}
                ci={ci}
                checks={pull.checks}
                merge={merge}
                reviewer={reviewer}
                onMerge={() => {
                  playSfx("click");
                  setMerge("confirm");
                }}
                onConfirm={() => {
                  playSfx("ok");
                  setMerge("merged");
                }}
              />
            </div>
            {merged && (
              <p
                className="rounded-2xl bg-[#8250df] px-3 py-2 text-lg leading-[2] font-extrabold text-white"
                role="status"
                data-testid="mypr-merged"
              >
                <RubyText text={t("mypr.merged")} />
              </p>
            )}
            {step === "fix" && fixed && (
              <p className="text-base leading-[2] font-bold text-[#57606a]" data-testid="mypr-ci">
                <RubyText text={t(checksOk ? "mypr.ciDone" : "mypr.ciRunning")} />
              </p>
            )}
          </div>

          {/* 右: 変わった 所（Files changed）と 行の コメント */}
          <section className="self-start overflow-hidden rounded-xl border border-[#d0d7de] lg:max-h-full lg:w-full lg:overflow-y-auto">
            <GhFilesHead file={pull.file} diff={diff} />
            <ol className="overflow-x-auto" data-testid="mypr-diff" data-fixed={fixed}>
              {diff.map((l) => {
                const picked = step === "read" && verdict?.no === l.no;
                const mark = picked ? (verdict.ok ? LINE_MARK.ok : LINE_MARK.ng) : "";
                const threads = pull.comments.filter((c, i) => i < found && lineOf(c) === l.no);
                return (
                  <Fragment key={l.no}>
                    <li>
                      <GhDiffRow
                        line={l}
                        mark={mark}
                        onClick={() => pickLine(l.no)}
                        disabled={!current}
                        testId={`mypr-line-${l.no}`}
                      />
                    </li>
                    {threads.map((c) => (
                      <li
                        key={c.id}
                        className="flex flex-col gap-2 border-y border-[#d0d7de] bg-[#f6f8fa] p-3"
                        data-testid={`mypr-thread-${c.id}`}
                      >
                        <GhComment
                          who={pull.reviewer}
                          name={reviewer}
                          text={c.text}
                          tag={
                            c.kind === "change" && fixed ? (
                              <GhTag>Outdated</GhTag>
                            ) : (
                              <GhTag>Reviewer</GhTag>
                            )
                          }
                        />
                        {sent[c.id] && <GhComment who="me" name={me} text={sent[c.id]!} />}
                      </li>
                    ))}
                  </Fragment>
                );
              })}
            </ol>
            <p className="border-t border-[#d0d7de] bg-[#f6f8fa] px-3 py-1 text-base leading-[2] font-bold text-[#57606a]">
              <RubyText text={t("pr.legend")} />
            </p>
          </section>
        </div>
      </div>

      {complete && (
        <footer className="flex justify-end border-t border-[#d0d7de] bg-[#f6f8fa] p-3">
          <button
            type="button"
            className="btn btn-primary min-h-14 px-8 text-xl"
            onClick={onDone}
            data-testid="mypr-done"
          >
            <RubyText text={t("ticket.next")} />
          </button>
        </footer>
      )}
    </div>
  );
}

function GhTag({ children }: { children: string }) {
  return (
    <span className="rounded-full border border-[#d0d7de] bg-white px-2 text-xs font-bold text-[#57606a]">
      {children}
    </span>
  );
}

/** 返事の 不合格（○✕と、直す ことを 1つ）。 */
function ReplyMiss({
  result,
  checks,
}: {
  result: ReplyResult;
  checks: { id: string; label: string; hint: string }[];
}) {
  const label = (id: string) =>
    id === "polite" ? t("mypr.reply.polite") : (checks.find((c) => c.id === id)?.label ?? id);
  const tooShort = result.items.every((i) => !i.ok);
  const hint = tooShort
    ? t("mypr.reply.short")
    : result.first === "polite"
      ? t("mypr.reply.politeHint")
      : (checks.find((c) => c.id === result.first)?.hint ?? "");
  return (
    <div
      className="rounded-xl bg-[#a3352c] px-3 py-2 text-lg leading-[2] font-extrabold text-white"
      role="status"
      data-testid="mypr-reply-miss"
      data-first={result.first}
    >
      <p className="flex flex-wrap gap-x-4">
        {result.items.map((i) => (
          <span key={i.id}>
            {i.ok ? "○" : "✕"} <RubyText text={label(i.id)} />
          </span>
        ))}
      </p>
      <p>
        <RubyText text={`${t("mypr.reply.ng")} ${hint}`} />
      </p>
    </div>
  );
}

/** マージの 箱（GitHub の プルリクエストの 下の 箱と 同じ 形）。 */
function MergeBox({
  approved,
  ci,
  checks,
  merge,
  reviewer,
  onMerge,
  onConfirm,
}: {
  approved: boolean;
  ci: Ci;
  checks: string[];
  merge: "idle" | "confirm" | "merged";
  reviewer: string;
  onMerge: () => void;
  onConfirm: () => void;
}) {
  const ok = ci === "success";
  const canMerge = approved && ok;
  return (
    <section
      className="overflow-hidden rounded-xl border border-[#d0d7de]"
      data-testid="mypr-mergebox"
      data-ci={ci}
    >
      <p
        className={`flex flex-wrap items-center gap-2 border-b border-[#d0d7de] px-3 py-1.5 text-base font-extrabold ${approved ? "text-[#1a7f37]" : "text-[#82071e]"}`}
      >
        <span
          aria-hidden
          className={`grid h-7 w-7 place-items-center rounded-full text-white ${approved ? "bg-[#1f883d]" : "bg-[#cf222e]"}`}
        >
          {approved ? "✔" : "✕"}
        </span>
        <span>{approved ? "Changes approved" : "Changes requested"}</span>
        <span className="font-bold text-[#57606a]">
          · <RubyText text={reviewer} />
        </span>
      </p>
      <div className="border-b border-[#d0d7de] px-3 py-1.5">
        <p
          className={`flex items-center gap-2 text-base font-extrabold ${ok ? "text-[#1a7f37]" : "text-[#9a6700]"}`}
        >
          <span
            aria-hidden
            className={`grid h-7 w-7 place-items-center rounded-full text-white ${ok ? "bg-[#1f883d]" : "animate-pulse bg-[#bf8700]"}`}
          >
            {ok ? "✔" : "●"}
          </span>
          {ok ? "All checks have passed" : "Some checks haven't completed yet"}
        </p>
        <ul className="mt-1 flex flex-col gap-0.5 pl-9 font-mono text-sm font-bold">
          {checks.map((c) => (
            <li key={c} className="flex items-center gap-2" data-testid={`mypr-check-${c}`}>
              <span className={ok ? "text-[#1a7f37]" : "text-[#bf8700]"}>{ok ? "✔" : "●"}</span>
              <span>CI / {c}</span>
              <span className="text-[#57606a]">{ok ? "Successful" : "In progress"}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 bg-[#f6f8fa] px-3 py-2">
        {merge === "merged" ? (
          <span className="rounded-xl bg-[#8250df] px-4 py-2 text-base font-extrabold text-white">
            Pull request successfully merged and closed
          </span>
        ) : !canMerge ? (
          <span className="text-sm font-bold text-[#57606a]">Merging is blocked</span>
        ) : merge === "confirm" ? (
          <button
            type="button"
            className="min-h-12 rounded-xl bg-[#1f883d] px-6 text-lg font-extrabold text-white hover:bg-[#1a7f37]"
            onClick={onConfirm}
            data-testid="mypr-confirm"
          >
            Confirm merge
          </button>
        ) : (
          <button
            type="button"
            className="min-h-12 rounded-xl bg-[#1f883d] px-6 text-lg font-extrabold text-white hover:bg-[#1a7f37]"
            onClick={onMerge}
            data-testid="mypr-merge"
          >
            Merge pull request
          </button>
        )}
      </div>
    </section>
  );
}
