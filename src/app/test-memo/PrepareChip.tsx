import { useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "wouter";
import { Sheet } from "@/app/test-memo/Sheet";
import { PrepareBar } from "@/app/test-memo/PrepareBar";
import { grantPass, startPrepare } from "@/app/test-memo/start-prepare";
import { useAuth } from "@/lib/auth";
import { readPass } from "@/lib/offline/pass";
import { stopPrepare, usePrepare, wantsPrepare, type PrepareState } from "@/lib/offline/prepare";
import { t } from "@/lib/t";
import { GlossOff } from "@/ui/GlossOff";
import { RubyText } from "@/ui/RubyText";

const SIZE = 48;
/** 「準備できました」を 出して おく 時間。 */
const DONE_MS = 9000;
/** 置く 所（画面に 対する 割合）。ずらしたら、アプリを 閉じる まで 覚える。 */
const place = { x: 0, y: 0.42 };

const busy = (s: PrepareState) => s.step === "working" || s.step === "waiting";

/**
 * 準備の 間だけ、どの 画面にも 出る 小さな 丸（管理者だけ。準備の 画面では 出さない）。
 * 押すと 進み具合が 開く。指で ずらせる。終わったら「準備できました」を 1回だけ 出す。
 */
export function PrepareChip() {
  const [path, navigate] = useLocation();
  const state = usePrepare((s) => s.state);
  const online = useAuth((s) => !s.offline);
  const here = path === "/admin/offline";
  const [box] = useState(() => {
    const el = document.createElement("div");
    // メモの 絵には 写さない
    el.setAttribute("data-test-memo", "");
    return el;
  });
  const [open, setOpen] = useState(false);
  /** さいごに 見た 結果（ほかの 画面に いる 間に 終わった・止まった）。 */
  const [note, setNote] = useState<"ready" | "error" | null>(null);

  useEffect(() => {
    document.body.appendChild(box);
    // ここを 押した 分を、下の ゲーム（歩く・話す など）へ 流さない
    const stop = (e: Event) => e.stopPropagation();
    const kinds = ["keydown", "keyup", "pointerdown", "pointerup", "click", "wheel", "touchstart"];
    for (const k of kinds) box.addEventListener(k, stop);
    return () => {
      for (const k of kinds) box.removeEventListener(k, stop);
      box.remove();
    };
  }, [box]);

  // とちゅうで 読み直した・アプリを 開き直した: 続きから 自分で 始める
  useEffect(() => {
    if (online && wantsPrepare()) void startPrepare();
  }, [online]);
  // 終わった とき ちょうど 管理者を 確かめ直して いた: 確かめられてから 印を 出す
  useEffect(() => {
    if (online && state.step === "ready" && !readPass()) grantPass();
  }, [online, state.step]);

  useEffect(() => {
    let timer = 0;
    const off = usePrepare.subscribe(({ state: now }, { state: was }) => {
      if (!busy(was) || busy(now)) return;
      setOpen(false);
      if (now.step !== "ready" && now.step !== "error") return;
      setNote(now.step);
      window.clearTimeout(timer);
      if (now.step === "ready") timer = window.setTimeout(() => setNote(null), DONE_MS);
    });
    return () => {
      off();
      window.clearTimeout(timer);
    };
  }, []);

  const go = () => {
    setOpen(false);
    setNote(null);
    navigate("/admin/offline");
  };
  if (here || !(busy(state) || note)) return null;
  // 一覧を 読む までは、まだ 分からない
  const pct = "total" in state && state.total ? Math.floor((state.done / state.total) * 100) : null;
  return createPortal(
    <GlossOff>
      {note && !busy(state) ? (
        <button
          type="button"
          className={`btn fixed top-16 left-1/2 z-[2000] min-h-11 -translate-x-1/2 px-5 whitespace-nowrap ${note === "ready" ? "btn-primary" : "btn-coral"}`}
          onClick={note === "ready" ? () => setNote(null) : go}
          data-testid="prepare-note"
          data-note={note}
        >
          <RubyText text={t(note === "ready" ? "offline.doneNote" : "offline.halted")} />
        </button>
      ) : (
        <Chip pct={pct} waiting={state.step === "waiting"} onPress={() => setOpen(true)} />
      )}
      {open && busy(state) && (
        <Sheet title="offline.sheetTitle" onClose={() => setOpen(false)} testid="prepare-sheet">
          <PrepareBar />
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              className="btn btn-primary min-h-11"
              onClick={go}
              data-testid="prepare-go"
            >
              <RubyText text={t("offline.toScreen")} />
            </button>
            <button
              type="button"
              className="btn btn-sub min-h-11"
              onClick={stopPrepare}
              data-testid="prepare-stop"
            >
              <RubyText text={t("offline.stop")} />
            </button>
          </div>
        </Sheet>
      )}
    </GlossOff>,
    box,
  );
}

/** 進み具合の 輪。 */
function Chip({
  pct,
  waiting,
  onPress,
}: {
  pct: number | null;
  waiting: boolean;
  onPress: () => void;
}) {
  const [at, setAt] = useState({ ...place });
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const moved = useRef(false);
  const onMove = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 10) return;
    if (!d.moved) {
      d.moved = true;
      moved.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const part = (v: number, all: number) =>
      Math.min(1, Math.max(0, (v - SIZE / 2) / (all - SIZE - 8)));
    place.x = part(e.clientX, window.innerWidth);
    place.y = part(e.clientY, window.innerHeight);
    setAt({ ...place });
  };
  return (
    <button
      type="button"
      className="fixed z-[1999] grid touch-none place-items-center rounded-full border-2 border-white text-xs font-extrabold text-white shadow-lg select-none"
      style={{
        width: SIZE,
        height: SIZE,
        left: `calc(4px + ${at.x} * (100vw - ${SIZE + 8}px))`,
        top: `calc(4px + ${at.y} * (100dvh - ${SIZE + 8}px))`,
        background: `radial-gradient(closest-side, #14284b 76%, transparent 78%), conic-gradient(${waiting ? "#f2a33a" : "#5fd0ff"} ${pct ?? 0}%, #46597d 0)`,
      }}
      aria-label={t("offline.sheetTitle")}
      onPointerDown={(e) => {
        drag.current = { x: e.clientX, y: e.clientY, moved: false };
        moved.current = false;
      }}
      onPointerMove={onMove}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onClick={() => {
        // ずらした あとの 指を はなした 分は、押した ことに しない
        if (!moved.current) onPress();
        moved.current = false;
      }}
      data-testid="prepare-chip"
      data-step={waiting ? "waiting" : "working"}
    >
      {pct === null ? "…" : `${pct}%`}
    </button>
  );
}
