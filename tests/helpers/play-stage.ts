import type { Beat, StageFile } from "@/content/schema";
import { fill } from "@/lib/t";

// runner は ブラウザの window.setTimeout を 使う（テストは node で 動くので、同じ 物を 置く）
(globalThis as unknown as { window: typeof globalThis }).window ??= globalThis;

export interface PlayOptions {
  /** この 場面だけ 遊ぶ（無ければ はじめから 終わりまで）。 */
  section?: string;
  /** hanasu の id ごとの 答え（何回も 聞かれたら 順に 使う。無くなったら「つぎへ 進む」）。 */
  say?: Record<string, string | string[]>;
  /** パネル（id か id:mode）を 閉じる 前に すること（変数を 入れる など）。 */
  panels?: Record<string, () => Record<string, string> | void>;
  /** はじめの 変数。 */
  vars?: Record<string, string>;
  /** 選ぶ 問題で 押す 番号（無ければ、はじめの 正しい 物）。 */
  pick?: Record<string, number>;
  /** wait が 待つ 合図の 前に、先に 出す 合図（まちがえた 道を 通る）。 */
  before?: Record<string, string>;
}

/**
 * 台本を 本物の runner で 最後まで 進めて、出た 文を 順に 返す（画面と 3D は 出さない）。
 * 選ぶ 問題は 正しい 物を 選び、画面は すぐ 閉じる。自分の ことばで 答える 所（hanasu）は say の 文を 送る。
 */
export async function playStage(stage: StageFile, opts: PlayOptions = {}): Promise<string[]> {
  const { questEvents } = await import("@/stages/events");
  const { playActions, usePlay, waits } = await import("@/stages/play-store");
  const { StageRunner } = await import("@/stages/runner");
  const sections = opts.section
    ? stage.sections.filter((s) => s.id === opts.section)
    : stage.sections;
  if (sections.length === 0) throw new Error(`場面 ${opts.section} が 無い`);
  const out: string[] = [];
  const left = new Map(
    Object.entries(opts.say ?? {}).map(([k, v]) => [k, Array.isArray(v) ? [...v] : [v]]),
  );
  const seen = new Set<string>();
  const off = questEvents.on((name) => {
    if (name.startsWith("fx:")) out.push(`[${name}]`);
  });
  const runner = new StageRunner({ stage: { ...stage, sections }, fast: true });
  const vars = () => usePlay.getState().vars;
  const correct = (prompt: string): number => {
    const find = (beats: Beat[]): number => {
      for (const b of beats) {
        if (b.t === "choice") {
          if (b.prompt === prompt) return b.options.findIndex((o) => o.correct);
          for (const o of b.options) {
            const i = find(o.then ?? []);
            if (i >= 0) return i;
          }
        }
        const inner =
          b.t === "by-var"
            ? [b.set, b.unset]
            : b.t === "hanasu"
              ? Object.values(b.replies).map((r) => r.then)
              : b.t === "wait"
                ? Object.values(b.else ?? {})
                : [];
        for (const x of inner) {
          const i = find(x);
          if (i >= 0) return i;
        }
      }
      return -1;
    };
    for (const s of sections) {
      const i = find(s.beats);
      if (i >= 0) return i;
    }
    return 0;
  };
  let ended = false;
  const done = runner.run().then(() => {
    ended = true;
  });
  questEvents.emit("scene:ready");
  usePlay.setState((s) => ({ vars: { ...s.vars, ...opts.vars } }));

  const step = () => {
    const s = usePlay.getState();
    if (s.wordPreview || s.wordCheck) return void playActions.closeWords();
    if (waits.tip) {
      out.push(`tip: ${s.tip}`);
      return playActions.closeTip();
    }
    if (waits.choice && s.choice)
      return playActions.choose(opts.pick?.[s.choice.prompt] ?? correct(s.choice.prompt));
    if (waits.panel && s.panel) {
      const name = [s.panel.id, s.panel.mode].filter(Boolean).join(":");
      if (s.panel.id === "hanasu") {
        const text = left.get(s.panel.mode ?? "")?.shift();
        const model = fill(s.hanasu?.model ?? "", vars());
        out.push(text === undefined ? `me> (${model})` : `me> ${text}`);
        if (text === undefined && !s.hanasu?.stuck) {
          // 「つぎへ 進む」は 3回 伝わらなかった あとだけ 出る。答えが 無い テストは 見本を 送る
          return playActions.closePanel({ text: model, voice: false });
        }
        return playActions.closePanel(text === undefined ? undefined : { text, voice: false });
      }
      out.push(`<${name}>`);
      const put = opts.panels?.[name]?.();
      if (put) usePlay.setState((x) => ({ vars: { ...x.vars, ...put } }));
      return playActions.closePanel();
    }
    if (waits.next) {
      if (s.verdict) out.push(`${s.verdict.ok ? "○" : "✕"} ${s.verdict.text}`);
      else if (s.line)
        out.push(`${s.line.who}: ${fill(s.line.text, { nickname: "ピセ", ...vars() })}`);
      else if (s.timeCard)
        out.push(`card: ${s.timeCard.lead ?? ""} ${s.timeCard.time} ${s.timeCard.note ?? ""}`);
      return playActions.advance();
    }
    if (s.waitingFor) {
      const first = opts.before?.[s.waitingFor];
      if (first && !seen.has(s.waitingFor)) {
        seen.add(s.waitingFor);
        return questEvents.emit(first);
      }
      return questEvents.emit(s.waitingFor);
    }
    questEvents.emit("scene:ready");
  };
  const limit = Date.now() + 20_000;
  while (!ended) {
    if (Date.now() > limit) {
      runner.stop();
      off();
      throw new Error(`とちゅうで 止まった:\n${out.slice(-12).join("\n")}`);
    }
    step();
    await new Promise((r) => setTimeout(r, 1));
  }
  await done;
  off();
  return out;
}
