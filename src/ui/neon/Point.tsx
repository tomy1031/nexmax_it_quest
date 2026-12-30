import { useState } from "react";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { NEON, pointOf } from "@/lib/neon";
import { fill } from "@/lib/t";
import { TALK_STUCK_AFTER } from "@/lib/talk-feedback";
import { foodById } from "@/lib/foods";
import { usePlay } from "@/stages/play-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossText } from "@/ui/GlossText";
import { StuckModel } from "@/ui/hud/StuckModel";
import { Sheet } from "@/ui/neon/Frame";
import { RubyText } from "@/ui/RubyText";

const P = NEON.point;

/**
 * レジを 通す 前に、自分の 昼ごはんが 何ポイントかを 考えて 数を 入れる（社員食堂。木曜日なので 2倍では ない）。
 * 決まりは、自分が 作った 計算と 同じ（仕様書 1.4）。
 */
export function Point({ onDone }: { onDone: () => void }) {
  const vars = usePlay((s) => s.vars);
  const price = Number(vars.foodprice) || 500;
  const answer = pointOf(price, "thu");
  const [text, setText] = useState("");
  const [fails, setFails] = useState(0);
  const lead = fill(P.lead, { food: vars.food || foodById("higawari")?.name || "" });

  const finish = () => {
    // レジの 画面と、レジの 人の ことばに 出す 数
    usePlay.setState((s) => ({ vars: { ...s.vars, foodpt: String(answer) } }));
    onDone();
  };
  const check = () => {
    const n = Number(text.normalize("NFKC").replace(/[^0-9]/g, "") || NaN);
    if (Number.isNaN(n)) return;
    const ok = n === answer;
    logAnswer({
      kind: "write",
      itemId: "neon:point",
      label: lead,
      answer: text,
      result: ok ? "ok" : "ng",
    });
    playSfx(ok ? "ok" : "ng");
    if (ok) finish();
    else setFails((x) => x + 1);
  };

  return (
    <Sheet testid="neon-point">
      <p className="text-xl leading-[2.1] font-extrabold">
        <GlossText text={lead} />
      </p>
      <p
        className="flex flex-wrap gap-x-5 text-lg leading-[2] font-bold"
        data-testid="neon-point-price"
      >
        <span>
          <RubyText text={NEON.miseru.yen.replace("%n%", String(price))} />
        </span>
        <span>
          <GlossText text={P.rule} />
        </span>
      </p>
      <form
        className="flex flex-wrap items-center gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          check();
        }}
      >
        <input
          type="text"
          inputMode="numeric"
          value={text}
          maxLength={4}
          onChange={(e) => setText(e.target.value)}
          aria-label={P.title}
          className="text-ink min-h-14 w-24 rounded-2xl border-2 border-[#8a7357] bg-[#fffdf7] px-3 text-center text-3xl font-extrabold outline-none focus:border-[#2f7d5b]"
          data-testid="neon-point-input"
        />
        <span className="text-xl font-extrabold">
          <RubyText text={P.unit} />
        </span>
        <button
          type="submit"
          className="btn btn-primary ml-auto min-h-14 px-6 text-lg"
          disabled={!/[0-9０-９]/.test(text)}
          data-testid="neon-point-check"
        >
          <RubyText text={P.check} /> <BtnIcon name="next" end />
        </button>
      </form>
      {fails > 0 && (
        <p
          role="status"
          className="rounded-2xl bg-[var(--c-amber-deep)] px-4 pt-2.5 pb-1.5 text-lg font-extrabold text-white"
          data-testid="neon-point-ng"
        >
          <RubyText text={P.ng} />
        </p>
      )}
      {fails >= TALK_STUCK_AFTER && (
        <StuckModel
          lines={[P.model.replace("%n%", String(answer))]}
          onSkip={finish}
          testid="neon-point"
        />
      )}
    </Sheet>
  );
}
