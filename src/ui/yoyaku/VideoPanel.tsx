import { useEffect, useRef, useState } from "react";
import { logInput } from "@/lib/answers";
import { t, type UiKey } from "@/lib/t";
import { longEnough, tsugiReply, VIDEO, videoById } from "@/lib/yoyaku";
import { kataSaved, saveYoyaku, yoyakuVar } from "@/lib/yoyaku-store";
import { usePlay } from "@/stages/play-store";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { HINT_ROW } from "@/ui/miseru/hint-row";
import { readMs, wait } from "@/ui/miseru/pace";
import { TalkInput } from "@/ui/miseru/TalkInput";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";
import { ShopVideo, ZoomFaceVideo } from "@/ui/yoyaku/ShopVideo";
import { Lead, Next, Work } from "@/ui/yoyaku/Work";

/**
 * お店からの ビデオ（8月 6日。docs/design/28_予約のページ.md §9）。
 * mode: aoba-mise = 小川店長の ビデオ ／ naze =「作る 理由」を 書く ／ aoba-tsugi = 山本社長の 次の 仕事。○✕は 無い。
 */
export function VideoPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  if (mode === "naze") return <Naze onDone={onDone} />;
  if (mode === "aoba-tsugi") return <Tsugi onDone={onDone} />;
  return <Mise onDone={onDone} />;
}

interface Cut {
  id: string;
  lines: readonly string[];
}
/** 打ち合わせで 聞いた ことに 合わせて、出す 場面（言葉の 無い 場面は 出さない）。 */
const cutsOf = (id: string): Cut[] =>
  videoById(id)
    .scenes.map((s) => ({
      id: s.id,
      lines: s.lines ?? (yoyakuVar(s.var!) ? s.kiita! : s.kikanai!),
    }))
    .filter((c) => c.lines.length > 0);

/** 言葉を 1つずつ 進める。おわりまで 行ったら end。 */
function usePlayer(cuts: readonly Cut[]) {
  const all = cuts.flatMap((c) => c.lines.map((text) => ({ cut: c.id, text })));
  const [at, setAt] = useState(0);
  const [end, setEnd] = useState(false);
  const text = all[at]!.text;
  const count = all.length;
  useEffect(() => {
    if (end) return;
    let alive = true;
    // ビデオは 早送り できないので、ゆっくり（読む 時間の 1.5倍）
    void wait(1200 + readMs(text) * 1.5).then(() => {
      if (!alive) return;
      if (at + 1 < count) setAt(at + 1);
      else setEnd(true);
    });
    return () => {
      alive = false;
    };
  }, [at, count, end, text]);
  const replay = () => {
    setAt(0);
    setEnd(false);
  };
  return { now: all[at]!, end, replay, at, count, all };
}

function Mise({ onDone }: { onDone: () => void }) {
  const v = videoById("aoba-mise");
  const [cuts] = useState(() => cutsOf(v.id));
  const p = usePlayer(cuts);
  return (
    <Work testid="video" mode="aoba-mise">
      <Lead icon="🎬" text={v.title} testid="video-title" />
      <div
        className="tall:max-sm:aspect-square tall:max-sm:h-auto low:h-[calc(var(--panel-h)-5rem)] relative mx-auto h-[min(56vh,30rem)] w-full max-w-3xl overflow-hidden rounded-2xl bg-[#1d1712]"
        data-testid="video-e"
        data-cut={p.now.cut}
        data-end={p.end}
      >
        <ShopVideo scene={p.now.cut} talking={!p.end && ["s1", "s4"].includes(p.now.cut)} />
        <div
          className="absolute inset-x-0 bottom-0 bg-[#15110d]/85 px-4 pt-3 pb-2 text-white [&_rt]:text-white"
          data-hint-target="video-moji"
          data-testid="video-moji"
          role="status"
        >
          <p className="text-sm font-bold">
            <RubyText text={t(`speaker.${v.who}` as UiKey)} />
          </p>
          <p className="text-xl leading-[1.9] font-extrabold">
            <GlossText text={p.now.text} />
          </p>
        </div>
        <div className="absolute inset-x-0 bottom-0 h-1.5 bg-white/30" aria-hidden>
          <div
            className="h-full bg-[#e0503a] transition-[width]"
            style={{ width: `${((p.at + (p.end ? 1 : 0)) / p.count) * 100}%` }}
          />
        </div>
      </div>
      {p.end && (
        <>
          <Moji who={v.who} lines={p.all.map((l) => l.text)} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              className="btn btn-sub"
              onClick={p.replay}
              data-testid="video-replay"
            >
              <BtnIcon name="again" /> <RubyText text={v.replay!} />
            </button>
            <Next onClick={onDone} testid="video-next" />
          </div>
        </>
      )}
    </Work>
  );
}

/** ビデオの 言葉（おわってから 読み直す）。 */
function Moji({ who, lines }: { who: string; lines: readonly string[] }) {
  return (
    <div
      className="cream-box flex items-start gap-2 rounded-2xl px-3 pt-2 pb-1.5"
      data-hint-target="video-moji"
      data-testid="video-lines"
    >
      <div className="min-w-0 flex-1 text-lg leading-[1.9] font-bold">
        {lines.map((l) => (
          <p key={l}>
            <GlossText text={l} />
          </p>
        ))}
      </div>
      <SpeakButton text={lines.join(" ")} who={who} variant="icon" />
    </div>
  );
}

/** 打ち合わせで「どうして」を 聞かなかった 学生が、設計書の「作る 理由」を 書く。 */
function Naze({ onDone }: { onDone: () => void }) {
  const N = VIDEO.naze;
  const [saved, setSaved] = useState("");
  const [short, setShort] = useState(false);
  const [rei, setRei] = useState(false);
  const send = (text: string) => {
    logInput({ kind: "write", itemId: "video:naze", label: N.lead, answer: text });
    if (!longEnough(text) && !short) return setShort(true);
    const riyu = text.slice(0, N.max);
    saveYoyaku({ naze: riyu });
    setShort(false);
    setSaved(riyu);
  };
  return (
    <Work testid="video" mode="naze">
      <Lead icon="📐" text={N.lead} testid="video-title" />
      <Moji who="ogawa" lines={cutsOf("aoba-mise").flatMap((c) => c.lines)} />
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-[#9db4cc] bg-white px-3 pt-2.5 pb-1.5 text-lg font-extrabold">
        <RubyText text={N.place} />
        <span
          className={`min-w-0 flex-1 rounded-lg px-2 pt-2 pb-0.5 ${saved ? "bg-[#e6f6ec]" : "border-2 border-dashed border-[#c47a14] bg-[#fff6df]"}`}
          data-testid="video-riyu"
        >
          <RubyText text={saved || N.frame} />
        </span>
      </div>
      {saved ? (
        <Next onClick={onDone} testid="video-next" />
      ) : (
        <>
          <TalkInput placeholder={N.place} onSend={send} kata={[N.frame]} testid="video-say" />
          {short && (
            <p className="text-lg leading-[1.9] font-bold" role="status" data-testid="video-short">
              <GlossText text={N.mijikai} />
            </p>
          )}
          <Rei open={rei} onToggle={() => setRei((x) => !x)} lines={N.rei} />
          <HintLadder className={HINT_ROW} ladder={N.ladder} />
        </>
      )}
    </Work>
  );
}

function Rei({
  open,
  onToggle,
  lines,
}: {
  open: boolean;
  onToggle: () => void;
  lines: readonly string[];
}) {
  return (
    <>
      <button
        type="button"
        className="btn btn-sub self-start"
        aria-expanded={open}
        onClick={onToggle}
        data-testid="video-rei"
      >
        <BtnIcon name="eyes" />
        <RubyText text={t("yoyaku.model")} />
      </button>
      {open && (
        <div className="cream-box rounded-2xl px-3 pt-2 pb-1.5 text-lg leading-[1.9] font-bold">
          {lines.map((l) => (
            <p key={l}>
              <GlossText text={l} />
            </p>
          ))}
        </div>
      )}
    </>
  );
}

/** 山本社長の「次は、何を 足したら いいですか。」に、自分の 考えを 言う。 */
function Tsugi({ onDone }: { onDone: () => void }) {
  const v = videoById("aoba-tsugi");
  const k = v.kotae!;
  const [cuts] = useState(() => cutsOf(v.id));
  const p = usePlayer(cuts);
  const [reply, setReply] = useState<readonly string[] | null>(null);
  const [done, setDone] = useState(false);
  const [rei, setRei] = useState(false);
  const short = useRef(false);
  const send = (text: string) => {
    logInput({ kind: "write", itemId: "video:tsugi", label: p.all.at(-1)!.text, answer: text });
    if (!longEnough(text, 3) && !short.current) {
      short.current = true;
      return setReply(k.mijikai);
    }
    setReply(tsugiReply(text, kataSaved()));
    // 自分の 考えを、いつもの メモに 残す
    const { id, title } = k.memo;
    usePlay.setState((s) => ({
      memos: [
        ...s.memos.filter((m) => m.id !== id),
        { id, title, text: k.memo.text.replace("%kotae%", text) },
      ],
    }));
    setDone(true);
  };
  const lines = reply ?? p.all.slice(0, p.at + 1).map((l) => l.text);
  return (
    <Work testid="video" mode="aoba-tsugi">
      <Lead icon="🖥️" text={v.title} testid="video-title" />
      <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-stretch">
        <div className="h-52 w-full max-w-sm shrink-0 overflow-hidden rounded-2xl border-4 border-[#3ddc84] sm:h-64 sm:w-80">
          <ZoomFaceVideo who={v.who} talking={!p.end} />
        </div>
        <div
          className="cream-box flex w-full flex-1 flex-col gap-1 rounded-2xl px-4 py-3"
          role="status"
          data-testid="video-talk"
          data-end={p.end}
        >
          <div className="flex items-center justify-between">
            <span className="text-base font-extrabold text-[#2f6b4f]">
              <RubyText text={t(`speaker.${v.who}` as UiKey)} />
            </span>
            {p.end && <SpeakButton text={lines.join(" ")} who={v.who} variant="icon" />}
          </div>
          {lines.map((l) => (
            <p key={l} className="text-xl leading-[1.95] font-extrabold">
              <GlossText text={l} />
            </p>
          ))}
        </div>
      </div>
      {p.end && !done && (
        <>
          <TalkInput placeholder={k.place} onSend={send} kata={k.kata} testid="video-say" />
          <Rei open={rei} onToggle={() => setRei((x) => !x)} lines={k.iikata} />
        </>
      )}
      {done && <Next onClick={onDone} testid="video-next" />}
      <GlossChips texts={lines} />
    </Work>
  );
}
