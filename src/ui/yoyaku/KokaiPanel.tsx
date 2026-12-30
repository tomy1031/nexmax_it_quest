import { useCallback, useEffect, useRef, useState } from "react";
import { BASE_URL } from "@/lib/env";
import { logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { MISERU } from "@/lib/miseru";
import { myWallPage, useMiseru } from "@/lib/miseru-store";
import { fill, t } from "@/lib/t";
import { channelReply, KOKAI, type Serifu } from "@/lib/yoyaku";
import { BtnIcon } from "@/ui/BtnIcon";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { HINT_ROW } from "@/ui/miseru/hint-row";
import { wait } from "@/ui/miseru/pace";
import { TalkInput } from "@/ui/miseru/TalkInput";
import { RubyText } from "@/ui/RubyText";
import { Hitokoto } from "@/ui/yoyaku/GeninFrame";
import { Miseru } from "@/ui/yoyaku/KokaiMiseru";
import { BrowserFrame, PhoneFrame, SaiyoPc, SaiyoSp } from "@/ui/yoyaku/SaiyoPage";
import { ChatMsg, Lead, Next, Verdict, Work } from "@/ui/yoyaku/Work";

const { saiyo: SAIYO, yoyaku: YOYAKU } = KOKAI;

/**
 * ページを 公開する（docs/design/28_予約のページ.md §2・§8）。
 * mode: saiyo:miru = 採用ページを 2つの 幅で 見る ／ saiyo:kokai = 採用ページの 公開 ／
 * yoyaku:miseru = 予約の ページを 2人に 見せる（Zoom） ／ yoyaku:kokai = 予約の ページの 公開。
 */
export function KokaiPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  if (mode === "yoyaku:miseru") return <Miseru onDone={onDone} />;
  if (mode === "yoyaku:kokai") return <YoyakuKokai onDone={onDone} />;
  if (mode === "saiyo:kokai") return <SaiyoKokai onDone={onDone} />;
  return <SaiyoMiru onDone={onDone} />;
}

/** 自分が 作った 採用ページ（この 端末に 無ければ、奥田さんの ページ）。 */
function useSaiyoPage() {
  const save = useMiseru();
  return myWallPage(save) ?? MISERU.okuda.page;
}

// ── 6月 30日: 2つの 幅で 見る ──

function SaiyoMiru({ onDone }: { onDone: () => void }) {
  const M = SAIYO.miru;
  const page = useSaiyoPage();
  const [device, setDevice] = useState<"pc" | "sp">("pc");
  const [seen, setSeen] = useState<string[]>(["pc"]);
  const [obo, setObo] = useState(false);
  const [reply, setReply] = useState<readonly string[] | null>(null);
  const see = (id: string) => setSeen((s) => (s.includes(id) ? s : [...s, id]));
  const done = reply !== null && M.steps.every((s) => seen.includes(s.id));
  const channel = page.send[0]?.text;
  const ask: Serifu = {
    who: M.kiku.who as Serifu["who"],
    lines: [...(channel ? M.kiku.omoidasu.map((l) => fill(l, { channel })) : []), ...M.kiku.lines],
  };
  const press = () => {
    playSfx("click");
    see("obo");
    setObo(true);
  };
  return (
    <Work testid="kokai" mode="saiyo:miru">
      <Lead icon="👀" text={M.lead} testid="kokai-lead" />
      <div className="seg" data-hint-target="kokai-haba">
        {(["pc", "sp"] as const).map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={device === d}
            onClick={() => {
              playSfx("click");
              setDevice(d);
              see(d);
            }}
            className="min-h-11! px-5!"
            data-testid={`kokai-haba-${d}`}
          >
            {d === "pc" ? "💻" : "📱"} <RubyText text={t(`yoyaku.${d}Haba`)} />
          </button>
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-5 text-base leading-[1.9] font-bold">
        {M.steps.map((s) => (
          <li key={s.id} data-testid={`kokai-step-${s.id}`} data-done={seen.includes(s.id)}>
            {seen.includes(s.id) ? "✅" : "⬜"} <RubyText text={s.text} />
          </li>
        ))}
      </ul>
      <div className="relative">
        {device === "pc" ? (
          <BrowserFrame url={SAIYO.url}>
            <SaiyoPc page={page} onObo={press} />
          </BrowserFrame>
        ) : (
          <PhoneFrame testid="kokai-phone">
            <SaiyoSp page={page} onObo={press} />
          </PhoneFrame>
        )}
        {obo && (
          <div
            role="dialog"
            className="cream-box absolute top-1/3 left-1/2 flex w-[min(90%,22rem)] -translate-x-1/2 flex-col items-center gap-2 rounded-2xl border-2 border-[#2f6b45] p-4 shadow-2xl"
            data-testid="kokai-obo-done"
          >
            <p className="text-lg leading-[1.9] font-extrabold">
              📝 <RubyText text={M.obo.done} />
            </p>
            <button
              type="button"
              className="btn btn-coral"
              onClick={() => setObo(false)}
              data-testid="kokai-obo-close"
            >
              <BtnIcon name="close" /> <RubyText text={M.obo.close} />
            </button>
          </div>
        )}
      </div>
      <Hitokoto
        say={reply ? { who: ask.who, lines: [...reply] } : ask}
        testid={reply ? "kokai-reply" : "kokai-kiku"}
      />
      {!reply && (
        <TalkInput
          placeholder={t("yoyaku.placeKotae")}
          testid="kokai-say"
          onSend={(text) => {
            logInput({
              kind: "write",
              itemId: "kokai:saiyo:kiku",
              label: M.kiku.lines.join(" "),
              answer: text,
            });
            setReply(channelReply(text));
          }}
        />
      )}
      {done ? (
        <>
          {M.ato.map((s, i) => (
            <Hitokoto key={i} say={s} testid="kokai-ato" />
          ))}
          <Next onClick={onDone} testid="kokai-next" />
        </>
      ) : (
        <HintLadder className={HINT_ROW} ladder={M.ladder} />
      )}
      <GlossChips texts={[M.lead, ...M.steps.map((s) => s.text), ...ask.lines]} />
    </Work>
  );
}

// ── 公開の ボタン ──

/** 「公開する」→「公開して います…」→「公開しました。」 */
function useKokai(): { step: "mae" | "busy" | "done"; press: () => void } {
  const [step, setStep] = useState<"mae" | "busy" | "done">("mae");
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const press = () => {
    playSfx("click");
    setStep("busy");
    void wait(2200).then(() => {
      if (!alive.current) return;
      playSfx("ok");
      setStep("done");
    });
  };
  return { step, press };
}

function KokaiButton({
  url,
  kokai,
  data,
}: {
  url: string;
  kokai: ReturnType<typeof useKokai>;
  data: { button: string; busy: string; done: string };
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-[#9db4cc] bg-white px-4 py-3">
      <span className="min-w-0 flex-1 text-lg font-extrabold break-all">🌐 {url}</span>
      {kokai.step === "mae" ? (
        <button
          type="button"
          className="btn btn-primary text-lg"
          onClick={kokai.press}
          data-testid="kokai-press"
        >
          <BtnIcon name="rocket" /> <RubyText text={data.button} />
        </button>
      ) : kokai.step === "busy" ? (
        <span role="status" className="animate-pulse text-lg font-extrabold">
          <RubyText text={data.busy} />
        </span>
      ) : (
        <Verdict ok text={data.done} testid="kokai-done" />
      )}
    </div>
  );
}

// ── 6月 30日: 採用ページの 公開 ──

function SaiyoKokai({ onDone }: { onDone: () => void }) {
  const K = SAIYO.kokai;
  const page = useSaiyoPage();
  const kokai = useKokai();
  const [at, setAt] = useState(0);
  const e = K.e[at]!;
  return (
    <Work testid="kokai" mode="saiyo:kokai">
      {kokai.step !== "done" && K.chat.map((m, i) => <ChatMsg key={i} msg={m} last />)}
      <KokaiButton url={SAIYO.url} kokai={kokai} data={K} />
      {kokai.step === "done" && (
        <>
          <figure
            key={e.id}
            className="pop flex flex-col items-center gap-3 rounded-2xl bg-[#e9f2ec] p-3 sm:p-4"
            data-testid="kokai-e"
            data-e={e.id}
          >
            {e.counter ? (
              <Counter {...e.counter} />
            ) : e.kari?.startsWith("/img/") ? (
              <div className="flex w-full items-end justify-center gap-2">
                <img
                  src={`${BASE_URL}${e.kari.slice(1)}`}
                  alt=""
                  className="h-28 w-28 shrink-0 rounded-2xl object-cover sm:h-44 sm:w-44"
                />
                <div className="min-w-0 flex-1 sm:max-w-md">
                  <BrowserFrame url={SAIYO.url} height="max-h-none">
                    <SaiyoPc page={page} only={["top"]} />
                  </BrowserFrame>
                </div>
              </div>
            ) : (
              <PhoneFrame height="h-[38vh]">
                <SaiyoSp page={page} />
              </PhoneFrame>
            )}
            <figcaption className="text-xl leading-[1.9] font-extrabold">
              <GlossText text={e.caption} />
            </figcaption>
          </figure>
          <Next
            key={at}
            onClick={() => (at + 1 < K.e.length ? setAt(at + 1) : onDone())}
            testid="kokai-next"
          />
        </>
      )}
    </Work>
  );
}

/** 見た 人の 数（増えて いく）。 */
function Counter({ label, from, to, ms }: { label: string; from: number; to: number; ms: number }) {
  const [n, setN] = useState(from);
  useEffect(() => {
    const start = performance.now();
    let id = 0;
    const tick = (now: number) => {
      const k = Math.min(1, (now - start) / ms);
      setN(Math.round(from + (to - from) * k));
      if (k < 1) id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [from, to, ms]);
  return (
    <p className="flex items-baseline gap-4 py-6 font-extrabold" data-testid="kokai-counter">
      <span className="text-2xl">
        👀 <RubyText text={label} />
      </span>
      <span className="text-7xl text-[#1f7a4d] tabular-nums">{n}</span>
    </p>
  );
}

// ── 8月 2日: 予約の ページの 公開 ──

function YoyakuKokai({ onDone }: { onDone: () => void }) {
  const K = YOYAKU.kokai;
  const kokai = useKokai();
  const [at, setAt] = useState(1);
  const shown = K.nagare.slice(0, at);
  const next = useCallback(() => {
    if (at >= K.nagare.length) return onDone();
    playSfx("pi");
    setAt(at + 1);
  }, [K.nagare.length, at, onDone]);
  return (
    <Work testid="kokai" mode="yoyaku:kokai">
      <KokaiButton url={YOYAKU.url} kokai={kokai} data={K} />
      {kokai.step === "done" && (
        <>
          <div className="flex flex-col gap-2" data-testid="kokai-nagare" data-at={at}>
            {shown.map((m, i) =>
              m.kind === "kokai" ? (
                <p
                  key={i}
                  className="rounded-2xl bg-[#1f5a3a] px-3 pt-2.5 pb-1.5 text-lg leading-[1.8] font-extrabold text-white [&_rt]:text-white"
                >
                  🚀 {m.time} <RubyText text={m.text!} />
                </p>
              ) : (
                <ChatMsg
                  key={i}
                  msg={{ who: m.who!, lines: m.lines!, time: m.time }}
                  last={i === shown.length - 1}
                />
              ),
            )}
          </div>
          <Next key={at} onClick={next} testid="kokai-next" />
          <GlossChips texts={shown.flatMap((m) => m.lines ?? [])} />
        </>
      )}
    </Work>
  );
}
