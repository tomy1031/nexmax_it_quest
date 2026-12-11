/**
 * 作る役と 聞く役を 交互に まわす。だめだった 文だけ、読ませ方を 変えて 作り直す。
 * Gemini を 呼ぶ 所は 外から 渡す（テストでは 作り物に 差しかえる）。
 */
import { checkPcm, judgeBatch, soundKana, type Ask, type Verdict } from "./judge.ts";
import type { VoiceLine } from "./lines.ts";
import { isAuth, isQuota } from "./live.ts";
import { pcmToWavBytes } from "../../src/lib/listening/wav.ts";

export interface Made {
  line: VoiceLine;
  pcm: Uint8Array;
  verdict: Verdict;
  tries: number;
}

export interface MakeResult {
  passed: Made[];
  /** 作り直しても 合格しなかった 文（アプリには 入れない。人が 聞いて 決める）。 */
  failed: { line: VoiceLine; reasons: string[]; pcm?: Uint8Array; heard?: string }[];
  /** 時間や 回数の 上限で 手を つけられなかった 文（もう 一度 動かせば 続きから 作る）。 */
  left: VoiceLine[];
  stopped?: string;
}

export interface MakeDeps {
  speak: (voice: string, text: string) => Promise<Uint8Array>;
  ask: Ask;
  judgeName?: () => string;
  now?: () => number;
  log?: (s: string) => void;
}

/** 1回の 判定で まとめて 聞かせる 数。 */
export const BATCH = 6;
export const MAX_TRIES = 3;

/**
 * 何回目かで 読ませ方を 変える。
 * 1回目 = そのまま。2回目 =「」で 囲む（話しかけと 取りちがえて 返事を するのを ふせぐ）。
 * 3回目 = 読みを かなで 渡す（漢字の 読みまちがいを ふせぐ）。
 */
export function textForTry(line: VoiceLine, n: number): string {
  if (n <= 1) return line.spoken;
  if (n === 2 || !line.kana) return `「${line.spoken}」`;
  return line.kana;
}

export async function makeVoices(
  lines: readonly VoiceLine[],
  deps: MakeDeps,
  opts: { deadline?: number } = {},
): Promise<MakeResult> {
  const now = deps.now ?? Date.now;
  const log = deps.log ?? (() => undefined);
  const out: MakeResult = { passed: [], failed: [], left: [] };

  for (let at = 0; at < lines.length; at += BATCH) {
    let todo = lines.slice(at, at + BATCH);
    const last = new Map<string, { reasons: string[]; pcm?: Uint8Array; heard?: string }>();
    try {
      for (let n = 1; n <= MAX_TRIES && todo.length > 0; n += 1) {
        if (opts.deadline !== undefined && now() > opts.deadline) {
          out.stopped = "時間の 上限に なった";
          break;
        }
        const heardable: { line: VoiceLine; pcm: Uint8Array }[] = [];
        for (const line of todo) {
          try {
            const pcm = await deps.speak(line.voice, textForTry(line, n));
            const reasons = checkPcm(pcm, [...soundKana(line.kana ?? line.spoken)].length);
            last.set(line.id, { reasons, pcm });
            if (reasons.length === 0) heardable.push({ line, pcm });
          } catch (e) {
            if (isQuota(e) || isAuth(e)) throw e;
            last.set(line.id, { reasons: [`作れなかった: ${String(e).slice(0, 160)}`] });
          }
        }
        const verdicts = heardable.length
          ? await judgeBatch(
              heardable.map(({ line, pcm }) => ({
                line,
                sound: { data: pcmToWavBytes(pcm), mime: "audio/wav" },
              })),
              deps.ask,
              deps.judgeName,
            )
          : [];
        heardable.forEach(({ line, pcm }, i) => {
          const verdict = verdicts[i]!;
          if (verdict.ok) {
            out.passed.push({ line, pcm, verdict, tries: n });
            last.delete(line.id);
            log(`合格 ${line.id} ${line.voice} ${line.text}`);
          } else last.set(line.id, { reasons: verdict.reasons, pcm, heard: verdict.heard });
        });
        todo = todo.filter((l) => last.has(l.id));
        for (const l of todo)
          log(`${n}回目 不合格 ${l.id} ${l.text} — ${last.get(l.id)!.reasons.join("・")}`);
      }
    } catch (e) {
      // 回数の 上限や、聞く役が 使えない とき。確かめて いない 音は 入れず、ここまでの 分を 残して 止める
      out.stopped = isQuota(e)
        ? "Gemini の 回数の 上限に なった"
        : `Gemini が 使えなかった: ${String(e).slice(0, 300)}`;
    }
    if (out.stopped) {
      const done = new Set(out.passed.map((p) => p.line.id));
      out.left = lines.slice(at).filter((l) => !done.has(l.id));
      return out;
    }
    for (const l of todo) out.failed.push({ line: l, ...last.get(l.id)! });
  }
  return out;
}
