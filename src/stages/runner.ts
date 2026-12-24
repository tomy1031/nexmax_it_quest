import { yoyakuVar } from "@/lib/yoyaku-store";
import type { Beat, Section, StageFile } from "@/content/schema";
import { logAnswer, logInput } from "@/lib/answers";
import { hashText } from "@/lib/answers-rules";
import { playSfx, stopAllSfx } from "@/lib/audio";
import { trustFromVerdict } from "@/lib/trust-cup";
import { useGame } from "@/lib/store";
import { outfitBranch, outfitEvent } from "@/lib/outfit";
import { entryWear, wearAt, wornNow } from "@/stages/wear";
import { showMyFace } from "@/three/my-face";
import { planTrip, tripVars } from "@/lib/commute";
import { RECOMMENDED_LEAVE } from "@/lib/guided-commute";
import { objectiveAutomaticHintCount, objectiveHintLevel } from "@/lib/hint-ladder";
import { sceneDate } from "@/lib/season";
import { isOptionalStageExperience } from "@/lib/stage-experiences";
import { finishStageStars, resetStageScore } from "@/lib/stage-stars";
import { fill } from "@/lib/t";
import { cardDate } from "@/lib/time-card";
import { replyKey, skillVars, type HanasuAnswer } from "@/lib/hanasu";
import { TALK_STUCK_AFTER } from "@/lib/talk-feedback";
import { earlierWordsOf, pickCheckWords } from "@/lib/word-check";
import { WORDS } from "@/lib/words";
import { questEvents } from "@/stages/events";
import { useMarine } from "@/lib/marine";
import { lockExempt, mustStopAt } from "@/stages/lock-gate";
import { initialPlay, usePlay, waits } from "@/stages/play-store";
import { useLayout } from "@/three/layout";
import { placePlayer, player } from "@/three/player";

/**
 * 台本（content/stages/*.json）を1こまずつ進める。
 *
 * - 場面（section）の始めで自動で保存する。途中でやめても、その場面の始めから再開できる。
 * - 「wait」は 3D の場面からの合図（click:<id> など）を待つ。ちがう合図には else の台本で答える。
 *   「outfit:suit」を 待つ ときは、いまの 服が スーツに なるまで 進まない（着がえの 合図は src/lib/outfit.ts）。
 * - 「jump」は場面ごとやり直す（まちがえた電車 → 券売機の前から。企画メモ）。
 * - 合否と文は台本に書く。ここ（プログラム）は文を持たない。
 */

class Jump {
  constructor(readonly to: string) {}
}
class Stopped {}

export interface RunnerOptions {
  stage: StageFile;
  startSection?: string;
  /** テストのとき、待ち時間を縮める。 */
  fast?: boolean;
  onEnd?: () => void;
}

function addTodo(id: string, text: string): void {
  const list = usePlay.getState().todos;
  if (list.some((x) => x.id === id)) return;
  usePlay.setState({ todos: [...list, { id, text, done: false }] });
}

function addMemo(id: string, title: string, text: string): void {
  const list = usePlay.getState().memos;
  if (list.some((x) => x.id === id)) return;
  usePlay.setState({ memos: [...list, { id, title, text }] });
}

/** メモの 文に、学生が 自分で 書いた 文を 足す。own が あって 1つも 書いて いなければ ""（メモを 出さない）。 */
function withOwn(text: string, own?: string[]): string {
  if (!own) return text;
  const { texts } = useMarine.getState();
  const wrote = own.map((k) => texts[k]?.trim()).filter(Boolean);
  return wrote.length ? [text, ...wrote].join(" ") : "";
}

function doneTodo(id: string): void {
  usePlay.setState({
    todos: usePlay.getState().todos.map((x) => (x.id === id ? { ...x, done: true } : x)),
  });
}

export class StageRunner {
  private stopped = false;
  private hintTimer: number | null = null;
  private eventQueue: string[] = [];
  private eventWaiter: ((name: string) => void) | null = null;
  private offEvents: () => void;
  private sceneReady = false;
  private sceneWaiter: (() => void) | null = null;
  /** この 回で もう 予告を 出した 場面（同じ 場面への jump では もう 出さない）。 */
  private previewed = new Set<string>();
  /** いまの 場面で、ことば チェックを もう 出したか（場面に 入る たびに もどす）。 */
  private checked = false;
  private section: Section | null = null;
  /** 選択の 答えの あとの 台本（then）を 進めて いる 間は 1以上。その 中の 判定は、選択の 記録と 重なるので 記録しない。 */
  private inChoice = 0;

  constructor(private readonly opts: RunnerOptions) {
    this.offEvents = questEvents.on((name) => {
      if (name === "scene:ready") {
        this.sceneReady = true;
        this.sceneWaiter?.();
        this.sceneWaiter = null;
        return;
      }
      if (name.startsWith("fx:")) return;
      // 待っていないときの合図は捨てる（関係のないクリックで先へ進まない）
      if (this.eventWaiter) {
        const w = this.eventWaiter;
        this.eventWaiter = null;
        w(name);
      } else if (name.startsWith("reach:") || name.startsWith("ticket:")) {
        // 到着と 券売機の「買った・チャージした」は、待つ前に 起きることがあるので取っておく
        // （定期券を買ったあと、説明の とちゅうで チャージすると 合図が すてられ、もう一度 チャージと言われた。tomy さん 2026-11-23）
        if (!this.eventQueue.includes(name)) this.eventQueue.push(name);
      }
    });
  }

  stop(): void {
    this.stopped = true;
    this.offEvents();
    this.clearHints();
    stopAllSfx();
    for (const k of Object.keys(waits) as (keyof typeof waits)[]) waits[k] = null;
  }

  async run(): Promise<void> {
    const { stage } = this.opts;
    usePlay.setState({ ...initialPlay, stageId: stage.id, stageDay: stage.day ?? null });
    let index = Math.max(
      0,
      stage.sections.findIndex((s) => s.id === this.opts.startSection),
    );
    // 最初の場面から始めるときは、前に遊んだときの 持ち物（定期券など）を消す
    // （「最初から」で定期券が残り、券売機で チャージしか えらべなかった。tomy さん 2026-11-23）
    if (index === 0) {
      resetStageScore(stage.id);
      if (!isOptionalStageExperience(stage.id)) useGame.getState().resetRun();
      if (useGame.getState().stages[stage.id]?.skippedExperiences?.length)
        useGame.getState().setSkippedExperiences(stage.id, []);
    }
    // 新しい入社初日は準備済みの時刻で進む。前の版で保存した時刻は再開時に保つ。
    const savedLeave = useGame.getState().leaveAt;
    const leaveAt = savedLeave ?? (stage.id === "stage1" ? RECOMMENDED_LEAVE : undefined);
    if (leaveAt && !savedLeave) useGame.getState().setLeaveAt(leaveAt);
    if (leaveAt) usePlay.setState({ vars: { ...usePlay.getState().vars, ...tripVars(leaveAt) } });
    // 自分の 印鑑を 持って いる 人だけの 道（郵便の 受け取り。docs/design/27_買い物と印鑑.md §5）
    if (useGame.getState().inkan)
      usePlay.setState({ vars: { ...usePlay.getState().vars, inkan: "1" } });
    // 途中から 始めた ときの 服（前の 場面で 着て いた 服。保存した 服は 変えない）
    usePlay.setState({ wear: wearAt(stage, index, useGame.getState().avatar) });
    // 途中から始めたときは、前の場面までの「やること」を そろえておく
    const skipped = useGame.getState().stages[stage.id]?.skippedExperiences ?? [];
    for (const s of stage.sections.slice(0, index)) {
      if (skipped.includes(s.id)) continue;
      for (const b of s.beats) {
        if (b.t === "todo-add") addTodo(b.id, b.text);
        if (b.t === "todo-done") doneTodo(b.id);
        if (b.t === "memo-add" && !/%[a-z]+%/.test(b.text)) {
          const text = withOwn(b.text, b.own);
          if (text) addMemo(b.id, b.title, text);
        }
      }
    }
    let lastChapter = 0;
    let jumped = false;
    while (index < stage.sections.length && !this.stopped) {
      const section = stage.sections[index]!;
      try {
        // 入口の 確認: 先生の「今日は ここまで」より 後ろの 場面なら、開くまで 待つ（docs/design/05_先生の画面.md §4）
        // 止めない 人（管理者・ログインして いない 人）は 待たずに すぐ 入る
        const ids = stage.sections.map((s) => s.id);
        if (!lockExempt() && (await mustStopAt(stage.id, ids, section.id))) {
          this.check();
          usePlay.setState({ lock: { stageId: stage.id, sectionId: section.id, sectionIds: ids } });
          await this.waitFor("lock");
          this.check();
          usePlay.setState({ lock: null });
        }
        this.check();
        const reset = jumped;
        jumped = false;
        await this.enterSection(section, section.chapter !== lastChapter, reset);
        lastChapter = section.chapter;
        // 最初の こまの 日付と 時間の 札は、enterSection の 中で もう 出した
        await this.runBeats(
          section.beats[0]?.t === "time-card" ? section.beats.slice(1) : section.beats,
        );
        // 台本に word-check が なければ、場面の 終わりに 出す
        await this.wordCheck();
        useGame.getState().finishSection(stage.id, section.id);
        index += 1;
      } catch (e) {
        if (e instanceof Jump) {
          const to = stage.sections.findIndex((s) => s.id === e.to);
          index = to >= 0 ? to : index;
          lastChapter = 0;
          jumped = true;
          continue;
        }
        if (e instanceof Stopped) return;
        throw e;
      }
    }
  }

  private async enterSection(
    section: Section,
    newChapter: boolean,
    forceReset = false,
  ): Promise<void> {
    const game = useGame.getState();
    this.section = section;
    this.checked = false;
    this.clearHints();
    game.setSection(this.opts.stage.id, section.id);
    for (const item of section.requires ?? []) game.give(item);
    this.eventQueue = [];
    const prev = usePlay.getState();
    // jump で やり直す ときは、同じ 場面でも sceneKey を 増やして 3D を 作り直す（board-wrong 後の 位置・表示・電車を 戻す）
    const sameScene = !forceReset && prev.scene === section.scene && prev.spawn === section.spawn;
    if (!sameScene) this.sceneReady = false;
    usePlay.setState({
      sectionId: section.id,
      chapter: section.chapter,
      scene: section.scene,
      spawn: section.spawn,
      sceneKey: sameScene ? prev.sceneKey : prev.sceneKey + 1,
      objective: null,
      hintLevel: 0,
      focus: null,
      line: null,
      face: null,
      // 場面の 始めの wear は、3D を 出す 時に もう 着て おく（章の 札の 間に ちがう 服が 見えない ように）
      wear: entryWear(section) ?? prev.wear,
      chapterBanner: newChapter ? section.chapter : null,
    });
    if (!sameScene) {
      await this.waitScene();
    }
    // 場面の 始めの 幕（日付と 時間の 札）は、章の 札・ことばの 予告より 前に 出す。
    // 札が 無ければ、前の 場面で 寝た あとの 暗い 幕を ここで 消す（いつまでも 暗く ならない ように）
    // （止めた 古い 台本が 3D の 待ちの 15秒の 後に ここへ 来る ことが あるので、先に 確かめる）
    this.check();
    const first = section.beats[0];
    if (first?.t === "time-card") await this.runBeat(first);
    else usePlay.setState({ curtain: false });
    if (newChapter) {
      // 章の 始めに、自分の 顔を 少し 見せる
      if (!sameScene) showMyFace("happy", 1600, { still: this.opts.fast });
      await this.sleep(1600);
      usePlay.setState({ chapterBanner: null });
    }
    await this.wordPreview(section);
  }

  /** 場面の 始めの ことばの 予告（docs/design/04_ことばと読む補助.md §5）。この 回で 1度だけ。 */
  private async wordPreview(section: Section): Promise<void> {
    this.check();
    const ids = (section.words ?? []).filter((id) => WORDS.some((w) => w.id === id));
    if (ids.length === 0 || this.previewed.has(section.id)) return;
    this.previewed.add(section.id);
    for (const id of ids) useGame.getState().noteWord(id);
    usePlay.setState({ wordPreview: ids });
    await this.waitFor("words");
    this.check();
    usePlay.setState({ wordPreview: null });
  }

  /**
   * 場面の ことば チェック。聞く ことば（id）だけを usePlay に 書く。
   * 選ぶ ものは 画面（src/ui/hud/WordCheck.tsx）が src/lib/word-check.ts で 作る。
   */
  private async wordCheck(): Promise<void> {
    this.check();
    const section = this.section;
    if (!section || this.checked || !section.words?.length) return;
    this.checked = true;
    const ids = pickCheckWords({
      sectionWords: section.words,
      earlierWords: earlierWordsOf(this.opts.stage.sections, section.id),
      notes: useGame.getState().words,
      all: WORDS,
    });
    if (ids.length === 0) return;
    for (const id of ids) useGame.getState().noteWord(id);
    usePlay.setState({ wordCheck: ids });
    await this.waitFor("words");
    this.check();
    usePlay.setState({ wordCheck: null });
  }

  private waitScene(): Promise<void> {
    if (this.sceneReady) return Promise.resolve();
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => resolve(), 15000);
      this.sceneWaiter = () => {
        window.clearTimeout(timer);
        resolve();
      };
    });
  }

  private check(): void {
    if (this.stopped) throw new Stopped();
  }

  private sleep(ms: number): Promise<void> {
    const real = this.opts.fast ? Math.min(ms, 50) : ms;
    return new Promise((r) => window.setTimeout(r, real));
  }

  private waitFor<K extends keyof typeof waits>(
    key: K,
  ): Promise<Parameters<NonNullable<(typeof waits)[K]>>[0]> {
    return new Promise((resolve) => {
      (waits as Record<string, unknown>)[key] = resolve;
    });
  }

  private nextEvent(want?: string): Promise<string> {
    // 待っている合図が 取っておいた中に あれば、それを先に使う。券売機の合図は、待つまで 取っておく
    const hit = want ? this.eventQueue.indexOf(want) : -1;
    if (hit >= 0) return Promise.resolve(this.eventQueue.splice(hit, 1)[0]!);
    const k = this.eventQueue.findIndex((e) => !e.startsWith("ticket:"));
    const queued = k >= 0 ? this.eventQueue.splice(k, 1)[0] : undefined;
    if (queued) return Promise.resolve(queued);
    return new Promise((resolve) => {
      this.eventWaiter = resolve;
    });
  }

  private clearHints(): void {
    if (this.hintTimer !== null) window.clearInterval(this.hintTimer);
    this.hintTimer = null;
  }

  private startHints(count: number): void {
    this.clearHints();
    if (count === 0) return;
    const started = Date.now();
    // ヒントを 出すまでの 時間（止まって 考えて いる 時間を 取ってから、少しずつ 出す。src/lib/hint-ladder.ts）
    this.hintTimer = window.setInterval(() => {
      const sec = (Date.now() - started) / 1000;
      const level = objectiveHintLevel(sec, count, !!this.opts.fast);
      if (level > usePlay.getState().hintLevel) usePlay.setState({ hintLevel: level });
    }, 500);
  }

  private say(who: Beat & { t: "say" }): void {
    const line = { who: who.who, text: who.text, pose: who.pose };
    usePlay.setState((s) => ({ line, log: [...s.log.slice(-60), line] }));
  }

  async runBeats(beats: Beat[]): Promise<void> {
    for (const beat of beats) {
      this.check();
      await this.runBeat(beat);
    }
  }

  /** 学生が 自分の ことばで 答える。答えの 中身で、つづきの 台本が 変わる（src/lib/hanasu.ts）。 */
  private async hanasu(beat: Beat & { t: "hanasu" }): Promise<void> {
    for (let tries = 0; ; tries += 1) {
      // さいごに 聞いた 文（相手の セリフ）を、答える 欄の 上に もう 一度 出す
      const ask = [...usePlay.getState().log].reverse().find((l) => l.who !== "me") ?? null;
      usePlay.setState({
        hanasu: {
          id: beat.id,
          ask,
          show: beat.show ?? null,
          frames: beat.frames ?? [],
          ladder: beat.ladder ?? null,
          model: beat.model,
          stuck: tries >= TALK_STUCK_AFTER,
        },
        panel: { id: "hanasu", mode: beat.id },
      });
      const said = (await this.waitFor("panel")) as HanasuAnswer | undefined;
      this.check();
      usePlay.setState({ panel: null, hanasu: null });
      const { vars } = usePlay.getState();
      const key = said ? replyKey(beat, said.text, vars) : beat.skip;
      if (said) {
        logInput({
          kind: said.voice ? "speak" : "write",
          itemId: `hanasu:${beat.id}`,
          label: ask ? fill(ask.text, vars) : "",
          answer: said.text,
        });
        usePlay.setState((s) => ({
          vars: { ...s.vars, [beat.id]: key, [`${beat.id}text`]: said.text },
        }));
      } else {
        usePlay.setState((s) => ({ vars: { ...s.vars, [beat.id]: key } }));
      }
      const reply = beat.replies[key]!;
      this.inChoice += 1;
      try {
        await this.runBeats(reply.then);
      } finally {
        this.inChoice -= 1;
      }
      if (!reply.again || !said) return;
    }
  }

  private async runBeat(beat: Beat): Promise<void> {
    switch (beat.t) {
      case "say": {
        if (beat.skipIfSpoken) {
          const { vars } = usePlay.getState();
          usePlay.setState({ vars: { ...vars, spokenClosing: "" } });
          if (vars.spokenClosing && vars.spokenClosing === fill(beat.text, vars)) return;
        }
        this.say(beat);
        await this.waitFor("next");
        this.check();
        usePlay.setState({ line: null });
        return;
      }
      case "objective":
        usePlay.setState({
          objective: {
            text: beat.text,
            target: beat.target,
            arrow: beat.arrow ?? true,
            hints: beat.hints ?? [],
            ladder: beat.ladder,
            lines: beat.lines ?? [],
          },
          hintLevel: 0,
        });
        // 判断の 3段目を 見たと、タイマーだけで 記録 しない。
        this.startHints(objectiveAutomaticHintCount(beat.ladder, beat.hints?.length ?? 0));
        return;
      case "clear-objective":
        this.clearHints();
        usePlay.setState({ objective: null, hintLevel: 0 });
        return;
      case "wait": {
        // s06 の途中で画面を閉じても、買った定期券や済んだチャージをやり直さない。
        if (
          this.opts.stage.id === "stage1" &&
          ((beat.event === "ticket:purchased" &&
            useGame.getState().inventory.includes("icoca-pass")) ||
            (beat.event === "ticket:charged" && useGame.getState().icocaBalance > 0))
        )
          return;
        for (;;) {
          // 服を 待つ ときは、もう その 服なら 待たない（メニューで 先に 着がえた・着がえの 画面を 閉じた あと）
          if (beat.event.startsWith("outfit:") && beat.event === outfitEvent(wornNow().outfit))
            return;
          usePlay.setState({ waitingFor: beat.event });
          const name = await this.nextEvent(beat.event);
          usePlay.setState({ waitingFor: null });
          this.check();
          if (name === beat.event) return;
          const other = beat.else?.[name];
          if (other) {
            await this.runBeats(other);
          }
        }
      }
      case "tip": {
        usePlay.setState({ tip: beat.id });
        useGame.getState().seeTip(beat.id);
        playSfx("card");
        await this.waitFor("tip");
        this.check();
        usePlay.setState({ tip: null });
        return;
      }
      case "choice": {
        for (;;) {
          usePlay.setState({
            choice: {
              prompt: beat.prompt,
              options: beat.options.map((o) => o.text),
              noWords: beat.noWords,
            },
          });
          const i = await this.waitFor("choice");
          this.check();
          usePlay.setState({ choice: null });
          const option = beat.options[i];
          if (!option) continue;
          // 先生の 画面へ: どれを 選んでも 進む 選択（好み）は「判定なし」で 残す
          const asked = { kind: "choice" as const, itemId: `choice:${hashText(beat.prompt)}` };
          if (beat.options.every((o) => o.correct)) {
            logInput({ ...asked, label: beat.prompt, answer: option.text });
          } else {
            logAnswer({
              ...asked,
              label: beat.prompt,
              answer: option.text,
              result: option.correct ? "ok" : "ng",
            });
          }
          if (option.then) {
            this.inChoice += 1;
            try {
              await this.runBeats(option.then);
            } finally {
              this.inChoice -= 1;
            }
          }
          if (option.correct) return;
        }
      }
      case "panel": {
        // 見本なしの 会話を えらんだ 人だけの 場面など（変数が 無ければ 出さない）
        if (beat.ifVar && !usePlay.getState().vars[beat.ifVar]) return;
        usePlay.setState({ panel: { id: beat.id, mode: beat.mode } });
        await this.waitFor("panel");
        this.check();
        usePlay.setState({ panel: null });
        return;
      }
      case "focus":
        usePlay.setState({ focus: beat.target });
        await this.sleep(500);
        return;
      case "unfocus":
        usePlay.setState({ focus: null });
        await this.sleep(300);
        return;
      case "goto":
        questEvents.emit(`goto:${beat.anchor}`);
        return;
      case "fx":
        questEvents.emit(`fx:${beat.id}`);
        return;
      case "sfx":
        playSfx(beat.id);
        return;
      case "pause":
        await this.sleep(beat.ms);
        return;
      case "give":
        useGame.getState().give(beat.item);
        return;
      case "eat":
        for (const id of beat.foods) useGame.getState().eatFood(id);
        return;
      case "face":
        if (beat.show) showMyFace(beat.expr, 3200, { force: true, still: this.opts.fast });
        else usePlay.setState({ face: beat.expr === "normal" ? null : { expr: beat.expr } });
        return;
      case "flag":
        return;
      case "jump":
        throw new Jump(beat.to);
      case "todo-add":
        addTodo(beat.id, beat.text);
        if (!this.opts.fast) playSfx("pi");
        return;
      case "todo-done":
        doneTodo(beat.id);
        return;
      case "wear":
        usePlay.setState({ wear: { outfit: beat.outfit, style: beat.style, color: beat.color } });
        return;
      case "by-outfit":
        await this.runBeats(outfitBranch(beat, wornNow().outfit));
        return;
      case "by-var":
        {
          // 打ち合わせで 聞いた こと（kiita-…）は、ステージを こえて 端末に 残る（lib/yoyaku-store.ts）
          const v = usePlay.getState().vars[beat.var] || yoyakuVar(beat.var);
          await this.runBeats((beat.is === undefined ? v : v === beat.is) ? beat.set : beat.unset);
        }
        return;
      case "vars":
        usePlay.setState((s) => ({
          vars: { ...s.vars, ...(beat.from === "skill" ? skillVars() : {}), ...beat.set },
        }));
        return;
      case "hanasu":
        await this.hanasu(beat);
        return;
      case "by-arrival": {
        // 家を 出る 時間を まだ 決めて いない（夜の 場面より 後から 始めた）ときは、どちらも 流さない
        const leaveAt = useGame.getState().leaveAt;
        if (!leaveAt) return;
        usePlay.setState((s) => ({ vars: { ...s.vars, ...tripVars(leaveAt) } }));
        await this.runBeats(planTrip(leaveAt).late ? beat.late : beat.ontime);
        return;
      }
      case "pose": {
        if (beat.pose === "bow") {
          player.emote = { kind: "bow", until: performance.now() + 1400 };
          await this.sleep(1400);
          return;
        }
        const a = beat.anchor ? useLayout.getState().anchors[beat.anchor] : undefined;
        if (beat.pose === "sit" && a) {
          player.target = null;
          player.path = [];
          player.pose = { kind: "sit", pos: a.pos, yaw: a.yaw ?? 0 };
          await this.sleep(400);
        } else if (beat.pose === "stand") {
          player.pose = null;
          // すわる前に 立っていた所（席の 前）に もどる
          const back = beat.anchor
            ? useLayout.getState().anchors[`${beat.anchor}-stand`]
            : undefined;
          if (back) placePlayer(back.pos[0], back.pos[2], back.yaw ?? player.yaw);
        }
        return;
      }
      case "memo-add": {
        // %heard% など、画面の部品が あとから 決めた 文を 入れる（決まって いなければ 書かない）
        const text = withOwn(fill(beat.text, usePlay.getState().vars), beat.own);
        if (!text || /%[a-z]+%/.test(text)) return;
        addMemo(beat.id, beat.title, text);
        if (!this.opts.fast) playSfx("pi");
        return;
      }
      case "verdict": {
        // 先生の 画面へ: 3D の 中で した ことの 判定（ちがう 電車に 乗った など）。「いま する こと」の 文を 問題の 名前に する
        if (this.inChoice === 0) {
          const doing = usePlay.getState().objective?.text ?? "";
          logAnswer({
            kind: "task",
            itemId: `task:${hashText(doing || beat.text)}`,
            label: doing,
            answer: beat.text,
            result: beat.ok ? "ok" : "ng",
          });
        }
        // 良い 行動は 信頼の コップに 水が 少し 入る（1週目の ステージの 間だけ。docs/design/16_社長の話.md §5）
        if (beat.ok) {
          const pl = usePlay.getState();
          trustFromVerdict(pl.stageId, pl.sectionId, beat.text);
        }
        usePlay.setState({ verdict: { ok: beat.ok, text: beat.text } });
        playSfx(beat.ok ? "ok" : "ng");
        // 正解の ときは、うれしい 顔を 少し 見せる
        if (beat.ok) showMyFace("happy", 2600, { still: this.opts.fast });
        await this.waitFor("next");
        this.check();
        usePlay.setState({ verdict: null });
        return;
      }
      case "dream": {
        usePlay.setState({
          dream: beat.items,
          dreamImage: beat.image ?? null,
          dreamTitle: beat.title ?? null,
        });
        await this.waitFor("next");
        this.check();
        usePlay.setState({ dream: null, dreamImage: null, dreamTitle: null });
        return;
      }
      case "day-clock": {
        usePlay.setState({ dream: [], dreamImage: null, dreamTitle: null, dayClock: beat.mode });
        await this.waitFor("next");
        this.check();
        usePlay.setState({ dream: null, dayClock: null });
        return;
      }
      case "time-card": {
        // その ステージの 日（stage.day）から 数える。4月1日の ステージでは 入社式の 日と 同じ
        const base = sceneDate();
        const date = cardDate(base, beat.day, beat.weekday);
        usePlay.setState({
          dream: [],
          dreamImage: null,
          dreamTitle: null,
          timeCard: { date, time: beat.time, lead: beat.lead, note: beat.note },
          clock: beat.time,
        });
        await this.waitFor("next");
        this.check();
        usePlay.setState({ dream: null, timeCard: null, curtain: false });
        return;
      }
      case "sleep": {
        // テスト（fast）でも 写真を とれる ように 少し 長く 残す
        const ms = this.opts.fast ? 6000 : (beat.ms ?? 5200);
        usePlay.setState({
          dream: [],
          dreamImage: null,
          dreamTitle: null,
          sleep: { from: beat.from, to: beat.to, ms },
          clock: beat.from,
        });
        await new Promise((r) => window.setTimeout(r, ms));
        this.check();
        usePlay.setState({ dream: null, sleep: null, curtain: true, clock: beat.to });
        return;
      }
      case "word-check":
        await this.wordCheck();
        return;
      case "end": {
        // さいごの 場面は、修了証を 見ずに やめても「終えた」に する
        if (this.section) useGame.getState().finishSection(this.opts.stage.id, this.section.id);
        useGame.getState().clearStage(this.opts.stage.id, finishStageStars(this.opts.stage.id));
        usePlay.setState({ ended: true });
        this.opts.onEnd?.();
        return;
      }
    }
  }
}
