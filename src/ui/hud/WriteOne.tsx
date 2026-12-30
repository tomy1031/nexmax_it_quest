import { useState } from "react";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { TALK_STUCK_AFTER } from "@/lib/talk-feedback";
import { BtnIcon } from "@/ui/BtnIcon";
import { StuckModel } from "@/ui/hud/StuckModel";
import { RubyText } from "@/ui/RubyText";
import { EmojiPic } from "@/ui/EmojiPic";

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
      <h3 className="text-2xl leading-relaxed font-black">
        <RubyText text={title} />
      </h3>
      <p className="sticky-note px-5 pt-4 pb-2 text-xl font-extrabold">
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
        className="input min-h-14 text-xl"
        aria-label={title}
        data-testid={`${testid}-input`}
      />
      {miss && (
        <p
          role="status"
          className="rounded-2xl bg-[#ffeeb8] px-4 pt-3 pb-1.5 text-lg leading-snug font-extrabold text-[#7a3f10]"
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
          className="btn btn-sub px-5"
          disabled={hint >= hints.length}
          onClick={() => setHint((h) => Math.min(h + 1, hints.length))}
          data-testid={`${testid}-hint`}
        >
          <BtnIcon name="hint" />
          <RubyText text={t("ido.hint")} />
        </button>
        <button
          type="button"
          className="btn btn-primary ml-auto min-h-14 px-9 text-xl"
          disabled={!text.trim()}
          onClick={check}
          data-testid={`${testid}-check`}
        >
          <BtnIcon name="check" />
          <RubyText text={t("write1.check")} />
        </button>
      </div>
      {hint > 0 && (
        <ol className="flex flex-col gap-1 text-lg font-bold" data-testid={`${testid}-hints`}>
          {hints.slice(0, hint).map((h) => (
            <li key={h}>
              <EmojiPic ch="💡" /> <RubyText text={h} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
