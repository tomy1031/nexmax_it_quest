import { useState } from "react";
import { logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { comma, isHangaku, MISE_SLOTS, miseVars, NEON, pickMise, type Kaimono } from "@/lib/neon";
import { usePlay } from "@/stages/play-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { Frame } from "@/ui/neon/Frame";
import { GlossText } from "@/ui/GlossText";
import { EmojiText } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";

const M = NEON.miseru;
const yen = (n: number) => M.yen.replace("%n%", comma(n));

/** 買い物の カードの 名前（600円・半額の パン）。 */
const nameOf = (k: Kaimono) => (isHangaku(k) ? M.hanName : yen(k.yen));

/**
 * 木村さんに 見せる 買い物を 3つ 選ぶ（docs/design/29_ネオンモールの仕事.md §6）。
 * 押した 順番が、見せる 順番に なる。正解は 無い（どれを 選んでも 進む。木村さんの ことばが 変わる）。
 */
export function Erabu({ onDone }: { onDone: () => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const full = picked.length === MISE_SLOTS.length;

  const go = () => {
    logInput({
      kind: "choice",
      itemId: "neon:erabu",
      label: M.lead,
      answer: picked.map((id) => nameOf(M.kinds.find((k) => k.id === id)!)).join("→"),
    });
    usePlay.setState((s) => ({ vars: { ...s.vars, ...miseVars(picked) } }));
    onDone();
  };

  return (
    <Frame
      icon="🧾"
      title={M.title}
      testid="neon-erabu"
      footer={
        <button
          type="button"
          className="btn btn-primary min-h-12 px-6 text-lg"
          disabled={!full}
          onClick={go}
          data-testid="neon-erabu-go"
        >
          <RubyText text={M.go} /> <BtnIcon name="next" end />
        </button>
      }
    >
      <p className="text-lg leading-[2] font-extrabold">
        <GlossText text={M.lead} />
        <br />
        <GlossText text={M.sub} />
      </p>
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {M.kinds.map((k) => {
          const at = picked.indexOf(k.id);
          const on = at >= 0;
          return (
            <li key={k.id}>
              <button
                type="button"
                aria-pressed={on}
                disabled={!on && full}
                className={`relative flex h-full min-h-28 w-full flex-col items-center justify-center gap-0.5 rounded-2xl border-[3px] p-2 text-center transition ${on ? "border-[var(--c-green-deep)] bg-[#eaf7ef]" : "border-[#ead9bd] bg-[#fffdf7] disabled:opacity-55"}`}
                onClick={() => {
                  playSfx("click");
                  setPicked((p) => pickMise(p, k.id));
                }}
                data-testid={`neon-mise-${k.id}`}
              >
                {on && (
                  <span
                    className="absolute top-1.5 left-1.5 grid h-9 w-9 place-items-center rounded-full bg-[var(--c-green-deep)] text-xl font-extrabold text-white"
                    data-testid={`neon-mise-${k.id}-no`}
                  >
                    {at + 1}
                  </span>
                )}
                <span aria-hidden className="text-4xl">
                  <EmojiText text={k.icon} />
                </span>
                <span className="text-xl leading-[2] font-extrabold">
                  <RubyText text={nameOf(k)} />
                </span>
                {isHangaku(k) && (
                  <span className="text-sm leading-[2] font-bold text-balance">
                    <RubyText text={M.hanNote} />
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </Frame>
  );
}
