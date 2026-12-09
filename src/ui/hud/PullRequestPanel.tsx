import { Fragment, useEffect, useState } from "react";
import { judgeReviewQuestion } from "@/lib/ai/decisions";
import { playSfx } from "@/lib/audio";
import { judgePullLine, PULL_REQUESTS, REVIEW_MAX, type ReviewJudgeResult } from "@/lib/pullreqs";
import { useGame, useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { fixedIssueNo, judgeTicketComment, useMyIssues } from "@/lib/tickets";
import { RubyText } from "@/ui/RubyText";
import {
  GhBranches,
  GhComment as CommentRow,
  GhDiffRow,
  GhFilesHead,
  GhTopBar,
  VerdictBox,
} from "@/ui/hud/GitHubParts";
import {
  GH_ASK,
  GH_BOX,
  GH_BTN,
  GH_FOOTER,
  GH_FRAME,
  GH_LABEL,
  GH_LEAD,
  GH_LEAD_DONE,
  GH_META,
  GH_STATE,
  GH_TEXTAREA,
  GH_WRITE,
  LINE_MARK,
} from "@/ui/hud/github-style";

type Phase = "read" | "review" | "comment" | "approve" | "merged";
type Verdict = { ok: boolean; no: number };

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
      className={`${GH_FRAME} h-full max-h-[900px] w-full max-w-5xl`}
      data-testid="pullreq"
      data-phase={phase}
      data-step={step}
    >
      {/* 上の 帯（リポジトリの 名前）と タブ */}
      <GhTopBar repo={pull.repo} prCount={merged ? 0 : 1} />

      {/* 今 する こと */}
      <p className={merged ? GH_LEAD_DONE : GH_LEAD} role="status" data-testid="pr-lead">
        {merged ? "🎉" : "👉"} <RubyText text={lead} />
      </p>

      <div className="soft-scroll flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 sm:p-4 lg:overflow-hidden">
        {/* 題・状態・ブランチ・つながって いる イシュー */}
        <h3 className="text-2xl leading-[2.1] font-extrabold">
          <RubyText text={pull.title} />{" "}
          <span className="text-cocoa font-bold" data-testid="pr-no">
            #{prNo}
          </span>
        </h3>
        <p className={`${GH_META} text-base font-bold`}>
          <span
            className={merged ? GH_STATE.merged : GH_STATE.open}
            data-testid="pr-state"
            data-state={merged ? "merged" : "open"}
          >
            {merged ? "✔ Merged" : "● Open"}
          </span>
          <GhBranches base={pull.base} branch={pull.branch} />
          <span className={`${GH_LABEL} pill-coral`}>bug</span>
          <span className="text-lg leading-[2]" data-testid="pr-issue">
            🔗 <RubyText text={t("pr.issue", { no: issueNo })} />
          </span>
        </p>

        {/* 広い 画面では 2列: 左 = 説明・質問・コメント／右 = 変わった 所（質問と コードを 同時に 見られる） */}
        <div className="grid gap-3 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
          <div className="soft-scroll flex flex-col gap-3 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
            {/* 説明（プルリクエストを 作った 人の 文） */}
            <CommentRow who={pull.author} name={name(pull.author)} text={pull.body} />

            {/* 読む 確認（答えの 行を 押す） */}
            {question && (
              <div className={GH_ASK}>
                <p className="pill pill-amber text-sm leading-[1.9]">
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
              <VerdictBox ok={verdict.ok} data-testid="pr-verdict" data-ok={verdict.ok}>
                <RubyText text={verdict.ok ? t("pr.ok") : (question?.miss ?? "")} />
              </VerdictBox>
            )}

            {/* 行の コメント: どこを 押すか */}
            {phase === "review" && review && (
              <div className={GH_ASK} data-testid="pr-review-how">
                <p className="text-xl leading-[2.1] font-extrabold">
                  👉 <RubyText text={review.ask} />
                </p>
                <p className="text-base leading-[2] font-bold">
                  ✏️ <RubyText text={review.frame} />
                </p>
              </div>
            )}
            {asked && (
              <VerdictBox ok={true} data-testid="pr-review-ok">
                <RubyText text={t("pr.review.ok")} />
              </VerdictBox>
            )}

            {/* レビューの コメント（自分で 書く） */}
            {phase === "comment" && (
              <div className={GH_WRITE}>
                <p className="text-cocoa text-base leading-[2] font-bold">
                  ✏️ <RubyText text={pull.comment.frame} />
                </p>
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={2}
                  maxLength={80}
                  aria-label={t("ticket.write")}
                  className={GH_TEXTAREA}
                  data-testid="pr-input"
                />
                {miss && (
                  <VerdictBox ok={false} data-testid="pr-miss">
                    <RubyText text={pull.comment.miss} />
                  </VerdictBox>
                )}
                <button
                  type="button"
                  className={`${GH_BTN} self-end`}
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
                className={`${GH_BTN} self-end`}
                onClick={approve}
                data-testid="pr-approve"
              >
                ✔ Approve
              </button>
            )}
            {merged && (
              <>
                <p className={`${GH_STATE.open} self-start`}>✔ Approved</p>
                <CommentRow
                  who={pull.reply.who}
                  name={name(pull.reply.who)}
                  text={pull.reply.text}
                />
              </>
            )}
          </div>
          {/* 変わった 所（Files changed） */}
          <section
            className={`${GH_BOX} soft-scroll self-start lg:max-h-full lg:w-full lg:overflow-y-auto`}
          >
            <GhFilesHead file={pull.file} diff={pull.diff} />
            <ol className="overflow-x-auto" data-testid="pr-diff">
              {pull.diff.map((l) => {
                const picked = verdict?.no === l.no;
                const chosen = phase === "review" && line === l.no;
                const mark = picked
                  ? verdict.ok
                    ? LINE_MARK.ok
                    : LINE_MARK.ng
                  : chosen
                    ? LINE_MARK.chosen
                    : "";
                return (
                  <Fragment key={l.no}>
                    <li>
                      <GhDiffRow
                        line={l}
                        mark={mark}
                        onClick={() => pick(l.no)}
                        disabled={!question && phase !== "review"}
                        testId={`pr-line-${l.no}`}
                      />
                    </li>
                    {/* 変わって いない 行を 押した とき */}
                    {phase === "review" && pickMiss === l.no && (
                      <li className="border-line bg-paper-2 border-y-2 p-2">
                        <VerdictBox ok={false} data-testid="pr-review-pick-miss">
                          <RubyText text={t("pr.review.pick")} />
                        </VerdictBox>
                      </li>
                    )}
                    {/* 行の コメントを 書く 所（GitHub の レビューの 形） */}
                    {chosen && review && (
                      <li
                        className="border-line bg-paper-2 flex flex-col gap-2 border-y-2 p-3"
                        data-testid="pr-review-box"
                      >
                        <p className="text-cocoa text-base font-extrabold">
                          💬 <RubyText text={t("pr.review.line", { no: l.no })} />
                        </p>
                        <p className="text-cocoa text-base font-bold">
                          ✏️ <RubyText text={review.frame} />
                        </p>
                        <textarea
                          value={ask}
                          onChange={(e) => setAsk(e.target.value)}
                          rows={2}
                          maxLength={REVIEW_MAX}
                          aria-label={t("ticket.write")}
                          className={GH_TEXTAREA}
                          data-testid="pr-review-input"
                        />
                        {rv && !rv.passed && (
                          <VerdictBox
                            ok={false}
                            data-testid="pr-review-miss"
                            data-polite={rv.polite}
                            data-question={rv.question}
                          >
                            <p className="text-ink flex flex-wrap gap-x-4">
                              <span>
                                {rv.polite ? "○" : "✕"} <RubyText text={t("pr.review.politeOk")} />
                              </span>
                              <span>
                                {rv.question ? "○" : "✕"}{" "}
                                <RubyText text={t("pr.review.questionOk")} />
                              </span>
                            </p>
                            <p>
                              <RubyText
                                text={t(
                                  rv.polite ? "pr.review.notQuestion" : "pr.review.notPolite",
                                )}
                              />
                            </p>
                            <p className="text-cocoa text-sm font-bold">
                              <RubyText
                                text={t(rv.source === "ai" ? "wrap.byAi" : "wrap.byRule")}
                              />
                            </p>
                          </VerdictBox>
                        )}
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            className="btn btn-sub min-h-11 px-4 text-base"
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
                            className="btn btn-primary min-h-11 px-4 text-base"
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
                        className="border-line bg-paper-2 flex flex-col gap-2 border-y-2 p-3"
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
            <p className="border-line bg-paper-3 text-cocoa border-t-2 px-3 py-1 text-base leading-[2] font-bold">
              <RubyText text={t("pr.legend")} />
            </p>
          </section>
        </div>
      </div>

      {merged && (
        <footer className={GH_FOOTER}>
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
