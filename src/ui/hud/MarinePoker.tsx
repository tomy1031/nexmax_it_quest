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
        else {
          useMarineLive.setState({ poker: null });
          onNext();
        }
      }}
    />
  );
}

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
        className={`grid h-24 w-[4.4rem] place-items-center rounded-xl border-4 text-4xl font-black transition-transform duration-500 ${opened ? "[transform:rotateY(0deg)] border-[#1d3a5f] bg-white text-[#1d3a5f]" : days === null ? "border-dashed border-[#c9b896] bg-transparent text-transparent" : "[transform:rotateY(180deg)] border-[#1d3a5f] bg-[repeating-linear-gradient(45deg,#2f5f9e_0_8px,#3f72b4_8px_16px)] text-transparent"}`}
        data-testid={`marine-face-${key}`}
        data-open={String(opened)}
      >
        {opened ? days : ""}
      </div>
      <span className="text-base leading-[1.9] font-extrabold">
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
          className="flex min-h-0 flex-col gap-2 p-3 lg:overflow-y-auto"
          data-hint-target="marine-view"
        >
          <div className="flex items-center gap-3 rounded-2xl border-[3px] border-[#e08a1e] bg-[#fff6e3] p-2">
            <GamenThumb g={g} size={104} />
            <div>
              <p className="text-sm leading-[1.8] font-extrabold text-[#7a5a1f]">
                <RubyText text={t("marine.pokerThis")} />
              </p>
              <p className="text-2xl leading-[1.9] font-black">
                <RubyText text={g.label} />
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3 rounded-2xl border-2 border-[#c9d6e3] bg-[#f7fafd] p-2">
            <GamenThumb g={kijun} size={64} />
            <p className="text-lg leading-[2] font-extrabold">
              📏 <RubyText text={t("marine.pokerKijun", { name: kijun.label, n: p.kijunDays })} />
            </p>
          </div>
          <ol className="rounded-2xl bg-[#f3f1ea] p-2 text-base leading-[2] font-bold">
            {p.rule.map((r, k) => (
              <li key={r}>
                {k + 1}. <RubyText text={r} />
              </li>
            ))}
          </ol>
        </section>
        <section className="flex min-h-0 flex-col gap-2 bg-[#fffaf0] p-3 lg:overflow-y-auto">
          {/* テーブルの カード */}
          <div className="relative flex justify-center gap-6 rounded-3xl bg-[#d8b98a] px-4 pt-3 pb-1">
            {round.seniors.map((s) => face(t(`speaker.${s.who}` as UiKey), s.days, s.who))}
            {!round.mihon && face(nickname, mine, "me")}
            {same && (
              <span
                className="pop absolute -top-2 right-3 text-5xl"
                aria-hidden
                data-testid="marine-hanabi"
              >
                🎆
              </span>
            )}
          </div>
          {phase === "pick" && (
            <div className="flex flex-wrap justify-center gap-2" data-testid="marine-hand">
              {p.cards.map((n) => (
                <button
                  key={n}
                  type="button"
                  className="grid h-20 w-14 place-items-center rounded-xl border-4 border-[#1d3a5f] bg-white text-3xl font-black text-[#1d3a5f] hover:-translate-y-1"
                  onClick={() => {
                    setMine(n);
                    setPhase("down");
                    playSfx("card");
                  }}
                  data-testid={`marine-poker-${n}`}
                >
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
              💬 <RubyText text={pokerWord(mine)} />
            </p>
          )}
          {phase === "open" && (
            <MarineBtn
              onClick={() =>
                setPhase(
                  round.after === "ask" ? "think" : round.after === "why" ? "write" : "final",
                )
              }
              testId="marine-next"
              label="marine.pokerReason"
            />
          )}
          {phase === "think" && (
            <>
              <MarineAsk text={t("marine.pokerThink")} />
              <button
                type="button"
                className="rounded-2xl border-2 border-[#c9d6e3] bg-white px-4 pt-1.5 text-left text-lg leading-[2] font-extrabold"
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
                className="rounded-2xl border-2 border-[#c9d6e3] bg-white px-4 pt-1.5 text-left text-lg leading-[2] font-extrabold"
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
                  className="rounded-2xl border-2 border-[#c9d6e3] bg-white px-3 pt-1 text-lg leading-[2] font-bold"
                  data-testid={`marine-why-${s.who}`}
                >
                  <span className="mr-2 rounded-lg bg-[#1d3a5f] px-2 pt-0.5 text-base font-extrabold text-white">
                    <RubyText text={`${t(`speaker.${s.who}` as UiKey)} ${s.days}`} />
                  </span>
                  <RubyText text={`「${s.why}」`} />
                </p>
              ))}
              <p
                className="rounded-2xl bg-[#1f7a55] px-3 pt-1.5 pb-0.5 text-lg leading-[2] font-extrabold text-white"
                data-testid="marine-final"
              >
                🧑‍💼 <RubyText text={`${t("speaker.hendy")}：${round.finalText}`} />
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
