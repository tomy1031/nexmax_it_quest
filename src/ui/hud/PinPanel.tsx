import { useCallback, useEffect, useState } from "react";
import { playSfx } from "@/lib/audio";
import { pinProblem } from "@/lib/ginko-form";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "del", "0", "enter"] as const;

/**
 * 銀行の 窓口の 小さい 機械で 暗証番号を 決める（台本の panel "pin"。docs/design/08_ランチと飲み会.md §5-3）。
 * 4けたを 自分で 決めて、もう 一度 同じ 番号を 入れる（選択式に しない）。番号は ● で 出す（人に 見せない）。
 * 分かりやすい 番号（同じ 数字だけ・続いた 数字）は ✕ で、直す こと 1つを 出す。番号は 保存しない。
 */
export function PinPanel({ onDone }: { onDone: () => void }) {
  const [first, setFirst] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<UiKey | null>(null);
  const [done, setDone] = useState(false);

  const press = useCallback(
    (k: (typeof KEYS)[number]) => {
      if (done) return;
      if (k === "del") {
        setCode((c) => c.slice(0, -1));
        return;
      }
      if (k !== "enter") {
        setMsg(null);
        setCode((c) => (c.length < 4 ? c + k : c));
        return;
      }
      if (code.length < 4) return;
      if (first === null) {
        const p = pinProblem(code);
        if (p) {
          setMsg(p === "same" ? "pin.e.same" : "pin.e.seq");
          setCode("");
          playSfx("ng");
          return;
        }
        setFirst(code);
        setCode("");
        playSfx("pi");
        return;
      }
      if (code !== first) {
        setMsg("pin.e.diff");
        setFirst(null);
        setCode("");
        playSfx("ng");
        return;
      }
      setDone(true);
      setCode("");
      setFirst(null);
      playSfx("ok");
    },
    [code, first, done],
  );

  // キーボードの 数字でも 入れられる
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) press(e.key as (typeof KEYS)[number]);
      else if (e.key === "Backspace") press("del");
      else if (e.key === "Enter") press("enter");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press]);

  return (
    <div
      className="glass-light pop text-ink flex w-full max-w-md flex-col overflow-hidden rounded-[28px]"
      data-testid="pin"
      data-step={done ? "done" : first === null ? "1" : "2"}
    >
      <header className="bg-teal-btn border-teal-deep flex items-center gap-3 border-b-2 px-5 py-3 text-white">
        <span aria-hidden className="text-2xl">
          🔢
        </span>
        <span className="text-xl font-extrabold">
          <RubyText text={t("pin.title")} />
        </span>
      </header>
      <p className="bg-teal-soft text-teal-deep border-line border-b px-5 py-2 text-base leading-[1.9] font-extrabold">
        <RubyText text={t("pin.help")} />
      </p>

      <div className="flex flex-col items-center gap-3 px-5 pt-4 pb-5">
        {!done && (
          <p className="flex items-center gap-2 text-lg font-extrabold" data-testid="pin-step">
            <span className="pill pill-teal text-sm">{first === null ? "1" : "2"}</span>
            <RubyText text={t(first === null ? "pin.first" : "pin.second")} />
          </p>
        )}
        {/* 入れた 数字は ● だけ（となりの 人に 見えない） */}
        <div className="flex gap-2.5" aria-live="polite">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={`bg-paper grid h-14 w-[3.25rem] place-items-center rounded-2xl border-[3px] text-3xl font-extrabold transition-colors ${
                i < code.length ? "border-teal-btn text-teal-deep" : "border-line-2"
              }`}
            >
              {i < code.length ? "●" : ""}
            </span>
          ))}
        </div>
        <p className="text-cocoa text-sm font-bold">
          <RubyText text={t("pin.hidden")} />
        </p>
        {msg && (
          <p
            className="fade-in text-coral-deep flex items-start gap-2 text-base leading-[1.9] font-extrabold"
            data-testid="pin-msg"
          >
            <span
              aria-hidden
              className="bg-coral-btn stamp mt-1 grid h-6 w-6 shrink-0 place-items-center rounded-full text-sm text-white"
            >
              ✕
            </span>
            <RubyText text={t(msg)} />
          </p>
        )}
        {done ? (
          <>
            <span className="pill pill-leaf stamp px-4 py-1 text-base">
              <RubyText text={t("panel.pass")} />
            </span>
            <p
              className="text-leaf-deep text-center text-lg leading-[1.9] font-extrabold"
              data-testid="pin-ok"
            >
              <RubyText text={t("pin.okText")} />
            </p>
            <button
              type="button"
              className="btn btn-primary min-h-14 px-7 text-lg"
              onClick={onDone}
              data-testid="pin-go"
            >
              <RubyText text={t("pin.go")} />
            </button>
          </>
        ) : (
          <div className="cream-box grid grid-cols-3 gap-2.5 rounded-[20px] p-3.5">
            {KEYS.map((k) => (
              <button
                key={k}
                type="button"
                className={`btn h-14 w-[4.25rem] rounded-2xl !px-0 !py-0 ${
                  k === "enter"
                    ? "btn-primary text-lg"
                    : k === "del"
                      ? "btn-amber text-lg"
                      : "btn-teal text-2xl"
                }`}
                onClick={() => press(k)}
                disabled={k === "enter" && code.length < 4}
                data-testid={`pin-key-${k}`}
              >
                {k === "enter" ? (
                  <RubyText text={t("pin.enter")} />
                ) : k === "del" ? (
                  <RubyText text={t("pin.del")} />
                ) : (
                  k
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
