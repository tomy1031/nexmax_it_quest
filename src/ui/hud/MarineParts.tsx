import { useState } from "react";
import type { MarineRule } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import { judgeMarineWrite, MARINE_STUCK_AFTER, useMarine } from "@/lib/marine";
import { logMarine } from "@/lib/marine-log";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

/** 作業の 画面（MarinePanel・MarineMihon・MarinePoker）の 共通の 部品（docs/design/19_案件の構成.md §19・§20）。 */

export interface MarineV {
  ok: boolean;
  text: string;
}

export function MarineLead({ text, done }: { text: string; done?: boolean }) {
  return (
    <p
      className={`px-4 pt-1.5 text-lg leading-[2] font-extrabold text-white ${done ? "bg-[#1f7a55]" : "bg-[#8f6626]"}`}
      role="status"
      data-testid="marine-lead"
    >
      {done ? "🎉" : "👉"} <RubyText text={text} />
    </p>
  );
}

export function MarineVerdict({ ok, text }: MarineV) {
  return (
    <p
      className={`rounded-xl px-3 pt-1.5 pb-0.5 text-lg leading-[2] font-extrabold text-white ${ok ? "bg-[#1f7a55]" : "bg-[#a3352c]"}`}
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
      className={`btn ${sub ? "btn-sub" : "btn-primary"} min-h-12 px-6 text-lg`}
      onClick={onClick}
      disabled={disabled}
      data-testid={testId}
    >
      <RubyText text={t(label)} />
    </button>
  );
}

/** 3回 うまく いかない 時の 見本（同じ 文を 見て、先へ 進める）。 */
export function MarineModel({ text }: { text: string }) {
  return (
    <div
      className="rounded-xl border-2 border-[#e08a1e] bg-[#fff3dc] px-3 py-1 text-lg leading-[2.1] font-bold"
      data-testid="marine-model"
    >
      <span className="mr-2 rounded-md bg-[#8f6626] px-2 pt-0.5 text-base font-extrabold text-white">
        <RubyText text={t("marine.model")} />
      </span>
      <RubyText text={text} />
    </div>
  );
}

export function MarineAsk({ text }: { text: string }) {
  return (
    <p
      className="rounded-2xl bg-[#8f6626] px-3 pt-2 pb-1 text-xl leading-[2] font-extrabold text-white"
      data-testid="marine-ask"
    >
      <RubyText text={text} />
    </p>
  );
}

export const MarineFoot = ({ children }: { children: React.ReactNode }) => (
  <div className="mt-auto flex flex-row-reverse flex-wrap items-start justify-end gap-2 pt-1">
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
        <p className="rounded-xl bg-white px-3 pt-2 text-lg leading-[2] font-extrabold">
          <RubyText text={`${t("youken.frame")} ${frame}`} />
        </p>
      )}
      {hints && (
        <p className="flex flex-wrap items-center gap-1.5 text-base leading-[2] font-bold">
          <RubyText text={t("marine.hints")} />
          {hints.map((h) => (
            <span
              key={h}
              className="rounded-full border-2 border-[#d9c49a] bg-white px-2.5 pt-2.5 pb-1 leading-tight"
            >
              <RubyText text={h} />
            </span>
          ))}
        </p>
      )}
      <textarea
        className="min-h-20 rounded-xl border-2 border-[#c9d6e3] bg-white p-2 text-lg font-bold"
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
