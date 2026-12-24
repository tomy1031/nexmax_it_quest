/**
 * 本番の エラーの 原因を 自分で 見つける（台本の panel "incident" の mode「aoba-reserve:genin」。content/genin.json）。
 * 昨日 変えた 3つの 物を 消したり 出したり して、スマホの 幅で 予約の ボタンを 押す。押せるか どうかが、そのまま 答え。
 */
import { useState } from "react";
import type { Incident, IncidentDevice } from "@/content/schema";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { GENIN, geninState, KAETA_ON, pressKekka, type Kaeta, type KaetaState } from "@/lib/yoyaku";
import { GlossText } from "@/ui/GlossText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { RubyText } from "@/ui/RubyText";
import { GeninFrame, GeninNext } from "@/ui/yoyaku/GeninFrame";
import { ProdSite } from "@/ui/yoyaku/GeninSite";

export function GeninPanel({ incident, onDone }: { incident: Incident; onDone: () => void }) {
  const g = GENIN.genin;
  const [device, setDevice] = useState<IncidentDevice>("sp");
  const [state, setState] = useState<KaetaState>(KAETA_ON);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [done, setDone] = useState(false);
  /** 消して 押せた が、まだ 1つに 決まらない。 */
  const [mada, setMada] = useState(false);

  const press = () => {
    if (done) return;
    playSfx("click");
    const k = pressKekka(state, device);
    setResult({ ok: k.ok, text: k.text });
    // 原因が 分かるのは、スマホの 幅で 押せた ときだけ（PCは 前から 押せる）
    const found = k.ok && device === "sp" ? geninState(state) : null;
    setMada(found === "mada");
    if (found !== "done") return;
    playSfx("ok");
    logAnswer({
      kind: "task",
      itemId: "genin:coupon",
      label: g.lead,
      answer: g.done.text,
      result: "ok",
    });
    setDone(true);
  };
  const toggle = (id: Kaeta) => {
    playSfx("click");
    const next = { ...state, [id]: !state[id] };
    setState(next);
    setMada(false);
    // 予約の ページを 消すと、押す ボタンが 無い
    setResult(next.kokai ? null : { ok: false, text: pressKekka(next, device).text });
  };

  return (
    <GeninFrame
      testid="genin"
      app={t("incident.app")}
      step="incident.step.genin"
      lead={done ? g.done.text : g.lead}
      done={done}
    >
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-x-hidden overflow-y-auto p-2 md:grid md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:overflow-hidden">
        {/* 左: 本番の サイト */}
        <section className="flex h-[640px] shrink-0 flex-col overflow-hidden rounded-2xl border-2 border-[#cdbb97] bg-white md:h-auto md:min-h-0 md:shrink">
          <div className="flex flex-wrap items-center gap-2 bg-[#efe3c8] px-3 py-1">
            <span className="min-w-0 flex-1 basis-full truncate rounded-full bg-white px-3 py-0.5 text-sm font-bold text-[#5c463a] lg:basis-0">
              🔒 {incident.site.url}
            </span>
            {(["pc", "sp"] as const).map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={device === d}
                className={`min-h-11 rounded-full px-3 text-sm font-extrabold text-white [&_rt]:text-white ${device === d ? "bg-[#235d6e] ring-2 ring-[#f2c14e]" : "bg-[#7a6a58] hover:bg-[#5c463a]"}`}
                onClick={() => {
                  playSfx("click");
                  setDevice(d);
                  setResult(null);
                  setMada(false);
                }}
                data-testid={`genin-device-${d}`}
              >
                {d === "pc" ? "💻 " : "📱 "}
                <RubyText text={t(d === "pc" ? "incident.pc" : "incident.sp")} />
              </button>
            ))}
          </div>
          <div
            className={`min-h-0 flex-1 overflow-y-auto ${device === "sp" ? "flex justify-center bg-[#d9d2c3] p-2" : ""}`}
          >
            <div
              className={
                device === "sp"
                  ? "relative h-full max-h-[580px] min-h-[480px] w-full max-w-[300px] shrink-0 overflow-hidden rounded-[30px] border-[8px] border-[#2b2b2b] bg-white shadow-xl"
                  : "relative h-full min-h-[440px] w-full overflow-hidden"
              }
              data-testid="genin-viewport"
              data-device={device}
            >
              <ProdSite
                key={device}
                incident={incident}
                narrow={device === "sp"}
                fixed={false}
                // 原因が 分かったら、帯を もどして、ボタンに 重なって いた 所を 色で 見せる
                kaeta={done ? KAETA_ON : state}
                strong={done}
                onPress={press}
              />
            </div>
          </div>
        </section>

        {/* 右: 変えた 物 */}
        <section className="cream-box flex shrink-0 flex-col gap-2 rounded-2xl p-3 md:min-h-0 md:shrink md:overflow-y-auto">
          <ul
            className="flex flex-col gap-1.5"
            data-testid="genin-list"
            data-hint-target="genin-list"
          >
            {g.kaeta.map((k) => {
              const id = k.id as Kaeta;
              const on = state[id];
              return (
                <li
                  key={k.id}
                  className={`flex flex-wrap items-center gap-2 rounded-xl border-2 px-3 py-1 ${on ? "border-[#d9c49d] bg-white" : "border-[#b9b2a4] bg-[#ece8de]"}`}
                  data-testid={`genin-item-${k.id}`}
                  data-on={String(on)}
                >
                  <span className="text-2xl" aria-hidden>
                    {k.icon}
                  </span>
                  <span className="min-w-0 flex-1 text-base leading-[2] font-extrabold">
                    <span className="mr-2 text-[#235d6e]">{k.time}</span>
                    <RubyText text={k.label} />
                  </span>
                  <button
                    type="button"
                    className={`min-h-11 min-w-20 rounded-full px-4 text-base font-extrabold text-white [&_rt]:text-white ${on ? "bg-[#57606a]" : "bg-[#1f7a55]"}`}
                    disabled={done}
                    onClick={() => toggle(id)}
                    data-testid={`genin-toggle-${k.id}`}
                  >
                    <RubyText text={on ? g.toggle.off : g.toggle.on} />
                  </button>
                  {!on && (
                    <span className="basis-full text-sm leading-[2] font-bold">
                      <RubyText text={k.off} />
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {result && (
            <p
              className={`rounded-xl px-3 py-1 text-lg leading-[2] font-extrabold text-white [&_rt]:text-white ${result.ok ? "bg-[#1f7a55]" : "bg-[#a3352c]"}`}
              role="status"
              data-testid="genin-result"
              data-ok={String(result.ok)}
            >
              <GlossText text={result.text} />
            </p>
          )}
          {!state.kokai && (
            <p className="text-base leading-[2] font-extrabold" data-testid="genin-modosu">
              <GlossText text={g.modosu} />
            </p>
          )}
          {mada && (
            <p className="text-base leading-[2] font-extrabold" data-testid="genin-mada">
              <GlossText text={g.mada.text} />
            </p>
          )}
          {done && (
            <div
              className="rounded-xl border-2 border-[#1f7a55] bg-white px-3 py-1"
              data-testid="genin-doushite"
            >
              <p className="text-lg leading-[2] font-extrabold">
                <GlossText text={g.doushite.ask} />
              </p>
              <p className="text-lg leading-[2] font-bold">
                <GlossText text={g.doushite.show} />
              </p>
            </div>
          )}
          <div className="mt-auto flex items-end gap-2">
            {!done && <HintLadder ladder={g.ladder} className="min-w-0 flex-1" />}
            {done && <GeninNext onClick={onDone} testid="genin-next" />}
          </div>
        </section>
      </div>
    </GeninFrame>
  );
}
