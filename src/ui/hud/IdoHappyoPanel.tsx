import { useCallback, useEffect, useState } from "react";
import type { IdoPlan } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import {
  COMPE_SAMPLE,
  HAPPYO_STEPS,
  judgeHappyo,
  judgeReason,
  judgeShitsumon,
  judgeWho,
  planForHappyo,
  talkSpot,
  yen,
  type HappyoStep,
} from "@/lib/ido-happyo";
import { useIdoPlan } from "@/lib/ido-plan";
import { t, type UiKey } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import { useCompe } from "@/stages/stage2/compe-state";
import { BtnIcon } from "@/ui/BtnIcon";
import { PlanFrame } from "@/ui/hud/IdoPlanPanel";
import { TalkPanel } from "@/ui/hud/TalkPanel";
import { WriteOne } from "@/ui/hud/WriteOne";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";

/**
 * 社内コンペ（台本の panel "ido-happyo"。docs/design/19_案件の構成.md §26）。
 * - junbi: 企画シートから 発表の 紙が できる。足りない「だれに」と「値段の 理由」だけ 自分で 書く。
 * - happyo: 発表する（声か 書く）。台本の 会話 ido-compe-happyo を 使い、答えは 自分の 企画シートで 見る。1つ 言う たびに 3D の スライドが 変わる。
 * - shitsumon: 松井社長の 質問に 答える（会話 ido-compe-shitsumon）。
 * 発表の 文は 学生が 書いた 物だけ。AI に 書かせない（docs/design/11_三つの働き方.md §4-6）。
 */
export function IdoHappyoPanel({ mode, onDone }: { mode?: string; onDone: () => void }) {
  if (mode === "happyo") return <HappyoTalk onDone={onDone} />;
  if (mode === "shitsumon") return <ShitsumonTalk onDone={onDone} />;
  return <Junbi onDone={onDone} />;
}

const STEP_ICON: Record<HappyoStep, string> = {
  open: "🎤",
  who: "🙋",
  story: "📖",
  price: "🎟️",
  reward: "🏅",
  close: "🙇",
};

/** 発表の 文（順番の とおり）。型の 文と、企画シートの 自分の 文。 */
function happyoLines(plan: IdoPlan): Record<HappyoStep, string> {
  const spot = talkSpot(plan);
  return {
    open: t("compe.line.open"),
    who: plan.who?.trim() ?? "",
    story: `${t("compe.line.story", { name: spot.name })} ${spot.story.join(" ")}`,
    price: `${t("compe.line.price", { price: yen(plan.price) })} ${plan.priceReason?.trim() ?? ""}`,
    reward: plan.reward,
    close: t("compe.line.close"),
  };
}

const WHO_MISS: Record<string, UiKey> = {
  empty: "compe.who.missEmpty",
  who: "compe.who.missWho",
  flip: "compe.who.missFlip",
};
const REASON_MISS: Record<string, UiKey> = {
  empty: "compe.reason.missReason",
  reason: "compe.reason.missReason",
  flip: "compe.reason.missFlip",
  price: "compe.reason.missPrice",
};

function Junbi({ onDone }: { onDone: () => void }) {
  const save = useIdoPlan((s) => s.save);
  const [{ plan: first, sampled }] = useState(() => planForHappyo(useIdoPlan.getState().plan));
  const [plan, setPlan] = useState<IdoPlan>({ ...first, who: "", priceReason: "" });
  const [step, setStep] = useState<"who" | "reason" | "read">("who");
  const lines = happyoLines(plan);
  const put = (patch: Partial<IdoPlan>, next: "reason" | "read") => {
    const p = { ...plan, ...patch };
    setPlan(p);
    save(p);
    setStep(next);
  };
  return (
    <PlanFrame
      title={t("compe.junbi.title")}
      sub={t("happyo.placeOsaka")}
      testid="compe-junbi"
      dataMode={step}
      footer={
        <button
          type="button"
          className="btn btn-primary ml-auto min-h-12 px-8 text-lg"
          disabled={step !== "read"}
          onClick={() => {
            playSfx("ok");
            onDone();
          }}
          data-testid="compe-junbi-done"
        >
          <RubyText text={t("ido.next")} />
          <BtnIcon name="next" end />
        </button>
      }
    >
      <div className="pretty-scroll grid min-h-0 flex-1 grid-cols-1 gap-6 overflow-y-auto px-5 pt-4 pb-4 lg:grid-cols-[1.1fr_1fr]">
        <section className="flex flex-col gap-3">
          {step === "who" && (
            <WriteOne
              key="who"
              testid="compe-who"
              itemId="ido:compe:who"
              title={t("compe.who.title")}
              form={t("compe.who.form")}
              hints={[t("compe.who.hint1"), t("compe.who.hint2"), t("compe.who.hint3")]}
              judge={(x) => {
                const m = judgeWho(x);
                return m ? t(WHO_MISS[m] ?? "compe.who.missWho") : null;
              }}
              model={COMPE_SAMPLE.who}
              initial={first.who}
              onOk={(who) => put({ who }, "reason")}
            />
          )}
          {step === "reason" && (
            <WriteOne
              key="reason"
              testid="compe-reason"
              itemId="ido:compe:price-reason"
              title={t("compe.reason.title", { price: yen(plan.price) })}
              form={t("compe.reason.form")}
              hints={[t("compe.reason.hint1"), t("compe.reason.hint2"), t("compe.reason.hint3")]}
              judge={(x) => {
                const m = judgeReason(x, plan.price);
                return m
                  ? t(REASON_MISS[m] ?? "compe.reason.missReason", { price: yen(plan.price) })
                  : null;
              }}
              model={reasonModel(plan.price)}
              initial={first.priceReason}
              onOk={(priceReason) => put({ priceReason }, "read")}
            />
          )}
          {step === "read" && (
            <div className="flex flex-col gap-3" data-testid="compe-read">
              <h3 className="text-2xl font-extrabold">
                <RubyText text={t("compe.read.title")} />
              </h3>
              <p className="text-lg font-bold">
                <RubyText text={t("compe.read.how")} />
              </p>
              <p className="say-ok text-xl leading-[1.9]">
                <RubyText text={t("compe.read.point")} />
              </p>
            </div>
          )}
          {sampled && (
            <p
              className="cream-box mt-auto rounded-[1.1rem] px-4 pt-2.5 pb-1.5 text-base font-bold"
              data-testid="compe-sampled"
            >
              <RubyText text={t("compe.junbi.sampled")} />
            </p>
          )}
        </section>
        <section
          className="print-sheet flex flex-col gap-1.5 self-start px-5 pt-5 pb-3"
          data-testid="compe-paper"
        >
          <h3 className="text-center text-2xl leading-relaxed font-black">
            <EmojiPic ch="📄" /> <RubyText text={t("compe.paper.title")} />
          </h3>
          <ol className="flex flex-col">
            {HAPPYO_STEPS.map((k, i) => (
              <li
                key={k}
                className="flex items-start gap-2 border-b-2 border-dashed border-[#eadcc0] py-1.5 last:border-0"
                data-testid={`compe-paper-${k}`}
              >
                <span className="w-32 shrink-0 text-base font-extrabold text-[#1a6b76]">
                  {i + 1}. <EmojiText text={STEP_ICON[k]} />{" "}
                  <RubyText text={t(`compe.step.${k}` as UiKey)} />
                </span>
                {lines[k].trim() && !(k === "price" && !plan.priceReason) ? (
                  <>
                    <span className="min-w-0 flex-1 text-lg leading-[1.9] font-bold">
                      <RubyText text={lines[k]} />
                    </span>
                    {step === "read" && (
                      <SpeakButton
                        text={lines[k]}
                        who="me"
                        variant="icon"
                        testid={`compe-speak-${k}`}
                      />
                    )}
                  </>
                ) : (
                  <span className="flex-1 rounded-[0.8rem] bg-[#fff0bd] px-3 pt-1 text-lg font-extrabold text-[#6b450a]">
                    <RubyText text={t("compe.paper.blank")} />
                  </span>
                )}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </PlanFrame>
  );
}

/** 値段に 合う 理由の 見本（500円に「お金が 多く なる」の ような 合わない 見本を 出さない）。 */
function reasonModel(price: number): string {
  if (price <= 500) return t("compe.reason.modelLow");
  if (price >= 1500) return t("compe.reason.modelHigh");
  return COMPE_SAMPLE.priceReason;
}

/** 会話の 見本（ヒント）に、自分の 企画シートの 文を 入れる（台本の %hwho% など）。入れ終わるまでは null。 */
function useTalkPlan(): IdoPlan | null {
  // 発表を 始めた 時の 企画シート（途中で 変わらない）
  const [plan] = useState<IdoPlan>(() => {
    const p = planForHappyo(useIdoPlan.getState().plan).plan;
    return {
      ...p,
      who: p.who?.trim() || COMPE_SAMPLE.who,
      priceReason: p.priceReason?.trim() || reasonModel(p.price),
    };
  });
  const [lines] = useState(() => happyoLines(plan));
  useEffect(() => {
    const l = lines;
    usePlay.setState((s) => ({
      vars: { ...s.vars, hwho: l.who, hstory: l.story, hprice: l.price, hreward: l.reward },
    }));
  }, [lines]);
  const ready = usePlay((s) => s.vars.hwho === lines.who && s.vars.hprice === lines.price);
  return ready ? plan : null;
}

function HappyoTalk({ onDone }: { onDone: () => void }) {
  const plan = useTalkPlan();
  const judge = useCallback(
    (i: number, text: string) => (plan ? judgeHappyo(plan, i, text) : undefined),
    [plan],
  );
  const onStep = useCallback((i: number) => {
    const slide = HAPPYO_STEPS[i];
    if (slide) useCompe.setState({ slide });
  }, []);
  if (!plan) return null;
  return <TalkPanel talkId="ido-compe-happyo" onDone={onDone} judge={judge} onStep={onStep} />;
}

function ShitsumonTalk({ onDone }: { onDone: () => void }) {
  const plan = useTalkPlan();
  if (!plan) return null;
  return <TalkPanel talkId="ido-compe-shitsumon" onDone={onDone} judge={judgeShitsumon} />;
}
