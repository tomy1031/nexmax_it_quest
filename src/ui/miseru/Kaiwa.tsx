import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MiseruFace, MiseruSection } from "@/content/schema";
import { MISERU_FACES } from "@/content/schema";
import { sayExactly, SHACHO_FUNCTIONS, SHACHO_VOICE, shachoSystem } from "@/lib/ai/shacho-live";
import { logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import {
  answerOf,
  answerOubo,
  closeOf,
  editReaction,
  MISERU,
  modoruReaction,
  reactionOf,
  toldIn,
  withTold,
  zairyoById,
  type Closing,
  type Reaction,
} from "@/lib/miseru";
import {
  addHeard,
  initialStage,
  resumeMiseru,
  useMiseru,
  useMiseruStage,
} from "@/lib/miseru-store";
import { norm } from "@/lib/meeting/match";
import { useGame } from "@/lib/store";
import { fill, t, type UiKey } from "@/lib/t";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { Dock } from "@/ui/miseru/Dock";
import { HINT_ROW } from "@/ui/miseru/hint-row";
import { pace, readMs, wait } from "@/ui/miseru/pace";
import { TalkInput } from "@/ui/miseru/TalkInput";
import { AiLine, OwnTop } from "@/ui/miseru/TsutaeruAi";
import { usePageEdit } from "@/ui/miseru/use-page-edit";
import { useVoice } from "@/ui/miseru/use-voice";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";

const { ui: UI } = MISERU;

type Who = "yamamoto" | "hendy" | "nexmax";
interface Talk {
  /** 学生が 言った こと。 */
  you: string | null;
  who: Who;
  lines: readonly string[];
}
/** つぎへ（聞く 練習・もどる・おわり）を 待って いる 所。 */
type Next = "kiku" | "modoru" | "ok" | null;

const set = useMiseruStage.setState;

/**
 * 第2章「見せながら 聞く」（会議室A。docs/design/26_ページを見せる.md §3）。
 * 学生が 所を 見せて、話して、その場で 直す。山本社長の 顔と 答えは、ページの 中身と 聞き方で 決まる（src/lib/miseru.ts）。
 * mode: miseru = はじめ ／ naosu = その 日の 話を 聞いた あと。
 */
export function Kaiwa({ mode, onDone }: { mode: "miseru" | "naosu"; onDone: () => void }) {
  const page = useMiseru((s) => s.page);
  const heard = useMiseru((s) => s.heard);
  const shown = useMiseru((s) => s.shown);
  const view = useMiseru((s) => s.view);
  const nickname = useGame((s) => s.profile.nickname);
  const [ready, setReady] = useState(false);
  const [talk, setTalk] = useState<Talk>({ you: null, who: "yamamoto", lines: [] });
  const [playing, setPlaying] = useState(false);
  const [next, setNext] = useState<Next>(null);
  const [kao, setKao] = useState(false);
  const [tab, setTab] = useState<"shacho" | "ai">("shacho");
  /** 応募の 所の 答えを もう 話した（「分かりません」も ふくむ）。 */
  const [oubo, setOubo] = useState(false);
  const run = useRef(0);
  /** 前に 見せた ときの 反応（同じなら、もう 一度 言わない）。 */
  const last = useRef<Partial<Record<MiseruSection, string>>>({});
  const stop = useRef<MiseruSection>("top");
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const vars = useMemo(() => ({ nickname }), [nickname]);

  // ── 社長が 話す（1文ずつ 出して、顔を 変える） ──
  const sayRef = useRef<(lines: readonly string[]) => void>(() => {});
  const play = useCallback(
    async (r: Reaction, you: string | null = null): Promise<boolean> => {
      const id = ++run.current;
      setPlaying(true);
      setNext(null);
      if (you !== null) setKao(false);
      const lines = r.lines.map((l) => fill(l, vars));
      const { view: at } = useMiseru.getState();
      set((s) => ({
        face: r.face,
        gaze: r.gaze ?? (r.face === "thinking" || r.face === "troubled" ? at : null),
        talking: "yamamoto",
        nod: r.nod ? s.nod + 1 : s.nod,
      }));
      if (r.face === "surprised" || r.face === "natsukashii") playSfx("ok");
      sayRef.current(lines);
      for (let i = 0; i < lines.length; i += 1) {
        setTalk({ you, who: "yamamoto", lines: lines.slice(0, i + 1) });
        await wait(readMs(lines[i]!));
        if (run.current !== id) return false;
      }
      set({ face: r.then ?? r.face, talking: null });
      if (r.tell.length > 0) addHeard(r.tell);
      setPlaying(false);
      if (r.mata) setNext("kiku");
      return true;
    },
    [vars],
  );

  const kaoOnce = useCallback(async (r: Reaction) => {
    const face = r.then ?? r.face;
    if (useMiseru.getState().kao || (face !== "thinking" && face !== "troubled")) return;
    const id = run.current;
    useMiseru.setState({ kao: true });
    setKao(true);
    set({ close: true });
    await wait(3600);
    if (run.current === id) set({ close: false });
  }, []);

  /** 所を 見せる。はじめて か、直して 反応が 変わる ときだけ 話す（ほかは 顔だけ）。 */
  const show = useCallback(
    async (section: MiseruSection) => {
      const s = useMiseru.getState();
      setKao(false);
      useMiseru.setState({
        view: section,
        shown: s.shown.includes(section) ? s.shown : [...s.shown, section],
      });
      set({ view: section, close: false, stop: null });
      const r = reactionOf(s.page, section, s.heard);
      const key = `${r.key}:${s.page.top}`;
      if (last.current[section] === key) {
        run.current += 1;
        const face = r.then ?? r.face;
        set({
          face,
          gaze: face === "thinking" || face === "troubled" ? section : null,
          talking: null,
        });
        setTalk({ you: null, who: "yamamoto", lines: r.lines.map((l) => fill(l, vars)) });
        setPlaying(false);
        setNext(r.mata ? "kiku" : null);
        return;
      }
      const id = ++run.current;
      setPlaying(true);
      setNext(null);
      setTalk({ you: null, who: "yamamoto", lines: [] });
      set({ face: "normal", gaze: section, talking: null });
      // ページを 見る 間
      await wait(900);
      if (run.current !== id) return;
      last.current[section] = key;
      if (await play(r)) void kaoOnce(r);
    },
    [kaoOnce, play, vars],
  );

  // ── AI に 直して もらう → 社長が 見る ──
  const edit = usePageEdit(({ before, after, section }) => {
    const h = useMiseru.getState().heard;
    const r = editReaction(before, after, h);
    useMiseru.setState((s) => ({
      view: section,
      shown: s.shown.includes(section) ? s.shown : [...s.shown, section],
    }));
    set({ view: section, close: false });
    last.current[section] = `${reactionOf(after, section, h).key}:${after.top}`;
    void play(r);
  });

  // ── おわりの OK ──
  const kaeru = useCallback(
    async (c: Extract<Closing, { kind: "kaeru" }>, you: string) => {
      stop.current = c.section;
      const now = reactionOf(useMiseru.getState().page, c.section, useMiseru.getState().heard);
      const face: MiseruFace = now.then ?? now.face;
      useMiseru.setState({ view: c.section });
      set({ view: c.section, face, gaze: c.section });
      if (!(await play({ ...c.reaction, face, then: face }, you))) return;
      const id = run.current;
      setPlaying(true);
      // 止まった 時の 顔を 残して から、おじぎを して 部屋を 出る
      set({ stop: { section: c.section, face } });
      await wait(700);
      if (run.current !== id) return;
      set((s) => ({ bow: s.bow + 1 }));
      await wait(1700);
      if (run.current !== id) return;
      set({ place: "kaeru" });
      await wait(3400);
      if (run.current !== id) return;
      set({ place: "soto", talking: "hendy" });
      for (let i = 0; i < MISERU.hendy.kaeru.length; i += 1) {
        setTalk({ you: null, who: "hendy", lines: MISERU.hendy.kaeru.slice(0, i + 1) });
        await wait(readMs(MISERU.hendy.kaeru[i]!));
        if (run.current !== id) return;
      }
      set({ talking: null });
      setPlaying(false);
      setNext("modoru");
    },
    [play],
  );

  const modoru = useCallback(async () => {
    const id = ++run.current;
    setNext(null);
    setPlaying(true);
    set({ talking: "hendy" });
    for (let i = 0; i < MISERU.hendy.modoru.length; i += 1) {
      setTalk({ you: null, who: "hendy", lines: MISERU.hendy.modoru.slice(0, i + 1) });
      await wait(readMs(MISERU.hendy.modoru[i]!));
      if (run.current !== id) return;
    }
    set({ talking: null, place: "modoru", stop: null });
    await wait(3000);
    if (run.current !== id) return;
    set({ place: "seki" });
    useMiseru.setState({ view: stop.current });
    set({ view: stop.current });
    await play(modoruReaction(stop.current));
  }, [play]);

  const close = useCallback(
    async (you: string) => {
      const s = useMiseru.getState();
      const c = closeOf(s.page, s.heard, s.shown);
      logInput({
        kind: "speak",
        itemId: `miseru:close:${c.kind === "kaeru" ? `kaeru-${c.section}` : c.kind}`,
        label: UI.close,
        answer: you,
      });
      if (c.kind === "kaeru") return void kaeru(c, you);
      if (!(await play(c.reaction, you))) return;
      if (c.kind === "ok") {
        useMiseru.setState({ ok: true, wall: s.page });
        setNext("ok");
      }
    },
    [kaeru, play],
  );

  // ── 学生が 話す ──
  const speak = useCallback(
    (text: string, kind: "speak" | "write", told: readonly string[] = []) => {
      const s = useMiseru.getState();
      const at = s.view;
      if (at === "apply" && s.page.send.length === 0 && !oubo) {
        const a = answerOubo(text);
        if (a) {
          setOubo(true);
          useMiseru.setState({ page: { ...s.page, send: a.send } });
          last.current.apply = `${reactionOf({ ...s.page, send: a.send }, "apply", s.heard).key}:${s.page.top}`;
          logInput({
            kind,
            itemId: `miseru:apply:${a.send.map((x) => x.id ?? "jibun").join("-") || "wakaranai"}`,
            label: MISERU.shacho.oubo.lines.join(" "),
            answer: text,
          });
          void play(a.reaction, text);
          return;
        }
      }
      const turn = withTold(answerOf(text, at, s.page, s.heard), told, s.heard);
      if (turn.depth === "shime") {
        void close(text);
        return;
      }
      const r = turn.reaction;
      logInput({
        kind,
        itemId: `miseru:${at}:${[turn.depth, ...r.tell].join("-")}`,
        label: r.lines.join(" "),
        answer: text,
      });
      void play(r, text);
    },
    [close, oubo, play],
  );

  const voice = useVoice({
    system: () => {
      const s = useMiseru.getState();
      return shachoSystem(s.page, s.heard, s.view);
    },
    voice: SHACHO_VOICE,
    functions: SHACHO_FUNCTIONS,
    onTurn: (text, said, told) => {
      saidRef.current = said;
      speak(text, "speak", [...new Set([...told, ...toldIn(said)])]);
    },
    onFace: (f) => {
      if ((MISERU_FACES as readonly string[]).includes(f)) set({ face: f as MiseruFace });
    },
  });
  const saidRef = useRef("");
  // 画面に 出す 文を、同じ 声で 言って もらう（もう 同じ ことを 言って いたら 言わない）
  sayRef.current = (lines) => {
    if (voice.status !== "live") return;
    const said = norm(saidRef.current).raw;
    saidRef.current = "";
    if (said && lines.every((l) => said.includes(norm(l).raw))) return;
    voice.say(sayExactly(lines));
  };

  // はじめ
  useEffect(() => {
    let alive = true;
    set({ ...initialStage, free: useMiseruStage.getState().free });
    void resumeMiseru().then(() => {
      if (!alive) return;
      if (mode === "naosu") addHeard(["heart", "why", "mata"]);
      setReady(true);
      void show(useMiseru.getState().view);
    });
    return () => {
      alive = false;
      run.current += 1;
      set({ ...initialStage, free: useMiseruStage.getState().free });
    };
    // はじめの 1回だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 3D の スクリーンの 小さい 絵を 押した とき
  useEffect(
    () =>
      useMiseruStage.subscribe((s, prev) => {
        if (s.pick && s.pick !== prev.pick && !next && s.place === "seki")
          void show(s.pick.section);
      }),
    [next, show],
  );

  if (!ready) return null;
  const memos = heard
    .filter((id) => !page.given.includes(id))
    .map((id) => zairyoById(id))
    .filter((z) => z !== undefined);
  const asked = view === "apply" && page.send.length === 0 && !oubo;
  const away = next === "modoru" || talk.who === "hendy";

  return (
    <Dock mode={mode}>
      {/* 5つの 所（3D の スクリーンの 小さい 絵と 同じ 順） */}
      <div className="grid grid-cols-5 gap-1.5" data-testid="miseru-tabs">
        {page.order.map((id) => {
          const s = MISERU.sections.find((x) => x.id === id)!;
          return (
            <button
              key={id}
              type="button"
              disabled={away || next !== null}
              aria-pressed={view === id}
              onClick={() => void show(id)}
              className={`pick-card min-h-16! flex-col items-center justify-center gap-0 px-0.5! pt-1 pb-0.5 text-center text-sm leading-tight font-extrabold tracking-tighter ${shown.includes(id) ? "bg-[#cdeedb]!" : ""}`}
              data-testid={`miseru-tab-${id}`}
              data-shown={shown.includes(id)}
            >
              <span className="text-2xl leading-none" aria-hidden>
                <EmojiText text={s.icon} />
              </span>
              <span>
                <RubyText text={s.label} />
              </span>
            </button>
          );
        })}
      </div>

      {/* いまの 話 */}
      <div
        className="flex min-h-24 flex-col gap-1 rounded-[1.6rem] bg-white px-4 pt-3 pb-2 shadow-[var(--lift-s)]"
        data-testid="miseru-talk"
        data-who={talk.who}
        data-playing={playing}
      >
        {talk.you && (
          <p className="text-base leading-[1.9] font-bold" data-testid="miseru-you">
            <span className="mr-1.5 rounded-full bg-[#6e5648] px-3 pt-2 pb-0.5 text-sm font-extrabold text-white [&_rt]:text-white">
              <RubyText text={UI.you} />
            </span>
            <RubyText text={talk.you} />
          </p>
        )}
        {talk.lines.length > 0 && (
          <div className="flex flex-col gap-0.5">
            <div className="flex min-h-8 items-center justify-between gap-2">
              <span
                className={`rounded-full px-4 pt-3 pb-1.5 text-base leading-none font-extrabold text-white [&_rt]:text-white ${talk.who === "hendy" ? "bg-[#b5482a]" : "bg-[#2f6b4f]"}`}
              >
                <RubyText text={t(`speaker.${talk.who}` as UiKey)} />
              </span>
              {!playing && (
                <SpeakButton text={talk.lines.join(" ")} who={talk.who} variant="icon" />
              )}
            </div>
            <p className="text-xl leading-[1.95] font-extrabold" role="status">
              {talk.lines.map((l, i) => (
                <span key={i} className="block" data-testid="miseru-line">
                  <GlossText text={l} />
                </span>
              ))}
            </p>
          </div>
        )}
        {kao && (
          <p
            className="flex items-center gap-2 rounded-[1.2rem] bg-[#ffeeb8] px-3 pt-2 pb-1 text-lg leading-[1.8] font-extrabold"
            data-testid="miseru-kao"
          >
            <span aria-hidden>
              <EmojiPic ch="👀" />
            </span>
            <span>
              <GlossText text={fill(UI.kao.replace("%name%", "%nickname%"), vars)} />
            </span>
          </p>
        )}
      </div>

      {next && (
        <button
          type="button"
          // 小さい 画面でも「つぎへ」が 見える 所まで 動かす
          ref={(el) => el?.scrollIntoView({ block: "nearest" })}
          className="btn btn-primary min-h-14 self-end px-8 text-xl"
          onClick={() => {
            if (next === "modoru") void modoru();
            else {
              voice.stop();
              onDoneRef.current();
            }
          }}
          data-testid={`miseru-next-${next}`}
        >
          <RubyText text={UI.next} /> ▶
        </button>
      )}

      {!next && !away && (
        <>
          {memos.length > 0 && (
            <div className="flex flex-col gap-1.5" data-testid="miseru-new-memos">
              <p className="text-base leading-[1.8] font-extrabold">
                <EmojiPic ch="📒" /> <RubyText text={UI.newMemo} />
                <span className="ml-1.5 text-sm font-bold">
                  <RubyText text={UI.newMemoLead} />
                </span>
              </p>
              <div className="flex flex-wrap gap-1.5">
                {memos.map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    disabled={playing}
                    onClick={() => edit.give(z.id)}
                    className="pick-card flex min-h-0! items-center gap-1.5 bg-[#ffeeb8]! px-3 pt-2.5 pb-1.5 text-base leading-tight font-extrabold"
                    data-testid={`miseru-memo-${z.id}`}
                  >
                    <span aria-hidden>
                      <EmojiText text={z.icon} />
                    </span>
                    <RubyText text={z.label} />
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-1.5" role="tablist">
            {(["shacho", "ai"] as const).map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`rounded-full px-2 pt-3.5 pb-2 text-base leading-tight font-extrabold ${tab === id ? "bg-[#1d7a86] text-white [&_rt]:text-white" : "cursor-pointer bg-[#f7ebd0] hover:bg-[#ffe9a8]"}`}
                data-testid={`miseru-mode-${id}`}
              >
                <span aria-hidden>
                  <EmojiText text={id === "shacho" ? "🗣️" : "🤖"} />
                </span>{" "}
                <RubyText text={id === "shacho" ? UI.talkShacho : UI.askAi} />
              </button>
            ))}
          </div>
          {tab === "shacho" ? (
            <>
              <TalkInput
                voice={voice}
                placeholder={asked ? UI.answerPlace : UI.talkPlace}
                busy={playing}
                onSend={(text) => speak(text, "write")}
                testid="miseru-say"
              />
              <button
                type="button"
                className="btn btn-sub self-start"
                disabled={playing}
                onClick={() => void close(`${UI.close}。`)}
                data-testid="miseru-close"
              >
                <EmojiPic ch="🙇" /> <RubyText text={UI.close} />
              </button>
            </>
          ) : (
            <>
              <AiLine lines={edit.lines} />
              <TalkInput
                placeholder={UI.askAiPlace}
                busy={edit.busy || playing}
                onSend={(text) => void edit.ask(text, view)}
                testid="miseru-ask"
              />
              <div className="flex flex-wrap gap-2">
                <OwnTop onSet={(text) => edit.run({ op: "top-text", text }, [MISERU.ai.ownTop])} />
                {edit.undoable && (
                  <button
                    type="button"
                    className="btn btn-sub"
                    disabled={playing}
                    onClick={() => {
                      edit.undo();
                      last.current = {};
                      window.setTimeout(() => void show(useMiseru.getState().view), pace(300));
                    }}
                    data-testid="miseru-undo"
                  >
                    ↩️ <RubyText text={UI.undo} />
                  </button>
                )}
              </div>
            </>
          )}
          <HintLadder
            className={HINT_ROW}
            key={asked ? "oubo" : "miseru"}
            ladder={asked ? MISERU.ladders.oubo : MISERU.ladders.miseru}
          />
        </>
      )}
      <GlossChips texts={[...talk.lines, ...(memos.length ? memos.map((z) => z.label) : [])]} />
    </Dock>
  );
}
