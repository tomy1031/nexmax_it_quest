/**
 * チームの テストの 表に、次からの ことを 1行 足す（台本の panel "incident" の mode「aoba-reserve:hyo-tasu」）。
 * 答えは 1つでは ない。いつ・何を 見るかが 書けて いれば よい。2回 足りない ときは、1つ目の 例で 進める。
 */
import { useState } from "react";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { GENIN, ruleOk } from "@/lib/yoyaku";
import { saveYoyaku } from "@/lib/yoyaku-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossText } from "@/ui/GlossText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { RubyText } from "@/ui/RubyText";
import { GeninFrame, GeninNext, Hitokoto } from "@/ui/yoyaku/GeninFrame";

export function HyoTasu({ onDone }: { onDone: () => void }) {
  const q = GENIN.tasu;
  const [text, setText] = useState("");
  const [added, setAdded] = useState<string | null>(null);
  const [misses, setMisses] = useState(0);
  const [miss, setMiss] = useState(false);
  const [rei, setRei] = useState(false);

  const add = (rule: string, ok: boolean) => {
    saveYoyaku({ rule });
    setAdded(rule);
    setMiss(false);
    if (ok) playSfx("ok");
  };
  const send = () => {
    const rule = text.trim();
    const ok = ruleOk(rule);
    logAnswer({
      kind: "write",
      itemId: "genin:tasu",
      label: q.lead,
      answer: rule,
      result: ok ? "ok" : "ng",
    });
    if (ok) return add(rule, true);
    playSfx("ng");
    setMiss(true);
    setMisses((n) => n + 1);
  };

  return (
    <GeninFrame
      testid="tasu"
      app={t("test.app")}
      step="incident.step.hyo-tasu"
      lead={q.lead}
      done={added !== null}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-x-hidden overflow-y-auto p-2 md:grid md:grid-cols-2 md:overflow-hidden">
        <section
          className="shrink-0 rounded-2xl border-2 border-[#c9d6e3] bg-white p-3 md:min-h-0 md:shrink md:overflow-y-auto"
          data-hint-target="tasu-hyo"
          data-testid="tasu-hyo"
        >
          <p className="text-lg leading-[2] font-extrabold text-[#1d3557]">
            📋 <RubyText text={q.table.title} />
          </p>
          <ul className="mt-1 flex flex-col">
            {q.table.rows.map((r, i) => (
              <li key={i} className="border-t border-[#d8dee4] py-1 text-lg leading-[2] font-bold">
                ☑ <GlossText text={r} />
              </li>
            ))}
            {added !== null && (
              <li
                className="border-t border-[#d8dee4] bg-[#e3f4ea] py-1 text-lg leading-[2] font-extrabold break-words"
                data-testid="tasu-added"
              >
                ☑ <RubyText text={added} />
              </li>
            )}
          </ul>
        </section>

        <section className="cream-box flex shrink-0 flex-col gap-2 rounded-2xl p-3 md:min-h-0 md:shrink md:overflow-y-auto">
          {added === null ? (
            <>
              <label className="flex flex-col gap-1">
                <span className="text-base leading-[2] font-extrabold">
                  ✏️ <RubyText text={t("tasu.write")} />
                </span>
                <input
                  type="text"
                  value={text}
                  maxLength={q.max}
                  onChange={(e) => {
                    setText(e.target.value);
                    setMiss(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing && text.trim()) send();
                  }}
                  className="min-h-11 w-full min-w-0 rounded-xl border-2 border-[#d9c49d] bg-white px-3 py-1 text-lg font-bold focus:border-[#1f9b6c] focus:outline-none"
                  data-testid="tasu-input"
                />
                <span className="text-cocoa text-sm leading-[2] font-bold">
                  <RubyText text={t("mail.frame")} />
                  {"："}
                  <RubyText text={q.frame} />
                </span>
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-sub min-h-12"
                  onClick={() => setRei(true)}
                  data-testid="tasu-rei"
                >
                  <BtnIcon name="eyes" />
                  <RubyText text={t("tasu.rei")} />
                </button>
                <button
                  type="button"
                  className="btn btn-primary min-h-12 flex-1"
                  disabled={!text.trim()}
                  onClick={send}
                  data-testid="tasu-send"
                >
                  <BtnIcon name="plus" />
                  <RubyText text={t("tasu.send")} />
                </button>
              </div>
              {rei && (
                <ul
                  className="rounded-xl bg-white px-3 py-1 text-lg leading-[2] font-bold"
                  data-testid="tasu-rei-list"
                >
                  {q.rei.map((r) => (
                    <li key={r}>
                      <GlossText text={r} />
                    </li>
                  ))}
                </ul>
              )}
              {miss && (
                <p
                  className="rounded-xl bg-[#a3352c] px-3 py-1 text-lg leading-[2] font-extrabold text-white [&_rt]:text-white"
                  role="status"
                  data-testid="tasu-fix"
                >
                  <GlossText text={q.fix} />
                </p>
              )}
              {misses >= 2 && (
                <button
                  type="button"
                  className="btn btn-sub min-h-12"
                  onClick={() => add(q.rei[0]!, false)}
                  data-testid="tasu-skip"
                >
                  <RubyText text={t("tasu.skip")} />
                  <BtnIcon name="next" end />
                </button>
              )}
              <HintLadder ladder={q.ladder} />
            </>
          ) : (
            <>
              {q.ok.map((s, i) => (
                <Hitokoto key={i} say={s} testid={`tasu-ok-${i}`} />
              ))}
              <div className="mt-auto flex justify-end">
                <GeninNext onClick={onDone} testid="tasu-next" />
              </div>
            </>
          )}
        </section>
      </div>
    </GeninFrame>
  );
}
