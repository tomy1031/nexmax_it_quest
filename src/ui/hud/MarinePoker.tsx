import { useEffect, useState } from "react";
import type { MarineRound, MarineStepOf } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import { MARINE, pokerWord, useMarine, useMarineLive } from "@/lib/marine";
import { logMarine } from "@/lib/marine-log";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { HintLadder } from "@/ui/hud/HintLadder";
import { MarineAsk, MarineBtn, MarineLead, MarineVerdict, WriteBox } from "@/ui/hud/MarineParts";
import { GamenThumb } from "@/ui/hud/MarineViews";
import { EmojiPic } from "@/ui/EmojiPic";
import { seigaiha } from "@/ui/wagara";
import { RubyText } from "@/ui/RubyText";

/**
 * 基準と 比べて カードを 出す（docs/design/19_案件の構成.md §20-3）。
 * カードを 選んで ふせる →「せーの」で 開く → 理由（聞く・言う）→ ヘンディさんが 日数を 決める。
 * 自分の 数字そのものは 判定しない（大きい・同じ・小さいで 一言が 変わる だけ）。3人が 同じなら 小さい 花火。
 * 3D の テーブルにも 同じ カードが 出る（useMarineLive の poker → src/stages/juta/MarineBoard.tsx）。
 */
export function MarinePoker({
  work,
  step,
  onNext,
}: {
  work: string;
  step: MarineStepOf<"poker">;
  onNext: () => void;
}) {
  const [i, setI] = useState(0);
  const round = MARINE.poker.rounds.find((r) => r.id === step.rounds[i])!;
  return (
    <Round
      key={round.id}
      work={work}
      step={step}
      round={round}
      onNext={() => {
        if (i + 1 < step.rounds.length) setI(i + 1);
        else onNext();
      }}
    />
  );
}

/** ふせた カードの 裏（青海波）と、木の つくえ。 */
const CARD_BACK = {
  backgroundImage: seigaiha("rgba(255,255,255,.38)", 1.8),
  backgroundSize: "37px 18.5px",
};
const TABLE =
  "repeating-linear-gradient(91deg, rgb(120 72 30 / 0.07) 0 2px, transparent 2px 13px), linear-gradient(100deg, #dcb078, #cd9c62 45%, #d9ab72 70%, #c9965c)";

type Phase = "pick" | "down" | "open" | "think" | "write" | "final";

function Round({
  work,
  step,
  round,
  onNext,
}: {
  work: string;
  step: MarineStepOf<"poker">;
  round: MarineRound;
  onNext: () => void;
}) {
  const p = MARINE.poker;
  const g = MARINE.gamen.find((x) => x.id === round.gamen)!;
  const kijun = MARINE.gamen.find((x) => x.id === p.kijun)!;
  const nickname = useGame((s) => s.profile.nickname) || t("ticket.you");
  const [phase, setPhase] = useState<Phase>(round.mihon ? "down" : "pick");
  const [mine, setMine] = useState<number | null>(null);
  const [ng, setNg] = useState(false);
  const opened = phase !== "pick" && phase !== "down";
  // 理由は、聞いた・言った あとに 見える（理由を 聞く 回は、書けてから）
  const reasons = phase === "final";
  useEffect(() => {
    useMarineLive.setState({ poker: { round: round.id, mine, open: opened } });
  }, [round.id, mine, opened]);

  const all = [...round.seniors.map((s) => s.days), ...(round.mihon ? [] : [mine])];
  const same = opened && all.every((x) => x === all[0]);
  const open = () => {
    setPhase("open");
    playSfx("card");
    if (!round.mihon && mine !== null) {
      useMarine.getState().setCard(round.id, mine);
      // 数字は 判定しない（出した 記録だけ。ok に する）
      logMarine(
        "choice",
        `${work}:poker:${round.id}`,
        t("marine.pokerLabel", { name: g.label }),
        t("marine.days", { n: mine }),
        true,
      );
    }
    const xs = [...round.seniors.map((s) => s.days), ...(round.mihon ? [] : [mine])];
    if (xs.every((x) => x === xs[0])) playSfx("star");
  };
  const lead =
    phase === "pick"
      ? t("marine.pokerPick", { name: kijun.label, n: p.kijunDays })
      : phase === "down"
        ? t("marine.pokerDown")
        : phase === "final"
          ? t("marine.pokerFinal")
          : same
            ? t("marine.pokerSame")
            : t("marine.pokerDiff");

  const face = (who: string, days: number | null, key: string) => (
    <div key={key} className="flex flex-col items-center gap-1">
      <div
        className={`relative grid h-32 w-[5.8rem] place-items-center rounded-[1rem] text-5xl font-black transition-transform duration-500 ${opened ? "[transform:rotateY(0deg)] border-4 border-white bg-[#fffefa] text-[#1a6b76] shadow-[var(--lift-s)]" : days === null ? "border-4 border-dashed border-white/70 bg-white/15 text-transparent" : "[transform:rotateY(180deg)] border-4 border-white bg-[#1f8593] text-transparent shadow-[var(--lift-s)]"}`}
        style={!opened && days !== null ? CARD_BACK : undefined}
        data-testid={`marine-face-${key}`}
        data-open={String(opened)}
      >
        {opened ? days : ""}
        {!opened && days !== null && (
          <EmojiPic
            ch="🌸"
            className="absolute inset-0 m-auto grid h-12 w-12 place-items-center rounded-full bg-white text-4xl"
          />
        )}
      </div>
      <span className="mt-1 rounded-full bg-[#fffefa] px-3.5 pt-2 pb-0.5 text-base leading-[1.8] font-extrabold">
        <RubyText text={who} />
      </span>
    </div>
  );

  return (
    <>
      <MarineLead text={lead} done={phase === "final"} />
      <div
        className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[1fr_1.25fr] lg:overflow-hidden"
        data-testid="marine-poker"
        data-round={round.id}
        data-phase={phase}
      >
        <section
          className="pretty-scroll flex min-h-0 flex-col gap-3 px-4 pt-3 pb-4 lg:overflow-y-auto"
          data-hint-target="marine-view"
        >
          <div className="ask-box flex items-center gap-4 rounded-[var(--r-box)] px-4 py-3">
            <GamenThumb g={g} size={104} />
            <div>
              <p className="text-sm leading-[1.8] font-extrabold text-[#8a520a]">
                <RubyText text={t("marine.pokerThis")} />
              </p>
              <p className="text-2xl leading-[1.9] font-black">
                <RubyText text={g.label} />
              </p>
            </div>
          </div>
          <div className="paper-card flex items-center gap-4 px-4 py-2">
            <GamenThumb g={kijun} size={64} />
            <p className="text-lg leading-[2] font-extrabold">
              <EmojiPic ch="📏" className="text-2xl" />{" "}
              <RubyText text={t("marine.pokerKijun", { name: kijun.label, n: p.kijunDays })} />
            </p>
          </div>
          <ol className="cream-box rounded-[var(--r-box)] px-4 pt-2 pb-1 text-base leading-[2] font-bold">
            {p.rule.map((r, k) => (
              <li key={r}>
                {k + 1}. <RubyText text={r} />
              </li>
            ))}
          </ol>
        </section>
        <section className="pretty-scroll flex min-h-0 flex-col gap-3 px-4 pt-3 pb-4 lg:overflow-y-auto">
          {/* テーブルの カード */}
          <div
            className="relative flex justify-center gap-7 rounded-[var(--r-card)] border-b-8 border-[#a77842] px-4 pt-5 pb-3"
            style={{ background: TABLE }}
          >
            {round.seniors.map((s) => face(t(`speaker.${s.who}` as UiKey), s.days, s.who))}
            {!round.mihon && face(nickname, mine, "me")}
            {same && (
              <span
                className="pop absolute -top-2 right-3 text-5xl"
                aria-hidden
                data-testid="marine-hanabi"
              >
                <EmojiPic ch="🎆" />
              </span>
            )}
          </div>
          {phase === "pick" && (
            <div className="flex flex-wrap justify-center gap-2.5 pt-2" data-testid="marine-hand">
              {p.cards.map((n) => (
                <button
                  key={n}
                  type="button"
                  className="pick-card relative h-24 w-[4.25rem] items-center justify-center rounded-[1rem] p-0 text-4xl font-black text-[#1a6b76] hover:-translate-y-1"
                  onClick={() => {
                    setMine(n);
                    setPhase("down");
                    playSfx("card");
                  }}
                  data-testid={`marine-poker-${n}`}
                >
                  <span
                    aria-hidden
                    className="absolute top-1.5 left-2 h-2 w-2 rounded-full bg-[#7ec8b8]"
                  />
                  <span
                    aria-hidden
                    className="absolute right-2 bottom-1.5 h-2 w-2 rounded-full bg-[#7ec8b8]"
                  />
                  {n}
                </button>
              ))}
            </div>
          )}
          {phase === "down" && (
            <div className="flex justify-center gap-2">
              <MarineBtn onClick={open} testId="marine-seno" label="marine.pokerOpen" />
              {!round.mihon && (
                <MarineBtn
                  onClick={() => {
                    setMine(null);
                    setPhase("pick");
                  }}
                  testId="marine-poker-back"
                  label="marine.pokerBack"
                  sub
                />
              )}
            </div>
          )}
          {opened && mine !== null && (
            <p className="text-lg leading-[2] font-extrabold" data-testid="marine-poker-word">
              <EmojiPic ch="💬" className="text-2xl" /> <RubyText text={pokerWord(mine)} />
            </p>
          )}
          {phase === "open" && (
            <div>
              <MarineBtn
                onClick={() =>
                  setPhase(
                    round.after === "ask" ? "think" : round.after === "why" ? "write" : "final",
                  )
                }
                testId="marine-next"
                label="marine.pokerReason"
              />
            </div>
          )}
          {phase === "think" && (
            <>
              <MarineAsk text={t("marine.pokerThink")} />
              <button
                type="button"
                className="pick-card px-5 text-left text-lg leading-[1.9]"
                onClick={() => {
                  setNg(true);
                  playSfx("ng");
                  logMarine(
                    "choice",
                    `${work}:poker:${round.id}:think`,
                    t("marine.pokerThink"),
                    p.awaseru,
                    false,
                  );
                }}
                data-testid="marine-awaseru"
              >
                <RubyText text={p.awaseru} />
              </button>
              <button
                type="button"
                className="pick-card px-5 text-left text-lg leading-[1.9]"
                onClick={() => {
                  logMarine(
                    "choice",
                    `${work}:poker:${round.id}:think`,
                    t("marine.pokerThink"),
                    t("marine.pokerAskWhy"),
                    true,
                  );
                  setPhase("write");
                }}
                data-testid="marine-kiku"
              >
                <RubyText text={t("marine.pokerAskWhy")} />
              </button>
              {ng && <MarineVerdict ok={false} text={p.awaseruNg} />}
            </>
          )}
          {phase === "write" && round.write && (
            <WriteBox
              id={`${work}:${round.id}`}
              ask={round.write.ask}
              frame={round.write.frame}
              hints={round.write.hints}
              rule={round.write.rule}
              ok={round.write.ok}
              model={round.write.model}
              onPass={() => setPhase("final")}
            >
              {step.ladder && <HintLadder ladder={step.ladder} />}
            </WriteBox>
          )}
          {reasons && (
            <>
              {round.seniors.map((s) => (
                <p
                  key={s.who}
                  className="paper-card px-4 pt-2 pb-1 text-lg leading-[2] font-bold"
                  data-testid={`marine-why-${s.who}`}
                >
                  <span className="tag tag-teal mr-2 text-base">
                    <RubyText text={`${t(`speaker.${s.who}` as UiKey)} ${s.days}`} />
                  </span>
                  <RubyText text={`「${s.why}」`} />
                </p>
              ))}
              <p className="say-ok text-lg leading-[2]" data-testid="marine-final">
                <EmojiPic ch="👤" className="text-2xl" />{" "}
                <RubyText text={`${t("speaker.hendy")}：${round.finalText}`} />
              </p>
              <div className="mt-auto">
                <MarineBtn onClick={onNext} testId="marine-next" label="hud.next" />
              </div>
            </>
          )}
        </section>
      </div>
    </>
  );
}
