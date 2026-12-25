import { useState } from "react";
import researchJson from "@content/research.json";
import type { ResearchSite, YoukenPerson } from "@/content/schema";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { withClient } from "@/lib/clients";
import { t, type UiKey } from "@/lib/t";
import {
  hm,
  judgeAsk,
  judgeKotoba,
  judgeMemoLine,
  payOf,
  readHm,
  readNumber,
  useYoukenMemo,
  YOUKEN,
  youkenModeOf,
  type WriteStatus,
  type YoukenMode,
} from "@/lib/youken";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { MateAsk, PanelHead } from "@/ui/hud/panel-parts";
import { RubyText } from "@/ui/RubyText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { EmojiPic, EmojiText, OptHand } from "@/ui/EmojiPic";

const TITLE: Record<YoukenMode, UiKey> = {
  mail: "youken.titleMail",
  rule: "youken.titleRule",
  keisan: "youken.titleKeisan",
  memo: "youken.titleMemo",
};
const MARK: Record<WriteStatus, string> = { ok: "○", partial: "△", missing: "✕" };
const RESULT: Record<WriteStatus, "ok" | "part" | "ng"> = {
  ok: "ok",
  partial: "part",
  missing: "ng",
};
const MG_SITE = withClient(
  (researchJson.sites as ResearchSite[]).find((s) => s.id === "mg") ?? null,
);

/**
 * 受託：要件定義の 前半（台本の panel "youken"。docs/design/19_案件の構成.md §18）。
 * - mail:   お客さまの メールを 読む（言葉は 押すと 助けが 出る）→ メールの 言葉を 2つ、自分の 言葉で 説明する。
 * - rule:   働く 時間の ルール（アプリの 中の 資料）→ 読む 確認 5問（選ぶ 形）。
 * - keisan: 前提と タイムカードを 見て、例の 人の 時間と お金を 自分で 入れる → 15分ごとに まとめた 時の 表 → 確かめる 質問。上級は 2人 多い。
 * - memo:   調べた メモと メールを 見て、気づいた こと 3つと、5つの 箱の 質問を 書く。
 * 判定は ぼかさない（正解・不正解を 書き、次に 見る 所を 1つ 添える）。何回でも やり直せる。書いた 物は 答えの 記録に 残す。
 */
export function YoukenPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  const m = youkenModeOf(mode);
  return (
    <div
      className="pop text-ink laptop flex max-h-full w-full max-w-6xl flex-col overflow-hidden"
      data-testid="youken"
      data-mode={m}
    >
      <PanelHead
        icon={m === "mail" ? "✉️" : m === "rule" ? "📘" : m === "keisan" ? "⏱️" : "📝"}
        title={t(TITLE[m])}
      />
      {m === "mail" && <Mail onDone={onDone} />}
      {m === "rule" && <Rule onDone={onDone} />}
      {m === "keisan" && <Keisan onDone={onDone} />}
      {m === "memo" && <Memo onDone={onDone} />}
    </div>
  );
}

// ── 共通の 部品 ──

function Lead({ text, done }: { text: string; done?: boolean }) {
  return (
    <p
      className={`lead-band px-5 pt-3.5 pb-1.5 text-lg leading-snug font-extrabold ${done ? "is-done" : ""}`}
      role="status"
      data-testid="youken-lead"
    >
      <EmojiText text={done ? "🎉" : "👉"} /> <RubyText text={text} />
    </p>
  );
}

function Verdict({ ok, text }: { ok: boolean; text: string }) {
  return (
    <p
      className={`text-lg leading-relaxed ${ok ? "say-ok" : "say-ng"}`}
      role="status"
      data-testid="youken-verdict"
      data-ok={String(ok)}
    >
      {ok ? "○ " : "✕ "}
      <RubyText text={text} />
    </p>
  );
}

function Btn({
  onClick,
  testId,
  label,
  sub,
  disabled,
}: {
  onClick: () => void;
  testId: string;
  label: UiKey;
  sub?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={`btn ${sub ? "btn-sub" : "btn-primary"} min-h-14 px-7 text-xl`}
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
    >
      <RubyText text={t(label)} />
    </button>
  );
}

const Box = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
  <section className={`flex min-h-0 flex-col gap-3 overflow-y-auto px-4 pt-4 pb-4 ${className}`}>
    {children}
  </section>
);

// ── s01: メールを 読んで、言葉を 説明する ──

function MailView({ compact = false }: { compact?: boolean }) {
  const mail = YOUKEN.mail;
  return (
    <div
      className="paper-card px-5 pt-4 pb-3"
      data-hint-target="youken-mail"
      data-testid="youken-mail"
    >
      <p className="text-sm font-bold text-[#6b5a4a]">
        <RubyText text={`${t("youken.mailFrom")} ${mail.from}`} /> &lt;{mail.address}&gt;
      </p>
      <p className="text-sm font-bold text-[#6b5a4a]">
        <RubyText text={`${t("youken.mailTo")} ${mail.to}`} />
      </p>
      <p className="text-sm font-bold text-[#6b5a4a]">
        <RubyText text={mail.date} />
      </p>
      <p className="mt-2 rounded-xl bg-[#fbeed0] px-3 pt-3 pb-1 text-xl leading-snug font-black">
        <RubyText text={mail.subject} />
      </p>
      <div
        className={`mt-2 flex flex-col ${compact ? "gap-0.5 text-base" : "gap-1 text-lg"} leading-[2.1] font-bold`}
      >
        {mail.body.map((line) => (
          <p key={line}>
            <GlossText text={line} />
          </p>
        ))}
      </div>
    </div>
  );
}

function Mail({ onDone }: { onDone: () => void }) {
  const k = YOUKEN.kotoba;
  const saved = useYoukenMemo((s) => s.kotoba);
  const [pick, setPick] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [done, setDone] = useState<Record<string, string>>({});
  const [verdict, setVerdict] = useState<{ ok: boolean; text: string } | null>(null);
  const finished = Object.keys(done).length >= k.need;

  const check = () => {
    const item = k.items.find((i) => i.id === pick);
    if (!item) {
      setVerdict({ ok: false, text: t("youken.kotobaPick") });
      playSfx("ng");
      return;
    }
    if (done[item.id]) {
      setVerdict({ ok: false, text: k.fixSame });
      return;
    }
    const r = judgeKotoba(item, text);
    logAnswer({
      kind: "write",
      itemId: `youken:kotoba:${item.id}`,
      label: `${item.word}: ${k.frame}`,
      answer: text,
      result: RESULT[r.status],
    });
    if (r.status === "ok") {
      const next = { ...done, [item.id]: text };
      setDone(next);
      useYoukenMemo.getState().set({ kotoba: { ...saved, [item.id]: text } });
      setVerdict({ ok: true, text: k.ok });
      setPick(null);
      setText("");
      playSfx("ok");
    } else {
      setVerdict({
        ok: false,
        text: r.fix === "word" ? k.fixWord : r.fix === "meaning" ? k.fixMeaning : k.fixForm,
      });
      playSfx("ng");
    }
  };

  return (
    <>
      <Lead
        text={finished ? t("youken.kotobaDone") : t("youken.kotobaLead", { n: k.need })}
        done={finished}
      />
      <div className="grid min-h-0 flex-1 gap-0 overflow-y-auto lg:grid-cols-[1.25fr_1fr]">
        <Box>
          <MailView />
        </Box>
        <Box>
          <p className="text-base font-extrabold">
            <RubyText text={t("youken.kotobaPickLead")} />
          </p>
          <div className="flex flex-wrap gap-2">
            {k.items.map((i) => (
              <button
                key={i.id}
                type="button"
                className={`pick-card min-h-12 rounded-full! px-5 pt-3 pb-1.5 text-xl leading-snug font-extrabold ${done[i.id] ? "bg-[#cdeedb]! text-[#14523a]!" : ""}`}
                data-on={pick === i.id ? "true" : undefined}
                onClick={() => {
                  setPick(i.id);
                  setVerdict(null);
                }}
                disabled={Boolean(done[i.id]) || finished}
                data-testid={`youken-word-${i.id}`}
              >
                <EmojiText text={done[i.id] ? "✅ " : ""} />
                <RubyText text={i.word} />
              </button>
            ))}
          </div>
          <p className="sticky-note px-4 pt-5 pb-2 text-lg font-extrabold">
            <RubyText text={`${t("youken.frame")} ${k.frame}`} />
          </p>
          <textarea
            className="input min-h-24 text-xl"
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={finished}
            maxLength={80}
            data-testid="youken-kotoba-input"
          />
          {verdict && <Verdict ok={verdict.ok} text={verdict.text} />}
          <ul className="flex flex-col gap-1">
            {Object.entries(done).map(([id, s]) => (
              <li
                key={id}
                className="rounded-xl bg-white px-3 py-1 text-base leading-[2] font-bold"
              >
                <EmojiPic ch="✅" /> <RubyText text={s} />
              </li>
            ))}
          </ul>
          <div className="mt-auto flex flex-row-reverse flex-wrap items-start justify-end gap-2">
            {!finished && <HintLadder ladder={k.ladder} />}
            {finished ? (
              <Btn onClick={onDone} testId="youken-next" label="hud.next" />
            ) : (
              <Btn onClick={check} testId="youken-check" label="youken.check" />
            )}
          </div>
        </Box>
      </div>
    </>
  );
}

// ── s02: 働く 時間の ルール ──

function Rule({ onDone }: { onDone: () => void }) {
  const r = YOUKEN.rule;
  const [step, setStep] = useState(0);
  const [verdict, setVerdict] = useState<{ ok: boolean; text: string } | null>(null);
  const q = r.questions[step];
  const answer = (i: number) => {
    if (!q || verdict?.ok) return;
    const ok = i === q.answer;
    logAnswer({
      kind: "choice",
      itemId: `youken:rule:${q.id}`,
      label: q.ask,
      answer: q.options[i] ?? "",
      result: ok ? "ok" : "ng",
    });
    setVerdict({ ok, text: ok ? q.ok : q.fix });
    playSfx(ok ? "ok" : "ng");
  };
  return (
    <>
      <Lead text={q ? t("youken.ruleLead") : t("youken.ruleDone")} done={!q} />
      <div className="grid min-h-0 flex-1 gap-0 overflow-y-auto lg:grid-cols-[1.2fr_1fr]">
        <Box>
          <div className="cream-box rounded-[1.6rem] px-4 pt-4 pb-3" data-testid="youken-rule-doc">
            <p className="text-2xl leading-snug font-black text-[#17697a]">
              <RubyText text={r.title} />
            </p>
            {r.rows.map((row) => (
              <div
                key={row.id}
                className="paper-card mt-2 flex items-center gap-3 px-3 py-1.5"
                data-hint-target={`youken-rule-${row.id}`}
              >
                <p className="w-28 shrink-0 rounded-full bg-[#1d7a86] px-2 pt-2.5 pb-1 text-center text-base leading-snug font-extrabold text-white">
                  <RubyText text={row.head} />
                </p>
                <div className="flex flex-col text-lg leading-[2.1] font-bold">
                  {row.lines.map((l) => (
                    <p key={l}>
                      <GlossText text={l} />
                    </p>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Box>
        <Box>
          {q ? (
            <>
              <MateAsk>
                <p className="text-sm font-extrabold text-[#17697a]">
                  <RubyText text={t("research.q")} /> {step + 1} / {r.questions.length}
                </p>
                <p className="text-xl leading-[1.9] font-extrabold" data-testid="youken-ask">
                  <RubyText text={q.ask} />
                </p>
              </MateAsk>
              {q.options.map((o, i) => (
                <button
                  key={o}
                  type="button"
                  className="opt text-xl"
                  onClick={() => answer(i)}
                  data-testid={`youken-option-${i}`}
                >
                  <OptHand />
                  <RubyText text={o} />
                </button>
              ))}
              <GlossChips texts={q.options} ask={q.ask} />
              {verdict && <Verdict ok={verdict.ok} text={verdict.text} />}
              <div className="mt-auto flex flex-row-reverse flex-wrap items-start justify-end gap-2">
                <HintLadder key={q.id} ladder={q.ladder} />
                {verdict?.ok && (
                  <Btn
                    onClick={() => {
                      setStep((n) => n + 1);
                      setVerdict(null);
                    }}
                    testId="youken-next"
                    label="hud.next"
                  />
                )}
              </div>
            </>
          ) : (
            <Btn onClick={onDone} testId="youken-next" label="hud.next" />
          )}
        </Box>
      </div>
    </>
  );
}

// ── s03: 例の 人で 計算する ──

const hmText = (min: number) => {
  const { h, m } = hm(min);
  return t("youken.hm", { h, m });
};
const yenText = (n: number) => t("youken.yen", { n: n.toLocaleString("en-US") });

function TimeCard({ p }: { p: YoukenPerson }) {
  return (
    <div
      className="paper-card px-5 pt-4 pb-3"
      data-hint-target="youken-card"
      data-testid="youken-card"
    >
      <p className="text-xl font-black">
        <EmojiPic ch="🗂️" /> <RubyText text={`${t("youken.card")} — ${p.who}`} />
      </p>
      <p className="text-base font-bold">
        <RubyText text={p.lead} />
      </p>
      <table className="mt-2 w-full border-separate border-spacing-0 text-left text-xl font-bold">
        <thead>
          <tr className="text-sm text-[#7a5a1f]">
            <th className="px-3">
              <RubyText text={t("youken.cardDay")} />
            </th>
            <th className="px-3">
              <RubyText text={t("youken.cardWork")} />
            </th>
            <th className="px-3">
              <RubyText text={t("youken.cardBreak")} />
            </th>
          </tr>
        </thead>
        <tbody>
          {p.days.map((d, i) => (
            <tr key={i} className="odd:bg-[#fbf3e0]">
              <td className="px-3 pt-2 pb-1">
                <RubyText text={d.label} />
              </td>
              <td className="px-3 pt-2 pb-1 tabular-nums">
                {d.shifts.map(([a, b]) => `${a} - ${b}`).join(" / ")}
              </td>
              <td className="px-3 pt-2 pb-1 tabular-nums">
                {d.breaks.length ? d.breaks.map(([a, b]) => `${a} - ${b}`).join(" / ") : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type Stage =
  { kind: "person"; id: string } | { kind: "matome" } | { kind: "ask" } | { kind: "end" };

function Keisan({ onDone }: { onDone: () => void }) {
  const K = YOUKEN.keisan;
  const basic = K.people.filter((p) => !p.advanced);
  const adv = K.people.filter((p) => p.advanced);
  const [advanced, setAdvanced] = useState(false);
  const [stage, setStage] = useState<Stage>({ kind: "person", id: basic[0]!.id });
  const [vals, setVals] = useState<Record<string, string>>({});
  const [marks, setMarks] = useState<Record<string, boolean>>({});
  const [verdict, setVerdict] = useState<{ ok: boolean; text: string } | null>(null);
  const [ask, setAsk] = useState("");

  const person = stage.kind === "person" ? K.people.find((p) => p.id === stage.id)! : null;
  const allOk = person ? person.fields.every((f) => marks[f.id]) : false;

  const nextAfter = (id: string): Stage => {
    const list = advanced ? adv : basic;
    const i = list.findIndex((p) => p.id === id);
    if (i >= 0 && i + 1 < list.length) return { kind: "person", id: list[i + 1]!.id };
    return advanced ? { kind: "end" } : { kind: "matome" };
  };
  const go = (s: Stage) => {
    setStage(s);
    setVals({});
    setMarks({});
    setVerdict(null);
  };

  const check = () => {
    if (!person) return;
    const m: Record<string, boolean> = {};
    let firstFix: string | null = null;
    for (const f of person.fields) {
      const v =
        f.kind === "min"
          ? readHm(vals[`${f.id}-h`] ?? "", vals[`${f.id}-m`] ?? "")
          : readNumber(vals[f.id] ?? "");
      const ok = v === f.answer;
      m[f.id] = ok;
      if (!ok && firstFix === null) firstFix = f.fix;
      logAnswer({
        kind: "write",
        itemId: `youken:keisan:${person.id}:${f.id}`,
        label: `${person.who} ${f.label}`,
        answer:
          f.kind === "min"
            ? `${vals[`${f.id}-h`] ?? ""}:${vals[`${f.id}-m`] ?? ""}`
            : (vals[f.id] ?? ""),
        result: ok ? "ok" : "ng",
      });
    }
    setMarks(m);
    const ok = firstFix === null;
    setVerdict({ ok, text: ok ? t("youken.keisanOk") : firstFix! });
    playSfx(ok ? "ok" : "ng");
  };

  const submitAsk = () => {
    const r = judgeAsk(ask, K.shitsumon.keys);
    logAnswer({
      kind: "write",
      itemId: "youken:keisan:shitsumon",
      label: K.shitsumon.ask,
      answer: ask,
      result: RESULT[r.status],
    });
    if (r.status === "ok") {
      useYoukenMemo.getState().set({ keisanAsk: ask });
      setVerdict({ ok: true, text: K.shitsumon.ok });
      playSfx("ok");
      setStage({ kind: "end" });
    } else {
      setVerdict({ ok: false, text: r.fix === "key" ? K.shitsumon.fixKey : K.shitsumon.fixForm });
      playSfx("ng");
    }
  };

  const leadText =
    stage.kind === "person"
      ? t("youken.keisanLead")
      : stage.kind === "matome"
        ? K.matome.lead
        : stage.kind === "ask"
          ? K.shitsumon.ask
          : t("youken.keisanDone");

  return (
    <>
      <Lead text={leadText} done={stage.kind === "end"} />
      <div
        className="grid min-h-0 flex-1 gap-0 overflow-y-auto lg:grid-cols-[1fr_1.1fr]"
        data-stage={stage.kind === "person" ? stage.id : stage.kind}
        data-testid="youken-keisan"
      >
        <Box>
          <div className="sticky-note px-5 pt-5 pb-3" data-hint-target="youken-zentei">
            <p className="text-lg font-black text-[#2f6f5b]">
              <RubyText text={t("youken.zentei")} />
            </p>
            <ul className="flex flex-col text-base leading-[2.1] font-bold">
              {K.zentei.map((z) => (
                <li key={z}>
                  - <GlossText text={z} />
                </li>
              ))}
              {advanced && (
                <li>
                  - <GlossText text={K.weekly} />
                </li>
              )}
            </ul>
          </div>
          {person && <TimeCard p={person} />}
        </Box>
        <Box>
          {person && (
            <>
              {person.fields.map((f) => (
                <div
                  key={f.id}
                  className="paper-card flex flex-wrap items-center gap-3 px-4 py-3"
                  data-testid={`youken-field-${f.id}`}
                  data-ok={marks[f.id] === undefined ? "" : String(marks[f.id])}
                >
                  <p className="w-40 text-xl font-extrabold">
                    {marks[f.id] === undefined ? "" : marks[f.id] ? "○ " : "✕ "}
                    <RubyText text={f.label} />
                  </p>
                  {f.kind === "min" ? (
                    <>
                      <NumInput
                        value={vals[`${f.id}-h`] ?? ""}
                        onChange={(v) => setVals((s) => ({ ...s, [`${f.id}-h`]: v }))}
                        testId={`youken-in-${f.id}-h`}
                      />
                      <span className="text-lg font-bold">
                        <RubyText text={t("youken.unitH")} />
                      </span>
                      <NumInput
                        value={vals[`${f.id}-m`] ?? ""}
                        onChange={(v) => setVals((s) => ({ ...s, [`${f.id}-m`]: v }))}
                        testId={`youken-in-${f.id}-m`}
                      />
                      <span className="text-lg font-bold">
                        <RubyText text={t("youken.unitM")} />
                      </span>
                    </>
                  ) : (
                    <>
                      <NumInput
                        wide
                        value={vals[f.id] ?? ""}
                        onChange={(v) => setVals((s) => ({ ...s, [f.id]: v }))}
                        testId={`youken-in-${f.id}`}
                      />
                      <span className="text-lg font-bold">
                        <RubyText text={t("youken.unitYen")} />
                      </span>
                    </>
                  )}
                </div>
              ))}
              {verdict && <Verdict ok={verdict.ok} text={verdict.text} />}
              <div className="mt-auto flex flex-row-reverse flex-wrap items-start justify-end gap-2">
                {!allOk && <HintLadder key={person.id} ladder={person.ladder} />}
                {allOk ? (
                  <Btn
                    onClick={() => go(nextAfter(person.id))}
                    testId="youken-next"
                    label="hud.next"
                  />
                ) : (
                  <Btn onClick={check} testId="youken-check" label="youken.check" />
                )}
              </div>
            </>
          )}
          {stage.kind === "matome" && (
            <>
              <p className="text-xl font-black">
                <RubyText text={K.matome.title} />
              </p>
              <table
                className="w-full text-left text-lg font-bold"
                data-hint-target="youken-matome"
                data-testid="youken-matome"
              >
                <thead>
                  <tr className="text-sm text-[#6b5a4a]">
                    <th />
                    <th className="px-3">
                      <RubyText text={t("youken.matomeNone")} />
                    </th>
                    <th className="px-3">
                      <RubyText text={t("youken.matome15")} />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {K.matome.people.map((id) => {
                    const p = K.people.find((x) => x.id === id)!;
                    const a = payOf(p, K.jikyu);
                    const b = payOf(p, K.jikyu, "15");
                    return (
                      <tr key={id} className="odd:bg-[#fbf3e0]">
                        <td className="px-3 pt-2 pb-1">
                          <RubyText text={p.who} />
                        </td>
                        <td className="px-3 pt-2 pb-1">
                          <RubyText text={`${hmText(a.work)} / ${yenText(a.yen)}`} />
                        </td>
                        <td className="px-1 text-[#a3352c]">
                          <RubyText text={`${hmText(b.work)} / ${yenText(b.yen)}`} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="rounded-xl bg-[#fde8e6] px-3 py-1 text-lg leading-[2] font-extrabold">
                <EmojiPic ch="💡" /> <RubyText text={K.matome.note} />
              </p>
              <div className="mt-auto">
                <Btn onClick={() => go({ kind: "ask" })} testId="youken-next" label="hud.next" />
              </div>
            </>
          )}
          {stage.kind === "ask" && (
            <>
              <p className="sticky-note px-4 pt-5 pb-2 text-lg font-extrabold">
                <RubyText text={`${t("youken.frame")} ${K.shitsumon.frame}`} />
              </p>
              <textarea
                className="input min-h-24 text-xl"
                value={ask}
                onChange={(e) => setAsk(e.target.value)}
                maxLength={80}
                data-testid="youken-ask-input"
              />
              {verdict && <Verdict ok={verdict.ok} text={verdict.text} />}
              <div className="mt-auto flex flex-row-reverse flex-wrap items-start justify-end gap-2">
                <HintLadder ladder={K.shitsumon.ladder} />
                <Btn onClick={submitAsk} testId="youken-check" label="youken.check" />
              </div>
            </>
          )}
          {stage.kind === "end" && (
            <>
              {verdict && <Verdict ok={verdict.ok} text={verdict.text} />}
              <div className="mt-auto flex flex-wrap gap-2">
                {!advanced && (
                  <Btn
                    sub
                    onClick={() => {
                      setAdvanced(true);
                      go({ kind: "person", id: adv[0]!.id });
                    }}
                    testId="youken-more"
                    label="youken.more"
                  />
                )}
                <Btn onClick={onDone} testId="youken-close" label="youken.close" />
              </div>
            </>
          )}
        </Box>
      </div>
    </>
  );
}

function NumInput({
  value,
  onChange,
  testId,
  wide,
}: {
  value: string;
  onChange: (v: string) => void;
  testId: string;
  wide?: boolean;
}) {
  return (
    <input
      inputMode="numeric"
      className={`input min-h-14 ${wide ? "w-40!" : "w-24!"} text-right text-2xl font-extrabold tabular-nums`}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      maxLength={8}
      data-testid={testId}
    />
  );
}

// ── s04: 気づいた こと と 質問 ──

function Memo({ onDone }: { onDone: () => void }) {
  const M = YOUKEN.memo;
  const memo = useYoukenMemo();
  const [kizuki, setKizuki] = useState<string[]>(() =>
    Array.from({ length: M.kizuki }, (_, i) => memo.kizuki[i] ?? ""),
  );
  const [asks, setAsks] = useState<Record<string, string>>(() => ({ ...memo.shitsumon }));
  const [marks, setMarks] = useState<Record<string, { status: WriteStatus; fix: string | null }>>(
    {},
  );
  const [done, setDone] = useState(false);

  const fixText = (f: string | null) =>
    f === "short" ? M.fixShort : f === "ask" ? M.fixAsk : f === "same" ? M.fixSame : "";

  const check = () => {
    const all = [...kizuki, ...M.boxes.map((b) => asks[b.id] ?? "")];
    const out: typeof marks = {};
    kizuki.forEach((s, i) => {
      const others = all.filter((_, j) => j !== i);
      const r = judgeMemoLine(s, "kizuki", others, M.min);
      out[`kizuki-${i}`] = r;
      logAnswer({
        kind: "write",
        itemId: `youken:memo:kizuki-${i + 1}`,
        label: t("youken.kizuki"),
        answer: s,
        result: RESULT[r.status],
      });
    });
    M.boxes.forEach((b, i) => {
      const s = asks[b.id] ?? "";
      const others = all.filter((_, j) => j !== kizuki.length + i);
      const r = judgeMemoLine(s, "shitsumon", others, M.min);
      out[b.id] = r;
      logAnswer({
        kind: "write",
        itemId: `youken:memo:${b.id}`,
        label: b.label,
        answer: s,
        result: RESULT[r.status],
      });
    });
    setMarks(out);
    const ok = Object.values(out).every((r) => r.status === "ok");
    useYoukenMemo.getState().set({ kizuki, shitsumon: asks });
    setDone(ok);
    playSfx(ok ? "ok" : "ng");
  };

  const line = (
    key: string,
    label: string,
    help: string | null,
    value: string,
    set: (v: string) => void,
  ) => {
    const r = marks[key];
    return (
      <div
        key={key}
        className="flex flex-col gap-1 rounded-xl bg-white p-2"
        data-testid={`youken-memo-${key}`}
        data-ok={r ? String(r.status === "ok") : ""}
      >
        <p className="text-base font-extrabold">
          {r ? `${MARK[r.status]} ` : ""}
          <RubyText text={label} />
          {help && (
            <span className="ml-2 text-sm font-bold text-[#6b5a4a]">
              <RubyText text={help} />
            </span>
          )}
        </p>
        <input
          className="input text-lg"
          value={value}
          onChange={(e) => set(e.target.value)}
          maxLength={80}
          disabled={done}
          data-testid={`youken-memo-in-${key}`}
        />
        {r && r.status !== "ok" && (
          <p className="text-base font-extrabold text-[#a3352c]">
            <RubyText text={fixText(r.fix)} />
          </p>
        )}
      </div>
    );
  };

  return (
    <>
      <Lead
        text={
          done ? t("youken.memoDone") : t("youken.memoLead", { k: M.kizuki, q: M.boxes.length })
        }
        done={done}
      />
      <div className="grid min-h-0 flex-1 gap-0 overflow-y-auto lg:grid-cols-[1fr_1.3fr]">
        <Box>
          <div className="cream-box rounded-[1.4rem] p-3" data-hint-target="youken-research">
            <p className="text-lg font-black">
              <EmojiPic ch="📝" /> <RubyText text={MG_SITE?.memoTitle ?? ""} />
            </p>
            <ul className="flex flex-col text-base leading-[2] font-bold">
              {(MG_SITE?.questions ?? []).map((q) => (
                <li key={q.id}>
                  - <RubyText text={q.memo} />
                </li>
              ))}
              {memo.keisanAsk && (
                <li>
                  - <RubyText text={`${t("youken.keisanAskMemo")} ${memo.keisanAsk}`} />
                </li>
              )}
            </ul>
          </div>
          <MailView compact />
        </Box>
        <Box>
          <p className="text-lg font-black">
            <RubyText text={t("youken.kizuki")} />
          </p>
          {kizuki.map((s, i) =>
            line(`kizuki-${i}`, `${t("youken.kizuki")} ${i + 1}`, null, s, (v) =>
              setKizuki((arr) => arr.map((x, j) => (j === i ? v : x))),
            ),
          )}
          <p className="text-lg font-black">
            <RubyText text={t("youken.shitsumon")} />
          </p>
          {M.boxes.map((b) =>
            line(b.id, b.label, b.help, asks[b.id] ?? "", (v) =>
              setAsks((s) => ({ ...s, [b.id]: v })),
            ),
          )}
          <div className="mt-auto flex flex-row-reverse flex-wrap items-start justify-end gap-2">
            {!done && <HintLadder ladder={M.ladder} />}
            {done ? (
              <Btn onClick={onDone} testId="youken-next" label="hud.next" />
            ) : (
              <Btn onClick={check} testId="youken-check" label="youken.check" />
            )}
          </div>
        </Box>
      </div>
    </>
  );
}
