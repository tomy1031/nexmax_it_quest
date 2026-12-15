import { useCallback, useEffect, useRef, useState } from "react";
import { liveAvailable, openLive, LiveError, type LiveConn, type LiveEvent } from "@/lib/ai/live";
import { playSfx } from "@/lib/audio";
import { JIKO } from "@/lib/jiko/data";
import { hendySystem, SAVE_ANSWER_FN } from "@/lib/jiko/hendy";
import { dedupeReply, isFiller, type JikoTurn } from "@/lib/jiko/rules";
import { speakJa, stopSpeak } from "@/lib/speak";
import { speakText } from "@/lib/speak-text";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const BASE = import.meta.env.BASE_URL;

type Phase = "connecting" | "asking" | "listen" | "talking" | "reacting" | "manual";

/**
 * 自己紹介タイムの 1人分（先生の 端末。docs/design/17_自己紹介.md §3）。
 * ヘンディさん（Gemini Live・先生の キー）が 5つの 質問を 1つずつ 声と 文字で 聞き、学生が マイクで 答える。
 * ヘンディさんは 短く 反応して、答えを 記録の 関数（save_answer）で 送る。5つ 終わると onDone。
 * Live が 使えない（キーが 無い・つながらない・先生が 切った）ときは、先生が 自分で 質問する 形（記録は 準備の 文だけ）。
 */
export function JikoSession({
  name,
  hints,
  apiKey,
  useLive,
  fixedReaction,
  onDone,
  onCancel,
}: {
  name: string;
  /** 準備で 書いた 文（質問の id → 文）。「ヒントを 出す」で 出す。 */
  hints: Record<string, string> | null;
  apiKey: string;
  useLive: boolean;
  fixedReaction: boolean;
  onDone: (turns: JikoTurn[], live: boolean) => void;
  onCancel: () => void;
}) {
  const qs = JIKO.questions;
  const canLive = useLive && liveAvailable(apiKey);
  const [phase, setPhase] = useState<Phase>(canLive ? "connecting" : "manual");
  const [index, setIndex] = useState(0);
  const [heard, setHeard] = useState("");
  const [reply, setReply] = useState("");
  const [hint, setHint] = useState(false);
  const [notice, setNotice] = useState<"fallback" | "unheard" | null>(
    useLive && !canLive ? "fallback" : null,
  );
  const conn = useRef<LiveConn | null>(null);
  const phaseRef = useRef<Phase>(phase);
  const indexRef = useRef(0);
  const heardRef = useRef("");
  const savedRef = useRef<string | undefined>(undefined);
  const replyRef = useRef("");
  const turns = useRef<JikoTurn[]>([]);
  const ended = useRef(false);
  /** ヘンディさんの 声が 鳴って いるか。 */
  const speakingRef = useRef(false);
  /** 今の 答えを もう 片づけたか（同じ 答えで 2回 進まない ため）。 */
  const settledRef = useRef(true);
  const settleTimer = useRef<number | undefined>(undefined);
  const watchdog = useRef<number | undefined>(undefined);

  const setPhaseBoth = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };

  const finish = useCallback(
    (live: boolean) => {
      if (ended.current) return;
      ended.current = true;
      conn.current?.close();
      conn.current = null;
      stopSpeak();
      onDone(turns.current, live);
    },
    [onDone],
  );

  /** i 番目の 質問を ヘンディさんに 言って もらう（slow なら ゆっくり 言い直す）。 */
  const ask = useCallback((i: number, slow = false) => {
    const q = qs[i]!;
    indexRef.current = i;
    setIndex(i);
    setHint(false);
    heardRef.current = "";
    savedRef.current = undefined;
    replyRef.current = "";
    setHeard("");
    setReply("");
    if (phaseRef.current === "manual" || !conn.current) {
      speakJa(q.ask, { who: "hendy", ...(slow ? { rate: 0.7 } : {}) });
      return;
    }
    setPhaseBoth("asking");
    conn.current.prompt(
      slow
        ? `Say the same question again, more slowly and clearly, then stop and wait: 「${speakText(q.ask)}」`
        : `Now ask question ${i + 1} exactly like this, in Japanese, then stop and wait: 「${speakText(q.ask)}」`,
    );
    // qs は 変わらない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearTimers = () => {
    window.clearTimeout(settleTimer.current);
    window.clearTimeout(watchdog.current);
  };

  /**
   * 1つの 答えを 片づける（記録して 次の 質問へ、または 聞きなおす）。
   * 本物の Gemini Live では、save_answer の すぐ あとに ターンの 区切りが 来て、反応の 声は その あとに 届く
   * （区切りが 来ない ことも ある。scripts/hendy_probe.ts で 確かめた）。なので 区切りでは なく、
   * 反応の 声が 鳴り おわった ときに 片づける。何も 返って こない（えーと・無音）ときは 見張りの 時計で 片づける。
   */
  const settle = useCallback(() => {
    if (settledRef.current || phaseRef.current !== "reacting") return;
    settledRef.current = true;
    clearTimers();
    const heardText = heardRef.current.trim();
    const saved = savedRef.current?.trim();
    if ((!heardText && !saved) || (!saved && isFiller(heardText))) {
      // 聞こえなかった・「えーと」だけの ときは 同じ 質問の まま、もう一度 話して もらう
      setNotice("unheard");
      setPhaseBoth("listen");
      return;
    }
    const i = indexRef.current;
    turns.current = [
      ...turns.current.filter((x) => x.q !== qs[i]!.id),
      {
        q: qs[i]!.id,
        heard: heardText,
        ...(saved ? { saved } : {}),
        ...(replyRef.current.trim() ? { reply: dedupeReply(replyRef.current) } : {}),
      },
    ];
    window.setTimeout(() => {
      if (ended.current) return;
      if (i + 1 >= qs.length) finish(true);
      else ask(i + 1);
    }, 1200);
    // qs は 変わらない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask, finish]);

  /** 反応の 声が 鳴り おわって 少し たったら 片づける（まだ 続きが 届く ことが あるので 少し 待つ）。 */
  const settleSoon = useCallback(() => {
    window.clearTimeout(settleTimer.current);
    settleTimer.current = window.setTimeout(() => {
      if (!speakingRef.current) settle();
    }, 700);
  }, [settle]);

  const onEvent = useCallback(
    (e: LiveEvent) => {
      if (e.type === "heard") {
        heardRef.current += e.text;
        setHeard(heardRef.current);
      } else if (e.type === "said") {
        if (phaseRef.current === "reacting") {
          replyRef.current += e.text;
          setReply(replyRef.current);
          window.clearTimeout(settleTimer.current);
        }
      } else if (e.type === "speaking") {
        speakingRef.current = e.on;
        if (e.on) window.clearTimeout(settleTimer.current);
        else if (phaseRef.current === "reacting" && replyRef.current.trim()) settleSoon();
      } else if (e.type === "tool") {
        // 同じ 答えで 何回も 呼ばれる ことが ある。最後の 1つを 使う
        if (e.name === SAVE_ANSWER_FN.name && typeof e.args.answer === "string")
          savedRef.current = e.args.answer;
      } else if (e.type === "turn") {
        if (phaseRef.current === "asking") setPhaseBoth("listen");
        // save_answer だけの ターンの 区切りでは 片づけない（反応の 声が まだ 来て いない）
        else if (phaseRef.current === "reacting" && replyRef.current.trim()) settleSoon();
      } else if (e.type === "closed") {
        // 切れたら 先生が 質問する 形に する（ここまでの 文字起こしは 残す）
        clearTimers();
        conn.current = null;
        setNotice("fallback");
        setPhaseBoth("manual");
      }
    },
    [settleSoon],
  );

  useEffect(() => {
    if (!canLive) {
      const first = window.setTimeout(() => ask(0), 0);
      return () => window.clearTimeout(first);
    }
    let gone = false;
    openLive({
      apiKey,
      system: hendySystem(fixedReaction),
      voice: "Puck",
      functions: [SAVE_ANSWER_FN],
      onEvent,
    })
      .then((c) => {
        if (gone) {
          c.close();
          return;
        }
        conn.current = c;
        ask(0);
      })
      .catch((err: unknown) => {
        if (gone) return;
        // つながらない（キー・マイク・モデル・ネット）ときは、どれでも 先生が 質問する 形に する
        if (!(err instanceof LiveError)) console.warn(err);
        setNotice("fallback");
        setPhaseBoth("manual");
        ask(0);
      });
    return () => {
      gone = true;
      clearTimers();
      conn.current?.close();
      conn.current = null;
      stopSpeak();
    };
    // はじめに 1回だけ つなぐ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const micDown = useCallback(() => {
    if (phaseRef.current !== "listen" || !conn.current) return;
    setNotice(null);
    heardRef.current = "";
    savedRef.current = undefined;
    setHeard("");
    setPhaseBoth("talking");
    conn.current.talkStart();
  }, []);
  const micUp = useCallback(() => {
    if (phaseRef.current !== "talking" || !conn.current) return;
    setPhaseBoth("reacting");
    replyRef.current = "";
    setReply("");
    settledRef.current = false;
    conn.current.talkEnd();
    // 何も 返って こない（「えーと」・無音で ヘンディさんが だまる）ときの 見張り
    window.clearTimeout(watchdog.current);
    watchdog.current = window.setTimeout(() => {
      if (speakingRef.current) settleSoon();
      else settle();
    }, 8000);
  }, [settle, settleSoon]);

  // スペースキーを 押して いる 間だけ 話す
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      if ((e.target as HTMLElement | null)?.tagName === "INPUT") return;
      e.preventDefault();
      micDown();
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      e.preventDefault();
      micUp();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, [micDown, micUp]);

  const q = qs[index]!;
  const manual = phase === "manual";

  return (
    <div
      className="flex h-full min-h-0 flex-col gap-3"
      data-testid="jiko-session"
      data-phase={phase}
    >
      <div
        className="flex items-center gap-2"
        aria-label={t("jiko.qNo", { n: index + 1, total: qs.length })}
      >
        {qs.map((x, i) => (
          <span
            key={x.id}
            className={`h-4 flex-1 rounded-full ${i < index ? "bg-[#2f9e6e]" : i === index ? "bg-[#d9772b]" : "bg-[#efe3cc]"}`}
          />
        ))}
      </div>
      {notice && (
        <p
          className="rounded-xl bg-[#fff1dc] px-3 py-1.5 text-base font-extrabold text-[#b45a0c]"
          data-testid={`jiko-session-${notice}`}
        >
          <RubyText
            text={t(notice === "fallback" ? "jiko.sessionFallback" : "jiko.sessionUnheard")}
          />
        </p>
      )}
      <div className="flex items-start gap-4">
        <img
          src={`${BASE}img/people/hendy.webp`}
          alt=""
          className={`h-28 w-28 shrink-0 rounded-full border-4 border-white bg-[#cfe6f7] object-cover shadow-lg ${phase === "asking" || phase === "reacting" ? "bob" : ""}`}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p
            className="rounded-3xl rounded-tl-md bg-white px-5 py-3 text-3xl leading-snug font-extrabold shadow"
            data-testid="jiko-session-question"
          >
            <RubyText text={q.ask} />
          </p>
          {reply && (
            <p
              className="rounded-2xl bg-[#eef6ff] px-4 py-2 text-xl font-bold"
              data-testid="jiko-session-reply"
            >
              <RubyText text={reply} />
            </p>
          )}
        </div>
      </div>

      <div className="flex min-h-[5.5rem] items-center gap-4 rounded-3xl border-[3px] border-dashed border-[#e6d4b3] bg-white/80 px-5 py-3">
        <span className="text-4xl" aria-hidden>
          🙋
        </span>
        <div className="flex min-w-0 flex-col">
          <span className="text-cocoa text-sm font-extrabold">
            <RubyText text={t("jiko.sessionHeard", { name })} />
          </span>
          <span className="text-2xl font-bold" data-testid="jiko-session-heard">
            {manual ? (
              <RubyText text={t("jiko.sessionManualHelp")} />
            ) : (
              <RubyText text={heard || (phase === "talking" ? "…" : "")} />
            )}
          </span>
        </div>
      </div>

      {hint && (
        <p
          className="pop rounded-2xl border-[3px] border-[#f0b77a] bg-[#fff8ec] px-4 py-2 text-2xl font-extrabold"
          data-testid="jiko-session-hint"
        >
          <span className="text-cocoa mr-2 text-sm">
            <RubyText text={t("jiko.hintLabel")} />
          </span>
          <RubyText text={hints?.[q.id] || t("jiko.hintNone")} />
        </p>
      )}

      <div className="mt-auto flex flex-wrap items-center justify-center gap-3">
        {!manual && (
          <button
            type="button"
            className={`btn min-h-16 px-8 text-2xl ${phase === "talking" ? "btn-coral" : "btn-primary"}`}
            disabled={phase !== "listen" && phase !== "talking"}
            onPointerDown={(e) => {
              e.preventDefault();
              if (phaseRef.current === "talking") micUp();
              else micDown();
            }}
            data-testid="jiko-session-mic"
            data-phase={phase}
          >
            <RubyText
              text={t(
                phase === "talking"
                  ? "jiko.micStop"
                  : phase === "listen"
                    ? "jiko.micStart"
                    : phase === "connecting"
                      ? "jiko.micConnecting"
                      : "jiko.micWait",
              )}
            />
          </button>
        )}
        {manual && (
          <button
            type="button"
            className="btn btn-primary min-h-16 px-8 text-2xl"
            onClick={() => {
              turns.current = [
                ...turns.current.filter((x) => x.q !== q.id),
                { q: q.id, heard: "" },
              ];
              if (index + 1 >= qs.length) finish(false);
              else ask(index + 1);
            }}
            data-testid="jiko-session-next"
          >
            <RubyText text={t(index + 1 >= qs.length ? "jiko.sessionEnd" : "jiko.sessionNext")} />
          </button>
        )}
        <button
          type="button"
          className="btn btn-sky px-5 py-3 text-lg"
          disabled={phase === "connecting" || phase === "talking" || phase === "reacting"}
          onClick={() => ask(index, true)}
          data-testid="jiko-session-again"
        >
          <RubyText text={t("jiko.again")} />
        </button>
        <button
          type="button"
          className="btn btn-gold px-5 py-3 text-lg"
          onClick={() => {
            playSfx("card");
            setHint((h) => !h);
          }}
          data-testid="jiko-session-hint-btn"
        >
          <RubyText text={t("jiko.hint")} />
        </button>
        <button
          type="button"
          className="btn btn-sub px-4 py-3"
          onClick={() => {
            ended.current = true;
            conn.current?.close();
            conn.current = null;
            stopSpeak();
            onCancel();
          }}
          data-testid="jiko-session-cancel"
        >
          <RubyText text={t("jiko.sessionCancel")} />
        </button>
      </div>
    </div>
  );
}
