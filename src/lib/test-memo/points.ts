import type { ListerEvents } from "@/lib/ai/live-list";
import { addPoint, patchMemo, useMemos, type Memo } from "@/lib/test-memo/memo";
import { t } from "@/lib/t";

/**
 * Gemini Live が 呼んだ 関数（1件 足す・直す・取り消す）を、メモの 一覧に する
 * （docs/design/35_オフラインの確認.md §5）。話しながらでも、あとから 録音を 聞かせても、ここを 通る。
 */
export interface Got {
  events: ListerEvents;
  /** この つなぎで 聞き始めた 所（録音の 中の ミリ秒）。 */
  base: number;
  /** どこまで 聞いたか（録音の 中の ミリ秒）。 */
  to: number;
  /** できた 件数。 */
  count: number;
  settled(): Promise<void>;
}
const join = (...a: string[]) => a.filter(Boolean).join(" ");

export function collect(
  tape: string,
  also: {
    onText?: (text: string) => void;
    onSpeech?: () => void;
    onNew?: (m: Memo) => void;
  } = {},
): Got {
  const made = new Map<number, Promise<Memo | null>>();
  // つなぎ直すと 番号が 1から 始まるので、つなぎごとに ずらす
  const keyOf = (key: number) => Math.round(got.base) * 1000 + key;
  const jobs: Promise<unknown>[] = [];
  const edit = (key: number, patch: (m: Memo) => Partial<Memo>) => {
    const one = made.get(keyOf(key));
    if (one) jobs.push(one.then((m) => m && patchMemo(m.id, patch)).catch(() => undefined));
  };
  const got: Got = {
    base: 0,
    to: 0,
    count: 0,
    settled: async () => {
      await Promise.allSettled(made.values());
      await Promise.allSettled(jobs);
    },
    events: {
      onText: also.onText,
      onSpeech: also.onSpeech,
      onPoint: (p) => {
        got.count += 1;
        const one = addPoint(tape, { ...p, ms: got.base + p.ms });
        made.set(keyOf(p.key), one);
        void one.then(
          (m) => m && also.onNew?.(m),
          () => undefined,
        );
      },
      onFix: (key, p) =>
        edit(key, () => ({
          ...(p.title ? { title: p.title } : {}),
          ...(p.want ? { want: p.want } : {}),
          ...(p.level ? { priority: p.level } : {}),
        })),
      onCancel: (key) => edit(key, () => ({ state: "gone" })),
      onSaid: (said, keys, at) => {
        got.to = got.base + at;
        for (const key of new Set(keys)) edit(key, (m) => ({ heard: join(m.heard, said) }));
        const to = got.to;
        jobs.push(
          patchMemo(tape, (m) => ({ heardTo: to, said: join(m.said ?? "", said) })).catch(
            () => undefined,
          ),
        );
      },
    },
  };
  return got;
}

/**
 * 録音を 1つ 聞きおわった あと。1件も できなければ、録音を 話した とおりの 文の メモと して 残す
 * （話した 物を だまって なくさない）。つけっぱなしの 間の 物だけは「やらない」へ 入れる（7日は もどせる）。
 */
export async function closeTape(
  id: string,
  got: Got,
  end: { whole: boolean; ms?: number; quiet?: boolean },
): Promise<void> {
  await got.settled();
  if (!end.whole) return;
  const tape = useMemos.getState().list.find((m) => m.id === id);
  if (!tape) return;
  const heardTo = end.ms ?? got.to;
  // とちゅうで 場面が 開き直された 録音は、長さが 入って いない
  const closed = { heardTo, ms: tape.ms || heardTo, open: false };
  if (tape.split || got.count) return patchMemo(id, closed);
  if (tape.auto && !tape.said && !tape.note && !tape.heard)
    return patchMemo(id, { ...closed, split: true });
  await patchMemo(id, (m) => ({
    ...closed,
    // 待って いる 間に 自分で 書いた 文は、上書きしない
    ...(m.heard ? {} : { heard: m.said || t("offline.silent") }),
    ...(end.quiet && !m.note && !m.heard ? { state: "gone" as const } : {}),
  }));
}
