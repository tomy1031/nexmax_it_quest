import { useCallback, useEffect, useState } from "react";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { pinProblem } from "@/lib/ginko-form";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const GREEN = "#2f7d5b";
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
        // 先生の 画面へ: 暗証番号の 数字は 送らない（分かりやすい 番号か どうかの 判定の 文だけ）
        logAnswer({
          kind: "choice",
          itemId: "pin:set:strength",
          label: t("pin.first"),
          answer: p ? t(p === "same" ? "pin.e.same" : "pin.e.seq") : t("pin.second"),
          result: p ? "ng" : "ok",
        });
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
      logAnswer({
        kind: "choice",
        itemId: "pin:set:confirm",
        label: t("pin.second"),
        answer: code !== first ? t("pin.e.diff") : t("pin.okText"),
        result: code !== first ? "ng" : "ok",
      });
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
      className="pop text-ink flex w-full max-w-md flex-col overflow-hidden rounded-[24px] border-[3px] border-[#cfe3d7] bg-[#fbfffc] shadow-2xl"
      data-testid="pin"
      data-step={done ? "done" : first === null ? "1" : "2"}
    >
      <header
        className="flex items-center gap-3 px-4 py-2 text-white"
        style={{ background: GREEN }}
      >
        <span aria-hidden className="text-2xl">
          🔢
        </span>
        <span className="text-xl font-extrabold">
          <RubyText text={t("pin.title")} />
        </span>
      </header>
      <p className="border-b border-[#d7eadf] bg-[#effaf3] px-4 py-1 font-extrabold">
        <RubyText text={t("pin.help")} />
      </p>

      <div className="flex flex-col items-center gap-3 p-4">
        {!done && (
          <p className="text-lg font-extrabold" data-testid="pin-step">
            <RubyText text={t(first === null ? "pin.first" : "pin.second")} />
          </p>
        )}
        {/* 入れた 数字は ● だけ（となりの 人に 見えない） */}
        <div className="flex gap-2" aria-live="polite">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className="grid h-14 w-12 place-items-center rounded-xl border-2 bg-white text-3xl font-extrabold"
              style={{ borderColor: i < code.length ? GREEN : "#cfd8dc" }}
            >
              {i < code.length ? "●" : ""}
            </span>
          ))}
        </div>
        <p className="text-sm font-bold text-[#57606a]">
          <RubyText text={t("pin.hidden")} />
        </p>
        {msg && (
          <p
            className="rounded-xl bg-[#fdecea] px-3 py-1 text-center font-extrabold text-[#b03a2e]"
            data-testid="pin-msg"
          >
            <RubyText text={t(msg)} />
          </p>
        )}
        {done ? (
          <>
            <p className="text-center text-lg font-extrabold text-[#1f7a4d]" data-testid="pin-ok">
              <RubyText text={t("pin.okText")} />
            </p>
            <button
              type="button"
              className="btn btn-primary min-h-12 px-6 text-lg"
              onClick={onDone}
              data-testid="pin-go"
            >
              <RubyText text={t("pin.go")} />
            </button>
          </>
        ) : (
          <div className="grid grid-cols-3 gap-2 rounded-2xl bg-[#2f3a40] p-3">
            {KEYS.map((k) => (
              <button
                key={k}
                type="button"
                className={`min-h-14 w-20 rounded-xl text-2xl font-extrabold shadow ${
                  k === "enter"
                    ? "bg-[#2f7d5b] text-white"
                    : k === "del"
                      ? "bg-[#c46a2a] text-white"
                      : "text-ink bg-[#f4f6f7]"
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
