import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { sayExactly } from "@/lib/ai/shacho-live";
import { norm } from "@/lib/meeting/match";
import { useGame } from "@/lib/store";
import { fill } from "@/lib/t";
import type { Serifu } from "@/lib/yoyaku";
import { useZoom, type ZoomWho } from "@/lib/yoyaku-store";
import { readMs, wait } from "@/ui/miseru/pace";
import type { Voice } from "@/ui/miseru/use-voice";

export interface SceneLine {
  who: Serifu["who"];
  text: string;
}
const onZoom = (who: string): who is ZoomWho => who === "yamamoto" || who === "ogawa";

/**
 * Zoomの 2人と ヘンディさんが 話す（1文ずつ 出して、話す 人の タイルを 光らせ、顔と うなずきを 変える）。
 * 新しい 話が 始まったら、前の 話は 止まる。play は おわりまで 話したら true。
 */
export function useScene() {
  const nickname = useGame((s) => s.profile.nickname);
  const vars = useMemo(() => ({ nickname }), [nickname]);
  const [you, setYou] = useState<string | null>(null);
  const [lines, setLines] = useState<SceneLine[]>([]);
  const [playing, setPlaying] = useState(false);
  const run = useRef(0);
  /** つながって いる 声（あれば、同じ 文を 声で 言う）。said = 声の AI が もう 言った 字。 */
  const voice = useRef<Voice | null>(null);
  const said = useRef("");

  const play = useCallback(
    async (say: readonly Serifu[], from: string | null = null): Promise<boolean> => {
      const id = ++run.current;
      setPlaying(true);
      setYou(from);
      setLines([]);
      const all: SceneLine[] = say.flatMap((s) =>
        s.lines.map((text) => ({ who: s.who, text: fill(text, vars) })),
      );
      if (voice.current?.status === "live") {
        const done = norm(said.current).raw;
        said.current = "";
        // ヘンディさんは 声の 役に いない
        const out = all.filter((l) => onZoom(l.who)).map((l) => l.text);
        if (out.length > 0 && !(done && out.every((l) => done.includes(norm(l).raw))))
          voice.current.say(sayExactly(out));
      }
      let shown = 0;
      for (const s of say) {
        const who = s.who;
        useZoom.setState((z) => ({
          talking: onZoom(who) ? who : "hendy",
          face: onZoom(who) && s.face ? { ...z.face, [who]: s.face } : z.face,
          nod: onZoom(who) && s.nod ? { ...z.nod, [who]: z.nod[who] + 1 } : z.nod,
        }));
        for (const line of s.lines) {
          shown += 1;
          setLines(all.slice(0, shown));
          await wait(readMs(line));
          if (run.current !== id) return false;
        }
      }
      useZoom.setState({ talking: null });
      setPlaying(false);
      return true;
    },
    [vars],
  );
  /** 途中の 話を 止める。 */
  const stop = useCallback(() => {
    run.current += 1;
    useZoom.setState({ talking: null });
    setPlaying(false);
  }, []);
  useEffect(
    () => () => {
      run.current += 1;
    },
    [],
  );
  return { you, lines, playing, play, stop, voice, said };
}
