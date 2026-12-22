import { useState } from "react";
import type { JikoData } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import { JIKO, syncFreeCards } from "@/lib/jiko/data";
import {
  answered,
  buildIntro,
  fillTemplate,
  type JikoAnswer,
  type JikoMode,
  type JikoPrep,
} from "@/lib/jiko/rules";
import { t } from "@/lib/t";
import { looksJapanese } from "@/lib/voice-check";
import { JikoCardImage } from "@/ui/jiko/JikoCardImage";
import { GlossChips } from "@/ui/GlossChips";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";

type Question = JikoData["questions"][number];
type Field = NonNullable<Question["b"]>;

const BASE = import.meta.env.BASE_URL;

/**
 * 自己紹介の 準備（docs/design/17_自己紹介.md §2）。学生の 端末の 台本（panel "jiko-prep"）と、
 * 欠席だった 学生が 先生の 端末で 準備から やる とき（自己紹介タイム）の 両方で 使う。
 *
 * 1. はじめは「自分で 書く」（tomy さん 2026-12-15「デフォは自由入力で」）。上の 切りかえで「テンプレートを 使う」にも できる。
 * 2. 質問を 1つずつ（1画面 1つ）。答えの 助け（文の 形・例・例の 札・絵の カード）は「ヒントを 見る」を 押した ときだけ 出す
 *    （tomy さん 2026-12-15「ヒントは押さない限り表示しないように」）。
 *    テンプレートは 言葉を 書くと 文が できる。カードは 言葉を 知らない ときの 助けで、入った 言葉は 書きかえて よい。
 *    書く 練習なので、選ぶ だけでは 終わらない（ルール3）。
 * 3. できた 文（最初は「おはようございます」、最後は「どうぞ よろしく おねがいします」）を 見て、終わる。
 */
export function JikoPrepForm({
  initial,
  onChange,
  onDone,
  doneLabel,
}: {
  initial: JikoPrep;
  onChange?: (p: JikoPrep) => void;
  onDone: (p: JikoPrep) => void;
  doneLabel?: string;
}) {
  const [prep, setPrepState] = useState<JikoPrep>(initial);
  const [step, setStep] = useState<number | "done">(0);
  const [warn, setWarn] = useState(false);

  const setPrep = (p: JikoPrep) => {
    setPrepState(p);
    onChange?.(p);
  };
  const qs = JIKO.questions;

  const pickMode = (mode: JikoMode) => {
    if (mode === prep.mode) return;
    playSfx("card");
    setWarn(false);
    setPrep(mode === "free" ? syncFreeCards({ ...prep, mode }) : { ...prep, mode });
  };

  const next = () => {
    if (typeof step !== "number") return;
    const q = qs[step]!;
    if (!answered(q, prep, looksJapanese)) {
      playSfx("ng");
      setWarn(true);
      return;
    }
    setWarn(false);
    playSfx("ok");
    setStep(step + 1 >= qs.length ? "done" : step + 1);
  };

  return (
    <div
      className="pop text-ink flex max-h-[min(92vh,var(--panel-h))] w-full max-w-4xl flex-col overflow-hidden rounded-[28px] border-[3px] border-[#e6d4b3] bg-[#fffdf8] shadow-2xl"
      data-testid="jiko-prep"
      data-step={String(step)}
      data-mode={prep.mode}
    >
      <header className="flex items-center gap-3 bg-[#d9772b] px-5 py-2.5 text-white">
        <span aria-hidden className="text-2xl">
          🎤
        </span>
        <span className="text-xl font-extrabold">
          <RubyText text={t("jiko.prepTitle")} />
        </span>
        {typeof step === "number" && (
          <span className="ml-auto flex items-center gap-1.5" aria-hidden>
            {qs.map((q, i) => (
              <span
                key={q.id}
                className={`h-3 w-3 rounded-full border-2 border-white ${i <= step ? "bg-white" : "bg-transparent"}`}
              />
            ))}
          </span>
        )}
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4 sm:p-5">
        {typeof step === "number" && (
          <>
            <ModeSwitch mode={prep.mode} onPick={pickMode} />
            <QuestionStep
              key={`${prep.mode}-${step}`}
              q={qs[step]!}
              no={step}
              prep={prep}
              warn={warn}
              onChange={(p) => {
                setWarn(false);
                setPrep(p);
              }}
            />
          </>
        )}
        {step === "done" && <IntroLines prep={prep} />}
      </div>

      <footer className="flex flex-wrap items-center gap-2 border-t-2 border-[#f0e2c8] bg-[#fff8ec] px-4 py-3">
        {step !== 0 && (
          <button
            type="button"
            className="btn btn-sub px-4 py-2"
            onClick={() => {
              setWarn(false);
              if (step === "done") setStep(qs.length - 1);
              else setStep(step - 1);
            }}
            data-testid="jiko-prep-back"
          >
            <RubyText text={t("jiko.back")} />
          </button>
        )}
        <span className="flex-1" />
        {typeof step === "number" && (
          <button
            type="button"
            className="btn btn-primary min-h-12 px-6 text-lg"
            onClick={next}
            data-testid="jiko-prep-next"
          >
            <RubyText text={t(step + 1 >= qs.length ? "jiko.toIntro" : "jiko.next")} />
          </button>
        )}
        {step === "done" && (
          <button
            type="button"
            className="btn btn-primary min-h-12 px-6 text-lg"
            onClick={() => {
              playSfx("cheer");
              onDone(prep);
            }}
            data-testid="jiko-prep-done"
          >
            <RubyText text={doneLabel ?? t("jiko.prepDone")} />
          </button>
        )}
      </footer>
    </div>
  );
}

/** 書き方の 切りかえ（はじめは「自分で 書く」）。 */
function ModeSwitch({ mode, onPick }: { mode: JikoMode; onPick: (m: JikoMode) => void }) {
  const item = (m: JikoMode, icon: string, label: "jiko.modeFree" | "jiko.modeTemplate") => {
    const on = mode === m;
    return (
      <button
        type="button"
        aria-pressed={on}
        className={`flex items-center gap-1.5 rounded-full border-[3px] px-4 py-1.5 text-base font-extrabold transition ${on ? "border-[#d9772b] bg-[#d9772b] text-white shadow-[0_3px_0_#9c5214]" : "border-[#e6d4b3] bg-white text-[#7a5a3a] hover:border-[#f0b77a]"}`}
        onClick={() => onPick(m)}
        data-testid={`jiko-mode-${m}`}
      >
        <span aria-hidden>{icon}</span>
        <RubyText text={t(label)} />
      </button>
    );
  };
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="jiko-prep-mode">
      <span className="text-cocoa text-sm font-extrabold">
        <RubyText text={t("jiko.modeAsk")} />
      </span>
      {item("free", "✍️", "jiko.modeFree")}
      {item("template", "🧩", "jiko.modeTemplate")}
    </div>
  );
}

function QuestionStep({
  q,
  no,
  prep,
  warn,
  onChange,
}: {
  q: Question;
  no: number;
  prep: JikoPrep;
  warn: boolean;
  onChange: (p: JikoPrep) => void;
}) {
  const [hint, setHint] = useState(false);
  const ans: JikoAnswer = prep.answers[q.id] ?? { a: "" };
  const setAns = (patch: Partial<JikoAnswer>) =>
    onChange({ ...prep, answers: { ...prep.answers, [q.id]: { ...ans, ...patch } } });
  const line = prep.mode === "template" ? fillTemplate(q.template, ans) : "";
  const ready = answered(q, prep, looksJapanese);
  const freeText = prep.free[q.id] ?? "";
  const setFree = (text: string, card?: { field: "a" | "b"; id: string }) => {
    const answers = card
      ? {
          ...prep.answers,
          [q.id]: { ...ans, ...(card.field === "a" ? { aCard: card.id } : { bCard: card.id }) },
        }
      : prep.answers;
    onChange(syncFreeCards({ ...prep, answers, free: { ...prep.free, [q.id]: text } }));
  };

  return (
    <div className="flex flex-col gap-3" data-testid={`jiko-q-${q.id}`}>
      <div className="flex flex-wrap items-start gap-3">
        <img
          src={`${BASE}img/people/hendy.webp`}
          alt=""
          className="h-14 w-14 shrink-0 rounded-full border-[3px] border-white bg-[#cfe6f7] object-cover shadow"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1 rounded-2xl rounded-tl-sm bg-white px-4 py-2 shadow-sm">
          <span className="text-cocoa text-xs font-extrabold">
            <RubyText text={t("jiko.qNo", { n: no + 1, total: JIKO.questions.length })} />
          </span>
          <span className="flex flex-wrap items-center gap-2 text-xl font-extrabold">
            <RubyText text={q.ask} />
            <SpeakButton text={q.ask} who="hendy" variant="icon" />
          </span>
          {q.sub && (
            <span className="text-cocoa text-sm font-bold">
              <RubyText text={q.sub} />
            </span>
          )}
        </div>
        {/* ヒントは 押した ときだけ（学生が 見つけやすい ように、質問の 横に 大きく 置く） */}
        <button
          type="button"
          aria-expanded={hint}
          className={`btn btn-gold min-h-14 shrink-0 self-center px-5 text-lg ${hint ? "" : "ring-4 ring-[#ffe08a]"}`}
          onClick={() => {
            playSfx("card");
            setHint((h) => !h);
          }}
          data-testid="jiko-hint-btn"
        >
          {/* 電球だけ ゆっくり 動かして 目に 入る ように する（ボタンは 動かさない） */}
          <span aria-hidden className={`mr-1 inline-block text-2xl ${hint ? "" : "bob"}`}>
            💡
          </span>
          <RubyText text={t(hint ? "jiko.hintClose" : "jiko.hintOpen")} />
        </button>
      </div>

      {prep.mode === "free" ? (
        <>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-bold">
              <RubyText text={t("jiko.freeLabel")} />
            </span>
            <textarea
              className="input min-h-24 text-lg"
              value={freeText}
              onChange={(e) => setFree(e.target.value)}
              data-testid="jiko-free-input"
            />
          </label>
          {hint && (
            <FreeHint
              q={q}
              onWord={(word, card) => setFree(`${freeText}${word}`, card)}
              picked={ans}
            />
          )}
        </>
      ) : (
        <>
          <FieldInput
            field={q.a}
            value={ans.a}
            card={ans.aCard}
            help={hint}
            onChange={(a, aCard) => setAns({ a, aCard })}
            testid="jiko-a"
          />
          {q.b && (
            <FieldInput
              field={q.b}
              value={ans.b ?? ""}
              card={ans.bCard}
              help={hint}
              onChange={(b, bCard) => setAns({ b, bCard })}
              testid="jiko-b"
            />
          )}
          <div
            className={`rounded-2xl border-2 px-4 py-2 ${ready ? "border-[#2f9e6e] bg-[#eefaf3]" : "border-dashed border-[#e6d4b3] bg-white"}`}
            data-testid="jiko-line"
          >
            <span className="text-cocoa text-xs font-extrabold">
              <RubyText text={t("jiko.lineLabel")} />
            </span>
            <p className="text-lg font-extrabold">
              <RubyText text={line} />
            </p>
          </div>
        </>
      )}
      {warn && (
        <p className="text-lg font-extrabold text-[#b03a2e]" data-testid="jiko-warn">
          <RubyText text={t(prep.mode === "free" ? "jiko.warnFree" : "jiko.warnTemplate")} />
        </p>
      )}
    </div>
  );
}

/** 自分で 書く ときの ヒント（文の 形・例・例の 札・絵の カード）。押すと 言葉が 文の 終わりに 入る。 */
function FreeHint({
  q,
  picked,
  onWord,
}: {
  q: Question;
  picked: JikoAnswer;
  onWord: (word: string, card?: { field: "a" | "b"; id: string }) => void;
}) {
  const form = q.template
    .replace("%a%", `（${q.a.label}）`)
    .replace("%b%", q.b ? `（${q.b.label}）` : "");
  const example = fillTemplate(q.template, { a: q.a.example, b: q.b?.example ?? "" });
  const fields = [
    { key: "a" as const, field: q.a, card: picked.aCard },
    ...(q.b ? [{ key: "b" as const, field: q.b, card: picked.bCard }] : []),
  ];
  return (
    <div
      className="pop flex flex-col gap-2 rounded-2xl border-[3px] border-[#f0b77a] bg-[#fff8ec] p-3"
      data-testid="jiko-hint"
    >
      <p className="flex flex-wrap items-baseline gap-2">
        <span className="rounded-full bg-[#d9772b] px-2.5 py-0.5 text-xs font-extrabold text-white">
          <RubyText text={t("jiko.hintForm")} />
        </span>
        <span className="text-lg font-extrabold" data-testid="jiko-hint-form">
          <RubyText text={form} />
        </span>
      </p>
      <p className="flex flex-wrap items-baseline gap-2">
        <span className="rounded-full bg-[#5b7bb0] px-2.5 py-0.5 text-xs font-extrabold text-white">
          <RubyText text={t("jiko.hintExample")} />
        </span>
        <span className="text-base font-bold">
          <RubyText text={example} />
        </span>
      </p>
      {fields.map(({ key, field, card }) => (
        <WordHelp
          key={key}
          field={field}
          card={card}
          onPick={(word, id) => onWord(word, id ? { field: key, id } : undefined)}
          testid={`jiko-${key}`}
          showLabel={fields.length > 1}
        />
      ))}
    </div>
  );
}

function FieldInput({
  field,
  value,
  card,
  help,
  onChange,
  testid,
}: {
  field: Field;
  value: string;
  card?: string;
  /** ヒント（例・例の 札・絵の カード）を 出すか。 */
  help: boolean;
  onChange: (text: string, card?: string) => void;
  testid: string;
}) {
  const cards = field.kind === "card" ? (JIKO.cards[field.cards ?? ""] ?? []) : [];
  // 書いた 言葉が カードの 言葉と 同じなら、その カードを 選んだ ことに する（聞いて いる 学生の 絵の 問題に 使う）
  const typed = (text: string) => onChange(text, cards.find((c) => c.word === text.trim())?.id);
  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1">
        <span className="flex flex-wrap items-end gap-2 text-sm font-bold">
          <RubyText text={field.label} />
          {help && (
            <span className="text-cocoa text-xs">
              <RubyText text={t("jiko.example", { ex: field.example })} />
            </span>
          )}
        </span>
        <input
          className="input text-lg"
          value={value}
          onChange={(e) => typed(e.target.value)}
          data-testid={`${testid}-input`}
        />
      </label>
      {help && (
        <WordHelp
          field={field}
          card={card}
          onPick={(word, id) => (id ? onChange(word, id) : typed(word))}
          testid={testid}
        />
      )}
    </div>
  );
}

/** 例の 札と 絵の カード（ヒントを 見る ときだけ 出す）。 */
function WordHelp({
  field,
  card,
  onPick,
  testid,
  showLabel,
}: {
  field: Field;
  card?: string;
  onPick: (word: string, cardId?: string) => void;
  testid: string;
  showLabel?: boolean;
}) {
  const cards = field.kind === "card" ? (JIKO.cards[field.cards ?? ""] ?? []) : [];
  if (!field.chips && cards.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      {showLabel && (
        <span className="text-xs font-extrabold">
          <RubyText text={field.label} />
        </span>
      )}
      {field.chips && (
        <div className="flex flex-wrap gap-1.5">
          {field.chips.map((c) => (
            <button
              key={c}
              type="button"
              className="rounded-full border-2 border-[#e6d4b3] bg-white px-3 py-1 text-sm font-bold"
              onClick={() => onPick(c)}
              data-testid={`${testid}-chip`}
            >
              <RubyText text={c} />
            </button>
          ))}
          <GlossChips className="w-full" texts={field.chips} />
        </div>
      )}
      {cards.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-cocoa text-xs font-extrabold">
            <RubyText text={t("jiko.cardHelp")} />
          </span>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {cards.map((c) => {
              const on = card === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={on}
                  className={`flex flex-col items-center gap-1 rounded-2xl border-[3px] bg-white p-1.5 transition ${on ? "border-[#d9772b] shadow-[0_4px_0_#b45a0c]" : "border-[#efe3cc] hover:border-[#f0b77a]"}`}
                  onClick={() => {
                    playSfx("card");
                    onPick(c.word, c.id);
                  }}
                  data-testid={`${testid}-card-${c.id}`}
                >
                  <JikoCardImage card={c} size={64} />
                  <span className="text-sm font-extrabold">
                    <RubyText text={c.word} />
                  </span>
                </button>
              );
            })}
          </div>
          <GlossChips texts={cards.map((c) => c.word)} />
        </div>
      )}
    </div>
  );
}

/** できた 自己紹介の 文。 */
export function IntroLines({ prep }: { prep: JikoPrep }) {
  const lines = buildIntro(JIKO, prep);
  return (
    <div className="flex flex-col gap-3" data-testid="jiko-intro">
      <p className="text-center text-xl font-extrabold">
        <RubyText text={t("jiko.introTitle")} />
      </p>
      <ol className="flex flex-col gap-1.5 rounded-3xl border-[3px] border-[#f0b77a] bg-white p-4 shadow-sm">
        {lines.map((l, i) => (
          <li
            key={i}
            className="flex items-start gap-2 text-lg font-bold"
            data-testid="jiko-intro-line"
          >
            <span className="mt-1 text-[#d9772b]" aria-hidden>
              ●
            </span>
            <RubyText text={l} />
            <SpeakButton text={l} who="me" variant="icon" />
          </li>
        ))}
      </ol>
      <p className="text-cocoa text-center text-sm font-bold">
        <RubyText text={t("jiko.introHelp")} />
      </p>
    </div>
  );
}
