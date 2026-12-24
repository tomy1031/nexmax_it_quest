import { useCallback, useEffect, useRef, useState } from "react";
import { kokaiSystem, UCHIAWASE_VOICE } from "@/lib/ai/uchiawase-live";
import { logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import {
  DEFAULT_VALUES,
  saitestRows,
  specErrors,
  useTestRun,
  type FormValues,
} from "@/lib/test-koumoku";
import {
  asksKokai,
  judgeKekkaSay,
  kangaeById,
  KOKAI,
  kyuninOk,
  PEOPLE_ROW,
  type Serifu,
} from "@/lib/yoyaku";
import { kataSaved, myYoyaku, saveYoyaku, useZoom, yoyakuVar } from "@/lib/yoyaku-store";
import { GlossText } from "@/ui/GlossText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { ReserveForm } from "@/ui/hud/TestPanel";
import { HINT_ROW } from "@/ui/miseru/hint-row";
import { TalkInput } from "@/ui/miseru/TalkInput";
import { useVoice } from "@/ui/miseru/use-voice";
import { RubyText } from "@/ui/RubyText";
import { useScene } from "@/ui/yoyaku/scene";
import { NextButton, ZoomDock } from "@/ui/yoyaku/ZoomDock";

const M = KOKAI.yoyaku.miseru;
type Mono = (typeof M.miseruMono)[number]["id"];
type Step = "menu" | "yoyaku" | "kyunin" | "kekka" | "ok" | "owari";
type Kind = "speak" | "write";

/** 打ち合わせで 聞いた 時だけ 出る 言葉。 */
const byVar = (x: { var: string; kiita: readonly Serifu[]; kikanai: readonly unknown[] }) =>
  yoyakuVar(x.var) ? x.kiita : (x.kikanai as readonly Serifu[]);

/**
 * でき上がった ページを、山本社長と 小川店長に 見せる（7月 30日の Zoom。docs/design/28_予約のページ.md §8）。
 * 見せる 順番は 自由。公開の OKは、ほかの 2つを 見せて、はっきり 聞いた 時に もらえる。○✕は 出さない。
 */
export function Miseru({ onDone }: { onDone: () => void }) {
  const scene = useScene();
  const { play } = scene;
  const [step, setStep] = useState<Step>("menu");
  const [done, setDone] = useState<Mono[]>([]);
  const [misses, setMisses] = useState(0);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    void play(M.hajime);
  }, [play]);

  const go = (next: Step) => {
    // 小川店長の スマホは、9人の 話の 間だけ 出す
    if (next !== "kyunin") useZoom.setState({ sumaho: null });
    setMisses(0);
    setNote(null);
    setStep(next);
  };
  const finish = (id: Mono) => {
    setDone((d) => (d.includes(id) ? d : [...d, id]));
    go("menu");
  };

  /** 予約が 1つ 入った → 店の 画面・メモの 形・9人の お客さま。 */
  const reserved = async () => {
    const k = M.yoyaku.kyunin;
    const kiita = myYoyaku().kyunin;
    playSfx("ok");
    if (
      !(await play([
        ...M.yoyaku.kita,
        ...byVar(M.yoyaku.gamen),
        ...(kangaeById(kataSaved()).zoom ?? []),
        ...k.hajime,
      ]))
    )
      return;
    const x = kiita ? k.kiita : k.kikanai;
    useZoom.setState({ sumaho: x.page.join(" ") });
    if (!(await play(x.lines))) return;
    if (kiita) finish("yoyaku");
    else go("kyunin");
  };

  const speak = (text: string, kind: Kind) => {
    if (!text || scene.playing) return;
    const log = (id: string, label: string) =>
      logInput({ kind, itemId: `kokai:${id}`, label, answer: text });
    if (step === "kyunin") {
      const k = M.yoyaku.kyunin.kikanai;
      const ok = kyuninOk(text);
      log(`kyunin:${ok ? "ok" : "fix"}`, k.tasu.lead);
      if (!ok) {
        setMisses((n) => n + 1);
        setNote(k.tasu.fix);
        return;
      }
      setNote(null);
      const word = text.slice(0, k.tasu.max);
      saveYoyaku({ kotoba: word });
      useZoom.setState({ sumaho: word });
      void play(k.ato, text).then((x) => x && finish("yoyaku"));
      return;
    }
    if (step === "kekka") {
      const r = judgeKekkaSay(text);
      log(`kekka:${r}`, M.kekka.lead);
      if (r === "ok") return void play(M.kekka.ok, text).then((x) => x && finish("kekka"));
      setMisses((n) => n + 1);
      // 「合格です」だけの 時も、ほかの 言葉の 時も、まちがいの ことを 聞かれる
      return void play(M.kekka.oksugi.lines, text);
    }
    if (step === "ok") {
      const r = asksKokai(text);
      const ready = done.includes("yoyaku") && done.includes("kekka");
      log(`ok:${r ? (ready ? "ok" : "mada") : "bonyari"}`, M.ok.lead);
      if (!r) {
        setMisses((n) => n + 1);
        return void play(M.ok.bonyari, text);
      }
      if (!ready) return void play(M.ok.mada, text).then((x) => x && go("menu"));
      return void play([...byVar(M.ok.itsu), ...M.ok.ok], text).then((x) => {
        if (!x) return;
        setDone((d) => [...d, "ok"]);
        go("owari");
      });
    }
  };
  const now = useRef(speak);
  now.current = speak;
  const voice = useVoice({
    system: kokaiSystem,
    voice: UCHIAWASE_VOICE,
    onTurn: useCallback(
      (heard: string, said: string) => {
        scene.said.current = said;
        now.current(heard, "speak");
      },
      [scene.said],
    ),
  });
  scene.voice.current = voice;

  const talk = step === "kyunin" || step === "kekka" || step === "ok" ? step : null;
  const tasu = M.yoyaku.kyunin.kikanai.tasu;
  const lead =
    step === "menu"
      ? M.lead
      : step === "yoyaku"
        ? M.yoyaku.lead
        : talk === "kyunin"
          ? tasu.lead
          : talk
            ? M[talk].lead
            : null;
  const model = talk === "kyunin" ? tasu.rei[0]! : talk ? M[talk].model : "";
  return (
    <ZoomDock mode={`miseru-${step}`} testid="kokai" scene={scene} gloss={lead ? [lead] : []}>
      {lead && (
        <p
          className="rounded-2xl bg-[#e3f4ea] px-3 pt-2 pb-1.5 text-lg leading-[1.9] font-extrabold"
          data-testid="kokai-lead"
          data-step={step}
        >
          <GlossText text={lead} />
        </p>
      )}
      {step === "menu" && (
        <div className="flex flex-col gap-2">
          {M.miseruMono.map((x) => {
            const ok = done.includes(x.id);
            return (
              <button
                key={x.id}
                type="button"
                disabled={scene.playing || ok}
                onClick={() => go(x.id as Step)}
                className={`flex min-h-14 items-center gap-3 rounded-2xl border-2 px-3 pt-3 pb-1.5 text-left text-lg leading-tight font-extrabold ${ok ? "border-[#9fd8b8] bg-[#e6f6ec]" : "border-[#c9a35a] bg-white hover:bg-[#fff6d8] disabled:opacity-60"}`}
                data-testid={`kokai-mono-${x.id}`}
                data-done={ok}
              >
                <span className="text-2xl" aria-hidden>
                  {ok ? "✅" : x.icon}
                </span>
                <span>
                  <RubyText text={x.label} />
                </span>
              </button>
            );
          })}
        </div>
      )}
      {step === "yoyaku" && <Yoyaku busy={scene.playing} onOk={() => void reserved()} />}
      {step === "kyunin" && <Sumaho />}
      {step === "kekka" && <Hyo />}
      {talk && (
        <>
          <TalkInput
            voice={voice}
            placeholder={talk === "kyunin" ? tasu.place : t("yoyaku.placeSay")}
            busy={scene.playing}
            onSend={(text) => speak(text, "write")}
            kata={misses > 0 ? M.kata[talk] : undefined}
            testid="kokai-say"
          />
          {note && (
            <p
              className="rounded-2xl bg-[#fff6df] px-3 pt-2 pb-1.5 text-lg leading-[1.9] font-bold"
              data-testid="kokai-fix"
            >
              <GlossText text={note} />
            </p>
          )}
          {misses >= 3 && (
            <p
              className="cream-box rounded-2xl px-3 pt-2 pb-1.5 text-lg leading-[1.9] font-bold"
              data-testid="kokai-model"
            >
              <RubyText text={t("yoyaku.model")} />
              {": "}
              <GlossText text={model} />
            </p>
          )}
          <HintLadder className={HINT_ROW} key={talk} ladder={M.ladders[talk]} />
        </>
      )}
      {step === "owari" && (
        <NextButton
          onClick={() => {
            voice.stop();
            onDone();
          }}
          testid="kokai-next"
        />
      )}
    </ZoomDock>
  );
}

/** 自分で 予約を 1つ 入れる（作り物の フォーム）。 */
function Yoyaku({ busy, onOk }: { busy: boolean; onOk: () => void }) {
  const [values, setValues] = useState<FormValues>(DEFAULT_VALUES);
  const [errors, setErrors] = useState<ReturnType<typeof specErrors> | null>(null);
  return (
    <ReserveForm
      header
      values={values}
      max={Number(PEOPLE_ROW.limit.answer)}
      disabled={busy || errors?.length === 0}
      onChange={(id, v) => {
        setErrors(null);
        setValues((s) => ({ ...s, [id]: v }));
      }}
      onSubmit={() => {
        const e = specErrors(values);
        setErrors(e);
        logInput({
          kind: "write",
          itemId: `kokai:yoyaku:${e.length ? e.join("-") : "ok"}`,
          label: M.yoyaku.lead,
          answer: `${values.people} / ${values.memo}`,
        });
        if (e.length === 0) onOk();
        else playSfx("ng");
      }}
      result={errors ? { outcome: errors.length ? "error" : "ok", errors } : null}
    />
  );
}

/** 小川店長の スマホに 今 出て いる 言葉（会議室の スクリーンと 同じ）。 */
function Sumaho() {
  const text = useZoom((s) => s.sumaho);
  if (!text) return null;
  return (
    <p
      className="rounded-2xl border-[5px] border-[#2b2b2b] bg-white px-3 pt-2 pb-1.5 text-lg leading-[1.9] font-bold"
      data-hint-target="zoom-page"
      data-testid="kokai-sumaho"
    >
      📱 <RubyText text={text} />
    </p>
  );
}

/** テストの 表（7つの 行。直した 2つに しるしが ある）。 */
function Hyo() {
  const rows = saitestRows(useTestRun((s) => s.own));
  return (
    <ul
      className="flex flex-col rounded-2xl border-2 border-[#9db4cc] bg-white px-2 py-1"
      data-hint-target="zoom-hyo"
      data-testid="kokai-hyo"
    >
      {rows.map((r) => (
        <li
          key={r.no}
          className="flex items-center gap-2 border-t border-[#dfe7ef] pt-1.5 pb-0.5 text-base leading-[1.8] font-bold first:border-0"
        >
          <span className="w-5 font-extrabold">{r.no}</span>
          <span className="min-w-0 flex-1">
            <RubyText text={r.input} />
          </span>
          {!r.beforePass && (
            <span className="shrink-0 rounded-full bg-[#8f6626] px-2 pt-1.5 pb-0.5 text-sm leading-tight font-extrabold text-white [&_rt]:text-white">
              🔧 <RubyText text={t("yoyaku.naoshita")} />
            </span>
          )}
          <span className="shrink-0" aria-hidden>
            🟢
          </span>
        </li>
      ))}
    </ul>
  );
}
