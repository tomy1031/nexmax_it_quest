import { useEffect, useMemo, useRef, useState } from "react";
import { LISTENINGS } from "@/lib/listening/content";
import { startLine } from "@/lib/listening/lines";
import { useLineSaves } from "@/lib/listening/lines-store";
import { createLineVoice, type LineVoice } from "@/lib/listening/voice";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { ClozeLine } from "@/ui/hud/ListeningPanel";
import { RubyText } from "@/ui/RubyText";

const NONE: ReadonlySet<number> = new Set();

/**
 * 自分の 聞いた メモ（1文ずつ 聞く 練習で 書けた 所だけ 見える。docs/design/19_案件の構成.md §19・§20）。
 * 聞いて 分かった ことが 次の 作業の 資料に なる。書けなかった 所は 箱の まま で、▶で その 文を もう 一度 聞ける。
 */
export function KikiMemo({ id }: { id: string }) {
  const file = LISTENINGS[id];
  const inputs = useLineSaves((s) => s.inputs);
  const revealed = useMemo(
    () =>
      file
        ? file.script.map((_, i) => startLine(file, i, inputs[`${id}#${i}`] ?? []).revealed)
        : [],
    [file, id, inputs],
  );
  const voice = useRef<LineVoice | null>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    if (!file) return;
    const v = createLineVoice({
      lines: file.script,
      voices: Object.fromEntries(file.participants.map((p) => [p.id, p.voice])),
      apiKey: useSettings.getState().geminiKey,
    });
    voice.current = v;
    return () => {
      v.dispose();
      voice.current = null;
    };
  }, [file]);
  if (!file) return null;

  const play = async (i: number) => {
    const v = voice.current;
    if (!v) return;
    v.stop();
    setErr(false);
    setPlaying(i);
    try {
      await v.play(i, 0.85);
    } catch {
      // キーが 無い・つながらない 時は、ブラウザの 声で 1回 鳴らす
      if (v.hasBrowserVoice()) {
        v.useBrowserVoice(true);
        await v.play(i, 0.85).catch(() => setErr(true));
      } else setErr(true);
    }
    setPlaying((p) => (p === i ? null : p));
  };

  return (
    <div
      className="rounded-2xl border-2 border-[#c9d6e3] bg-[#f7fafd] p-3"
      data-testid="marine-kiki"
      data-hint-target="marine-view"
    >
      <p className="border-b-2 border-[#1d3a5f] pb-1 text-xl font-black">
        <span aria-hidden>👂</span> <RubyText text={t("marine.kikiMemo")} />
      </p>
      <p className="text-cocoa text-sm leading-[2] font-bold">
        <RubyText text={t(err ? "marine.kikiErr" : "marine.kikiHelp")} />
      </p>
      <ol className="flex flex-col gap-1">
        {file.script.map((l, i) => (
          <li key={i} className="flex items-start gap-2 rounded-xl bg-white px-2 py-0.5">
            <button
              type="button"
              className={`mt-1.5 grid h-8 w-12 shrink-0 place-items-center rounded-full text-sm font-extrabold text-white ${playing === i ? "bg-[#c2571a]" : "bg-[#1d3a5f]"}`}
              onClick={() => void play(i)}
              aria-label={`${t("lines.play")} ${i + 1}`}
              data-testid={`marine-kiki-play-${i}`}
            >
              {i + 1} ▶
            </button>
            <span
              className="text-lg leading-[2.1] font-bold [overflow-wrap:anywhere] break-keep"
              data-testid={`marine-kiki-line-${i}`}
              data-revealed={revealed[i]?.size ?? 0}
            >
              <ClozeLine text={l.text} start={0} revealed={revealed[i] ?? NONE} glow={NONE} />
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
