import { useEffect, useRef, useState } from "react";
import { checkClickedMailPractice } from "@/lib/security-click-practice";
import { t } from "@/lib/t";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";

/** 入力を保存したり、採点や通信に使ったりしない、任意の別練習。 */
export function SecurityClickedPractice() {
  const [draft, setDraft] = useState({ what: "", when: "" });
  const [checked, setChecked] = useState<ReturnType<typeof checkClickedMailPractice> | null>(null);
  const [handedOver, setHandedOver] = useState(false);
  const intro = useRef<HTMLHeadingElement>(null);
  const reply = useRef<HTMLParagraphElement>(null);
  const confirmed = checked?.what === true && checked.when;
  useEffect(() => intro.current?.focus(), []);
  useEffect(() => {
    if (confirmed) reply.current?.focus();
  }, [confirmed]);

  return (
    <div className="grid min-w-0 gap-3 p-3 sm:p-5" data-testid="sec-clicked-practice">
      <h2 ref={intro} tabIndex={-1} className="text-lg leading-loose font-extrabold text-[#1d3557]">
        <RubyText text={t("sec.clicked.case")} />
      </h2>
      <div className="rounded-xl border-2 border-[#c9d6e3] bg-[#f6f8fa] p-3 leading-loose font-bold">
        <p>
          <RubyText text={t("sec.clicked.caseTime")} />
        </p>
        <p>
          <GlossText text={t("sec.clicked.caseAction")} />
        </p>
        <p>
          <GlossText text={t("sec.clicked.caseUnknown")} />
        </p>
      </div>
      <p className="text-sm leading-loose font-bold">
        <RubyText text={t("sec.clicked.local")} />
      </p>
      <form
        className="grid gap-3"
        onKeyDown={(event) => {
          if (event.key === "Enter" && event.nativeEvent.isComposing) event.preventDefault();
        }}
        onSubmit={(event) => {
          event.preventDefault();
          if (!confirmed) setChecked(checkClickedMailPractice(draft.what, draft.when));
        }}
      >
        {(["what", "when"] as const).map((field) => {
          const id = "sec-clicked-" + field;
          const retry = checked?.[field] === false;
          return (
            <div key={field}>
              <label htmlFor={id} className="block text-base leading-loose font-extrabold">
                <GlossText text={t(field === "what" ? "sec.clicked.what" : "sec.clicked.when")} />
              </label>
              <input
                id={id}
                data-testid={id}
                className="w-full rounded-lg border-2 border-[#9cb4ce] bg-white p-2 text-base"
                type="text"
                lang="ja"
                autoComplete="off"
                maxLength={field === "what" ? 140 : 50}
                value={draft[field]}
                onChange={(event) => setDraft((p) => ({ ...p, [field]: event.target.value }))}
                readOnly={confirmed}
                aria-invalid={retry}
                aria-describedby={retry ? id + "-hint" : undefined}
              />
              {retry && (
                <p id={id + "-hint"} className="text-sm leading-loose font-bold text-[#8b3529]">
                  <GlossText
                    text={t(field === "what" ? "sec.clicked.whatHint" : "sec.clicked.whenHint")}
                  />
                </p>
              )}
            </div>
          );
        })}
        {!confirmed && (
          <button
            type="submit"
            className="btn btn-primary justify-self-start"
            disabled={!draft.what.trim() && !draft.when.trim()}
            data-testid="sec-clicked-check"
          >
            <RubyText text={t("sec.clicked.check")} />
          </button>
        )}
      </form>
      {checked && !confirmed && (
        <p
          role="status"
          className="text-base leading-loose font-bold"
          data-testid="sec-clicked-review"
        >
          <GlossText text={t("sec.clicked.review")} />
        </p>
      )}
      {confirmed && (
        <div className="grid gap-2 rounded-xl border-2 border-[#a6ccba] bg-[#eef9f2] p-3 leading-loose font-bold">
          <p ref={reply} tabIndex={-1} data-testid="sec-clicked-reply">
            <RubyText text={t("speaker.hendy") + "："} />
            <GlossText text={t("sec.clicked.reply")} />
          </p>
          <p>
            <GlossText text={t("sec.clicked.direction")} />
          </p>
          <p>
            <GlossText text={t("sec.clicked.unknown")} />
          </p>
          {handedOver ? (
            <p role="status" data-testid="sec-clicked-done">
              <GlossText text={t("sec.clicked.done")} />
            </p>
          ) : (
            <button
              type="button"
              className="btn btn-sub justify-self-start"
              onClick={() => setHandedOver(true)}
              data-testid="sec-clicked-handoff"
            >
              <RubyText text={t("sec.clicked.handoff")} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
