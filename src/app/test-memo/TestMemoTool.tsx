import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "wouter";
import { AiInside } from "@/app/test-memo/AiInside";
import { DotsIcon, MicIcon, PenIcon, SkipIcon, StopIcon } from "@/app/test-memo/icons";
import { MemoList } from "@/app/test-memo/MemoList";
import { MarkPicture } from "@/app/test-memo/MarkPicture";
import { useMemoMode } from "@/app/test-memo/mode";
import { ScenePicker } from "@/app/test-memo/ScenePicker";
import { finishedSection, useSeen } from "@/app/test-memo/seen";
import { Sheet } from "@/app/test-memo/Sheet";
import { ADMIN_STAGES } from "@/app/admin/stages";
import { stopSpeak } from "@/lib/speak";
import { testMode } from "@/lib/test-mode";
import {
  addAudio,
  addShot,
  busyMemos,
  deleteMemo,
  loadMemos,
  newMemoId,
  memoShots,
  patchMemo,
  putShot,
  startMemo,
  stateOf,
  useMemos,
  whereKey,
  whereNow,
  type Memo,
} from "@/lib/test-memo/memo";
import { canHear, hearLive, termsOf, type Hearing } from "@/lib/ai/live-hear";
import { useAuth } from "@/lib/auth";
import { useSettings } from "@/lib/store";
import { syncMemos, watchSync } from "@/lib/test-memo/sync";
import { dictationHint } from "@/lib/test-memo/dictation";
import { openMic, startVoice, type VoiceRecorder } from "@/lib/test-memo/recorder";
import { screenText } from "@/lib/test-memo/picture";
import { nextSection, openSection, skipNow, skipTarget } from "@/lib/test-memo/skip";
import { t, type UiKey } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import { GlossOff } from "@/ui/GlossOff";
import { RubyText } from "@/ui/RubyText";

/** 1つの メモで 撮る 絵の 数（録音の 間に 画面が かわったら 足す）。 */
const SHOT_MAX = 6;
/** 話して いる 間に 出す 文字の 数（新しい 方）。 */
const LIVE_TAIL = 60;
const WAIT_TEXT = (wait: "now" | "later"): UiKey =>
  wait === "now"
    ? "tmemo.writing"
    : useSettings.getState().geminiKey.trim()
      ? "tmemo.writeLater"
      : "tmemo.writeNoKey";
/** 絵を 撮る 前に、マイクが 開くのを 待つ 長さ。 */
const MIC_FIRST_MS = 500;
const SIZE = 56;
/** 大きい ボタンの 下の 小さい ボタン（2つ）の 分。 */
const BELOW = 88;

type Phase =
  | { step: "idle" }
  | { step: "starting" }
  | { step: "recording"; since: number }
  | { step: "saving" }
  | { step: "typing"; memo: Memo; noMic: boolean; shot: Promise<void> };
/** 残した すぐ あとの 知らせ。text は 声を 文字に した 物（later = ネットに つながったら 文字に する）。 */
interface Saved {
  id: string;
  no: number;
  text: string;
  wait: "now" | "later" | null;
}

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
  const [sheet, setSheet] = useState<"menu" | "ai" | "scenes" | "list" | null>(null);
  const [saved, setSaved] = useState<Saved | null>(null);
  // 話して いる 間に 届いた 文字（ネットが ある とき）
  const [live, setLive] = useState("");
  const [trouble, setTrouble] = useState(false);
  // 20こ たまる たびに、ファイルに する ことを すすめる
  const many = useMemos((s) => {
    const n = s.list.filter((m) => !m.savedAt && !m.sent && stateOf(m) === "todo").length;
    return n > 0 && n % 20 === 0;
  });
  const rec = useRef<{ id: string; voice: VoiceRecorder; hear: Hearing | null } | null>(null);
  const busy = useRef(false);
  // 残した すぐ あとに「直す」を 押すと、絵が まだ できて いない ことが ある
  const lastShot = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    document.body.appendChild(box);
    testMode.debug = true;
    void loadMemos();
    const unwatch = watchSync();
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
      unwatch();
      rec.current?.hear?.cancel();
      void rec.current?.voice.stop();
      rec.current = null;
      busyMemos.clear();
    };
  }, [box]);

  const begin = useCallback(async (typing: boolean) => {
    if (busy.current) return;
    busy.current = true;
    setSaved(null);
    setTrouble(false);
    setPhase({ step: "starting" });
    const id = newMemoId();
    const where = whereNow();
    busyMemos.add(id);
    setLive("");
    let voice: VoiceRecorder | null = null;
    let hear: Hearing | null = null;
    try {
      if (typing) {
        const { memo, shot } = await startMemo({ id, where });
        lastShot.current = shot;
        setPhase({ step: "typing", memo, noMic: false, shot });
        return;
      }
      // 絵を 作る 間は 機械が いそがしい。先に 録り始めないと、話し始めの ことばが 切れる
      const mic = openMic().then((stream) => {
        voice = startVoice(stream, (n, part) => addAudio(id, n, part));
        // ネットが あれば、話しながら 文字に する。無くても・だめでも、録音は 同じに 残る
        try {
          const key = useSettings.getState().geminiKey;
          if (canHear(key)) hear = hearLive(stream, key, setLive, termsOf(screenText()));
        } catch {
          hear = null;
        }
        return voice;
      });
      const first = await Promise.race([
        mic.catch(() => null),
        // マイクを 使って よいかを 聞かれて いる 間に、画面が かわらない ように
        new Promise<"late">((ok) => window.setTimeout(() => ok("late"), MIC_FIRST_MS)),
      ]);
      const begun = first && first !== "late" ? Date.now() : 0;
      if (begun) {
        setPhase({ step: "recording", since: begun });
        await new Promise((ok) => window.setTimeout(ok, 40));
      }
      const { memo, shot } = await startMemo({ id, where });
      lastShot.current = shot;
      let on: VoiceRecorder;
      try {
        on = await mic;
      } catch {
        // マイクが 使えない 端末では、書く 形に する
        setPhase({ step: "typing", memo, noMic: true, shot });
        return;
      }
      rec.current = { id, voice: on, hear };
      await patchMemo(id, { audioType: on.type });
      if (!begun) setPhase({ step: "recording", since: Date.now() });
    } catch {
      // 端末に 残せない（空きが 無い など）
      (hear as Hearing | null)?.cancel();
      void (voice as VoiceRecorder | null)?.stop();
      rec.current = null;
      busyMemos.delete(id);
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
    const words = r.hear?.finish() ?? null;
    try {
      const ms = await r.voice.stop();
      // 絵と 文字は うしろで できしだい 足される。待たせない
      await patchMemo(r.id, { ms, open: false });
      const { list } = useMemos.getState();
      const no = list.find((m) => m.id === r.id)?.no ?? 0;
      setSaved({ id: r.id, no, text: "", wait: words ? "now" : "later" });
      void (words ?? Promise.resolve(null))
        .catch(() => null)
        .then(async (heard) => {
          // 聞いて いる 間に 自分で 直した 文は、上書きしない
          if (heard) await patchMemo(r.id, (m) => (m.heard ? {} : { heard }));
          setSaved((s) =>
            s?.id === r.id ? { ...s, text: heard ?? "", wait: heard ? null : "later" } : s,
          );
        })
        .finally(() => {
          busyMemos.delete(r.id);
          void syncMemos();
        });
    } catch {
      busyMemos.delete(r.id);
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
      void addShot(r.id).catch(() => undefined);
    }, 700);
    return () => window.clearInterval(timer);
  }, [recording]);

  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(null), saved.text ? 8000 : 6000);
    return () => window.clearTimeout(timer);
  }, [saved]);

  // さいごまで 進めた 場面に、しるしを 付ける（場面の 一覧で「まだ」が 分かる ように）
  useEffect(
    () =>
      usePlay.subscribe((now, was) => {
        const of = (s: typeof now) => ({
          stageId: s.stageId,
          sectionId: s.sectionId,
          ended: s.ended,
        });
        const ids = ADMIN_STAGES.find((x) => x.id === now.stageId)?.sections.map((x) => x.id) ?? [];
        const end = finishedSection(of(was), of(now), ids);
        if (end) useSeen.getState().mark(end.stageId, end.sectionId, true);
      }),
    [],
  );

  // パソコンは F8 でも 始める・止める
  const write = useMemoMode((s) => s.write);
  const step = phase.step;
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key !== "F8" || e.repeat) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (step === "recording") void end();
      else if (step === "idle") void begin(write);
    };
    window.addEventListener("keydown", down, true);
    return () => window.removeEventListener("keydown", down, true);
  }, [begin, end, step, write]);

  return createPortal(
    <GlossOff>
      <Floating
        phase={phase}
        onMain={() => {
          if (phase.step === "recording") void end();
          else if (phase.step === "idle") void begin(write);
        }}
        onMenu={() => setSheet("menu")}
        note={
          trouble ? (
            <Bubble>
              <span data-testid="tmemo-trouble">
                <RubyText text={t("tmemo.trouble")} />
              </span>
            </Bubble>
          ) : recording && live ? (
            <Bubble>
              <span className="text-left" data-testid="tmemo-live">
                {live.slice(-LIVE_TAIL)}
              </span>
            </Bubble>
          ) : saved ? (
            <Bubble>
              <span className="text-left" data-testid="tmemo-saved">
                <RubyText text={t("tmemo.saved", { n: saved.no })} />
                {saved.text && (
                  <span className="block text-xs" data-testid="tmemo-words">
                    {saved.text}
                  </span>
                )}
                {saved.wait && (
                  <span className="block text-xs" data-testid="tmemo-wait">
                    <RubyText text={t(WAIT_TEXT(saved.wait))} />
                  </span>
                )}
                {many && (
                  <span className="block text-xs" data-testid="tmemo-many">
                    <RubyText text={t("tmemo.many")} />
                  </span>
                )}
              </span>
              <button
                type="button"
                className="min-h-9 shrink-0 rounded-lg bg-white/20 px-2 underline"
                data-testid="tmemo-fix"
                onClick={() => {
                  const memo = useMemos.getState().list.find((m) => m.id === saved.id);
                  setSaved(null);
                  if (!memo) return;
                  busyMemos.add(memo.id);
                  setPhase({ step: "typing", memo, noMic: false, shot: lastShot.current });
                }}
              >
                <RubyText text={t("tmemo.fix")} />
              </button>
              <button
                type="button"
                className="min-h-9 shrink-0 rounded-lg bg-white/20 px-2 underline"
                data-testid="tmemo-undo"
                onClick={() => {
                  void patchMemo(saved.id, { state: "gone" });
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
          memo={phase.memo}
          shot={phase.shot}
          noMic={phase.noMic}
          onSave={async (words, marked) => {
            const { id, no } = phase.memo;
            await patchMemo(id, { ...words, open: false });
            if (marked) await putShot(id, 0, marked);
            busyMemos.delete(id);
            setSaved({ id, no, text: "", wait: null });
            setPhase({ step: "idle" });
            void syncMemos();
          }}
          onCancel={() => {
            const { id, open } = phase.memo;
            busyMemos.delete(id);
            // 新しく 書き始めた 物だけ 消す（前から ある メモは、文を 空に した だけ）
            if (open) void deleteMemo(id);
            else void patchMemo(id, { note: "", heard: "" });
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
          onScenes={() => setSheet("scenes")}
          onList={() => setSheet("list")}
        />
      )}
      {sheet === "scenes" && <ScenePicker onClose={() => setSheet(null)} />}
      {sheet === "list" && (
        <Sheet title="tmemo.listTitle" wide onClose={() => setSheet(null)} testid="tmemo-listing">
          <MemoList brief />
        </Sheet>
      )}
      {sheet === "ai" && <AiInside onClose={() => setSheet(null)} />}
    </GlossOff>,
    box,
  );
}

function Bubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex w-max max-w-[min(70vw,26rem)] items-center gap-2 rounded-xl bg-[#14284b] px-3 py-1.5 text-sm font-bold text-white shadow-lg">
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
  const { x, y, write, set } = useMemoMode();
  // 「つぎへ」を 待って いるかは 画面の 状態に 出ないので、ときどき 見に 行く
  const [canSkip, setCanSkip] = useState(false);
  useEffect(() => {
    const timer = window.setInterval(
      () => setCanSkip(Boolean(skipTarget(usePlay.getState()))),
      200,
    );
    return () => window.clearInterval(timer);
  }, []);
  const playing = /\/stage\//.test(useLocation()[0]);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const moved = useRef(false);
  const at = {
    left: `clamp(4px, calc(${x} * (100vw - ${SIZE + 8}px)), calc(100vw - ${SIZE + 4}px))`,
    top: `clamp(4px, calc(${y} * (100dvh - ${SIZE + BELOW}px)), calc(100dvh - ${SIZE + BELOW - 4}px))`,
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
      y: clamp((e.clientY - SIZE / 2) / (window.innerHeight - SIZE - BELOW)),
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
        aria-label={t(recording ? "tmemo.stop" : write ? "tmemo.type" : "tmemo.start")}
        disabled={wait || phase.step === "typing"}
        onClick={press(onMain)}
        className={`btn ${recording ? "btn-coral" : "btn-primary"} h-14 min-h-0 w-14 min-w-0 border-2 border-white p-0`}
        data-testid="tmemo-main"
      >
        {recording ? <StopIcon /> : write ? <PenIcon /> : <MicIcon />}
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
      {playing && canSkip && !recording && (
        <button
          type="button"
          aria-label={t("tmemo.skipOther")}
          onClick={press(skipNow)}
          className="btn btn-sub h-9 min-h-0 w-12 min-w-0 border-2 border-white p-0"
          data-testid="tmemo-fast"
        >
          <SkipIcon />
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

const QUICK: readonly UiKey[] = [
  "tmemo.q1",
  "tmemo.q2",
  "tmemo.q3",
  "tmemo.q4",
  "tmemo.q5",
  "tmemo.q6",
  "tmemo.q7",
  "tmemo.q8",
];

/** 書いて いる とちゅうの 文を 残す 間かく。 */
const DRAFT_MS = 800;
/** 音声入力を 止めて から、さいごの ことばが 入るまで。 */
const SETTLE_MS = 400;
const noteOf = (picks: readonly UiKey[], text: string) =>
  [...picks.map((k) => t(k)), text.trim()].filter(Boolean).join(" ");

/** 字の メモ。端末の 音声入力でも 書ける。撮った 絵に 印を 付けて、よく 使う ことばを 押すだけでも 残せる。 */
function Typing({
  memo,
  shot,
  noMic,
  onSave,
  onCancel,
}: {
  memo: Memo;
  shot: Promise<void>;
  noMic: boolean;
  onSave: (words: { note?: string; heard?: string }, marked: Blob | null) => Promise<void>;
  onCancel: () => void;
}) {
  const { id } = memo;
  // 声の メモを 直す ときは、声を 文字に した 文を 直す
  const voice = Boolean(memo.audioType);
  const [text, setText] = useState(voice ? memo.heard : memo.note);
  const [picks, setPicks] = useState<readonly UiKey[]>([]);
  const [src, setSrc] = useState<string | null>(null);
  const [marked, setMarked] = useState(false);
  const [saving, setSaving] = useState(false);
  const make = useRef<(() => Promise<Blob | null>) | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    let gone = false;
    let url: string | null = null;
    void shot
      .then(() => memoShots({ id }))
      .then(([first]) => {
        if (gone || !first) return;
        url = URL.createObjectURL(first);
        setSrc(url);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, shot]);
  // 端末の 音声入力を すぐ 始められる ように、字の 所を 選んで おく。セリフの 声は、入力に 混ざるので 止める
  useEffect(() => {
    stopSpeak();
    area.current?.focus({ preventScroll: true });
  }, []);
  // 長く 話した 文を なくさない ように、とちゅうでも 残す
  const wordsNow = useCallback(
    (now: string): { note?: string; heard?: string } =>
      voice
        ? {
            ...(now.trim() ? { heard: now.trim() } : {}),
            ...(picks.length ? { note: noteOf(picks, "") } : {}),
          }
        : { note: noteOf(picks, now) },
    [picks, voice],
  );
  // 窓を 開いた あとに、声が 文字に なった
  useEffect(() => {
    if (!voice) return;
    return useMemos.subscribe((s) => {
      const late = s.list.find((m) => m.id === id)?.heard;
      if (late) setText((now) => now || late);
    });
  }, [id, voice]);
  const filled = Boolean(text.trim() || picks.length);
  const touched = useRef(false);
  useEffect(() => {
    if (!touched.current) {
      touched.current = true;
      return;
    }
    if (!filled || saving) return;
    const timer = window.setTimeout(
      () => void patchMemo(id, wordsNow(text)).catch(() => undefined),
      DRAFT_MS,
    );
    return () => window.clearTimeout(timer);
  }, [id, text, wordsNow, filled, saving]);

  // ネットが ある ときは、この 窓の マイクでも 話して 書ける（声の 会話と 同じ Gemini Live）
  const apiKey = useSettings((s) => s.geminiKey);
  const offline = useAuth((s) => s.offline);
  const [mic, setMic] = useState<"off" | "on" | "wait" | "fail">("off");
  const ear = useRef<{ hear: Hearing; stream: MediaStream; before: string } | null>(null);
  const join = (a: string, b: string) => [a.trim(), b].filter(Boolean).join(" ");
  const talk = async () => {
    try {
      setMic("wait");
      const stream = await openMic();
      const before = area.current?.value ?? text;
      const hear = hearLive(stream, apiKey, (s) => setText(join(before, s)), termsOf(memo.screen));
      ear.current = { hear, stream, before };
      setMic("on");
    } catch {
      setMic("fail");
    }
  };
  const hush = async (): Promise<string | null> => {
    const e = ear.current;
    if (!e) return null;
    ear.current = null;
    setMic("wait");
    const heard = await e.hear.finish().catch(() => null);
    e.stream.getTracks().forEach((x) => x.stop());
    setMic(heard ? "off" : "fail");
    if (!heard) return null;
    const all = join(e.before, heard);
    setText(all);
    return all;
  };
  useEffect(
    () => () => {
      ear.current?.hear.cancel();
      ear.current?.stream.getTracks().forEach((x) => x.stop());
    },
    [],
  );

  const finish = async () => {
    if (saving) return;
    setSaving(true);
    const spoken = await hush();
    // 音声入力の とちゅうで 押しても、さいごの ことばまで 入るのを 待つ
    area.current?.blur();
    if (text) {
      await new Promise((ok) => window.setTimeout(ok, SETTLE_MS));
    }
    const last = spoken ?? area.current?.value ?? text;
    if (!last.trim() && !picks.length && !marked) {
      onCancel();
      return;
    }
    await onSave(wordsNow(last), (await make.current?.().catch(() => null)) ?? null);
  };
  const how = dictationHint();
  return (
    // 押しまちがえて とじても、書いた 物は 残す（消す ときは「取り消す」）
    <Sheet title="tmemo.typeTitle" onClose={() => void finish()} testid="tmemo-typing">
      {noMic && (
        <p className="rounded-xl bg-[#8a4b00] px-3 py-2 text-sm font-bold text-white">
          <RubyText text={t("tmemo.noMic")} />
        </p>
      )}
      <textarea
        ref={area}
        className="min-h-24 w-full shrink-0 rounded-xl border-2 border-[#b9c7dc] p-3 text-base"
        aria-label={t("tmemo.typeTitle")}
        placeholder={t("tmemo.typeHint")}
        value={text}
        onChange={(e) => setText(e.target.value)}
        data-testid="tmemo-text"
      />
      {canHear(apiKey) && !offline && (
        <button
          type="button"
          className={`btn ${mic === "on" ? "btn-coral" : "btn-primary"} min-h-12 gap-2`}
          aria-pressed={mic === "on"}
          disabled={mic === "wait" || saving}
          onClick={() => void (mic === "on" ? hush() : talk())}
          data-testid="tmemo-talk"
        >
          {mic === "on" ? <StopIcon /> : <MicIcon />}
          <RubyText text={t(mic === "on" ? "tmemo.talkStop" : "tmemo.talk")} />
        </button>
      )}
      {mic === "fail" && (
        <p className="text-cocoa text-sm font-bold" role="status" data-testid="tmemo-talk-fail">
          <RubyText text={t("tmemo.talkFail")} />
        </p>
      )}
      {how && (
        <p className="text-cocoa text-sm font-bold" data-testid="tmemo-dictate">
          <RubyText text={t(how)} />
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {QUICK.map((k) => {
          const on = picks.includes(k);
          return (
            <button
              key={k}
              type="button"
              className={`btn min-h-11 px-3 text-sm ${on ? "btn-primary" : "btn-sub"}`}
              aria-pressed={on}
              onClick={() => setPicks((s) => (on ? s.filter((x) => x !== k) : [...s, k]))}
              data-testid={`tmemo-${k.slice(6)}`}
            >
              <RubyText text={t(k)} />
            </button>
          );
        })}
      </div>
      {src && (
        <MarkPicture
          src={src}
          onChange={(fn) => {
            make.current = fn;
            setMarked(Boolean(fn));
          }}
        />
      )}
      <button
        type="button"
        className="btn btn-primary sticky bottom-0 min-h-11"
        disabled={saving || !(filled || marked)}
        onClick={() => void finish()}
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
  onScenes,
  onList,
}: {
  onClose: () => void;
  onType: () => void;
  onAi: () => void;
  onScenes: () => void;
  onList: () => void;
}) {
  const { write, set } = useMemoMode();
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
        <button
          type="button"
          className={row}
          onClick={() => openSection(play.stageId, play.sectionId)}
          data-testid="tmemo-again"
        >
          <RubyText text={t("tmemo.again")} />
        </button>
      )}
      <button type="button" className={row} onClick={onScenes} data-testid="tmemo-to-scenes">
        <RubyText text={t("tmemo.scenes")} />
      </button>
      {playing && (
        <button type="button" className={row} onClick={onAi} data-testid="tmemo-ai">
          <RubyText text={t("tmemo.ai")} />
        </button>
      )}
      <button type="button" className={row} onClick={onList} data-testid="tmemo-list">
        <RubyText text={t("tmemo.toList")} />
      </button>
      <button
        type="button"
        className={row}
        aria-pressed={write}
        onClick={() => set({ write: !write })}
        data-testid="tmemo-write"
      >
        <RubyText text={t(write ? "tmemo.toVoice" : "tmemo.toWrite")} />
      </button>
      <p className="text-cocoa text-sm font-bold">
        <RubyText text={t("tmemo.menuHelp")} />
      </p>
    </Sheet>
  );
}
