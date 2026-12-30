import { useMemo, useState } from "react";
import type { MeetingFile } from "@/content/schema";
import { judgeMinutes } from "@/lib/ai/minutes-decision";
import { logAnswer } from "@/lib/answers";
import type { AnswerResult } from "@/lib/answers-rules";
import { playSfx } from "@/lib/audio";
import {
  meetingContent,
  MINUTES_FIELD_IDS,
  MINUTES_MAX,
  minutesFix,
  minutesMemo,
  minutesOf,
  useMeetingNotes,
  type MinutesFieldId,
  type MinutesJudgeResult,
  type MinutesNotes,
  type MinutesStatus,
  type MinutesTexts,
} from "@/lib/meeting";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { RubyText } from "@/ui/RubyText";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";

/**
 * 議事録を 書く（ミーティングの 上級の おわり。台本の panel "minutes"、mode は ミーティングの id。03_ステージ2.md §9-4）。
 * 3つの 欄（決まった こと・まだ 決まって いない こと・次に する こと）を 自分で 書く（選ぶ 形に しない。必ず守るルール3）。
 * 書く 助けは 欄の 説明だけ（文の 型・お手本は 出さない）。横に ミーティングの メモ（開いた カード・半分の カード・相談中の こと）。
 * 判定は 欄ごとに ○△✕と 次に する こと。キーが あれば Gemini Decision、無ければ 決まり（src/lib/meeting/minutes.ts）。
 * 作業の 画面なので、画面 いっぱいに 使う（tomy さん 2026-12-08）。
 */
export function MinutesPanel({ meetingId, onDone }: { meetingId: string; onDone: () => void }) {
  const m = useMemo(() => meetingContent(meetingId), [meetingId]);
  if (!m || !minutesOf(m)) return null;
  return <Minutes m={m} onDone={onDone} />;
}

const STATUS_MARK: Record<MinutesStatus, string> = { ok: "○", partial: "△", missing: "✕" };
const STATUS_BG: Record<MinutesStatus, string> = {
  ok: "bg-[#1f8a5c]",
  partial: "bg-[#b8741a]",
  missing: "bg-[#c43a4b]",
};
const STATUS_TEXT: Record<MinutesStatus, string> = {
  ok: "text-[#157a4e]",
  partial: "text-[#8a540c]",
  missing: "text-[#b4323f]",
};
const ANSWER: Record<MinutesStatus, AnswerResult> = { ok: "ok", partial: "part", missing: "ng" };

function Minutes({ m, onDone }: { m: MeetingFile; onDone: () => void }) {
  const mn = minutesOf(m)!;
  const stored = useMeetingNotes();
  // メモは この ミーティングの 分だけ。山本社長が 台本で「相談中」と 言った ことは いつも 入れる
  const notes: MinutesNotes = useMemo(() => {
    const mine = stored.meetingId === m.id;
    const undecided = [...new Set([...(mine ? stored.undecided : []), ...mn.said])];
    return {
      opened: mine ? stored.opened : [],
      half: mine ? stored.half : [],
      undecided,
    };
  }, [stored, m.id, mn.said]);

  const [texts, setTexts] = useState<MinutesTexts>({ decided: "", open: "", next: "" });
  const [phase, setPhase] = useState<"write" | "judging" | "checked">("write");
  const [result, setResult] = useState<MinutesJudgeResult | null>(null);
  // 3回 続けて 合格できない と、見本と「つぎへ」が 出る（見本なしでも 止まったままに しない）
  const [fails, setFails] = useState(0);

  const send = async () => {
    if (phase === "judging") return;
    setPhase("judging");
    const r = await judgeMinutes(useSettings.getState().geminiKey, m, texts, notes);
    setResult(r);
    setPhase("checked");
    playSfx(r.passed ? "ok" : "card");
    // 答えの 記録（欄ごとに 1回。送る たびに 1回）
    for (const f of mn.fields) {
      logAnswer({
        kind: "write",
        itemId: `minutes:${m.id}:${f.id}`,
        label: f.label,
        answer: texts[f.id].trim(),
        result: ANSWER[r.items[f.id]],
        ...(r.source === "ai" ? { judge: "ai" as const } : {}),
      });
    }
    if (r.passed) {
      const memo = minutesMemo(m, texts);
      usePlay.setState((s) => ({ vars: { ...s.vars, minutes: memo } }));
    } else setFails((n) => n + 1);
  };

  /** 見本を 見て 先へ（3回 続けて 合格できなかった とき）。メモには 書いた 文を そのまま 残す。 */
  const skipWithModel = () => {
    logAnswer({
      kind: "write",
      itemId: `minutes:${m.id}:model`,
      label: t("minutes.skip"),
      answer: "(model)",
      result: "ng",
    });
    const memo = minutesMemo(m, texts);
    usePlay.setState((s) => ({ vars: { ...s.vars, minutes: memo } }));
    onDone();
  };

  const firstFix = result
    ? MINUTES_FIELD_IDS.map((id) => minutesFix(m, result, id)).find(Boolean)
    : null;
  const passed = phase === "checked" && result?.passed;
  const opened = [...m.cards, ...m.bonus].filter((c) => notes.opened.includes(c.id));
  const halves = m.cards.filter((c) => notes.half.includes(c.id) && !notes.opened.includes(c.id));
  const undecided = m.undecided.filter((u) => notes.undecided.includes(u.id));

  return (
    <div
      className="veil pointer-events-auto fixed inset-0 z-20 flex items-stretch justify-center px-1 pt-[var(--hud-bar)] pb-1 sm:px-2 sm:pb-2"
      data-testid="minutes"
      data-phase={phase}
    >
      <div className="pop laptop text-ink flex w-full max-w-[1400px] flex-col overflow-hidden">
        {/* 上の 帯（濃い 地に 白い 字） */}
        <div className="work-head work-head-green flex flex-wrap items-center gap-3 px-5 py-2 text-white">
          <span className="head-icon" aria-hidden>
            <EmojiPic ch="📝" />
          </span>
          <h2 className="pt-1.5 text-2xl leading-snug font-black text-white">
            <RubyText text={mn.title} />
          </h2>
          <span className="rounded-full bg-white/20 px-4 pt-2.5 pb-1 text-base leading-tight font-extrabold text-white">
            <RubyText text={m.title} />
          </span>
          <p className="text-base font-bold text-white">
            <RubyText text={t("minutes.lead")} />
          </p>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-4 pb-2 md:flex-row">
          {/* 左: ミーティングの メモ */}
          <aside
            className="sticky-note mt-1 flex flex-col gap-2 px-5 pt-5 pb-3 md:w-[36%] md:overflow-y-auto"
            data-testid="minutes-notes"
          >
            <p className="text-xl leading-snug font-black text-[#8a3b22]">
              <EmojiPic ch="🗒️" /> <RubyText text={t("minutes.notes")} />
            </p>
            <NoteHead text={t("minutes.opened")} color="text-[#157a4e]" />
            {opened.length === 0 && <NoneLine />}
            {opened.map((c) => (
              <p
                key={c.id}
                className="text-base leading-[1.9] font-bold"
                data-testid="minutes-note-opened"
              >
                <EmojiPic ch="✅" /> <EmojiText text={c.icon} />{" "}
                <RubyText text={`${c.label}: ${c.short}`} />
              </p>
            ))}
            {m.adv && <NoteHead text={t("minutes.half")} color="text-[#33437f]" />}
            {m.adv && halves.length === 0 && <NoneLine />}
            {halves.map((c) => (
              <p
                key={c.id}
                className="text-base leading-[1.9] font-bold"
                data-testid="minutes-note-half"
              >
                <EmojiText text={m.adv!.cards[c.id]?.kind === "reason" ? "💬" : "🌫️"} />{" "}
                <EmojiText text={c.icon} />{" "}
                <RubyText text={`${c.label}: 「${m.adv!.cards[c.id]?.first ?? ""}」`} />
              </p>
            ))}
            <NoteHead text={t("minutes.undecided")} color="text-[#4d5fa8]" />
            {undecided.length === 0 && <NoneLine />}
            {undecided.map((u) => (
              <p
                key={u.id}
                className="text-base leading-[1.9] font-bold"
                data-testid="minutes-note-undecided"
              >
                <EmojiPic ch="⏳" /> <EmojiText text={u.icon} /> <RubyText text={u.label} />
              </p>
            ))}
          </aside>

          {/* 右: 3つの 欄 */}
          <section className="flex min-w-0 flex-1 flex-col gap-3">
            {mn.fields.map((f) => {
              const st = phase === "checked" && result ? result.items[f.id] : null;
              const fix = st && result ? minutesFix(m, result, f.id) : null;
              return (
                <div
                  key={f.id}
                  className="paper-card flex flex-col gap-2 px-5 pt-4 pb-4"
                  data-testid={`minutes-item-${f.id}`}
                  data-status={st ?? ""}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    {st && (
                      <span
                        className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-xl font-black text-white ${STATUS_BG[st]}`}
                        aria-label={st}
                      >
                        {STATUS_MARK[st]}
                      </span>
                    )}
                    <label
                      htmlFor={`minutes-${f.id}`}
                      className="rounded-full bg-[#2b8562] px-4 pt-2.5 pb-1 text-lg leading-tight font-extrabold text-white"
                    >
                      <RubyText text={f.label} />
                    </label>
                    <span className="text-cocoa text-base font-bold">
                      <RubyText text={f.help} />
                    </span>
                  </div>
                  <textarea
                    id={`minutes-${f.id}`}
                    className="input min-h-16 w-full text-lg"
                    rows={2}
                    maxLength={MINUTES_MAX}
                    value={texts[f.id]}
                    onChange={(e) => {
                      const v = e.target.value;
                      setTexts((prev) => ({ ...prev, [f.id as MinutesFieldId]: v }));
                      if (phase === "checked") setPhase("write");
                    }}
                    disabled={Boolean(passed)}
                    data-testid={`minutes-input-${f.id}`}
                  />
                  {st && (
                    <p
                      className={`text-base leading-[1.9] font-extrabold ${STATUS_TEXT[st]}`}
                      data-testid={`minutes-fix-${f.id}`}
                    >
                      <RubyText text={fix ?? t("minutes.okLine")} />
                    </p>
                  )}
                </div>
              );
            })}
          </section>
        </div>

        {/* 下: 判定と ボタン */}
        <div className="flex flex-wrap items-center gap-3 px-5 pt-2 pb-4">
          {phase === "checked" && result && (
            <p
              className={`min-w-0 flex-1 text-lg leading-relaxed ${result.passed ? "say-ok" : "say-ng"}`}
              data-testid="minutes-verdict"
              data-ok={result.passed}
              data-source={result.source}
            >
              <RubyText
                text={result.passed ? t("minutes.pass") : `${t("minutes.fail")} ${firstFix ?? ""}`}
              />
            </p>
          )}
          {phase === "judging" && (
            <p className="text-cocoa flex-1 animate-pulse font-extrabold">
              <RubyText text={t("minutes.judging")} />
            </p>
          )}
          {phase === "checked" && !passed && fails >= 3 && mn.model && (
            <div
              className="flex min-w-0 flex-1 flex-col gap-0.5 rounded-[1.2rem] bg-[#ffeeb8] px-4 pt-3 pb-2 text-base font-bold"
              data-testid="minutes-model"
            >
              <p className="font-extrabold text-[#8a5a00]">
                <RubyText text={t("minutes.modelHead")} />
              </p>
              {mn.fields.map((f) => (
                <p key={f.id}>
                  <RubyText text={f.label} />
                  {"："}
                  <RubyText text={mn.model?.[f.id] ?? ""} />
                </p>
              ))}
              <button
                type="button"
                className="btn btn-sub mt-1 min-h-11 self-start px-4 text-base"
                onClick={skipWithModel}
                data-testid="minutes-skip"
              >
                <RubyText text={t("minutes.skip")} /> <BtnIcon name="next" end />
              </button>
            </div>
          )}
          {phase === "write" && <span className="flex-1" />}
          {passed ? (
            <button
              type="button"
              className="btn btn-primary min-h-14 px-8 text-xl"
              onClick={onDone}
              data-testid="minutes-next"
            >
              <RubyText text={t("minutes.next")} /> <BtnIcon name="next" end />
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary min-h-14 px-8 text-xl"
              disabled={phase !== "write"}
              onClick={() => void send()}
              data-testid="minutes-send"
            >
              <BtnIcon name="eyes" />
              <RubyText text={t("minutes.send")} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function NoteHead({ text, color }: { text: string; color: string }) {
  return (
    <p className={`mt-1 text-sm font-extrabold ${color}`}>
      <RubyText text={text} />
    </p>
  );
}

function NoneLine() {
  return (
    <p className="text-cocoa text-base font-bold">
      <RubyText text={t("minutes.none")} />
    </p>
  );
}
