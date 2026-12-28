import { GUIDED_RIDES } from "@/lib/guided-commute";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { playSfx } from "@/lib/audio";
import { dialogueNext } from "@/lib/dialogue-back";
import { stopSpeak } from "@/lib/speak";
import { useSettings } from "@/lib/store";
import { LADDER_STEPS } from "@/lib/hint-ladder";
import { t } from "@/lib/t";
import { useView } from "@/lib/viewport";
import { panelCovers, playActions, usePlay } from "@/stages/play-store";
import { questEvents } from "@/stages/events";
import { player } from "@/three/player";
import { GlossOff } from "@/ui/GlossOff";
import { GlossText } from "@/ui/GlossText";
import { GlossChips } from "@/ui/GlossChips";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import { DialogueAudioButton } from "@/ui/DialogueAudioControls";
import { EmojiPic, EmojiText, OptHand } from "@/ui/EmojiPic";
import { IconBulb, IconCheck, IconClose, IconMenu, IconPlay } from "@/ui/icons";
import { Menu } from "@/ui/hud/Menu";
import { LineMark } from "@/ui/LineMark";
import { Panels } from "@/ui/hud/Panels";
import { SamplePick } from "@/ui/hud/SamplePick";
import { IdoChosaHud } from "@/ui/hud/IdoChosaHud";
import { MemoBox } from "@/ui/hud/MemoPanel";
import { Dialogue } from "@/ui/hud/Dialogue";
import { TipCard } from "@/ui/hud/TipCard";
import { WhyCard } from "@/ui/hud/WhyCard";
import { TakiMapCard } from "@/ui/taki/TakiMapCard";
import { HintGlow, LadderSteps } from "@/ui/hud/HintLadder";
import { WordHelp } from "@/ui/hud/WordHelp";
import { WordPreview } from "@/ui/hud/WordPreview";
import { DayClockOverlay } from "@/ui/hud/DayClockPanels";
import { TimeOverlays } from "@/ui/hud/TimeCard";
import { WordCheck } from "@/ui/hud/WordCheck";
import { LockScreen } from "@/ui/hud/LockScreen";
import { TrustCupHud } from "@/ui/TrustCup";
import { useNippoOpen } from "@/lib/class-nippo";
import { NippoButton, NippoLayer } from "@/ui/nippo/NippoNote";

const BASE = import.meta.env.BASE_URL;

/**
 * 3D の上に重ねる表示。いま する こと（上）・セリフ（下）・選択肢・豆知識・判定・メニュー。
 * 中身はどれも台本のデータ。VR では同じデータを 3D の板に描く（docs/design/00_全体設計.md）。
 */
export function Hud() {
  const [menu, setMenu] = useState(false);
  const [startOnMap, setStartOnMap] = useState(false);
  const line = usePlay((s) => s.line);
  const verdict = usePlay((s) => s.verdict);
  const dream = usePlay((s) => s.dream);
  const wordCard = usePlay((s) => Boolean(s.wordCard || s.why || s.takiMap));
  const nippo = useNippoOpen((s) => Boolean(s.open));
  const asking = usePlay((s) => (s.panel ? "panel" : s.choice || s.verdict ? "question" : null));
  const root = useRef<HTMLDivElement>(null);
  const toolbar = useRef<HTMLDivElement>(null);

  // 右上の ボタンの 下の はしを 測って、大きい パネル・選択肢・予告に わたす（--hud-bar。src/styles/app.css）。
  // パネルは この 帯の 下から 始まるので、ボタンが パネルの 中身に 重ならない
  useLayoutEffect(() => {
    const hud = root.current;
    const bar = toolbar.current;
    if (!hud || !bar) return;
    const measure = () => {
      const bottom = bar.getBoundingClientRect().bottom - hud.getBoundingClientRect().top;
      hud.style.setProperty("--hud-bar", `${Math.ceil(bottom) + 8}px`);
    };
    measure();
    const size = new ResizeObserver(measure);
    size.observe(bar);
    return () => size.disconnect();
  }, []);

  useEffect(
    () =>
      questEvents.on((event) => {
        if (event !== "click:route-map") return;
        const stage = usePlay.getState();
        if (stage.stageId !== "stage1" || stage.panel || stage.line || stage.lock) return;
        setStartOnMap(true);
        setMenu(true);
      }),
    [],
  );

  // スペース・エンターで「つぎへ」（ことばの カードが 開いて いる 間は 進めない）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (menu || wordCard || nippo) return;
      if ((e.key === " " || e.key === "Enter") && (line || verdict || dream)) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON") return;
        e.preventDefault();
        if (line) dialogueNext();
        else playActions.advance();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [line, verdict, dream, menu, wordCard, nippo]);

  return (
    <div
      ref={root}
      className="hud-root pointer-events-none absolute inset-0 z-10 select-none"
      data-testid="hud"
      data-asking={asking || undefined}
    >
      {/*
        上の 段は 格子（grid）で 置く。右の 列は ボタン → その 下に メモ、左の 列は 目当てと やる こと。
        同じ 格子の 別の ますなので、ボタンが 折り返しても・文字を 大きく しても 重ならない。
        せまい 画面では、ボタンを いちばん 上の 段に 出す。スマホの 横（low）は 高さが ないので、PC と 同じ ならびに する。
      */}
      <div className="low:top-1.5 low:grid-cols-[minmax(0,1fr)_auto] low:grid-rows-[auto_1fr] low:gap-y-1.5 absolute inset-x-3 top-2 grid grid-cols-[minmax(0,1fr)_minmax(0,auto)] items-start gap-x-2 gap-y-2 lg:grid-cols-[minmax(0,1fr)_auto] lg:grid-rows-[auto_1fr] lg:gap-x-4">
        <div
          ref={toolbar}
          data-stage-toolbar
          className="low:col-span-1 low:col-start-2 low:row-start-1 low:max-w-[66vw] relative z-[25] col-span-2 flex max-w-full flex-wrap items-center justify-end gap-1.5 justify-self-end max-[379px]:gap-1 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:max-w-[66vw]"
        >
          <DialogueAudioButton />
          <NippoButton />
          <button
            type="button"
            className="btn btn-sub pointer-events-auto h-11 shrink-0 gap-1 px-2.5 py-0 text-[15px] max-[379px]:px-2 max-[379px]:text-sm"
            onClick={() => {
              setStartOnMap(false);
              setMenu(true);
            }}
            data-testid="hud-menu"
            data-cheer-target
          >
            <IconMenu className="hidden h-5 w-5 sm:block" />
            <RubyText text={t("hud.menu")} />
          </button>
          {/* 信頼の コップ（社長の 話から 1週目の 間。docs/design/16_社長の話.md） */}
          <TrustCupHud />
        </div>
        <div className="hud-notes phone:gap-1.5 low:col-start-1 low:row-span-2 low:row-start-1 flex min-w-0 flex-col items-start gap-2.5 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <ObjectiveBar />
          <TodoList />
        </div>
        <div className="hud-notes phone:relative low:row-start-2 col-start-2 max-w-[44vw] min-w-0 justify-self-end lg:row-start-2 lg:max-w-none">
          <MemoBox />
        </div>
      </div>
      <HintBubble />
      <HintGlow />
      <ChapterBanner />
      <Dialogue autoReadPaused={menu || wordCard || nippo} covered={menu || nippo} />
      <EmoteButton />
      <SamplePick />
      <IdoChosaHud />
      <Choice />
      <Verdict />
      <Dream />
      {/* 日付と 時間の 札・寝て いる 間の 幕（台本の time-card・sleep。docs/design/21_行き方を調べる.md §1-1） */}
      <TimeOverlays />
      <TipCard />
      <Panels />
      {/* 答えに なる ことばを 押せないように する（予告は カード 自身を 押して 意味を 見る） */}
      <GlossOff>
        <WordPreview covered={menu || nippo} />
        <WordCheck />
      </GlossOff>
      <LockScreen />
      <NippoLayer />
      {menu && <Menu onClose={() => setMenu(false)} initialMap={startOnMap} />}
      <WordHelp />
      <WhyCard />
      <TakiMapCard />
    </div>
  );
}

/**
 * おじぎ・手を あげるの ボタン（企画メモ「お辞儀のエモートボタンクリック」）。台本が その 動きを 待っている ときに出る。
 * 押すと 自分が おじぎを して、おわったら 台本へ 合図を 出す。
 */
function EmoteButton() {
  const kind = usePlay((s) =>
    s.line || s.panel
      ? null
      : s.waitingFor === "emote:bow"
        ? "bow"
        : s.waitingFor === "emote:raise"
          ? "raise"
          : s.waitingFor === "emote:clap"
            ? "clap"
            : null,
  );
  const [busy, setBusy] = useState(false);
  if (!kind) return null;
  return (
    <div className="pointer-events-auto absolute bottom-6 left-1/2 -translate-x-1/2">
      <button
        type="button"
        className="btn btn-primary pop min-h-16 px-8 text-2xl"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          player.emote = { kind, until: performance.now() + 1400 };
          // 手を たたく ときは、手が 合わさる 時に「ぱん」と 鳴らす
          if (kind === "clap")
            [260, 780].forEach((ms) => window.setTimeout(() => playSfx("clap"), ms));
          window.setTimeout(() => {
            setBusy(false);
            questEvents.emit(`emote:${kind}`);
          }, 1300);
        }}
        data-testid={`emote-${kind}`}
        data-hint-target={`emote-${kind}`}
      >
        <EmojiPic ch={kind === "bow" ? "🙇" : kind === "clap" ? "👏" : "🙋"} className="text-3xl" />
        <RubyText
          text={t(kind === "bow" ? "emote.bow" : kind === "clap" ? "emote.clap" : "emote.raise")}
        />
      </button>
    </div>
  );
}

function ObjectiveBar() {
  const boarding = usePlay(
    (s) => s.sectionId === "s08-platform" && s.objective?.target === "train-2",
  );
  const ride = boarding ? GUIDED_RIDES[0] : undefined;
  const objective = usePlay((s) => s.objective);
  // ヒントを ひらいた「いま すること」（ちがう目的に かわったら、自然に とじる）
  const [hintFor, setHintFor] = useState<unknown>(null);
  const hintId = useId();
  if (!objective) return null;
  const hintOpen = hintFor === objective;
  const hint = objective.hints[0];
  const toggleHint = () => setHintFor(hintOpen ? null : objective);
  const summary = (
    <>
      <span className="tag tag-green">
        <RubyText text={t("hud.objective")} />
      </span>
      {objective.lines.map((id) => (
        <LineMark key={id} id={id} />
      ))}
      <span className="phone:text-base phone:leading-[1.85] text-lg leading-[1.9] font-extrabold">
        <RubyText text={objective.text} />
      </span>
    </>
  );
  const summaryClass =
    "flex flex-wrap items-center gap-x-3 gap-y-1 px-4 pt-2 pb-1.5 text-left phone:gap-x-2 phone:gap-y-0.5 phone:px-3 phone:pt-1.5 phone:pb-1";
  return (
    <div
      className="glass pop text-ink max-w-[min(100%,540px)] rounded-[1.6rem]"
      data-testid="objective"
    >
      {hint ? (
        // 文の 中の ことばを 押せる ように、箱 全体は ボタンに しない（ことばの 外を 押すと 開くのは 同じ）
        <div
          className={`pointer-events-auto w-full cursor-pointer ${summaryClass}`}
          onClick={toggleHint}
        >
          {summary}
          <button
            type="button"
            aria-expanded={hintOpen}
            aria-controls={hintId}
            onClick={(e) => {
              e.stopPropagation();
              toggleHint();
            }}
            className="btn btn-gold gap-1 px-3 pt-2 pb-1 text-[13px] leading-snug"
            data-testid="objective-hint-toggle"
          >
            <IconBulb className="h-4 w-4" />
            <RubyText text={t(hintOpen ? "hud.objectiveHideHint" : "hud.objectiveTap")} />
          </button>
        </div>
      ) : (
        <div className={summaryClass}>{summary}</div>
      )}
      {ride && (
        <div
          className="grid gap-0.5 px-4 pb-2.5 text-xs font-bold"
          data-testid="commute-board-details"
        >
          <p>
            <RubyText text={t("guide.exitAt", { station: ride.to.name })} />
          </p>
          <p>
            <RubyText text={t("guide.sign", { direction: ride.track.direction })} />
          </p>
        </div>
      )}
      {hint && (
        <span
          id={hintId}
          hidden={!hintOpen}
          className="text-ink not-hidden:block px-4 pb-2.5 text-[17px] font-bold"
        >
          <span className="tag tag-amber mr-2">
            <IconBulb className="h-3.5 w-3.5" />
            <RubyText text={t("hud.hint")} />
          </span>
          <RubyText text={hint} />
        </span>
      )}
    </div>
  );
}

/**
 * やることリスト（tomy さん 2026-11-23「やることが発生した場合にリストを作って表示してください」
 * 「やったらよこせん。完了したタスクを非表示にする小さいボタン」）。
 * 台本の todo-add で足し、todo-done で横線。かくすかどうかは この端末に保存する。
 * できた ものは、横線を 見せてから 自動で たたむ（3D の 場面を ふさがない）。「ぜんぶ 見る」で いつでも 出せて、
 * 自分で「ぜんぶ 見る」を 押した 人には 出した ままに する。
 */
const DONE_LINGER_MS = 2500;
function TodoList() {
  const todos = usePlay((s) => s.todos);
  const hide = useSettings((s) => s.hideDoneTodos ?? true);
  const setSettings = useSettings((s) => s.setSettings);
  // 券売機の 画面を アップに している 間は 出さない（画面の 上の「期間を 選んで ください」に 重なる）
  const atMachine = usePlay((s) => s.focus === "pass-machine");
  // もう たたんだ もの（いま できた ばかりの ものは、少しの 間 横線で 見せる）
  const [folded, setFolded] = useState<ReadonlySet<string>>(
    () => new Set(todos.filter((x) => x.done).map((x) => x.id)),
  );
  useEffect(() => {
    const id = window.setTimeout(
      () => setFolded(new Set(todos.filter((x) => x.done).map((x) => x.id))),
      DONE_LINGER_MS,
    );
    return () => window.clearTimeout(id);
  }, [todos]);
  const { phone } = useView();
  if (todos.length === 0 || atMachine) return null;
  const doneCount = todos.filter((x) => x.done).length;
  // スマホでは 3D が せまいので、次に する 1つだけを 出す（のこりは「ぜんぶ 見る」）
  const next = todos.find((x) => !x.done);
  const shown = hide
    ? todos.filter((x) => (x.done ? !folded.has(x.id) : !phone || x === next))
    : todos;
  return (
    <div
      className="sticky-note phone:w-[min(62vw,250px)] low:w-[min(38vw,250px)] pointer-events-auto mt-1 w-[min(60vw,290px)] max-w-full"
      data-testid="todo-list"
    >
      <div className="phone:flex-nowrap phone:pt-2 phone:pr-2 phone:pb-1 phone:pl-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-3 pr-3 pb-1.5 pl-3.5">
        <span className="flex items-center gap-1.5 text-[15px] font-extrabold whitespace-nowrap">
          <img
            src={`${BASE}img/ui/icon-check.webp`}
            alt=""
            aria-hidden="true"
            className="pointer-events-none h-6 w-6"
          />
          <RubyText text={t("hud.todo")} />
          <span className="text-sm tabular-nums">
            {doneCount}/{todos.length}
          </span>
        </span>
        {(doneCount > 0 || (phone && todos.length > 1)) && (
          <button
            type="button"
            className="tag phone:h-8 phone:w-10 phone:justify-center phone:p-0 cursor-pointer"
            onClick={() => setSettings({ hideDoneTodos: !hide })}
            aria-label={t(hide ? "hud.todoShow" : "hud.todoHide")}
            aria-expanded={!hide}
            data-testid="todo-toggle"
          >
            {phone ? (
              <IconPlay className={`h-4 w-4 ${hide ? "rotate-90" : "-rotate-90"}`} />
            ) : (
              <RubyText text={t(hide ? "hud.todoShow" : "hud.todoHide")} />
            )}
          </button>
        )}
      </div>
      <ul
        className={`phone:px-2.5 flex flex-col gap-1.5 px-3.5 ${shown.length > 0 ? "phone:pb-2 pb-3.5" : ""}`}
      >
        {shown.map((x) => (
          <li
            key={x.id}
            className={`pop flex items-center gap-2 text-[15px] font-bold ${x.done ? "text-[#7c6a45]" : "text-ink"}`}
            data-testid={`todo-${x.id}`}
            data-done={x.done}
          >
            <span
              className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg border-2 ${x.done ? "border-[#23875f] bg-[#23875f]" : "border-[#c9ab62] bg-[#fffefa]"}`}
              aria-label={x.done ? t("hud.todoDone") : undefined}
            >
              {x.done && <IconCheck className="h-3.5 w-3.5 text-white" />}
            </span>
            <span className={x.done ? "line-through decoration-[#23875f] decoration-2" : ""}>
              <GlossText text={x.text} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * 目当て（objective）の ヒント。判断を する 所では、3段目を「もう 少し ヒントを 見る」で 開く。
 * 3段の ヒント（ladder）が あれば、中身は 1 言葉 → 2 見る所（光る）→ 3 答えに 近い（docs/design/12_1日目の流れ.md §3）。
 * パネルが 開いて いる 間は 出さない（パネルの 💡 と 重ならない）。
 */
function HintBubble() {
  const objective = usePlay((s) => s.objective);
  const level = usePlay((s) => s.hintLevel);
  const line = usePlay((s) => s.line);
  const panel = usePlay((s) => s.panel);
  const choice = usePlay((s) => Boolean(s.choice));
  const [folded, setFolded] = useState<unknown>(null);
  const ladderId = useId();
  if (!objective || level === 0 || line || choice || panelCovers(panel)) return null;
  // 3D を 歩かせる パネル（テスターの 仕事）は 下に 案内の 帯が あるので、その 上に 出す
  const bottom = panel ? "bottom-40" : "bottom-6";
  if (objective.ladder) {
    const manualNear = objective.ladder.nearOnRequest && level >= 2;
    const openNear = level >= LADDER_STEPS && folded !== objective;
    const visibleLevel = manualNear && !openNear ? 2 : Math.min(level, LADDER_STEPS);
    const toggleNear = () => {
      if (openNear) {
        setFolded(objective);
        return;
      }
      setFolded(null);
      // 見た 段だけ 先生の 画面に 残す。別の 目当てや パネルには 引き継がない。
      usePlay.setState((s) =>
        s.objective === objective && !panelCovers(s.panel) && !s.line && s.hintLevel === 2
          ? { hintLevel: LADDER_STEPS }
          : s,
      );
    };
    return (
      <div
        className={`pop phone:left-2 low:right-2 low:left-auto low:bottom-2 pointer-events-auto absolute ${bottom} left-4 flex items-end gap-2`}
        data-testid="hint-bubble"
        data-level={visibleLevel}
      >
        <img
          src={`${BASE}img/nexmax/guide.webp`}
          alt=""
          className="bob phone:h-14 phone:w-14 h-24 w-24"
        />
        <div className="glass-light text-ink pretty-scroll phone:max-h-[calc(var(--panel-h)-2rem)] phone:max-w-[calc(100vw-5.25rem)] phone:overflow-y-auto phone:p-2 low:w-[min(52vw,24rem)] w-[24rem] max-w-[calc(100vw-8rem)] rounded-[var(--r-card)] rounded-bl-md p-3">
          <div id={ladderId}>
            <LadderSteps ladder={objective.ladder} level={visibleLevel} />
          </div>
          {manualNear && (
            <button
              type="button"
              className="btn btn-gold mt-2 min-h-11 px-4 pt-2 pb-1 text-sm"
              onClick={toggleNear}
              aria-expanded={openNear}
              aria-controls={ladderId}
              data-testid="objective-near-toggle"
            >
              <IconBulb className="h-4 w-4" />
              <RubyText text={t(openNear ? "hint.nearHide" : "hint.nearOpen")} />
            </button>
          )}
        </div>
      </div>
    );
  }
  const hint = objective.hints[level - 1];
  if (!hint) return null;
  return (
    <div
      className={`pop phone:right-2 phone:left-2 low:left-auto low:bottom-2 absolute ${bottom} left-4 flex items-end gap-2`}
      key={level}
    >
      <img
        src={`${BASE}img/nexmax/guide.webp`}
        alt=""
        className="bob phone:h-14 phone:w-14 h-24 w-24"
      />
      <div className="glass-light text-ink phone:text-base pointer-events-auto flex max-w-sm items-start gap-2 rounded-[var(--r-card)] rounded-bl-md px-4 py-3 text-lg font-bold">
        <div className="min-w-0 flex-1">
          <span className="tag tag-amber mr-2">
            <IconBulb className="h-3.5 w-3.5" />
            <RubyText text={t("hud.hint")} />
          </span>
          <GlossText text={hint} />
        </div>
        <SpeakButton text={hint} who="nexmax" variant="icon" stopPropagation testid="hint-speak" />
      </div>
    </div>
  );
}

function ChapterBanner() {
  const no = usePlay((s) => s.chapterBanner);
  const stageId = usePlay((s) => s.stageId);
  if (!no) return null;
  return (
    <div className="absolute inset-0 grid place-items-center">
      <div
        className="pop bubble low:px-14 low:pt-5 low:pb-3 bg-[#1f7a86] px-16 pt-7 pb-5 text-center text-white"
        data-testid="chapter-banner"
      >
        <p className="text-sm leading-none font-extrabold tracking-widest text-[#d8f3ee]">
          {stageId.toUpperCase()}
        </p>
        <p className="text-4xl leading-[1.9] font-black">
          <RubyText text={t("hud.chapter", { no })} />
        </p>
      </div>
    </div>
  );
}

/** 選択肢の 列の 数。短い 答えは 横に ならべ、長い 答えは 2列・3列に して、箱の 高さを おさえる。 */
function choiceColumns(options: readonly string[]): string {
  const longest = Math.max(...options.map((o) => [...o].length));
  if (options.length >= 4)
    return longest <= 9 ? "grid-cols-2 md:grid-cols-4" : "grid-cols-1 md:grid-cols-2";
  if (options.length === 3)
    return longest <= 9 ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-1 lg:grid-cols-3";
  return longest <= 5 ? "grid-cols-2" : "grid-cols-1 md:grid-cols-2";
}

/** スマホの 横は 高さが 無いので、短い 3つは 1行に、ほかは 2列に する（問いの 看板が かくれない）。 */
function lowColumns(options: readonly string[]): string {
  if (options.length < 3) return "";
  return options.length === 3 && options.every((o) => [...o].length <= 16)
    ? "low:grid-cols-3"
    : "low:grid-cols-2";
}

/**
 * 選択肢。「電光掲示板を 読みましょう」の ように 3D の 物を 見て 答える 問いが 多いので、
 * まん中に 出さず、セリフと 同じ 下の 段に 低く 出し、画面を 暗く しない（看板・案内板が 見えた ままに なる）。
 */
function Choice() {
  const choice = usePlay((s) => s.choice);
  useEffect(() => () => stopSpeak(), [choice?.prompt]);
  if (!choice) return null;
  return (
    <div className="absolute inset-x-0 bottom-0 flex justify-center p-2 sm:p-3">
      <div
        className="glass-rainbow pop text-ink pretty-scroll low:gap-1 low:px-4 low:pt-1.5 low:pb-3 pointer-events-auto flex max-h-[var(--panel-h)] w-full max-w-5xl flex-col gap-2 overflow-y-auto rounded-[2.2rem] px-4 pt-2.5 pb-4 sm:px-7"
        role="group"
        aria-label={choice.prompt}
        data-testid="choice"
        data-cover
      >
        <div className="flex items-center gap-3">
          <p className="phone:text-[1.15rem] phone:leading-[1.9] low:text-lg min-w-0 flex-1 text-xl leading-[2] font-extrabold sm:text-2xl sm:leading-[1.9]">
            <RubyText text={choice.prompt} />
          </p>
          {/* せまい 幅では「聞く」の 字を 省いて、問いの 文の はばを 広く とる */}
          <SpeakButton
            text={choice.prompt}
            who="nexmax"
            className="max-sm:px-2.5 max-sm:[&>span:last-child]:hidden"
            testid="choice-speak"
          />
        </div>
        <div
          className={`low:gap-x-3 low:gap-y-2 grid gap-x-4 gap-y-3 px-1 pb-1.5 ${choiceColumns(choice.options)} ${lowColumns(choice.options)}`}
        >
          {choice.options.map((o, i) => (
            <button
              key={o}
              type="button"
              className="opt text-lg leading-[1.8]"
              onClick={() => {
                stopSpeak();
                playActions.choose(i);
              }}
              data-testid={`choice-${i}`}
            >
              <OptHand />
              <RubyText text={o} />
            </button>
          ))}
        </div>
        {!choice.noWords && (
          <GlossChips className="-mt-1" texts={choice.options} ask={choice.prompt} />
        )}
      </div>
    </div>
  );
}

function Verdict() {
  const verdict = usePlay((s) => s.verdict);
  useEffect(() => () => stopSpeak(), [verdict?.text]);
  if (!verdict) return null;
  return (
    <div className="phone:top-auto phone:bottom-0 phone:px-2 phone:pb-3 pointer-events-auto absolute inset-x-0 top-[20%] flex justify-center p-4">
      <div
        role="group"
        // せまい 幅（スマホ）では、ボタンを 文の 下の 段に 回す（文が 1字ずつ 縦に ならばない）
        className="pop glass-rainbow low:flex-nowrap low:pl-4 low:gap-3 low:px-5 low:pt-6 low:pb-3.5 relative flex max-w-2xl cursor-pointer flex-wrap items-center gap-3 rounded-[2.4rem] px-5 pt-7 pb-4 text-left sm:flex-nowrap sm:gap-5 sm:px-8 sm:pt-8 sm:pb-5"
        onClick={() => {
          stopSpeak();
          playActions.advance();
        }}
        data-testid="verdict"
        data-cover
      >
        {/* 正解・不正解を はっきり 書いた 名札 */}
        <span
          className={`name-tag absolute -top-5 left-7 ${verdict.ok ? "bg-[#23875f]" : "bg-[#c4465b]"}`}
        >
          <RubyText text={t(verdict.ok ? "hud.correct" : "hud.wrong")} />
        </span>
        <span
          className={`grid h-13 w-13 shrink-0 place-items-center rounded-full text-white sm:h-16 sm:w-16 ${verdict.ok ? "bg-[#2a9f70]" : "bg-[#d9566b]"}`}
        >
          {verdict.ok ? <IconCheck className="h-9 w-9" /> : <IconClose className="h-8 w-8" />}
        </span>
        <span className="phone:text-xl phone:leading-[1.95] low:min-w-0 min-w-[60%] flex-1 text-2xl leading-loose font-extrabold sm:min-w-0">
          <RubyText text={verdict.text} />
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-2">
          <SpeakButton
            text={verdict.text}
            who="nexmax"
            stopPropagation
            className="low:max-sm:px-3 low:max-sm:[&>span:last-child]:hidden"
            testid="verdict-speak"
          />
          <button
            type="button"
            className="btn btn-primary min-h-11 shrink-0 px-5 pt-2.5 pb-1.5 text-base leading-snug"
            onClick={(e) => {
              e.stopPropagation();
              stopSpeak();
              playActions.advance();
            }}
          >
            <RubyText text={t("hud.next")} />
            <IconPlay className="h-4 w-4" />
          </button>
        </span>
      </div>
    </div>
  );
}

function Dream() {
  const dream = usePlay((s) => s.dream);
  // 1日の 時計（台本の day-clock）は 同じ「つぎへ」の 待ちで、絵だけ ちがう
  const dayClock = usePlay((s) => s.dayClock);
  const dreamImage = usePlay((s) => s.dreamImage);
  const dreamTitle = usePlay((s) => s.dreamTitle);
  const [imgOk, setImgOk] = useState(true);
  // 日付と 時間の 札・寝て いる 間も 同じ「つぎへ」の 待ち（dream を 空に する）。出すのは TimeOverlays
  const timed = usePlay((s) => Boolean(s.timeCard || s.sleep));
  if (dayClock) return <DayClockOverlay />;
  if (timed) return null;
  if (!dream) return null;
  const showImg = Boolean(dreamImage) && imgOk;
  // 絵があり、位置の決まった名前は絵の中に。それ以外は下に絵文字つきで並べる。
  const placed = showImg ? dream.filter((d) => d.x !== undefined && d.y !== undefined) : [];
  const rest = dream.filter((d) => !placed.includes(d));
  return (
    <div className="veil pointer-events-auto absolute inset-0 grid place-items-center p-4">
      {/* 中の ことば（買い物 など）は 押すと ことばの カード。それ 以外の 所を 押すと 進む */}
      <div
        className="pop glass-light text-ink phone:max-h-full phone:gap-3 phone:overflow-y-auto phone:rounded-[2rem] phone:px-4 phone:py-4 flex cursor-pointer flex-col items-center gap-5 rounded-[3rem] px-10 py-8 shadow-2xl"
        onClick={() => playActions.advance()}
        data-testid="dream"
      >
        <p className="text-xl font-extrabold">
          <GlossText text={dreamTitle ?? t("hud.dream")} />
        </p>
        {showImg && dreamImage && (
          <div className="phone:w-[min(86vw,calc((var(--app-h)-11rem)*1.5))] low:w-[min(80vw,calc((var(--app-h)-8.5rem)*1.5))] @container relative w-[min(80vw,760px,calc((100vh-15rem)*1.5))]">
            <img
              src={`${BASE}${dreamImage.replace(/^\//, "")}`}
              alt=""
              className="block aspect-[3/2] w-full rounded-[2rem] object-contain"
              onError={() => setImgOk(false)}
              data-testid="dream-image"
            />
            {/* 絵の中の丸の すぐ下に、どこで 何をするかを重ねる */}
            {placed.map((d) => (
              <span
                key={d.text}
                className="text-ink absolute -translate-x-1/2 rounded-full border-2 border-white bg-[#fffaeb] px-[1.6cqw] py-[0.6cqw] text-[clamp(0.7rem,2.1cqw,1rem)] leading-tight font-extrabold whitespace-nowrap shadow-md"
                style={{ left: `${d.x}%`, top: `${d.y}%` }}
                data-testid="dream-label"
              >
                <GlossText text={d.text} />
              </span>
            ))}
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-5">
          {rest.map((d) => (
            <div
              key={d.text}
              className="cream-box flex w-40 flex-col items-center gap-2 rounded-3xl p-4"
            >
              <span className="text-6xl">
                <EmojiText text={d.icon ?? ""} />
              </span>
              <span className="text-center text-lg font-extrabold">
                <GlossText text={d.text} />
              </span>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="btn btn-primary min-h-11 px-6 pt-2.5 pb-1.5 text-base"
          data-testid="dream-next"
        >
          <RubyText text={t("hud.next")} />
          <IconPlay className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
