import { useEffect, useId, useRef, useState } from "react";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";

/** 正答後の任意練習。見本の表示・読み上げだけで、録音も追加の判定や記録もしない。 */
export function TalkPolitePractice({ model }: { model: string }) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const modelPanel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (expanded) modelPanel.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [expanded]);
  const sound = useSettings((s) => s.sound);
  const needsName = model.includes("〇〇");
  return (
    <div
      className="flex w-full min-w-0 flex-col items-start gap-2"
      data-testid="talk-polite-practice"
    >
      <button
        type="button"
        className="btn btn-sub min-h-11 max-w-full text-left whitespace-normal"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded((open) => !open)}
        data-testid="talk-polite-toggle"
      >
        <BtnIcon name={expanded ? "close" : "mic"} />
        <RubyText text={t(expanded ? "talk.polite.close" : "talk.polite.open")} />
      </button>
      <div
        id={id}
        ref={modelPanel}
        hidden={!expanded}
        className="w-full min-w-0 rounded-2xl border-2 border-[#dcceb1] bg-[#fffdf4] px-3 py-2.5"
      >
        {expanded && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <p
                className="text-ink text-base leading-[2.1] font-extrabold"
                data-testid="talk-polite-model"
              >
                <RubyText text={model} />
              </p>
              {sound && !needsName && (
                <SpeakButton
                  text={model}
                  who="me"
                  variant="icon"
                  localOnly
                  testid="talk-polite-hear"
                />
              )}
            </div>
            {needsName && (
              <p className="text-cocoa text-sm leading-[1.9] font-bold">
                <RubyText text={t("talk.polite.name")} />
              </p>
            )}
            <p className="text-cocoa text-sm leading-[1.9] font-bold">
              <RubyText text={t("talk.polite.try")} />
            </p>
            <p className="text-cocoa text-sm leading-[1.9]">
              <RubyText text={t("talk.polite.ungraded")} />
            </p>
          </>
        )}
      </div>
    </div>
  );
}
