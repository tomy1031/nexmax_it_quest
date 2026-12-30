import { useCallback, useEffect, useRef, useState } from "react";
import { UCHIAWASE_FUNCTIONS, UCHIAWASE_VOICE, uchiawaseSystem } from "@/lib/ai/uchiawase-live";
import { logInput } from "@/lib/answers";
import {
  askById,
  haiIie,
  hitotsuLabelOf,
  kangaeById,
  kangaeOf,
  kataOf,
  longEnough,
  readyForIken,
  respond,
  UCHIAWASE,
  volunteered,
  yomuOk,
  type KangaeId,
  type Serifu,
} from "@/lib/yoyaku";
import {
  addAsked,
  addGiven,
  knownOf,
  mine,
  myYoyaku,
  saveYoyaku,
  useYoyaku,
  useZoom,
} from "@/lib/yoyaku-store";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossText } from "@/ui/GlossText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { HINT_ROW } from "@/ui/miseru/hint-row";
import { TalkInput } from "@/ui/miseru/TalkInput";
import { useVoice, type Voice } from "@/ui/miseru/use-voice";
import { openSpots, pageScreen } from "@/ui/yoyaku/page-draw";
import { RubyText } from "@/ui/RubyText";
import { useScene } from "@/ui/yoyaku/scene";
import { NextButton, ZoomDock } from "@/ui/yoyaku/ZoomDock";

const { ui: UI, ladders: LADDERS, iken: IKEN, owari: OWARI, kata: KATA } = UCHIAWASE;

type Kind = "speak" | "write";
type Speak = (text: string, kind: Kind, told?: readonly string[]) => void;
type Scene = ReturnType<typeof useScene>;

const labelOf = (say: readonly Serifu[]) => say.flatMap((s) => s.lines).join(" ");
const log = (id: string, kind: Kind, label: string, answer: string) =>
  logInput({ kind, itemId: `uchiawase:${id}`, label, answer });

/**
 * 予約の ページの 打ち合わせ（会議室A の Zoomの 画面。docs/design/28_予約のページ.md §3）。○✕と 点は 出さない。
 * mode: kiku = 自分で 聞く ／ iken = 2人の 意見が ちがう ／ owari = 聞いた ことを 確かめる。
 */
export function UchiawasePanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  if (mode === "iken") return <Iken onDone={onDone} />;
  if (mode === "owari") return <Owari onDone={onDone} />;
  return <Kiku onDone={onDone} />;
}

/** 声で 話す（使う 人の キーだけ）。聞きとれた 言葉は、書いた ときと 同じ 所に わたす。 */
function useZoomVoice(scene: Scene, speak: Speak): Voice {
  const now = useRef(speak);
  now.current = speak;
  const voice = useVoice({
    system: uchiawaseSystem,
    voice: UCHIAWASE_VOICE,
    functions: UCHIAWASE_FUNCTIONS,
    onTurn: (text, said, told) => {
      scene.said.current = said;
      now.current(text, "speak", told);
    },
  });
  scene.voice.current = voice;
  return voice;
}

/** 質問して 答えを もらう（kiku と、おわりの「ほかに、聞く ことは ありますか。」で 同じ 物）。 */
function useAsk(scene: Scene, onReply?: (iken: boolean) => void): Speak {
  const last = useRef<{ id: string | null; say: readonly Serifu[]; misses: number }>({
    id: null,
    say: [],
    misses: 0,
  });
  return useCallback(
    (text, kind, told = []) => {
      const { id, say, misses } = last.current;
      const r = respond(text, { asked: myYoyaku().asked, last: id, before: say, misses }, told);
      last.current = {
        id: askById(r.id) ? r.id : r.id.startsWith("naze") ? id : null,
        say: r.miss ? say : r.say,
        misses: r.miss ? misses + 1 : 0,
      };
      if (text) log(r.id, kind, labelOf(r.say), text);
      // 聞けた ことは すぐ 残す。ページの 欄は、答えと いっしょに 出る
      if (r.asked.length > 0) addAsked(r.asked);
      void scene.play(r.say, text || null).then((ok) => ok && onReply?.(!!r.iken));
    },
    [onReply, scene],
  );
}

/** 聞いた ことの メモ（設計書の 材料）。まだ 決まって いない ことは 分けて 出す。 */
function Memos() {
  const save = useYoyaku();
  const known = knownOf(mine(save))
    .map((id) => askById(id))
    .filter((a) => a !== undefined);
  const list = (mitei: boolean) => known.filter((a) => !!a.mitei === mitei);
  if (known.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5" data-testid="uchiawase-memos">
      {[false, true].map((mitei) => {
        const items = list(mitei);
        if (items.length === 0) return null;
        return (
          <div key={String(mitei)} className="rounded-2xl bg-[#fff6d8] px-3 pt-2 pb-1.5">
            <p className="text-base leading-[1.8] font-extrabold">
              {mitei ? "❔" : "📒"} <RubyText text={mitei ? UI.mitei : UI.memoTitle} />
            </p>
            <ul className="flex flex-col">
              {items.map((a) => (
                <li
                  key={a.id}
                  className="text-base leading-[1.9] font-bold"
                  data-testid={`uchiawase-memo-${a.id}`}
                >
                  <span aria-hidden>{a.icon}</span> <GlossText text={a.memo} />
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/** 質問の 入力（空いて いる 所の 言葉・言い方の 型・声と 文字）。 */
function AskInput({ scene, voice, speak }: { scene: Scene; voice: Voice; speak: Speak }) {
  const save = useYoyaku();
  const [insert, setInsert] = useState<{ text: string; at: number } | null>(null);
  const chip = useCallback((spot: string) => {
    const text = UCHIAWASE.page.spots.find((s) => s.id === spot)?.chip;
    if (text) setInsert((i) => ({ text, at: (i?.at ?? 0) + 1 }));
  }, []);
  // 3D の ページの 空いて いる 所を 押した とき
  useEffect(() => {
    useZoom.setState({ open: true });
    const off = useZoom.subscribe((s, prev) => {
      if (s.pick && s.pick !== prev.pick) chip(s.pick.spot);
    });
    return () => {
      off();
      useZoom.setState({ open: false, pick: null });
    };
  }, [chip]);
  const spots = openSpots(pageScreen(mine(save), { open: true }));
  return (
    <>
      {spots.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" data-testid="uchiawase-chips">
          <span className="text-sm font-extrabold">
            <RubyText text={t("yoyaku.chips")} />
          </span>
          {spots.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => chip(id)}
              className="rounded-xl border-2 border-dashed border-[#c47a14] bg-[#fff6df] px-2.5 pt-2.5 pb-1 text-base leading-tight font-extrabold hover:bg-[#ffecc0]"
              data-testid={`uchiawase-chip-${id}`}
            >
              <RubyText text={UCHIAWASE.page.spots.find((s) => s.id === id)!.chip} />
            </button>
          ))}
        </div>
      )}
      <TalkInput
        voice={voice}
        placeholder={UI.place}
        busy={scene.playing}
        onSend={(text) => speak(text, "write")}
        kata={KATA.kiku}
        insert={insert}
        testid="uchiawase-say"
      />
    </>
  );
}

function Kiku({ onDone }: { onDone: () => void }) {
  const scene = useScene();
  const save = useYoyaku();
  const [next, setNext] = useState(false);
  const speak = useAsk(
    scene,
    useCallback((iken: boolean) => iken && setNext(true), []),
  );
  const voice = useZoomVoice(scene, speak);

  // もう 一度 はじめから 遊ぶ ときは、新しい 打ち合わせに する（途中で 閉じた ときは 続きから）
  useEffect(() => {
    if (myYoyaku().kata)
      saveYoyaku({ asked: [], given: [], kangae: null, kata: null, hitotsu: "", riyu: "" });
  }, []);

  const asked = mine(save).asked;
  const ready = next || readyForIken(asked);
  const go = () => {
    scene.stop();
    voice.stop();
    onDone();
  };
  return (
    <ZoomDock mode="kiku" testid="uchiawase" scene={scene}>
      {!next && (
        <>
          <AskInput scene={scene} voice={voice} speak={speak} />
          <HintLadder
            className={HINT_ROW}
            key={asked.includes("nani") && asked.includes("ninzu") ? "fukaku" : "kiku"}
            ladder={
              asked.includes("nani") && asked.includes("ninzu") ? LADDERS.fukaku : LADDERS.kiku
            }
          />
        </>
      )}
      <Memos />
      {next ? (
        <NextButton onClick={go} testid="uchiawase-next" />
      ) : (
        <button
          type="button"
          className={`btn self-end ${ready ? "btn-primary" : "btn-sub"}`}
          disabled={scene.playing}
          onClick={go}
          data-testid="uchiawase-owaru"
          data-ready={ready}
        >
          <BtnIcon name="good" /> <RubyText text={UI.owaru} />
        </button>
      )}
    </ZoomDock>
  );
}

type IkenStep = "kangae" | "label" | "haiie" | "riyu" | "done";

function Iken({ onDone }: { onDone: () => void }) {
  const scene = useScene();
  const { play } = scene;
  const [step, setStep] = useState<IkenStep>("kangae");
  const [kangae, setKangae] = useState<KangaeId>("nini");
  const [short, setShort] = useState(0);
  const [rei, setRei] = useState(false);

  useEffect(() => {
    void play(IKEN.hajime);
  }, [play]);

  /** 決まった 形を 残して、理由を 聞く。 */
  const decide = useCallback(
    async (id: KangaeId, answer: "hai" | "iie" | "nashi", label: string, you: string) => {
      saveYoyaku({ kangae: id, kata: kataOf(id, answer), hitotsu: label });
      setShort(0);
      setRei(false);
      if (await play(kangaeById(id).dousite, you)) setStep("riyu");
    },
    [play],
  );

  const speak = useCallback<Speak>(
    (text, kind) => {
      if (!text) return void play(IKEN.damatte);
      const id = step === "kangae" ? kangaeOf(text) : kangae;
      log(`iken:${step}${step === "kangae" ? `:${id ?? "mijikai"}` : ""}`, kind, IKEN.lead, text);
      if (step === "kangae") {
        if (!id) return void play(IKEN.mijikai, text);
        setKangae(id);
        const k = kangaeById(id);
        const ask = k.say.find((s) => s.answer)?.answer;
        if (!ask) saveYoyaku({ kangae: id, kata: kataOf(id) });
        void play(ask ? k.say : [...k.say, ...k.dousite], text).then((ok) => {
          if (!ok) return;
          setRei(false);
          setStep(ask === "hitotsuLabel" ? "label" : ask === "hai-iie" ? "haiie" : "riyu");
        });
        return;
      }
      if (step === "label") return void decide("hitotsu", "nashi", hitotsuLabelOf(text), text);
      if (step === "haiie") return void decide("jibun", haiIie(text), "", text);
      if (step === "riyu") {
        if (!longEnough(text) && short === 0) {
          setShort(1);
          return void play(IKEN.mijikai, text);
        }
        saveYoyaku({ riyu: text });
        void play([...kangaeById(kangae).owari, ...IKEN.matome], text).then(
          (ok) => ok && setStep("done"),
        );
      }
    },
    [decide, kangae, play, short, step],
  );
  const voice = useZoomVoice(scene, speak);

  const k = kangaeById(kangae);
  const examples =
    step === "kangae"
      ? IKEN.kangae.filter((x) => x.id !== "jibun").map((x) => `${x.icon} ${x.label}`)
      : step === "label"
        ? (kangaeById("hitotsu").hitotsuLabel?.rei ?? [])
        : step === "riyu"
          ? k.riyuRei
          : [];
  return (
    <ZoomDock mode="iken" testid="uchiawase" scene={scene} gloss={rei ? examples : []}>
      {step === "done" ? (
        <NextButton
          onClick={() => {
            voice.stop();
            onDone();
          }}
          testid="uchiawase-next"
        />
      ) : (
        <>
          <p
            className="rounded-2xl bg-[#e3f4ea] px-3 pt-2 pb-1.5 text-lg leading-[1.9] font-extrabold"
            data-testid="uchiawase-lead"
            data-step={step}
          >
            🤝 <GlossText text={IKEN.lead} />
          </p>
          <TalkInput
            key={step}
            voice={voice}
            placeholder={step === "riyu" ? UI.riyuPlace : UI.kangaePlace}
            busy={scene.playing}
            onSend={(text) => speak(text, "write")}
            kata={step === "kangae" ? KATA.iken : step === "riyu" && rei ? KATA.riyu : undefined}
            testid="uchiawase-say"
          />
          {examples.length > 0 && (
            <button
              type="button"
              className="btn btn-sub self-start"
              aria-expanded={rei}
              onClick={() => setRei((x) => !x)}
              data-testid="uchiawase-rei"
            >
              <BtnIcon name="eyes" /> <RubyText text={UI.kangaeTitle} />
            </button>
          )}
          {rei && (
            <ul className="cream-box rounded-2xl px-3 py-2" data-testid="uchiawase-rei-list">
              {examples.map((x) => (
                <li key={x} className="text-lg leading-[1.9] font-bold">
                  <GlossText text={x} />
                </li>
              ))}
            </ul>
          )}
          <HintLadder
            className={HINT_ROW}
            key={`ladder-${step}`}
            ladder={step === "riyu" ? LADDERS.riyu : LADDERS.iken}
          />
        </>
      )}
      <Memos />
    </ZoomDock>
  );
}

function Owari({ onDone }: { onDone: () => void }) {
  const scene = useScene();
  const { play } = scene;
  const [step, setStep] = useState<"yomu" | "hoka" | "done">("yomu");
  const tried = useRef(false);

  // 聞いて いない ことを、お客さまから 言って もらう（1回だけ）
  const [rest] = useState(() => volunteered(knownOf(myYoyaku())));
  useEffect(() => {
    // 言いおわる 前に 閉じても 残る ように、先に 覚える
    addGiven(rest.gives);
    if (rest.say.length > 0) void play(rest.say);
  }, [play, rest]);

  const ask = useAsk(scene);
  const speak = useCallback<Speak>(
    (text, kind, told) => {
      if (step === "hoka") return ask(text, kind, told);
      if (!text) return void play(UCHIAWASE.hoka.kikoenai);
      const ok = yomuOk(text);
      log(`yomu:${ok ? "ok" : "mijikai"}`, kind, OWARI.yomu.lead, text);
      if (!ok && !tried.current) {
        tried.current = true;
        return void play(OWARI.yomu.mijikai, text);
      }
      void play([...OWARI.yomu.ok, ...OWARI.hoka.lines], text).then((d) => d && setStep("hoka"));
    },
    [ask, play, step],
  );
  const voice = useZoomVoice(scene, speak);
  const shime = () => {
    void play(OWARI.shime).then((ok) => ok && setStep("done"));
  };

  return (
    <ZoomDock mode="owari" testid="uchiawase" scene={scene}>
      {step === "yomu" && (
        <>
          <p
            className="rounded-2xl bg-[#e3f4ea] px-3 pt-2 pb-1.5 text-lg leading-[1.9] font-extrabold"
            data-testid="uchiawase-lead"
          >
            👀 <GlossText text={OWARI.yomu.lead} />
          </p>
          <TalkInput
            voice={voice}
            placeholder={OWARI.yomu.lead}
            busy={scene.playing}
            onSend={(text) => speak(text, "write")}
            kata={KATA.yomu}
            testid="uchiawase-say"
          />
          <HintLadder className={HINT_ROW} key="yomu" ladder={LADDERS.yomu} />
        </>
      )}
      {step === "hoka" && (
        <>
          <AskInput scene={scene} voice={voice} speak={speak} />
          <button
            type="button"
            className="btn btn-primary self-end"
            disabled={scene.playing}
            onClick={shime}
            data-testid="uchiawase-owaru"
          >
            <BtnIcon name="good" /> <RubyText text={OWARI.hoka.button} />
          </button>
        </>
      )}
      <Memos />
      {step === "done" && (
        <NextButton
          onClick={() => {
            voice.stop();
            onDone();
          }}
          testid="uchiawase-next"
        />
      )}
    </ZoomDock>
  );
}
