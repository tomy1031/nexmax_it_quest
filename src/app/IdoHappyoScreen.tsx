import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import {
  cleanPlan,
  clockText,
  HAPPYO_SECONDS,
  happyoSlides,
  loadPlan,
  savePlan,
  type HappyoPlan,
  type HappyoSlide,
} from "@/lib/happyo";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const WHERE = { stageId: "ido-team", sectionId: "phnom-penh" };

/**
 * チームの 発表の 画面（授業の チーム課題。docs/design/19_案件の構成.md §26-5）。/ido-happyo。プロジェクターに 映す。
 * - 企画シート（チームの 企画シートの 保存か、書き出した ファイル）から スライドを 自動で 作る。AI は 使わない。
 * - はじめに「だれに 来て ほしいか」「値段の 理由」を 書く（書かなくても 始められる）。
 * - 言う 文は はじめは かくす（紙を 見ないで 言う）。← → で 送る。3分の 時計。
 * - 最後の スライドは 質問の 時間（もう 1つの チームが 観光客と 社長の 役で 聞く）。
 */
export default function IdoHappyoScreen() {
  const [, navigate] = useLocation();
  const [plan, setPlan] = useState<HappyoPlan | null>(() => loadPlan());
  const [bad, setBad] = useState(false);
  const [showing, setShowing] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const readFile = async (f: File) => {
    try {
      const got = cleanPlan(JSON.parse(await f.text()));
      if (!got) throw new Error("bad");
      savePlan(got);
      setPlan(got);
      setBad(false);
    } catch {
      setBad(true);
    }
  };

  const start = () => {
    if (!plan) return;
    playSfx("ok");
    savePlan(plan);
    for (const [key, label] of [
      ["who", "teamHappyo.who"],
      ["priceReason", "teamHappyo.reason"],
    ] as const) {
      const answer = plan[key]?.trim();
      if (answer)
        logInput({
          kind: "write",
          itemId: `ido:phnom-penh:${key}`,
          label: t(label),
          answer,
          where: WHERE,
        });
    }
    setShowing(true);
  };

  if (plan && showing) return <Slides plan={plan} onEnd={() => setShowing(false)} />;

  return (
    <main
      className="flex h-full flex-col items-center overflow-y-auto bg-[linear-gradient(160deg,#fff3ee,#f6efe0_55%,#e8f6e0)] p-4"
      data-testid="team-happyo"
    >
      <div className="text-ink my-auto flex w-full max-w-3xl flex-col gap-4 rounded-[28px] border-[3px] border-[#d9cbb3] bg-[#fffaf0] p-6 shadow-xl">
        <h1 className="text-center text-3xl font-black">
          🎤 <RubyText text={t("teamHappyo.title")} />
        </h1>
        {plan ? (
          <>
            <p className="text-lg font-bold">
              <RubyText text={t("teamHappyo.lead")} />
            </p>
            {(
              [
                ["who", "teamHappyo.who", "teamHappyo.whoForm"],
                ["priceReason", "teamHappyo.reason", "teamHappyo.reasonForm"],
              ] as const
            ).map(([key, label, form]) => (
              <label key={key} className="flex flex-col gap-1">
                <span className="text-lg font-extrabold text-[#1f4f7a]">
                  <RubyText text={t(label)} />{" "}
                  <span className="text-cocoa text-base">
                    （<RubyText text={t(form)} />）
                  </span>
                </span>
                <input
                  type="text"
                  lang="ja"
                  maxLength={60}
                  value={plan[key] ?? ""}
                  onChange={(e) => {
                    const v = e.target.value;
                    setPlan((p) => (p ? { ...p, [key]: v } : p));
                  }}
                  className="min-h-13 rounded-2xl border-2 border-[#e6d4b3] bg-white px-4 text-xl font-bold outline-none focus:border-[#2f7d5b]"
                  data-testid={`team-happyo-${key}`}
                />
              </label>
            ))}
            <p className="text-cocoa text-base font-bold">
              <RubyText text={t("teamHappyo.how")} />
            </p>
          </>
        ) : (
          <p className="text-lg font-bold" data-testid="team-happyo-none">
            <RubyText text={t("teamHappyo.none")} />
          </p>
        )}
        {bad && (
          <p className="text-lg font-extrabold text-[#b45a0c]" data-testid="team-happyo-bad">
            <RubyText text={t("happyo.loadErr")} />
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => navigate("/stages")}
            data-testid="team-happyo-back"
          >
            <RubyText text={t("teamHappyo.back")} />
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => navigate("/ido-team")}
            data-testid="team-happyo-sheet"
          >
            <RubyText text={t("teamHappyo.sheet")} />
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => file.current?.click()}
            data-testid="team-happyo-load"
          >
            <RubyText text={t("idoTeam.import")} />
          </button>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void readFile(f);
            }}
            data-testid="team-happyo-file"
          />
          {plan && (
            <button
              type="button"
              className="btn btn-primary ml-auto px-8 text-lg"
              onClick={start}
              data-testid="team-happyo-start"
            >
              <RubyText text={t("teamHappyo.start")} />
            </button>
          )}
        </div>
      </div>
    </main>
  );
}

function Slides({ plan, onEnd }: { plan: HappyoPlan; onEnd: () => void }) {
  const slides = useMemo(() => happyoSlides(plan), [plan]);
  /** 最後の 1まいは 質問の 時間。 */
  const last = slides.length;
  const [at, setAt] = useState(0);
  const [text, setText] = useState(false);
  const [left, setLeft] = useState(HAPPYO_SECONDS);
  const [run, setRun] = useState(false);

  const running = run && left > 0;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000);
    return () => window.clearInterval(id);
  }, [running]);
  useEffect(() => {
    if (left === 0) playSfx("chime");
  }, [left]);

  const move = (d: number) => {
    setAt((n) => Math.max(0, Math.min(last, n + d)));
    setText(false);
  };
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const d =
        e.key === "ArrowRight" || e.key === "PageDown"
          ? 1
          : e.key === "ArrowLeft" || e.key === "PageUp"
            ? -1
            : 0;
      if (!d) return;
      e.preventDefault();
      setAt((n) => Math.max(0, Math.min(last, n + d)));
      setText(false);
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [last]);

  const s = slides[at];
  const low = left <= 30;
  return (
    <main
      className="text-ink flex h-full flex-col overflow-hidden bg-[#fdfcf8]"
      data-testid="team-slides"
      data-slide={s?.id ?? "question"}
    >
      <header className="flex min-h-16 items-center gap-4 bg-[#1f4f7a] px-6 pt-3 pb-2 text-white">
        <span className="rounded-lg bg-white/20 px-2 text-xl font-black tracking-widest">IDO</span>
        <span className="text-2xl font-extrabold">
          <RubyText text={s?.title ?? t("teamHappyo.qTitle")} />
        </span>
        <span className="ml-auto text-xl font-bold">
          <RubyText text={plan.teamName} />
        </span>
        <span
          className={`rounded-xl px-3 text-3xl font-black tabular-nums ${low ? "bg-[#c0302b]" : "bg-white/15"}`}
          data-testid="team-clock"
        >
          ⏱ {clockText(left)}
        </span>
      </header>
      <section className="pretty-scroll flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-10 py-4">
        {s ? <SlideBody s={s} text={text} /> : <Questions />}
      </section>
      <footer className="flex flex-wrap items-center gap-3 border-t-2 border-[#e6d8bd] bg-white px-4 py-2.5">
        <button
          type="button"
          className="btn btn-ghost"
          onClick={onEnd}
          data-testid="team-slides-end"
        >
          <RubyText text={t("teamHappyo.end")} />
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          disabled={left === 0}
          onClick={() => setRun((r) => !r)}
          data-testid="team-clock-toggle"
        >
          <RubyText
            text={t(
              left === 0
                ? "teamHappyo.over"
                : run
                  ? "teamHappyo.clockStop"
                  : "teamHappyo.clockStart",
            )}
          />
        </button>
        {s && (
          <button
            type="button"
            className="btn btn-ghost"
            aria-pressed={text}
            onClick={() => setText((v) => !v)}
            data-testid="team-text-toggle"
          >
            <RubyText text={t(text ? "teamHappyo.hideText" : "teamHappyo.showText")} />
          </button>
        )}
        <span className="text-cocoa ml-auto text-lg font-extrabold tabular-nums">
          {at + 1} / {last + 1}
        </span>
        <button
          type="button"
          className="btn btn-ghost px-6"
          disabled={at === 0}
          onClick={() => move(-1)}
          data-testid="team-slide-prev"
        >
          ◀ <RubyText text={t("teamHappyo.prev")} />
        </button>
        <button
          type="button"
          className="btn btn-primary px-8"
          disabled={at === last}
          onClick={() => move(1)}
          data-testid="team-slide-next"
        >
          <RubyText text={t("teamHappyo.next")} /> ▶
        </button>
      </footer>
    </main>
  );
}

function SlideBody({ s, text }: { s: HappyoSlide; text: boolean }) {
  return (
    <div className="flex w-full max-w-6xl flex-col items-center gap-5 text-center">
      <span className="text-[96px] leading-none" aria-hidden>
        {s.icon}
      </span>
      {/* 出す 物が 無い スライド（ごほうび・おわり）は、文を かくして いる 間だけ 題を 大きく 出す */}
      {(s.big || (!text && !s.pins)) && (
        <p className="text-6xl leading-[1.7] font-black" data-testid="team-slide-big">
          <RubyText text={s.big || s.title} />
        </p>
      )}
      {s.pins && (
        <ol
          className="relative flex w-full flex-wrap items-start justify-center gap-x-10 gap-y-6 rounded-[32px] border-4 border-[#b9d8a8] bg-[#eaf6e0] px-6 py-8"
          data-testid="team-slide-map"
        >
          {s.pins.map((p, i) => (
            <li
              key={p}
              className={`flex max-w-56 flex-col items-center gap-2 ${i % 2 ? "mt-14" : ""}`}
            >
              <span className="grid h-16 w-16 place-items-center rounded-full border-4 border-white bg-[#c4553a] text-3xl font-black text-white shadow-lg">
                {i + 1}
              </span>
              <span className="text-2xl leading-[1.8] font-extrabold">
                <RubyText text={p} />
              </span>
            </li>
          ))}
        </ol>
      )}
      <div className="min-h-32 w-full" data-testid="team-slide-text" data-shown={text ? "1" : "0"}>
        {text &&
          s.lines.map((l, i) => (
            <p key={i} className="text-3xl leading-[2] font-bold text-[#5a3a22]">
              <RubyText text={l} />
            </p>
          ))}
      </div>
    </div>
  );
}

const ROLES: readonly { icon: string; title: UiKey; asks: readonly UiKey[] }[] = [
  {
    icon: "🧳",
    title: "teamHappyo.qTourist",
    asks: ["teamHappyo.qT1", "teamHappyo.qT2", "teamHappyo.qT3"],
  },
  {
    icon: "👔",
    title: "teamHappyo.qBoss",
    asks: ["teamHappyo.qB1", "teamHappyo.qB2", "teamHappyo.qB3"],
  },
];

function Questions() {
  return (
    <div className="flex w-full max-w-6xl flex-col gap-5" data-testid="team-questions">
      <p className="text-center text-3xl leading-[1.9] font-extrabold">
        <RubyText text={t("teamHappyo.qHow")} />
      </p>
      <div className="grid gap-5 md:grid-cols-2">
        {ROLES.map((r) => (
          <section key={r.title} className="rounded-[28px] border-4 border-[#e6d4b3] bg-white p-6">
            <h2 className="mb-2 text-3xl font-black text-[#1f4f7a]">
              {r.icon} <RubyText text={t(r.title)} />
            </h2>
            <ul className="flex flex-col gap-1">
              {r.asks.map((k) => (
                <li key={k} className="ml-8 list-disc text-2xl leading-[2] font-bold">
                  <RubyText text={t(k)} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <p className="text-cocoa text-center text-2xl font-bold">
        <RubyText text={t("teamHappyo.qOwn")} />
      </p>
    </div>
  );
}
