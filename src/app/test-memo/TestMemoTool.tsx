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
  visible,
  whereNow,
  type Memo,
} from "@/lib/test-memo/memo";
import { canHear, hearLive, termsOf, type Hearing } from "@/lib/ai/live-hear";
import { shareMic } from "@/lib/test-memo/share-mic";
import { quitTalk, startTalk, stopTalk, useTalk, wasListening } from "@/lib/test-memo/talk";
import { answerWhere } from "@/lib/test-memo/where-link";
import { useAuth } from "@/lib/auth";
import { useSettings } from "@/lib/store";
import { syncMemos, watchSync } from "@/lib/test-memo/sync";
import { dictationHint } from "@/lib/test-memo/dictation";
import { openMic } from "@/lib/test-memo/recorder";
import { nextSection, openSection, skipNow, skipTarget } from "@/lib/test-memo/skip";
import { t, type UiKey } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import { GlossOff } from "@/ui/GlossOff";
import { RubyText } from "@/ui/RubyText";

/** 話して いる 間に 出す 文字の 数（新しい 方）。 */
const LIVE_TAIL = 60;
/** 知らせを 出して おく 長さ。 */
const HINT_MS = 7000;
const WAIT_TEXT = (wait: "now" | "later"): UiKey =>
  wait === "now"
    ? "tmemo.writing"
    : useSettings.getState().geminiKey.trim()
      ? "tmemo.writeLater"
      : "tmemo.writeNoKey";
const SIZE = 56;
/** 大きい ボタンの 下の 小さい ボタン（2つ）の 分。 */
const BELOW = 130;

interface TypingOn {
  memo: Memo;
  noMic: boolean;
  shot: Promise<void>;
}

/**
 * 遊びながら 取る メモの ボタン（管理者だけ。docs/design/35_オフラインの確認.md §4）。
 * 1回 押すと、いまの 画面を 撮って 聞き始める。もう 1回 押すまで 続く（つけっぱなしで よい）。ゲームは 止めない。
 */
export function TestMemoTool() {
  const [box] = useState(() => {
    const el = document.createElement("div");
    el.setAttribute("data-test-memo", "");
    return el;
  });
  const [typing, setTyping] = useState<TypingOn | null>(null);
  const { step, since, live, text: saying, note } = useTalk();
  const [sheet, setSheet] = useState<"menu" | "ai" | "scenes" | "list" | null>(null);
  const [trouble, setTrouble] = useState(false);
  // 20こ たまる たびに、ファイルに する ことを すすめる
  const many = useMemos((s) => {
    const n = visible(s.list).filter((m) => !m.savedAt && !m.sent && stateOf(m) === "todo").length;
    return n > 0 && n % 20 === 0;
  });
  const busy = useRef(false);
  // 残した すぐ あとに「直す」を 押すと、絵が まだ できて いない ことが ある
  const lastShot = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    document.body.appendChild(box);
    testMode.debug = true;
    void loadMemos();
    const unwatch = watchSync();
    const unshare = shareMic();
    const unanswer = answerWhere();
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
      unshare();
      unanswer();
      quitTalk();
      busyMemos.clear();
    };
  }, [box]);

  const begin = useCallback(async (typing: boolean, again = false) => {
    if (busy.current) return;
    busy.current = true;
    useTalk.setState({ note: null });
    setTrouble(false);
    try {
      if (!typing) {
        const noMic = await startTalk(again);
        // マイクが 使えない 端末では、書く 形に する
        if (noMic) {
          lastShot.current = noMic.shot;
          setTyping({ ...noMic, noMic: true });
        }
        return;
      }
      const id = newMemoId();
      busyMemos.add(id);
      const { memo, shot } = await startMemo({ id, where: whereNow() });
      lastShot.current = shot;
      setTyping({ memo, noMic: false, shot });
    } catch {
      // 端末に 残せない（空きが 無い など）
      setTrouble(true);
    } finally {
      busy.current = false;
    }
  }, []);

  // つけっぱなしの とちゅうで 場面を 開き直したら、そのまま 続ける
  useEffect(() => {
    if (!wasListening() || !canHear(useSettings.getState().geminiKey)) return;
    const timer = window.setTimeout(() => void begin(false, true), 300);
    return () => window.clearTimeout(timer);
  }, [begin]);

  // つけっぱなしでも 画面の じゃまに ならない ように、知らせは 少しの 間だけ 出す
  const hint = step === "recording" ? `${since}-${live}` : "";
  const [hidden, setHidden] = useState("");
  useEffect(() => {
    if (!hint) return;
    const timer = window.setTimeout(() => setHidden(hint), HINT_MS);
    return () => window.clearTimeout(timer);
  }, [hint]);
  useEffect(() => {
    if (!saying) return;
    const timer = window.setTimeout(() => useTalk.setState({ text: "" }), HINT_MS);
    return () => window.clearTimeout(timer);
  }, [saying]);

  useEffect(() => {
    if (!note || note.wait === "now") return;
    const timer = window.setTimeout(
      () => useTalk.setState((s) => (s.note === note ? { note: null } : {})),
      note.text ? 8000 : 6000,
    );
    return () => window.clearTimeout(timer);
  }, [note]);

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
  const press = useCallback(() => {
    if (step === "recording") void stopTalk();
    else if (step === "idle" && !typing) void begin(write);
  }, [begin, step, typing, write]);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key !== "F8" || e.repeat) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      press();
    };
    window.addEventListener("keydown", down, true);
    return () => window.removeEventListener("keydown", down, true);
  }, [press]);

  return createPortal(
    <GlossOff>
      <Floating
        step={typing ? "typing" : step}
        onMain={press}
        onMenu={() => setSheet("menu")}
        note={
          trouble ? (
            <Bubble>
              <span data-testid="tmemo-trouble">
                <RubyText text={t("tmemo.trouble")} />
              </span>
            </Bubble>
          ) : step === "recording" && (saying || (!note && hidden !== hint)) ? (
            <Bubble>
              <span className="text-left" data-testid="tmemo-live">
                {saying ? (
                  saying.slice(-LIVE_TAIL)
                ) : (
                  <RubyText text={t(live ? "tmemo.hearFirst" : "tmemo.onlyRec")} />
                )}
              </span>
            </Bubble>
          ) : note ? (
            <Bubble>
              <span className="text-left" data-testid="tmemo-saved">
                <RubyText text={t("tmemo.saved", { n: note.no })} />
                {note.text && (
                  <span className="block text-xs" data-testid="tmemo-words">
                    {note.text}
                  </span>
                )}
                {note.wait && (
                  <span className="block text-xs" data-testid="tmemo-wait">
                    <RubyText text={t(WAIT_TEXT(note.wait))} />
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
                  const memo = useMemos.getState().list.find((m) => m.id === note.id);
                  useTalk.setState({ note: null });
                  if (!memo) return;
                  busyMemos.add(memo.id);
                  setTyping({ memo, noMic: false, shot: lastShot.current });
                }}
              >
                <RubyText text={t("tmemo.fix")} />
              </button>
              <button
                type="button"
                className="min-h-9 shrink-0 rounded-lg bg-white/20 px-2 underline"
                data-testid="tmemo-undo"
                onClick={() => {
                  void patchMemo(note.id, { state: "gone" });
                  useTalk.setState({ note: null });
                }}
              >
                <RubyText text={t("tmemo.undo")} />
              </button>
            </Bubble>
          ) : null
        }
      />
      {typing && (
        <Typing
          memo={typing.memo}
          shot={typing.shot}
          noMic={typing.noMic}
          onSave={async (words, marked) => {
            const { id, no } = typing.memo;
            await patchMemo(id, { ...words, open: false });
            if (marked) await putShot(id, 0, marked);
            busyMemos.delete(id);
            useTalk.setState({ note: { id, no, text: "", wait: null } });
            setTyping(null);
            void syncMemos();
          }}
          onCancel={() => {
            const { id, open } = typing.memo;
            busyMemos.delete(id);
            // 新しく 書き始めた 物だけ 消す（前から ある メモは、文を 空に した だけ）
            if (open) void deleteMemo(id);
            else void patchMemo(id, { note: "", heard: "" });
            setTyping(null);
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
  step,
  onMain,
  onMenu,
  note,
}: {
  step: "idle" | "starting" | "recording" | "typing";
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
  const recording = step === "recording";
  const { since, live, count } = useTalk();
  return (
    <div
      className="fixed z-[2000] flex touch-none flex-col items-center gap-1 select-none"
      style={{ ...at, width: SIZE }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      data-testid="tmemo"
      data-step={step}
    >
      <button
        type="button"
        aria-label={t(recording ? "tmemo.stop" : write ? "tmemo.type" : "tmemo.start")}
        disabled={step === "starting" || step === "typing"}
        onClick={press(onMain)}
        className={`btn ${recording ? "btn-coral" : "btn-primary"} h-14 min-h-0 w-14 min-w-0 border-2 border-white p-0`}
        data-testid="tmemo-main"
      >
        {recording ? <StopIcon /> : write ? <PenIcon /> : <MicIcon />}
      </button>
      {recording && <Clock since={since} />}
      {recording && live && (
        <span
          className="rounded-full bg-[#0b6b3a] px-2 text-sm font-extrabold whitespace-nowrap text-white tabular-nums"
          role="status"
          aria-label={t("tmemo.hearing", { n: count })}
          data-testid="tmemo-count"
        >
          <RubyText text={t("tmemo.count", { n: count })} />
        </span>
      )}
      {
        <button
          type="button"
          aria-label={t("tmemo.menu")}
          onClick={press(onMenu)}
          className="btn btn-sub h-9 min-h-0 w-12 min-w-0 border-2 border-white p-0"
          data-testid="tmemo-menu"
        >
          <DotsIcon />
        </button>
      }
      {playing && canSkip && (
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

type Words = Partial<Pick<Memo, "note" | "heard" | "title" | "want">>;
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
  onSave: (words: Words, marked: Blob | null) => Promise<void>;
  onCancel: () => void;
}) {
  const { id } = memo;
  // 声の メモを 直す ときは、声を 文字に した 文を 直す
  const point = Boolean(memo.title);
  const voice = Boolean(memo.audioType) && !point;
  const [text, setText] = useState(
    point ? [memo.title, memo.want].join("\n") : voice ? memo.heard : memo.note,
  );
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
    (now: string): Words =>
      // AI が 1件に した 物は、1行目が 見出し、つぎから「どう したいか」
      point && now.trim()
        ? {
            title: now.trim().split("\n")[0],
            want: now.trim().split("\n").slice(1).join("\n"),
            ...(picks.length ? { note: noteOf(picks, "") } : {}),
          }
        : voice
          ? {
              ...(now.trim() ? { heard: now.trim() } : {}),
              ...(picks.length ? { note: noteOf(picks, "") } : {}),
            }
          : { note: noteOf(picks, now) },
    [picks, point, voice],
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
