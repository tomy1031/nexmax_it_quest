import { useEffect, useState } from "react";
import dressJson from "@content/dress-code.json";
import type { DressCode } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import { HintLadder } from "@/ui/hud/HintLadder";
import { IconBulb } from "@/ui/icons";
import { GlossChips } from "@/ui/GlossChips";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";

const QUIZ = (dressJson as DressCode).hintQuiz;

/**
 * 入社式の 授業の 受け方を、その場で 1回ずつ やって みる（台本の panel "jugyo"。docs/design/12_1日目の流れ.md §1-3）。
 * mode="hint": 小さな なぞ（入社式は 何時から？）で 💡を 1回 押して みる。押すまで 答えは 選べない。
 * mode="stop": 場面で 止まる 合図。となりの 人と 日本語で 話して から 進む（docs/授業の進め方.md §1・§3）。
 * 字は 少なく、アイコンと 色で 伝える。
 */
export function JugyoPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  return mode === "stop" ? <StopCard onDone={onDone} /> : <HintPractice onDone={onDone} />;
}

function HintPractice({ onDone }: { onDone: () => void }) {
  // 💡を 1回 押したか（この 練習の 前の 目当ての ヒントは 数えない。記録は 大きい 方が 残る）
  useEffect(() => usePlay.setState({ hintLevel: 0 }), []);
  const used = usePlay((s) => s.hintLevel > 0);
  const [pick, setPick] = useState<number | null>(null);
  const ok = pick === QUIZ.answer;

  const choose = (i: number) => {
    if (!used || ok) return;
    setPick(i);
    playSfx(i === QUIZ.answer ? "ok" : "ng");
  };

  return (
    <div
      className="pop text-ink flex w-full max-w-xl flex-col gap-3 rounded-[28px] border-[3px] border-[#f2d29a] bg-[#fffdf6] p-5 shadow-2xl"
      data-testid="jugyo-hint"
      data-ok={ok}
    >
      <div className="flex items-center gap-2">
        <span className="grid h-10 w-10 place-items-center rounded-full bg-[#c47a14] text-white">
          <IconBulb className="h-6 w-6" />
        </span>
        <p className="flex-1 text-xl font-extrabold">
          <RubyText text={QUIZ.question} />
        </p>
        <SpeakButton text={QUIZ.question} who="teacher" variant="icon" testid="jugyo-speak" />
      </div>

      {/* 見る 物: お知らせの 小さな カード */}
      <div className="flex flex-col gap-1 rounded-2xl border-2 border-[#d9e5f2] bg-[#f4f8fd] p-3">
        <p className="text-sm font-extrabold text-[#5b7bb0]">📩 #onboarding</p>
        {QUIZ.card.map((c) => (
          <p
            key={c.id}
            data-hint-target={c.id}
            className={`rounded-lg px-2 py-0.5 text-base font-bold`}
          >
            <RubyText text={c.text} />
          </p>
        ))}
      </div>

      <div
        className={`rounded-2xl p-1 ${used ? "" : "ring-4 ring-[#f6c56b]"}`}
        data-testid="jugyo-hint-wrap"
      >
        <HintLadder ladder={QUIZ.ladder} />
      </div>
      {!used && (
        <p className="text-center text-base font-bold text-[#8a5a12]">
          <RubyText text={t("jugyo.hint.locked")} />
        </p>
      )}

      <div className="flex justify-center gap-3">
        {QUIZ.options.map((o, i) => (
          <button
            key={o}
            type="button"
            className={`btn min-h-12 min-w-24 text-xl ${pick === i ? (ok ? "btn-primary" : "border-[#c9826f] bg-[#fdf1ed]") : "btn-ghost"}`}
            onClick={() => choose(i)}
            disabled={!used || ok}
            data-testid={`jugyo-option-${i}`}
          >
            <RubyText text={o} />
          </button>
        ))}
      </div>
      <GlossChips className="justify-center" texts={QUIZ.options} />

      {pick !== null && (
        <p
          className={`text-center text-lg font-extrabold ${ok ? "stamp text-[#1f7a4d]" : "text-[#8a3a26]"}`}
          data-testid="jugyo-verdict"
          data-ok={ok}
        >
          <RubyText text={t(ok ? "jugyo.hint.ok" : "jugyo.hint.ng")} />
        </p>
      )}
      {ok && (
        <div className="flex justify-end">
          <button
            type="button"
            className="btn btn-primary min-h-12 px-8 text-lg"
            onClick={onDone}
            data-testid="jugyo-next"
          >
            <RubyText text={t("jugyo.next")} />
          </button>
        </div>
      )}
    </div>
  );
}

function StopCard({ onDone }: { onDone: () => void }) {
  return (
    <div
      className="pop text-ink flex w-full max-w-2xl flex-col items-center gap-3 rounded-[28px] border-[3px] border-[#a9dcc0] bg-[#f6fffa] p-6 text-center shadow-2xl"
      data-testid="jugyo-stop"
    >
      <span aria-hidden className="bob text-6xl">
        ✋
      </span>
      <p className="text-2xl font-extrabold text-[#1f6b4a]">
        <RubyText text={t("jugyo.stop.title")} />
      </p>
      <div className="flex items-center gap-2 text-4xl" aria-hidden>
        <span>🧑</span>
        <span className="text-2xl">💬</span>
        <span>🧑</span>
      </div>
      <p className="text-lg font-extrabold">
        <RubyText text={t("jugyo.stop.say")} />
      </p>
      <p className="rounded-xl bg-white px-3 py-1 text-base font-bold text-[#57606a]">
        🎓 <RubyText text={t("jugyo.stop.senpai")} />
      </p>
      <button
        type="button"
        className="btn btn-primary min-h-12 px-8 text-lg"
        onClick={() => {
          playSfx("ok");
          onDone();
        }}
        data-testid="jugyo-stop-done"
      >
        <RubyText text={t("jugyo.stop.done")} />
      </button>
    </div>
  );
}
