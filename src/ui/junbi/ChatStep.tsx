import { useState } from "react";
import { JUNBI } from "@/lib/junbi/data";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { Avatar } from "@/ui/hud/chat-parts";
import { PcFrame } from "@/ui/junbi/parts";
import { TypeWordBox } from "@/ui/junbi/TypeWord";

/** 仕事の 文を ヘンディさんに 送る（§5）。打てたら すぐ 返事が 来る。 */
export function ChatStep({ onDone }: { onDone: () => void }) {
  const nickname = useGame((s) => s.profile.nickname) || t("talk.you");
  const [sent, setSent] = useState(0);
  const all = JUNBI.chat;
  const cur = all[sent];
  const row = (who: "hendy" | "me", name: string, text: string, key: string) => (
    <div key={key} className={`flex items-start gap-3 ${who === "me" ? "flex-row-reverse" : ""}`}>
      <Avatar who={who} small />
      <div className={who === "me" ? "text-right" : ""}>
        <p className="text-cocoa text-sm font-extrabold">
          <RubyText text={name} />
        </p>
        <p
          className={`inline-block rounded-[1rem] px-4 pt-2 pb-1 text-lg leading-[1.9] font-bold ${who === "me" ? "bg-[#d9f3e4]" : "bg-[#eef3f8]"}`}
        >
          <GlossText text={text} />
        </p>
      </div>
    </div>
  );
  return (
    <PcFrame
      title="junbi.chatTitle"
      testid="junbi-chat"
      step={Math.min(sent + 1, all.length)}
      of={all.length}
    >
      <div
        className="low:max-h-none flex w-full max-w-3xl flex-col gap-2.5"
        data-testid="junbi-chat-log"
      >
        {all
          .slice(Math.max(0, sent - 1), sent)
          .flatMap((c, i) => [
            row("me", nickname, c.type, `m${sent}${i}`),
            row("hendy", t("speaker.hendy"), c.reply, `r${sent}${i}`),
          ])}
        {cur && row("hendy", t("speaker.hendy"), cur.from, `f${sent}`)}
      </div>
      {cur ? (
        <TypeWordBox
          key={sent}
          word={{ text: cur.type, en: cur.en }}
          guide={false}
          compact
          onDone={(x) => {
            playSfx("button");
            logAnswer({
              kind: "write",
              itemId: `junbi:chat:${sent}`,
              label: cur.from,
              answer: cur.type,
              result: x.ok >= x.ng * 2 ? "ok" : "part",
            });
            setSent(sent + 1);
          }}
        />
      ) : (
        <button
          type="button"
          className="btn btn-primary px-8"
          onClick={onDone}
          data-testid="junbi-next"
        >
          <RubyText text={t("junbi.next")} />
        </button>
      )}
    </PcFrame>
  );
}
