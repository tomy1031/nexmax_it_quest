import { useEffect, useState } from "react";
import { playSfx } from "@/lib/audio";
import { comma, isHangaku, kaimonoFor, NEON, pointOf, rejiVars } from "@/lib/neon";
import { questEvents } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { Sheet } from "@/ui/neon/Frame";
import { EmojiText } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";

const M = NEON.miseru;
const yen = (n: number) => M.yen.replace("%n%", comma(n));

/**
 * 選んだ 買い物を 1つ、テスト用の レジに 通す（3D の レジと 画面に 金額と ポイントが 出る）。
 * slot = a・b・c（見せる 番）か han（木村さんに 聞かれて、その場で 見せる 半額の 商品）。
 */
export function Toosu({ slot, onDone }: { slot: string; onDone: () => void }) {
  const vars = usePlay((s) => s.vars);
  const [k] = useState(() => kaimonoFor(slot, vars));
  const [done, setDone] = useState(false);

  // 前の 数字を 消して、次の 買い物を 待つ
  useEffect(() => {
    questEvents.emit("fx:reji-clear");
  }, []);

  const pass = () => {
    playSfx("pi");
    usePlay.setState((s) => ({ vars: { ...s.vars, ...rejiVars(k) } }));
    questEvents.emit("fx:reji-show");
    setDone(true);
  };

  return (
    <Sheet testid="neon-toosu">
      <div className="flex flex-wrap items-center gap-3">
        <span aria-hidden className="text-5xl">
          <EmojiText text={k.icon} />
        </span>
        <div className="min-w-0">
          <p className="text-2xl leading-[2] font-extrabold" data-testid="neon-toosu-name">
            <RubyText text={isHangaku(k) ? M.hanName : yen(k.yen)} />
          </p>
          {isHangaku(k) && (
            <p className="text-base leading-[2] font-bold">
              <RubyText text={M.hanNote} />
            </p>
          )}
        </div>
        {done ? (
          <p
            className="ml-auto rounded-2xl bg-[var(--c-teal-deep)] px-4 pt-2 pb-1 text-2xl font-extrabold text-white"
            data-testid="neon-toosu-pt"
            role="status"
          >
            <span className="mr-4">
              <RubyText text={yen(k.yen)} />
            </span>
            <RubyText text={M.pt.replace("%n%", String(pointOf(k.yen, "tue")))} />
          </p>
        ) : null}
      </div>
      <button
        type="button"
        className="btn btn-primary min-h-14 self-end px-8 text-xl"
        onClick={done ? onDone : pass}
        data-testid={done ? "neon-done" : "neon-toosu-pass"}
      >
        <RubyText text={done ? M.hanasu : M.pass} /> <BtnIcon name="next" end />
      </button>
    </Sheet>
  );
}
