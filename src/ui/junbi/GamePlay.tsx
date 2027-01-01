import { useCallback, useEffect, useRef, useState } from "react";
import { logAnswer } from "@/lib/answers";
import { BASE_URL } from "@/lib/env";
import { gameConfig, JUNBI } from "@/lib/junbi/data";
import {
  SHIELD,
  TypingGame,
  type GameEvent,
  type GameStats,
  type GameWord,
  type Rock,
} from "@/lib/junbi/game";
import { GameSound } from "@/lib/junbi/sound";
import { SpaceScene, tierOf } from "@/lib/junbi/space-scene";
import { typingView } from "@/lib/junbi/typing";
import { speakJa, speechAudible, stopSpeak } from "@/lib/speak";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { EmojiPic } from "@/ui/EmojiPic";
import { GlossOff } from "@/ui/GlossOff";
import { RubyText } from "@/ui/RubyText";
import { Keyboard } from "@/ui/junbi/Keyboard";
import { RomajiMemo } from "@/ui/junbi/parts";
import { useKeys } from "@/ui/junbi/keys";

const STUCK_MS = 4000;
const LISTEN_AGAIN_MS = 6500;

interface Pop {
  id: number;
  x: number;
  y: number;
  word: GameWord;
  points: number;
}

/**
 * シューティングの 画面（§6・§7）。決まりは TypingGame、3D は SpaceScene、音は GameSound。
 * 1字 打つ → すぐ 決まりに 渡して、光と 音を 出す（React の 描き直しを 待たない）。
 * 字（言葉・打った ローマ字・4択）は HTML で 岩の 上に 重ねる。
 */
export default function GamePlay({
  listenOnly,
  onEnd,
}: {
  listenOnly: boolean;
  onEnd: (s: GameStats) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const labels = useRef(new Map<number, HTMLDivElement>());
  const game = useRef<TypingGame | null>(null);
  const scene = useRef<SpaceScene | null>(null);
  const sound = useRef<GameSound | null>(null);
  const [, redraw] = useState(0);
  const draw = useCallback(() => redraw((n) => n + 1), []);
  const [banner, setBanner] = useState<{
    text: string;
    boss: boolean;
    up: boolean;
    n: number;
  } | null>(null);
  const [pops, setPops] = useState<Pop[]>([]);
  const [note, setNote] = useState<{ word: GameWord; n: number } | null>(null);
  const [flash, setFlash] = useState<{ key: string; ok: boolean; n: number } | null>(null);
  const [stuck, setStuck] = useState(false);
  const [paused, setPaused] = useState(false);
  const [memo, setMemo] = useState(false);
  const [ready, setReady] = useState(false);
  const stop = useRef(false);
  const lastKey = useRef(0);
  const ended = useRef(onEnd);
  useEffect(() => {
    ended.current = onEnd;
    stop.current = paused || memo;
    if (paused || memo) sound.current?.pause();
    else if (ready) sound.current?.play();
  });

  const say = useCallback((w: GameWord) => {
    sound.current?.duck(true);
    speakJa(w.word, {
      localOnly: true,
      rate: 0.95,
      onEnd: () => sound.current?.duck(false),
    });
  }, []);

  useEffect(() => {
    const el = canvas.current;
    const box = stage.current;
    if (!el || !box) return;
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
    const low = useSettings.getState().quality === "low";
    const snd = new GameSound();
    sound.current = snd;
    let view: SpaceScene | null = null;
    let n = 0;
    try {
      view = new SpaceScene(el, { low, calm, base: BASE_URL, onReady: () => setReady(true) });
    } catch {
      // 3D が 出せない 端末でも、字だけで 遊べる
      window.setTimeout(() => setReady(true), 0);
    }
    scene.current = view;

    const on = (e: GameEvent) => {
      switch (e.t) {
        case "spawn":
          view?.spawn(e.rock);
          break;
        case "aim":
          view?.aim(e.rock.uid);
          lastKey.current = performance.now();
          setStuck(false);
          say(e.rock.word);
          break;
        case "key":
          lastKey.current = performance.now();
          setStuck(false);
          if (e.ok) {
            const r = typingView(e.rock.word.word, e.rock.raw);
            const ratio = e.rock.raw.length / Math.max(1, r.guide.length);
            view?.type(e.rock.uid, ratio);
            snd.type(ratio);
          } else snd.miss();
          break;
        case "ask":
          snd.ask();
          break;
        case "hit": {
          const { x, y } = place(e.rock);
          // まん中の 岩の 絵は、少し 右に 出す（連続の 数と、次の 言葉を かくさない）
          const wide = box.clientWidth;
          const mid = wide > 700 && Math.abs(x - wide / 2) < 120;
          const at = { x: mid ? x + 150 : x, y: Math.max(box.clientHeight < 480 ? 130 : 190, y) };
          view?.fire(e.rock.uid, e.combo, e.last);
          snd.fire(e.combo);
          snd.setHeat(e.combo);
          if (e.last) snd.win();
          say(e.rock.word);
          const id = (n += 1);
          window.setTimeout(
            () =>
              setPops((p) => [...p.slice(-3), { id, ...at, word: e.rock.word, points: e.points }]),
            110,
          );
          window.setTimeout(() => setPops((p) => p.filter((x) => x.id !== id)), 1500);
          logAnswer({
            kind: "word",
            itemId: `word:${e.rock.word.id}`,
            label: e.rock.word.word,
            answer: e.rock.word.en,
            result: "ok",
          });
          break;
        }
        case "wrong":
        case "crash": {
          if (e.t === "wrong") {
            view?.pass(e.rock.uid);
            logAnswer({
              kind: "word",
              itemId: `word:${e.rock.word.id}`,
              label: e.rock.word.word,
              answer: t("junbi.wrongLog"),
              result: "ng",
            });
          } else view?.crash(e.rock.uid);
          snd.soft();
          snd.setHeat(0);
          const id = (n += 1);
          setNote({ word: e.rock.word, n: id });
          window.setTimeout(() => setNote((x) => (x?.n === id ? null : x)), 3200);
          break;
        }
        case "level": {
          snd.level();
          const id = (n += 1);
          const text = e.boss ? t("junbi.boss") : JUNBI.game.levels[e.level]!.title;
          setBanner({
            text: listenOnly && !e.boss ? t("junbi.listenLevel", { n: e.level + 1 }) : text,
            boss: e.boss,
            up: e.level > 0,
            n: id,
          });
          window.setTimeout(() => setBanner((x) => (x?.n === id ? null : x)), e.boss ? 2500 : 1900);
          break;
        }
        case "end":
          snd.pause();
          window.setTimeout(() => ended.current(g.stats), e.cleared ? 2100 : 1300);
          break;
      }
      draw();
    };
    const place = (r: Rock) => {
      const w = box.clientWidth;
      const h = box.clientHeight;
      const p = view?.place(r.uid, w, h);
      return p
        ? { x: Math.max(70, Math.min(w - 70, p.x)), y: Math.max(90, p.y), r: p.r }
        : { x: w * (0.5 + r.lane * 0.4), y: h * (0.2 + r.at * 0.3), r: 0 };
    };
    const g = new TypingGame(gameConfig({ listenOnly, voice: speechAudible() }), on);
    game.current = g;

    // 下の キーボードの 高さの 分だけ、船と 岩を 上に 入れる（4択に かわっても 動かさない）
    let bottom = 0;
    const fit = () => {
      const keys = box.querySelector<HTMLElement>(".sg-keys");
      if (keys) bottom = keys.offsetHeight + 8;
      view?.resize(box.clientWidth, box.clientHeight, bottom);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);

    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      // 後ろに いた 間・重い 1こまの 分は とばす
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!stop.current) {
        g.tick(dt * 1000);
        const idle = now - lastKey.current;
        if (g.aimed && !g.choices && idle > STUCK_MS) setStuck(true);
        if (g.aimed?.listen && !g.choices && !g.aimed.raw && idle > LISTEN_AGAIN_MS) {
          lastKey.current = now;
          g.replay();
          say(g.aimed.word);
          draw();
        }
      }
      view?.frame(stop.current ? 0 : dt, g.rocks, g.combo);
      const w = box.clientWidth;
      const h = box.clientHeight;
      for (const r of g.rocks) {
        const label = labels.current.get(r.uid);
        if (!label) continue;
        const p = place(r);
        const half = label.offsetWidth / 2 + 8;
        const x = Math.max(half, Math.min(w - half, p.x));
        // 字は 岩の すぐ 下（岩の 形と 光が 見える ように）
        const y = Math.max(110, Math.min(h - bottom - 76, p.y + p.r * 0.72 + 22));
        label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${0.72 + Math.min(1, r.at * 1.4) * 0.34})`;
        label.style.zIndex = String(r === g.aimed ? 50 : Math.round(r.at * 40));
      }
    };
    raf = requestAnimationFrame(loop);
    const hide = () => {
      if (document.hidden) setPaused(true);
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", hide);
      ro.disconnect();
      stopSpeak();
      snd.dispose();
      view?.dispose();
      game.current = null;
    };
  }, [draw, listenOnly, say]);

  // 絵が そろったら はじめる
  useEffect(() => {
    if (ready && game.current) game.current.start();
  }, [ready]);

  const press = (k: string) => {
    const g = game.current;
    if (!g || stop.current) return;
    if (g.choices) {
      const i = Number(k) - 1;
      if (i >= 0 && i < 4) pick(i);
      return;
    }
    if (k === "back") {
      g.release();
      scene.current?.aim(null);
      draw();
      return;
    }
    if (k === "space") {
      hear();
      return;
    }
    if (!/^[a-z'-]$/.test(k)) return;
    const before = g.stats.keysNg;
    g.key(k);
    setFlash((f) => ({ key: k, ok: g.stats.keysNg === before, n: (f?.n ?? 0) + 1 }));
  };
  const pick = (i: number) => {
    game.current?.answer(i);
    draw();
  };
  const hear = () => {
    const g = game.current;
    if (!g?.aimed) return;
    g.replay();
    lastKey.current = performance.now();
    say(g.aimed.word);
    draw();
  };
  useKeys(press, !memo);

  const g = game.current;
  const aimed = g?.aimed ?? null;
  const view = aimed ? typingView(aimed.word.word, aimed.raw) : null;
  const combo = g?.combo ?? 0;
  const tier = tierOf(combo);
  const light = Boolean(stuck && aimed && aimed.shown && !g?.choices);

  return (
    <GlossOff>
      <div
        ref={stage}
        className="pointer-events-auto absolute inset-0 z-20 overflow-hidden bg-[linear-gradient(#1a1f4e,#4a3f8f)] text-white"
        data-testid="junbi-game"
        data-ready={ready}
        data-phase={g?.phase}
        data-word={aimed?.word.id ?? ""}
        data-next={view?.next ?? ""}
        data-shield={g?.shield}
        data-level={g?.level}
      >
        <canvas ref={canvas} className="absolute inset-0 h-full w-full" />

        {/* 岩の 上の 字 */}
        {g?.rocks.map((r) => (
          <div
            key={r.uid}
            className="sg-label"
            data-aimed={r === aimed || undefined}
            data-testid="sg-rock"
            data-word={r.word.id}
            ref={(el) => {
              if (el) labels.current.set(r.uid, el);
              else labels.current.delete(r.uid);
            }}
          >
            <span className="sg-word">
              {r.shown ? <WordKana word={r.word.word} raw={r.raw} /> : <Wave />}
            </span>
            {r === aimed && (r.raw || light) && (
              <span className="sg-raw">
                <i>{r.raw}</i>
                {light ? view?.guide.slice(r.raw.length) : ""}
              </span>
            )}
          </div>
        ))}

        {pops.map((p) => (
          <div key={p.id} className="sg-pop z-[60]" style={{ left: p.x, top: p.y }}>
            <MeaningPicture id={p.word.id} />
            <span
              lang="en"
              className="mt-1 rounded-full bg-white px-4 py-1 text-xl font-black text-[#2c2f74]"
            >
              {p.word.en}
            </span>
            <span className="text-2xl font-black text-[#ffe38a] [text-shadow:0_2px_6px_rgba(20,20,60,.9)]">
              +{p.points}
            </span>
          </div>
        ))}

        {/* 上の 段: シールド・点・連続 */}
        <div className="pointer-events-none absolute inset-x-3 top-[var(--hud-bar)] z-[70] flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1.5">
            <span
              className="flex items-center gap-1 rounded-full bg-[rgb(24_24_70/0.75)] px-3 py-1.5"
              role="img"
              aria-label={`${g?.shield ?? SHIELD} / ${SHIELD}`}
            >
              {Array.from({ length: SHIELD }, (_, i) => (
                <span
                  key={i}
                  className={`h-4 w-6 rounded-md ${i < (g?.shield ?? SHIELD) ? "bg-[#6fe9ff] shadow-[0_0_8px_#6fe9ff]" : "bg-white/20"}`}
                />
              ))}
            </span>
            {g?.bossLevel && (
              <span
                className="flex items-center gap-1 rounded-full bg-[rgb(24_24_70/0.75)] px-3 py-1.5"
                data-testid="sg-boss"
              >
                {JUNBI.game.boss.map((id, i) => (
                  <span
                    key={id}
                    className={`h-3 w-8 rounded-full ${i < g.bossLeft ? "bg-[#ffab72]" : "bg-white/20"}`}
                  />
                ))}
              </span>
            )}
          </div>
          {combo >= 2 && (
            <span
              key={combo}
              className={`sg-combo low:text-2xl text-center text-4xl leading-none font-black [text-shadow:0_2px_10px_rgba(20,20,60,.9)] ${["text-white", "text-[#ffd77a]", "text-[#ffb0dc]"][tier]}`}
              data-testid="sg-combo"
            >
              {combo}
              <span className="block pt-1.5 text-base">
                <RubyText text={t("junbi.comboNow")} />
              </span>
            </span>
          )}
          <span className="rounded-full bg-[rgb(24_24_70/0.75)] px-4 py-1.5 text-xl font-black tabular-nums">
            {(g?.stats.score ?? 0).toLocaleString("en-US")}
          </span>
        </div>

        {banner && (
          <div
            key={banner.n}
            className="sg-banner pointer-events-none absolute inset-x-0 top-[27%] z-[70]"
            data-boss={banner.boss || undefined}
            data-testid="sg-banner"
          >
            {banner.up && (
              <p className="sg-up">
                {[...t("junbi.levelUp")].map((c, i) => (
                  <span
                    key={i}
                    className="st-char"
                    data-c={c}
                    style={{ animationDelay: `${i * 35}ms` }}
                  >
                    <i>{c}</i>
                  </span>
                ))}
              </p>
            )}
            <p className="sg-banner-text">
              <RubyText text={banner.text} />
            </p>
          </div>
        )}
        {g?.phase === "end" && (
          <p className="sg-late pointer-events-none absolute inset-x-0 top-[32%] z-[70] text-center text-4xl leading-[1.8] font-black text-white [text-shadow:0_3px_16px_rgba(20,20,60,.95)] sm:text-5xl">
            <RubyText text={t(g.stats.cleared ? "junbi.cleared" : "junbi.notCleared")} />
          </p>
        )}

        {/* 下: 4択 か キーボード */}
        <div className="absolute inset-x-2 bottom-2 z-[80] flex flex-col items-center gap-2">
          {note && !g?.choices && (
            <p
              className="pop rounded-full bg-white px-5 pt-2 pb-1.5 text-lg font-bold text-[#2c2f74]"
              data-testid="sg-note"
            >
              {note.word.word} = <span lang="en">{note.word.en}</span>
              <span className="ml-3 text-base">
                <RubyText text={t("junbi.comesBack")} />
              </span>
            </p>
          )}
          {g?.choices ? (
            <div
              className="pop w-full max-w-5xl rounded-[1.5rem] bg-[rgb(24_24_70/0.82)] p-3"
              data-testid="sg-choices"
            >
              <p className="pb-2 text-center text-lg font-bold">
                {aimed?.word.word} <RubyText text={t("junbi.whatMean")} />
              </p>
              <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
                {g.choices.map((c, i) => (
                  <button
                    key={c.id}
                    type="button"
                    className="btn btn-sub min-h-14 justify-start gap-3 px-4 text-left text-xl"
                    onClick={() => pick(i)}
                    data-testid={`sg-choice-${i}`}
                    data-id={c.id}
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#2c2f74] text-base font-black text-white">
                      {i + 1}
                    </span>
                    <span lang="en">{c.en}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex w-full flex-col items-center gap-2">
              <div className="sg-side flex flex-wrap justify-center gap-2">
                {aimed?.listen && (
                  <button
                    type="button"
                    className="btn btn-sub min-h-11 px-4 text-base"
                    onClick={hear}
                    data-testid="sg-hear"
                  >
                    <EmojiPic ch="🔊" /> <RubyText text={t("junbi.hear")} />
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sub min-h-11 px-4 text-sm"
                  onClick={() => setMemo(true)}
                  data-testid="junbi-memo-open"
                >
                  <RubyText text={t("junbi.memo")} />
                </button>
                <button
                  type="button"
                  className="btn btn-sub min-h-11 px-4 text-sm"
                  onClick={() => setPaused(true)}
                  data-testid="sg-pause"
                >
                  <RubyText text={t("junbi.pause")} />
                </button>
              </div>
              <div className="sg-keys">
                <Keyboard next={light ? view?.next : null} onKey={press} flash={flash} />
              </div>
            </div>
          )}
        </div>

        {memo && <RomajiMemo onClose={() => setMemo(false)} />}
        {paused && (
          <div className="absolute inset-0 z-[90] grid place-items-center bg-[rgb(20_20_60/0.6)] p-4">
            <div
              className="pop text-ink flex flex-col items-center gap-3 rounded-[var(--r-card)] bg-[#fffdf6] px-8 pt-5 pb-6"
              data-testid="sg-paused"
            >
              <p className="text-2xl font-black">
                <RubyText text={t("junbi.paused")} />
              </p>
              <button
                type="button"
                className="btn btn-primary px-10"
                onClick={() => setPaused(false)}
                data-testid="sg-resume"
              >
                <RubyText text={t("junbi.resume")} />
              </button>
              <button
                type="button"
                className="btn btn-sub px-6"
                onClick={() => {
                  setPaused(false);
                  game.current?.finish(false);
                }}
                data-testid="sg-quit"
              >
                <RubyText text={t("junbi.quit")} />
              </button>
            </div>
          </div>
        )}
      </div>
    </GlossOff>
  );
}

/** 岩の 言葉（打った 所まで 色が つく）。 */
function WordKana({ word, raw }: { word: string; raw: string }) {
  const done = typingView(word, raw).kanaDone;
  return (
    <>
      {[...word].map((c, i) => (
        <b key={i} data-done={i < done || undefined}>
          {c}
        </b>
      ))}
    </>
  );
}

/** 音だけの 岩（音の 波）。 */
function Wave() {
  return (
    <span className="sg-wave" data-on aria-hidden data-testid="sg-wave">
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <i key={i} style={{ animationDelay: `${(i * 0.13) % 0.5}s` }} />
      ))}
    </span>
  );
}

/** こわした 岩から 出る、意味の 絵。 */
function MeaningPicture({ id }: { id: string }) {
  const w = JUNBI.game.words[id]!;
  return w.img ? (
    <img
      src={`${BASE_URL}img/words/${w.img}`}
      alt=""
      className="h-24 w-24 rounded-[1.1rem] border-4 border-white object-cover"
    />
  ) : (
    <span className="grid h-24 w-24 place-items-center rounded-[1.1rem] border-4 border-white bg-[#eeecfb] text-6xl">
      <EmojiPic ch={w.icon} />
    </span>
  );
}
