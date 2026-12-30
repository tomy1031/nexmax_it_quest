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
import { BtnIcon } from "@/ui/BtnIcon";
import { EmojiPic } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";

const WHERE = { stageId: "ido-team", sectionId: "phnom-penh" };

const WORDS = `${import.meta.env.BASE_URL}img/words/`;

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
      className="bg-pastel-page flex h-full flex-col items-center overflow-y-auto p-4"
      data-testid="team-happyo"
    >
      <div className="glass-rainbow relative my-auto flex w-full max-w-4xl flex-col gap-4 rounded-[var(--r-card)] px-8 pt-6 pb-7">
        <img
          src={`${WORDS}kanko.webp`}
          alt=""
          className="absolute -top-8 -right-6 hidden h-40 w-40 rotate-3 rounded-[var(--r-box)] border-[6px] border-white object-cover shadow-[var(--lift-s)] lg:block"
        />
        <h1 className="text-4xl leading-relaxed font-black">
          <EmojiPic ch="🎤" /> <RubyText text={t("teamHappyo.title")} />
        </h1>
        {plan ? (
          <>
            <p className="text-lg leading-relaxed font-bold lg:pr-36">
              <RubyText text={t("teamHappyo.lead")} />
            </p>
            {(
              [
                ["who", "teamHappyo.who", "teamHappyo.whoForm"],
                ["priceReason", "teamHappyo.reason", "teamHappyo.reasonForm"],
              ] as const
            ).map(([key, label, form]) => (
              <label key={key} className="flex flex-col gap-1">
                <span className="text-xl font-black text-[#1a6b76]">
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
                  className="input min-h-13 text-xl"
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
            className="btn btn-sub"
            onClick={() => navigate("/stages")}
            data-testid="team-happyo-back"
          >
            <BtnIcon name="back" />
            <RubyText text={t("teamHappyo.back")} />
          </button>
          <button
            type="button"
            className="btn btn-sub"
            onClick={() => navigate("/ido-team")}
            data-testid="team-happyo-sheet"
          >
            <BtnIcon name="pencil" />
            <RubyText text={t("teamHappyo.sheet")} />
          </button>
          <button
            type="button"
            className="btn btn-sub"
            onClick={() => file.current?.click()}
            data-testid="team-happyo-load"
          >
            <BtnIcon name="folder" />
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
              <BtnIcon name="play" />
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
      className="text-ink bg-pastel-page bg-slide flex h-full flex-col overflow-hidden"
      data-testid="team-slides"
      data-slide={s?.id ?? "question"}
    >
      <header className="work-head tall:flex-wrap tall:gap-x-3 tall:gap-y-0 tall:px-4 flex min-h-16 items-center gap-4 px-6 pt-3 pb-2 text-white">
        <span className="rounded-[0.8rem] bg-[#fff7e2] px-2.5 text-2xl font-black tracking-widest text-[#1a6b76]">
          IDO
        </span>
        <span className="tall:order-last tall:basis-full tall:text-2xl text-3xl font-black">
          <RubyText text={s?.title ?? t("teamHappyo.qTitle")} />
        </span>
        <span className="ml-auto text-xl font-bold">
          <RubyText text={plan.teamName} />
        </span>
        <span
          className={`tall:text-2xl flex items-center gap-2 rounded-full px-4 text-3xl font-black tabular-nums ${low ? "bg-[#c4465b]" : "bg-black/20"}`}
          data-testid="team-clock"
        >
          <EmojiPic ch="⏱" className="text-2xl" /> {clockText(left)}
        </span>
      </header>
      <section className="pretty-scroll tall:px-4 flex min-h-0 flex-1 flex-col items-center [justify-content:safe_center] overflow-y-auto px-8 py-5">
        {s ? <SlideBody s={s} text={text} /> : <Questions />}
      </section>
      <footer className="tall:gap-2 tall:px-3 flex flex-wrap items-center gap-3 bg-[var(--paper)] px-6 py-3 shadow-[0_-4px_14px_rgba(84,66,130,0.12)]">
        <button type="button" className="btn btn-sub" onClick={onEnd} data-testid="team-slides-end">
          <BtnIcon name="flag" />
          <RubyText text={t("teamHappyo.end")} />
        </button>
        <button
          type="button"
          className="btn btn-sub"
          disabled={left === 0}
          onClick={() => setRun((r) => !r)}
          data-testid="team-clock-toggle"
        >
          <BtnIcon name={left === 0 ? "clock" : run ? "stop" : "clock"} />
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
            className="btn btn-sub"
            aria-pressed={text}
            onClick={() => setText((v) => !v)}
            data-testid="team-text-toggle"
          >
            <BtnIcon name="eyes" />
            <RubyText text={t(text ? "teamHappyo.hideText" : "teamHappyo.showText")} />
          </button>
        )}
        <span className="text-cocoa ml-auto text-lg font-extrabold tabular-nums">
          {at + 1} / {last + 1}
        </span>
        <button
          type="button"
          className="btn btn-sub px-6"
          disabled={at === 0}
          onClick={() => move(-1)}
          data-testid="team-slide-prev"
        >
          <BtnIcon name="back" />
          <RubyText text={t("teamHappyo.prev")} />
        </button>
        <button
          type="button"
          className="btn btn-primary px-8"
          disabled={at === last}
          onClick={() => move(1)}
          data-testid="team-slide-next"
        >
          <RubyText text={t("teamHappyo.next")} /> <BtnIcon name="next" end />
        </button>
      </footer>
    </main>
  );
}

/** スライドの 大きい 絵（ことばの 絵から）。 */
const SLIDE_PIC: Record<string, string> = {
  open: "kanko",
  who: "kankokyaku",
  spot: "monogatari",
  map: "chizu",
  free: "muryo",
  price: "nedan",
  shop: "omiyage",
  reward: "tokubetsu",
  close: "ojigi",
};

function SlideBody({ s, text }: { s: HappyoSlide; text: boolean }) {
  const pic = SLIDE_PIC[s.id.split(":")[0]!] ?? "kikaku";
  // 出す 物が 無い スライド（ごほうび・おわり）は、文を かくして いる 間だけ 題を 大きく 出す
  const big = Boolean(s.big) || (!text && !s.pins);
  return (
    <div className="glass-rainbow flex w-full max-w-6xl flex-col items-center gap-x-9 gap-y-5 rounded-[2.4rem] px-9 py-8 lg:flex-row">
      <img
        src={`${WORDS}${pic}.webp`}
        alt=""
        className={`aspect-square shrink-0 rounded-[2rem] object-cover ${s.pins ? "w-48 lg:w-64" : "w-60 lg:w-[23rem]"}`}
      />
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-4 self-stretch text-center lg:text-left">
        {big && (
          <p className="text-6xl leading-[1.6] font-black" data-testid="team-slide-big">
            <RubyText text={s.big || s.title} />
          </p>
        )}
        {s.pins && (
          <ol
            className="flex w-full flex-wrap items-start justify-center gap-x-7 gap-y-3 rounded-[var(--r-card)] px-6 py-6 [background:radial-gradient(#b7dba0_2px,transparent_2.6px)_0_0/24px_24px,linear-gradient(#e0f1d2,#cfe8bb)]"
            data-testid="team-slide-map"
          >
            {s.pins.map((p, i) => (
              <li
                key={p}
                className={`flex max-w-48 flex-col items-center gap-2 ${i % 2 ? "mt-10" : ""}`}
              >
                <span className="grid h-16 w-16 [transform:rotate(-45deg)] place-items-center rounded-[50%_50%_50%_0.6rem] border-[5px] border-white bg-[var(--c-coral)] text-3xl font-black text-white shadow-[var(--lift-s)]">
                  <span className="[transform:rotate(45deg)]">{i + 1}</span>
                </span>
                <span className="rounded-full bg-[var(--paper)] px-4 pt-2 text-2xl leading-[1.7] font-extrabold">
                  <RubyText text={p} />
                </span>
              </li>
            ))}
          </ol>
        )}
        <div
          className="min-h-32 w-full"
          data-testid="team-slide-text"
          data-shown={text ? "1" : "0"}
        >
          {text &&
            s.lines.map((l, i) => (
              <p key={i} className="text-3xl leading-[2] font-bold text-[#5a3a22]">
                <RubyText text={l} />
              </p>
            ))}
        </div>
      </div>
    </div>
  );
}

const ROLES: readonly { pic: string; title: UiKey; asks: readonly UiKey[] }[] = [
  {
    pic: "kankokyaku",
    title: "teamHappyo.qTourist",
    asks: ["teamHappyo.qT1", "teamHappyo.qT2", "teamHappyo.qT3"],
  },
  {
    pic: "shacho",
    title: "teamHappyo.qBoss",
    asks: ["teamHappyo.qB1", "teamHappyo.qB2", "teamHappyo.qB3"],
  },
];

function Questions() {
  return (
    <div className="flex w-full max-w-6xl flex-col gap-5" data-testid="team-questions">
      <p className="mx-auto rounded-full bg-[var(--paper)] px-9 pt-3 pb-1 text-center text-3xl leading-[1.8] font-black shadow-[var(--lift-s)]">
        <RubyText text={t("teamHappyo.qHow")} />
      </p>
      <div className="grid gap-5 md:grid-cols-2">
        {ROLES.map((r) => (
          <section
            key={r.title}
            className="glass-rainbow relative overflow-hidden rounded-[var(--r-card)] px-8 pt-6 pb-7"
          >
            <h2 className="mb-2 flex items-center gap-4 text-4xl leading-relaxed font-black text-[#1a6b76]">
              <img
                src={`${WORDS}${r.pic}.webp`}
                alt=""
                className="h-32 w-32 rounded-[var(--r-box)] object-cover"
              />
              <span className="pt-3">
                <RubyText text={t(r.title)} />
              </span>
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
      <p className="text-ink text-center text-2xl font-extrabold">
        <RubyText text={t("teamHappyo.qOwn")} />
      </p>
    </div>
  );
}
