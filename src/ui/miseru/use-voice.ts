import { useCallback, useEffect, useRef, useState } from "react";
import {
  openLive,
  LiveError,
  type LiveConn,
  type LiveEvent,
  type LiveFailReason,
} from "@/lib/ai/live";
import { targetsDialogueAudioControl } from "@/lib/dialogue-audio";
import { useSettings } from "@/lib/store";

/**
 * 声で 話す（Gemini Live。使う 人の キーだけ）。ページを 見せる ステージの 3つの 章で 同じ 物を 使う。
 * 相手が 言う 文は 端末で 決めて say() で 言って もらう。聞きとれない・切れた ときは、書いて 話せる。
 */
export type VoiceStatus = "off" | "connecting" | "live" | "error";
export type VoiceMic = "listen" | "talking" | "judging" | "partner";
export type VoiceError = LiveFailReason | "closed";

export interface VoiceOptions {
  system: () => string;
  voice: string;
  functions?: object[];
  /** 1回 話しおわった。heard = 学生の 言葉 ／ said = 相手の 声の 字 ／ told = 相手が 呼んだ told の id。 */
  onTurn: (heard: string, said: string, told: string[]) => void;
  onFace?: (expression: string) => void;
}

export interface Voice {
  status: VoiceStatus;
  error: VoiceError | null;
  mic: VoiceMic;
  heard: string;
  connect: () => Promise<void>;
  stop: () => void;
  toggle: () => void;
  say: (prompt: string) => void;
}

export function useVoice(opts: VoiceOptions): Voice {
  const [status, setStatus] = useState<VoiceStatus>("off");
  const [error, setError] = useState<VoiceError | null>(null);
  const [mic, setMicState] = useState<VoiceMic>("listen");
  const [heard, setHeard] = useState("");
  const live = useRef(opts);
  live.current = opts;
  const conn = useRef<LiveConn | null>(null);
  const micRef = useRef<VoiceMic>("listen");
  const buf = useRef({ heard: "", said: "", told: [] as string[] });
  const timer = useRef(0);
  const opening = useRef(0);

  const setMic = (m: VoiceMic) => {
    micRef.current = m;
    setMicState(m);
  };
  const stop = useCallback(() => {
    opening.current += 1;
    window.clearTimeout(timer.current);
    conn.current?.close();
    conn.current = null;
    setMic("listen");
    setStatus("off");
    setError(null);
  }, []);
  useEffect(
    () => () => {
      opening.current += 1;
      window.clearTimeout(timer.current);
      conn.current?.close();
      conn.current = null;
    },
    [],
  );

  const finish = useCallback(() => {
    if (micRef.current !== "judging") return;
    window.clearTimeout(timer.current);
    setMic("listen");
    const { heard: h, said, told } = buf.current;
    live.current.onTurn(h.trim(), said, told);
  }, []);

  const onEvent = useCallback(
    (e: LiveEvent) => {
      switch (e.type) {
        case "heard":
          buf.current.heard += e.text;
          setHeard(buf.current.heard);
          return;
        case "said":
          buf.current.said += e.text;
          return;
        case "tool":
          if (e.name === "told" && typeof e.args.factId === "string")
            buf.current.told.push(e.args.factId);
          if (e.name === "face" && typeof e.args.expression === "string")
            live.current.onFace?.(e.args.expression);
          return;
        case "turn":
          if (micRef.current === "judging") {
            // 聞きとった 字が 返事より あとに 届く ことが ある
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(finish, 500);
          } else if (micRef.current === "partner") setMic("listen");
          return;
        case "closed":
          window.clearTimeout(timer.current);
          conn.current = null;
          setMic("listen");
          setError("closed");
          setStatus("error");
          return;
        case "speaking":
          return;
      }
    },
    [finish],
  );

  const connect = useCallback(async () => {
    const id = ++opening.current;
    setError(null);
    setStatus("connecting");
    try {
      const c = await openLive({
        apiKey: useSettings.getState().geminiKey,
        system: live.current.system(),
        voice: live.current.voice,
        functions: live.current.functions,
        onEvent,
      });
      if (opening.current !== id) {
        c.close();
        return;
      }
      conn.current = c;
      setMic("listen");
      setStatus("live");
    } catch (e) {
      if (opening.current !== id) return;
      setError(e instanceof LiveError ? e.reason : "network");
      setStatus("error");
    }
  }, [onEvent]);

  const talkStart = useCallback(() => {
    if (!conn.current || micRef.current === "talking" || micRef.current === "judging") return;
    buf.current = { heard: "", said: "", told: [] };
    setHeard("");
    conn.current.talkStart();
    setMic("talking");
  }, []);
  const talkEnd = useCallback(() => {
    if (!conn.current || micRef.current !== "talking") return;
    conn.current.talkEnd();
    setMic("judging");
    // 返事が 来ない ときも 止まらない ように
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(finish, 9000);
  }, [finish]);
  const toggle = useCallback(
    () => (micRef.current === "talking" ? talkEnd() : talkStart()),
    [talkEnd, talkStart],
  );
  const say = useCallback((prompt: string) => {
    if (!conn.current) return;
    setMic("partner");
    conn.current.prompt(prompt);
  }, []);

  // スペースを 押して いる 間だけ 話す（ほかの 会話の 画面と 同じ）
  useEffect(() => {
    if (status !== "live") return;
    const skip = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      return e.key !== " " || tag === "INPUT" || tag === "TEXTAREA";
    };
    const down = (e: KeyboardEvent) => {
      if (skip(e) || targetsDialogueAudioControl(e.target)) return;
      e.preventDefault();
      e.stopPropagation();
      if (!e.repeat) talkStart();
    };
    const up = (e: KeyboardEvent) => {
      if (skip(e)) return;
      if (targetsDialogueAudioControl(e.target) && micRef.current !== "talking") return;
      e.preventDefault();
      e.stopPropagation();
      talkEnd();
    };
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
    };
  }, [status, talkStart, talkEnd]);

  return { status, error, mic, heard, connect, stop, toggle, say };
}
