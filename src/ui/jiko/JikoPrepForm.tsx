import { useState } from "react";
import type { JikoData } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import { JIKO } from "@/lib/jiko/data";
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
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";

type Question = JikoData["questions"][number];
type Field = NonNullable<Question["b"]>;

const BASE = import.meta.env.BASE_URL;

/**
 * 自己紹介の 準備（docs/design/17_自己紹介.md §2）。学生の 端末の 台本（panel "jiko-prep"）と、
 * 欠席だった 学生が 先生の 端末で 準備から やる とき（自己紹介タイム）の 両方で 使う。
 *
 * 1. 形を 選ぶ:「テンプレートを 使う」か「自分で 書く」。
 * 2. 質問を 1つずつ（1画面 1つ）。テンプレートは 言葉を 書く（食べ物・行きたい 所・したい こと・好きな ものは 絵の カードからも 選べる。
 *    カードは 言葉を 知らない ときの 助けで、入った 言葉は 書きかえて よい）。自分で 書くは 質問だけ 見せて、文を 自分で 書く。
 *    書く 練習なので、選ぶ だけでは 終わらない（名前・勉強して いる こと・とくに 好きな もの は 必ず 書く。ルール3）。
 * 3. できた 文（最初は「おはようございます」、最後は「どうぞ よろしく おねがいします」）を 見て、終わる。
 */
export function JikoPrepForm({
  initial,
  onChange,
  onDone,
  doneLabel,
  resume,
}: {
  initial: JikoPrep;
  onChange?: (p: JikoPrep) => void;
  onDone: (p: JikoPrep) => void;
  doneLabel?: string;
  /** 前に 途中まで 書いた 答えから 続ける（形を 選ぶ 画面を 飛ばす）。はじめから 入れた 名前だけの ときは false。 */
  resume?: boolean;
}) {
  const [prep, setPrepState] = useState<JikoPrep>(initial);
  const [step, setStep] = useState<"mode" | number | "done">(resume ? 0 : "mode");
  const [warn, setWarn] = useState(false);

  const setPrep = (p: JikoPrep) => {
    setPrepState(p);
    onChange?.(p);
  };
  const qs = JIKO.questions;

  const pickMode = (mode: JikoMode) => {
    playSfx("card");
    setPrep({ ...prep, mode });
    setStep(0);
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
      className="pop text-ink flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-[28px] border-[3px] border-[#e6d4b3] bg-[#fffdf8] shadow-2xl"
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
        {step === "mode" && <ModePick onPick={pickMode} />}
        {typeof step === "number" && (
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
        )}
        {step === "done" && <IntroLines prep={prep} />}
      </div>

      <footer className="flex flex-wrap items-center gap-2 border-t-2 border-[#f0e2c8] bg-[#fff8ec] px-4 py-3">
        {step !== "mode" && (
          <button
            type="button"
            className="btn btn-sub px-4 py-2"
            onClick={() => {
              setWarn(false);
              if (step === "done") setStep(qs.length - 1);
              else if (step === 0) setStep("mode");
              else if (typeof step === "number") setStep(step - 1);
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

function ModePick({ onPick }: { onPick: (m: JikoMode) => void }) {
  return (
    <div className="flex flex-col items-center gap-4 py-2" data-testid="jiko-prep-mode">
      <div className="flex items-center gap-3">
        <img
          src={`${BASE}img/people/hendy.webp`}
          alt=""
          className="h-16 w-16 rounded-full border-[3px] border-white bg-[#cfe6f7] object-cover shadow"
        />
        <p className="rounded-2xl bg-white px-4 py-2 text-lg font-bold shadow-sm">
          <RubyText text={t("jiko.prepLead")} />
        </p>
      </div>
      <div className="grid w-full max-w-2xl grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          className="flex flex-col items-center gap-2 rounded-3xl border-[3px] border-[#2f9e6e] bg-white p-4 text-center shadow-[0_5px_0_#1f7a4d] transition hover:-translate-y-0.5"
          onClick={() => onPick("template")}
          data-testid="jiko-mode-template"
        >
          <span className="text-5xl" aria-hidden>
            🧩
          </span>
          <span className="text-xl font-extrabold text-[#1f7a4d]">
            <RubyText text={t("jiko.modeTemplate")} />
          </span>
          <span className="text-cocoa text-sm font-bold">
            <RubyText text={t("jiko.modeTemplateHelp")} />
          </span>
        </button>
        <button
          type="button"
          className="flex flex-col items-center gap-2 rounded-3xl border-[3px] border-[#5b7bb0] bg-white p-4 text-center shadow-[0_5px_0_#3d5a8a] transition hover:-translate-y-0.5"
          onClick={() => onPick("free")}
          data-testid="jiko-mode-free"
        >
          <span className="text-5xl" aria-hidden>
            ✍️
          </span>
          <span className="text-xl font-extrabold text-[#3d5a8a]">
            <RubyText text={t("jiko.modeFree")} />
          </span>
          <span className="text-cocoa text-sm font-bold">
            <RubyText text={t("jiko.modeFreeHelp")} />
          </span>
        </button>
      </div>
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
  const ans: JikoAnswer = prep.answers[q.id] ?? { a: "" };
  const setAns = (patch: Partial<JikoAnswer>) =>
    onChange({ ...prep, answers: { ...prep.answers, [q.id]: { ...ans, ...patch } } });
  const line = prep.mode === "template" ? fillTemplate(q.template, ans) : "";
  const ready = answered(q, prep, looksJapanese);

  return (
    <div className="flex flex-col gap-3" data-testid={`jiko-q-${q.id}`}>
      <div className="flex items-start gap-3">
        <img
          src={`${BASE}img/people/hendy.webp`}
          alt=""
          className="h-14 w-14 shrink-0 rounded-full border-[3px] border-white bg-[#cfe6f7] object-cover shadow"
        />
        <div className="flex min-w-0 flex-col gap-1 rounded-2xl rounded-tl-sm bg-white px-4 py-2 shadow-sm">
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
      </div>

      {prep.mode === "free" ? (
        <label className="flex flex-col gap-1">
          <span className="text-sm font-bold">
            <RubyText text={t("jiko.freeLabel")} />
          </span>
          <textarea
            className="input min-h-24 text-lg"
            value={prep.free[q.id] ?? ""}
            onChange={(e) => onChange({ ...prep, free: { ...prep.free, [q.id]: e.target.value } })}
            data-testid="jiko-free-input"
          />
        </label>
      ) : (
        <>
          <FieldInput
            field={q.a}
            value={ans.a}
            card={ans.aCard}
            onChange={(a, aCard) => setAns({ a, aCard })}
            testid="jiko-a"
          />
          {q.b && (
            <FieldInput
              field={q.b}
              value={ans.b ?? ""}
              card={ans.bCard}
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

function FieldInput({
  field,
  value,
  card,
  onChange,
  testid,
}: {
  field: Field;
  value: string;
  card?: string;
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
          <span className="text-cocoa text-xs">
            <RubyText text={t("jiko.example", { ex: field.example })} />
          </span>
        </span>
        <input
          className="input text-lg"
          value={value}
          onChange={(e) => typed(e.target.value)}
          data-testid={`${testid}-input`}
        />
      </label>
      {field.chips && (
        <div className="flex flex-wrap gap-1.5">
          {field.chips.map((c) => (
            <button
              key={c}
              type="button"
              className="rounded-full border-2 border-[#e6d4b3] bg-white px-3 py-1 text-sm font-bold"
              onClick={() => typed(c)}
              data-testid={`${testid}-chip`}
            >
              <RubyText text={c} />
            </button>
          ))}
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
                    onChange(c.word, c.id);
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
