import { useMemo, useState } from "react";
import { logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { yen } from "@/lib/ido-happyo";
import {
  bestSpot,
  FIX_IDS,
  fixEffect,
  judgeFixReason,
  releaseWeek,
  useRelease,
  worstSpot,
  type FixId,
  type ReleaseWeek,
} from "@/lib/ido-release";
import { t, type UiKey } from "@/lib/t";
import { GROUND } from "@/stages/ido/chosa-store";
import { RELEASE_ROWS, rowRate, useWeeks } from "@/stages/stage2/release-parts";
import { BtnIcon } from "@/ui/BtnIcon";
import { PlanFrame } from "@/ui/hud/IdoPlanPanel";
import { WriteOne } from "@/ui/hud/WriteOne";
import { GlossChips } from "@/ui/GlossChips";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";

/**
 * リリースの あと（台本の panel "ido-release"。docs/design/19_案件の構成.md §27）。
 * - kazu: 自分の IDOの 数を 見る。立て札・国・年の 3つを 全部 開くと 次へ。
 * - naosu: 直す 所を 1つ 選ぶ → 理由を 1文で 書く → 次の 週の 数が 出る。ほかの 直し方も ためせる。
 * 数は 自分の 企画シートから 決まった 式で 出した 作り物（src/lib/ido-release.ts）。どの 直し方も 不正解に しない。
 */
export function IdoReleasePanel({ mode, onDone }: { mode?: string; onDone: () => void }) {
  return mode === "naosu" ? <Naosu onDone={onDone} /> : <Kazu onDone={onDone} />;
}

/** 4つの 数の 棒。before が あれば、前の 週の 数も 出す。 */
function Funnel({ week, before }: { week: ReleaseWeek; before?: ReleaseWeek }) {
  const max = Math.max(week.qr, before?.qr ?? 0);
  return (
    <ul className="flex flex-col gap-2" data-testid="release-funnel">
      {RELEASE_ROWS.map((r) => (
        <li key={r.id} className="paper-card px-4 pt-2.5 pb-3" data-n={week[r.id]}>
          <div className="flex items-end gap-2.5 text-xl font-extrabold">
            <span aria-hidden className="text-4xl leading-none">
              <EmojiText text={r.icon} />
            </span>
            <RubyText text={t(r.key)} />
            <span
              className="ml-auto text-2xl font-black whitespace-nowrap"
              style={{ color: r.color }}
            >
              {before && (
                <span className="mr-2 text-base text-[#6b5a4a]">
                  <RubyText text={t("release.people", { n: yen(before[r.id]) })} /> →
                </span>
              )}
              <RubyText text={t("release.people", { n: yen(week[r.id]) })} />
            </span>
          </div>
          <Bar rate={rowRate(week, r.id, max)} color={r.color} />
        </li>
      ))}
    </ul>
  );
}

function Bar({ rate, color }: { rate: number | null; color: string }) {
  if (rate === null) return null;
  return (
    <div className="mt-1.5 h-5 overflow-hidden rounded-full bg-[#f3ead6] p-[3px]" aria-hidden>
      <div
        className="h-full rounded-full"
        style={{ width: `${Math.max(3, rate * 100)}%`, background: color }}
      />
    </div>
  );
}

type View = "fuda" | "kuni" | "toshi";
const VIEWS: readonly { id: View; icon: string; key: UiKey }[] = [
  { id: "fuda", icon: "📍", key: "release.view.fuda" },
  { id: "kuni", icon: "🌏", key: "release.view.kuni" },
  { id: "toshi", icon: "🎂", key: "release.view.toshi" },
];

/** くわしい 数: スポットごと・国ごと・年ごと。 */
function Detail({ view, week }: { view: View; week: ReleaseWeek }) {
  if (view === "fuda") {
    const max = bestSpot(week).passers;
    return (
      <div className="flex flex-col gap-2" data-testid="release-detail-fuda">
        <h3 className="text-2xl leading-relaxed font-black">
          <RubyText text={t("release.fuda.title")} />
        </h3>
        {week.spots.map((s) => (
          <div key={s.id} className="paper-card px-4 pt-2.5 pb-3">
            <p className="flex text-lg font-extrabold">
              <RubyText text={s.name} />
              <span className="ml-auto text-[#3a64a0]">
                <RubyText text={t("release.people", { n: yen(s.passers) })} />
              </span>
            </p>
            <Bar rate={s.passers / max} color="#3a64a0" />
          </div>
        ))}
      </div>
    );
  }
  const kuni = view === "kuni";
  const rows = kuni
    ? [
        { key: "release.kuni.home", all: week.home.qr, part: week.home.read },
        { key: "release.kuni.away", all: week.away.qr, part: week.away.read },
      ]
    : [
        { key: "release.toshi.young", all: week.young.read, part: week.young.buy },
        { key: "release.toshi.older", all: week.older.read, part: week.older.buy },
      ];
  return (
    <div className="flex flex-col gap-2" data-testid={`release-detail-${view}`}>
      <h3 className="text-2xl leading-relaxed font-black">
        <RubyText text={t(kuni ? "release.kuni.title" : "release.toshi.title")} />
      </h3>
      {rows.map((r) => (
        <div key={r.key} className="paper-card px-4 pt-2.5 pb-3">
          <p className="text-lg font-extrabold">
            <RubyText text={t(r.key as UiKey)} />
          </p>
          <p className="flex text-lg font-bold">
            <RubyText text={t(kuni ? "release.row.qr" : "release.row.read")} />
            <span className="ml-auto">
              <RubyText text={t("release.people", { n: yen(r.all) })} />
            </span>
          </p>
          <Bar rate={1} color="#a9d3d8" />
          <p className="mt-1 flex text-lg font-bold">
            <RubyText text={t(kuni ? "release.row.read" : "release.row.buy")} />
            <span className="ml-auto text-[#1f7a4d]">
              <RubyText text={t("release.people", { n: yen(r.part) })} />
            </span>
          </p>
          <Bar rate={r.all ? r.part / r.all : 0} color="#1f7a4d" />
        </div>
      ))}
    </div>
  );
}

function Kazu({ onDone }: { onDone: () => void }) {
  const { before } = useWeeks();
  const [view, setView] = useState<View | null>(null);
  const [seen, setSeen] = useState<View[]>([]);
  const left = VIEWS.length - seen.length;
  return (
    <PlanFrame
      title={t("release.kazu.title")}
      sub={t("release.tsukurimono")}
      testid="release-kazu"
      footer={
        <>
          <p className="text-lg font-extrabold" data-testid="release-left">
            <RubyText
              text={left > 0 ? t("release.kazu.left", { n: left }) : t("release.kazu.all")}
            />
          </p>
          <button
            type="button"
            className="btn btn-primary ml-auto min-h-12 px-8 text-lg"
            disabled={left > 0}
            onClick={() => {
              playSfx("ok");
              onDone();
            }}
            data-testid="release-kazu-done"
          >
            <RubyText text={t("ido.next")} />
            <BtnIcon name="next" end />
          </button>
        </>
      }
    >
      <div className="pretty-scroll grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-y-auto px-5 pt-4 pb-3 lg:grid-cols-2">
        <section>
          <Funnel week={before} />
          <p className="mt-2 text-lg font-extrabold">
            <EmojiPic ch="💴" /> <RubyText text={t("release.yen", { yen: yen(before.yen) })} />
          </p>
        </section>
        <section className="flex flex-col gap-3">
          <div className="grid grid-cols-3 gap-3">
            {VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                aria-pressed={view === v.id}
                className="pick-card flex-col items-center justify-center gap-0.5 px-2 pt-3 pb-1.5 text-lg"
                onClick={() => {
                  playSfx("click");
                  setView(v.id);
                  setSeen((s) => (s.includes(v.id) ? s : [...s, v.id]));
                }}
                data-testid={`release-view-${v.id}`}
              >
                <span aria-hidden className="relative text-4xl leading-none">
                  <EmojiText text={v.icon} />
                  {seen.includes(v.id) && (
                    <EmojiPic ch="✅" className="absolute -right-3.5 -bottom-1 text-xl" />
                  )}
                </span>
                <span className="pt-2">
                  <RubyText text={t(v.key)} />
                </span>
              </button>
            ))}
          </div>
          {view ? (
            <Detail view={view} week={before} />
          ) : (
            <p className="cream-box rounded-[var(--r-box)] px-5 pt-4 pb-3 text-xl leading-[2] font-bold">
              <RubyText text={t("release.kazu.how")} />
            </p>
          )}
        </section>
      </div>
    </PlanFrame>
  );
}

const WORDS = `${import.meta.env.BASE_URL}img/words/`;
const FIX_ICON: Record<FixId, string> = { fuda: "📍", eigo: "🔤", gakusei: "🎒" };
/** 直し方の 絵（ことばの 絵から）。 */
const FIX_PIC: Record<FixId, string> = {
  fuda: `${WORDS}tatefuda.webp`,
  eigo: `${WORDS}kankokyaku.webp`,
  gakusei: `${WORDS}waribiki.webp`,
};
const FIX_TEXT: Record<FixId, { name: UiKey; model: UiKey; h1: UiKey; h2: UiKey }> = {
  fuda: {
    name: "release.fix.fuda",
    model: "release.model.fuda",
    h1: "release.hint1.fuda",
    h2: "release.hint2.fuda",
  },
  eigo: {
    name: "release.fix.eigo",
    model: "release.model.eigo",
    h1: "release.hint1.eigo",
    h2: "release.hint2.eigo",
  },
  gakusei: {
    name: "release.fix.gakusei",
    model: "release.model.gakusei",
    h1: "release.hint1.gakusei",
    h2: "release.hint2.gakusei",
  },
};

function Naosu({ onDone }: { onDone: () => void }) {
  const { plan, before } = useWeeks();
  const [fix, setFix] = useState<FixId | null>(null);
  const [step, setStep] = useState<"pick" | "why" | "after">("pick");
  const [tried, setTried] = useState<FixId[]>([]);
  const after = useMemo(() => (fix ? releaseWeek(GROUND, plan, fix) : null), [plan, fix]);
  const worst = worstSpot(before);

  /** 直し方の カードに 出す 今の 数（選ぶ 手がかり）。 */
  const fact: Record<FixId, string> = {
    fuda: t("release.fact.fuda", { name: worst.name, n: yen(worst.passers) }),
    eigo: t("release.fact.eigo", { all: yen(before.away.qr), n: yen(before.away.read) }),
    gakusei: t("release.fact.gakusei", { all: yen(before.young.read), n: yen(before.young.buy) }),
  };
  const miss = (id: FixId, text: string): string | null => {
    const m = judgeFixReason(id, text, worst.name);
    if (!m) return null;
    if (m === "flip") return t("release.miss.flip");
    if (m === "mato") return t("release.miss.mato");
    return t("release.miss.reason");
  };
  const show = (id: FixId) => {
    setTried((x) => (x.includes(id) ? x : [...x, id]));
    useRelease.setState({ fix: id, after: true });
    setStep("after");
  };

  return (
    <PlanFrame
      title={t("release.naosu.title")}
      sub={t("release.tsukurimono")}
      testid="release-naosu"
      dataMode={step}
      footer={
        step === "after" && fix ? (
          <>
            {tried.length < FIX_IDS.length && (
              <button
                type="button"
                className="btn btn-sub min-h-12 px-5 text-lg"
                onClick={() => {
                  playSfx("click");
                  setFix(null);
                  setStep("pick");
                  useRelease.setState({ fix: null, after: false });
                }}
                data-testid="release-again"
              >
                <BtnIcon name="again" />
                <RubyText text={t("release.again")} />
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary ml-auto min-h-12 px-8 text-lg"
              onClick={() => {
                logInput({
                  kind: "choice",
                  itemId: "ido:release:fix",
                  label: t("release.naosu.title"),
                  answer: t(FIX_TEXT[fix].name),
                });
                playSfx("ok");
                onDone();
              }}
              data-testid="release-decide"
            >
              <BtnIcon name="good" />
              <RubyText text={t("release.decide")} />
            </button>
          </>
        ) : (
          <p className="text-lg font-bold">
            <RubyText text={t(step === "pick" ? "release.pickHow" : "release.whyHow")} />
          </p>
        )
      }
    >
      <div className="pretty-scroll min-h-0 flex-1 overflow-y-auto px-5 pt-4 pb-3">
        {step === "pick" && (
          <>
            <ul className="grid gap-5 lg:grid-cols-3">
              {FIX_IDS.map((id) => (
                <li key={id}>
                  <button
                    type="button"
                    className="pick-card h-full w-full flex-col items-center gap-2 px-4 pt-4 pb-4 text-center"
                    onClick={() => {
                      playSfx("click");
                      setFix(id);
                      setStep("why");
                    }}
                    data-testid={`release-fix-${id}`}
                  >
                    <span aria-hidden className="relative">
                      <img
                        src={FIX_PIC[id]}
                        alt=""
                        className="h-44 w-44 rounded-[var(--r-box)] object-cover"
                      />
                      <span className="absolute -right-3 -bottom-2 grid h-14 w-14 place-items-center rounded-full bg-white text-4xl leading-none shadow-[var(--lift-s)]">
                        <EmojiText text={tried.includes(id) ? "✅" : FIX_ICON[id]} />
                      </span>
                    </span>
                    <span className="pt-1 text-2xl leading-[1.9] font-extrabold">
                      <RubyText text={t(FIX_TEXT[id].name)} />
                    </span>
                    <span className="cream-box w-full flex-1 rounded-[1.1rem] px-3 pt-2.5 pb-1.5 text-lg leading-[1.9] font-bold">
                      <RubyText text={fact[id]} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <GlossChips
              className="mt-2"
              texts={FIX_IDS.flatMap((id) => [t(FIX_TEXT[id].name), fact[id]])}
            />
          </>
        )}
        {step === "why" && fix && (
          <div className="grid gap-6 lg:grid-cols-[16rem_1fr]">
            <img
              src={FIX_PIC[fix]}
              alt=""
              className="hidden aspect-square w-full rounded-[var(--r-card)] border-[6px] border-white object-cover shadow-[var(--lift-s)] lg:block"
            />
            <div className="flex flex-col gap-3">
              <p className="flex items-center gap-2 text-3xl leading-relaxed font-black">
                <span aria-hidden>
                  <EmojiText text={FIX_ICON[fix]} />
                </span>{" "}
                <RubyText text={t(FIX_TEXT[fix].name)} />
              </p>
              <p className="cream-box rounded-[1.1rem] px-4 pt-3 pb-1.5 text-lg font-bold">
                <RubyText text={fact[fix]} />
              </p>
              <WriteOne
                key={fix}
                testid="release-why"
                itemId={`ido:release:why:${fix}`}
                title={t("release.why.title")}
                form={t("release.why.form")}
                hints={[t(FIX_TEXT[fix].h1), t(FIX_TEXT[fix].h2), t("release.hint3")]}
                judge={(x) => miss(fix, x)}
                model={t(FIX_TEXT[fix].model)}
                onOk={() => show(fix)}
              />
              <button
                type="button"
                className="btn btn-sub self-start px-4"
                onClick={() => {
                  playSfx("click");
                  setFix(null);
                  setStep("pick");
                }}
                data-testid="release-repick"
              >
                <BtnIcon name="again" />
                <RubyText text={t("release.repick")} />
              </button>
            </div>
          </div>
        )}
        {step === "after" && fix && after && (
          <div className="grid gap-4 lg:grid-cols-2">
            <section>
              <h3 className="mb-2 text-xl font-extrabold">
                <RubyText text={t("release.screenAfter")} />
              </h3>
              <Funnel week={after} before={before} />
            </section>
            <section className="flex flex-col gap-3">
              <p
                className="say-ok text-2xl leading-[1.9]"
                data-testid="release-effect"
                data-effect={fixEffect(before, after)}
              >
                <RubyText
                  text={t(
                    fixEffect(before, after) === "big"
                      ? "release.effect.big"
                      : "release.effect.small",
                    { a: yen(before.buy), b: yen(after.buy) },
                  )}
                />
              </p>
              <p className="paper-card px-5 pt-3 pb-2 text-xl leading-[2] font-bold">
                <EmojiPic ch="💴" />{" "}
                <RubyText
                  text={t("release.effect.yen", { a: yen(before.yen), b: yen(after.yen) })}
                />
              </p>
              {tried.length < FIX_IDS.length && (
                <p className="paper-card px-5 pt-3 pb-2 text-xl leading-[2] font-bold">
                  <RubyText text={t("release.effect.note")} />
                </p>
              )}
            </section>
          </div>
        )}
      </div>
    </PlanFrame>
  );
}
