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
import { EmojiPic } from "@/ui/EmojiPic";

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
      className="glass-rainbow pop text-ink flex w-full max-w-2xl flex-col gap-3.5 rounded-[2.2rem] px-6 pt-5 pb-6"
      data-testid="jugyo-hint"
      data-ok={ok}
    >
      <div className="flex items-center gap-2">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#a8620c] text-white">
          <IconBulb className="h-7 w-7" />
        </span>
        <p className="flex-1 text-2xl leading-relaxed font-black">
          <RubyText text={QUIZ.question} />
        </p>
        <SpeakButton text={QUIZ.question} who="teacher" variant="icon" testid="jugyo-speak" />
      </div>

      {/* 見る 物: お知らせの 小さな カード */}
      <div className="rounded-[1.6rem] rounded-tl-sm bg-white px-5 pt-3 pb-3 shadow-[var(--lift-s)]">
        <p className="text-base font-extrabold text-[#17697a]">
          <EmojiPic ch="📩" /> #onboarding
        </p>
        {QUIZ.card.map((c) => (
          <p
            key={c.id}
            data-hint-target={c.id}
            className="rounded-xl px-2 pt-1 text-lg leading-relaxed font-bold"
          >
            <RubyText text={c.text} />
          </p>
        ))}
      </div>

      <div
        className={`rounded-[2rem] p-1.5 ${used ? "" : "bg-[#ffeeb8]"}`}
        data-testid="jugyo-hint-wrap"
      >
        <HintLadder ladder={QUIZ.ladder} />
      </div>
      {!used && (
        <p className="text-center text-lg font-bold text-[#7a3f10]">
          <RubyText text={t("jugyo.hint.locked")} />
        </p>
      )}

      <div className="flex justify-center gap-3">
        {QUIZ.options.map((o, i) => (
          <button
            key={o}
            type="button"
            className={`btn min-h-16 min-w-32 text-2xl ${pick === i ? (ok ? "btn-primary" : "btn-coral") : "btn-ghost"}`}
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
          className={`text-center text-xl font-extrabold ${ok ? "say-ok pop" : "say-ng"}`}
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
            className="btn btn-primary min-h-14 px-10 text-xl"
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
      className="glass-rainbow pop text-ink flex w-full max-w-2xl flex-col items-center gap-4 rounded-[2.2rem] px-6 pt-6 pb-7 text-center"
      data-testid="jugyo-stop"
    >
      <span aria-hidden className="bob text-6xl">
        <EmojiPic ch="✋" />
      </span>
      <p className="text-3xl leading-relaxed font-black text-[#1f6b4a]">
        <RubyText text={t("jugyo.stop.title")} />
      </p>
      <div className="flex items-center gap-2 text-4xl" aria-hidden>
        <span>
          <EmojiPic ch="🧑" />
        </span>
        <span className="text-2xl">
          <EmojiPic ch="💬" />
        </span>
        <span>
          <EmojiPic ch="🧑" />
        </span>
      </div>
      <p className="text-2xl leading-relaxed font-extrabold">
        <RubyText text={t("jugyo.stop.say")} />
      </p>
      <p className="rounded-full bg-[#ffeeb8] px-6 pt-3.5 pb-2 text-lg leading-snug font-bold text-[#7a3f10]">
        <EmojiPic ch="🎓" /> <RubyText text={t("jugyo.stop.senpai")} />
      </p>
      <button
        type="button"
        className="btn btn-primary min-h-14 px-10 text-xl"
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
