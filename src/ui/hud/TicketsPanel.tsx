import { useEffect, useRef, useState } from "react";
import type { TicketBoard } from "@/content/schema";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { useGame } from "@/lib/store";
import { fill, t } from "@/lib/t";
import {
  fixedIssueNo,
  hitsReject,
  judgeTicketComment,
  myIssueTitle,
  TICKET_BOARDS,
  useMyIssues,
  type IssueDraft,
} from "@/lib/tickets";
import { useIssueNotices } from "@/lib/issue-notices";
import { TALK_STUCK_AFTER } from "@/lib/talk-feedback";
import { usePlay } from "@/stages/play-store";
import { GlossChips } from "@/ui/GlossChips";
import { RubyParts, RubyText } from "@/ui/RubyText";
import { useRubySegments } from "@/ui/use-ruby-segments";
import { HintLadder } from "@/ui/hud/HintLadder";
import { Avatar } from "@/ui/hud/NMChat";

type Phase = "open" | "edit" | "comment" | "estimate" | "close" | "done";
type Comment = TicketBoard["reply"];
type Edit = NonNullable<Comment["edit"]>;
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

const LABEL_COLOR: Record<string, string> = {
  bug: "bg-[#b3261e]",
  task: "bg-[#1f5fbf]",
  design: "bg-[#7a3fb5]",
};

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
  /** 反対の 意味の ことばが 入って いた（rejectMiss を 出す）。 */
  const [rejected, setRejected] = useState(false);
  /** コメントが 通らなかった 回数（3回で 見本を 出す）。 */
  const [fails, setFails] = useState(0);
  /** edit の 段: 直す 欄の 中身（null = まだ 行を 押して いない）・判定・ちがう 行を 押した。 */
  const [editValue, setEditValue] = useState<string | null>(null);
  const [editResult, setEditResult] = useState<"ok" | "fix" | null>(null);
  const [editMiss, setEditMiss] = useState(false);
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
    if (no === goal && phase === "open") setPhase(after("open"));
  };
  /** 直す 行を 押した（edit の ある 行が 正解）。 */
  const pickRow = (c: Comment) => {
    if (!board.edit || editValue !== null) return;
    logAnswer({
      kind: "choice",
      itemId: `ticket:${board.id}:edit-line`,
      label: board.edit.ask,
      answer: fill(c.text, vars),
      result: c.edit ? "ok" : "ng",
    });
    playSfx("click");
    setEditMiss(!c.edit);
    if (c.edit) setEditValue(c.edit.number);
  };
  const sendEdit = (edit: Edit) => {
    const value = (editValue ?? "").normalize("NFKC").trim();
    const ok = value === edit.want;
    logAnswer({
      kind: "write",
      itemId: `ticket:${board.id}:edit`,
      label: board.edit?.ask ?? "",
      answer: value,
      result: ok ? "ok" : "ng",
    });
    playSfx(ok ? "ok" : "click");
    setEditResult(ok ? "ok" : "fix");
    if (ok) setPhase(after("edit"));
  };
  const send = () => {
    const commentOk = judgeTicketComment(text, board.comment.keywords, board.comment.reject);
    logAnswer({
      kind: "write",
      itemId: `ticket:${board.id}:comment`,
      label: board.comment.ask,
      answer: text,
      result: commentOk ? "ok" : "ng",
    });
    if (!commentOk) {
      playSfx("click");
      setRejected(hitsReject(text, board.comment.reject));
      setMiss(true);
      setFails((n) => n + 1);
      return;
    }
    playSfx("ok");
    setMiss(false);
    setAdded([{ who: "me", text: text.trim() }, board.reply]);
    useIssueNotices
      .getState()
      .add({ id: `${board.id}:${goal}:comment`, no: goal, who: board.reply.who });
    setText("");
    setPhase(after("comment"));
  };
  const sendEstimate = () => {
    const est = board.estimate;
    if (!est || hours === null) return;
    const reasonOk = hours <= est.max && judgeTicketComment(text, est.keywords);
    logAnswer({
      kind: "write",
      itemId: `ticket:${board.id}:estimate`,
      label: est.ask,
      answer: `${t("ticket.estimateLine", { h: hours })} ${text}`,
      result: reasonOk ? "ok" : "ng",
    });
    if (hours > est.max) {
      playSfx("click");
      setEstMiss("long");
      return;
    }
    if (!reasonOk) {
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
    useIssueNotices
      .getState()
      .add({ id: `${board.id}:${goal}:estimate`, no: goal, who: est.reply.who });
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
      : phase === "edit" && board.edit
        ? board.edit.ask
        : phase === "comment"
          ? board.comment.ask
          : phase === "estimate" && board.estimate
            ? board.estimate.ask
            : phase === "close"
              ? t("ticket.lead.close")
              : t("ticket.lead.done");

  return (
    <div
      className="pop flex h-full max-h-[900px] w-full max-w-5xl flex-col overflow-hidden rounded-[24px] border-[3px] border-[#e6d4b3] bg-white text-[#1f2328] shadow-2xl"
      data-testid="tickets"
      data-phase={phase}
    >
      {/* 上の 帯（リポジトリの 名前） */}
      <header className="flex flex-wrap items-center gap-3 bg-[#24292f] px-4 py-2.5 text-white">
        <span aria-hidden className="text-2xl">
          🐙
        </span>
        <p className="text-lg font-extrabold" data-testid="ticket-repo">
          {board.repo}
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
        <span className="border-b-[3px] border-[#fd8c73] px-3 py-2 font-extrabold">
          Issues{" "}
          <span className="rounded-full bg-[#d0d7de] px-2 text-sm">
            {issues.filter((i) => stateOf(i.no, i.state) === "open").length}
          </span>
        </span>
        <span className="px-3 py-2 text-[#57606a]">Pull requests</span>
      </nav>

      {/* 今 する こと */}
      <p
        className={`px-4 py-2 text-xl leading-[2.1] font-extrabold text-white ${phase === "done" ? "bg-[#1f7a55]" : "bg-[#8f6626]"}`}
        role="status"
        data-testid="ticket-lead"
      >
        {phase === "done" ? "🎉" : "👉"} <RubyText text={lead} />
      </p>

      <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
        {!issue ? (
          <ul
            className="overflow-hidden rounded-xl border border-[#d0d7de]"
            data-testid="ticket-list"
          >
            {issues.map((i) => {
              const st = stateOf(i.no, i.state);
              return (
                <li key={i.no} className="border-b border-[#d0d7de] last:border-b-0">
                  <button
                    type="button"
                    className={`flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left transition hover:bg-[#f6f8fa] ${i.no === goal && phase === "open" ? "bg-[#fff8dc]" : ""}`}
                    onClick={() => open(i.no)}
                    data-testid={`ticket-row-${i.no}`}
                    data-state={st}
                    data-own={i.body ? "true" : undefined}
                  >
                    <StateDot state={st} />
                    <span className="text-xl leading-[2.1] font-extrabold">
                      <RubyText text={i.title} />
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-sm font-extrabold text-white ${LABEL_COLOR[i.label] ?? "bg-[#57606a]"}`}
                    >
                      {i.label}
                    </span>
                    {i.priority && <PriorityChip priority={i.priority} />}
                    {i.mine && (
                      <span className="rounded-full bg-[#8f6626] px-2.5 py-0.5 text-sm font-extrabold text-white">
                        👤 {vars.nickname}
                      </span>
                    )}
                    <span className="ml-auto text-base font-bold text-[#57606a]">
                      #{i.no} 💬 {i.comments.length + (i.no === goal ? added.length : 0)}
                    </span>
                  </button>
                </li>
              );
            })}
            <li className="px-3 py-2">
              <GlossChips texts={issues.map((i) => i.title)} />
            </li>
          </ul>
        ) : (
          <div className="flex flex-col gap-3" data-testid="ticket-detail" data-no={issue.no}>
            <button
              type="button"
              className="self-start rounded-full border border-[#d0d7de] bg-[#f6f8fa] px-4 py-1.5 text-base font-extrabold hover:bg-[#eaeef2]"
              onClick={() => setOpenNo(null)}
              data-testid="ticket-back"
            >
              ← <RubyText text={t("ticket.back")} />
            </button>
            <h3 className="text-2xl leading-[2.1] font-extrabold">
              <RubyText text={issue.title} />{" "}
              <span className="font-bold text-[#57606a]">#{issue.no}</span>
            </h3>
            <p className="flex items-center gap-2 border-b border-[#d0d7de] pb-3">
              <StateBadge state={stateOf(issue.no, issue.state)} />
              {issue.priority && <PriorityChip priority={issue.priority} />}
            </p>
            {issue.body && (
              <div className="flex items-start gap-3" data-testid="ticket-body">
                <Avatar who="me" />
                <div className="min-w-0 flex-1 overflow-hidden rounded-xl border border-[#d0d7de]">
                  <p className="border-b border-[#d0d7de] bg-[#f6f8fa] px-3 py-1 text-base leading-[2.2] font-extrabold">
                    <RubyText text={vars.nickname} />{" "}
                    <span className="inline-block rounded-full bg-[#8f6626] px-2.5 pt-1 text-sm leading-[2] text-white">
                      <RubyText text={t("issue.mine")} />
                    </span>
                  </p>
                  <dl className="flex flex-col gap-1 px-3 py-2">
                    {BODY_ROWS.map(([key, field]) => (
                      <div key={field}>
                        <dt className="text-base font-extrabold text-[#57606a]">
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
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#57606a] text-xl font-extrabold text-white"
                    >
                      T
                    </span>
                  )}
                  {(() => {
                    const editing = isGoal && phase === "edit";
                    const open = editing && c.edit !== undefined && editValue !== null;
                    const fixed = c.edit !== undefined && editResult === "ok";
                    const press = editing && !open;
                    return (
                      <div
                        className={`min-w-0 flex-1 overflow-hidden rounded-xl border border-[#d0d7de] ${press ? "cursor-pointer hover:border-[#0969da] hover:bg-[#f6f8fa]" : ""}`}
                        {...(press
                          ? {
                              role: "button",
                              tabIndex: 0,
                              onClick: () => pickRow(c),
                              onKeyDown: (e: React.KeyboardEvent) => {
                                if (e.key !== "Enter" && e.key !== " ") return;
                                e.preventDefault();
                                pickRow(c);
                              },
                            }
                          : {})}
                        data-testid={editing ? `ticket-edit-row-${n}` : undefined}
                        data-hint-target={c.edit ? `ticket-comment-${c.edit.id}` : undefined}
                      >
                        <p className="border-b border-[#d0d7de] bg-[#f6f8fa] px-3 py-1 text-base font-extrabold">
                          <RubyText text={name(c.who)} />
                        </p>
                        <p className="px-3 py-2 text-xl leading-[2.1] font-bold break-words">
                          {c.edit && (open || fixed) ? (
                            <EditedLine
                              text={fill(c.text, vars)}
                              number={c.edit.number}
                              after={fixed ? c.edit.want : undefined}
                            >
                              <input
                                value={editValue ?? ""}
                                onChange={(e) => {
                                  setEditValue(e.target.value);
                                  setEditResult(null);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" && !e.nativeEvent.isComposing)
                                    sendEdit(c.edit!);
                                }}
                                inputMode="numeric"
                                maxLength={c.edit.max.length}
                                aria-label={t("ticket.write")}
                                className="mx-1 w-16 rounded-lg border-2 border-[#0969da] bg-white text-center"
                                data-testid="ticket-edit-input"
                              />
                            </EditedLine>
                          ) : (
                            <RubyText text={fill(c.text, vars)} />
                          )}
                        </p>
                        {open && (
                          <button
                            type="button"
                            className="mx-3 mb-2 min-h-11 rounded-xl bg-[#1f883d] px-6 text-lg font-extrabold text-white hover:bg-[#1a7f37] disabled:opacity-50"
                            disabled={(editValue ?? "").trim().length === 0}
                            onClick={() => sendEdit(c.edit!)}
                            data-testid="ticket-edit-ok"
                          >
                            <RubyText text={t("ticket.editOk")} />
                          </button>
                        )}
                        {c.edit && editResult && (
                          <p
                            className={`px-3 py-2 text-lg leading-[2] font-extrabold text-white ${editResult === "ok" ? "bg-[#1f7a55]" : "bg-[#a3352c]"}`}
                            role="status"
                            data-testid="ticket-edit-verdict"
                            data-ok={editResult === "ok"}
                          >
                            <RubyText text={editResult === "ok" ? c.edit.ok : c.edit.fix} />
                          </p>
                        )}
                      </div>
                    );
                  })()}
                </li>
              ))}
            </ol>

            {!isGoal && (
              <p
                className="rounded-xl bg-[#f6f8fa] px-3 py-2 text-lg leading-[2] font-bold"
                data-testid="ticket-not-goal"
              >
                <RubyText text={t(issue.body ? "issue.later" : "ticket.notMine")} />
              </p>
            )}

            {isGoal && phase === "edit" && board.edit && (
              <>
                {editMiss && (
                  <p
                    className="rounded-xl bg-[#a3352c] px-3 py-2 text-lg leading-[2] font-extrabold text-white"
                    role="status"
                    data-testid="ticket-edit-verdict"
                    data-ok="false"
                  >
                    <RubyText text={board.edit.miss} />
                  </p>
                )}
                <HintLadder ladder={board.edit.ladder} />
              </>
            )}

            {isGoal && phase === "comment" && (
              <div className="flex flex-col gap-2 rounded-xl border-2 border-[#8f6626] p-3">
                <p className="text-base font-bold text-[#57606a]">
                  ✏️ <RubyText text={board.comment.frame} />
                </p>
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={2}
                  maxLength={80}
                  aria-label={t("ticket.write")}
                  className="rounded-xl border-2 border-[#d0d7de] bg-white px-3 py-2 text-xl font-bold focus:border-[#1f883d] focus:outline-none"
                  data-testid="ticket-input"
                />
                {miss && (
                  <p
                    className="rounded-xl bg-[#a3352c] px-3 py-2 text-lg leading-[2] font-extrabold text-white"
                    role="status"
                    data-testid="ticket-miss"
                  >
                    <RubyText
                      text={
                        rejected && board.comment.rejectMiss
                          ? board.comment.rejectMiss
                          : board.comment.miss
                      }
                    />
                  </p>
                )}
                {fails >= TALK_STUCK_AFTER && board.comment.model && (
                  <p
                    className="rounded-xl border-2 border-[#e0a25a] bg-[#fff4e0] px-3 py-2 text-lg leading-[2] font-bold"
                    data-testid="ticket-model"
                  >
                    <RubyText text={`${t("talk.stuck.model")} ${board.comment.model}`} />
                  </p>
                )}
                <button
                  type="button"
                  className="min-h-12 self-end rounded-xl bg-[#1f883d] px-6 text-lg font-extrabold text-white hover:bg-[#1a7f37] disabled:opacity-50"
                  disabled={text.trim().length === 0}
                  onClick={send}
                  data-testid="ticket-send"
                >
                  Comment
                </button>
              </div>
            )}
            {isGoal && phase === "estimate" && board.estimate && (
              <div
                className="flex flex-col gap-2 rounded-xl border-2 border-[#8f6626] p-3"
                data-testid="ticket-estimate"
              >
                <p className="text-lg font-extrabold">
                  ⏱️ <RubyText text={t("ticket.estimateHours")} />
                </p>
                <div className="flex flex-wrap gap-2">
                  {board.estimate.hours.map((h) => (
                    <button
                      key={h}
                      type="button"
                      aria-pressed={hours === h}
                      className={`min-h-12 min-w-24 rounded-xl border-2 px-4 text-xl font-extrabold ${hours === h ? "border-[#0969da] bg-[#0969da] text-white" : "border-[#d0d7de] bg-white hover:bg-[#f6f8fa]"}`}
                      onClick={() => {
                        playSfx("click");
                        setHours(h);
                        setEstMiss(null);
                      }}
                      data-testid={`ticket-hours-${h}`}
                    >
                      <RubyText text={t("ticket.hoursUnit", { h })} />
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-lg font-extrabold">
                  ✏️ <RubyText text={t("ticket.estimateWhy")} />
                </p>
                <p className="text-base font-bold text-[#57606a]">
                  <RubyText text={board.estimate.frame} />
                </p>
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  rows={2}
                  maxLength={80}
                  aria-label={t("ticket.write")}
                  className="rounded-xl border-2 border-[#d0d7de] bg-white px-3 py-2 text-xl font-bold focus:border-[#1f883d] focus:outline-none"
                  data-testid="ticket-estimate-input"
                />
                {estMiss && (
                  <p
                    className="rounded-xl bg-[#a3352c] px-3 py-2 text-lg leading-[2] font-extrabold text-white"
                    role="status"
                    data-testid="ticket-estimate-miss"
                    data-miss={estMiss}
                  >
                    <RubyText
                      text={estMiss === "long" ? board.estimate.tooLong : board.estimate.miss}
                    />
                  </p>
                )}
                <button
                  type="button"
                  className="min-h-12 self-end rounded-xl bg-[#1f883d] px-6 text-lg font-extrabold text-white hover:bg-[#1a7f37] disabled:opacity-50"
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
                className="min-h-12 self-end rounded-xl bg-[#8250df] px-6 text-lg font-extrabold text-white hover:bg-[#6e40c9]"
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
        <footer className="flex justify-end border-t border-[#d0d7de] bg-[#f6f8fa] p-3">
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

/**
 * 直す 行の 文。数字の 所だけを 欄（children）に する。after が あれば、前の 数に 線を 引いて 新しい 数を 出す。
 * ふりがなは 文の 全部で 付けて から 分ける（分けて 付けると「10人」の 読みが かわる）。
 */
function EditedLine({
  text,
  number,
  after,
  children,
}: {
  text: string;
  number: string;
  after?: string;
  children: React.ReactNode;
}) {
  const parts = useRubySegments(text);
  const at = parts.findIndex((p) => !p.reading && p.text.includes(number));
  if (at < 0) return <RubyText text={text} />;
  const [head, ...tail] = parts[at]!.text.split(number);
  return (
    <span>
      <RubyParts parts={[...parts.slice(0, at), { text: head! }]} />
      {after === undefined ? (
        children
      ) : (
        <>
          <s className="text-[#8c959f]">{number}</s> <span className="text-[#1f7a4d]">{after}</span>
        </>
      )}
      <RubyParts parts={[{ text: tail.join(number) }, ...parts.slice(at + 1)]} />
    </span>
  );
}

/** 重要度の ラベル（GitHub の ラベルと 同じ 英語。high は 赤）。 */
export function PriorityChip({ priority }: { priority: string }) {
  const color =
    priority === "high" ? "bg-[#b3261e]" : priority === "middle" ? "bg-[#9a6700]" : "bg-[#57606a]";
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-sm font-extrabold text-white ${color}`}
      data-testid="ticket-priority"
      data-priority={priority}
    >
      priority: {priority}
    </span>
  );
}

function StateDot({ state }: { state: string }) {
  return (
    <span
      aria-hidden
      className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm font-extrabold text-white ${state === "open" ? "bg-[#1f883d]" : "bg-[#8250df]"}`}
    >
      {state === "open" ? "●" : "✔"}
    </span>
  );
}

function StateBadge({ state }: { state: string }) {
  return (
    <span
      className={`rounded-full px-3.5 py-1 text-base font-extrabold text-white ${state === "open" ? "bg-[#1f883d]" : "bg-[#8250df]"}`}
      data-testid="ticket-state"
      data-state={state}
    >
      {state === "open" ? "● Open" : "✔ Closed"}
    </span>
  );
}
