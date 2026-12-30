import { useState } from "react";
import type { MyPull } from "@/content/schema";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { fileOf, judgeConstFix, type CodeVerdict } from "@/lib/code-fix";
import { t } from "@/lib/t";
import { TALK_STUCK_AFTER } from "@/lib/talk-feedback";
import { BtnIcon } from "@/ui/BtnIcon";
import { StuckModel } from "@/ui/hud/StuckModel";
import { RubyText } from "@/ui/RubyText";
import { EmojiPic } from "@/ui/EmojiPic";

/**
 * コードを 自分で 打って 直す 所（プルリクエストの「直す」の 場面。docs/design/09_チケットと朝礼.md §10-6）。
 * ファイルの 全部が 入った 箱で、1〜3行 だけ 直す。コードは 動かさず、部品に 分けて くらべる（src/lib/code-fix.ts）。
 * 3回 だめなら 見本を 出して、見本の コードで 進める。
 */
export function CodeFix({ pull, onPush }: { pull: MyPull; onPush: (source: string) => void }) {
  const original = fileOf(pull.before);
  const [code, setCode] = useState(original);
  const [miss, setMiss] = useState<CodeVerdict | null>(null);
  const [fails, setFails] = useState(0);
  const [tips, setTips] = useState(0);
  const rows = code.split("\n");

  const push = () => {
    const verdict = judgeConstFix(code, original, pull.fix.value);
    logAnswer({
      kind: "write",
      itemId: `mypull:${pull.id}:fix-code`,
      label: pull.fix.ask,
      answer: code,
      result: verdict.ok ? "ok" : "ng",
    });
    if (verdict.ok) {
      playSfx("ok");
      onPush(code);
      return;
    }
    playSfx("ng");
    setMiss(verdict);
    setFails((n) => n + 1);
  };
  const missText = miss?.miss
    ? (pull.fix.misses[miss.miss] ?? pull.fix.misses.other).replace(
        "%line%",
        String(miss.line ?? 1),
      )
    : "";

  return (
    <section
      className="paper-card flex flex-col self-start overflow-hidden lg:max-h-full lg:w-full"
      data-testid="mypr-code"
    >
      <p className="shrink-0 bg-[#fff8e6] px-3 text-lg leading-[2.1] font-extrabold">
        <EmojiPic ch="✏️" /> <code className="mr-2 font-mono">{pull.file}</code>
        <RubyText text={pull.fix.ask} />
      </p>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto py-2 [&>*]:shrink-0">
        {miss && (
          <p
            className="say-ng mx-2 text-lg leading-relaxed"
            role="status"
            data-testid="mypr-fix-miss"
            data-miss={miss.miss}
          >
            <RubyText text={`${t("mypr.code.ng")} ${missText}`} />
          </p>
        )}
        {fails >= TALK_STUCK_AFTER && (
          <div className="px-2">
            <StuckModel
              code
              lines={pull.fix.model}
              onSkip={() => {
                playSfx("click");
                onPush(fileOf(pull.after));
              }}
              testid="mypr-code"
            />
          </div>
        )}
        {pull.fix.tips.slice(0, tips).map((x, i) => (
          <p
            key={i}
            className="sticky-note mx-3 px-4 text-lg leading-[2.1] font-bold"
            data-testid={`mypr-code-tip-${i}`}
          >
            <EmojiPic ch="💡" /> <RubyText text={x} />
          </p>
        ))}
        <div className="mx-3 flex shrink-0 overflow-hidden rounded-[1.2rem] bg-[#1b2a31] font-mono text-base leading-6 font-bold text-white focus-within:outline-3 focus-within:outline-[#1d7a86]">
          <div
            aria-hidden
            className="w-14 shrink-0 overflow-hidden bg-[#24363e] py-2 pr-2 text-right select-none"
          >
            {rows.map((row, i) => (
              <span
                key={i}
                className={`block ${miss?.line === i + 1 ? "bg-[#a3352c]" : ""}`}
                data-testid={`mypr-code-no-${i + 1}`}
              >
                {row.includes(pull.fix.mark) && <EmojiPic ch="💬" />}
                {i + 1}
              </span>
            ))}
          </div>
          <textarea
            value={code}
            onChange={(e) => setCode(e.target.value)}
            rows={rows.length + 1}
            wrap="off"
            maxLength={1200}
            lang="en"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            aria-label={t("mypr.code.label")}
            className="min-w-0 flex-1 resize-none overflow-x-auto overflow-y-hidden bg-transparent px-2 py-2 whitespace-pre text-white caret-white outline-none"
            data-testid="mypr-code-input"
          />
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 bg-[#fdf6e6] px-3 pt-2.5 pb-3.5">
        {tips < pull.fix.tips.length && (
          <button
            type="button"
            className="btn btn-sub px-4"
            onClick={() => setTips((n) => n + 1)}
            data-testid="mypr-code-tip"
          >
            <BtnIcon name="hint" />
            <RubyText text={t("shitsumon.tip")} />
          </button>
        )}
        <button
          type="button"
          className="btn btn-sub px-4"
          disabled={code === original}
          onClick={() => {
            setCode(original);
            setMiss(null);
          }}
          data-testid="mypr-code-reset"
        >
          ↩ <RubyText text={t("mypr.code.reset")} />
        </button>
        <button
          type="button"
          className="btn btn-primary ml-auto min-h-14 px-5 text-lg"
          onClick={push}
          data-testid="mypr-code-push"
        >
          <RubyText text={t("mypr.code.push")} />
        </button>
      </div>
    </section>
  );
}
