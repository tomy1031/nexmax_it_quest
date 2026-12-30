import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MiseruSection } from "@/content/schema";
import { sayExactly } from "@/lib/ai/shacho-live";
import { logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import {
  askedBy,
  asksWhy,
  hasReason,
  kufuOf,
  mane,
  maneable,
  MISERU,
  sectionAsked,
  sectionLabel,
} from "@/lib/miseru";
import { initialStage, resumeMiseru, useMiseru, useMiseruStage } from "@/lib/miseru-store";
import { useGame } from "@/lib/store";
import { fill, t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { Dock } from "@/ui/miseru/Dock";
import { HINT_ROW } from "@/ui/miseru/hint-row";
import { readMs, wait } from "@/ui/miseru/pace";
import { TalkInput } from "@/ui/miseru/TalkInput";
import { useVoice } from "@/ui/miseru/use-voice";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import { EmojiText } from "@/ui/EmojiPic";

const { ui: UI, okuda: O } = MISERU;
const set = useMiseruStage.setState;

type Step = "kiku" | "riyu" | "mane";

/**
 * 第3章「奥田さんの ページ」（会社の かべの 画面。docs/design/26_ページを見せる.md §3）。
 * 同じ メモから できた 2つの ページを 見くらべて、奥田さんに 聞く → 奥田さんに 自分の 理由を 話す → まねして よい。
 * どちらが 正しいとは 言わない。「いいですね」は、奥田さんの ページに 無い 工夫が ある ときだけ。
 */
export function Kurabe({ onDone }: { onDone: () => void }) {
  const page = useMiseru((s) => s.page);
  const nickname = useGame((s) => s.profile.nickname);
  const picked = useMiseruStage((s) => s.picked);
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState<Step>("kiku");
  const [you, setYou] = useState<string | null>(null);
  const [lines, setLines] = useState<readonly string[]>([]);
  const [playing, setPlaying] = useState(false);
  /** 奥田さんに 1回 聞いた ／ 理由を 話した。 */
  const [heardOnce, setHeardOnce] = useState(false);
  const [told, setTold] = useState(false);
  const tries = useRef(0);
  const run = useRef(0);
  const kufu = useMemo(() => askedBy(page), [page]);
  const kufuRef = useRef(kufu);

  const voice = useVoice({
    system: () => MISERU.aiPersona,
    voice: "Orus",
    onTurn: (text) => speak(text, "speak"),
  });
  const play = async (say: readonly string[], text: string | null) => {
    const id = ++run.current;
    setPlaying(true);
    setYou(text);
    set({ talking: "okuda" });
    if (voice.status === "live") voice.say(sayExactly(say));
    for (let i = 0; i < say.length; i += 1) {
      setLines(say.slice(0, i + 1));
      await wait(readMs(say[i]!));
      if (run.current !== id) return;
    }
    set({ talking: null });
    setPlaying(false);
  };

  const pick = useCallback((section: MiseruSection) => set({ picked: section }), []);

  function speak(text: string, kind: "speak" | "write") {
    if (step === "kiku") {
      const at = sectionAsked(text, useMiseruStage.getState().picked);
      const why = asksWhy(text);
      pick(at);
      logInput({
        kind,
        itemId: `miseru:okuda:${at}:${why ? "doushite" : "koko"}`,
        label: UI.kikuLead,
        answer: text,
      });
      setHeardOnce(true);
      void play(why ? O.doushite[at] : O.koko[at], text);
      return;
    }
    const k = kufuRef.current;
    const ok = hasReason(text);
    logInput({
      kind,
      itemId: `miseru:riyu:${k.id}`,
      label: `${MISERU.kufu[k.id]}：${O.kiku.join(" ")}`,
      answer: text,
    });
    if (!ok && tries.current === 0) {
      tries.current = 1;
      void play(O.mouIchido, text);
      return;
    }
    setTold(true);
    const real = kufuOf(useMiseru.getState().page).length > 0;
    if (real) playSfx("ok");
    void play(ok ? [...O.naruhodo, ...(real ? O.kufu : [])] : real ? O.kufu : O.naruhodo, text);
  }

  useEffect(() => {
    let alive = true;
    set({ ...initialStage, free: useMiseruStage.getState().free });
    void resumeMiseru().then(() => alive && setReady(true));
    return () => {
      alive = false;
      run.current += 1;
      set({ picked: "top", asked: null, talking: null });
    };
  }, []);
  useEffect(
    () =>
      useMiseruStage.subscribe((s, prev) => {
        if (s.pick && s.pick !== prev.pick) pick(s.pick.section);
      }),
    [pick],
  );

  if (!ready) return null;
  const finish = () => {
    useMiseru.setState((s) => ({ wall: s.page }));
    voice.stop();
    onDone();
  };
  const toRiyu = () => {
    kufuRef.current = askedBy(useMiseru.getState().page);
    setStep("riyu");
    set({ picked: kufuRef.current.section, asked: kufuRef.current.section });
    void play(O.kiku, null);
  };
  const toMane = () => {
    set({ asked: null });
    setStep("mane");
    setYou(null);
    setLines([]);
  };
  const choices = maneable(page);

  return (
    <Dock mode="kurabe">
      <p className="text-lg leading-[1.9] font-extrabold" data-testid="miseru-lead">
        <GlossText
          text={step === "kiku" ? UI.kikuLead : step === "riyu" ? UI.kotaeLead : UI.mane}
        />
      </p>
      {step !== "mane" && (
        <div className="grid grid-cols-5 gap-1.5" data-testid="miseru-tabs">
          {O.page.order.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={picked === id}
              disabled={step === "riyu"}
              onClick={() => pick(id)}
              className="pick-card min-h-16! flex-col items-center justify-center gap-0 px-0.5! pt-1 pb-0.5 text-center text-sm leading-tight font-extrabold tracking-tighter"
              data-testid={`miseru-tab-${id}`}
            >
              <span className="text-2xl leading-none" aria-hidden>
                <EmojiText text={MISERU.sections.find((s) => s.id === id)!.icon} />
              </span>
              <span>
                <RubyText text={sectionLabel(id)} />
              </span>
            </button>
          ))}
        </div>
      )}
      {(you || lines.length > 0) && (
        <div
          className="flex flex-col gap-1 rounded-[1.6rem] bg-white px-4 pt-3 pb-2 shadow-[var(--lift-s)]"
          data-testid="miseru-talk"
          data-playing={playing}
        >
          {you && (
            <p className="text-base leading-[1.9] font-bold" data-testid="miseru-you">
              <span className="mr-1.5 rounded-full bg-[#6e5648] px-3 pt-2 pb-0.5 text-sm font-extrabold text-white [&_rt]:text-white">
                <RubyText text={UI.you} />
              </span>
              <RubyText text={you} />
            </p>
          )}
          {lines.length > 0 && (
            <div className="flex flex-col gap-0.5">
              <div className="flex min-h-8 items-center justify-between gap-2">
                <span className="rounded-full bg-[#3a64a0] px-4 pt-3 pb-1.5 text-base leading-none font-extrabold text-white [&_rt]:text-white">
                  <RubyText text={t("speaker.okuda")} />
                </span>
                {!playing && <SpeakButton text={lines.join(" ")} who="okuda" variant="icon" />}
              </div>
              <p className="text-xl leading-[1.95] font-extrabold" role="status">
                {lines.map((l, i) => (
                  <span key={i} className="block" data-testid="miseru-line">
                    <GlossText text={fill(l, { nickname })} />
                  </span>
                ))}
              </p>
            </div>
          )}
        </div>
      )}
      {step === "mane" ? (
        <div className="flex flex-col gap-2" data-testid="miseru-mane">
          {choices.map((id) => (
            <button
              key={id}
              type="button"
              className="btn btn-sub"
              onClick={() => {
                const next = mane(page, id);
                useMiseru.setState({ page: next });
                pick(id);
                logInput({
                  kind: "choice",
                  itemId: `miseru:mane:${id}`,
                  label: UI.mane,
                  answer: sectionLabel(id),
                });
                void play(O.ireta, null).then(finish);
              }}
              disabled={playing}
              data-testid={`miseru-mane-${id}`}
            >
              <BtnIcon name="copy" />
              <RubyText text={UI.maneIreru.replace("%label%", sectionLabel(id))} />
            </button>
          ))}
          <button
            type="button"
            className="btn btn-primary min-h-14 px-7 text-xl"
            onClick={finish}
            disabled={playing}
            data-testid="miseru-mane-nashi"
          >
            <RubyText text={UI.maneNashi} /> <BtnIcon name="next" end />
          </button>
        </div>
      ) : (
        <>
          {!(step === "riyu" && told) && (
            <TalkInput
              key={`say-${step}`}
              voice={voice}
              placeholder={step === "kiku" ? UI.kikuPlace : UI.kotaePlace}
              busy={playing}
              onSend={(text) => speak(text, "write")}
              testid="miseru-say"
            />
          )}
          {((step === "kiku" && heardOnce) || (step === "riyu" && told)) && !playing && (
            <button
              type="button"
              // 小さい 画面でも「つぎへ」が 見える 所まで 動かす
              ref={(el) => el?.scrollIntoView({ block: "nearest" })}
              className="btn btn-primary min-h-14 self-end px-8 text-xl"
              onClick={step === "kiku" ? toRiyu : toMane}
              data-testid={`miseru-next-${step}`}
            >
              <RubyText text={UI.next} /> <BtnIcon name="next" end />
            </button>
          )}
          {!(step === "riyu" && told) && (
            <HintLadder
              className={HINT_ROW}
              key={`hint-${step}`}
              ladder={step === "kiku" ? MISERU.ladders.kiku : MISERU.ladders.riyu}
            />
          )}
        </>
      )}
      <GlossChips texts={lines} />
    </Dock>
  );
}
