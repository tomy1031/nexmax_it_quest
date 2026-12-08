import { Fragment, useEffect, useState } from "react";
import { judgeReviewQuestion } from "@/lib/ai/decisions";
import { playSfx } from "@/lib/audio";
import { judgePullLine, PULL_REQUESTS, REVIEW_MAX, type ReviewJudgeResult } from "@/lib/pullreqs";
import { useGame, useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { fixedIssueNo, judgeTicketComment, useMyIssues } from "@/lib/tickets";
import { RubyText } from "@/ui/RubyText";
import { Avatar } from "@/ui/hud/NMChat";

type Phase = "read" | "review" | "comment" | "approve" | "merged";
type Verdict = { ok: boolean; no: number };

const ROW_COLOR = { "+": "bg-[#dafbe1]", "-": "bg-[#ffebe9]", " ": "bg-white" } as const;
const SIGN_COLOR = { "+": "bg-[#aceebb]", "-": "bg-[#ffcecb]", " ": "bg-[#f6f8fa]" } as const;

/**
 * プルリクエストの 画面（台本の panel "pullreq"。docs/design/09_チケットと朝礼.md §2-2）。
 * アプリの 中の、GitHub の プルリクエストの 形の 画面（本物には つながない）。
 * 画面の 字（Pull requests・Open・Files changed・Approve・Merged）は、本物と 同じ 英語に する。
 * する こと: 変わった 所（diff）を 読む → 質問の 答えの 行を 押す（読む 確認）
 *           → 変わった 行を 選んで、作った 人に 質問を 書く（行の コメント。ヘンディさんが 返事を する）
 *           → レビューの コメントを 自分で 書く（選択式に しない）→ Approve → Merged。
 * 判定は ぼかさない（正解・不正解を 書き、次に する ことを 1つ 添える）。何回でも やり直せる。
 */
export function PullRequestPanel({ pullId, onDone }: { pullId: string; onDone: () => void }) {
  const pull = PULL_REQUESTS.find((p) => p.id === pullId) ?? PULL_REQUESTS[0]!;
  const nickname = useGame((s) => s.profile.nickname);
  const me = nickname || t("ticket.you");
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState<Phase>("read");
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [text, setText] = useState("");
  const [sent, setSent] = useState("");
  const [miss, setMiss] = useState(false);
  // 行の コメント（review）: 選んだ 行・書いて いる 文・判定・送った 文
  const [line, setLine] = useState<number | null>(null);
  const [pickMiss, setPickMiss] = useState<number | null>(null);
  const [ask, setAsk] = useState("");
  const [judging, setJudging] = useState(false);
  const [rv, setRv] = useState<ReviewJudgeResult | null>(null);
  const [asked, setAsked] = useState<{ line: number; text: string; reply: string } | null>(null);

  // 学生が 作った イシュー（ステージ2の テスターの 画面）が あれば、その 番号に つなぐ
  const myIssues = useMyIssues((s) => s.issues);
  const issueNo = fixedIssueNo(myIssues, pull.task, pull.issue) ?? pull.issue;
  const prNo = myIssues.length > 0 ? pull.issue + myIssues.length : pull.no;
  const review = pull.review;

  const question = phase === "read" ? pull.questions[step] : undefined;
  const merged = phase === "merged";
  const name = (who: string) =>
    who === "me" ? me : t(`speaker.${who}` as Parameters<typeof t>[0]);
  const count = (sign: string) => pull.diff.filter((l) => l.sign === sign).length;

  // 正解の あと、少し 見せてから 次の 質問（または コメント）へ 進む
  useEffect(() => {
    if (!verdict?.ok) return;
    const id = window.setTimeout(() => {
      setVerdict(null);
      if (step + 1 < pull.questions.length) setStep(step + 1);
      else setPhase(review ? "review" : "comment");
    }, 1500);
    return () => window.clearTimeout(id);
  }, [verdict, step, pull.questions.length, review]);

  const pick = (no: number) => {
    if (phase === "review") {
      // 行の コメントは、変わった 行（＋・−）に 書く
      const sign = pull.diff.find((l) => l.no === no)?.sign;
      playSfx("click");
      if (sign === " ") {
        setPickMiss(no);
        return;
      }
      setPickMiss(null);
      setLine(no);
      setRv(null);
      return;
    }
    if (!question || verdict?.ok) return;
    const ok = judgePullLine(question.answer, no);
    playSfx(ok ? "ok" : "click");
    setVerdict({ ok, no });
  };
  const send = () => {
    if (!judgeTicketComment(text, pull.comment.keywords)) {
      playSfx("click");
      setMiss(true);
      return;
    }
    playSfx("ok");
    setMiss(false);
    setSent(text.trim());
    setText("");
    setPhase("approve");
  };
  const sendAsk = async () => {
    if (!review || line === null || judging) return;
    setJudging(true);
    const code = pull.diff.find((l) => l.no === line)?.code ?? "";
    const res = await judgeReviewQuestion(useSettings.getState().geminiKey, {
      text: ask,
      code,
      replies: review.replies,
    });
    setJudging(false);
    setRv(res);
    if (!res.passed) {
      playSfx("ng");
      return;
    }
    playSfx("ok");
    const reply = review.replies.find((r) => r.id === res.reply) ?? review.replies[0]!;
    setAsked({ line, text: ask.trim(), reply: reply.text });
    setAsk("");
    setLine(null);
    setPhase("comment");
  };
  const approve = () => {
    playSfx("ok");
    setPhase("merged");
  };

  const lead =
    phase === "read"
      ? t("pr.lead.read")
      : phase === "review"
        ? (review?.ask ?? "")
        : phase === "comment"
          ? pull.comment.ask
          : phase === "approve"
            ? t("pr.lead.approve")
            : t("pr.lead.done");

  return (
    <div
      className="pop flex h-full max-h-[900px] w-full max-w-5xl flex-col overflow-hidden rounded-[24px] border-[3px] border-[#e6d4b3] bg-white text-[#1f2328] shadow-2xl"
      data-testid="pullreq"
      data-phase={phase}
      data-step={step}
    >
      {/* 上の 帯（リポジトリの 名前） */}
      <header className="flex flex-wrap items-center gap-3 bg-[#24292f] px-4 py-2.5 text-white sm:pr-36">
        <span aria-hidden className="text-2xl">
          🐙
        </span>
        <p className="text-lg font-extrabold" data-testid="pr-repo">
          {pull.repo}
        </p>
        <span className="rounded-full border border-white/50 px-2 text-xs font-bold text-white">
          Private
        </span>
        <span className="ml-auto text-sm font-bold text-white">
          <RubyText text={t("ticket.title")} />
        </span>
      </header>
      <nav className="flex gap-1 border-b border-[#d0d7de] bg-[#f6f8fa] px-4 text-base font-bold">
        <span className="px-3 py-2 text-[#57606a]">Code</span>
        <span className="px-3 py-2 text-[#57606a]">Issues</span>
        <span className="border-b-[3px] border-[#fd8c73] px-3 py-2 font-extrabold">
          Pull requests{" "}
          <span className="rounded-full bg-[#d0d7de] px-2 text-sm">{merged ? 0 : 1}</span>
        </span>
      </nav>

      {/* 今 する こと */}
      <p
        className={`px-4 py-2 text-xl leading-[2.1] font-extrabold text-white ${merged ? "bg-[#1f7a55]" : "bg-[#8f6626]"}`}
        role="status"
        data-testid="pr-lead"
      >
        {merged ? "🎉" : "👉"} <RubyText text={lead} />
      </p>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 sm:p-4 lg:overflow-hidden">
        {/* 題・状態・ブランチ・つながって いる イシュー */}
        <h3 className="text-2xl leading-[2.1] font-extrabold">
          <RubyText text={pull.title} />{" "}
          <span className="font-bold text-[#57606a]" data-testid="pr-no">
            #{prNo}
          </span>
        </h3>
        <p className="flex flex-wrap items-center gap-2 border-b border-[#d0d7de] pb-3 text-base font-bold">
          <span
            className={`rounded-full px-3.5 py-1 font-extrabold text-white ${merged ? "bg-[#8250df]" : "bg-[#1f883d]"}`}
            data-testid="pr-state"
            data-state={merged ? "merged" : "open"}
          >
            {merged ? "✔ Merged" : "● Open"}
          </span>
          <code className="rounded-md bg-[#ddf4ff] px-2 py-0.5 font-mono text-[#0550ae]">
            {pull.base}
          </code>
          <span aria-hidden>←</span>
          <code className="rounded-md bg-[#ddf4ff] px-2 py-0.5 font-mono text-[#0550ae]">
            {pull.branch}
          </code>
          <span className="rounded-full bg-[#b3261e] px-2.5 py-0.5 text-sm font-extrabold text-white">
            bug
          </span>
          <span className="text-lg leading-[2]" data-testid="pr-issue">
            🔗 <RubyText text={t("pr.issue", { no: issueNo })} />
          </span>
        </p>

        {/* 広い 画面では 2列: 左 = 説明・質問・コメント／右 = 変わった 所（質問と コードを 同時に 見られる） */}
        <div className="grid gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div className="flex flex-col gap-3 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
            {/* 説明（プルリクエストを 作った 人の 文） */}
            <CommentRow who={pull.author} name={name(pull.author)} text={pull.body} />

            {/* 読む 確認（答えの 行を 押す） */}
            {question && (
              <div className="rounded-2xl bg-[#8f6626] px-3 py-2 text-white">
                <p className="text-sm font-extrabold">
                  <RubyText text={t("research.q")} /> {step + 1} / {pull.questions.length}
                </p>
                <p className="text-xl leading-[2.1] font-extrabold" data-testid="pr-question">
                  <RubyText text={question.ask} />
                </p>
                <p className="text-base leading-[2] font-bold">
                  👆 <RubyText text={t("pr.how")} />
                </p>
              </div>
            )}
            {phase === "read" && verdict && (
              <p
                className={`rounded-2xl px-3 py-2 text-lg leading-[2] font-extrabold text-white ${verdict.ok ? "bg-[#1f7a55]" : "bg-[#a3352c]"}`}
                role="status"
                data-testid="pr-verdict"
                data-ok={verdict.ok}
              >
                <RubyText text={verdict.ok ? t("pr.ok") : (question?.miss ?? "")} />
              </p>
            )}

            {/* 行の コメント: どこを 押すか */}
            {phase === "review" && review && (
              <div
                className="rounded-2xl bg-[#0969da] px-3 py-2 text-white"
                data-testid="pr-review-how"
              >
                <p className="text-xl leading-[2.1] font-extrabold">
                  👉 <RubyText text={review.ask} />
                </p>
                <p className="text-base leading-[2] font-bold">
                  ✏️ <RubyText text={review.frame} />
                </p>
              </div>
            )}
            {asked && (
              <p
                className="rounded-2xl bg-[#1f7a55] px-3 py-2 text-lg leading-[2] font-extrabold text-white"
                role="status"
                data-testid="pr-review-ok"
              >
                <RubyText text={t("pr.review.ok")} />
              </p>
            )}

            {/* レビューの コメント（自分で 書く） */}
            {phase === "comment" && (
              <div className="flex flex-col gap-2 rounded-xl border-2 border-[#8f6626] p-3">
                <p className="text-base font-bold text-[#57606a]">
                  ✏️ <RubyText text={pull.comment.frame} />
                </p>
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={2}
                  maxLength={80}
                  aria-label={t("ticket.write")}
                  className="rounded-xl border-2 border-[#d0d7de] bg-white px-3 py-2 text-xl font-bold focus:border-[#1f883d] focus:outline-none"
                  data-testid="pr-input"
                />
                {miss && (
                  <p
                    className="rounded-xl bg-[#a3352c] px-3 py-2 text-lg leading-[2] font-extrabold text-white"
                    role="status"
                    data-testid="pr-miss"
                  >
                    <RubyText text={pull.comment.miss} />
                  </p>
                )}
                <button
                  type="button"
                  className="min-h-12 self-end rounded-xl bg-[#1f883d] px-6 text-lg font-extrabold text-white hover:bg-[#1a7f37] disabled:opacity-50"
                  disabled={text.trim().length === 0}
                  onClick={send}
                  data-testid="pr-send"
                >
                  Comment
                </button>
              </div>
            )}
            {sent && <CommentRow who="me" name={me} text={sent} />}
            {phase === "approve" && (
              <button
                type="button"
                className="min-h-12 self-end rounded-xl bg-[#1f883d] px-6 text-lg font-extrabold text-white hover:bg-[#1a7f37]"
                onClick={approve}
                data-testid="pr-approve"
              >
                ✔ Approve
              </button>
            )}
            {merged && (
              <>
                <p className="self-start rounded-full bg-[#1f883d] px-3.5 py-1 text-base font-extrabold text-white">
                  ✔ Approved
                </p>
                <CommentRow
                  who={pull.reply.who}
                  name={name(pull.reply.who)}
                  text={pull.reply.text}
                />
              </>
            )}
          </div>
          {/* 変わった 所（Files changed） */}
          <section className="self-start overflow-hidden rounded-xl border border-[#d0d7de] lg:max-h-full lg:w-full lg:overflow-y-auto">
            <p className="flex flex-wrap items-center gap-3 border-b border-[#d0d7de] bg-[#f6f8fa] px-3 py-1.5 text-base font-extrabold">
              <span>Files changed</span>
              <span className="rounded-full bg-[#d0d7de] px-2 text-sm">1</span>
              <code className="font-mono">{pull.file}</code>
              <span className="ml-auto font-mono">
                <span className="text-[#1a7f37]">+{count("+")}</span>{" "}
                <span className="text-[#b3261e]">−{count("-")}</span>
              </span>
            </p>
            <ol className="overflow-x-auto" data-testid="pr-diff">
              {pull.diff.map((l) => {
                const picked = verdict?.no === l.no;
                const chosen = phase === "review" && line === l.no;
                const mark = picked
                  ? verdict.ok
                    ? "outline outline-[3px] -outline-offset-[3px] outline-[#1f7a55]"
                    : "outline outline-[3px] -outline-offset-[3px] outline-[#a3352c]"
                  : chosen
                    ? "outline outline-[3px] -outline-offset-[3px] outline-[#0969da]"
                    : "";
                return (
                  <Fragment key={l.no}>
                    <li>
                      <button
                        type="button"
                        className={`flex w-full min-w-max items-stretch text-left font-mono text-lg leading-9 font-bold transition enabled:hover:brightness-95 sm:text-xl ${ROW_COLOR[l.sign]} ${mark}`}
                        onClick={() => pick(l.no)}
                        disabled={!question && phase !== "review"}
                        data-testid={`pr-line-${l.no}`}
                        data-sign={l.sign}
                      >
                        <span
                          className={`w-12 shrink-0 px-2 text-right text-[#57606a] select-none ${SIGN_COLOR[l.sign]}`}
                        >
                          {l.no}
                        </span>
                        <span
                          className={`w-8 shrink-0 text-center select-none ${l.sign === "+" ? "text-[#1a7f37]" : l.sign === "-" ? "text-[#b3261e]" : ""}`}
                        >
                          {l.sign === "-" ? "−" : l.sign}
                        </span>
                        <span className="pr-4 whitespace-pre">{l.code || " "}</span>
                      </button>
                    </li>
                    {/* 変わって いない 行を 押した とき */}
                    {phase === "review" && pickMiss === l.no && (
                      <li
                        className="bg-[#a3352c] px-3 py-1.5 text-lg leading-[2] font-extrabold text-white"
                        role="status"
                        data-testid="pr-review-pick-miss"
                      >
                        <RubyText text={t("pr.review.pick")} />
                      </li>
                    )}
                    {/* 行の コメントを 書く 所（GitHub の レビューの 形） */}
                    {chosen && review && (
                      <li
                        className="flex flex-col gap-2 border-y border-[#d0d7de] bg-[#f6f8fa] p-3"
                        data-testid="pr-review-box"
                      >
                        <p className="text-base font-extrabold text-[#57606a]">
                          💬 <RubyText text={t("pr.review.line", { no: l.no })} />
                        </p>
                        <p className="text-base font-bold text-[#57606a]">
                          ✏️ <RubyText text={review.frame} />
                        </p>
                        <textarea
                          value={ask}
                          onChange={(e) => setAsk(e.target.value)}
                          rows={2}
                          maxLength={REVIEW_MAX}
                          aria-label={t("ticket.write")}
                          className="rounded-xl border-2 border-[#d0d7de] bg-white px-3 py-2 text-xl font-bold focus:border-[#0969da] focus:outline-none"
                          data-testid="pr-review-input"
                        />
                        {rv && !rv.passed && (
                          <div
                            className="rounded-xl bg-[#a3352c] px-3 py-2 text-lg leading-[2] font-extrabold text-white"
                            role="status"
                            data-testid="pr-review-miss"
                            data-polite={rv.polite}
                            data-question={rv.question}
                          >
                            <p>
                              {rv.polite ? "○" : "✕"} <RubyText text={t("pr.review.politeOk")} />
                              {"　"}
                              {rv.question ? "○" : "✕"}{" "}
                              <RubyText text={t("pr.review.questionOk")} />
                            </p>
                            <p>
                              <RubyText
                                text={t(
                                  rv.polite ? "pr.review.notQuestion" : "pr.review.notPolite",
                                )}
                              />
                            </p>
                            <p className="text-sm font-bold">
                              <RubyText
                                text={t(rv.source === "ai" ? "wrap.byAi" : "wrap.byRule")}
                              />
                            </p>
                          </div>
                        )}
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            className="min-h-11 rounded-xl border border-[#d0d7de] bg-white px-4 text-base font-extrabold text-[#1f2328] hover:bg-[#eaeef2]"
                            onClick={() => {
                              setLine(null);
                              setRv(null);
                            }}
                            data-testid="pr-review-cancel"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            className="min-h-11 rounded-xl bg-[#1f883d] px-4 text-base font-extrabold text-white hover:bg-[#1a7f37] disabled:opacity-50"
                            disabled={ask.trim().length === 0 || judging}
                            onClick={() => void sendAsk()}
                            data-testid="pr-review-send"
                          >
                            {judging ? "…" : "Add single comment"}
                          </button>
                        </div>
                      </li>
                    )}
                    {/* 送った 行の コメントと、ヘンディさんの 返事 */}
                    {asked?.line === l.no && (
                      <li
                        className="flex flex-col gap-2 border-y border-[#d0d7de] bg-[#f6f8fa] p-3"
                        data-testid="pr-review-thread"
                      >
                        <CommentRow who="me" name={me} text={asked.text} />
                        <div data-testid="pr-review-reply">
                          <CommentRow
                            who={pull.author}
                            name={name(pull.author)}
                            text={asked.reply}
                          />
                        </div>
                      </li>
                    )}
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

      {merged && (
        <footer className="flex justify-end border-t border-[#d0d7de] bg-[#f6f8fa] p-3">
          <button
            type="button"
            className="btn btn-primary min-h-14 px-8 text-xl"
            onClick={onDone}
            data-testid="pr-done"
          >
            <RubyText text={t("ticket.next")} />
          </button>
        </footer>
      )}
    </div>
  );
}

function CommentRow({ who, name, text }: { who: string; name: string; text: string }) {
  return (
    <div className="flex items-start gap-3" data-testid="pr-comment-item">
      <Avatar who={who} />
      <div className="min-w-0 flex-1 overflow-hidden rounded-xl border border-[#d0d7de]">
        <p className="border-b border-[#d0d7de] bg-[#f6f8fa] px-3 py-1 text-base font-extrabold">
          <RubyText text={name} />
        </p>
        <p className="px-3 py-2 text-xl leading-[2.1] font-bold break-words">
          <RubyText text={text} />
        </p>
      </div>
    </div>
  );
}
