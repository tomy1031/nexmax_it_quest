import { Fragment, useEffect, useMemo, useState } from "react";
import type { MailFieldId } from "@/content/schema";
import { judgeMail } from "@/lib/ai/decisions";
import { writeReply } from "@/lib/ai/reply-writer";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import {
  initialMailTexts,
  MAIL_FIELD_MAX,
  MAILS,
  mailFixOne,
  type MailJudgeResult,
  type MailStatus,
  type MailTexts,
} from "@/lib/mail";
import { formatCell, gameYear, nitteiById, useNittei } from "@/lib/nittei";
import { spliceReply } from "@/lib/smart-reply";
import { useGame, useSettings } from "@/lib/store";
import { savedText } from "@/lib/yoyaku-store";
import { fill, t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossText } from "@/ui/GlossText";
import { PanelHead } from "@/ui/hud/panel-parts";
import { RubyText } from "@/ui/RubyText";
import { NitteiCalendar } from "@/ui/hud/NitteiCalendar";
import { EmojiPic } from "@/ui/EmojiPic";

type Phase = "write" | "checking" | "checked" | "sent" | "replied";

const MARK: Record<MailStatus, string> = { ok: "○", partial: "△", missing: "✕" };
const MARK_COLOR: Record<MailStatus, string> = {
  ok: "text-[#1f7a4d]",
  partial: "text-[#8a5a00]",
  missing: "text-[#b03a2e]",
};
/** 返事が 届くまでの 間（本物の メールのように、少し 待つ）。 */
const REPLY_DELAY_MS = 1400;

/**
 * お客さまへの メール（台本の panel "mail"。docs/design/09_チケットと朝礼.md §6）。
 * 左に 架空の 山田さんの ていねいで ない 下書き、右に 自分で 書く メール（件名・宛名・名乗り・お礼・次の 予定・結び）。
 * 欄ごとに 自分で 書く（選択式に しない。given の ある 欄は はじめから 入って いる）。判定は 欄ごとに ○△✕。不合格は 直す ことを 1つだけ 出す（答えの 文は 出さない）。
 * 合格すると 送信され、少し あとに お客さまから 返事が 届く。中の 何行かは 学生の 文に 合わせて 変わる（content/replies.json。§14）。
 * 会議の 日を 決める メール（calendar が ある。docs/design/09 §13）は、左に 山田さんの 下書きの 代わりに 予定の 表、
 * 右に 決まった 行（あいさつ・名乗り・用件。preset）と 候補日 3つの 欄。返事は 次の 画面（panel "nittei"）で 届く。
 */
export function MailPanel({ mailId, onDone }: { mailId: string; onDone: () => void }) {
  const mail = MAILS.find((m) => m.id === mailId) ?? MAILS[0]!;
  const profile = useGame((s) => s.profile);
  const name = profile.name || profile.nickname || t("ticket.you");
  const vars = { name, nickname: profile.nickname || name };

  const [texts, setTexts] = useState<MailTexts>(() => initialMailTexts(mail, savedText, name));
  const [phase, setPhase] = useState<Phase>("write");
  const [result, setResult] = useState<MailJudgeResult | null>(null);
  // 3回 続けて 合格できない と、見本と「つぎへ」が 出る（mail.model が ある メール）
  const [fails, setFails] = useState(0);
  // 宛先を 自分で 選ぶ メール（似た 名前。docs/design/19_案件の構成.md §15）: 選んだ 候補の 番号と、送る 前に 止まった 文
  const [toPick, setToPick] = useState<number | null>(null);
  const [toNote, setToNote] = useState<string | null>(null);
  const calendar = nitteiById(mail.calendar);
  const year = useMemo(() => gameYear(), []);
  const found = useNittei((s) => s.found);

  /** 返事の 中で 学生の 文に 合わせた 行（null は まだ 書いて いる）。 */
  const [words, setWords] = useState<string[] | null>(null);

  // 送信の あと、少し 待って 返事が 届く（返事が 無い メールは 送って おわり）
  useEffect(() => {
    if (phase !== "sent" || !mail.reply || !words) return;
    const id = window.setTimeout(() => {
      setPhase("replied");
      playSfx("ok");
    }, REPLY_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [phase, mail.reply, words]);

  /** お客さまの 返事を 書く。日程の メールは 次の 画面（panel "nittei"）の 返事で 使う。 */
  const answer = async (written: MailTexts) => {
    const filled = Object.fromEntries(Object.entries(written).map(([k, v]) => [k, v ?? ""]));
    const res = await writeReply(useSettings.getState().geminiKey, `mail:${mail.id}`, {
      texts: filled,
    });
    setWords(res.lines);
    if (mail.calendar) useNittei.setState({ words: res.lines });
  };

  const send = async () => {
    // 宛先を 選ぶ メール: 送る 前に 宛先を 確かめる（ちがう 宛先では 送らない。だれも まちがえて 送らない）
    if (mail.toChoices) {
      const choice = toPick === null ? null : mail.toChoices[toPick];
      if (!choice) {
        setToNote(t("mail.toNone"));
        playSfx("ng");
        return;
      }
      const right = choice.address === mail.to.address;
      logAnswer({
        kind: "choice",
        itemId: `mail:${mail.id}:to`,
        label: t("mail.toPick"),
        answer: `${choice.name} (${choice.company})`,
        result: right ? "ok" : "ng",
      });
      if (!right) {
        setToNote(`${t("mail.toStop")} ${choice.fix ?? ""}`.trim());
        playSfx("ng");
        return;
      }
      setToNote(null);
    }
    setPhase("checking");
    const res = await judgeMail(useSettings.getState().geminiKey, mail, texts);
    setResult(res);
    // 先生の 画面へ: 欄ごとに 1行（送信1回に つき 判定した 欄の 数だけ）
    for (const f of mail.fields.filter((x) => !x.given)) {
      const st = res.items[f.id];
      logAnswer({
        kind: "write",
        itemId: `mail:${mail.id}:${f.id}`,
        label: f.label,
        answer: texts[f.id] ?? "",
        result: st === "ok" ? "ok" : st === "partial" ? "part" : "ng",
        ...(res.source === "ai" ? { judge: "ai" as const } : {}),
      });
    }
    if (res.passed) {
      // 送った 候補日は、次の 画面（山本社長の 返事）と 3D の かべの 画面で 使う
      if (res.cells) useNittei.setState({ kouho: res.cells, words: null });
      setPhase("sent");
      void answer(texts);
      playSfx("ok");
    } else {
      setFails((n) => n + 1);
      setPhase("checked");
      playSfx("ng");
    }
  };
  /** 見本を 見て 先へ（3回 続けて 合格できなかった とき）。答えの 記録には 見本で 進んだ ことを 残す。 */
  const skipWithModel = () => {
    logAnswer({
      kind: "write",
      itemId: `mail:${mail.id}:model`,
      label: t("mail.skip"),
      answer: "(model)",
      result: "ng",
    });
    // 送るのは 見本の 文（見本が 無い 欄は、書いた 文の まま）。宛先も 正しい 人に する
    const model = Object.fromEntries(
      Object.entries(mail.model ?? {}).map(([id, v]) => [id, v.replace(/%name%/g, name)]),
    );
    setTexts((prev) => ({ ...prev, ...model }));
    void answer({ ...texts, ...model });
    if (mail.toChoices) setToPick(mail.toChoices.findIndex((c) => c.address === mail.to.address));
    setToNote(null);
    setPhase("sent");
    playSfx("ok");
  };

  const edit = (id: MailFieldId, v: string) => {
    setTexts((prev) => ({ ...prev, [id]: v }));
    if (phase === "checked") setPhase("write");
  };

  const busy = phase === "checking";
  const done = phase === "sent" || phase === "replied";
  const canSend = !busy && mail.fields.some((f) => !f.given && texts[f.id].trim().length > 0);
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
      ? (result?.notes?.[fix.id] ?? mail.fields.find((f) => f.id === fix.id)?.fix ?? "")
      : fix.kind === "casual"
        ? t("mail.casual", { word: fix.word })
        : t("mail.politeNg");
  /** 学生が 自分で 書く 欄（given の ある 欄は はじめから 入って いる）。 */
  const written = mail.fields.filter((f) => !f.given);
  const subjectField = mail.fields.find((f) => f.id === "subject")!;
  const bodyFields = mail.fields.filter((f) => f.id !== "subject");

  return (
    <div
      className="pop laptop text-ink low:overflow-y-auto flex h-[min(96vh,var(--panel-h),700px)] w-full max-w-6xl flex-col overflow-hidden"
      data-testid="mail"
      data-phase={phase}
    >
      <PanelHead icon="✉️" title={t("mail.app")}>
        <span className="font-bold">
          <RubyText text={mail.title} />
        </span>
        <span className="ml-auto text-sm font-bold">{mail.from}</span>
      </PanelHead>
      <p className="lead-band px-5 pt-3.5 pb-1.5 text-lg leading-snug font-extrabold">
        <GlossText text={mail.ask} />
      </p>

      <div className="low:flex-none low:overflow-visible grid min-h-0 flex-1 grid-cols-[minmax(0,2fr)_minmax(0,3fr)] max-md:auto-rows-max max-md:grid-cols-1 max-md:overflow-y-auto">
        {/* 左: 山田さんの 下書き と、メールの 形 */}
        <aside className="low:overflow-visible flex min-h-0 flex-col gap-3 overflow-y-auto px-4 pt-3 pb-4">
          {calendar && (
            <section className="paper-card shrink-0 px-3 py-2" data-testid="mail-calendar">
              <p className="flex items-center gap-2 font-extrabold text-[#17697a]">
                <span aria-hidden>
                  <EmojiPic ch="📅" />
                </span>
                <RubyText text={t("mail.calendar")} />
                <span className="text-sm text-[#6b5a4a]">
                  <RubyText text={calendar.title} />
                </span>
              </p>
              <NitteiCalendar
                task={calendar}
                year={year}
                found={found}
                compact
                testid="mail-calendar-grid"
              />
            </section>
          )}
          {mail.draft && (
            <section className="sticky-note shrink-0 px-4 pt-5 pb-3" data-testid="mail-draft">
              <p className="flex items-center gap-2 text-lg font-extrabold">
                <span aria-hidden>
                  <EmojiPic ch="📝" />
                </span>
                <RubyText text={t("mail.draftOf", { who: mail.draft.who })} />
              </p>
              <dl className="grid grid-cols-[auto_1fr] gap-x-2 py-1 text-sm leading-[2] font-bold">
                <dt className="text-[#6b5a4a]">
                  <RubyText text={t("mail.fromLabel")} />
                </dt>
                <dd>
                  <RubyText text={mail.draft.who} /> &lt;{mail.draft.address}&gt;
                </dd>
                <dt className="text-[#6b5a4a]">
                  <RubyText text={t("mail.toLabel")} />
                </dt>
                <dd>{mail.to.address}</dd>
                <dt className="text-[#6b5a4a]">
                  <RubyText text={t("mail.subjectLabel")} />
                </dt>
                <dd className={mail.draft.subject ? "" : "text-[#8c7a5e]"}>
                  {mail.draft.subject ? (
                    <RubyText text={mail.draft.subject} />
                  ) : (
                    <RubyText text={t("mail.noSubject")} />
                  )}
                </dd>
              </dl>
              <div className="py-1 text-lg leading-[2] font-bold">
                {mail.draft.body.map((line, i) => (
                  <p key={i}>
                    <GlossText text={line} />
                  </p>
                ))}
              </div>
              <p className="text-base leading-snug font-extrabold text-[#9c3524]">
                <RubyText text={t("mail.draftNote")} />
              </p>
            </section>
          )}

          {mail.attach && (
            <section className="paper-card shrink-0 px-4 pt-3 pb-2" data-testid="mail-attach">
              <p className="flex items-center gap-2 font-extrabold text-[#17697a]">
                <span aria-hidden>
                  <EmojiPic ch="📎" />
                </span>
                <RubyText text={t("mail.attach")} />
                <span className="text-sm text-[#6b5a4a]">
                  <RubyText text={mail.attach.title} />
                </span>
              </p>
              <ul className="mt-1 text-base leading-[2.1] font-bold">
                {mail.attach.lines.map((l, i) => (
                  <li key={i}>
                    <RubyText text={l} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section
            className="cream-box shrink-0 rounded-[1.4rem] px-4 pt-3 pb-2"
            data-testid="mail-shape"
          >
            <p className="tag tag-teal mb-1">
              <RubyText text={t("mail.shape")} />
            </p>
            <ol className="text-base leading-[1.9] font-bold">
              {written.map((f, i) => (
                <li key={f.id} className="flex gap-2">
                  <span className="w-5 shrink-0 text-right text-[#6b5a4a]">{i + 1}.</span>
                  <span className="w-[5.5rem] shrink-0">
                    <GlossText text={f.label} />
                  </span>
                  <span className="text-[#6b5a4a]">
                    <GlossText text={f.frame} />
                  </span>
                </li>
              ))}
              <li className="flex gap-2">
                <span className="w-5 shrink-0 text-right text-[#6b5a4a]">
                  {written.length + 1}.
                </span>
                <span className="w-[5.5rem] shrink-0">
                  <GlossText text={t("mail.signature")} />
                </span>
                <span className="text-[#6b5a4a]">
                  <RubyText text={t("mail.signatureAuto")} />
                </span>
              </li>
            </ol>
          </section>
        </aside>

        {/* 右: 自分で 書く メール（送ったら 受信トレイ） */}
        <section className="paper-card low:self-start low:overflow-visible mt-3 mr-4 mb-1 flex min-h-0 flex-col overflow-y-auto px-5 pt-3 pb-4">
          {!done ? (
            <>
              <p className="mb-1 text-xl font-black text-[#17697a]">
                <RubyText text={t("mail.compose")} />
              </p>
              {mail.toChoices ? (
                <div className="flex items-start gap-2 py-0.5" data-testid="mail-to-choices">
                  <span className="w-[5.5rem] shrink-0 pt-1.5 text-sm font-extrabold text-[#6b5a4a]">
                    <RubyText text={t("mail.toLabel")} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="text-sm font-bold text-[#6b5a4a]">
                      <RubyText text={t("mail.toPick")} />
                    </span>
                    {mail.toChoices.map((c, i) => (
                      <button
                        key={c.address}
                        type="button"
                        className="pick-card min-h-12 flex-wrap items-center gap-x-3 px-4 text-left leading-snug font-bold"
                        aria-pressed={toPick === i}
                        onClick={() => {
                          setToPick(i);
                          setToNote(null);
                        }}
                        data-testid={`mail-to-choice-${i}`}
                        data-picked={String(toPick === i)}
                      >
                        <span className="text-lg">
                          <RubyText text={c.name} />
                        </span>
                        <span className="text-[#6b5a4a]">
                          <RubyText text={c.company} />
                        </span>
                        <span className="text-sm text-[#6b5a4a]">&lt;{c.address}&gt;</span>
                      </button>
                    ))}
                  </span>
                </div>
              ) : (
                <Row label={t("mail.toLabel")}>
                  <span
                    className="inline-block rounded-full bg-[#dff3f3] px-3 pt-2.5 pb-1 leading-snug font-bold"
                    data-testid="mail-to"
                  >
                    <RubyText text={mail.to.name} /> &lt;{mail.to.address}&gt;
                  </span>
                </Row>
              )}
              <FieldRow
                label={subjectField.label}
                frame={subjectField.frame}
                value={texts.subject}
                status={phase === "checked" ? result?.items.subject : undefined}
                onChange={(v) => edit("subject", v)}
                id="subject"
                given={Boolean(subjectField.given)}
              />
              <p className="tag tag-teal mt-2 mb-1 self-start">
                <RubyText text={t("mail.body")} />
              </p>
              {bodyFields.map((f) => (
                <Fragment key={f.id}>
                  <FieldRow
                    label={f.label}
                    frame={f.frame}
                    value={texts[f.id]}
                    status={phase === "checked" ? result?.items[f.id] : undefined}
                    onChange={(v) => edit(f.id, v)}
                    id={f.id}
                    given={Boolean(f.given)}
                  />
                  {(mail.preset ?? [])
                    .filter((p) => p.after === f.id)
                    .map((p, i) => (
                      <Row key={i} label={p.label}>
                        <span
                          className="min-w-0 flex-1 rounded-xl bg-[#fbf3e0] px-3 pt-3 pb-1 leading-snug font-bold text-[#5c463a]"
                          data-testid="mail-preset"
                        >
                          <GlossText text={fill(p.text, vars)} />
                        </span>
                      </Row>
                    ))}
                </Fragment>
              ))}
              <div
                className="mt-2 border-t-2 border-dotted border-[#e8d9b8] pt-1 text-sm leading-[2] font-bold text-[#6b5a4a]"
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
              sent={
                calendar && result?.cells
                  ? [
                      texts.atena.trim(),
                      ...presetAfter(mail, "atena", vars),
                      ...result.cells.map(
                        (c) =>
                          `${t("nittei.bullet")}${formatCell(calendar, calendar.weekAfter, c, year)}`,
                      ),
                      texts.musubi.trim(),
                    ]
                  : null
              }
              words={words}
            />
          )}
        </section>
      </div>

      <footer className="low:min-h-0 low:pt-1 low:pb-1.5 flex min-h-16 items-center justify-end gap-3 px-5 pt-2 pb-4">
        {/* 判定は いつも 見える 所（下の 帯）に 出す */}
        <div className="min-w-0 flex-1">
          {toNote && !done && (
            <p className="say-ng text-lg" data-testid="mail-to-verdict" data-ok="false">
              <RubyText text={toNote} />
            </p>
          )}
          {busy && (
            <p className="font-extrabold" data-testid="mail-checking">
              <RubyText text={t("mail.checking")} />
            </p>
          )}
          {phase === "checked" && result && (
            <div className="flex flex-col">
              <p className="font-extrabold">
                <span
                  className="say-ng inline-block text-lg"
                  data-testid="mail-verdict"
                  data-ok="false"
                >
                  <RubyText text={t("mail.fail")} />
                </span>{" "}
                <SourceNote source={result.source} />
              </p>
              {fixText && (
                <p className="font-extrabold" data-testid="mail-fix">
                  <RubyText text={t("mail.fixLabel")} />
                  {"："}
                  <GlossText text={fixText} />
                </p>
              )}
              {fails >= 3 && mail.model && (
                <div
                  className="mt-1 flex flex-col gap-0.5 rounded-[1.4rem] bg-[#fff0c9] px-4 pt-3 pb-2 text-sm font-bold"
                  data-testid="mail-model"
                >
                  <p className="font-extrabold text-[#8a5a00]">
                    <RubyText text={t("mail.modelHead")} />
                  </p>
                  {mail.fields
                    .filter((f) => mail.model?.[f.id])
                    .map((f) => (
                      <p key={f.id}>
                        <RubyText text={f.label} />
                        {"："}
                        <RubyText text={(mail.model?.[f.id] ?? "").replace(/%name%/g, vars.name)} />
                      </p>
                    ))}
                  <button
                    type="button"
                    className="btn btn-sub mt-1 min-h-11 self-start px-4 text-base"
                    onClick={skipWithModel}
                    data-testid="mail-skip"
                  >
                    <RubyText text={t("mail.skip")} /> <BtnIcon name="next" end />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
        {done ? (
          <button
            type="button"
            className="btn btn-primary min-h-14 px-7 text-xl"
            disabled={mail.reply ? phase !== "replied" : false}
            onClick={onDone}
            data-testid="mail-next"
          >
            <RubyText text={t("hud.next")} />
            <BtnIcon name="next" end />
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary min-h-14 px-7 text-xl"
            disabled={!canSend}
            onClick={() => void send()}
            data-testid="mail-send"
          >
            <BtnIcon name="send" />
            <RubyText text={t("mail.send")} />
          </button>
        )}
      </footer>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 py-0.5">
      <span className="w-[5.5rem] shrink-0 text-sm font-extrabold text-[#6b5a4a]">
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
  given,
}: {
  id: MailFieldId;
  label: string;
  frame: string;
  value: string;
  status: MailStatus | undefined;
  onChange: (v: string) => void;
  /** はじめから 入って いる 欄（読むだけ）。 */
  given: boolean;
}) {
  if (given)
    return (
      <Row label={label}>
        <span
          className="min-w-0 flex-1 rounded-xl bg-[#fbf3e0] px-3 pt-3 pb-1 leading-snug font-bold text-[#5c463a]"
          data-testid={`mail-given-${id}`}
        >
          <RubyText text={value} />
        </span>
      </Row>
    );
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
        <span className="text-sm leading-[1.9] font-bold text-[#6b5a4a]">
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
        {status && <span className="text-2xl">{MARK[status]}</span>}
        {status === "partial" && (
          <span className="block text-sm">
            <RubyText text={t("mail.itemPartial")} />
          </span>
        )}
      </span>
    </div>
  );
}

/** その 欄の すぐ 後に、はじめから 入って いる 文（あいさつ・名乗り・用件）。送った メールにも 同じ 順で 出す。 */
function presetAfter(
  mail: (typeof MAILS)[number],
  id: string,
  vars: Record<string, string>,
): string[] {
  return (mail.preset ?? []).filter((p) => p.after === id).map((p) => fill(p.text, vars));
}

/** 送った あとの 受信トレイ（送った メールと、山本社長からの 返事）。 */
function Inbox({
  mail,
  subject,
  replied,
  vars,
  result,
  sent,
  words,
}: {
  mail: (typeof MAILS)[number];
  subject: string;
  replied: boolean;
  vars: Record<string, string>;
  result: MailJudgeResult | null;
  /** 返事が 無い メールで、送った メールの 中身（宛名・候補日・結び）。 */
  sent: string[] | null;
  /** 返事の 中で 学生の 文に 合わせた 行。 */
  words: string[] | null;
}) {
  const reply = mail.reply;
  const body = reply ? spliceReply(reply.body, `mail:${mail.id}`, words) : [];
  return (
    <div className="flex flex-col gap-2" data-testid="mail-inbox">
      <p className="say-ok text-lg" data-testid="mail-verdict" data-ok="true">
        <RubyText text={t("mail.pass")} /> <RubyText text={t("mail.sent")} />
      </p>
      {result && <SourceNote source={result.source} />}
      {!reply ? (
        <article className="pop paper-card overflow-hidden rounded-xl" data-testid="mail-sent">
          <p className="bg-[#1f7a4d] px-4 pt-2.5 pb-1 leading-snug font-extrabold text-white">
            <span aria-hidden>
              <EmojiPic ch="📤" />
            </span>{" "}
            <RubyText text={t("mail.sentMail")} />
          </p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-2 border-b-2 border-dotted border-[#e8d9b8] px-4 pt-2 pb-1 text-sm leading-[2] font-bold">
            <dt className="text-[#6b5a4a]">
              <RubyText text={t("mail.toLabel")} />
            </dt>
            <dd>
              <RubyText text={mail.to.name} /> &lt;{mail.to.address}&gt;
            </dd>
            <dt className="text-[#6b5a4a]">
              <RubyText text={t("mail.subjectLabel")} />
            </dt>
            <dd>
              <RubyText text={subject} />
            </dd>
          </dl>
          <div className="px-4 py-2 text-lg leading-[2] font-bold">
            {(sent ?? []).map((line, i) => (
              <p key={i}>
                <RubyText text={line} />
              </p>
            ))}
          </div>
        </article>
      ) : (
        <>
          <p className="text-lg font-extrabold text-[#17697a]">
            <span aria-hidden>
              <EmojiPic ch="📥" />
            </span>{" "}
            <RubyText text={t("mail.inbox")} />
          </p>
          {!replied ? (
            <p className="font-bold text-[#6b5a4a]" data-testid="mail-wait">
              <RubyText text={t("mail.wait")} />
            </p>
          ) : (
            <article className="pop paper-card overflow-hidden rounded-xl" data-testid="mail-reply">
              <p className="bg-[#1d7a86] px-4 pt-2.5 pb-1 leading-snug font-extrabold text-white">
                <RubyText text={t("mail.arrived", { who: reply.who.replace(/（.*$/, "") })} />
              </p>
              <dl className="grid grid-cols-[auto_1fr] gap-x-2 border-b-2 border-dotted border-[#e8d9b8] px-4 pt-2 pb-1 text-sm leading-[2] font-bold">
                <dt className="text-[#6b5a4a]">
                  <RubyText text={t("mail.fromLabel")} />
                </dt>
                <dd>
                  <RubyText text={reply.who} /> &lt;{reply.address}&gt;
                </dd>
                <dt className="text-[#6b5a4a]">
                  <RubyText text={t("mail.subjectLabel")} />
                </dt>
                <dd>
                  {"Re: "}
                  <RubyText text={subject} />
                </dd>
              </dl>
              <div className="px-4 py-2 text-lg leading-[2.1] font-bold">
                {body.map((line, i) => (
                  <p key={i} className={i === 2 || i === body.length - 1 ? "mt-1.5" : ""}>
                    <GlossText text={fill(line, vars)} />
                  </p>
                ))}
              </div>
            </article>
          )}
        </>
      )}
    </div>
  );
}

function SourceNote({ source }: { source: "ai" | "rule" }) {
  return <span hidden data-testid="mail-source" data-source={source} />;
}
