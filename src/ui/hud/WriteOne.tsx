import { useState } from "react";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { TALK_STUCK_AFTER } from "@/lib/talk-feedback";
import { StuckModel } from "@/ui/hud/StuckModel";
import { RubyText } from "@/ui/RubyText";

/**
 * 1文を 自分で 書く わく（社内コンペ・リリースの あと。docs/design/19_案件の構成.md §26・§27）。
 * - 判定は 呼ぶ 側（judge が 足りない 物の 文を 返す。null なら 合格）。結果と 次に する ことを 1つ 書く。
 * - ヒントは 押した 時だけ 3段。3回 うまく いかなかったら 見本と「つぎへ 進む」を 出す（行き止まりに しない）。
 */
export function WriteOne({
  itemId,
  title,
  form,
  hints,
  judge,
  model,
  initial = "",
  onOk,
  testid,
}: {
  itemId: string;
  title: string;
  /** 書き方の 型。 */
  form: string;
  hints: readonly string[];
  judge: (text: string) => string | null;
  model: string;
  initial?: string;
  /** 合格した 文（とばした ときは 見本の 文と skipped）。 */
  onOk: (text: string, skipped: boolean) => void;
  testid: string;
}) {
  const [text, setText] = useState(initial);
  const [miss, setMiss] = useState<string | null>(null);
  const [fails, setFails] = useState(0);
  const [hint, setHint] = useState(0);
  const check = () => {
    if (!text.trim()) return;
    const bad = judge(text);
    logAnswer({ kind: "write", itemId, label: title, answer: text, result: bad ? "ng" : "ok" });
    if (!bad) {
      playSfx("ok");
      onOk(text.trim(), false);
      return;
    }
    playSfx("ng");
    setMiss(bad);
    setFails((n) => n + 1);
  };
  return (
    <div className="flex flex-col gap-3" data-testid={testid}>
      <h3 className="text-2xl font-extrabold">
        <RubyText text={title} />
      </h3>
      <p className="rounded-2xl bg-white/80 px-4 pt-3 pb-1.5 text-lg font-extrabold text-[#1f4f7a]">
        <RubyText text={form} />
      </p>
      <input
        type="text"
        lang="ja"
        value={text}
        maxLength={60}
        onChange={(e) => {
          setText(e.target.value);
          setMiss(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) check();
        }}
        className="text-ink min-h-14 rounded-2xl border-2 border-[#e6d4b3] bg-white px-4 text-xl font-bold outline-none focus:border-[#2f7d5b]"
        aria-label={title}
        data-testid={`${testid}-input`}
      />
      {miss && (
        <p
          role="status"
          className="text-lg font-extrabold text-[#b45a0c]"
          data-testid={`${testid}-miss`}
        >
          <RubyText text={miss} />
        </p>
      )}
      {fails >= TALK_STUCK_AFTER && (
        <StuckModel lines={[model]} onSkip={() => onOk(model, true)} testid={testid} />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn btn-ghost min-h-10 px-4 text-base"
          disabled={hint >= hints.length}
          onClick={() => setHint((h) => Math.min(h + 1, hints.length))}
          data-testid={`${testid}-hint`}
        >
          <RubyText text={t("ido.hint")} />
        </button>
        <button
          type="button"
          className="btn btn-primary ml-auto px-8"
          disabled={!text.trim()}
          onClick={check}
          data-testid={`${testid}-check`}
        >
          <RubyText text={t("write1.check")} />
        </button>
      </div>
      {hint > 0 && (
        <ol className="flex flex-col gap-1 text-lg font-bold" data-testid={`${testid}-hints`}>
          {hints.slice(0, hint).map((h) => (
            <li key={h}>
              💡 <RubyText text={h} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
