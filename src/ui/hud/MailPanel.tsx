import { useEffect, useState } from "react";
import type { MailFieldId } from "@/content/schema";
import { judgeMail } from "@/lib/ai/decisions";
import { playSfx } from "@/lib/audio";
import {
  EMPTY_MAIL,
  MAIL_FIELD_MAX,
  MAILS,
  mailFixOne,
  type MailJudgeResult,
  type MailStatus,
  type MailTexts,
} from "@/lib/mail";
import { useGame, useSettings } from "@/lib/store";
import { fill, t } from "@/lib/t";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { VerdictPill } from "@/ui/hud/GitHubParts";
import { GH_FRAME } from "@/ui/hud/github-style";

type Phase = "write" | "checking" | "checked" | "sent" | "replied";

const MARK: Record<MailStatus, string> = { ok: "○", partial: "△", missing: "✕" };
const MARK_COLOR: Record<MailStatus, string> = {
  ok: "text-leaf-deep",
  partial: "text-amber-deep",
  missing: "text-coral-deep",
};
/** ○△✕ の 丸（色＋記号）。 */
const MARK_CLASS: Record<MailStatus, string> = {
  ok: "mark-ok",
  partial: "mark-partial",
  missing: "mark-ng",
};
/** 返事が 届くまでの 間（本物の メールのように、少し 待つ）。 */
const REPLY_DELAY_MS = 1400;

/**
 * お客さまへの メール（台本の panel "mail"。docs/design/09_チケットと朝礼.md §6）。
 * 左に 架空の 山田さんの ていねいで ない 下書き、右に 自分で 書く メール（件名・宛名・名乗り・お礼・次の 予定・結び）。
 * 欄ごとに 自分で 書く（選択式に しない）。判定は 欄ごとに ○△✕。不合格は 直す ことを 1つだけ 出す（答えの 文は 出さない）。
 * 合格すると 送信され、少し あとに 山本社長から 決まった 文の 返事が 届く。
 */
export function MailPanel({ mailId, onDone }: { mailId: string; onDone: () => void }) {
  const mail = MAILS.find((m) => m.id === mailId) ?? MAILS[0]!;
  const profile = useGame((s) => s.profile);
  const name = profile.name || profile.nickname || t("ticket.you");
  const vars = { name, nickname: profile.nickname || name };

  const [texts, setTexts] = useState<MailTexts>(EMPTY_MAIL);
  const [phase, setPhase] = useState<Phase>("write");
  const [result, setResult] = useState<MailJudgeResult | null>(null);

  // 送信の あと、少し 待って 返事が 届く
  useEffect(() => {
    if (phase !== "sent") return;
    const id = window.setTimeout(() => {
      setPhase("replied");
      playSfx("ok");
    }, REPLY_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [phase]);

  const send = async () => {
    setPhase("checking");
    const res = await judgeMail(useSettings.getState().geminiKey, mail, texts);
    setResult(res);
    if (res.passed) {
      setPhase("sent");
      playSfx("ok");
    } else {
      setPhase("checked");
      playSfx("ng");
    }
  };

  const edit = (id: MailFieldId, v: string) => {
    setTexts((prev) => ({ ...prev, [id]: v }));
    if (phase === "checked") setPhase("write");
  };

  const busy = phase === "checking";
  const done = phase === "sent" || phase === "replied";
  const canSend = !busy && Object.values(texts).some((v) => v.trim().length > 0);
  const fix =
    phase === "checked" && result
      ? mailFixOne(
          result,
          mail.fields.map((f) => f.id),
        )
      : null;
  const fixText = !fix
    ? ""
    : fix.kind === "field"
      ? (mail.fields.find((f) => f.id === fix.id)?.fix ?? "")
      : fix.kind === "casual"
        ? t("mail.casual", { word: fix.word })
        : t("mail.politeNg");
  const subjectField = mail.fields.find((f) => f.id === "subject")!;
  const bodyFields = mail.fields.filter((f) => f.id !== "subject");

  return (
    <div
      className={`${GH_FRAME} h-[min(96vh,700px)] w-full max-w-6xl`}
      data-testid="mail"
      data-phase={phase}
    >
      <header className="panel-header py-2 sm:pr-36">
        <span aria-hidden className="text-2xl">
          ✉️
        </span>
        <span className="text-lg font-extrabold">
          <RubyText text={t("mail.app")} />
        </span>
        <span className="font-bold">
          <RubyText text={mail.title} />
        </span>
        <span className="ml-auto text-base font-bold">{mail.from}</span>
      </header>
      <p className="border-amber-btn/35 bg-amber-soft border-b-2 px-4 py-0.5 text-lg leading-[2] font-extrabold">
        <GlossText text={mail.ask} />
      </p>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        {/* 左: 山田さんの 下書き と、メールの 形 */}
        <aside className="soft-scroll border-line bg-paper-2 flex min-h-0 flex-col gap-2 overflow-y-auto border-r-2 p-3">
          <section
            className="border-line bg-paper shrink-0 overflow-hidden rounded-2xl border-2"
            data-testid="mail-draft"
          >
            <p className="border-line bg-paper-3 flex items-center gap-2 border-b-2 px-3 py-1 font-extrabold">
              <span aria-hidden>📝</span>
              <RubyText text={t("mail.draftOf", { who: mail.draft.who })} />
            </p>
            <dl className="border-line grid grid-cols-[auto_1fr] gap-x-2 border-b px-3 py-1 text-sm font-bold">
              <dt className="text-cocoa">
                <RubyText text={t("mail.fromLabel")} />
              </dt>
              <dd>
                <RubyText text={mail.draft.who} /> &lt;{mail.draft.address}&gt;
              </dd>
              <dt className="text-cocoa">
                <RubyText text={t("mail.toLabel")} />
              </dt>
              <dd>{mail.to.address}</dd>
              <dt className="text-cocoa">
                <RubyText text={t("mail.subjectLabel")} />
              </dt>
              <dd className={mail.draft.subject ? "" : "text-cocoa/70"}>
                {mail.draft.subject ? (
                  <RubyText text={mail.draft.subject} />
                ) : (
                  <RubyText text={t("mail.noSubject")} />
                )}
              </dd>
            </dl>
            <div className="px-3 py-1 text-lg leading-[2] font-bold">
              {mail.draft.body.map((line, i) => (
                <p key={i}>
                  <GlossText text={line} />
                </p>
              ))}
            </div>
            <p className="border-coral-btn/40 bg-coral-soft text-coral-deep flex items-center gap-2 border-t-2 px-3 py-1 text-base leading-[1.9] font-extrabold">
              <span aria-hidden className="mark-ng text-sm">
                ✕
              </span>
              <span>
                <RubyText text={t("mail.draftNote")} />
              </span>
            </p>
          </section>

          <section
            className="border-teal-btn/45 bg-teal-soft shrink-0 rounded-2xl border-2 border-dashed px-3 py-1.5"
            data-testid="mail-shape"
          >
            <p className="text-teal-deep text-base leading-[1.9] font-extrabold">
              <RubyText text={t("mail.shape")} />
            </p>
            <ol className="text-base leading-[1.9] font-bold">
              {mail.fields.map((f, i) => (
                <li key={f.id} className="flex gap-2">
                  <span className="text-cocoa w-5 shrink-0 text-right">{i + 1}.</span>
                  <span className="w-[5.5rem] shrink-0">
                    <GlossText text={f.label} />
                  </span>
                  <span className="text-cocoa">
                    <GlossText text={f.frame} />
                  </span>
                </li>
              ))}
              <li className="flex gap-2">
                <span className="text-cocoa w-5 shrink-0 text-right">
                  {mail.fields.length + 1}.
                </span>
                <span className="w-[5.5rem] shrink-0">
                  <GlossText text={t("mail.signature")} />
                </span>
                <span className="text-cocoa">
                  <RubyText text={t("mail.signatureAuto")} />
                </span>
              </li>
            </ol>
          </section>
        </aside>

        {/* 右: 自分で 書く メール（送ったら 受信トレイ） */}
        <section className="soft-scroll flex min-h-0 flex-col overflow-y-auto px-4 py-2">
          {!done ? (
            <>
              <p className="text-teal-deep mb-1 text-lg leading-[1.9] font-extrabold">
                <RubyText text={t("mail.compose")} />
              </p>
              <Row label={t("mail.toLabel")}>
                <span
                  className="bg-teal-soft rounded-full px-3 py-0.5 font-bold"
                  data-testid="mail-to"
                >
                  <RubyText text={mail.to.name} /> &lt;{mail.to.address}&gt;
                </span>
              </Row>
              <FieldRow
                label={subjectField.label}
                frame={subjectField.frame}
                value={texts.subject}
                status={phase === "checked" ? result?.items.subject : undefined}
                onChange={(v) => edit("subject", v)}
                id="subject"
              />
              <p className="border-line text-cocoa mt-1 border-t pt-1 text-sm font-extrabold">
                <RubyText text={t("mail.body")} />
              </p>
              {bodyFields.map((f) => (
                <FieldRow
                  key={f.id}
                  label={f.label}
                  frame={f.frame}
                  value={texts[f.id]}
                  status={phase === "checked" ? result?.items[f.id] : undefined}
                  onChange={(v) => edit(f.id, v)}
                  id={f.id}
                />
              ))}
              <div
                className="border-line text-cocoa mt-1 border-t border-dashed pt-1 text-sm leading-[2] font-bold"
                data-testid="mail-signature"
              >
                <span className="mr-2 font-extrabold">
                  <RubyText text={t("mail.signature")} />
                </span>
                {"-- "}
                {mail.signature.map((line, i) => (
                  <span key={i} className="mr-2">
                    <RubyText text={fill(line, vars)} />
                  </span>
                ))}
              </div>
            </>
          ) : (
            <Inbox
              mail={mail}
              subject={texts.subject.trim()}
              replied={phase === "replied"}
              vars={vars}
              result={result}
            />
          )}
        </section>
      </div>

      <footer className="border-line bg-paper-2 flex min-h-[4.5rem] items-center justify-end gap-3 border-t-2 px-4 py-1.5">
        {/* 判定は いつも 見える 所（下の 帯）に 出す */}
        <div className="min-w-0 flex-1">
          {busy && (
            <p className="font-extrabold" data-testid="mail-checking">
              <RubyText text={t("mail.checking")} />
            </p>
          )}
          {phase === "checked" && result && (
            <div className="flex flex-col">
              <p className="font-extrabold">
                <VerdictPill ok={false} data-testid="mail-verdict" data-ok="false">
                  <RubyText text={t("mail.fail")} />
                </VerdictPill>{" "}
                <SourceNote source={result.source} />
              </p>
              {fixText && (
                <p className="text-lg leading-[1.9] font-extrabold" data-testid="mail-fix">
                  <RubyText text={t("mail.fixLabel")} />
                  {"："}
                  <GlossText text={fixText} />
                </p>
              )}
            </div>
          )}
        </div>
        {done ? (
          <button
            type="button"
            className="btn btn-primary min-h-[52px] px-7 text-xl"
            disabled={phase !== "replied"}
            onClick={onDone}
            data-testid="mail-next"
          >
            <RubyText text={t("hud.next")} />
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary min-h-[52px] px-7 text-xl"
            disabled={!canSend}
            onClick={() => void send()}
            data-testid="mail-send"
          >
            <span aria-hidden>📨</span> <RubyText text={t("mail.send")} />
          </button>
        )}
      </footer>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 py-0.5">
      <span className="text-cocoa w-[5.5rem] shrink-0 text-sm font-extrabold">
        <RubyText text={label} />
      </span>
      {children}
    </div>
  );
}

/** 1つの 欄: 左に 名前と 形、右に 書く 所と ○△✕。 */
function FieldRow({
  id,
  label,
  frame,
  value,
  status,
  onChange,
}: {
  id: MailFieldId;
  label: string;
  frame: string;
  value: string;
  status: MailStatus | undefined;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex items-start gap-2 py-0.5">
      <span className="w-[5.5rem] shrink-0 pt-1.5 font-extrabold">
        <GlossText text={label} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <input
          className="input w-full !py-1"
          maxLength={MAIL_FIELD_MAX}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          data-testid={`mail-input-${id}`}
        />
        <span className="text-cocoa text-sm leading-[1.9] font-bold">
          <RubyText text={t("mail.frame")} />
          {"："}
          <RubyText text={frame} />
        </span>
      </span>
      <span
        className={`w-16 shrink-0 pt-1 text-center font-extrabold ${status ? MARK_COLOR[status] : ""}`}
        data-testid={`mail-item-${id}`}
        data-status={status ?? ""}
      >
        {status && <span className={`${MARK_CLASS[status]} stamp text-lg`}>{MARK[status]}</span>}
        {status === "partial" && (
          <span className="block text-sm">
            <RubyText text={t("mail.itemPartial")} />
          </span>
        )}
      </span>
    </div>
  );
}

/** 送った あとの 受信トレイ（送った メールと、山本社長からの 返事）。 */
function Inbox({
  mail,
  subject,
  replied,
  vars,
  result,
}: {
  mail: (typeof MAILS)[number];
  subject: string;
  replied: boolean;
  vars: Record<string, string>;
  result: MailJudgeResult | null;
}) {
  return (
    <div className="flex flex-col gap-2" data-testid="mail-inbox">
      <p className="text-lg leading-[1.9]">
        <VerdictPill ok data-testid="mail-verdict" data-ok="true">
          <RubyText text={t("mail.pass")} /> <RubyText text={t("mail.sent")} />
        </VerdictPill>
      </p>
      {result && <SourceNote source={result.source} />}
      <p className="text-teal-deep text-lg leading-[1.9] font-extrabold">
        <span aria-hidden>📥</span> <RubyText text={t("mail.inbox")} />
      </p>
      {!replied ? (
        <p
          className="text-cocoa listening-pulse text-lg leading-[1.9] font-bold"
          data-testid="mail-wait"
        >
          <RubyText text={t("mail.wait")} />
        </p>
      ) : (
        <article
          className="pop border-line-2 bg-paper overflow-hidden rounded-2xl border-2"
          data-testid="mail-reply"
        >
          <p className="bg-teal-btn px-3 py-1 font-extrabold text-white">
            <RubyText text={t("mail.arrived")} />
          </p>
          <dl className="border-line grid grid-cols-[auto_1fr] gap-x-2 border-b px-3 py-1 text-sm font-bold">
            <dt className="text-cocoa">
              <RubyText text={t("mail.fromLabel")} />
            </dt>
            <dd>
              <RubyText text={mail.reply.who} /> &lt;{mail.reply.address}&gt;
            </dd>
            <dt className="text-cocoa">
              <RubyText text={t("mail.subjectLabel")} />
            </dt>
            <dd>
              {"Re: "}
              <RubyText text={subject} />
            </dd>
          </dl>
          <div className="px-3 py-1.5 text-lg leading-[2.1] font-bold">
            {mail.reply.body.map((line, i) => (
              <p key={i} className={i === 2 || i === mail.reply.body.length - 1 ? "mt-1.5" : ""}>
                <GlossText text={fill(line, vars)} />
              </p>
            ))}
          </div>
        </article>
      )}
    </div>
  );
}

function SourceNote({ source }: { source: "ai" | "rule" }) {
  return (
    <span className="text-cocoa text-sm font-bold" data-testid="mail-source" data-source={source}>
      <RubyText text={source === "ai" ? t("wrap.byAi") : t("wrap.byRule")} />
    </span>
  );
}
