import { useEffect, useState } from "react";
import type { HintLadder as Ladder } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import {
  initialLadder,
  LADDER_STEPS,
  ladderTarget,
  ladderTiming,
  pressLadder,
  shouldNudge,
  touchLadder,
  waitLeft,
  type LadderState,
} from "@/lib/hint-ladder";
import { t, type UiKey } from "@/lib/t";
import { wordById } from "@/lib/words";
import { hintTargetOf, playActions, usePlay } from "@/stages/play-store";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";
import { IconBulb } from "@/ui/icons";

/** ヒントの 色（こはく色。docs/design/12_1日目の流れ.md §7-1）。 */
const AMBER = "var(--c-mustard)";
/** 言葉の 色（オレンジ。文の 中の 点線と 同じ）。 */
const ORANGE = "#b55c00";

const STEP_LABEL: Record<number, UiKey> = { 1: "hint.step1", 2: "hint.step2", 3: "hint.step3" };
const STEP_ICON: Record<number, string> = { 1: "📖", 2: "👀", 3: "💡" };

function isFast(): boolean {
  return new URLSearchParams(window.location.search).get("fast") === "1";
}

/**
 * 3段の ヒント（docs/design/12_1日目の流れ.md §3）。どの パネルにも 置ける 💡 の ボタンと、出た 段の 表示。
 * - 押した ときだけ 1段ずつ 出る。次の 段は 10秒 たってから 押せる（連打で 3段目まで 飛ばない）。
 * - 25秒 止まって いると 💡 が ゆれて「ヒントが あります」と 知らせる（自動では 開かない）。
 * - 2段目で、data-hint-target が 同じ 所（3D なら Interactable の id）を 光らせる（HintGlow・HintMarker）。
 * - 何段まで 見たかを hintLevel（先生の 画面の 💡）に 記録する（大きい 方を 残す）。点は 引かない。
 */
export function HintLadder({ ladder, className = "" }: { ladder: Ladder; className?: string }) {
  const [timing] = useState(() => ladderTiming(isFast()));
  const [state, setState] = useState<LadderState>(() => initialLadder(Date.now()));
  const [now, setNow] = useState(() => Date.now());

  // 止まって いるかと、次の 段までの 残りを 見る 時計
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), Math.min(250, timing.gapMs / 4));
    return () => window.clearInterval(id);
  }, [timing.gapMs]);

  // 学生が 何か したら、止まって いる 時間を 0 に もどす。
  // 押しはじめ（pointerdown）では なく、押しおわって から（click）。押しはじめで「ヒントが あります」を 消すと、
  // 画面が ずれて、押した ボタンが 効かない ことが あった（2026-12-22）
  useEffect(() => {
    const touch = () => setState((s) => touchLadder(s, Date.now()));
    const opts = { capture: true, passive: true } as const;
    window.addEventListener("click", touch, opts);
    window.addEventListener("keydown", touch, opts);
    return () => {
      window.removeEventListener("click", touch, opts);
      window.removeEventListener("keydown", touch, opts);
    };
  }, []);

  // 2段目から 光らせる（閉じたら 消す）
  const target = ladderTarget(ladder, state.level);
  useEffect(() => {
    if (!target) return;
    usePlay.setState({ hintTarget: target });
    return () => {
      if (usePlay.getState().hintTarget === target) usePlay.setState({ hintTarget: null });
    };
  }, [target]);

  const left = waitLeft(state, now, timing);
  const done = state.level >= LADDER_STEPS;
  const ready = left === 0;
  const nudge = shouldNudge(state, now, timing);
  // 待つ 時間の 輪（0〜1。1 で 押せる）
  const fill = done ? 1 : ready ? 1 : 1 - left / timing.gapMs;

  const press = () => {
    const t0 = Date.now();
    const next = pressLadder(state, t0, timing);
    if (next === state) return;
    setState(next);
    setNow(t0);
    playSfx("click");
    usePlay.setState((s) => ({ hintLevel: Math.max(s.hintLevel, next.level) }));
  };

  return (
    <div
      className={`flex flex-col gap-2 ${className}`}
      data-testid="hint-ladder"
      data-level={state.level}
      data-ready={ready ? "1" : "0"}
      data-nudge={nudge ? "1" : "0"}
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={`relative inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full py-1 pr-3 pl-1.5 text-base font-extrabold whitespace-nowrap text-white shadow-[0_4px_0_var(--c-mustard-deep)] transition active:translate-y-[4px] active:shadow-none disabled:cursor-default disabled:shadow-none ${nudge ? "hint-wiggle" : ""}`}
          style={{ background: ready ? AMBER : "#8c7650" }}
          disabled={!ready}
          onClick={press}
          aria-label={t(state.level === 0 ? "hud.hint" : "hint.next")}
          data-testid="hint-ladder-btn"
        >
          <span
            className="grid h-8 w-8 place-items-center rounded-full"
            style={{
              background: `conic-gradient(#fff3c4 ${fill * 360}deg, rgb(255 255 255 / 0.25) 0deg)`,
            }}
            aria-hidden
          >
            <span
              className="grid h-6 w-6 place-items-center rounded-full"
              style={{ background: AMBER }}
            >
              <IconBulb className="h-4 w-4" />
            </span>
          </span>
          <RubyText text={t("hud.hint")} />
          <span className="ml-1 flex gap-1" aria-hidden>
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                className={`h-2 w-2 rounded-full ${n <= state.level ? "bg-white" : "bg-white/35"}`}
              />
            ))}
          </span>
        </button>
        {nudge && (
          <span
            className="hint-step-in relative shrink-0 rounded-full border-3 bg-[#fffaf0] px-3 pt-1.5 pb-0.5 text-sm font-extrabold whitespace-nowrap"
            style={{ borderColor: AMBER, color: "#8a520a" }}
            data-testid="hint-ladder-nudge"
          >
            <RubyText text={t("hint.nudge")} />
          </span>
        )}
      </div>
      <LadderSteps ladder={ladder} level={state.level} />
    </div>
  );
}

/** 出た 段を 上から 並べる（パネルの 💡 と、3D の 目当ての 吹き出しで 同じ 形）。 */
export function LadderSteps({ ladder, level }: { ladder: Ladder; level: number }) {
  const steps = [1, 2, 3].filter((n) => n <= level);
  if (steps.length === 0) return null;
  return (
    <ol className="flex flex-col gap-1.5">
      {steps.map((n) => (
        <li
          key={n}
          className="hint-step-in flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[1.1rem] bg-[#fff1cc] px-3 py-2"
          data-testid={`hint-step-${n}`}
        >
          <span className="tag" style={{ background: n === 1 ? ORANGE : AMBER }}>
            <span aria-hidden className="text-base leading-none">
              <EmojiPic ch={STEP_ICON[n]!} />
            </span>
            <RubyText text={t(STEP_LABEL[n]!)} />
          </span>
          {n === 1 ? (
            // 1段目は 札と ことばを 1行に（ことばが 多ければ 折りかえす）
            <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
              {ladder.words.map((id) => (
                <WordChip key={id} id={id} />
              ))}
            </div>
          ) : (
            <>
              <SpeakButton
                text={n === 2 ? ladder.look.text : ladder.near}
                who="nexmax"
                variant="icon"
                stopPropagation
                className="ml-auto"
                testid={`hint-step-${n}-speak`}
              />
              {/* 文は 札の 下に 全部の 幅で（言葉の 途中で 折れない） */}
              <p className="basis-full text-lg leading-relaxed font-bold">
                <GlossText text={n === 2 ? ladder.look.text : ladder.near} />
              </p>
            </>
          )}
        </li>
      ))}
    </ol>
  );
}

/** 1段目の ことば。押すと ことばの カード（今の カードの 部品）が 開く。 */
function WordChip({ id }: { id: string }) {
  const word = wordById(id);
  if (!word) return null;
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1 rounded-full border-2 border-dashed bg-[#fff6e8] px-2.5 pt-1.5 pb-0.5 text-base font-extrabold transition hover:-translate-y-0.5"
      style={{ borderColor: "#ffb02e", color: "#8a4b00" }}
      onClick={(e) => {
        e.stopPropagation();
        playActions.openWord(id);
      }}
      data-testid={`hint-word-${id}`}
    >
      <span aria-hidden>
        <EmojiText text={word.icon} />
      </span>
      <RubyText text={word.word} />
    </button>
  );
}

/**
 * 2段目の「見る 所」を 光らせる（HTML の 画面）。data-hint-target が 同じ 所に data-hint-on を 付ける。
 * 光の 見た目は src/styles/app.css の [data-hint-on]。あとから 出た 物にも 付く ように、DOM の 変化を 見る。
 * React が 持たない 属性なので、画面の 作り直しで 消されない。
 */
export function HintGlow() {
  const target = usePlay(hintTargetOf);
  useEffect(() => {
    const clear = () =>
      document.querySelectorAll("[data-hint-on]").forEach((el) => {
        if (el.getAttribute("data-hint-target") !== target) el.removeAttribute("data-hint-on");
      });
    if (!target) {
      clear();
      return;
    }
    const sel = `[data-hint-target="${CSS.escape(target)}"]`;
    const apply = () => {
      clear();
      document.querySelectorAll(sel).forEach((el) => {
        if (el.getAttribute("data-hint-on") !== "1") el.setAttribute("data-hint-on", "1");
      });
    };
    apply();
    let raf = 0;
    const mo = new MutationObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(apply);
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      cancelAnimationFrame(raf);
      document
        .querySelectorAll("[data-hint-on]")
        .forEach((el) => el.removeAttribute("data-hint-on"));
    };
  }, [target]);
  return null;
}
