import { useEffect, useRef, useState } from "react";
import { playSfx } from "@/lib/audio";
import { useGame } from "@/lib/store";
import { fill, t } from "@/lib/t";
import {
  fixedIssueNo,
  judgeTicketComment,
  myIssueTitle,
  TICKET_BOARDS,
  useMyIssues,
  type IssueDraft,
} from "@/lib/tickets";
import { usePlay } from "@/stages/play-store";
import { RubyText } from "@/ui/RubyText";
import { Avatar } from "@/ui/hud/NMChat";
import { GhTopBar, VerdictBox } from "@/ui/hud/GitHubParts";
import {
  GH_BOX,
  GH_BOX_HEAD,
  GH_BTN,
  GH_BTN_GRAPE,
  GH_FOOTER,
  GH_FRAME,
  GH_LABEL,
  GH_LEAD,
  GH_LEAD_DONE,
  GH_META,
  GH_STATE,
  GH_TEXTAREA,
  GH_WRITE,
  LABEL_TONE,
} from "@/ui/hud/github-style";

type Phase = "open" | "comment" | "estimate" | "close" | "done";
type Comment = { who: string; text: string };
type View = {
  no: number;
  title: string;
  state: string;
  label: string;
  mine?: boolean;
  /** 学生が 報告書から 作った イシューの 本文（4つの 欄）。 */
  body?: IssueDraft;
  /** 重要度（本番の エラーで 学生が 選んだ もの。docs/design/09 §8）。 */
  priority?: string;
  comments: Comment[];
};

const BODY_ROWS = [
  ["tester.fieldWhere", "where"],
  ["tester.fieldAction", "action"],
  ["tester.fieldActual", "actual"],
  ["tester.fieldExpected", "expected"],
] as const;

/**
 * チケットの 画面（台本の panel "tickets"。docs/design/09_チケットと朝礼.md）。
 * アプリの 中の、GitHub の イシューの 形の 画面（tomy さん 2026-12-08「アプリの中の画面」）。
 * ボタンの 字（Issues・Open・Closed・Comment・Close issue）は、本物と 同じ 英語に する（仕事で そのまま 見る 字）。
 * する こと: 自分の イシューを 開く → コメントを 自分で 書く（選択式に しない）→ 終わったら 閉じる。
 * 判定は ぼかさない（足りない ときは、足りない ことを 書き、次に 書く ことを 1つ 添える）。
 * 見積もり（steps の "estimate"。§2-1）: 何時間 かかるかを 選び、理由を 1文で 書く。選んだ 時間は 台本の %hours% に なる。
 */
export function TicketsPanel({ boardId, onDone }: { boardId: string; onDone: () => void }) {
  const board = TICKET_BOARDS.find((b) => b.id === boardId) ?? TICKET_BOARDS[0]!;
  const nickname = useGame((s) => s.profile.nickname);
  const hoursVar = usePlay((s) => s.vars.hours);
  // %hours% は 見積もりで 選んだ 時間（途中から 始めた ときは 2時間）
  const vars = { nickname: nickname || t("ticket.you"), hours: hoursVar ?? "2" };
  const [openNo, setOpenNo] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase>("open");
  const [text, setText] = useState("");
  const [added, setAdded] = useState<Comment[]>([]);
  const [closed, setClosed] = useState(false);
  const [miss, setMiss] = useState(false);
  const [hours, setHours] = useState<number | null>(null);
  const [estMiss, setEstMiss] = useState<"long" | "reason" | null>(null);
  // 新しい コメント（ヘンディさんの 返事）が 画面の 下に かくれない ように、見える 所まで 動かす
  const lastRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (added.length > 0) lastRef.current?.scrollIntoView({ block: "nearest" });
  }, [added.length]);

  // 学生が テストの 報告書から 作った イシュー（docs/design/09_チケットと朝礼.md §2-3）。
  // 作って いない（途中の 場面から 始めた）ときは、データの イシューの まま。
  const myIssues = useMyIssues((s) => s.issues);
  const own = board.own && myIssues.length > 0 ? board.own : null;
  const goal = own ? (fixedIssueNo(myIssues, own.task, board.goal) ?? board.goal) : board.goal;
  const issues: View[] = own
    ? [
        ...board.issues.filter((i) => i.no !== board.goal),
        ...myIssues.map((m, n): View => {
          const no = board.goal + n;
          const data = board.issues.find((i) => i.no === board.goal);
          return {
            no,
            title: myIssueTitle(m),
            state: "open",
            label: "bug",
            mine: true,
            body: m.draft,
            priority: m.priority,
            comments:
              no === goal ? (data?.comments ?? []).filter((c) => c.who !== "me") : [own.wait],
          };
        }),
      ]
    : board.issues;

  const issue = issues.find((i) => i.no === openNo) ?? null;
  const isGoal = issue?.no === goal;
  const stateOf = (no: number, state: string) => (no === goal && closed ? "closed" : state);
  const name = (who: string) =>
    who === "me" ? vars.nickname : t(`speaker.${who}` as Parameters<typeof t>[0]);

  /** 次の 段（board.steps の 順）。 */
  const after = (p: Phase): Phase =>
    (board.steps[board.steps.indexOf(p as (typeof board.steps)[number]) + 1] as Phase) ?? "done";

  const open = (no: number) => {
    playSfx("click");
    setOpenNo(no);
    if (no === goal && phase === "open") setPhase("comment");
  };
  const send = () => {
    if (!judgeTicketComment(text, board.comment.keywords)) {
      playSfx("click");
      setMiss(true);
      return;
    }
    playSfx("ok");
    setMiss(false);
    setAdded([{ who: "me", text: text.trim() }, board.reply]);
    setText("");
    setPhase(after("comment"));
  };
  const sendEstimate = () => {
    const est = board.estimate;
    if (!est || hours === null) return;
    if (hours > est.max) {
      playSfx("click");
      setEstMiss("long");
      return;
    }
    if (!judgeTicketComment(text, est.keywords)) {
      playSfx("click");
      setEstMiss("reason");
      return;
    }
    playSfx("ok");
    setEstMiss(null);
    usePlay.setState((s) => ({ vars: { ...s.vars, hours: String(hours) } }));
    setAdded((a) => [
      ...a,
      { who: "me", text: `${t("ticket.estimateLine", { h: hours })} ${text.trim()}` },
      est.reply,
    ]);
    setText("");
    setPhase(after("estimate"));
  };
  const close = () => {
    playSfx("ok");
    setClosed(true);
    setPhase("done");
  };

  const lead =
    phase === "open"
      ? t("ticket.lead.open", { no: goal })
      : phase === "comment"
        ? board.comment.ask
        : phase === "estimate" && board.estimate
          ? board.estimate.ask
          : phase === "close"
            ? t("ticket.lead.close")
            : t("ticket.lead.done");

  return (
    <div
      className={`${GH_FRAME} h-full max-h-[900px] w-full max-w-5xl`}
      data-testid="tickets"
      data-phase={phase}
    >
      {/* 上の 帯（リポジトリの 名前）と タブ */}
      <GhTopBar
        repo={board.repo}
        repoTestId="ticket-repo"
        issueCount={issues.filter((i) => stateOf(i.no, i.state) === "open").length}
      />

      {/* 今 する こと */}
      <p
        className={phase === "done" ? GH_LEAD_DONE : GH_LEAD}
        role="status"
        data-testid="ticket-lead"
      >
        {phase === "done" ? "🎉" : "👉"} <RubyText text={lead} />
      </p>

      <div className="soft-scroll min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
        {!issue ? (
          <ul className={GH_BOX} data-testid="ticket-list">
            {issues.map((i) => {
              const st = stateOf(i.no, i.state);
              return (
                <li key={i.no} className="border-line border-b-2 last:border-b-0">
                  <button
                    type="button"
                    className={`hover:bg-paper-2 flex min-h-14 w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left transition ${i.no === goal && phase === "open" ? "bg-amber-soft" : ""}`}
                    onClick={() => open(i.no)}
                    data-testid={`ticket-row-${i.no}`}
                    data-state={st}
                    data-own={i.body ? "true" : undefined}
                  >
                    <StateDot state={st} />
                    <span className="text-xl leading-[2.1] font-extrabold">
                      <RubyText text={i.title} />
                    </span>
                    <span className={`${GH_LABEL} ${LABEL_TONE[i.label] ?? "pill-cocoa"}`}>
                      {i.label}
                    </span>
                    {i.priority && <PriorityChip priority={i.priority} />}
                    {i.mine && <span className={`${GH_LABEL} pill-amber`}>👤 {vars.nickname}</span>}
                    <span className="text-cocoa ml-auto text-base font-bold">
                      #{i.no} 💬 {i.comments.length + (i.no === goal ? added.length : 0)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="flex flex-col gap-3" data-testid="ticket-detail" data-no={issue.no}>
            <button
              type="button"
              className="btn btn-sub min-h-11 self-start px-4 py-1 text-base"
              onClick={() => setOpenNo(null)}
              data-testid="ticket-back"
            >
              ← <RubyText text={t("ticket.back")} />
            </button>
            <h3 className="text-2xl leading-[2.1] font-extrabold">
              <RubyText text={issue.title} />{" "}
              <span className="text-cocoa font-bold">#{issue.no}</span>
            </h3>
            <p className={GH_META}>
              <StateBadge state={stateOf(issue.no, issue.state)} />
              {issue.priority && <PriorityChip priority={issue.priority} />}
            </p>
            {issue.body && (
              <div className="flex items-start gap-3" data-testid="ticket-body">
                <Avatar who="me" />
                <div className={`min-w-0 flex-1 ${GH_BOX}`}>
                  <p className={`${GH_BOX_HEAD} leading-[2.2]`}>
                    <RubyText text={vars.nickname} />{" "}
                    <span className="pill pill-amber px-2.5 pt-1 text-sm leading-[2]">
                      <RubyText text={t("issue.mine")} />
                    </span>
                  </p>
                  <dl className="flex flex-col gap-1 px-3 py-2">
                    {BODY_ROWS.map(([key, field]) => (
                      <div key={field}>
                        <dt className="text-cocoa text-base font-extrabold">
                          ### <RubyText text={t(key)} />
                        </dt>
                        <dd className="text-xl leading-[2.1] font-bold break-words">
                          <RubyText text={issue.body![field].trim()} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>
            )}
            <ol className="flex flex-col gap-3">
              {[...issue.comments, ...(isGoal ? added : [])].map((c, n, all) => (
                <li
                  key={n}
                  ref={n === all.length - 1 ? lastRef : undefined}
                  className="flex items-start gap-3"
                  data-testid="ticket-comment-item"
                >
                  {c.who === "hendy" || c.who === "me" ? (
                    <Avatar who={c.who} />
                  ) : (
                    <span
                      aria-hidden
                      className="bg-cocoa-btn grid h-11 w-11 shrink-0 place-items-center rounded-xl text-xl font-extrabold text-white"
                    >
                      T
                    </span>
                  )}
                  <div className={`min-w-0 flex-1 ${GH_BOX}`}>
                    <p className={GH_BOX_HEAD}>
                      <RubyText text={name(c.who)} />
                    </p>
                    <p className="px-3 py-2 text-xl leading-[2.1] font-bold break-words">
                      <RubyText text={fill(c.text, vars)} />
                    </p>
                  </div>
                </li>
              ))}
            </ol>

            {!isGoal && (
              <p
                className="cream-box rounded-2xl px-3 py-2 text-lg leading-[2] font-bold"
                data-testid="ticket-not-goal"
              >
                <RubyText text={t(issue.body ? "issue.later" : "ticket.notMine")} />
              </p>
            )}

            {isGoal && phase === "comment" && (
              <div className={GH_WRITE}>
                <p className="text-cocoa text-base leading-[2] font-bold">
                  ✏️ <RubyText text={board.comment.frame} />
                </p>
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={2}
                  maxLength={80}
                  aria-label={t("ticket.write")}
                  className={GH_TEXTAREA}
                  data-testid="ticket-input"
                />
                {miss && (
                  <VerdictBox ok={false} data-testid="ticket-miss">
                    <RubyText text={board.comment.miss} />
                  </VerdictBox>
                )}
                <button
                  type="button"
                  className={`${GH_BTN} self-end`}
                  disabled={text.trim().length === 0}
                  onClick={send}
                  data-testid="ticket-send"
                >
                  Comment
                </button>
              </div>
            )}
            {isGoal && phase === "estimate" && board.estimate && (
              <div className={GH_WRITE} data-testid="ticket-estimate">
                <p className="text-lg leading-[2] font-extrabold">
                  ⏱️ <RubyText text={t("ticket.estimateHours")} />
                </p>
                <div className="flex flex-wrap gap-2.5 pb-1">
                  {board.estimate.hours.map((h) => (
                    <button
                      key={h}
                      type="button"
                      aria-pressed={hours === h}
                      className={`btn min-h-12 min-w-24 px-4 text-xl ${hours === h ? "btn-teal ring-sun ring-4" : "btn-sub"}`}
                      onClick={() => {
                        playSfx("click");
                        setHours(h);
                        setEstMiss(null);
                      }}
                      data-testid={`ticket-hours-${h}`}
                    >
                      {hours === h && <span aria-hidden>✓</span>}
                      <RubyText text={t("ticket.hoursUnit", { h })} />
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-lg leading-[2] font-extrabold">
                  ✏️ <RubyText text={t("ticket.estimateWhy")} />
                </p>
                <p className="text-cocoa text-base leading-[2] font-bold">
                  <RubyText text={board.estimate.frame} />
                </p>
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={2}
                  maxLength={80}
                  aria-label={t("ticket.write")}
                  className={GH_TEXTAREA}
                  data-testid="ticket-estimate-input"
                />
                {estMiss && (
                  <VerdictBox ok={false} data-testid="ticket-estimate-miss" data-miss={estMiss}>
                    <RubyText
                      text={estMiss === "long" ? board.estimate.tooLong : board.estimate.miss}
                    />
                  </VerdictBox>
                )}
                <button
                  type="button"
                  className={`${GH_BTN} self-end`}
                  disabled={hours === null || text.trim().length === 0}
                  onClick={sendEstimate}
                  data-testid="ticket-estimate-send"
                >
                  Comment
                </button>
              </div>
            )}
            {isGoal && phase === "close" && (
              <button
                type="button"
                className={`${GH_BTN_GRAPE} self-end`}
                onClick={close}
                data-testid="ticket-close"
              >
                ✔ Close issue
              </button>
            )}
          </div>
        )}
      </div>

      {phase === "done" && (
        <footer className={GH_FOOTER}>
          <button
            type="button"
            className="btn btn-primary min-h-14 px-8 text-xl"
            onClick={onDone}
            data-testid="ticket-done"
          >
            <RubyText text={t("ticket.next")} />
          </button>
        </footer>
      )}
    </div>
  );
}

/** 重要度の ラベル（GitHub の ラベルと 同じ 英語。high は 赤）。 */
export function PriorityChip({ priority }: { priority: string }) {
  const color =
    priority === "high" ? "pill-coral" : priority === "middle" ? "pill-amber" : "pill-cocoa";
  return (
    <span className={`${GH_LABEL} ${color}`} data-testid="ticket-priority" data-priority={priority}>
      priority: {priority}
    </span>
  );
}

function StateDot({ state }: { state: string }) {
  return (
    <span
      aria-hidden
      className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-extrabold text-white ${state === "open" ? "bg-leaf-btn" : "bg-grape-btn"}`}
    >
      {state === "open" ? "●" : "✔"}
    </span>
  );
}

function StateBadge({ state }: { state: string }) {
  return (
    <span
      className={state === "open" ? GH_STATE.open : GH_STATE.closed}
      data-testid="ticket-state"
      data-state={state}
    >
      {state === "open" ? "● Open" : "✔ Closed"}
    </span>
  );
}
