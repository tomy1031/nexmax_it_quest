import { useState } from "react";
import type { MarineRule } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import { judgeMarineWrite, MARINE_STUCK_AFTER, useMarine } from "@/lib/marine";
import { logMarine } from "@/lib/marine-log";
import { t, type UiKey } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { EmojiPic } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";

/** 作業の 画面（MarinePanel・MarineMihon・MarinePoker）の 共通の 部品（docs/design/19_案件の構成.md §19・§20）。 */

export interface MarineV {
  ok: boolean;
  text: string;
}

export function MarineLead({ text, done }: { text: string; done?: boolean }) {
  return (
    <p
      className={`lead-band px-5 pt-1.5 text-xl leading-[2] font-extrabold ${done ? "is-done" : ""}`}
      role="status"
      data-testid="marine-lead"
    >
      <EmojiPic ch={done ? "🎉" : "👉"} /> <RubyText text={text} />
    </p>
  );
}

export function MarineVerdict({ ok, text }: MarineV) {
  return (
    <p
      className={`text-lg leading-[1.9] ${ok ? "say-ok" : "say-ng"}`}
      role="status"
      data-testid="marine-verdict"
      data-ok={String(ok)}
    >
      {ok ? "○ " : "✕ "}
      <RubyText text={text} />
    </p>
  );
}

export function MarineBtn({
  onClick,
  testId,
  label,
  sub,
  disabled,
}: {
  onClick: () => void;
  testId: string;
  label: UiKey;
  sub?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className={`btn ${sub ? "btn-sub" : "btn-primary"} min-h-13 px-7 pt-3 pb-2 text-xl leading-snug`}
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
    >
      {label === "marine.pokerReason" && <BtnIcon name="chat" />}
      <RubyText text={t(label)} />
    </button>
  );
}

/** 3回 うまく いかない 時の 見本（同じ 文を 見て、先へ 進める）。 */
export function MarineModel({ text }: { text: string }) {
  return (
    <div
      className="rounded-[var(--r-box)] bg-[#fff0bd] px-4 pt-1.5 pb-1 text-lg leading-[2.1] font-bold"
      data-testid="marine-model"
    >
      <span className="tag tag-amber mr-2 text-base">
        <RubyText text={t("marine.model")} />
      </span>
      <RubyText text={text} />
    </div>
  );
}

export function MarineAsk({ text }: { text: string }) {
  return (
    <p
      className="ask-box rounded-[var(--r-box)] px-4 pt-2 pb-1 text-xl leading-[2] font-black"
      data-testid="marine-ask"
    >
      <RubyText text={text} />
    </p>
  );
}

/** いちばん 下の ボタンの 段（中身が 長くても、いつも 見える 所に 残る）。 */
export const MarineFoot = ({ children }: { children: React.ReactNode }) => (
  <div className="sticky bottom-0 z-10 -mx-4 mt-auto -mb-4 flex flex-wrap items-end justify-end gap-3 bg-[linear-gradient(transparent,var(--paper)_0.9rem)] px-4 pt-3 pb-3.5 [&>[data-testid=hint-ladder]]:mr-auto">
    {children}
  </div>
);

/** 1文を 書く 欄（3回 うまく いかない 時は、見本と「つぎへ」）。 */
export function WriteBox({
  id,
  ask,
  frame,
  hints,
  rule,
  ok,
  model,
  onPass,
  children,
}: {
  /** 答えの 記録の id（「<work>:<step>」）。 */
  id: string;
  ask: string;
  frame?: string;
  hints?: string[];
  rule: MarineRule;
  ok: string;
  model: string;
  /** 書けた（または 見本を 見て 進む）。 */
  onPass: (text: string) => void;
  children?: React.ReactNode;
}) {
  const [text, setText] = useState("");
  const [v, setV] = useState<MarineV | null>(null);
  const [fails, setFails] = useState(0);
  const check = () => {
    const r = judgeMarineWrite(rule, text);
    logMarine("write", id, ask, text, r.ok);
    setV({ ok: r.ok, text: r.ok ? ok : r.fix });
    playSfx(r.ok ? "ok" : "ng");
    if (r.ok) useMarine.getState().setText(id, text.trim());
    else setFails((n) => n + 1);
  };
  const stuck = !v?.ok && fails >= MARINE_STUCK_AFTER;
  return (
    <>
      <MarineAsk text={ask} />
      {frame && (
        <p className="px-1 text-lg leading-[2] font-extrabold">
          <RubyText text={`${t("youken.frame")} ${frame}`} />
        </p>
      )}
      {hints && (
        <p className="flex flex-wrap items-center gap-1.5 text-base leading-[2] font-bold">
          <RubyText text={t("marine.hints")} />
          {hints.map((h) => (
            <span
              key={h}
              className="rounded-full bg-[#fff0bd] px-3 pt-2.5 pb-1 leading-tight font-extrabold"
            >
              <RubyText text={h} />
            </span>
          ))}
        </p>
      )}
      <textarea
        className="paper-lined min-h-28 rounded-[0.6rem_0.6rem_1.4rem_0.6rem] border-4 border-white bg-local px-4 pt-1 text-xl leading-9 font-bold shadow-[var(--lift-s)] outline-none focus:border-[#ffcf4a]"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (v && !v.ok) setV(null);
        }}
        disabled={v?.ok}
        maxLength={100}
        aria-label={ask}
        data-testid="marine-input"
      />
      {v && <MarineVerdict {...v} />}
      {stuck && <MarineModel text={model} />}
      <MarineFoot>
        {!v?.ok && children}
        {v?.ok ? (
          <MarineBtn onClick={() => onPass(text.trim())} testId="marine-next" label="hud.next" />
        ) : (
          <>
            <MarineBtn
              onClick={check}
              testId="marine-check"
              label="youken.check"
              disabled={!text.trim()}
            />
            {stuck && (
              <MarineBtn onClick={() => onPass("")} testId="marine-rescue" label="hud.next" sub />
            )}
          </>
        )}
      </MarineFoot>
    </>
  );
}
