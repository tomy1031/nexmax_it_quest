import { useState } from "react";
import type { MyPull } from "@/content/schema";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { fileOf, judgeConstFix, type CodeVerdict } from "@/lib/code-fix";
import { t } from "@/lib/t";
import { TALK_STUCK_AFTER } from "@/lib/talk-feedback";
import { StuckModel } from "@/ui/hud/StuckModel";
import { RubyText } from "@/ui/RubyText";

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
      className="flex flex-col self-start overflow-hidden rounded-xl border-2 border-[#8f6626] lg:max-h-full lg:w-full"
      data-testid="mypr-code"
    >
      <p className="shrink-0 border-b border-[#d0d7de] bg-[#fff8e6] px-3 text-lg leading-[2.1] font-extrabold">
        ✏️ <code className="mr-2 font-mono">{pull.file}</code>
        <RubyText text={pull.fix.ask} />
      </p>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto py-2 [&>*]:shrink-0">
        {miss && (
          <p
            className="mx-2 rounded-xl bg-[#a3352c] px-3 py-1.5 text-lg leading-[2] font-extrabold text-white"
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
            className="mx-2 rounded-lg bg-[#fff8e6] px-3 text-base leading-[2.1] font-bold"
            data-testid={`mypr-code-tip-${i}`}
          >
            💡 <RubyText text={x} />
          </p>
        ))}
        <div className="mx-2 flex shrink-0 overflow-hidden rounded-lg border border-[#30363d] bg-[#0d1117] font-mono text-base leading-6 font-bold text-white focus-within:outline-3 focus-within:outline-[#0969da]">
          <div
            aria-hidden
            className="w-14 shrink-0 overflow-hidden bg-[#161b22] py-2 pr-2 text-right select-none"
          >
            {rows.map((row, i) => (
              <span
                key={i}
                className={`block ${miss?.line === i + 1 ? "bg-[#a3352c]" : ""}`}
                data-testid={`mypr-code-no-${i + 1}`}
              >
                {row.includes(pull.fix.mark) && "💬"}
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
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-[#d0d7de] bg-[#f6f8fa] p-2">
        {tips < pull.fix.tips.length && (
          <button
            type="button"
            className="min-h-11 rounded-xl bg-[#8f6626] px-4 text-base font-extrabold text-white hover:bg-[#735019]"
            onClick={() => setTips((n) => n + 1)}
            data-testid="mypr-code-tip"
          >
            💡 <RubyText text={t("shitsumon.tip")} />
          </button>
        )}
        <button
          type="button"
          className="min-h-11 rounded-xl bg-[#57606a] px-4 text-base font-extrabold text-white hover:bg-[#424a53] disabled:opacity-60"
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
          className="ml-auto min-h-11 rounded-xl bg-[#1f883d] px-5 text-base font-extrabold text-white hover:bg-[#1a7f37]"
          onClick={push}
          data-testid="mypr-code-push"
        >
          <RubyText text={t("mypr.code.push")} />
        </button>
      </div>
    </section>
  );
}
