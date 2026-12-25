import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { BASE_URL } from "@/lib/env";
import { playSfx } from "@/lib/audio";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { isEvening, type ClockStep, type DayClockDef, type StepMark } from "@/app/day-clock";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";

/**
 * 1日の 時計（docs/design/12_1日目の流れ.md §7-2）。朝 → 夜の 空の 帯の 上に、その 日の ステージを 絵で 並べる。
 * - クリアした 所に みどりの スタンプ（✓）。今 / 次の 所は 水色に 光り、上に 太陽（夕方からは 月）。
 * - 押すと その ステップの 短い 題が 出る（ステージ選択では、その ステージを 選ぶ）。
 * - size "bar" = 小さい 帯（ステージ選択・修了証の 上）、"big" = 大きい 時計（台本の day-clock）。
 * - 「画面の きれいさ」かるい・動きを 減らす 設定では、スタンプを 順に 押す 動きと 紙ふぶきを 出さない。
 * 色の 決まり（§7-1）: 水色 = 進む（今 / 次）・みどり = できた。色だけで なく ✓ と 太陽の 形も 付ける。
 */
export function DayClock({
  day,
  marks,
  size = "bar",
  nowKey = "clock.next",
  justDone,
  complete = false,
  onPick,
  selected,
  onSequenceEnd,
  testid = "day-clock",
}: {
  day: DayClockDef;
  marks: readonly StepMark[];
  size?: "bar" | "big";
  /** 今の 印の 字（ステージの 中は「今」、ステージ選択・修了証は「次」）。 */
  nowKey?: "clock.next" | "clock.now";
  /** 今 クリアした ステージ（保存の id）。その スタンプだけ ぽんと 押す。 */
  justDone?: string;
  /** その 日の 最後（スタンプを 1つずつ 押して、最後に 大きい「クリア！」）。 */
  complete?: boolean;
  onPick?: (step: ClockStep) => void;
  /** 選んで いる ステージ（保存の id。ステージ選択）。 */
  selected?: string;
  /** complete の 動きが おわった（かるい 設定では すぐ）。 */
  onSequenceEnd?: () => void;
  testid?: string;
}) {
  const low = useSettings((s) => s.quality) === "low";
  const reduce = low || prefersReducedMotion();
  const big = size === "big";
  const steps = day.steps;
  const n = steps.length;
  const doneCount = marks.filter((m) => m === "done").length;
  const [tip, setTip] = useState<number | null>(null);

  // complete: スタンプを 1つずつ 押す（shown 個まで 見せる）。動きを 減らす ときは はじめから 全部
  const [shown, setShown] = useState(complete && !reduce ? 0 : n);
  useEffect(() => {
    if (!complete) return;
    // 動きを 減らす ときは はじめから 全部 見せて いる（shown の 初めの 値）
    if (reduce) {
      onSequenceEnd?.();
      return;
    }
    let i = 0;
    const id = window.setInterval(() => {
      i += 1;
      setShown(i);
      if (i < n) playSfx("pi");
      if (i >= n) {
        window.clearInterval(id);
        playSfx("ok");
        onSequenceEnd?.();
      }
    }, 320);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 出た ときに 1回だけ 動かす
  }, [complete, reduce, n]);
  const allShown = shown >= n;
  const visibleDone = complete
    ? marks.slice(0, shown).filter((mark) => mark === "done").length
    : doneCount;

  // 押した ステップの 題は 少しの 間だけ 出す
  useEffect(() => {
    if (tip === null) return;
    const id = window.setTimeout(() => setTip(null), 2600);
    return () => window.clearTimeout(id);
  }, [tip]);

  // 今 / 次の 所までの 長さ（帯の 上の みどりの 線）
  const nowIdx = marks.indexOf("now");
  const reach = complete
    ? Math.max(0, shown - 1)
    : nowIdx >= 0
      ? nowIdx
      : marks.lastIndexOf("done") >= 0
        ? n - 1
        : 0;
  const reachPct = n > 1 ? (reach / (n - 1)) * 100 : 0;

  const dot = big ? "h-16 w-16 sm:h-[4.5rem] sm:w-[4.5rem]" : "h-10 w-10";
  const img = big ? "h-12 w-12 sm:h-14 sm:w-14" : "h-8 w-8";
  const inset = big ? "2.25rem" : "1.25rem";

  return (
    <div
      className={`relative flex items-center ${big ? "flex-col gap-3" : "gap-2.5"}`}
      data-testid={testid}
      data-day={day.id}
      data-done={visibleDone}
      data-total={n}
      data-complete={complete && allShown ? "1" : "0"}
      role="group"
      aria-label={t("clock.title", { day: t(day.dayKey) })}
    >
      {/* 日の 札（時計の 絵・「1日目」・できた 数） */}
      <div
        className={`flex shrink-0 items-center ${big ? "gap-2" : "flex-col gap-0 leading-none"}`}
      >
        <img
          src={`${BASE_URL}img/ui/flow/clock.webp`}
          alt=""
          className={`${big ? "h-10 w-10" : "h-7 w-7"} drop-shadow-[0_2px_3px_rgba(74,52,38,0.2)]`}
        />
        <span
          className={`text-ink font-black whitespace-nowrap ${big ? "text-2xl" : "text-[11px]"}`}
        >
          <RubyText text={big ? t("clock.title", { day: t(day.dayKey) }) : t(day.dayKey)} />
        </span>
        {!big && (
          <span
            className="mt-0.5 rounded-full bg-[#7a5b46] px-1.5 text-[11px] font-extrabold text-white"
            data-testid={`${testid}-count`}
          >
            {doneCount}/{n}
          </span>
        )}
      </div>

      {/* 朝 → 夜の 空の 帯と、ステップの 丸 */}
      <div className={`relative min-w-0 ${big ? "w-[min(86vw,820px)] pt-9 pb-1" : "flex-1 pt-4"}`}>
        {/* 空の 帯（朝の 水色 → 昼の 黄色 → 夕方の だいだい → 夜の むらさき） */}
        <div
          aria-hidden
          className={`absolute rounded-full ${big ? "h-5" : "h-3"} bg-[linear-gradient(90deg,#cdeeff_0%,#fff3c4_38%,#ffd7ad_72%,#d9cff5_100%)] shadow-[inset_0_1px_2px_rgba(74,52,38,0.15)]`}
          style={{
            left: inset,
            right: inset,
            top: `calc(${big ? "2.25rem" : "1rem"} + ${big ? "2.25rem" : "1.25rem"} - ${big ? "0.625rem" : "0.375rem"})`,
          }}
        />
        {/* できた 所までの みどりの 線 */}
        <div
          aria-hidden
          className={`absolute rounded-full bg-[#22b073] ${big ? "h-2" : "h-1.5"} transition-[width] duration-300`}
          style={{
            left: inset,
            width: `calc((100% - 2 * ${inset}) * ${reachPct / 100})`,
            top: `calc(${big ? "2.25rem" : "1rem"} + ${big ? "2.25rem" : "1.25rem"} - ${big ? "0.25rem" : "0.1875rem"})`,
          }}
        />
        <ol className="relative flex items-start justify-between">
          {steps.map((s, i) => {
            const mark: StepMark = complete ? (i < shown ? "done" : "later") : marks[i]!;
            const isNow = mark === "now";
            const isDone = mark === "done";
            const isSel = selected === s.node.save;
            const stampAnim = !reduce && (complete || justDone === s.node.save);
            return (
              <li
                key={s.node.save}
                className="relative flex flex-col items-center"
                style={{ width: big ? "4.5rem" : "2.5rem" }}
              >
                {/* 今 / 次の 印（太陽。夕方から 月）。水色の 地に 白い 字 */}
                {isNow && (
                  <span
                    className={`absolute z-10 flex items-center gap-0.5 rounded-full border-2 border-white bg-[#1f7a86] font-black whitespace-nowrap text-white shadow ${
                      big ? "-top-9 px-2 py-0.5 text-sm" : "-top-4 px-1 text-[9px] leading-tight"
                    } ${reduce ? "" : "bob"}`}
                    data-testid={`${testid}-now`}
                    data-stage={s.node.save}
                  >
                    <span aria-hidden>
                      <EmojiPic ch={isEvening(s.time) ? "🌙" : "☀️"} />
                    </span>
                    <RubyText text={t(nowKey)} />
                  </span>
                )}
                <button
                  type="button"
                  className={`relative grid ${dot} place-items-center rounded-full border-[3px] transition ${
                    isNow
                      ? `border-[#3aa7b5] bg-white ${reduce ? "" : "next-glow"}`
                      : isDone
                        ? "border-[#22b073] bg-[#f1fbf5]"
                        : "border-white bg-[#fbeecf]"
                  } ${isSel ? "ring-4 ring-[#ffd65c]" : ""} hover:-translate-y-0.5`}
                  onClick={() => {
                    playSfx("click");
                    setTip(i);
                    onPick?.(s);
                  }}
                  aria-label={t(s.labelKey)}
                  data-testid={`${testid}-step-${s.node.save}`}
                  data-mark={mark}
                >
                  {s.img ? (
                    <img
                      src={`${BASE_URL}${s.img}`}
                      alt=""
                      className={`${img} object-contain ${mark === "later" ? "opacity-55 grayscale-[35%]" : ""}`}
                    />
                  ) : (
                    <span
                      className={`${big ? "text-4xl" : "text-xl"} ${mark === "later" ? "opacity-55" : ""}`}
                      aria-hidden
                    >
                      <EmojiText text={s.node.icon} />
                    </span>
                  )}
                  {/* クリアの スタンプ（みどりの 丸に ✓） */}
                  {isDone && (
                    <span
                      aria-hidden
                      className={`absolute grid place-items-center rounded-full border-2 border-white bg-[#22b073] font-black text-white shadow ${
                        big
                          ? "-right-2 -bottom-1 h-7 w-7 text-base"
                          : "-right-1.5 -bottom-1 h-4.5 w-4.5 text-[10px]"
                      } ${stampAnim ? (complete ? "stamp" : "bug-stamp") : ""}`}
                      style={{ transform: "rotate(-8deg)" }}
                      data-testid={`${testid}-stamp`}
                    >
                      ✓
                    </span>
                  )}
                </button>
                {/* 時刻（数字だけ） */}
                <span
                  className={`text-cocoa mt-0.5 font-black tabular-nums ${big ? "text-sm" : "text-[10px] leading-none"}`}
                >
                  {s.time}
                </span>
                {/* 大きい 時計は、短い 題を いつも 出す */}
                {big && (
                  <span className="text-ink mt-0.5 w-28 shrink-0 text-center text-xs leading-tight font-extrabold whitespace-nowrap sm:text-[13px]">
                    <RubyText text={t(s.labelKey)} />
                  </span>
                )}
                {/* 押した ときの 題（小さい 帯） */}
                {!big && tip === i && (
                  <span
                    className="pop text-ink absolute top-full z-20 mt-1 rounded-full border-2 border-white bg-[#fffaeb] px-3 pt-1.5 pb-0.5 text-sm font-extrabold whitespace-nowrap shadow-[var(--lift-s)]"
                    data-testid={`${testid}-tip`}
                  >
                    <RubyText text={t(s.labelKey)} />
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      {/* 全部 そろった: 大きい スタンプと 少しの 紙ふぶき（1秒ほど） */}
      {complete && allShown && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          {!reduce && <Confetti />}
          <span
            className={`rounded-[22px] border-[5px] border-[#1f9b6c] bg-white/92 px-6 py-2 text-4xl font-black text-[#1f7a55] shadow-[0_6px_0_rgba(31,155,108,0.25)] sm:text-5xl ${reduce ? "" : "bug-stamp"}`}
            style={{ transform: "rotate(-12deg)" }}
            data-testid={`${testid}-clear`}
          >
            <RubyText text={t("clock.allDone", { day: t(day.dayKey) })} />
          </span>
        </div>
      )}
    </div>
  );
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

const CONFETTI_COLORS = ["#ff9fc4", "#9cd9ff", "#a4e8cf", "#ffd65c", "#c8b2ff"];

function Confetti() {
  const pieces = useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => {
        const a = (i / 22) * Math.PI * 2;
        const r = 120 + ((i * 37) % 90);
        return {
          cx: Math.cos(a) * r,
          cy: Math.sin(a) * r * 0.6 - 40,
          rot: (i * 47) % 360,
          w: 6 + (i % 3) * 2,
          color: CONFETTI_COLORS[i % CONFETTI_COLORS.length]!,
        };
      }),
    [],
  );
  return (
    <div aria-hidden className="absolute top-1/2 left-1/2">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="cheer-confetti absolute block rounded-[2px]"
          style={
            {
              width: p.w,
              height: p.w * 1.6,
              background: p.color,
              "--cx": `${p.cx}px`,
              "--cy": `${p.cy}px`,
              "--rot": `${p.rot}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
