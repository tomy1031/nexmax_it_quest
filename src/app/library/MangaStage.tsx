import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import { calmMotion } from "@/app/library/book-open";
import {
  buildUnits,
  cameraFor,
  isNarrator,
  readMs,
  unionRect,
  type Beat,
  type Rect,
  type Unit,
} from "@/app/library/manga-direction";
import { DoneMark, R, Zoom } from "@/app/library/parts";
import type { LibraryManga } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import { kashiOf } from "@/lib/manga-kashi";
import { LIBRARY, libraryImg, useLibrary } from "@/lib/library";
import { speakJa, speechAudible, stopSpeak, useCanSpeak, useSpeakState } from "@/lib/speak";
import { voiceProfileFor } from "@/lib/speaker-voices";
import { useSettings } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { usePlay } from "@/stages/play-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";
import { RubyText } from "@/ui/RubyText";
import "./manga-anime.css";

const BASE = import.meta.env.BASE_URL;

/** 話す 人の 札の 色（登場人物の 並びの 順。濃い 地なので 字と ふりがなは 白）。 */
const ACCENTS = ["#258be0", "#1f9e68", "#d9821a", "#e25868", "#8a5cd1", "#2a9bb0", "#b8577f"];
const NARRATION = "#7a6457";

/** 人物の 顔の 絵（あれば。ヘンディさんは チャットや 報告の 画面と 同じ 絵）。無い 人は 名前の 1字目（かな）か 人の しるし。 */
const FACES: Record<string, { src: string; pos: string; size: string }> = {
  hendy: { src: "img/people/hendy.webp", pos: "50% 50%", size: "cover" },
  okuda: { src: "library/img/characters/okuda/portrait.webp", pos: "58% 17%", size: "213%" },
  nexmax: { src: "img/nexmax/hello.webp", pos: "50% 30%", size: "135%" },
};

const SPEEDS: { key: UiKey; f: number }[] = [
  { key: "library.anime.slow", f: 0.8 },
  { key: "library.anime.normal", f: 1 },
  { key: "library.anime.fast", f: 1.35 },
];

/** 絵の 左右の あき: 明るい 紙に、うすい 点の 模様（絵の 色で 暗く しない）。 */
const PAPER =
  "bg-[#fdf1d6] bg-[radial-gradient(#f3dfb4_2px,transparent_2.6px)] bg-[length:22px_22px]";

const VOICE_KEY = "nexmax-it-quest:manga-voice";

interface Speaker {
  name: string;
  role?: string;
  color: string;
  narrator: boolean;
  /** 画面の 字（パソコン・スマホ・ノート）。 */
  screen?: boolean;
  face?: { src: string; pos: string; size: string };
  initial: string;
}

/** 先輩が 貸して くれた まんが（ステージの 中。src/ui/manga/MangaKashi.tsx）: 読む 所だけを わたす。 */
export interface MangaLend {
  units: Unit[];
  /** さいごまで 読んだ（読みおわりの 画面は 出さない）。 */
  onFinish: () => void;
  /** すぐに 読みはじめる（もう 一度「おして 読みはじめる」を 出さない）。 */
  go?: boolean;
}

/**
 * まんがを アニメで 読む（/library/manga/:id の はじめの 見方。docs/design/11_ネクストメイクライブラリ.md §10）。
 * 1コマずつ カメラが 寄り、その コマの セリフを 1行ずつ 出して、声で 読む。オートで 進む・手で 進める。
 */
export function MangaStage({
  manga,
  initial,
  onIndex,
  onPageView,
  onBack,
  lend,
}: {
  manga: LibraryManga;
  initial: number;
  onIndex?: (unit: number) => void;
  onPageView?: () => void;
  onBack?: () => void;
  /** 貸して もらった ときは、しおり・「読んだ」・ほかの 本への 道を 出さない。 */
  lend?: MangaLend;
}) {
  const all = useMemo(() => buildUnits(manga), [manga]);
  const units = lend?.units ?? all;
  const lastUnit = units.length - 1;
  const markDone = useLibrary((s) => s.markDone);
  const setBookmark = useLibrary((s) => s.setBookmark);
  const done = useLibrary((s) => s.done);
  const sound = useSettings((s) => s.sound);
  const canSpeak = useCanSpeak();
  const [calm] = useState(calmMotion);

  const [pos, setPos] = useState({ unit: Math.min(initial, lastUnit), beat: 0 });
  // つづきを 読む ときは、もう 一度「おして 読みはじめる」を 出さない
  const [started, setStarted] = useState(Boolean(lend?.go));
  const [playing, setPlaying] = useState(Boolean(lend?.go));
  const [finished, setFinished] = useState(false);
  /** 読み終えた ひと間（これと ちがう 間は「話して いる」）。 */
  const [endedKey, setEndedKey] = useState("");
  const [speed, setSpeed] = useState(1);
  const [voiceOn, setVoiceOn] = useState(() => localStorage.getItem(VOICE_KEY) !== "off");
  const [zoom, setZoom] = useState(false);
  const [showWords, setShowWords] = useState(false);
  const [flip, setFlip] = useState<{
    key: number;
    unit: Unit;
    cam: CamState;
    back: boolean;
  } | null>(null);

  const unit = units[pos.unit]!;
  const beat: Beat = unit.beats[pos.beat] ?? unit.beats[0]!;
  const page = manga.pages[unit.pageIndex]!;
  const voiceUsable = voiceOn && sound && canSpeak && speechAudible();

  const speakers = useMemo(() => {
    const map = new Map<string, Speaker>();
    manga.characters.forEach((c, i) =>
      map.set(c.id, {
        name: c.name,
        role: c.role,
        color: ACCENTS[i % ACCENTS.length]!,
        narrator: isNarrator(c.id),
        screen: c.id === "gamen",
        face: FACES[c.id],
        initial: /^[ぁ-んァ-ヶ]/.test(c.name) ? c.name[0]! : "",
      }),
    );
    if (!map.has("narration"))
      map.set("narration", {
        name: t("library.narration"),
        color: NARRATION,
        narrator: true,
        initial: "",
      });
    if (!map.has("gamen"))
      map.set("gamen", {
        name: t("library.anime.screen"),
        color: NARRATION,
        narrator: true,
        screen: true,
        initial: "",
      });
    return map;
  }, [manga.characters]);

  // ── カメラ ───────────────────────────────────────
  const stageRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 800, h: 450 });
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /** いまの ひと間で 映す 四角と、たて長の コマを 流す 位置。 */
  const shot = useMemo(() => shotOf(unit, pos.beat), [unit, pos.beat]);
  const [cam, setCam] = useState<CamState>({ rect: shot.rect, progress: shot.progress, ms: 0 });
  const prevShot = useRef({ unit: pos.unit, rect: shot.rect });
  useEffect(() => {
    const prev = prevShot.current;
    prevShot.current = { unit: pos.unit, rect: shot.rect };
    if (prev.unit !== pos.unit || calm) {
      setCam({ rect: shot.rect, progress: shot.progress, ms: 0 });
      return;
    }
    if (sameRect(prev.rect, shot.rect)) {
      setCam({ rect: shot.rect, progress: shot.progress, ms: 700 });
      return;
    }
    // 次の コマへ: いったん 少し 引いて（両方が 入る 所）、それから 寄る
    setCam({ rect: unionRect(prev.rect, shot.rect), progress: undefined, ms: 380 });
    const id = window.setTimeout(
      () => setCam({ rect: shot.rect, progress: shot.progress, ms: 720 }),
      400,
    );
    return () => window.clearTimeout(id);
  }, [shot, pos.unit, calm]);

  // ── 進む・もどる ──────────────────────────────────
  const turnPage = useCallback(
    (to: number, back: boolean) => {
      if (!calm) setFlip({ key: Date.now(), unit: units[pos.unit]!, cam: { ...cam, ms: 0 }, back });
      playSfx("page");
      setPos({ unit: to, beat: back ? units[to]!.beats.length - 1 : 0 });
    },
    [calm, units, pos.unit, cam],
  );

  const next = useCallback(() => {
    setStarted(true);
    if (finished) return;
    if (pos.beat < unit.beats.length - 1) {
      setPos({ unit: pos.unit, beat: pos.beat + 1 });
    } else if (pos.unit < lastUnit) {
      turnPage(pos.unit + 1, false);
    } else if (lend) {
      setPlaying(false);
      lend.onFinish();
    } else {
      setPlaying(false);
      setFinished(true);
      playSfx("cheer");
    }
  }, [finished, pos, unit.beats.length, lastUnit, turnPage, lend]);

  const prev = useCallback(() => {
    setStarted(true);
    if (finished) {
      setFinished(false);
      return;
    }
    if (pos.beat > 0) setPos({ unit: pos.unit, beat: pos.beat - 1 });
    else if (pos.unit > 0) turnPage(pos.unit - 1, true);
  }, [finished, pos, turnPage]);

  const restart = () => {
    setFinished(false);
    setPos({ unit: 0, beat: 0 });
    setPlaying(true);
  };

  // しおり（ページ 単位）と「読んだ」
  const lent = Boolean(lend);
  useEffect(() => {
    if (lent) return;
    setBookmark(manga.id, pos.unit);
    onIndex?.(pos.unit);
  }, [lent, pos.unit, manga.id, setBookmark, onIndex]);
  useEffect(() => {
    if (finished) markDone(`manga:${manga.id}`);
  }, [finished, manga.id, markDone]);

  // ── 声と オート ───────────────────────────────────
  /** ページの おわり。貸して もらった まんがの さいごと、となりの 人と 話す 所では、オートで 先へ 行かない。 */
  const lastBeat = pos.beat >= unit.beats.length - 1;
  const holds = lastBeat && (Boolean(unit.talk) || (lent && pos.unit >= lastUnit));
  const held = useRef("");
  const nextRef = useRef(next);
  nextRef.current = next;
  const beatKey = `${pos.unit}:${pos.beat}`;
  const runKey = `${beatKey}:${playing ? 1 : 0}:${speed}`;
  const voiceKey = `manga:${manga.id}:${runKey}`;
  const voiceNow = Boolean(beat.line) && voiceUsable;
  const speakState = useSpeakState();
  const speaking =
    started &&
    !finished &&
    Boolean(beat.line) &&
    (voiceNow
      ? speakState.activeKey === voiceKey && speakState.status === "playing"
      : endedKey !== runKey);
  /** 名前の 読みは まんがの 読み方で 声に わたす（ほかの 字は 声の 読み替え speakText に まかせる）。 */
  const nameReadings = useMemo(() => {
    const own = new Map(manga.furigana.map(([w, r]) => [w, r] as const));
    return manga.characters.flatMap((c) => {
      const r = own.get(c.name);
      return r ? [[c.name, r] as const] : [];
    });
  }, [manga.furigana, manga.characters]);
  /** ことばの カードを 見て いる 間は、声と オートを 止めて 待つ。 */
  const reading = usePlay((s) => s.wordCard !== null);
  const wasReading = useRef(false);
  useEffect(() => {
    const back = wasReading.current;
    wasReading.current = reading;
    if (!started || finished || reading) return;
    // カードを 閉じた だけで、もう 読み終えた 行を もう一度 読まない（オートの ときは 次へ 進む ために 読む）
    if (back && !playing && endedKey === runKey) return;
    // オートを ここで 止めた だけなので、同じ 行を もう一度 読まない
    if (held.current === beatKey && !playing) return;
    held.current = "";
    const text = beat.line?.text ?? null;
    const f = SPEEDS[speed]!.f;
    let alive = true;
    let timer = 0;
    const after = () => {
      if (!alive) return;
      setEndedKey(runKey);
      if (playing && holds) {
        held.current = beatKey;
        setEndedKey(`${beatKey}:0:${speed}`);
        setPlaying(false);
        return;
      }
      if (playing) timer = window.setTimeout(() => alive && nextRef.current(), text ? 420 : 0);
    };
    const useVoice = voiceNow;
    if (useVoice) {
      const who = beat.line!.speaker;
      let spoken = text!;
      for (const [w, r] of nameReadings) spoken = spoken.replaceAll(w, r);
      speakJa(spoken, {
        who,
        key: voiceKey,
        rate: voiceProfileFor(who).rate * f,
        onEnd: after,
      });
    } else timer = window.setTimeout(after, readMs(text, f));
    return () => {
      alive = false;
      window.clearTimeout(timer);
      if (useVoice) stopSpeak();
    };
    // beat は beatKey で 決まる
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beatKey, started, playing, finished, speed, voiceUsable, reading]);
  useEffect(() => () => stopSpeak(), []);

  // キー: → つぎ・← もどる・スペース オート
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (zoom) return;
      if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft") prev();
      else if (e.key === " " && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        setStarted(true);
        setPlaying((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, zoom]);

  const touch = useRef<{ x: number; y: number } | null>(null);

  // ── 見た目に 要る もの ────────────────────────────
  const camera = cameraFor(cam.rect, unit, box, { progress: cam.progress });
  const line = beat.line;
  const who = line ? (speakers.get(line.speaker) ?? fallbackSpeaker(line.speaker)) : null;
  const lineWords = line ? manga.vocab.filter((v) => line.text.includes(v.term)) : [];
  const unitText = unit.beats.map((b) => b.line?.text ?? "").join("");
  const unitWords = manga.vocab.filter((v) => unitText.includes(v.term));
  const frameNo = beat.frame === null ? null : beat.frame + 1;
  const kaku = kashiOf(manga.id);
  const nextBook = useMemo(() => {
    const i = LIBRARY.manga.findIndex((m) => m.id === manga.id);
    const order = [...LIBRARY.manga.slice(i + 1), ...LIBRARY.manga.slice(0, i)];
    return order.find((m) => !done[`manga:${m.id}`]) ?? null;
  }, [manga.id, done]);

  return (
    <main
      className={`bg-pastel-page flex h-full flex-col overflow-hidden ${calm ? "manga-calm" : ""}`}
      data-testid="manga-stage"
      data-index={pos.unit}
      data-count={units.length}
      data-beat={pos.beat}
      data-beats={unit.beats.length}
      data-frame={beat.frame ?? "page"}
      data-playing={playing ? "1" : "0"}
      data-finished={finished ? "1" : "0"}
      data-lend={lent ? "1" : undefined}
    >
      {/* 上の 帯: とじる・題・どこを 読んで いるか・ページ全体を 見る */}
      <header className="flex shrink-0 flex-wrap items-center gap-2 px-3 pt-2.5 pb-1.5 md:px-5">
        {onBack && (
          <button
            type="button"
            className="btn btn-coral shrink-0 px-3.5 py-1.5 text-sm"
            onClick={onBack}
            data-testid="manga-back"
          >
            <BtnIcon name="close" />
            <RubyText text={t("library.anime.close")} />
          </button>
        )}
        <h1 className="text-ink tall:order-first tall:basis-full min-w-0 flex-1 truncate pt-2 text-lg leading-snug font-black md:text-2xl">
          <EmojiPic ch="📖" /> <R text={manga.title} />
        </h1>
        <span
          className="shrink-0 rounded-full bg-[var(--paper)] px-4 pt-2 pb-1 text-sm font-extrabold shadow-[var(--lift-s)]"
          data-testid="manga-count"
        >
          <RubyText text={t("library.anime.page", { p: pos.unit + 1, n: units.length })} />
          {unit.frames.length > 1 && (
            <span className="text-cocoa ml-1.5 hidden sm:inline">
              ·
              <RubyText
                text={t("library.anime.frame", {
                  f: frameNo ?? "-",
                  m: unit.frames.length,
                })}
              />
            </span>
          )}
        </span>
        {/* 大きく 見る（絵の セリフに 重ならない ように、絵の 外に 置く） */}
        {unit.image && !unit.covered?.length && (
          <button
            type="button"
            className="btn btn-sub shrink-0 px-3 py-1.5 text-xs"
            onClick={() => {
              setPlaying(false);
              setZoom(true);
            }}
            data-testid="manga-zoom"
          >
            <BtnIcon name="search" />
            <RubyText text={t("library.zoom")} />
          </button>
        )}
        {onPageView && (
          <button
            type="button"
            className="btn btn-sub shrink-0 px-3 py-1.5 text-xs"
            onClick={onPageView}
            data-testid="manga-mode-page"
          >
            <BtnIcon name="eyes" />
            <RubyText text={t("library.anime.pageView")} />
          </button>
        )}
      </header>

      {/* 進み具合（ページ と ひと間） */}
      <div className="mx-3 h-3 shrink-0 overflow-hidden rounded-full bg-[#fffaf0] p-[2px] md:mx-5">
        <div
          className="h-full rounded-full bg-[#2f9b6e] transition-all duration-500"
          style={{
            width: `${((pos.unit + (finished ? 1 : (pos.beat + 1) / unit.beats.length)) / units.length) * 100}%`,
          }}
        />
      </div>

      {/* 横の スマホ: 絵は 左、セリフと ボタンは 右（たてに 積むと 高さが 足りない） */}
      <div className="low:grid low:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] low:grid-rows-[minmax(0,1fr)_auto] flex min-h-0 flex-1 flex-col gap-2 p-2.5 md:gap-2.5 md:px-5">
        {/* 舞台（カメラが コマに 寄る） */}
        <div
          ref={stageRef}
          className={`low:row-span-2 low:min-h-0 relative min-h-[200px] flex-1 cursor-pointer overflow-clip rounded-[var(--r-card)] border-[5px] border-white shadow-[var(--lift)] select-none ${PAPER}`}
          onClick={() => {
            if (!started) {
              setStarted(true);
              setPlaying(true);
              return;
            }
            next();
          }}
          onTouchStart={(e) => {
            const p = e.touches[0];
            touch.current = p ? { x: p.clientX, y: p.clientY } : null;
          }}
          onTouchEnd={(e) => {
            const s = touch.current;
            const p = e.changedTouches[0];
            touch.current = null;
            if (!s || !p) return;
            const dx = p.clientX - s.x;
            if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(p.clientY - s.y)) return;
            e.preventDefault();
            if (dx < 0) next();
            else prev();
          }}
          data-testid="manga-camera"
        >
          <Layer
            unit={unit}
            camera={camera}
            ms={cam.ms}
            focus={beat.frame === null ? null : (unit.frames[beat.frame] ?? null)}
            breathe={!calm}
            keyName={`u${pos.unit}`}
          />
          {flip && (
            <div
              key={flip.key}
              className={`pointer-events-none absolute inset-0 ${PAPER} ${flip.back ? "manga-flip-back" : "manga-flip"}`}
              onAnimationEnd={() => setFlip(null)}
            >
              <Layer
                unit={flip.unit}
                camera={cameraFor(flip.cam.rect, flip.unit, box, { progress: flip.cam.progress })}
                ms={0}
                focus={flip.cam.rect}
                breathe={false}
                keyName="flip"
              />
              <span className="absolute inset-y-0 right-0 w-16 bg-[linear-gradient(90deg,transparent,rgba(0,0,0,0.35))]" />
            </div>
          )}

          {/* となりの 人と 話す 所（ここで 自然に 止まる） */}
          {unit.talk && lastBeat && started && (
            <p
              className="pop absolute top-3 left-1/2 z-10 flex w-max max-w-[92%] -translate-x-1/2 items-center gap-2 rounded-[1.1rem] border-4 border-white bg-[#177a53] px-5 pt-2.5 pb-1.5 text-lg font-extrabold [word-break:keep-all] text-white shadow-[0_4px_12px_rgba(0,0,0,0.3)] [&_rt]:text-white"
              data-testid="manga-talk"
            >
              <span aria-hidden>
                <EmojiPic ch="💬" />
              </span>
              <span className="min-w-0">
                <RubyText text={unit.talk} />
              </span>
            </p>
          )}

          {/* はじめに 押す（声の 自動再生は 押して から） */}
          {!started && (
            <div className="absolute inset-0 z-20 grid place-items-center bg-[rgb(75_87_148/0.34)]">
              <button
                type="button"
                className="btn btn-primary pop flex-col gap-1.5 rounded-[var(--r-card)] px-10 pt-5 pb-4"
                onClick={(e) => {
                  e.stopPropagation();
                  setStarted(true);
                  setPlaying(true);
                }}
                data-testid="manga-start"
              >
                <BtnIcon name="play" />
                <span className="text-2xl font-black">
                  <RubyText text={t("library.anime.start")} />
                </span>
                <span className="text-sm font-bold opacity-95">
                  <RubyText text={t("library.anime.startHint")} />
                </span>
              </button>
            </div>
          )}

          {/* 読みおわり */}
          {finished && (
            <div
              className="absolute inset-0 z-20 grid place-items-center overflow-y-auto bg-[rgb(75_87_148/0.4)] p-3"
              onClick={(e) => e.stopPropagation()}
            >
              <section
                className="pop glass-rainbow flex w-full max-w-[520px] flex-col items-center gap-2 rounded-[var(--r-card)] px-5 py-4 text-center"
                data-testid="manga-finish"
              >
                <div className="flex items-end gap-2">
                  <img
                    src={`${BASE}img/nexmax/cheer.webp`}
                    alt=""
                    className="bob h-20 w-20 shrink-0"
                  />
                  <p className="text-ink mb-3 rounded-[1.4rem] rounded-bl-md bg-[#dff1ea] px-4 pt-2.5 pb-1.5 text-left text-base leading-relaxed font-extrabold [word-break:keep-all]">
                    <RubyText text={t("library.anime.finishSay")} />
                  </p>
                </div>
                <DoneMark label={t("library.read")} testId="manga-read-mark" />
                {manga.vocab.length > 0 && (
                  // せまい 画面では、下の ボタンが 切れない ように ことばを 出さない（「ことば」の ボタンで 見られる）
                  <ul
                    className={`flex flex-wrap justify-center gap-1.5 ${kaku.length ? "max-sm:hidden" : ""}`}
                  >
                    {manga.vocab.slice(0, 8).map((w) => (
                      <li
                        key={w.term}
                        className="cream-box rounded-full px-3 pt-1.5 text-sm font-extrabold"
                        title={w.en}
                      >
                        <R text={w.term} />
                      </li>
                    ))}
                    {manga.vocab.length > 8 && (
                      <li className="text-cocoa px-1 pt-1 text-sm font-extrabold">
                        +{manga.vocab.length - 8}
                      </li>
                    )}
                  </ul>
                )}
                {nextBook ? (
                  <Link
                    href={`/library/manga/${nextBook.id}`}
                    className="pick-card w-full items-center gap-2 px-4 pt-2 pb-1.5 text-left"
                    data-testid="manga-next-book"
                    onClick={() => playSfx("click")}
                  >
                    <span className="tag tag-amber">
                      <RubyText text={t("library.nextUp")} />
                    </span>
                    <span className="text-ink min-w-0 flex-1 text-base font-black">
                      <EmojiPic ch="📖" />{" "}
                      <RubyText text={nextBook.title} own={nextBook.furigana} />
                    </span>
                    <span aria-hidden>→</span>
                  </Link>
                ) : (
                  <p className="text-cocoa text-sm font-extrabold">
                    <RubyText text={t("library.anime.allRead")} />
                  </p>
                )}
                {kaku.length > 0 && (
                  <div
                    className="flex w-full flex-wrap items-center justify-center gap-2"
                    data-testid="manga-kaku"
                  >
                    <span className="text-ink text-sm font-extrabold">
                      <RubyText text={t("manga.kaku.lead")} />
                    </span>
                    {kaku.map((k) => (
                      <Link
                        key={k.id}
                        href={`/library/manga/${manga.id}?kaku=${k.id}`}
                        className="btn btn-sub px-3 py-1.5 text-sm"
                        data-testid={`manga-kaku-${k.id}`}
                      >
                        <EmojiPic ch="✏️" />{" "}
                        <RubyText text={t("manga.kaku.page", { p: k.koma.page })} />
                      </Link>
                    ))}
                  </div>
                )}
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    className="btn btn-sub px-4 py-2 text-sm"
                    onClick={restart}
                    data-testid="manga-again"
                  >
                    <BtnIcon name="again" />
                    <RubyText text={t("library.again")} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary px-4 py-2 text-sm"
                    onClick={onBack}
                    data-testid="manga-finish-shelf"
                  >
                    <BtnIcon name="book" />
                    <RubyText text={t("library.toShelf")} />
                  </button>
                </div>
              </section>
            </div>
          )}
        </div>

        {/* セリフの 枠 */}
        <section
          className={`low:max-h-none low:min-h-0 low:gap-2 low:px-3 relative flex max-h-[30vh] min-h-[112px] shrink-0 gap-4 overflow-hidden rounded-[var(--r-card)] border-4 border-white px-4 pt-3 pb-2.5 shadow-[var(--lift-s)] md:px-5 ${
            who?.narrator ? "bg-[#fbf1dc]" : "bg-[var(--paper)]"
          }`}
          data-testid="manga-line"
          data-speaker={line?.speaker ?? ""}
        >
          {line && who ? (
            <>
              <Face who={who} talking={speaking} />
              <div
                key={beatKey}
                className="manga-line-in pretty-scroll flex min-w-0 flex-1 flex-col gap-1 overflow-y-auto"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-full px-4 pt-2 pb-0.5 text-base font-black text-white"
                    style={{ background: who.color }}
                  >
                    <R text={who.name} />
                    {who.role && !who.narrator && (
                      <span className="hidden font-bold opacity-90 sm:inline">
                        <R text={who.role} />
                      </span>
                    )}
                  </span>
                  {!who.narrator && (
                    <span
                      className={`manga-mouth inline-flex items-center gap-[3px] ${speaking && !calm ? "on" : ""}`}
                      style={{ color: who.color }}
                      aria-hidden
                    >
                      <i />
                      <i />
                      <i />
                    </span>
                  )}
                  {/* ページの 題（ページの はじめ。絵の 字に 重ならない ように、セリフの 枠に 出す） */}
                  {unit.firstOfPage && pos.beat === 0 && page.title && started && (
                    <p
                      className={`manga-ribbon ${lent ? "low:hidden" : ""} low:gap-1 low:px-2.5 low:text-xs ml-auto inline-flex items-center gap-1.5 rounded-full bg-[#fff0bd] px-4 pt-2.5 pb-1 text-base leading-tight font-extrabold max-sm:gap-1 max-sm:px-2.5 max-sm:pt-2 max-sm:text-sm`}
                    >
                      <EmojiPic ch="🎬" /> <R text={page.title} />
                    </p>
                  )}
                </div>
                <p
                  className={`text-ink low:leading-[1.75] pl-0.5 text-lg leading-[1.95] font-bold break-words whitespace-pre-line md:text-xl ${who.narrator ? "text-[#5c463a]" : ""}`}
                  data-testid="manga-line-text"
                >
                  <R text={line.text} />
                </p>
                {lineWords.length > 0 && (
                  <ul className="flex flex-wrap gap-1.5 pb-0.5 max-sm:[&>li:nth-child(n+3)]:hidden">
                    {lineWords.map((w) => (
                      <li
                        key={w.term}
                        className="inline-flex items-baseline gap-1 rounded-full bg-[#d6eef0] px-3 pt-2 pb-0.5 text-sm font-extrabold text-[#1a5560]"
                      >
                        <R text={w.term} />
                        {w.en && <span className="font-bold">{w.en}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </>
          ) : (
            <div className="text-cocoa grid flex-1 place-items-center text-5xl" aria-hidden>
              <EmojiPic ch="👀" />
            </div>
          )}
        </section>

        {/* 操作 */}
        <nav className="low:justify-center flex shrink-0 flex-wrap items-center justify-center gap-1.5 md:justify-between">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              className="btn btn-sub px-3.5 py-2 text-sm"
              onClick={prev}
              disabled={pos.unit === 0 && pos.beat === 0 && !finished}
              data-testid="manga-prev"
              aria-label={t("library.prev")}
            >
              ←
            </button>
            <button
              type="button"
              className={`btn ${playing ? "btn-sub" : "btn-primary"} min-w-[104px] px-4 py-2 text-base`}
              onClick={() => {
                setStarted(true);
                if (finished) restart();
                else setPlaying((p) => !p);
              }}
              data-testid="manga-play"
            >
              <BtnIcon name={playing ? "pause" : "play"} />
              <RubyText text={t(playing ? "library.anime.pause" : "library.anime.auto")} />
            </button>
            <button
              type="button"
              className="btn btn-primary low:min-w-0 min-w-[120px] px-6 py-2 text-lg"
              onClick={next}
              disabled={finished}
              data-testid="manga-next"
            >
              <RubyText text={t("library.next")} /> <BtnIcon name="next" end />
            </button>
          </div>
          <span className="text-cocoa hidden text-sm font-bold lg:inline">
            <RubyText text={t("library.anime.keys")} />
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              className="btn btn-sub px-3.5 py-2 text-sm"
              onClick={() => setSpeed((s) => (s + 1) % SPEEDS.length)}
              data-testid="manga-speed"
            >
              <BtnIcon name="clock" /> <RubyText text={t(SPEEDS[speed]!.key)} />
            </button>
            <button
              type="button"
              className={`btn btn-sub px-3.5 py-2 text-sm ${voiceUsable ? "" : "opacity-70"}`}
              onClick={() => {
                const v = !voiceOn;
                setVoiceOn(v);
                localStorage.setItem(VOICE_KEY, v ? "on" : "off");
                if (!v) stopSpeak();
              }}
              title={!canSpeak ? t("library.anime.noVoice") : undefined}
              aria-pressed={voiceOn}
              data-testid="manga-voice"
              data-usable={voiceUsable ? "1" : "0"}
            >
              <BtnIcon name="speaker" />
              <RubyText text={t("library.anime.voice")} />
            </button>
            {(unitWords.length > 0 || page.note) && (
              <button
                type="button"
                className="btn btn-sub px-3.5 py-2 text-sm"
                onClick={() => setShowWords((v) => !v)}
                aria-expanded={showWords}
                data-testid="manga-words"
              >
                <BtnIcon name="chat" />
                <RubyText text={t("library.anime.words")} />
                {unitWords.length || ""}
              </button>
            )}
          </div>
        </nav>
      </div>

      {/* この ページの ことば・メモ */}
      {showWords && (
        <div
          className="veil fixed inset-0 z-40 flex items-end justify-center p-3 md:items-center"
          onClick={() => setShowWords(false)}
        >
          <div
            className="glass-rainbow pop pretty-scroll flex max-h-[70vh] w-full max-w-[560px] flex-col gap-2.5 overflow-y-auto rounded-[var(--r-card)] px-5 py-4"
            onClick={(e) => e.stopPropagation()}
            data-testid="manga-words-panel"
          >
            {page.note && (
              <p className="cream-box rounded-[1.1rem] px-4 pt-3 pb-2 text-base leading-relaxed font-bold">
                <EmojiPic ch="💡" /> <R text={page.note} />
              </p>
            )}
            {unitWords.length > 0 && (
              <dl className="flex flex-col gap-1 rounded-[1.1rem] bg-[#e2f2f3] px-4 pt-3 pb-2">
                {unitWords.map((w) => (
                  <div key={w.term} className="flex flex-wrap items-baseline gap-x-2">
                    <dt className="text-xl font-black text-[#1a5560]">
                      <R text={w.term} />
                    </dt>
                    <dd className="text-cocoa min-w-0 flex-1 text-base font-bold">
                      {w.en && <span className="text-[#1a6b76]">{w.en} — </span>}
                      <R text={w.meaning} />
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            <button
              type="button"
              className="btn btn-coral self-end px-4 py-1.5 text-sm"
              onClick={() => setShowWords(false)}
            >
              <BtnIcon name="close" />✕ <RubyText text={t("library.close")} />
            </button>
          </div>
        </div>
      )}

      {zoom && unit.image && <Zoom src={libraryImg(unit.image)} onClose={() => setZoom(false)} />}
    </main>
  );
}

interface CamState {
  rect: Rect | null;
  progress: number | undefined;
  ms: number;
}

function sameRect(a: Rect | null, b: Rect | null): boolean {
  if (a === null || b === null) return a === b;
  return a.every((v, i) => v === b[i]);
}

/** ひと間で 映す 四角。null（ページ 全体）でも コマが 1つなら その コマ。たて長の コマは 行の 順に 上から 下へ。 */
function shotOf(unit: Unit, beatIndex: number): { rect: Rect | null; progress?: number } {
  const beat = unit.beats[beatIndex];
  const frame = beat?.frame ?? null;
  const rect =
    frame !== null
      ? (unit.frames[frame] ?? null)
      : unit.frames.length === 1
        ? unit.frames[0]!
        : null;
  const same = unit.beats.map((b, i) => ({ b, i })).filter(({ b }) => (b.frame ?? null) === frame);
  const k = same.findIndex(({ i }) => i === beatIndex);
  const progress = same.length > 1 ? k / (same.length - 1) : 0;
  return { rect, progress };
}

function fallbackSpeaker(id: string): Speaker {
  return {
    name: id,
    color: NARRATION,
    narrator: isNarrator(id),
    screen: id === "gamen",
    initial: "",
  };
}

/** 絵（カメラの 中）。いまの コマの まわりを 少し 暗く して、コマを 白い 線で かこむ。 */
function Layer({
  unit,
  camera,
  ms,
  focus,
  breathe,
  keyName,
}: {
  unit: Unit;
  camera: ReturnType<typeof cameraFor>;
  ms: number;
  focus: Rect | null;
  breathe: boolean;
  keyName: string;
}) {
  const ease = "cubic-bezier(0.45,0.05,0.25,1)";
  const spot = focus && unit.frames.length > 1 ? focus : null;
  const origin = spot
    ? `${(spot[0] + spot[2] / 2) * 100}% ${(spot[1] + spot[3] / 2) * 100}%`
    : "50% 45%";
  return (
    <div
      className="absolute top-0 left-0 origin-top-left will-change-transform"
      style={{
        width: camera.bw,
        height: camera.bh,
        transform: `translate(${camera.tx}px, ${camera.ty}px) scale(${camera.s})`,
        transition: ms > 0 ? `transform ${ms}ms ${ease}` : "none",
      }}
      data-testid={keyName === "flip" ? undefined : "manga-layer"}
      data-scale={camera.s.toFixed(3)}
    >
      <div
        key={`${keyName}-${unit.single ? "kb" : "br"}`}
        className={`relative h-full w-full ${breathe ? (unit.single ? "manga-kenburns" : "manga-breathe") : ""}`}
        style={{ transformOrigin: origin }}
      >
        {unit.image ? (
          <img
            src={libraryImg(unit.image)}
            alt=""
            className="h-full w-full"
            draggable={false}
            data-testid={keyName === "flip" ? undefined : "manga-image"}
          />
        ) : (
          <div className="grid h-full w-full place-items-center bg-[#fffaf0]">
            <img src={`${BASE}img/nexmax/book.webp`} alt="" className="h-32 w-32 opacity-80" />
          </div>
        )}
        {unit.covered?.map((c) => (
          <span
            key={c.join()}
            className="absolute grid place-items-center rounded-[1%] bg-[#fff7e4] text-[#c9ad84] shadow-[inset_0_0_0_2px_#ead9b8]"
            style={{
              left: `${c[0] * 100}%`,
              top: `${c[1] * 100}%`,
              width: `${c[2] * 100}%`,
              height: `${c[3] * 100}%`,
            }}
            data-testid={keyName === "flip" ? undefined : "manga-covered"}
            aria-hidden
          >
            <span className="text-3xl font-black">?</span>
          </span>
        ))}
        {spot && <Spot rect={spot} s={camera.s} transition={ms > 0 ? `${ms}ms ${ease}` : null} />}
      </div>
    </div>
  );
}

/** いまの コマの まわりを 暗く する 4枚の 板と、コマを かこむ 白い 線（大きな 影は 描かれない ことが ある ため）。 */
function Spot({ rect, s, transition }: { rect: Rect; s: number; transition: string | null }) {
  const [x, y, w, h] = rect.map((v) => v * 100) as [number, number, number, number];
  const tr = transition
    ? `left ${transition}, top ${transition}, width ${transition}, height ${transition}`
    : "none";
  const dim = "pointer-events-none absolute bg-[rgb(70_52_60/0.42)]";
  return (
    <>
      <div
        className={dim}
        style={{
          left: 0,
          right: 0,
          top: 0,
          height: `${y}%`,
          transition: tr,
        }}
      />
      <div
        className={dim}
        style={{
          left: 0,
          right: 0,
          top: `${y + h}%`,
          bottom: 0,
          transition: tr,
        }}
      />
      <div
        className={dim}
        style={{
          left: 0,
          width: `${x}%`,
          top: `${y}%`,
          height: `${h}%`,
          transition: tr,
        }}
      />
      <div
        className={dim}
        style={{
          left: `${x + w}%`,
          right: 0,
          top: `${y}%`,
          height: `${h}%`,
          transition: tr,
        }}
      />
      <div
        className="pointer-events-none absolute rounded-[3px]"
        style={{
          left: `${x}%`,
          top: `${y}%`,
          width: `${w}%`,
          height: `${h}%`,
          outline: `${3 / s}px solid rgba(255,255,255,0.95)`,
          transition: tr,
        }}
        data-testid="manga-spot"
      />
    </>
  );
}

/** 話す 人の 顔（話して いる 間は 小さく はずむ）。説明・画面の 字は 人で ない しるし。 */
function Face({ who, talking }: { who: Speaker; talking: boolean }) {
  if (who.narrator)
    return (
      <span
        className="grid h-14 w-14 shrink-0 place-items-center self-start rounded-[1.1rem] bg-[#fffefa] text-4xl leading-none shadow-[var(--lift-s)] md:h-20 md:w-20"
        aria-hidden
      >
        <EmojiPic ch={who.screen ? "🖥" : "📜"} />
      </span>
    );
  return (
    <span
      className={`low:h-11 low:w-11 relative grid h-14 w-14 shrink-0 place-items-center self-start rounded-full border-4 bg-white md:h-20 md:w-20 ${talking ? "manga-talking" : ""}`}
      style={{ borderColor: who.color, boxShadow: `0 3px 0 ${who.color}55` }}
      aria-hidden
      data-testid="manga-face"
      data-talking={talking ? "1" : "0"}
    >
      {who.face ? (
        <span
          className="h-full w-full rounded-full bg-no-repeat"
          style={{
            backgroundImage: `url(${BASE}${who.face.src})`,
            backgroundSize: who.face.size,
            backgroundPosition: who.face.pos,
          }}
        />
      ) : (
        <span
          className="grid h-full w-full place-items-center rounded-full text-xl font-black text-white"
          style={{ background: who.color }}
        >
          <EmojiText text={who.initial || "👤"} />
        </span>
      )}
    </span>
  );
}
