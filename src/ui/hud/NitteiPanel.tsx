import { useMemo, useState } from "react";
import type { NitteiCell, NitteiTask } from "@/content/schema";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import {
  busyAt,
  cellKey,
  formatCell,
  gameYear,
  judgeReply,
  NITTEI_TASKS,
  nitteiOutcome,
  useNittei,
  type ReplyJudge,
} from "@/lib/nittei";
import { useGame } from "@/lib/store";
import { spliceReply } from "@/lib/smart-reply";
import { fill, t } from "@/lib/t";
import { playActions } from "@/stages/play-store";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { NitteiCalendar } from "@/ui/hud/NitteiCalendar";

/**
 * 会議の 日を 決める（台本の panel "nittei"。mode「id:find」「id:sample」「id:yamada」「id:reply」。docs/design/09_チケットと朝礼.md §13）。
 * - find: 予定の 表で、2人とも 空いて いる こまを 3つ 押す（読む 確認なので 押す 形。まちがいは「不正解です」＋ 予定の 名前）。
 * - sample: ヘンディさんの 見本の メール。部分ごとに 名前の 札。件名・宛名・候補日には「なぜ？」（content/whys.json）。
 * - yamada: 架空の 山田さんの メール（件名なし・「いつが いいですか？」だけ）→ 山本社長が 2回 書き直す。
 * - reply: 山本社長の 返事（学生の 候補日で 変わる: 1つ えらぶ・のこりを えらぶ・ほかの 日を 聞く。§13-8）→ 表で その こまを 押して 予定に 入れる → 1行の 返信を 自分で 書く。
 * 見つけた こま・予定に 入れた こまは、3D の かべの 画面にも 出る（useNittei）。
 */
export function NitteiPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  const [id, step] = mode.split(":");
  const task = NITTEI_TASKS.find((x) => x.id === id) ?? NITTEI_TASKS[0]!;
  const year = useMemo(() => gameYear(), []);
  return (
    <div
      className="pop flex h-[min(96vh,var(--panel-h),700px)] w-full max-w-6xl flex-col overflow-hidden rounded-[24px] border-[3px] border-[#c9d6e3] bg-white text-[#1f2328] shadow-2xl"
      data-testid="nittei"
      data-step={step}
    >
      {step === "sample" ? (
        <Sample task={task} year={year} onDone={onDone} />
      ) : step === "yamada" ? (
        <Yamada task={task} onDone={onDone} />
      ) : step === "reply" ? (
        <Reply task={task} year={year} onDone={onDone} />
      ) : (
        <Find task={task} year={year} onDone={onDone} />
      )}
    </div>
  );
}

function Header({ icon, title }: { icon: string; title: string }) {
  return (
    <header className="flex items-center gap-3 bg-[#1d3557] px-4 py-2 text-white">
      <span aria-hidden className="text-2xl">
        {icon}
      </span>
      <span className="text-lg font-extrabold">
        <RubyText text={title} />
      </span>
    </header>
  );
}

function Ask({ text }: { text: string }) {
  return (
    <p className="border-b border-[#d0d7de] bg-[#eef4fa] px-4 py-0.5 text-lg font-extrabold">
      <GlossText text={text} />
    </p>
  );
}

function Footer({ children }: { children: React.ReactNode }) {
  return (
    <footer className="flex min-h-[4.5rem] items-center justify-end gap-3 border-t-2 border-[#d0d7de] bg-[#f6f8fa] px-4 py-1.5">
      {children}
    </footer>
  );
}

function NextButton({ onDone, disabled = false }: { onDone: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      className="btn btn-primary"
      disabled={disabled}
      onClick={onDone}
      data-testid="nittei-next"
    >
      <RubyText text={t("hud.next")} />
    </button>
  );
}

/** 予定の 表で 空いて いる こまを さがす。 */
function Find({ task, year, onDone }: { task: NitteiTask; year: number; onDone: () => void }) {
  const found = useNittei((s) => s.found);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const done = found.length >= task.need;
  const press = (cell: NitteiCell) => {
    if (done) return;
    const key = cellKey(cell);
    const busy = busyAt(task, cell);
    if (!found.includes(key)) {
      // 先生の 画面へ: 押した こまが 空いて いるか（もう 見つけた こまを 押しなおした ときは 記録しない）
      logAnswer({
        kind: "choice",
        itemId: `nittei:${task.id}:find`,
        label: task.find.ask,
        answer: formatCell(task, task.weekAfter, cell, year),
        result: busy.length > 0 ? "ng" : "ok",
      });
    }
    if (busy.length > 0) {
      setMsg({
        ok: false,
        text: `${t("nittei.wrongBusy", { who: busy[0]!.name, what: busy[0]!.what })} ${task.find.hint}`,
      });
      playSfx("ng");
      return;
    }
    if (found.includes(key)) {
      setMsg({ ok: false, text: t("nittei.already") });
      return;
    }
    const next = [...found, key];
    useNittei.setState({ found: next });
    setMsg({ ok: true, text: next.length >= task.need ? task.find.done : t("nittei.correct") });
    playSfx("ok");
  };
  return (
    <>
      <Header icon="📅" title={task.title} />
      <Ask text={task.find.ask} />
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
        <NitteiCalendar task={task} year={year} found={found} onCell={press} />
      </div>
      <Footer>
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <p className="shrink-0 font-extrabold" data-testid="nittei-count">
            <RubyText text={t("nittei.found")} />{" "}
            <span className="text-2xl text-[#1f7a4d]">
              {Math.min(found.length, task.need)} / {task.need}
            </span>
          </p>
          {msg && (
            <p
              className={`min-w-0 font-extrabold ${msg.ok ? "text-[#1f7a4d]" : "text-[#b03a2e]"}`}
              data-testid="nittei-verdict"
              data-ok={msg.ok ? "true" : "false"}
            >
              <GlossText text={msg.text} />
            </p>
          )}
        </div>
        <NextButton onDone={onDone} disabled={!done} />
      </Footer>
    </>
  );
}

const PART_COLOR: Record<string, string> = {
  kenmei: "bg-[#5a46a3]",
  atena: "bg-[#b8336a]",
  aisatsu: "bg-[#2f7d6d]",
  nanori: "bg-[#2f6aa3]",
  yoken: "bg-[#8f5616]",
  kouho: "bg-[#1f7a4d]",
  musubi: "bg-[#6b4b9a]",
  shomei: "bg-[#57606a]",
};

/** 見本の メール（形だけを 読む）。 */
function Sample({ task, year, onDone }: { task: NitteiTask; year: number; onDone: () => void }) {
  const s = task.sample;
  const kenmei = s.parts.find((p) => p.part === "kenmei")?.lines?.[0] ?? "";
  return (
    <>
      <Header icon="✉️" title={t("nittei.sampleTitle")} />
      <Ask text={s.ask} />
      <div className="min-h-0 flex-1 overflow-y-auto bg-[#f6f8fa] px-4 py-2">
        <article
          className="overflow-hidden rounded-xl border border-[#d0d7de] bg-white"
          data-testid="nittei-sample"
        >
          <dl className="grid grid-cols-[auto_1fr] gap-x-2 border-b border-[#eaeef2] px-3 py-1 text-sm font-bold">
            <dt className="text-[#57606a]">
              <RubyText text={t("mail.fromLabel")} />
            </dt>
            <dd>
              <RubyText text={s.who} /> &lt;{s.address}&gt;
            </dd>
            <dt className="text-[#57606a]">
              <RubyText text={t("mail.toLabel")} />
            </dt>
            <dd>
              <RubyText text={task.reply.who} /> &lt;{task.reply.address}&gt;
            </dd>
          </dl>
          <ol className="flex flex-col">
            {s.parts.map((p) => {
              const lines =
                p.lines ??
                (p.cells ?? []).map(
                  (c) => `${t("nittei.bullet")}${formatCell(task, s.weekAfter, c, year)}`,
                );
              return (
                <li
                  key={p.part}
                  className="flex items-start gap-3 border-b border-dashed border-[#eaeef2] px-3 py-0.5 last:border-b-0"
                  data-testid={`nittei-part-${p.part}`}
                >
                  <span
                    className={`mt-1 w-[5.5rem] shrink-0 rounded-full px-2 py-0.5 text-center text-sm leading-[1.9] font-extrabold text-white ${PART_COLOR[p.part] ?? "bg-[#57606a]"}`}
                  >
                    <RubyText text={p.label} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col text-base leading-[1.9] font-bold">
                    {lines.map((line, i) => (
                      <span key={i}>
                        <GlossText text={p.part === "kenmei" ? kenmei : line} />
                      </span>
                    ))}
                  </span>
                  {p.why && (
                    <button
                      type="button"
                      className="mt-1 shrink-0 rounded-full border-2 border-[#8a63d2] bg-[#f3ecff] px-3 py-0.5 text-sm leading-[1.9] font-extrabold text-[#5b3aa6] hover:bg-[#e6daff]"
                      onClick={() => playActions.openWhy(p.why!)}
                      data-testid={`nittei-why-${p.part}`}
                    >
                      <RubyText text={t("nittei.why")} />
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        </article>
      </div>
      <Footer>
        <NextButton onDone={onDone} />
      </Footer>
    </>
  );
}

/** 架空の 山田さんの メール（往復が 多い 失敗の 例）。 */
function Yamada({ task, onDone }: { task: NitteiTask; onDone: () => void }) {
  const y = task.yamada;
  return (
    <>
      <Header icon="📨" title={t("nittei.yamadaTitle")} />
      <Ask text={y.ask} />
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ol
          className="flex min-h-0 flex-col gap-1.5 overflow-y-auto border-r border-[#d0d7de] bg-[#f6f8fa] px-3 py-2"
          data-testid="nittei-yamada"
        >
          {y.mails.map((m, i) => {
            const mine = m.from === "yamada";
            return (
              <li
                key={i}
                className={`overflow-hidden rounded-xl border-2 bg-white ${mine ? "mr-16 border-[#f0b9a8]" : "ml-16 border-[#9db4cc]"}`}
                data-testid={`nittei-yamada-${i}`}
              >
                <p
                  className={`flex items-center gap-2 px-3 py-0.5 text-sm font-extrabold ${mine ? "bg-[#fff1ec] text-[#8f3a1f]" : "bg-[#eef4fa] text-[#1d3557]"}`}
                >
                  <span className="text-lg text-[#57606a]">{i + 1}</span>
                  <RubyText text={mine ? t("nittei.yamadaFrom") : task.reply.who} />
                  <span className="ml-auto text-[#57606a]">
                    <RubyText text={m.at} />
                  </span>
                </p>
                <p className="px-3 text-sm font-bold text-[#57606a]">
                  <RubyText text={t("mail.subjectLabel")} />
                  {"："}
                  {m.subject.trim() === "" || m.subject.endsWith(":") ? (
                    <>
                      {m.subject}
                      <span className="text-[#b03a2e]">
                        <RubyText text={t("mail.noSubject")} />
                      </span>
                    </>
                  ) : (
                    m.subject
                  )}
                </p>
                <div className="px-3 pb-1 text-lg leading-[1.9] font-bold">
                  {m.body.map((line, j) => (
                    <p key={j}>
                      <GlossText text={line} />
                    </p>
                  ))}
                </div>
              </li>
            );
          })}
        </ol>
        <div className="flex min-h-0 flex-col justify-center gap-3 overflow-y-auto px-4 py-2">
          <div
            className="rounded-2xl border-[3px] border-[#e8a7b3] bg-[#fff3f5] px-4 py-3"
            data-testid="nittei-yamada-count"
          >
            <p className="text-sm font-extrabold text-[#a33a52]">
              <RubyText text={t("nittei.yamadaTitle")} />
            </p>
            <p className="text-xl leading-[2] font-extrabold text-[#a33a52]">
              <GlossText text={y.count} />
            </p>
          </div>
          <div className="rounded-2xl border-[3px] border-[#9fd8b8] bg-[#ecfaf2] px-4 py-3">
            <p className="text-sm font-extrabold text-[#1f7a4d]">
              <RubyText text={t("nittei.mineTitle")} />
            </p>
            <p className="text-xl leading-[2] font-extrabold text-[#1f7a4d]">
              <GlossText text={y.mine} />
            </p>
          </div>
        </div>
      </div>
      <Footer>
        <NextButton onDone={onDone} />
      </Footer>
    </>
  );
}

const MARK: Record<string, string> = { ok: "○", partial: "△", missing: "✕" };

/** 山本社長の 返事 → 予定に 入れる → 1行の 返信。 */
function Reply({
  task: base,
  year,
  onDone,
}: {
  task: NitteiTask;
  year: number;
  onDone: () => void;
}) {
  const kouho = useNittei((s) => s.kouho);
  const added = useNittei((s) => s.added);
  const found = useNittei((s) => s.found);
  const profile = useGame((s) => s.profile);
  const name = profile.name || profile.nickname || t("ticket.you");
  const words = useNittei((s) => s.words);
  // 送った 候補日で 返事が 変わる（そのまま えらぶ・のこりを えらぶ・ほかの 日を 聞く）。task は 山本社長の 新しい 予定を 足した 表
  const { change, task, cell: picked } = useMemo(() => nitteiOutcome(base, kouho), [base, kouho]);
  const body = spliceReply(change?.body ?? task.reply.body, "mail:aoba-nittei", words);
  const addAsk = change?.addAsk ?? task.reply.addAsk;
  const slotText = formatCell(task, task.weekAfter, picked, year);
  const [addMsg, setAddMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [text, setText] = useState("");
  const [res, setRes] = useState<ReplyJudge | null>(null);
  const passed = res !== null && res.status !== "missing";
  // 表に 出す ○ は 送った 候補日（無ければ 見つけた こま）。山本社長の 予定が 入った こまは のぞく
  const busyKeys = new Set((change?.busy ?? []).map(cellKey));
  const marks = (kouho.length > 0 ? kouho.map(cellKey) : found).filter((k) => !busyKeys.has(k));

  const press = (cell: NitteiCell) => {
    if (added) return;
    logAnswer({
      kind: "choice",
      itemId: `nittei:${task.id}:add`,
      label: addAsk,
      answer: formatCell(task, task.weekAfter, cell, year),
      result: cellKey(cell) === cellKey(picked) ? "ok" : "ng",
    });
    if (cellKey(cell) !== cellKey(picked)) {
      setAddMsg({ ok: false, text: t("nittei.wrongAdd") });
      playSfx("ng");
      return;
    }
    useNittei.setState({ added: cell });
    setAddMsg({ ok: true, text: t("nittei.addDone") });
    playSfx("ok");
  };
  const send = () => {
    const r = judgeReply(text, task, picked, year);
    setRes(r);
    logAnswer({
      kind: "write",
      itemId: `nittei:${task.id}:reply`,
      label: task.reply.writeAsk,
      answer: text,
      result: r.status === "ok" ? "ok" : r.status === "partial" ? "part" : "ng",
    });
    playSfx(r.status === "missing" ? "ng" : "ok");
  };

  return (
    <>
      <Header icon="📥" title={t("nittei.replyTitle")} />
      <Ask text={added ? task.reply.writeAsk : addAsk} />
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex min-h-0 flex-col gap-2 overflow-y-auto border-r border-[#d0d7de] bg-[#f6f8fa] px-3 py-2">
          <article
            className="overflow-hidden rounded-xl border-2 border-[#9db4cc] bg-white"
            data-testid="nittei-reply-mail"
            data-change={change?.id ?? ""}
          >
            <p className="bg-[#1d3557] px-3 py-1 font-extrabold text-white">
              <RubyText text={t("mail.arrived", { who: t("speaker.yamamoto") })} />
            </p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-2 border-b border-[#eaeef2] px-3 py-0.5 text-sm font-bold">
              <dt className="text-[#57606a]">
                <RubyText text={t("mail.fromLabel")} />
              </dt>
              <dd>
                <RubyText text={task.reply.who} /> &lt;{task.reply.address}&gt;
              </dd>
            </dl>
            <div className="px-3 py-1 text-base leading-[2] font-bold">
              {body.map((line, i) => (
                <p
                  key={i}
                  className={line.includes("%slot%") ? "text-[#b8336a]" : ""}
                  data-testid={line.includes("%slot%") ? "nittei-picked" : undefined}
                >
                  <GlossText text={fill(line, { name, slot: slotText })} />
                </p>
              ))}
            </div>
          </article>
          {added && (
            <div
              className="rounded-xl border-2 border-[#d0d7de] bg-white px-3 py-1.5"
              data-testid="nittei-write"
            >
              <p className="font-extrabold text-[#1d3557]">
                <RubyText text={t("nittei.replyLabel")} />
              </p>
              <input
                className="input w-full !py-1"
                maxLength={80}
                value={text}
                disabled={passed}
                onChange={(e) => {
                  setText(e.target.value);
                  if (res && res.status === "missing") setRes(null);
                }}
                data-testid="nittei-input"
              />
              <p className="text-sm leading-[1.9] font-bold text-[#57606a]">
                <RubyText text={t("mail.frame")} />
                {"："}
                <RubyText text={task.reply.frame} />
              </p>
            </div>
          )}
        </div>
        <div className="flex min-h-0 flex-col gap-1 overflow-y-auto px-3 py-2">
          <p className="font-extrabold text-[#1d3557]">
            <span aria-hidden>📅</span> <RubyText text={task.title} />
          </p>
          <NitteiCalendar
            task={task}
            year={year}
            found={added ? [] : marks}
            added={added}
            onCell={press}
            compact
            testid="nittei-reply-calendar"
          />
          {addMsg && (
            <p
              className={`font-extrabold ${addMsg.ok ? "text-[#1f7a4d]" : "text-[#b03a2e]"}`}
              data-testid="nittei-add-verdict"
              data-ok={addMsg.ok ? "true" : "false"}
            >
              <GlossText text={addMsg.text} />
            </p>
          )}
        </div>
      </div>
      <Footer>
        <div className="min-w-0 flex-1">
          {res && (
            <div className="flex flex-col">
              <p
                className={`text-lg font-extrabold ${res.status === "missing" ? "text-[#b03a2e]" : "text-[#1f7a4d]"}`}
                data-testid="nittei-reply-verdict"
                data-ok={res.status === "missing" ? "false" : "true"}
                data-status={res.status}
              >
                <span className="mr-1 text-2xl">{MARK[res.status]}</span>
                <RubyText text={res.status === "missing" ? t("nittei.fail") : t("nittei.pass")} />
              </p>
              {res.note && (
                <p className="font-extrabold" data-testid="nittei-reply-fix">
                  <RubyText text={t("mail.fixLabel")} />
                  {"："}
                  <GlossText text={res.note} />
                </p>
              )}
            </div>
          )}
        </div>
        {passed ? (
          <NextButton onDone={onDone} />
        ) : (
          <button
            type="button"
            className="btn btn-primary"
            disabled={!added || text.trim().length === 0}
            onClick={send}
            data-testid="nittei-send"
          >
            <span aria-hidden>📨</span> <RubyText text={t("mail.send")} />
          </button>
        )}
      </Footer>
    </>
  );
}
