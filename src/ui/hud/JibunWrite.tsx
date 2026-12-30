import { useState } from "react";
import type { JibunWrite as Write } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossText } from "@/ui/GlossText";
import { TellWrite } from "@/ui/hud/TsutaeruPanel";
import { RubyText } from "@/ui/RubyText";

/** 画面の 上の、今 する ことの 1文。 */
export function WorkLead({ text }: { text: string }) {
  return (
    <p className="lead-band -mx-4 -mt-3 mb-3 px-5 pt-3.5 pb-1.5 text-lg leading-snug font-extrabold">
      <GlossText text={text} />
    </p>
  );
}

/** 見本の 無い 所で 自分の 言葉で 書いて、返事を もらう（docs/design/32_1人で進める仕事.md）。 */
export function JibunWrite({
  id,
  title,
  write,
  onDone,
}: {
  id: string;
  title: string;
  write: Write;
  onDone: () => void;
}) {
  const [sent, setSent] = useState(false);
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <TellWrite
        id={id}
        itemId={id}
        title={title}
        context={write.context}
        fields={write.fields}
        autoNote={false}
        free
        model={write.model}
        done={sent}
        onPass={() => {
          playSfx("ok");
          setSent(true);
        }}
      />
      {sent && (
        <>
          <div className="pop paper-card px-5 pt-3 pb-1.5" data-testid="jibun-reply">
            <p className="text-sm font-extrabold text-[#17697a]">
              <RubyText text={t(`speaker.${write.who}` as Parameters<typeof t>[0])} />
            </p>
            {write.reply.map((l) => (
              <p key={l} className="text-lg leading-[2.1] font-bold">
                <GlossText text={l} />
              </p>
            ))}
          </div>
          <button
            type="button"
            autoFocus
            className="btn btn-primary pop min-h-14 self-end px-8 text-xl"
            onClick={onDone}
            data-testid="jibun-next"
          >
            <RubyText text={t("ai.next")} /> <BtnIcon name="next" end />
          </button>
        </>
      )}
    </div>
  );
}
