import { useCallback, useEffect, useRef, useState } from "react";
import { liveAvailable, openLive, LiveError, type LiveConn, type LiveEvent } from "@/lib/ai/live";
import { playSfx } from "@/lib/audio";
import { targetsDialogueAudioControl } from "@/lib/dialogue-audio";
import { JIKO } from "@/lib/jiko/data";
import { hendySystem, SAVE_ANSWER_FN, type saveAnswerFn } from "@/lib/jiko/hendy";
import { dedupeReply, isFiller, type JikoTurn } from "@/lib/jiko/rules";
import { speakJa, stopSpeak } from "@/lib/speak";
import { speakText } from "@/lib/speak-text";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const BASE = import.meta.env.BASE_URL;

type Phase = "connecting" | "asking" | "listen" | "talking" | "reacting" | "manual";

/**
 * 待つ 時間（tomy さん 2026-12-15「発言に遮られたり途中で止まることがありました」）。
 * - HEARD_WAIT_MS: 聞きとった 文字（inputTranscription）は 生成の 終わり（turnComplete）より 遅れて 届く ことが ある。その 間 待つ。
 * - REPLY_WAIT_MS: 記録の 関数（save_answer）の あと、反応の 声が 次の 生成で 来る ことが ある。その 間 待つ。
 * - STUCK_MS: 相手から 何も 来ない まま 止まらない ように、これ だけ 待ったら 先へ 進める。
 */
export const HEARD_WAIT_MS = 1500;
export const REPLY_WAIT_MS = 3000;
export const STUCK_MS = 15_000;

/**
 * 自己紹介タイムの 1人分（先生の 端末。docs/design/17_自己紹介.md §3）。
 * ヘンディさん（Gemini Live・先生の キー）が 5つの 質問を 1つずつ 声と 文字で 聞き、学生が マイクで 答える。
 * ヘンディさんは 短く 反応して、答えを 記録の 関数（save_answer）で 送る。5つ 終わると onDone。
 * Live が 使えない（キーが 無い・つながらない・先生が 切った）ときは、先生が 自分で 質問する 形（記録は 準備の 文だけ）。
 *
 * 声の 順番（§3「声の 順番」）: ヘンディさんの 声を 最後まで 鳴らし終わってから マイクを 押せる ように する。
 * 答えの あとは、反応の 声が 鳴り終わり、遅れて 来る 文字も 届いてから 次の 質問を 送る（途中で 切らない）。
 *
 * 「声で 言う（1分）」（docs/design/04_ことばと読む補助.md §14）も この 部品を 使う。質問・指示文・記録の 関数・ヒントの 名前を 渡す
 * （渡さない ときは 自己紹介の 5つ）。
 */
export function JikoSession({
  name,
  hints,
  apiKey,
  useLive,
  fixedReaction,
  onDone,
  onCancel,
  questions = JIKO.questions,
  system,
  saveFn = SAVE_ANSWER_FN,
  hintLabel = "jiko.hintLabel",
  hintNone = "jiko.hintNone",
}: {
  name: string;
  /** 準備で 書いた 文（質問の id → 文）。「ヒントを 出す」で 出す。 */
  hints: Record<string, string> | null;
  apiKey: string;
  useLive: boolean;
  fixedReaction: boolean;
  onDone: (turns: JikoTurn[], live: boolean) => void;
  onCancel: () => void;
  /** 聞く 質問（はじめに 決めたら 変えない）。 */
  questions?: readonly { id: string; ask: string }[];
  /** ヘンディさんの 指示文（無ければ 自己紹介の 指示文）。 */
  system?: string;
  /** 記録の 関数。 */
  saveFn?: ReturnType<typeof saveAnswerFn>;
  /** 「ヒントを 出す」で 出す 物の 名前と、無い ときの 文。 */
  hintLabel?: UiKey;
  hintNone?: UiKey;
}) {
  const qs = questions;
  const canLive = useLive && liveAvailable(apiKey);
  const [phase, setPhase] = useState<Phase>(canLive ? "connecting" : "manual");
  const [index, setIndex] = useState(0);
  const [heard, setHeard] = useState("");
  const [reply, setReply] = useState("");
  const [hint, setHint] = useState(false);
  const [notice, setNotice] = useState<"fallback" | "unheard" | "dropped" | null>(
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
  /** 相手が まだ 生成して いるか（文字・声・関数が 来て、turn が まだ）。 */
  const genRef = useRef(false);
  /** 質問の 生成は 終わった。声が 鳴り終わったら マイクを 押せる ように する。 */
  const listenWhenQuiet = useRef(false);
  /** 答えの あとの turn が 来た 時刻（0 は まだ）。 */
  const turnAt = useRef(0);
  /** この 答えで 関数（save_answer）が 呼ばれたか。 */
  const toolSeen = useRef(false);
  /** 次の 質問に 進んだ あとに 遅れて 来た 文字を 入れる 先（前の 質問の id）。 */
  const lateTarget = useRef<string | null>(null);
  const settleTimer = useRef(0);
  const stuckTimer = useRef(0);

  const setPhaseBoth = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };
  const clearTimers = () => {
    window.clearTimeout(settleTimer.current);
    window.clearTimeout(stuckTimer.current);
  };

  const finish = useCallback(
    (live: boolean) => {
      if (ended.current) return;
      ended.current = true;
      clearTimers();
      conn.current?.close();
      conn.current = null;
      stopSpeak();
      onDone(turns.current, live);
    },
    [onDone],
  );

  /** 質問の 声が 鳴り終わったら（もう 鳴って いなければ すぐ）マイクを 押せる ように する。 */
  const listenAfterVoice = () => {
    if (phaseRef.current !== "asking") return;
    if (speakingRef.current) {
      listenWhenQuiet.current = true;
      return;
    }
    listenWhenQuiet.current = false;
    window.clearTimeout(stuckTimer.current);
    setPhaseBoth("listen");
  };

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
    clearTimers();
    if (phaseRef.current === "manual" || !conn.current) {
      speakJa(q.ask, { who: "hendy", ...(slow ? { rate: 0.7 } : {}) });
      return;
    }
    listenWhenQuiet.current = false;
    genRef.current = true;
    setPhaseBoth("asking");
    // 言い直しの ときは、鳴って いる 声を 止めてから 頼む
    conn.current.hush();
    conn.current.prompt(
      slow
        ? `Say the same question again, more slowly and clearly, then stop and wait: 「${speakText(q.ask)}」`
        : `Now ask question ${i + 1} exactly like this, in Japanese, then stop and wait: 「${speakText(q.ask)}」`,
    );
    // 何も 返って こない ときも 止まらない（マイクを 押せる ように する）
    stuckTimer.current = window.setTimeout(() => {
      if (phaseRef.current !== "asking" || indexRef.current !== i) return;
      listenWhenQuiet.current = false;
      setPhaseBoth("listen");
    }, STUCK_MS);
    // qs は 変わらない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** 答えを 記録して、次の 質問へ（聞こえて いなければ 同じ 質問の まま もう一度）。 */
  const finalize = useCallback(() => {
    clearTimers();
    turnAt.current = 0;
    const said = heardRef.current.trim() || savedRef.current?.trim() || "";
    // 「えーと」だけの 答えは 答えに ならないので、もう一度 聞く
    if (!said || (!savedRef.current?.trim() && isFiller(said))) {
      setNotice("unheard");
      setPhaseBoth("listen");
      return;
    }
    const i = indexRef.current;
    pushTurn(i);
    lateTarget.current = qs[i]!.id;
    window.setTimeout(() => {
      if (ended.current || phaseRef.current !== "reacting") return;
      if (i + 1 >= qs.length) finish(true);
      else ask(i + 1);
    }, 600);
    // qs は 変わらない
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask, finish]);

  /**
   * 答えの あと: 声が 鳴り終わる・生成が 終わる・遅れて 来る 文字と 反応が そろうまで 待ってから finalize。
   * 待ちすぎない（HEARD_WAIT_MS・REPLY_WAIT_MS）。
   */
  const settle = useCallback(() => {
    window.clearTimeout(settleTimer.current);
    if (phaseRef.current !== "reacting" || !turnAt.current) return;
    const since = Date.now() - turnAt.current;
    const busy = speakingRef.current || genRef.current;
    const needReply = toolSeen.current && !replyRef.current.trim() && since < REPLY_WAIT_MS;
    const needHeard = !heardRef.current.trim() && since < HEARD_WAIT_MS;
    if (busy || needReply || needHeard) {
      // 声が 鳴って いる 間は、鳴り終わりの 知らせ（speaking）でも 呼ばれる
      settleTimer.current = window.setTimeout(settle, 150);
      return;
    }
    finalize();
  }, [finalize]);

  const pushTurn = (i: number) => {
    turns.current = [
      ...turns.current.filter((x) => x.q !== qs[i]!.id),
      {
        q: qs[i]!.id,
        heard: heardRef.current.trim(),
        ...(savedRef.current ? { saved: savedRef.current.trim() } : {}),
        ...(replyRef.current.trim() ? { reply: dedupeReply(replyRef.current) } : {}),
      },
    ];
  };

  /** 次の 質問に 進んだ あとに 届いた 前の 答えの 文字・関数を、前の 答えに 足す。 */
  const addLate = (patch: { heard?: string; saved?: string }) => {
    const id = lateTarget.current;
    if (!id) return;
    turns.current = turns.current.map((x) =>
      x.q !== id
        ? x
        : {
            ...x,
            ...(patch.heard ? { heard: `${x.heard}${patch.heard}`.trim() } : {}),
            ...(patch.saved && !x.saved ? { saved: patch.saved.trim() } : {}),
          },
    );
  };

  const onEvent = useCallback(
    (e: LiveEvent) => {
      const p = phaseRef.current;
      if (e.type === "speaking") {
        speakingRef.current = e.on;
        if (e.on) return;
        if (p === "asking" && listenWhenQuiet.current) listenAfterVoice();
        else if (p === "reacting") settle();
      } else if (e.type === "heard") {
        if (p === "talking" || p === "reacting") {
          heardRef.current += e.text;
          setHeard(heardRef.current);
        } else addLate({ heard: e.text });
      } else if (e.type === "said") {
        genRef.current = true;
        if (p === "reacting") {
          replyRef.current += e.text;
          setReply(replyRef.current);
        }
      } else if (e.type === "tool") {
        if (e.name !== saveFn.name || typeof e.args.answer !== "string") return;
        if (p === "talking" || p === "reacting") {
          savedRef.current = e.args.answer;
          toolSeen.current = true;
          genRef.current = true;
        } else addLate({ saved: e.args.answer });
      } else if (e.type === "turn") {
        genRef.current = false;
        if (p === "asking") listenAfterVoice();
        else if (p === "reacting") {
          turnAt.current = Date.now();
          settle();
        }
      } else if (e.type === "closed") {
        // 切れた（時間切れ・goAway・ネット）。ここまでの 答えは 残し、先生が 質問する 形に する。
        // 止まった ように 見えない ように、切れた ことを 出して、質問を 読み上げる
        conn.current = null;
        clearTimers();
        speakingRef.current = false;
        setNotice("dropped");
        let i = indexRef.current;
        if (
          (p === "talking" || p === "reacting") &&
          (heardRef.current.trim() || savedRef.current)
        ) {
          pushTurn(i);
          i += 1;
        }
        setPhaseBoth("manual");
        if (i >= qs.length) finish(true);
        else ask(i);
      }
    },
    // qs は 変わらない
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ask, finish, settle],
  );

  useEffect(() => {
    if (!canLive) {
      const first = window.setTimeout(() => ask(0), 0);
      return () => window.clearTimeout(first);
    }
    let gone = false;
    openLive({
      apiKey,
      system: system ?? hendySystem(fixedReaction),
      voice: "Puck",
      functions: [saveFn],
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
    toolSeen.current = false;
    turnAt.current = 0;
    genRef.current = false;
    lateTarget.current = null;
    setHeard("");
    setPhaseBoth("talking");
    conn.current.talkStart();
  }, []);
  const micUp = useCallback(() => {
    if (phaseRef.current !== "talking" || !conn.current) return;
    setPhaseBoth("reacting");
    replyRef.current = "";
    setReply("");
    conn.current.talkEnd();
    // 何も 返って こない ときも 止まらない（そこまでの 文字で 進める・聞こえて いなければ もう一度）
    window.clearTimeout(stuckTimer.current);
    stuckTimer.current = window.setTimeout(() => {
      if (phaseRef.current !== "reacting") return;
      speakingRef.current = false;
      genRef.current = false;
      finalize();
    }, STUCK_MS);
  }, [finalize]);

  // スペースキーを 押して いる 間だけ 話す
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat || targetsDialogueAudioControl(e.target)) return;
      if ((e.target as HTMLElement | null)?.tagName === "INPUT") return;
      e.preventDefault();
      micDown();
    };
    const up = (e: KeyboardEvent) => {
      if (e.code !== "Space") return;
      if (targetsDialogueAudioControl(e.target) && phaseRef.current !== "talking") return;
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
            text={t(
              notice === "fallback"
                ? "jiko.sessionFallback"
                : notice === "dropped"
                  ? "jiko.sessionDropped"
                  : "jiko.sessionUnheard",
            )}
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
            <RubyText text={t(hintLabel)} />
          </span>
          <RubyText text={hints?.[q.id] || t(hintNone)} />
        </p>
      )}

      {(phase === "listen" || phase === "talking") && (
        <p
          className="text-center text-xl font-extrabold text-[#b45a0c]"
          data-testid="jiko-session-mic-near"
        >
          <span aria-hidden className="mr-1">
            📢
          </span>
          <RubyText text={t("jiko.micNear")} />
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
              // Live が 途中で 切れた ときは、切れる 前の 文字起こしを 消さない
              if (!turns.current.some((x) => x.q === q.id))
                turns.current = [...turns.current, { q: q.id, heard: "" }];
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
