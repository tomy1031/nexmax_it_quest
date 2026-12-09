import { useEffect, useState } from "react";
import { dialogueNext } from "@/lib/dialogue-back";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { playActions, usePlay } from "@/stages/play-store";
import { questEvents } from "@/stages/events";
import { player } from "@/three/player";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { IconBulb, IconCheck, IconClose, IconMenu } from "@/ui/icons";
import { Menu } from "@/ui/hud/Menu";
import { LineMark } from "@/ui/LineMark";
import { Panels } from "@/ui/hud/Panels";
import { SamplePick } from "@/ui/hud/SamplePick";
import { MemoBox } from "@/ui/hud/MemoPanel";
import { Dialogue } from "@/ui/hud/Dialogue";
import { TipCard } from "@/ui/hud/TipCard";
import { WhyCard } from "@/ui/hud/WhyCard";
import { WordCard } from "@/ui/hud/WordCard";
import { WordHelp } from "@/ui/hud/WordHelp";
import { WordPreview } from "@/ui/hud/WordPreview";
import { WordCheck } from "@/ui/hud/WordCheck";
import { LockScreen } from "@/ui/hud/LockScreen";

const BASE = import.meta.env.BASE_URL;

/**
 * 3D の上に重ねる表示。いま する こと（上）・セリフ（下）・選択肢・豆知識・判定・メニュー。
 * 中身はどれも台本のデータ。VR では同じデータを 3D の板に描く（docs/design/00_全体設計.md）。
 */
export function Hud() {
  const [menu, setMenu] = useState(false);
  const line = usePlay((s) => s.line);
  const verdict = usePlay((s) => s.verdict);
  const dream = usePlay((s) => s.dream);
  const wordCard = usePlay((s) => Boolean(s.wordCard || s.why));
  // 画面の まん中に 大きい カードが 出て いる 間（豆知識・ことばの 予告と チェック・夢・章の 見出し）
  const covered = usePlay((s) =>
    Boolean(s.tip || s.wordPreview || s.wordCheck || s.dream || s.chapterBanner),
  );

  // スペース・エンターで「つぎへ」（ことばの カードが 開いて いる 間は 進めない）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (menu || wordCard) return;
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
  }, [line, verdict, dream, menu, wordCard]);

  return (
    <div className="pointer-events-none absolute inset-0 z-10 select-none">
      {/* 選ぶ 問題の うしろの 幕は、左上・右上の カードより 下に 置く（やる こと・メモが 灰色に 見えない） */}
      <ChoiceScrim />
      {/* 左上: いま する こと と、やる ことの リスト（たてに ならべる）。大きい カードが 出て いる 間は かくす */}
      <div
        className={`absolute top-3 left-3 flex flex-col items-start gap-2 transition-opacity duration-200 ${covered ? "pointer-events-none opacity-0" : ""}`}
        aria-hidden={covered}
      >
        <ObjectiveBar />
        <TodoList />
      </div>
      {/* メニューは、問題・パネル・豆知識が出ている間も押せる（その上に出す。閉じたら問題にもどる。tomy さん 2026-11-22） */}
      <button
        type="button"
        className="btn btn-ghost pointer-events-auto absolute top-3 right-3 z-[25] min-h-12 px-4 text-base"
        onClick={() => setMenu(true)}
        data-testid="hud-menu"
        data-cheer-target
      >
        <IconMenu className="h-5 w-5" />
        <RubyText text={t("hud.menu")} />
      </button>
      <div
        className={`transition-opacity duration-200 ${covered ? "pointer-events-none opacity-0" : ""}`}
        aria-hidden={covered}
      >
        <MemoBox />
      </div>
      <HintBubble />
      <ChapterBanner />
      <Dialogue />
      <EmoteButton />
      <SamplePick />
      <Choice />
      <Verdict />
      <Dream />
      <TipCard />
      <Panels />
      <WordPreview />
      <WordCheck />
      <LockScreen />
      {menu && <Menu onClose={() => setMenu(false)} />}
      <WordHelp />
      {/* ことばの カードは、メニュー・パネル・豆知識の 上にも 出す */}
      <WordCard />
      <WhyCard />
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
          : null,
  );
  const [busy, setBusy] = useState(false);
  if (!kind) return null;
  return (
    <div className="pointer-events-auto absolute bottom-6 left-1/2 -translate-x-1/2">
      <button
        type="button"
        className="btn btn-primary pop min-h-16 px-9 text-2xl"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          player.emote = { kind, until: performance.now() + 1400 };
          window.setTimeout(() => {
            setBusy(false);
            questEvents.emit(`emote:${kind}`);
          }, 1300);
        }}
        data-testid={`emote-${kind}`}
      >
        {kind === "bow" ? "🙇" : "✋"}{" "}
        <RubyText text={t(kind === "bow" ? "emote.bow" : "emote.raise")} />
      </button>
    </div>
  );
}

function ObjectiveBar() {
  const objective = usePlay((s) => s.objective);
  // ヒントを ひらいた「いま すること」（ちがう目的に かわったら、自然に とじる）
  const [hintFor, setHintFor] = useState<unknown>(null);
  if (!objective) return null;
  const hintOpen = hintFor === objective;
  const hint = objective.hints[0];
  return (
    <div
      className={`glass pop text-ink flex max-w-[min(72vw,600px)] flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[24px] py-2.5 pr-4 pl-3 ${hint ? "pointer-events-auto cursor-pointer" : ""}`}
      data-testid="objective"
      // 押すと ヒントを1つ出す（Codex の UI の相談 3）
      onClick={() => hint && setHintFor(hintOpen ? null : objective)}
    >
      <span className="pill pill-leaf shrink-0 py-1 text-sm">
        <RubyText text={t("hud.objective")} />
      </span>
      {objective.lines.map((id) => (
        <LineMark key={id} id={id} />
      ))}
      <span className="text-[22px] leading-[1.9] font-extrabold">
        <RubyText text={objective.text} />
      </span>
      {hint && !hintOpen && (
        <span className="pill pill-cocoa py-1 text-sm">
          <IconBulb className="h-3.5 w-3.5" />
          <RubyText text={t("hud.objectiveTap")} />
        </span>
      )}
      {hint && hintOpen && (
        <span className="bg-amber-soft text-ink w-full rounded-2xl px-3 py-1.5 text-lg leading-[1.9] font-bold">
          <span className="pill pill-amber mr-2 py-0.5 text-sm">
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
 */
function TodoList() {
  const todos = usePlay((s) => s.todos);
  const hide = useSettings((s) => s.hideDoneTodos ?? false);
  const setSettings = useSettings((s) => s.setSettings);
  if (todos.length === 0) return null;
  const shown = hide ? todos.filter((x) => !x.done) : todos;
  const doneCount = todos.filter((x) => x.done).length;
  return (
    <div
      className="glass text-ink pointer-events-auto w-[min(62vw,330px)] rounded-[24px] px-4 py-3"
      data-testid="todo-list"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-base font-extrabold">
          <span
            className="bg-leaf-btn grid h-5 w-5 place-items-center rounded-full text-white"
            aria-hidden
          >
            <IconCheck className="h-3 w-3" />
          </span>
          <RubyText text={t("hud.todo")} />
          <span className="bg-paper-3 text-cocoa border-line rounded-full border px-2 py-px text-sm font-extrabold tabular-nums">
            {doneCount}/{todos.length}
          </span>
        </span>
        {doneCount > 0 && (
          <button
            type="button"
            className="pill pill-cocoa min-h-7 text-xs transition hover:brightness-110"
            onClick={() => setSettings({ hideDoneTodos: !hide })}
            data-testid="todo-toggle"
          >
            <RubyText text={t(hide ? "hud.todoShow" : "hud.todoHide")} />
          </button>
        )}
      </div>
      <ul className="flex flex-col gap-2">
        {shown.map((x) => (
          <li
            key={x.id}
            className={`pop flex items-start gap-2.5 text-[17px] leading-[1.75] font-bold ${x.done ? "text-cocoa/70" : "text-ink"}`}
            data-testid={`todo-${x.id}`}
            data-done={x.done}
          >
            <span
              className={`mt-1 grid h-[22px] w-[22px] shrink-0 place-items-center rounded-lg border-2 ${x.done ? "border-leaf-btn bg-leaf-btn" : "border-line-2 bg-white shadow-[inset_0_2px_3px_rgb(92_62_38/0.1)]"}`}
              aria-label={x.done ? t("hud.todoDone") : undefined}
            >
              {x.done && <IconCheck className="h-3.5 w-3.5 text-white" />}
            </span>
            <span className={x.done ? "line-through decoration-2" : ""}>
              <RubyText text={x.text} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function HintBubble() {
  const objective = usePlay((s) => s.objective);
  const level = usePlay((s) => s.hintLevel);
  const line = usePlay((s) => s.line);
  if (!objective || level === 0 || line) return null;
  const hint = objective.hints[level - 1];
  if (!hint) return null;
  return (
    <div className="pop absolute bottom-7 left-4 flex items-end gap-1" key={level}>
      <img src={`${BASE}img/nexmax/guide.webp`} alt="" className="bob h-24 w-24" />
      <div className="glass-light text-ink pointer-events-auto relative mb-6 max-w-md rounded-[24px] px-4 py-3 text-xl leading-[1.95] font-bold">
        {/* ふきだしの しっぽ（ネクマックスの 方へ） */}
        <span
          className="border-line absolute bottom-4 -left-[9px] h-4 w-4 rotate-45 border-b-2 border-l-2 bg-[#fff9ec]"
          aria-hidden
        />
        <span className="pill pill-amber mr-2 py-0.5 text-sm">
          <IconBulb className="h-3.5 w-3.5" />
          <RubyText text={t("hud.hint")} />
        </span>
        <GlossText text={hint} />
      </div>
    </div>
  );
}

function ChapterBanner() {
  const no = usePlay((s) => s.chapterBanner);
  const stageId = usePlay((s) => s.stageId);
  if (!no) return null;
  return (
    <div className="scrim fade-in absolute inset-0 grid place-items-center">
      <div
        className="pop glass-light text-ink relative rounded-[40px] px-16 py-7 text-center"
        data-testid="chapter-banner"
      >
        <Sparkle className="absolute -top-3 left-7 h-7 w-7 text-[#f5bf3b]" />
        <Sparkle className="absolute right-8 -bottom-2.5 h-5 w-5 text-[#f7a8c4]" />
        <p className="text-leaf-deep text-sm font-extrabold tracking-[0.28em]">
          {stageId.toUpperCase()}
        </p>
        <p className="text-[44px] leading-[1.7] font-extrabold">
          <RubyText text={t("hud.chapter", { no })} />
        </p>
        <span
          className="mx-auto mt-1 block h-1.5 w-24 rounded-full bg-[linear-gradient(90deg,#f7a8c4,#f5bf3b,#74dec0)]"
          aria-hidden
        />
      </div>
    </div>
  );
}

/** きらっと 光る 小さい 飾り（4つの 先の ある 星。CSS の 形）。 */
function Sparkle({ className }: { className?: string }) {
  return (
    <span
      className={`inline-block bg-current ${className ?? ""}`}
      style={{
        clipPath: "polygon(50% 0, 61% 39%, 100% 50%, 61% 61%, 50% 100%, 39% 61%, 0 50%, 39% 39%)",
      }}
      aria-hidden
    />
  );
}

/** 選ぶ 問題の うしろの 幕（下だけ 色が つく。上の 3D の 看板・掲示板は 見える）。 */
function ChoiceScrim() {
  const on = usePlay((s) => Boolean(s.choice));
  if (!on) return null;
  return <div className="scrim-bottom fade-in pointer-events-auto absolute inset-0" />;
}

/**
 * 選ぶ 問題。カードは 画面の 下に 出す（答えに 要る 3D の 看板・掲示板を かくさない。Codex の UI 改善案 2026-12-09）。
 * 短い 答え（6字まで）は 横に ならべ、長い 答えは たてに ならべる。
 */
function Choice() {
  const choice = usePlay((s) => s.choice);
  if (!choice) return null;
  const short = choice.options.every((o) => o.replace(/\s/g, "").length <= 6);
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center px-3 pb-4 sm:px-6 sm:pb-6">
      <div
        className="glass-light pop text-ink pointer-events-auto flex max-h-[calc(100vh-6rem)] w-full max-w-[820px] flex-col gap-3.5 overflow-y-auto rounded-[32px] px-6 py-5"
        data-testid="choice"
      >
        <p className="text-center text-[24px] leading-[2] font-extrabold">
          <RubyText text={choice.prompt} />
        </p>
        <div className={short ? "flex flex-wrap justify-center gap-3" : "flex flex-col gap-3"}>
          {choice.options.map((o, i) => (
            <button
              key={o}
              type="button"
              className={`btn btn-ghost min-h-16 justify-start gap-3 py-2.5 pr-6 pl-3 text-left text-[22px] leading-[1.8] ${short ? "min-w-44 flex-1" : "w-full"}`}
              onClick={() => playActions.choose(i)}
              data-testid={`choice-${i}`}
            >
              <span
                className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/20 text-xl font-black tabular-nums shadow-[inset_0_1px_0_rgb(255_255_255/0.3)]"
                aria-hidden
              >
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <RubyText text={o} />
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * 判定（正解・不正解を はっきり 書く）。上から「判定 → 理由の 1文 → つぎへ」。
 * カードは クリームの 地。正解は みどり、不正解は コーラルの ふちと しるし。
 */
function Verdict() {
  const verdict = usePlay((s) => s.verdict);
  if (!verdict) return null;
  const ok = verdict.ok;
  return (
    <div className="pointer-events-auto absolute inset-x-0 bottom-0 flex justify-center px-3 pb-4 sm:px-6 sm:pb-6">
      <button
        type="button"
        className={`pop glass-light text-ink flex w-full max-w-[820px] items-center gap-5 rounded-[32px] border-[3px] px-6 py-5 text-left ${ok ? "border-leaf-btn" : "border-coral-btn"}`}
        onClick={() => playActions.advance()}
        data-testid="verdict"
        data-ok={ok}
      >
        <span
          className={`stamp grid h-[72px] w-[72px] shrink-0 place-items-center rounded-full text-white shadow-[inset_0_3px_0_rgb(255_255_255/0.28),0_4px_0_rgb(0_0_0/0.14)] ${ok ? "bg-leaf-btn" : "bg-coral-btn"}`}
        >
          {ok ? <IconCheck className="h-10 w-10" /> : <IconClose className="h-9 w-9" />}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span
            className={`text-[28px] leading-[1.7] font-black ${ok ? "text-leaf-deep" : "text-coral-deep"}`}
          >
            <RubyText text={t(ok ? "hud.correct" : "hud.wrong")} />
          </span>
          <span className="text-[22px] leading-[2] font-extrabold">
            <RubyText text={verdict.text} />
          </span>
        </span>
        <span className="btn btn-primary min-h-12 shrink-0 gap-1.5 self-end px-5 py-2 text-lg">
          <RubyText text={t("hud.next")} />
          <span className="next-nudge" aria-hidden>
            ▶
          </span>
        </span>
      </button>
    </div>
  );
}

function Dream() {
  const dream = usePlay((s) => s.dream);
  const dreamImage = usePlay((s) => s.dreamImage);
  const [imgOk, setImgOk] = useState(true);
  if (!dream) return null;
  const showImg = Boolean(dreamImage) && imgOk;
  // 絵があり、位置の決まった名前は絵の中に。それ以外は下に絵文字つきで並べる。
  const placed = showImg ? dream.filter((d) => d.x !== undefined && d.y !== undefined) : [];
  const rest = dream.filter((d) => !placed.includes(d));
  return (
    <div className="fade-in pointer-events-auto absolute inset-0 grid place-items-center bg-[radial-gradient(circle,rgba(255,214,231,0.55),rgba(74,52,40,0.5))] p-4">
      <button
        type="button"
        className="pop glass-light text-ink flex flex-col items-center gap-5 rounded-[3rem] px-10 py-8 shadow-2xl"
        onClick={() => playActions.advance()}
        data-testid="dream"
      >
        <p className="text-xl font-extrabold">
          <RubyText text={t("hud.dream")} />
        </p>
        {showImg && dreamImage && (
          <div className="@container relative w-[min(80vw,760px,calc((100vh-15rem)*1.5))]">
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
                className="text-ink border-line bg-paper absolute -translate-x-1/2 rounded-full border-2 px-[1.6cqw] py-[0.6cqw] text-[clamp(0.7rem,2.1cqw,1rem)] leading-tight font-extrabold whitespace-nowrap shadow-md"
                style={{ left: `${d.x}%`, top: `${d.y}%` }}
                data-testid="dream-label"
              >
                <RubyText text={d.text} />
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
              <span className="text-6xl">{d.icon}</span>
              <span className="text-center text-lg font-extrabold">
                <RubyText text={d.text} />
              </span>
            </div>
          ))}
        </div>
        <span className="btn btn-primary min-h-12 gap-1.5 px-6 text-lg">
          <RubyText text={t("hud.next")} />
          <span className="next-nudge" aria-hidden>
            ▶
          </span>
        </span>
      </button>
    </div>
  );
}
