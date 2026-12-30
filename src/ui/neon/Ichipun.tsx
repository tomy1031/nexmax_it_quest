import { useEffect, useRef, useState } from "react";
import { logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import {
  floorAt,
  ichipunKey,
  NEON,
  sentenceCount,
  typedSeconds,
  type IchipunKey,
} from "@/lib/neon";
import { questEvents } from "@/stages/events";
import { voiceProfileFor } from "@/lib/speaker-voices";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { TalkInput } from "@/ui/miseru/TalkInput";
import { useVoice } from "@/ui/miseru/use-voice";
import { Sheet } from "@/ui/neon/Frame";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";

const I = NEON.ichipun;

interface Turn {
  you: string;
  reply: string;
}

/**
 * 夕方の エレベーターの 1分（帰社日。docs/design/29_ネオンモールの仕事.md §9-3）。
 * 型は 無い。何を 言って、何を 言わないかは 自分で 決める。松井社長は、聞いた ことに 答える。
 * 時間は 話して いる 間だけ 進む（考える・字を 打つ 時間は 数えない）。書いた 文は、字の 数を 話す 時間に 直す。
 */
export function Ichipun({ onDone }: { onDone: () => void }) {
  const [left, setLeft] = useState(I.seconds);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [said, setSaid] = useState<IchipunKey[]>([]);
  /** 短く おわった 人に、1回だけ 聞いた。 */
  const [asked, setAsked] = useState(false);
  const [line, setLine] = useState<string>(I.lead);
  const [over, setOver] = useState(false);
  const spoken = useRef(false);

  const voice = useVoice({
    system: () => NEON.persona.ichipun,
    voice: voiceProfileFor("matsui").geminiVoice,
    onTurn: (heard) => {
      if (heard) spoken.current = true;
    },
  });

  // 声で 話して いる 間だけ、時間が 進む
  const talking = voice.mic === "talking";
  useEffect(() => {
    if (!talking) return;
    const id = window.setInterval(() => setLeft((x) => Math.max(0, x - 0.25)), 250);
    return () => window.clearInterval(id);
  }, [talking]);
  const toggle = useRef(voice.toggle);
  toggle.current = voice.toggle;
  useEffect(() => {
    if (talking && left <= 0) toggle.current();
  }, [talking, left]);

  const finish = () => {
    setLine(I.owari);
    setOver(true);
    voice.stop();
    playSfx("chime");
  };

  const send = (text: string) => {
    const used = spoken.current ? 0 : typedSeconds(text);
    const rest = Math.max(0, left - used);
    logInput({
      kind: spoken.current ? "speak" : "write",
      itemId: "neon:ichipun",
      label: line,
      answer: text,
    });
    spoken.current = false;
    const key = ichipunKey(text, said);
    const reply = I.replies[key];
    if (key === "wakaranai") {
      setLine(reply);
      return;
    }
    setLeft(rest);
    setSaid((s) => [...s, key]);
    setTurns((x) => [...x, { you: text, reply }]);
    setLine(reply);
    // 大事な ことを 聞かれて 答えた あと・時間が なくなった ときは、そこで おわる
    if (asked || rest <= 0) finish();
  };

  const end = () => {
    if (!asked && sentenceCount(turns.map((x) => x.you)) < 2) {
      setAsked(true);
      setLine(I.mijikai);
      return;
    }
    finish();
  };

  const floor = over ? 1 : floorAt(left);
  // 3D の エレベーターの 数字も 同じに する
  useEffect(() => {
    questEvents.emit(`fx:ev-floor-${floor}`);
  }, [floor]);
  return (
    <Sheet testid="neon-ichipun">
      <div className="flex items-center gap-3">
        <div
          className="flex h-16 min-w-20 items-center justify-center gap-1 rounded-xl bg-[#1d2230] px-3 text-white"
          data-testid="neon-floor"
          data-floor={floor}
        >
          <span aria-hidden className="text-lg">
            ▼
          </span>
          <span className="text-2xl font-extrabold">
            <RubyText text={t("neon.floor", { n: floor })} />
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-base font-bold" data-testid="neon-left">
            <RubyText text={I.left.replace("%n%", String(over ? 0 : Math.ceil(left)))} />
          </p>
          <div className="h-3.5 overflow-hidden rounded-full bg-[#e6dcc8]" aria-hidden>
            <div
              className="h-full rounded-full bg-[var(--c-amber)] transition-[width] duration-300"
              style={{ width: `${over ? 0 : (left / I.seconds) * 100}%` }}
            />
          </div>
        </div>
      </div>

      {turns.length > 0 && (
        <ul className="flex flex-wrap justify-end gap-1.5" data-testid="neon-ichipun-log">
          {turns.map((x, i) => (
            <li
              key={i}
              className="rounded-2xl rounded-br-sm bg-[#d8f0e2] px-3 pt-2 pb-0.5 text-base leading-[1.8] font-bold"
            >
              <RubyText text={x.you} />
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-center rounded-full bg-[var(--c-teal)] px-3.5 pt-1 pb-0.5 text-sm font-extrabold text-white">
            <RubyText text={t("speaker.matsui")} />
          </span>
          <p
            role="status"
            className="text-xl leading-[2.2] font-extrabold sm:text-2xl"
            data-testid="neon-matsui"
          >
            <RubyText text={line} />
          </p>
        </div>
        <SpeakButton text={line} who="matsui" variant="icon" />
      </div>

      {over ? (
        <button
          type="button"
          className="btn btn-primary min-h-12 self-end px-8 text-lg"
          onClick={onDone}
          data-testid="neon-done"
        >
          <RubyText text={NEON.ui.tsugi} /> <BtnIcon name="next" end />
        </button>
      ) : (
        <>
          <TalkInput
            voice={voice}
            heard={voice.heard}
            placeholder={I.place}
            onSend={send}
            testid="neon-ichipun"
            extra={
              turns.length > 0 &&
              !asked && (
                <button
                  type="button"
                  className="btn btn-sub ml-auto min-h-11 px-5"
                  onClick={end}
                  data-testid="neon-ichipun-end"
                >
                  <BtnIcon name="good" /> <RubyText text={I.end} />
                </button>
              )
            }
          />
        </>
      )}
    </Sheet>
  );
}
