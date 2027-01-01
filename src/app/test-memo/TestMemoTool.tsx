import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "wouter";
import { AiInside } from "@/app/test-memo/AiInside";
import { DotsIcon, MicIcon, StopIcon } from "@/app/test-memo/icons";
import { useMemoMode } from "@/app/test-memo/mode";
import { Sheet } from "@/app/test-memo/Sheet";
import { testMode } from "@/lib/test-mode";
import {
  addAudio,
  addShot,
  deleteMemo,
  loadMemos,
  patchMemo,
  startMemo,
  useMemos,
  whereKey,
  whereNow,
  type Memo,
} from "@/lib/test-memo/memo";
import { openMic, startVoice, type VoiceRecorder } from "@/lib/test-memo/recorder";
import { nextSection, openSection, skipNow, skipTarget } from "@/lib/test-memo/skip";
import { t, type UiKey } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import { GlossOff } from "@/ui/GlossOff";
import { RubyText } from "@/ui/RubyText";

/** 1つの メモで 撮る 絵の 数（録音の 間に 画面が かわったら 足す）。 */
const SHOT_MAX = 6;
const SIZE = 56;

type Phase =
  | { step: "idle" }
  | { step: "starting" }
  | { step: "recording"; since: number }
  | { step: "saving" }
  | { step: "typing"; memo: Memo; noMic: boolean };

/**
 * 遊びながら 取る メモの ボタン（管理者だけ。docs/design/35_オフラインの確認.md §4）。
 * 1回 押すと、いまの 画面を 撮って 録音を 始める。もう 1回 押すと 残す。ゲームは 止めない。
 */
export function TestMemoTool() {
  const [box] = useState(() => {
    const el = document.createElement("div");
    el.setAttribute("data-test-memo", "");
    return el;
  });
  const [phase, setPhase] = useState<Phase>({ step: "idle" });
  const [sheet, setSheet] = useState<"menu" | "ai" | null>(null);
  const [saved, setSaved] = useState<{ id: string; no: number } | null>(null);
  const [trouble, setTrouble] = useState(false);
  const rec = useRef<{ id: string; voice: VoiceRecorder; shots: Promise<void> } | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    document.body.appendChild(box);
    testMode.debug = true;
    void loadMemos();
    // ここで 打った 字・押した 所を、下の ゲーム（歩く・話す など）へ 流さない
    const stop = (e: Event) => e.stopPropagation();
    const kinds = [
      "keydown",
      "keyup",
      "keypress",
      "pointerdown",
      "pointerup",
      "click",
      "wheel",
      "touchstart",
      "touchmove",
    ];
    for (const k of kinds) box.addEventListener(k, stop);
    return () => {
      testMode.debug = false;
      for (const k of kinds) box.removeEventListener(k, stop);
      box.remove();
      void rec.current?.voice.stop();
      rec.current = null;
    };
  }, [box]);

  const begin = useCallback(async (typing: boolean) => {
    if (busy.current) return;
    busy.current = true;
    setSaved(null);
    setTrouble(false);
    setPhase({ step: "starting" });
    try {
      const { memo, shot } = await startMemo();
      if (typing) {
        setPhase({ step: "typing", memo, noMic: false });
        return;
      }
      let stream: MediaStream;
      try {
        stream = await openMic();
      } catch {
        // マイクが 使えない 端末では、書く 形に する
        setPhase({ step: "typing", memo, noMic: true });
        return;
      }
      const voice = startVoice(stream, (n, part) => addAudio(memo.id, n, part));
      rec.current = { id: memo.id, voice, shots: shot };
      await patchMemo(memo.id, { audioType: voice.type });
      setPhase({ step: "recording", since: Date.now() });
    } catch {
      // 端末に 残せない（空きが 無い など）
      setTrouble(true);
      setPhase({ step: "idle" });
    } finally {
      busy.current = false;
    }
  }, []);

  const end = useCallback(async () => {
    const r = rec.current;
    if (!r || busy.current) return;
    busy.current = true;
    rec.current = null;
    setPhase({ step: "saving" });
    try {
      const ms = await r.voice.stop();
      await r.shots;
      await patchMemo(r.id, { ms, open: false });
      const { list } = useMemos.getState();
      setSaved({ id: r.id, no: list.find((m) => m.id === r.id)?.no ?? 0 });
    } catch {
      setTrouble(true);
    } finally {
      busy.current = false;
      setPhase({ step: "idle" });
    }
  }, []);

  // 録音の 間に 画面が かわったら、かわった 画面も 撮る
  const recording = phase.step === "recording";
  useEffect(() => {
    if (!recording) return;
    let key = whereKey(whereNow());
    let waiting = "";
    let count = 1;
    const timer = window.setInterval(() => {
      const r = rec.current;
      const now = whereKey(whereNow());
      if (!r || now === key) {
        waiting = "";
        return;
      }
      // 変わった すぐは 動いて いるので、落ちついてから 撮る
      if (waiting !== now) {
        waiting = now;
        return;
      }
      key = now;
      if (count >= SHOT_MAX) return;
      count += 1;
      r.shots = r.shots.then(() => addShot(r.id)).catch(() => undefined);
    }, 700);
    return () => window.clearInterval(timer);
  }, [recording]);

  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(null), 5000);
    return () => window.clearTimeout(timer);
  }, [saved]);

  // パソコンは F8 でも 始める・止める
  const step = phase.step;
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key !== "F8" || e.repeat) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (step === "recording") void end();
      else if (step === "idle") void begin(false);
    };
    window.addEventListener("keydown", down, true);
    return () => window.removeEventListener("keydown", down, true);
  }, [begin, end, step]);

  return createPortal(
    <GlossOff>
      <Floating
        phase={phase}
        onMain={() => {
          if (phase.step === "recording") void end();
          else if (phase.step === "idle") void begin(false);
        }}
        onMenu={() => setSheet("menu")}
        note={
          trouble ? (
            <Bubble>
              <span data-testid="tmemo-trouble">
                <RubyText text={t("tmemo.trouble")} />
              </span>
            </Bubble>
          ) : saved ? (
            <Bubble>
              <span data-testid="tmemo-saved">
                <RubyText text={t("tmemo.saved", { n: saved.no })} />
              </span>
              <button
                type="button"
                className="min-h-9 rounded-lg bg-white/20 px-2 underline"
                data-testid="tmemo-undo"
                onClick={() => {
                  void deleteMemo(saved.id);
                  setSaved(null);
                }}
              >
                <RubyText text={t("tmemo.undo")} />
              </button>
            </Bubble>
          ) : null
        }
      />
      {phase.step === "typing" && (
        <Typing
          noMic={phase.noMic}
          onSave={async (note) => {
            await patchMemo(phase.memo.id, { note, open: false });
            setSaved({ id: phase.memo.id, no: phase.memo.no });
            setPhase({ step: "idle" });
          }}
          onCancel={() => {
            void deleteMemo(phase.memo.id);
            setPhase({ step: "idle" });
          }}
        />
      )}
      {sheet === "menu" && (
        <Menu
          onClose={() => setSheet(null)}
          onType={() => {
            setSheet(null);
            void begin(true);
          }}
          onAi={() => setSheet("ai")}
        />
      )}
      {sheet === "ai" && <AiInside onClose={() => setSheet(null)} />}
    </GlossOff>,
    box,
  );
}

function Bubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 rounded-xl bg-[#14284b] px-3 py-1.5 text-sm font-bold whitespace-nowrap text-white shadow-lg">
      {children}
    </div>
  );
}

/** 動かせる 丸い ボタン。指で ずらすと 場所が かわる（押した だけなら 動かない）。 */
function Floating({
  phase,
  onMain,
  onMenu,
  note,
}: {
  phase: Phase;
  onMain: () => void;
  onMenu: () => void;
  note: React.ReactNode;
}) {
  const { x, y, set } = useMemoMode();
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const moved = useRef(false);
  const at = {
    left: `clamp(4px, calc(${x} * (100vw - ${SIZE + 8}px)), calc(100vw - ${SIZE + 4}px))`,
    top: `clamp(4px, calc(${y} * (100dvh - ${SIZE + 40}px)), calc(100dvh - ${SIZE + 36}px))`,
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    drag.current = { x: e.clientX, y: e.clientY, moved: false };
    moved.current = false;
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 10) return;
    if (!d.moved) {
      d.moved = true;
      moved.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    set({
      x: clamp((e.clientX - SIZE / 2) / (window.innerWidth - SIZE - 8)),
      y: clamp((e.clientY - SIZE / 2) / (window.innerHeight - SIZE - 40)),
    });
  };
  const onUp = () => (drag.current = null);
  const press = (fn: () => void) => () => {
    // ずらした あとの 指を はなした 分は、押した ことに しない
    if (moved.current) {
      moved.current = false;
      return;
    }
    fn();
  };
  const recording = phase.step === "recording";
  const wait = phase.step === "starting" || phase.step === "saving";
  return (
    <div
      className="fixed z-[2000] flex touch-none flex-col items-center gap-1 select-none"
      style={{ ...at, width: SIZE }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      data-testid="tmemo"
      data-step={phase.step}
    >
      <button
        type="button"
        aria-label={t(recording ? "tmemo.stop" : "tmemo.start")}
        disabled={wait || phase.step === "typing"}
        onClick={press(onMain)}
        className={`btn ${recording ? "btn-coral" : "btn-primary"} h-14 min-h-0 w-14 min-w-0 border-2 border-white p-0`}
        data-testid="tmemo-main"
      >
        {recording ? <StopIcon /> : <MicIcon />}
      </button>
      {recording ? (
        <Clock since={phase.since} />
      ) : (
        <button
          type="button"
          aria-label={t("tmemo.menu")}
          onClick={press(onMenu)}
          className="btn btn-sub h-9 min-h-0 w-12 min-w-0 border-2 border-white p-0"
          data-testid="tmemo-menu"
        >
          <DotsIcon />
        </button>
      )}
      {note && (
        <div className={`absolute top-2 ${x > 0.5 ? "right-full mr-2" : "left-full ml-2"}`}>
          {note}
        </div>
      )}
    </div>
  );
}

function Clock({ since }: { since: number }) {
  const [sec, setSec] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setSec(Math.floor((Date.now() - since) / 1000)), 250);
    return () => window.clearInterval(timer);
  }, [since]);
  return (
    <span
      className="rounded-full bg-[#c8102e] px-2 text-sm font-extrabold text-white tabular-nums"
      data-testid="tmemo-clock"
    >
      {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")}
    </span>
  );
}

function Typing({
  noMic,
  onSave,
  onCancel,
}: {
  noMic: boolean;
  onSave: (note: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [text, setText] = useState("");
  return (
    <Sheet title="tmemo.typeTitle" onClose={onCancel} testid="tmemo-typing">
      {noMic && (
        <p className="rounded-xl bg-[#8a4b00] px-3 py-2 text-sm font-bold text-white">
          <RubyText text={t("tmemo.noMic")} />
        </p>
      )}
      <textarea
        className="min-h-32 w-full rounded-xl border-2 border-[#b9c7dc] p-3 text-base"
        aria-label={t("tmemo.typeTitle")}
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoFocus
        data-testid="tmemo-text"
      />
      <button
        type="button"
        className="btn btn-primary min-h-11"
        disabled={!text.trim()}
        onClick={() => void onSave(text.trim())}
        data-testid="tmemo-text-save"
      >
        <RubyText text={t("tmemo.save")} />
      </button>
    </Sheet>
  );
}

const SKIP_KEY: Record<NonNullable<ReturnType<typeof skipTarget>>, UiKey> = {
  panel: "tmemo.skipPanel",
  choice: "tmemo.skipPanel",
  wait: "tmemo.skipWait",
  words: "tmemo.skipOther",
  tip: "tmemo.skipOther",
  next: "tmemo.skipOther",
};

function Menu({
  onClose,
  onType,
  onAi,
}: {
  onClose: () => void;
  onType: () => void;
  onAi: () => void;
}) {
  const [, navigate] = useLocation();
  const play = usePlay();
  const playing = /\/stage\//.test(window.location.pathname) && Boolean(play.stageId);
  const target = playing ? skipTarget(play) : null;
  const next = playing ? nextSection(play.stageId, play.sectionId) : null;
  const row = "btn btn-sub min-h-12 w-full justify-start text-left text-base";
  return (
    <Sheet title="tmemo.menu" onClose={onClose} testid="tmemo-sheet">
      <button type="button" className={row} onClick={onType} data-testid="tmemo-type">
        <RubyText text={t("tmemo.type")} />
      </button>
      {target && (
        <button
          type="button"
          className={row}
          onClick={() => {
            onClose();
            skipNow();
          }}
          data-testid="tmemo-skip"
        >
          <RubyText text={t(SKIP_KEY[target])} />
        </button>
      )}
      {next && (
        <button
          type="button"
          className={row}
          onClick={() => openSection(play.stageId, next.id)}
          data-testid="tmemo-next"
        >
          <RubyText text={t("tmemo.nextSection", { title: next.title })} />
        </button>
      )}
      {playing && (
        <button type="button" className={row} onClick={onAi} data-testid="tmemo-ai">
          <RubyText text={t("tmemo.ai")} />
        </button>
      )}
      <button
        type="button"
        className={row}
        onClick={() => {
          onClose();
          navigate("/admin/offline");
        }}
        data-testid="tmemo-list"
      >
        <RubyText text={t("tmemo.toList")} />
      </button>
      <p className="text-cocoa text-sm font-bold">
        <RubyText text={t("tmemo.menuHelp")} />
      </p>
    </Sheet>
  );
}
