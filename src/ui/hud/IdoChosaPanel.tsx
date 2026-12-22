import { useRef, useState } from "react";
import { logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { idoLacksReason, idoWriteMiss } from "@/lib/ido";
import { useIdoPlan } from "@/lib/ido-plan";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

/**
 * 現地調査（ido-chosa）の「どうして そこを 選びましたか。」（5つから 1つ）を 1文で 書く（台本の panel "ido-chosa" mode why。docs/design/19_案件の構成.md §24-2）。
 * 正解の ない 入力。日本語が 4字より 少ない ときは 書き直して もらう。
 * 「から」「ので」が 無い ときは、1回だけ「〜からです」の 形を すすめる（2回目は 通す）。ヒントは 押した 時だけ 3段。書いた 文は 企画シートと 答えの 記録に 残す。
 */
export function IdoChosaPanel({ onDone }: { onDone: () => void }) {
  const plan = useIdoPlan((s) => s.plan);
  const save = useIdoPlan((s) => s.save);
  const [text, setText] = useState(plan.reason);
  const [miss, setMiss] = useState<UiKey | null>(null);
  const askedReason = useRef(false);
  const [ok, setOk] = useState<string | null>(null);
  const [hint, setHint] = useState(0);
  const names = plan.spots.map((s) => s.name).join(t("idoChosa.sep"));
  const send = () => {
    let bad: UiKey | null = idoWriteMiss(text) ? "idoChosa.whyMiss" : null;
    if (!bad && !askedReason.current && idoLacksReason(text)) {
      askedReason.current = true;
      bad = "idoChosa.whyReason";
    }
    setMiss(bad);
    logInput({
      kind: "write",
      itemId: "ido:chosa:reason",
      label: t("idoChosa.whyTitle"),
      answer: text,
    });
    if (bad) return;
    playSfx("ok");
    save({ ...useIdoPlan.getState().plan, reason: text.trim() });
    setOk(text.trim());
  };
  const hints: UiKey[] = ["idoChosa.hint1", "idoChosa.hint2", "idoChosa.hint3"];
  return (
    <div
      className="glass-rainbow pop text-ink flex w-full max-w-2xl flex-col gap-3 rounded-[30px] p-5"
      data-testid="chosa-why"
      data-state={ok ? "ok" : "write"}
    >
      <h3 className="text-2xl font-extrabold">
        <RubyText text={t("idoChosa.whyTitle")} />
      </h3>
      <p
        className="rounded-2xl bg-white/80 px-4 py-2 text-lg font-bold"
        data-testid="chosa-why-picked"
      >
        <RubyText text={t("idoChosa.whyPicked", { names })} />
      </p>
      <p className="text-cocoa text-lg font-bold">
        <RubyText text={t("idoChosa.whyHelp")} />
      </p>
      <p className="text-lg font-extrabold text-[#1f4f7a]">
        <RubyText text={t("idoChosa.whyForm")} />
      </p>
      {ok ? (
        <>
          <p
            className="rounded-2xl bg-white px-4 py-3 text-xl font-bold"
            data-testid="chosa-why-sent"
          >
            <RubyText text={ok} />
          </p>
          <p className="text-lg font-extrabold text-[#157a4e]" data-testid="chosa-why-ok">
            <RubyText text={t("idoChosa.whyOk")} />
          </p>
          <button
            type="button"
            className="btn btn-primary self-end px-8"
            onClick={onDone}
            data-testid="chosa-why-done"
          >
            <RubyText text={t("ido.next")} />
          </button>
        </>
      ) : (
        <>
          <input
            type="text"
            lang="ja"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setMiss(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing && text.trim()) send();
            }}
            className="text-ink min-h-14 rounded-2xl border-2 border-[#e6d4b3] bg-white px-4 text-xl font-bold outline-none focus:border-[#2f7d5b]"
            aria-label={t("idoChosa.whyTitle")}
            data-testid="chosa-why-input"
          />
          {miss && (
            <p className="text-lg font-extrabold text-[#b45a0c]" data-testid="chosa-why-miss">
              <RubyText text={t(miss)} />
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="btn btn-ghost min-h-10 px-4 text-base"
              disabled={hint >= hints.length}
              onClick={() => setHint((h) => Math.min(h + 1, hints.length))}
              data-testid="chosa-why-hint"
            >
              <RubyText text={t("ido.hint")} />
            </button>
            <button
              type="button"
              className="btn btn-primary ml-auto px-8"
              disabled={!text.trim()}
              onClick={send}
              data-testid="chosa-why-send"
            >
              <RubyText text={t("idoChosa.whySend")} />
            </button>
          </div>
          {hint > 0 && (
            <ol className="flex flex-col gap-1 text-lg font-bold" data-testid="chosa-why-hints">
              {hints.slice(0, hint).map((k) => (
                <li key={k}>
                  💡 <RubyText text={t(k)} />
                </li>
              ))}
            </ol>
          )}
        </>
      )}
    </div>
  );
}
