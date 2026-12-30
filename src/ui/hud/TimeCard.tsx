import { useEffect, useState } from "react";
import { t } from "@/lib/t";
import { dateLabel, fromMinutes, isNight, timeLabel, toMinutes } from "@/lib/time-card";
import { playActions, usePlay } from "@/stages/play-store";
import { EmojiPic } from "@/ui/EmojiPic";
import { IconPlay } from "@/ui/icons";
import { RubyText } from "@/ui/RubyText";

/**
 * 日付と 時間の 札（台本の time-card）と、寝て いる 間の 幕（台本の sleep）。
 * tomy さん 2026-12-16「それが3/31の前日なのか4/1の当日なのか、終わった後寝て時間が経ったのかなどの演出がないと
 * どのように進んでいるか理解できません」→ 前の 日の 夜（s00-yoru）と 次の 朝（s01-wake）の つなぎ（docs/design/21_行き方を調べる.md §1-1）。
 *
 * - 札: こい 紺の 幕に、時計・日付（曜日つき）・時間・短い 説明。字と ふりがなは 白。読む 時間を とってから「つぎへ」が 押せる。
 * - 寝る: 幕が だんだん 暗く なり、Zzz が のぼり、時計の 針が from から to まで 進む。字は 出さない（自動で 進む）。
 * - 寝た あとの 幕: 次の 場面の 札が 出るまで、明るい 部屋を 先に 見せない。
 * 文は どれも content/ui.json と 台本の データ。曜日は ゲームの 中の 年で 計算する（NMChat の 入社式の 日と 同じ）。
 */

/** 針の 時計（文字は 無い。分で 針の 向きを 決める）。 */
function AnalogClock({
  minutes,
  night,
  size = 120,
}: {
  minutes: number;
  night: boolean;
  size?: number;
}) {
  const hourDeg = ((minutes / 60) % 12) * 30;
  const minDeg = (minutes % 60) * 6;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      aria-hidden
      data-testid="time-card-clock"
      data-minutes={Math.round(minutes) % 1440}
    >
      <circle
        cx="50"
        cy="50"
        r="46"
        fill={night ? "#3a4780" : "#fff6dc"}
        stroke="#ffffff"
        strokeWidth="5"
      />
      {Array.from({ length: 12 }, (_, i) => (
        <rect
          key={i}
          x="48.5"
          y="9"
          width="3"
          height={i % 3 === 0 ? 9 : 5}
          rx="1.5"
          fill={night ? "#ffffff" : "#5b4636"}
          transform={`rotate(${i * 30} 50 50)`}
        />
      ))}
      <line
        x1="50"
        y1="50"
        x2="50"
        y2="27"
        stroke={night ? "#ffffff" : "#3b2c23"}
        strokeWidth="6"
        strokeLinecap="round"
        transform={`rotate(${hourDeg} 50 50)`}
      />
      <line
        x1="50"
        y1="50"
        x2="50"
        y2="15"
        stroke={night ? "#ffd86b" : "#e0623c"}
        strokeWidth="3.5"
        strokeLinecap="round"
        transform={`rotate(${minDeg} 50 50)`}
      />
      <circle cx="50" cy="50" r="4.5" fill={night ? "#ffd86b" : "#e0623c"} />
    </svg>
  );
}

/** 札・寝る 幕・寝た あとの 幕の どれかを 出す（Hud の いちばん 上の 方に 置く）。 */
export function TimeOverlays() {
  const card = usePlay((s) => s.timeCard);
  const sleep = usePlay((s) => s.sleep);
  const curtain = usePlay((s) => s.curtain);
  if (card) return <TimeCardView key={`${card.date.getTime()}-${card.time}`} />;
  if (sleep) return <SleepView key={`${sleep.from}-${sleep.to}`} />;
  if (curtain)
    return (
      <div
        className="pointer-events-auto absolute inset-0 bg-[#1c2550]"
        data-testid="night-curtain"
      />
    );
  return null;
}

function TimeCardView() {
  const card = usePlay((s) => s.timeCard);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // 読む 時間を とってから 押せる（すぐ 押して 読まずに 進まない ように）
    const timer = window.setTimeout(() => setReady(true), 1200);
    return () => window.clearTimeout(timer);
  }, []);
  if (!card) return null;
  const night = isNight(card.time);
  return (
    <div
      className={`curtain-in pointer-events-auto absolute inset-0 grid place-items-center p-4 ${
        night ? "time-sky-night" : "time-sky-day"
      }`}
      data-testid="time-card"
      data-night={night ? "1" : "0"}
      data-date={`${card.date.getMonth() + 1}-${card.date.getDate()}`}
      data-time={card.time}
    >
      {/* 下に 日本の 町の 影絵（字の うしろに 来ない ひくい 所だけ） */}
      <div className="time-sky-town" aria-hidden />
      <div className="low:grid low:grid-cols-[auto_auto] low:gap-x-8 low:gap-y-1 low:pt-8 low:[&>svg]:row-span-6 relative flex flex-col items-center gap-4 text-center text-white">
        <span className="low:hidden text-6xl" aria-hidden>
          <EmojiPic ch={night ? "🌙" : "☀️"} />
        </span>
        <AnalogClock minutes={toMinutes(card.time)} night={night} />
        {card.lead && (
          <p className="text-2xl font-extrabold" data-testid="time-card-lead">
            <RubyText text={card.lead} />
          </p>
        )}
        <p className="text-4xl font-black tracking-wide" data-testid="time-card-date">
          <RubyText text={dateLabel(card.date)} />
        </p>
        <p className="text-4xl font-black" data-testid="time-card-time">
          <RubyText text={timeLabel(card.time)} />
        </p>
        {card.note && (
          <p
            className="rounded-full bg-white/18 px-7 pt-3.5 pb-1.5 text-2xl font-extrabold"
            data-testid="time-card-note"
          >
            <RubyText text={card.note} />
          </p>
        )}
        <button
          type="button"
          className={`btn btn-primary mt-2 min-h-12 px-8 text-lg transition-opacity ${ready ? "" : "opacity-0"}`}
          disabled={!ready}
          onClick={() => playActions.advance()}
          data-testid="time-card-next"
        >
          <RubyText text={t("hud.next")} />
          <IconPlay className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function SleepView() {
  const sleep = usePlay((s) => s.sleep);
  const from = sleep ? toMinutes(sleep.from) : 0;
  const span = sleep ? (toMinutes(sleep.to) - from + 1440) % 1440 : 0;
  const ms = sleep?.ms ?? 1;
  const [k, setK] = useState(0);
  useEffect(() => {
    const start = performance.now();
    let raf = 0;
    const tick = () => {
      // 始めの 2割は 暗く なるだけ。そのあと 針が 進み、最後の 1割は 止まって 見せる
      const p = Math.min(1, Math.max(0, ((performance.now() - start) / ms - 0.2) / 0.7));
      setK(p);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ms]);
  if (!sleep) return null;
  const now = from + span * k;
  return (
    <div
      className="pointer-events-auto absolute inset-0 grid place-items-center"
      data-testid="sleep-overlay"
      data-from={sleep.from}
      data-to={sleep.to}
    >
      {/* 明かりを 消した 部屋が 少し 見えて いる 所から、だんだん 暗く */}
      <div
        className="absolute inset-0 bg-[#1c2550]"
        style={{ animation: `curtain-in ${Math.round(ms * 0.3)}ms ease-in both`, opacity: 0.94 }}
      />
      <div className="relative flex flex-col items-center gap-4 text-white">
        <div className="relative h-24 w-40" aria-hidden>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="zzz-float absolute bottom-0 font-black text-white"
              style={{
                left: `${20 + i * 22}%`,
                fontSize: `${1.6 + i * 0.6}rem`,
                animationDelay: `${i * 0.6}s`,
              }}
            >
              Z
            </span>
          ))}
        </div>
        <AnalogClock minutes={now} night size={150} />
        <p className="font-mono text-3xl font-black" data-testid="sleep-clock">
          {fromMinutes(now)}
        </p>
      </div>
    </div>
  );
}
