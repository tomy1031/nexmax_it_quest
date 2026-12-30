import bugJson from "@content/bug-tasks.json";
import { useRef, useState } from "react";
import type { BugTasksFile } from "@/content/schema";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { judgeFixCheck } from "@/lib/fix-check";
import { t } from "@/lib/t";
import { TALK_STUCK_AFTER } from "@/lib/talk-feedback";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { testerSiteHtml } from "@/ui/hud/tester-site";
import { EmojiPic } from "@/ui/EmojiPic";

const DATA = bugJson as BugTasksFile;

/**
 * 直した 画面を 自分で 1回 さわって 確かめる（panel fix-check。docs/design/09_チケットと朝礼.md §2-2）。
 * 左に 直した あとの テスト画面、右に する ことと、見た 合計を 書く 欄。
 * 判定は いま 画面に 出て いる 合計と くらべる（どの 商品でも よい）。3回 ちがったら 見本と「つぎへ」。
 */
export function FixCheckPanel({ onDone }: { onDone: () => void }) {
  const f = DATA.fixCheck;
  const task = DATA.tasks.find((x) => x.id === f.task)!;
  const frame = useRef<HTMLIFrameElement>(null);
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "ok" | "miss" | "not-yet">("idle");
  const [misses, setMisses] = useState(0);
  const stuck = state !== "ok" && misses >= TALK_STUCK_AFTER;

  const check = () => {
    const doc = frame.current?.contentDocument;
    const counts = [...(doc?.querySelectorAll(".qty span") ?? [])].map((x) =>
      Number(x.textContent),
    );
    const next = judgeFixCheck(
      text,
      Math.max(0, ...counts),
      doc?.getElementById("total")?.textContent ?? "",
    );
    logAnswer({
      kind: "write",
      itemId: `fix-check:${f.task}`,
      label: f.steps[f.steps.length - 1]!,
      answer: text,
      result: next === "ok" ? "ok" : "ng",
    });
    playSfx(next === "ok" ? "ok" : "click");
    setState(next);
    if (next !== "ok") setMisses((n) => n + 1);
  };

  return (
    <div
      className="pop text-ink laptop flex h-full max-h-[900px] w-full max-w-6xl flex-col overflow-hidden"
      data-testid="fix-check"
      data-state={state}
    >
      <header className="bg-[#1f7a86] px-4 py-2 text-xl leading-[2] font-extrabold text-white">
        <EmojiPic ch="🔍" /> <RubyText text={f.title} />
      </header>
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-y-auto p-3 lg:grid-cols-[1.9fr_1fr]">
        <iframe
          ref={frame}
          srcDoc={testerSiteHtml(task.site, true)}
          title={task.screen}
          className="paper-card h-full min-h-[320px] w-full rounded-xl"
          data-testid="fix-iframe"
        />
        <section className="flex min-w-0 flex-col gap-3">
          <ol className="flex flex-col gap-2">
            {f.steps.map((s, i) => (
              <li
                key={s}
                className="cream-box flex items-start gap-2 rounded-[1.4rem] px-3 py-1.5 text-lg leading-[1.9] font-bold"
              >
                <span className="mt-1.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#1f7a86] text-base leading-none font-extrabold text-white">
                  {i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <GlossText text={s} />
                </span>
              </li>
            ))}
          </ol>
          <label className="flex flex-col gap-1">
            <span className="text-lg leading-[1.9] font-extrabold">
              <EmojiPic ch="✏️" /> <RubyText text={f.frame} />
            </span>
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.nativeEvent.isComposing &&
                  text.trim() &&
                  state !== "ok"
                )
                  check();
              }}
              maxLength={40}
              disabled={state === "ok"}
              aria-label={t("fix.totalLabel")}
              className="input text-xl"
              data-testid="fix-input"
            />
          </label>
          {state !== "idle" && (
            <p
              className={`text-lg leading-relaxed ${state === "ok" ? "say-ok" : "say-ng"}`}
              role="status"
              data-testid="fix-verdict"
            >
              <RubyText text={state === "ok" ? f.ok : state === "miss" ? f.miss : f.notYet} />
            </p>
          )}
          {stuck && (
            <p
              className="cream-box rounded-[1.4rem] px-3 py-2 text-lg leading-[1.9] font-bold"
              data-testid="fix-model"
            >
              <RubyText text={f.model} />
            </p>
          )}
          <div className="mt-auto flex flex-wrap justify-end gap-2">
            {state !== "ok" && (
              <button
                type="button"
                className="btn btn-primary min-h-12 px-7 text-lg disabled:opacity-50"
                disabled={!text.trim()}
                onClick={check}
                data-testid="fix-send"
              >
                <BtnIcon name="check" />
                <RubyText text={t("fix.check")} />
              </button>
            )}
            {(state === "ok" || stuck) && (
              <button
                type="button"
                className={`btn ${state === "ok" ? "btn-primary" : "btn-sub"} min-h-12 px-7 text-lg`}
                onClick={onDone}
                data-testid="fix-next"
              >
                <RubyText text={t("fix.next")} />
                <BtnIcon name="next" end />
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
