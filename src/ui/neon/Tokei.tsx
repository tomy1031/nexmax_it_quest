import { useState } from "react";
import { logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { actTokei, clockJa, KIZUITA, NEON, startTokei, tokeiVars, type TokeiAct } from "@/lib/neon";
import { usePlay } from "@/stages/play-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossText } from "@/ui/GlossText";
import { Frame } from "@/ui/neon/Frame";
import { EmojiText } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";

const T = NEON.tokei;
const ACTS: { id: TokeiAct; icon: string; name: string }[] = [
  { id: "sagasu", icon: "🔎", name: T.sagasu },
  { id: "iu", icon: "🗣️", name: T.iu },
  { id: "uketsuke", icon: "🏢", name: T.uketsuke },
];

/** 丸い 時計（針）。 */
function Clock({ min }: { min: number }) {
  const h = ((min / 60) % 12) * 30;
  const m = (min % 60) * 6;
  const hand = (deg: number, len: number, w: number, color: string) => (
    <line
      x1="50"
      y1="50"
      x2="50"
      y2={50 - len}
      stroke={color}
      strokeWidth={w}
      strokeLinecap="round"
      transform={`rotate(${deg} 50 50)`}
      style={{ transition: "transform 0.6s" }}
    />
  );
  return (
    <svg viewBox="0 0 100 100" className="h-28 w-28 shrink-0" aria-hidden>
      <circle cx="50" cy="50" r="46" fill="#ffffff" stroke="#2f4a6b" strokeWidth="6" />
      {Array.from({ length: 12 }, (_, i) => (
        <line
          key={i}
          x1="50"
          y1="10"
          x2="50"
          y2="16"
          stroke="#2f4a6b"
          strokeWidth="3"
          transform={`rotate(${i * 30} 50 50)`}
        />
      ))}
      {hand(h, 22, 6, "#20242c")}
      {hand(m, 33, 4, "#c23a4e")}
    </svg>
  );
}

/**
 * 入館証が 無い 時に、何から するかを 決める（カードが ない！。docs/design/29_ネオンモールの仕事.md §8）。
 * 好きな 順に できる。する たびに 時計が 進む。まちがいとは 言わない（あとで、使えた 時間の 数で 分かる）。
 */
export function Tokei({ onDone }: { onDone: () => void }) {
  const [s, setS] = useState(startTokei);
  const found = s.sagashita > 0 ? T.sagashita[s.sagashita - 1] : null;

  const act = (id: TokeiAct, name: string) => {
    playSfx("click");
    logInput({
      kind: "choice",
      itemId: "neon:tokei",
      label: `${clockJa(s.now)} ${T.lead}`,
      answer: name,
    });
    const next = actTokei(s, id);
    setS(next);
    if (!next.michi) return;
    usePlay.setState((p) => ({ vars: { ...p.vars, ...tokeiVars(next) } }));
    if (next.michi !== "osoi") onDone();
  };

  return (
    <Frame
      icon="🪪"
      title={T.title}
      testid="neon-tokei"
      footer={
        s.michi === "osoi" && (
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
      <div className="flex items-center gap-4">
        <Clock min={s.now} />
        <p className="text-3xl leading-[1.9] font-extrabold" data-testid="neon-tokei-now">
          <RubyText text={clockJa(s.now)} />
        </p>
      </div>
      {found && (
        <p
          role="status"
          className="rounded-2xl border-2 border-[#ead9bd] bg-[#fffdf7] px-4 pt-2.5 pb-1.5 text-lg font-bold"
          data-testid="neon-tokei-found"
        >
          <GlossText text={found} />
        </p>
      )}
      {!s.michi && (
        <>
          <p className="text-xl leading-[2] font-extrabold">
            <GlossText text={T.lead} />
          </p>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {ACTS.map((a) => (
              <button
                key={a.id}
                type="button"
                className="flex min-h-16 items-center justify-center gap-2 rounded-2xl border-[3px] border-[var(--c-teal)] bg-[#fffdf7] px-3 pt-2 pb-1 text-xl font-extrabold shadow-[0_4px_0_var(--c-teal-deep)] active:translate-y-0.5"
                onClick={() => act(a.id, a.name)}
                data-testid={`neon-tokei-${a.id}`}
              >
                <span aria-hidden>
                  <EmojiText text={a.icon} />
                </span>
                <RubyText text={a.name} />
              </button>
            ))}
          </div>
        </>
      )}
    </Frame>
  );
}

/** カードが 止まった あと: 気づいてから 止まるまでの 時間（数だけ。良い・悪いは 言わない）。 */
export function Tomatta({ onDone }: { onDone: () => void }) {
  const vars = usePlay((s) => s.vars);
  const M = NEON.tomatta;
  const tomaru = Number(vars.tomaru) || KIZUITA + 1;
  const nagasa = tomaru - KIZUITA;
  // 1分でも 見える 長さの 帯（15分で いっぱい）
  const width = Math.min(100, Math.max(7, (nagasa / 15) * 100));
  return (
    <Frame
      icon="⏱️"
      title={M.title}
      testid="neon-tomatta"
      footer={
        <button
          type="button"
          className="btn btn-primary min-h-12 px-8 text-lg"
          onClick={onDone}
          data-testid="neon-done"
        >
          <RubyText text={NEON.ui.tsugi} /> <BtnIcon name="next" end />
        </button>
      }
    >
      <div className="flex justify-between gap-3 text-lg leading-[2] font-bold">
        {[
          { at: KIZUITA, name: M.kizuku },
          { at: tomaru, name: M.tomaru },
        ].map((x, i) => (
          <p key={x.name} className={i === 1 ? "text-right" : ""}>
            <RubyText text={clockJa(x.at)} />
            <br />
            <GlossText text={x.name} />
          </p>
        ))}
      </div>
      <div className="h-7 w-full overflow-hidden rounded-full bg-[#efe3cd]" aria-hidden>
        <div className="h-full rounded-full bg-[var(--c-coral)]" style={{ width: `${width}%` }} />
      </div>
      <p className="text-center text-xl leading-[2.1] font-extrabold">
        <GlossText text={M.lead} />
        <br />
        <span className="text-4xl" data-testid="neon-tomatta-min" data-min={nagasa}>
          <RubyText text={M.minutes.replace("%n%", String(nagasa))} />
        </span>
      </p>
    </Frame>
  );
}
