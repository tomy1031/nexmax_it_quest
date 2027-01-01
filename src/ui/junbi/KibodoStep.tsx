import { useEffect, useRef, useState } from "react";
import { JUNBI } from "@/lib/junbi/data";
import { useJunbi } from "@/lib/junbi/store";
import { playSfx } from "@/lib/audio";
import { logAnswer } from "@/lib/answers";
import { t, type UiKey } from "@/lib/t";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { Guide, PcFrame } from "@/ui/junbi/parts";

type Device = "win" | "mac" | "ipad";
const DEVICES: readonly { id: Device; label: UiKey }[] = [
  { id: "win", label: "junbi.win" },
  { id: "mac", label: "junbi.mac" },
  { id: "ipad", label: "junbi.ipad" },
];

/** いま 使って いる 機械（iPad は Mac と 名乗るので、指で さわれるかも 見る）。 */
function deviceNow(): Device {
  const ua = navigator.userAgent;
  if (/iPad|iPhone|Android/.test(ua)) return "ipad";
  if (/Mac/.test(ua)) return navigator.maxTouchPoints > 1 ? "ipad" : "mac";
  return "win";
}

/**
 * 日本語の 入力を 入れる（§3）。「あ」が 打てると、会社の パソコンの 画面が つく。
 * ここだけは 本物の 入力欄（OS の 日本語入力を 確かめる ため）。「a」が 出たら、機械ごとの 手順を 見せる。
 * できない パソコンでも 止めない（「このまま つづける」。そのあとは アプリが ひらがなに する）。
 */
export function KibodoStep({ onDone }: { onDone: () => void }) {
  const [card, setCard] = useState(true);
  const [value, setValue] = useState("");
  const [latin, setLatin] = useState(false);
  const [ok, setOk] = useState(false);
  const [late, setLate] = useState(false);
  const [device, setDevice] = useState<Device>(deviceNow);
  const box = useRef<HTMLInputElement>(null);
  const setIme = useJunbi((s) => s.setIme);

  useEffect(() => {
    if (card) return;
    box.current?.focus();
    const id = window.setTimeout(() => setLate(true), 8000);
    return () => window.clearTimeout(id);
  }, [card]);

  const finish = (ime: boolean) => {
    setIme(ime);
    logAnswer({
      kind: "task",
      itemId: "free:junbi:kibodo",
      label: t("junbi.kibodoLog"),
      answer: t(ime ? "junbi.kibodoLogOk" : "junbi.kibodoLogNo"),
      result: ime ? "ok" : "part",
    });
  };

  const change = (v: string) => {
    setValue(v);
    if (/[あア]/.test(v)) {
      setOk(true);
      setLatin(false);
      playSfx("ok");
      finish(true);
      return;
    }
    // 全角の ａ も「日本語に なって いない」。ほかの 字は 消して もう一度
    if (/[a-zａ-ｚA-Z]$/.test(v)) setLatin(true);
  };

  if (card)
    return (
      <div
        className="pop text-ink flex w-full max-w-xl rotate-[-1deg] flex-col gap-3 rounded-[0.6rem] bg-[#fffdf3] px-7 pt-6 pb-5 shadow-[var(--lift)]"
        data-testid="junbi-card"
      >
        <p className="text-cocoa text-sm font-extrabold">
          <RubyText text={t("junbi.cardTo")} />
        </p>
        <p className="text-xl leading-[2.1] font-bold">
          <GlossText text={JUNBI.card} />
        </p>
        <p className="text-right text-lg font-black">
          <RubyText text={t("speaker.hendy")} />
        </p>
        <button
          type="button"
          className="btn btn-primary self-center px-8"
          onClick={() => setCard(false)}
          data-testid="junbi-card-next"
        >
          <RubyText text={t("junbi.openPc")} />
        </button>
      </div>
    );

  return (
    <PcFrame title="junbi.kibodoTitle" testid="junbi-kibodo" memo={false}>
      <div
        className={`flex w-full items-center gap-3 rounded-[1.2rem] px-4 ${!ok && (latin || late) ? "flex-row flex-wrap justify-center gap-x-6 py-3" : "flex-col py-6"} transition-colors duration-500 ${ok ? "bg-[linear-gradient(135deg,#d3f6e9,#d6effb)]" : "bg-[#23303a]"}`}
        data-testid="junbi-screen"
        data-on={ok}
      >
        <p className={`text-2xl leading-relaxed font-black ${ok ? "text-ink" : "text-white"}`}>
          <RubyText text={t(ok ? "junbi.screenOn" : "junbi.typeA")} />
        </p>
        <input
          ref={box}
          className="input text-ink max-w-60 bg-white text-center !text-4xl font-black"
          value={value}
          onChange={(e) => change(e.target.value)}
          onFocus={() => !ok && setValue("")}
          readOnly={ok}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          lang="ja"
          aria-label={t("junbi.typeA")}
          data-testid="junbi-a"
        />
        {!ok && !latin && !late && (
          <p className="text-sm font-bold text-white">
            <RubyText text={t("junbi.typeAHow")} />
          </p>
        )}
      </div>
      {ok ? (
        <button
          type="button"
          className="btn btn-primary px-8"
          onClick={onDone}
          data-testid="junbi-next"
        >
          <RubyText text={t("junbi.next")} />
        </button>
      ) : (
        (latin || late) && (
          <>
            <Guide text={t(latin ? "junbi.latin" : "junbi.latinLate")} />
            <div className="flex flex-wrap justify-center gap-2">
              {DEVICES.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  className="btn btn-sub min-h-11 px-4"
                  aria-pressed={device === d.id}
                  onClick={() => setDevice(d.id)}
                  data-testid={`junbi-device-${d.id}`}
                >
                  {t(d.label)}
                </button>
              ))}
              <button
                type="button"
                className="btn btn-sub min-h-11 px-4 text-sm sm:ml-6"
                onClick={() => {
                  finish(false);
                  onDone();
                }}
                data-testid="junbi-without"
              >
                <RubyText text={t("junbi.without")} />
              </button>
            </div>
            <ol className="grid w-full max-w-3xl gap-1.5" data-testid="junbi-steps">
              {JUNBI.steps[device].map((s, i) => (
                <li
                  key={s}
                  className="flex items-start gap-3 rounded-[1rem] bg-white px-4 pt-1.5 pb-1 shadow-[var(--lift-s)]"
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#11767a] text-base font-black text-white">
                    {i + 1}
                  </span>
                  <span className="min-w-0 pt-0.5 text-base leading-[1.8] font-bold">
                    <GlossText text={s} />
                  </span>
                </li>
              ))}
            </ol>
          </>
        )
      )}
    </PcFrame>
  );
}
