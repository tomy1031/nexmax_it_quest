import { useState } from "react";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { NEON } from "@/lib/neon";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { Frame } from "@/ui/neon/Frame";
import { EmojiText } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";

const W = NEON.wakeru;
type Box = (typeof W.cards)[number]["box"];
const BOXES: { id: Box; icon: string; name: string; btn: string; body: string }[] = [
  {
    id: "ok",
    icon: "💬",
    name: W.ok,
    btn: "border-[var(--c-green-deep)] bg-[var(--c-green-deep)]",
    body: "border-[var(--c-green-deep)] bg-[#eaf7ef]",
  },
  {
    id: "himitsu",
    icon: "🔒",
    name: W.himitsu,
    btn: "border-[#5c2230] bg-[#8f2838]",
    body: "border-[#8f2838] bg-[#fdeef0]",
  },
];

/**
 * 話して いい ことと 秘密を 分ける（はじめての 日。docs/design/29_ネオンモールの仕事.md §4-2）。
 * カードを 1まいずつ 出して、2つの ボタンの どちらかへ。ちがったら 理由を 出して、もう 一度 選ぶ。
 */
export function Wakeru({ onDone }: { onDone: () => void }) {
  const [n, setN] = useState(0);
  const [miss, setMiss] = useState(false);
  const card = W.cards[n];

  const put = (box: Box) => {
    if (!card) return;
    const ok = card.box === box;
    logAnswer({
      kind: "choice",
      itemId: `neon:wakeru:${card.id}`,
      label: card.text,
      answer: box === "ok" ? W.ok : W.himitsu,
      result: ok ? "ok" : "ng",
    });
    playSfx(ok ? "ok" : "ng");
    setMiss(!ok);
    if (ok) setN(n + 1);
  };

  return (
    <Frame
      icon="🔒"
      title={W.title}
      testid="neon-wakeru"
      footer={
        !card && (
          <button
            type="button"
            className="btn btn-primary min-h-12 px-8 text-lg"
            onClick={onDone}
            data-testid="neon-done"
          >
            <RubyText text={NEON.ui.tsugi} /> <BtnIcon name="next" end />
          </button>
        )
      }
    >
      {card ? (
        <>
          <p className="text-lg font-extrabold">
            <GlossText text={W.lead} />
          </p>
          <div
            className="flex items-center gap-3 rounded-2xl border-2 border-[#ead9bd] bg-[#fffdf7] p-4"
            data-testid="neon-wakeru-card"
            data-card={card.id}
          >
            <span aria-hidden className="text-4xl">
              <EmojiText text={card.icon} />
            </span>
            <span className="text-2xl leading-[2.1] font-extrabold">
              <GlossText text={card.text} />
            </span>
            <span className="text-cocoa ml-auto text-base font-bold whitespace-nowrap">
              {n + 1} / {W.cards.length}
            </span>
          </div>
          {miss && (
            <p
              role="status"
              className="rounded-2xl bg-[var(--c-amber-deep)] px-4 pt-2.5 pb-1.5 text-lg font-extrabold text-white"
              data-testid="neon-wakeru-why"
            >
              <RubyText text={card.why} />
            </p>
          )}
          <div className="grid grid-cols-2 gap-3">
            {BOXES.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`flex min-h-16 items-center justify-center gap-2 rounded-2xl border-2 px-2 pt-2 pb-1 text-xl font-extrabold text-white shadow-[0_3px_0_rgb(0_0_0/0.25)] active:translate-y-0.5 ${b.btn}`}
                onClick={() => put(b.id)}
                data-testid={`neon-wakeru-${b.id}`}
              >
                <span aria-hidden>
                  <EmojiText text={b.icon} />
                </span>
                <RubyText text={b.name} />
              </button>
            ))}
          </div>
        </>
      ) : (
        <p
          className="rounded-2xl bg-[var(--c-green-deep)] px-4 pt-2.5 pb-1.5 text-xl font-extrabold text-white"
          data-testid="neon-wakeru-done"
        >
          <RubyText text={W.done} />
        </p>
      )}
      {/* 分けた カード */}
      <div className="grid gap-2 sm:grid-cols-2">
        {BOXES.map((b) => {
          const mine = W.cards.slice(0, n).filter((c) => c.box === b.id);
          return (
            <section key={b.id} className={`rounded-2xl border-2 p-2 ${b.body}`}>
              <h4 className="flex items-center gap-1.5 text-base font-extrabold">
                <span aria-hidden>
                  <EmojiText text={b.icon} />
                </span>
                <RubyText text={b.name} />
              </h4>
              <ul className="flex flex-col gap-1">
                {mine.map((c) => (
                  <li key={c.id} className="text-base leading-[2] font-bold">
                    <span aria-hidden>
                      <EmojiText text={c.icon} />{" "}
                    </span>
                    <RubyText text={c.text} />
                  </li>
                ))}
              </ul>
              <GlossChips texts={mine.map((c) => c.text)} />
            </section>
          );
        })}
      </div>
    </Frame>
  );
}
