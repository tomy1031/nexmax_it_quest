import { useState } from "react";
import dressJson from "@content/dress-code.json";
import type { DressCode } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { judgeDays } from "@/lib/dress-code";
import { BtnIcon } from "@/ui/BtnIcon";
import { HintLadder } from "@/ui/hud/HintLadder";
import { IconCheck } from "@/ui/icons";
import { GlossChips } from "@/ui/GlossChips";
import { PanelHead } from "@/ui/hud/panel-parts";
import { RubyText } from "@/ui/RubyText";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";

const DATA = dressJson as DressCode;

/**
 * 服装の きまりの 謎解き（台本の panel "dress-code"。docs/design/12_1日目の流れ.md §1-2）。
 * ヘンディさんの きまりの 表を 読んで、カレンダーの 日に 服の カードを 置く（読む・考える 確認なので 選ぶ 形）。
 * 判定は はっきり（正解／不正解）。まちがえた 日には 1文の 理由と、次に する こと（表を もう一度 見る）を 出す。
 */
export function DressCodePanel({ onDone }: { onDone: () => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const [placed, setPlaced] = useState<Record<string, string | null>>({});
  const [result, setResult] = useState<Record<string, boolean | undefined> | null>(null);
  const [phase, setPhase] = useState<"place" | "done">("place");

  const cardOf = (id: string | null | undefined) => DATA.cards.find((c) => c.id === id);
  const allPlaced = DATA.days.every((d) => placed[d.id]);

  const put = (dayId: string) => {
    if (phase !== "place" || !picked) return;
    playSfx("card");
    setPlaced((p) => ({ ...p, [dayId]: picked }));
    setResult((r) => (r ? { ...r, [dayId]: undefined } : r));
  };

  const check = () => {
    const r = judgeDays(DATA.days, placed);
    setResult(r);
    const ok = Object.values(r).every(Boolean);
    playSfx(ok ? "ok" : "ng");
    if (ok) {
      window.setTimeout(() => setPhase("done"), 900);
    } else {
      // まちがえた 日の カードは 外す（もう一度 置く）
      setPlaced((p) => {
        const n = { ...p };
        for (const d of DATA.days) if (!r[d.id]) n[d.id] = null;
        return n;
      });
    }
  };

  const wrongDays = result ? DATA.days.filter((d) => result[d.id] === false) : [];

  return (
    <div
      className="pop text-ink clip-board flex max-h-[min(92vh,var(--panel-h))] w-full max-w-4xl flex-col overflow-hidden"
      data-testid="dress-code"
      data-phase={phase}
    >
      <PanelHead icon="👔" title={t("dress.title")} paper />

      <div className="flex flex-col gap-3 overflow-y-auto px-4 pt-3 pb-5">
        <div className="grid gap-4 md:grid-cols-2">
          {/* きまりの 表（ヘンディさんの 話） */}
          <section className="notebook flex flex-col gap-1 py-3 pr-4 pl-9">
            <h3 className="text-xl font-black text-[#17697a]">
              <RubyText text={t("dress.rules")} />
            </h3>
            {DATA.rules.map((r) => (
              <div
                key={r.id}
                data-hint-target={r.id}
                data-testid={`dress-rule-${r.id}`}
                className={`flex items-center gap-3 rounded-xl px-2 pt-2 pb-1 ${r.ng ? "bg-[#ffe9e4]" : ""}`}
              >
                <span aria-hidden className="text-2xl">
                  <EmojiText text={r.icon} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col leading-snug">
                  <span className="text-sm font-bold text-[#6b5a4a]">
                    <RubyText text={r.when} />
                  </span>
                  <span
                    className={`text-base font-extrabold ${r.ng ? "text-[#a3402c]" : "text-[#1f6b4a]"}`}
                  >
                    {r.ng ? "✕ " : "→ "}
                    <RubyText text={r.wear} />
                  </span>
                </span>
              </div>
            ))}
          </section>

          {/* カレンダー */}
          <section className="cream-box flex flex-col gap-2 rounded-[1.6rem] p-3">
            <h3 className="flex items-center gap-2 px-1 text-xl font-black text-[#7a4a1c]">
              <span aria-hidden>
                <EmojiPic ch="📅" />
              </span>
              <RubyText text={t("dress.calendar")} />
            </h3>
            {DATA.days.map((d) => {
              const card = cardOf(placed[d.id]);
              const r = result?.[d.id];
              const canPut = phase === "place" && Boolean(picked);
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => put(d.id)}
                  disabled={phase !== "place"}
                  data-testid={`dress-day-${d.id}`}
                  data-card={placed[d.id] ?? ""}
                  className={`pick-card items-center gap-2 py-1.5 pr-2 pl-2 ${
                    r === true
                      ? "border-[#3fb58a]!"
                      : r === false
                        ? "border-[#e0705c]!"
                        : canPut
                          ? "border-[#ffcf4a]!"
                          : ""
                  }`}
                >
                  <span className="flex w-20 shrink-0 flex-col items-center">
                    <span aria-hidden className="text-2xl">
                      <EmojiText text={d.icon} />
                    </span>
                    <span className="text-sm font-extrabold">
                      <RubyText text={d.date} />
                    </span>
                  </span>
                  <span className="flex-1 text-base font-bold">
                    <RubyText text={d.what} />
                  </span>
                  <span
                    className={`grid h-16 w-28 shrink-0 place-items-center rounded-2xl text-center ${card ? "bg-[#dff3f3]" : "slot-empty"}`}
                  >
                    {card ? (
                      <span className="flex flex-col items-center leading-tight">
                        <span aria-hidden className="text-2xl">
                          <EmojiText text={card.icon} />
                        </span>
                        <span className="text-sm leading-tight font-extrabold">
                          <RubyText text={card.label} />
                        </span>
                      </span>
                    ) : (
                      <span className="text-sm font-bold">
                        <RubyText text={t("dress.empty")} />
                      </span>
                    )}
                  </span>
                  {r === true && (
                    <span className="stamp grid h-8 w-8 place-items-center rounded-full bg-[#2f8f5f] text-white">
                      <IconCheck className="h-5 w-5" />
                    </span>
                  )}
                </button>
              );
            })}
            <GlossChips texts={DATA.days.map((d) => d.what)} />
          </section>
        </div>

        {phase === "place" && (
          <>
            <p className="text-center text-xl leading-snug font-black">
              <RubyText text={t("dress.pick")} />
            </p>
            {/* 服の カード */}
            <div className="flex flex-wrap justify-center gap-2">
              {DATA.cards.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    playSfx("click");
                    setPicked(c.id);
                  }}
                  data-testid={`dress-card-${c.id}`}
                  aria-pressed={picked === c.id}
                  className="pick-card w-36 flex-col items-center gap-1 px-2"
                >
                  <span aria-hidden className="text-4xl leading-none">
                    <EmojiText text={c.icon} />
                  </span>
                  <span className="text-center text-base leading-tight font-extrabold">
                    <RubyText text={c.label} />
                  </span>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <HintLadder ladder={DATA.ladder} />
              <button
                type="button"
                className="btn btn-primary min-h-14 px-8 text-xl"
                onClick={check}
                disabled={!allPlaced}
                data-testid="dress-check"
              >
                <BtnIcon name="check" />
                <RubyText text={t("dress.check")} />
              </button>
            </div>
          </>
        )}

        {/* 判定（まちがえた 日だけ 理由を 1文） */}
        {result && (
          <div
            className={`flex flex-col gap-1 ${wrongDays.length ? "say-ng" : "say-ok"}`}
            data-testid="dress-verdict"
            data-ok={wrongDays.length === 0}
          >
            {wrongDays.length === 0 ? (
              <p className="text-lg font-extrabold">
                <RubyText text={t("dress.allOk")} />
              </p>
            ) : (
              <>
                {wrongDays.map((d) => (
                  <p key={d.id} className="text-base font-extrabold">
                    ✕ <RubyText text={d.date} /> <RubyText text={t("dress.ng")} />{" "}
                    <RubyText text={d.why} />
                  </p>
                ))}
                <p className="text-base font-bold">
                  <RubyText text={t("dress.again")} />
                </p>
              </>
            )}
          </div>
        )}

        {phase === "done" && (
          <div className="flex justify-end">
            <button
              type="button"
              className="btn btn-primary min-h-14 px-8 text-xl"
              onClick={onDone}
              data-testid="dress-done"
            >
              <RubyText text={t("dress.done")} />
              <BtnIcon name="next" end />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
