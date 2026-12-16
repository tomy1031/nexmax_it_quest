import { useState, type ReactNode } from "react";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { COMMUTE, fmt, planTrip, tripVars, type Trip } from "@/lib/commute";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { LINE, STATION } from "@/factory/signs";
import { usePlay } from "@/stages/play-store";
import { RubyText } from "@/ui/RubyText";

/**
 * 地図の 画面（Nexmax Map。入社式の 前の 日の 夜。docs/design/21_行き方を調べる.md）。
 * 本物の 地図の サービスに 近い 見た目に するが、名前・ロゴ・絵は 使わない（アプリの 中の 名前）。
 * 調べる こと: ① どの 駅で 乗るか ② どこで 乗りかえるか（地図の 駅を 押す。読む 確認なので 選ぶ 形で よい。必ず守るルール3）
 * ③ 何時に 家を 出るか（札を 押すと、何時の 電車に 乗って 何時に 着くかが 出る）。
 * ③は 学生が 自分で 決める。その 場では 正解・不正解を 出さない（おそい 時間なら、次の 日の 会場で 分かる。先生の メモ）。
 * 決めた 時間は 保存し（useGame.leaveAt）、答えの 記録にも 残す（点は つけない）。
 */

type Step = "from" | "change" | "leave" | "done";

/** 地図の 上の 位置（%）。線の 形は 路線図（content/metro.json）と 同じ 向き（御堂筋線は 南北・中央線は 東西）。 */
const POS: Record<string, [number, number]> = {
  tennoji: [62, 84],
  namba: [52, 60],
  hommachi: [52, 33],
  awaza: [30, 33],
};
const HOME: [number, number] = [76, 92];
const OFFICE: [number, number] = [22, 20];
const M_LINE = "62,84 56,82 52,75 52,60 52,33 52,4";
const C_LINE = "4,33 30,33 52,33 96,33";
const T_LINE = "62,84 68,62 68,4";

const QUESTION: Record<Exclude<Step, "done">, { key: UiKey; hint: UiKey; answer?: string }> = {
  from: { key: "route.q1", hint: "route.q1hint", answer: COMMUTE.home },
  change: { key: "route.q2", hint: "route.q2hint", answer: COMMUTE.change },
  leave: { key: "route.q3", hint: "route.q3hint" },
};

export function RouteSearchPanel({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<Step>("from");
  const [result, setResult] = useState<"ok" | "ng" | null>(null);
  const [marks, setMarks] = useState<Record<string, "ok" | "ng">>({});
  const [leave, setLeave] = useState<string | null>(null);
  const trip = leave ? planTrip(leave) : null;
  const q = step === "done" ? null : QUESTION[step];
  const pinsOn = step === "from" || step === "change";

  const pick = (id: string) => {
    if (!q?.answer || result === "ok") return;
    const ok = id === q.answer;
    logAnswer({
      kind: "choice",
      itemId: `commute:${step}`,
      label: t(q.key),
      answer: STATION[id]?.name ?? id,
      result: ok ? "ok" : "ng",
    });
    playSfx(ok ? "ok" : "ng");
    setResult(ok ? "ok" : "ng");
    setMarks((m) => ({ ...m, [id]: ok ? "ok" : "ng" }));
    if (ok) {
      window.setTimeout(() => {
        setResult(null);
        setStep(step === "from" ? "change" : "leave");
      }, 1000);
    } else {
      window.setTimeout(
        () => setMarks((m) => Object.fromEntries(Object.entries(m).filter(([, v]) => v === "ok"))),
        1200,
      );
    }
  };

  const decide = () => {
    if (!leave || !trip) return;
    useGame.getState().setLeaveAt(leave);
    usePlay.setState((s) => ({ vars: { ...s.vars, ...tripVars(leave) } }));
    // 先生の 画面へ: 決めた 時間と 着く 時間（その 場では 判定を 見せない。点も つけない）
    logAnswer({
      kind: "task",
      itemId: "commute:leave",
      label: t("route.q3"),
      answer: `${fmt(trip.leave)} → ${fmt(trip.arrive)}`,
      result: trip.late ? "ng" : "ok",
    });
    playSfx("pi");
    setStep("done");
  };

  return (
    <div
      className="text-ink flex h-[min(90vh,700px)] w-full max-w-6xl flex-col overflow-hidden rounded-[26px] border-[3px] border-[#d9dde3] bg-white shadow-[0_18px_44px_rgba(40,52,70,0.25)]"
      data-testid="route-panel"
    >
      {/* 上の 帯（アプリの 名前） */}
      <header className="flex items-center gap-3 border-b border-[#e3e6ea] bg-white px-5 py-2.5">
        <span
          aria-hidden
          className="grid h-9 w-9 place-items-center rounded-full bg-[#1f6fd1] text-lg text-white"
        >
          📍
        </span>
        <span className="text-xl font-black tracking-wide text-[#1f4f8f]">{COMMUTE.app}</span>
        <span className="ml-auto rounded-full bg-[#1f4f8f] px-3 py-1 text-sm font-extrabold text-white">
          <RubyText text={t("route.title")} />
        </span>
      </header>
      <div className="flex min-h-0 flex-1">
        {/* 左: 調べる 欄・問題・行き方 */}
        <aside className="pretty-scroll flex w-[400px] shrink-0 flex-col gap-3 overflow-y-auto border-r border-[#e3e6ea] bg-[#f7f9fb] p-4">
          <div className="rounded-2xl border border-[#dfe3e8] bg-white p-3 shadow-xs">
            <p className="flex items-center gap-2 text-lg font-extrabold">
              <span aria-hidden>🏠</span>
              <RubyText text={t("route.from")} />
            </p>
            <p className="my-1 pl-1 text-sm text-[#8a94a3]" aria-hidden>
              ⋮
            </p>
            <p className="flex items-center gap-2 text-lg font-extrabold">
              <span aria-hidden>🏢</span>
              <RubyText text={t("route.to")} />
            </p>
          </div>
          <p
            className="rounded-2xl bg-[#1f4f8f] px-3 py-2 text-base leading-loose font-extrabold text-white"
            data-testid="route-goal"
          >
            <RubyText text={t("route.goal")} />
          </p>

          {q && (
            <div className="cream-box rounded-2xl px-3 py-2.5" data-testid="route-q">
              <p className="text-xl leading-loose font-extrabold">
                <RubyText text={t(q.key)} />
              </p>
              {step === "leave" && (
                <p className="text-cocoa text-sm leading-loose font-bold">
                  <RubyText text={t(q.hint)} />
                </p>
              )}
              {result === "ok" && (
                <p
                  className="mt-1 inline-block rounded-full bg-[#1f9b6c] px-3 py-1 font-extrabold text-white"
                  data-testid="route-verdict"
                  data-ok="1"
                >
                  <RubyText text={t("route.correct")} />
                </p>
              )}
              {result === "ng" && (
                <p
                  className="mt-1 leading-loose font-extrabold text-[#c43a4b]"
                  data-testid="route-verdict"
                  data-ok="0"
                >
                  <RubyText text={`${t("route.wrong")} ${t(q.hint)}`} />
                </p>
              )}
            </div>
          )}

          {step === "done" && trip && (
            <div
              className="flex flex-col gap-2 rounded-2xl border-2 border-[#1f4f8f] bg-white p-3"
              data-testid="route-summary"
            >
              <p className="text-lg font-extrabold text-[#1f4f8f]">
                <RubyText text={t("route.planTitle")} />
              </p>
              <p className="text-lg leading-loose font-bold">
                <RubyText text={t("route.planLeave", { time: fmt(trip.leave) })} />
              </p>
              <p className="text-lg leading-loose font-bold">
                <RubyText
                  text={t("route.planTrain", { time: fmt(trip.rides[0]?.depart ?? trip.leave) })}
                />
              </p>
              <p className="text-lg leading-loose font-bold">
                <RubyText text={t("route.planArrive", { time: fmt(trip.arrive) })} />
              </p>
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  className="btn btn-sub"
                  onClick={() => setStep("leave")}
                  data-testid="route-redo"
                >
                  <RubyText text={t("route.redo")} />
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={onDone}
                  data-testid="route-close"
                >
                  <RubyText text={t("hud.close")} />
                </button>
              </div>
            </div>
          )}
          {step === "leave" && (
            <div className="flex flex-col gap-2">
              <p className="text-base font-extrabold">
                <RubyText text={t("route.leaveLabel")} />
              </p>
              <div className="grid grid-cols-4 gap-2">
                {COMMUTE.leaveOptions.map((o) => (
                  <button
                    key={o}
                    type="button"
                    onClick={() => setLeave(o)}
                    aria-pressed={leave === o}
                    className={`rounded-xl border-2 px-2 py-2 text-lg font-black tabular-nums ${
                      leave === o
                        ? "border-[#1f4f8f] bg-[#1f4f8f] text-white"
                        : "border-[#cfd6de] bg-white text-[#1f4f8f] hover:border-[#1f4f8f]"
                    }`}
                    data-testid={`route-leave-${o.replace(":", "")}`}
                  >
                    {o}
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === "leave" && (
            // 決める ボタンは いつも 見える 所（左の 欄の 下）に 置く
            <div className="sticky bottom-0 z-10 order-last -mx-4 flex justify-end border-t border-[#e3e6ea] bg-[#f7f9fb] px-4 pt-3">
              <button
                type="button"
                className="btn btn-primary"
                disabled={!leave}
                onClick={decide}
                data-testid="route-decide"
              >
                <RubyText text={t("route.decide")} />
              </button>
            </div>
          )}

          <RouteCard trip={step === "leave" || step === "done" ? trip : null} />
        </aside>

        {/* 右: 地図 */}
        <section className="relative min-w-0 flex-1 bg-[#eef0ea]" data-testid="route-map">
          <MapArt />
          {COMMUTE.pins.map((id) => {
            const p = POS[id];
            const s = STATION[id];
            if (!p || !s) return null;
            const mark = marks[id];
            return (
              <button
                key={id}
                type="button"
                disabled={!pinsOn}
                onClick={() => pick(id)}
                className="absolute flex -translate-y-1/2 items-center gap-1.5"
                style={{ left: `calc(${p[0]}% - 10px)`, top: `${p[1]}%` }}
                data-testid={`route-pin-${id}`}
                data-mark={mark ?? ""}
              >
                <span
                  className={`block h-5 w-5 rounded-full border-[3px] bg-white shadow ${
                    mark === "ok"
                      ? "border-[#1f9b6c] ring-4 ring-[#1f9b6c]/40"
                      : mark === "ng"
                        ? "border-[#c43a4b] ring-4 ring-[#c43a4b]/40"
                        : pinsOn
                          ? "animate-pulse border-[#1f4f8f]"
                          : "border-[#4a5563]"
                  }`}
                />
                <span className="rounded-lg bg-white/95 px-2 py-0.5 text-base font-extrabold shadow-sm">
                  <RubyText text={s.name} />
                </span>
              </button>
            );
          })}
          <Spot pos={HOME} icon="🏠" label={t("route.homePin")} />
          <Spot pos={OFFICE} icon="🏢" label={t("route.officePin")} />
          <p className="absolute right-3 bottom-2 rounded-lg bg-white/90 px-2 py-1 text-xs font-bold text-[#5b6573]">
            <RubyText text={t("route.note")} />
          </p>
        </section>
      </div>
    </div>
  );
}

/** 家と 会社の 印（押せない）。 */
function Spot({ pos, icon, label }: { pos: [number, number]; icon: string; label: string }) {
  return (
    <div
      className="pointer-events-none absolute flex -translate-x-1/2 -translate-y-full flex-col items-center"
      style={{ left: `${pos[0]}%`, top: `${pos[1]}%` }}
    >
      <span className="rounded-lg bg-[#c43a4b] px-2 py-0.5 text-sm font-extrabold whitespace-nowrap text-white shadow">
        <span aria-hidden>{icon} </span>
        <RubyText text={label} />
      </span>
      <span aria-hidden className="h-3 w-0.5 bg-[#c43a4b]" />
    </div>
  );
}

/** 地図の 絵（道・川・公園・線）。字は 入れない（字は 上に 重ねる HTML で ふりがなを 付ける）。 */
function MapArt() {
  const m = LINE.M?.color ?? "#e5171f";
  const c = LINE.C?.color ?? "#019a66";
  const tl = LINE.T?.color ?? "#522886";
  const roads = [12, 24, 44, 60, 72, 88];
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-0 h-full w-full"
      aria-hidden
    >
      <rect width="100" height="100" fill="#eef0ea" />
      {/* 公園（緑） */}
      <rect x="35" y="21" width="12" height="7" rx="1.5" fill="#cfe8c8" />
      <rect x="66" y="66" width="14" height="12" rx="2" fill="#cfe8c8" />
      {/* 川 */}
      <path
        d="M 9 0 C 13 25, 6 45, 12 65 S 10 90, 14 100"
        stroke="#a9d3f5"
        strokeWidth="16"
        vectorEffect="non-scaling-stroke"
        fill="none"
      />
      {/* 道（白い 細い 道と、黄色の 大きい 道） */}
      {roads.map((v) => (
        <g key={v}>
          <line
            x1="0"
            y1={v}
            x2="100"
            y2={v}
            stroke="#ffffff"
            strokeWidth="7"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1={v}
            y1="0"
            x2={v}
            y2="100"
            stroke="#ffffff"
            strokeWidth="7"
            vectorEffect="non-scaling-stroke"
          />
        </g>
      ))}
      <line
        x1="0"
        y1="48"
        x2="100"
        y2="48"
        stroke="#fde7a6"
        strokeWidth="11"
        vectorEffect="non-scaling-stroke"
      />
      <line
        x1="40"
        y1="0"
        x2="40"
        y2="100"
        stroke="#fde7a6"
        strokeWidth="11"
        vectorEffect="non-scaling-stroke"
      />
      {/* ほかの 線（うすく） */}
      <polyline
        points={T_LINE}
        fill="none"
        stroke={tl}
        strokeWidth="5"
        vectorEffect="non-scaling-stroke"
        opacity="0.35"
      />
      {/* 行き方の 線（太く） */}
      <polyline
        points={M_LINE}
        fill="none"
        stroke={m}
        strokeWidth="5"
        vectorEffect="non-scaling-stroke"
        opacity="0.35"
      />
      <polyline
        points={C_LINE}
        fill="none"
        stroke={c}
        strokeWidth="5"
        vectorEffect="non-scaling-stroke"
        opacity="0.35"
      />
      <polyline
        points="62,84 56,82 52,75 52,60 52,33"
        fill="none"
        stroke={m}
        strokeWidth="10"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
      />
      <polyline
        points="52,33 30,33"
        fill="none"
        stroke={c}
        strokeWidth="10"
        vectorEffect="non-scaling-stroke"
      />
      {/* 歩く 所（点線） */}
      <polyline
        points={`${HOME[0]},${HOME[1]} 68,90 62,84`}
        fill="none"
        stroke="#1f6fd1"
        strokeWidth="4"
        vectorEffect="non-scaling-stroke"
        strokeDasharray="6 6"
      />
      <polyline
        points={`30,33 24,28 ${OFFICE[0]},${OFFICE[1]}`}
        fill="none"
        stroke="#1f6fd1"
        strokeWidth="4"
        vectorEffect="non-scaling-stroke"
        strokeDasharray="6 6"
      />
    </svg>
  );
}

/** 行き方（歩く → 電車 → 乗りかえ → 電車 → 歩く）。時間を 決めると、それぞれの 時刻が 出る。 */
function RouteCard({ trip }: { trip: Trip | null }) {
  const time = (min: number | undefined) => (trip && min !== undefined ? fmt(min) : "");
  const rides = trip?.rides ?? [];
  return (
    <div className="rounded-2xl border border-[#dfe3e8] bg-white p-3" data-testid="route-card">
      {trip ? (
        <p className="mb-2 flex items-baseline gap-2 border-b border-[#e3e6ea] pb-2">
          <span className="text-2xl font-black text-[#1f4f8f] tabular-nums">
            {fmt(trip.leave)} → <span data-testid="route-arrive">{fmt(trip.arrive)}</span>
          </span>
          <span className="text-base font-bold text-[#5b6573]">
            <RubyText text={t("route.total", { min: trip.total })} />
          </span>
        </p>
      ) : (
        <p className="mb-2 border-b border-[#e3e6ea] pb-2 text-sm font-bold text-[#5b6573]">
          <RubyText text={t("route.noTime")} />
        </p>
      )}
      <div className="flex flex-col gap-2 text-base">
        <Row time={time(trip?.leave)} icon="🏠">
          <RubyText text={t("route.leaveHome")} />
        </Row>
        <Row icon="🚶" sub>
          <RubyText text={t("route.walk", { min: COMMUTE.walkHome })} />
        </Row>
        {COMMUTE.legs.map((leg, i) => {
          const line = LINE[leg.line];
          const r = rides[i];
          return (
            <div key={leg.line} className="flex flex-col gap-1.5">
              {i > 0 && (
                <Row icon="🔁" sub>
                  <RubyText
                    text={t("route.change", {
                      st: STATION[leg.from]?.name ?? "",
                      min: COMMUTE.transfer,
                    })}
                  />
                </Row>
              )}
              <Row time={time(r?.depart)}>
                <RubyText text={`${STATION[leg.from]?.name ?? ""}${t("route.departs")}`} />
              </Row>
              <div
                className="ml-12 flex items-center gap-2 border-l-4 py-1 pl-3"
                style={{ borderColor: line?.color }}
              >
                <span
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-full border-[3px] bg-white text-sm font-black"
                  style={{ borderColor: line?.color, color: line?.color }}
                >
                  {line?.letter}
                </span>
                <span className="text-sm leading-loose font-bold">
                  <RubyText text={`${line?.name ?? ""} ${leg.direction}`} />
                </span>
              </div>
              <Row time={time(r?.arrive)}>
                <RubyText text={`${STATION[leg.to]?.name ?? ""}${t("route.arrives")}`} />
              </Row>
            </div>
          );
        })}
        <Row icon="🚶" sub>
          <RubyText text={t("route.walk", { min: COMMUTE.walkOffice })} />
        </Row>
        <Row time={time(trip?.arrive)} icon="🏢">
          <RubyText text={t("route.arriveOffice")} />
        </Row>
      </div>
    </div>
  );
}

function Row({
  time,
  icon,
  sub,
  children,
}: {
  time?: string;
  icon?: string;
  sub?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`flex items-center gap-2 ${sub ? "text-sm text-[#5b6573]" : "font-extrabold"}`}>
      <span className="w-12 shrink-0 text-right font-black text-[#1f4f8f] tabular-nums">
        {time ?? ""}
      </span>
      {icon && <span aria-hidden>{icon}</span>}
      <span className="leading-loose">{children}</span>
    </div>
  );
}
