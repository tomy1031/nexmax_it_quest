import { useState, type CSSProperties, type ReactNode } from "react";
import { BASE_URL } from "@/lib/env";
import type { MadoriPlan, SeikatsuSheet, SeikatsuStep } from "@/content/schema";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { yen } from "@/lib/kyuryo";
import { checkNumber, judgeForm, seikatsuPanelOf, sheetTotal } from "@/lib/seikatsu";
import type { ShitsumonJudgeResult } from "@/lib/shitsumon";
import { useSettings } from "@/lib/store";
import { t } from "@/lib/t";
import { TALK_STUCK_AFTER } from "@/lib/talk-feedback";
import { BtnIcon } from "@/ui/BtnIcon";
import { ClockFace } from "@/ui/TrustCup";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { StuckModel } from "@/ui/hud/StuckModel";
import { RenrakuRow, RenrakuVerdict } from "@/ui/hud/TsutaeruPanel";
import { MateAsk, PanelHead } from "@/ui/hud/panel-parts";
import { RubyText } from "@/ui/RubyText";
import { EmojiText, OptHand } from "@/ui/EmojiPic";

type Mark = "ok" | "ng";
type TapView = {
  /** 押せる 所（tap の 手順の 間だけ）。 */
  onTap?: (id: string) => void;
  marks: Record<string, Mark>;
};

/**
 * 生活の ステージ2の 画面（台本の panel "seikatsu"。mode は「ファイル:画面」。docs/design/25_生活のステージ2.md）。
 * 紙（間取り図・はじめに 払う お金・IC カードの 記録・申請書・健康診断の 紙）を 見ながら、手順を 1つずつ する。
 * - quiz: 読む 確認（選ぶ）／ tap: 紙の 上の 所を 押す ／ number: 自分で 計算して 数を 入れる ／ form: 自分で 書く
 * 中身は content/seikatsu/*.json。まちがえたら「不正解。」と、次に する こと 1つ。
 */
export function SeikatsuPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  const data = seikatsuPanelOf(mode);
  const [i, setI] = useState(0);
  const [solved, setSolved] = useState(false);
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [fb, setFb] = useState<{ ok: boolean; text: string } | null>(null);
  if (!data) return null;
  const { file, panel } = data;
  const step = panel.steps[i]!;
  const last = i >= panel.steps.length - 1;

  /** 1回の 答えの 結果（画面の 一言・音・答えの 記録）。 */
  const report = (ok: boolean, text: string, answer: string, log = true) => {
    setFb({ ok, text });
    if (ok) setSolved(true);
    playSfx(ok ? "ok" : "ng");
    if (log)
      logAnswer({
        kind: step.kind === "number" ? "write" : "choice",
        itemId: `seikatsu:${file.id}-${panel.id}:${step.id}`,
        label: step.ask,
        answer,
        result: ok ? "ok" : "ng",
      });
  };
  const next = () => {
    if (last) return onDone();
    setI(i + 1);
    setSolved(false);
    setMarks({});
    setFb(null);
  };
  const tap = (id: string, label: string) => {
    if (step.kind !== "tap" || solved) return;
    const ok = step.answers.includes(id);
    const now: Record<string, Mark> = { ...marks, [id]: ok ? "ok" : "ng" };
    setMarks(now);
    if (!ok) return report(false, step.ngBy?.[id] ?? step.ng, label);
    const left = step.answers.filter((x) => now[x] !== "ok").length;
    if (left === 0) return report(true, step.ok, label);
    setFb({ ok: true, text: t("seikatsu.more", { n: left }) });
    playSfx("ok");
  };

  const wide = panel.view.kind === "madori";
  const view: TapView = { onTap: undefined, marks };
  const left: ReactNode =
    panel.view.kind === "madori" ? (
      <PlansView
        plans={panel.view.plans}
        view={view}
        onTap={step.kind === "tap" ? tap : undefined}
      />
    ) : (
      <SheetView
        sheet={panel.view}
        view={view}
        onTap={step.kind === "tap" ? tap : undefined}
        showTotal={
          // 合計を 聞く 手順が ある 時だけ、答えるまで かくす
          panel.steps.findIndex(
            (s) => s.kind === "number" && s.answer === sheetTotal(panel.view as SeikatsuSheet),
          ) < i ||
          (step.kind === "number" && solved)
        }
        band={file.band}
      />
    );

  return (
    <div
      className="pop text-ink clip-board flex max-h-[min(96vh,var(--panel-h))] w-full max-w-6xl flex-col overflow-hidden"
      data-testid="seikatsu"
      data-mode={mode}
    >
      <PanelHead icon={panel.icon} title={panel.title} paper band={file.band}>
        <span className="tag ml-auto" style={{ background: file.band }}>
          <RubyText text={t("seikatsu.sample")} />
        </span>
      </PanelHead>
      <p className="lead-band mx-4 rounded-2xl px-4 pt-3.5 pb-1.5 text-lg leading-snug font-extrabold">
        <GlossText text={panel.help} />
      </p>
      <div
        className={`grid min-h-0 flex-1 gap-x-5 gap-y-3 overflow-y-auto px-4 pt-3 pb-4 ${
          wide ? "" : "lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]"
        }`}
      >
        <div className="min-w-0">{left}</div>
        <div className="flex min-w-0 flex-col justify-center gap-3">
          <MateAsk>
            {panel.steps.length > 1 && (
              <span
                className="tag mb-1"
                style={{ background: file.band }}
                data-testid="seikatsu-count"
              >{`${i + 1} / ${panel.steps.length}`}</span>
            )}
            <p
              className="text-2xl leading-relaxed font-black"
              data-testid="seikatsu-q"
              data-q={step.id}
              data-kind={step.kind}
            >
              <GlossText text={step.ask} />
            </p>
          </MateAsk>
          {step.ladder && !solved && <HintLadder key={step.id} ladder={step.ladder} />}
          {step.kind === "quiz" && (
            <Quiz key={step.id} step={step} solved={solved} onAnswer={report} wide={wide} />
          )}
          {step.kind === "number" && (
            <NumberStep key={step.id} step={step} solved={solved} onAnswer={report} />
          )}
          {step.kind === "form" && (
            <FormStep
              key={step.id}
              step={step}
              itemId={`seikatsu:${file.id}-${panel.id}:${step.id}`}
              solved={solved}
              onPass={() => {
                setSolved(true);
                setFb({ ok: true, text: step.ok });
                playSfx("ok");
              }}
            />
          )}
          <div className="flex flex-wrap items-center gap-3">
            {fb && (
              <p
                className={`min-w-0 flex-1 text-lg ${fb.ok ? "say-ok" : "say-ng"}`}
                data-testid="seikatsu-fb"
                data-ok={fb.ok ? "1" : "0"}
                aria-live="polite"
              >
                <GlossText text={`${t(fb.ok ? "hud.correct" : "hud.wrong")}。${fb.text}`} />
              </p>
            )}
            {solved && (
              <button
                type="button"
                className="btn btn-primary ml-auto min-h-14 shrink-0 px-8 text-xl"
                onClick={next}
                data-testid={last ? "seikatsu-done" : "seikatsu-next"}
              >
                <BtnIcon name={last ? "good" : "next"} />
                <RubyText text={t(last ? "seikatsu.done" : "hud.next")} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const markBg = (m: Mark | undefined) =>
  m === "ok" ? "#cdeedb" : m === "ng" ? "#f8d3cc" : undefined;

// ── 間取り図 ──

/** 床の 模様（木の 板・タイル・土間）。 */
const PLANK =
  "repeating-linear-gradient(0deg, transparent 0 13px, rgb(150 96 44 / 0.2) 13px 14px), repeating-linear-gradient(90deg, transparent 0 46px, rgb(150 96 44 / 0.12) 46px 47px)";
const TILE =
  "repeating-linear-gradient(0deg, rgb(255 255 255 / 0.85) 0 1.5px, transparent 1.5px 13px), repeating-linear-gradient(90deg, rgb(255 255 255 / 0.85) 0 1.5px, transparent 1.5px 13px)";
type RoomKind = MadoriPlan["rooms"][number]["kind"];
const ROOM_BG: Record<RoomKind, [color: string, floor?: string]> = {
  heya: ["#f6dcae", PLANK],
  kitchen: ["#fbd9c4", TILE],
  ldk: ["#f3d6a4", PLANK],
  furo: ["#bfe3ee", TILE],
  toilet: ["#cfdcf3", TILE],
  genkan: ["#d8cfbf"],
};
/** 真上から 見た 家具（public/img/ui/madori.webp。横4 × たて2 ます。tools/textures/art_u2-gamen.py）。 */
const FURNITURE: Record<RoomKind, readonly number[]> = {
  heya: [0, 1],
  kitchen: [2],
  ldk: [6, 7, 2],
  furo: [3],
  toilet: [4],
  genkan: [5],
};

function Furniture({ at, size }: { at: number; size: number }) {
  return (
    <span
      className="shrink-0"
      style={{
        width: size,
        height: size,
        background: `url("${BASE_URL}img/ui/madori.webp") ${((at % 4) / 3) * 100}% ${Math.floor(at / 4) * 100}% / 400% 200%`,
      }}
    />
  );
}

/** 間取り図の 絵（上から 見た 部屋。太い 線は かべ）。押せる ときは 部屋が ボタンに なる。 */
export function PlanFigure({
  plan,
  marks = {},
  onTap,
}: {
  plan: MadoriPlan;
  marks?: Record<string, Mark>;
  onTap?: (id: string, label: string) => void;
}) {
  return (
    <div
      className="relative h-[200px] w-full overflow-hidden rounded-2xl border-[5px] border-[#8b6a50] bg-white"
      data-testid={`plan-${plan.id}`}
    >
      {plan.rooms.map((r) => {
        const id = `${plan.id}-${r.id}`;
        const [color, floor] = ROOM_BG[r.kind];
        const mark = markBg(marks[id]);
        const style = {
          left: `${r.x}%`,
          top: `${r.y}%`,
          width: `${r.w}%`,
          height: `${r.h}%`,
          background: mark ?? (floor ? `${floor}, ${color}` : color),
        };
        // せまい 部屋は、家具の 絵を 小さく して、名前の 横に 置く
        const low = r.h < 36;
        const size = low ? 21 : r.w < 40 ? 44 : 56;
        const cls = `absolute flex ${low ? "flex-row" : "flex-col"} items-center justify-center overflow-hidden border-[2.5px] border-[#8b6a50] px-0.5 text-center leading-tight`;
        const inner = (
          <>
            <span aria-hidden className="flex max-w-full flex-wrap justify-center gap-1">
              {FURNITURE[r.kind].map((at) => (
                <Furniture key={at} at={at} size={size} />
              ))}
            </span>
            <span
              className={`rounded-full bg-[#fffdf5]/90 leading-none font-extrabold whitespace-nowrap ${low ? "px-1 pt-2 pb-1 text-[13px] tracking-tighter" : "-mt-0.5 px-1.5 pt-1.5 text-sm"}`}
            >
              <RubyText text={r.label} />
            </span>
          </>
        );
        return onTap ? (
          <button
            key={r.id}
            type="button"
            className={`${cls} cursor-pointer hover:z-10 hover:outline-4 hover:outline-[#ffcf4a]`}
            style={style}
            onClick={() => onTap(id, `${plan.name} ${r.label}`)}
            data-testid={`seikatsu-tap-${id}`}
          >
            {inner}
          </button>
        ) : (
          <div key={r.id} className={cls} style={style}>
            {inner}
          </div>
        );
      })}
    </div>
  );
}

function PlansView({
  plans,
  view,
  onTap,
}: {
  plans: readonly MadoriPlan[];
  view: TapView;
  onTap?: (id: string, label: string) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {plans.map((p) => (
        <section key={p.id} className="paper-card flex flex-col gap-1.5 p-2.5">
          <p className="flex items-baseline justify-between text-lg font-black">
            <RubyText text={p.name} />
            <span className="tag tag-teal text-base">{p.type}</span>
          </p>
          <PlanFigure plan={p} marks={view.marks} onTap={onTap} />
          <dl
            className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-base font-bold"
            data-hint-target={`plan-${p.id}`}
          >
            <dt>
              <RubyText text={t("seikatsu.eki")} />
            </dt>
            <dd className="text-right">
              <RubyText text={p.walk} />
            </dd>
            <dt>
              <RubyText text={t("seikatsu.yachin")} />
            </dt>
            <dd className="text-right tabular-nums">
              <RubyText text={yen(p.rent)} />
            </dd>
            <dt>
              <RubyText text={t("seikatsu.kanrihi")} />
            </dt>
            <dd className="text-right tabular-nums">
              <RubyText text={yen(p.kanri)} />
            </dd>
          </dl>
        </section>
      ))}
    </div>
  );
}

// ── 表（レシート・記録・お知らせ・結果） ──

function SheetView({
  sheet,
  view,
  onTap,
  showTotal,
  band,
}: {
  sheet: SeikatsuSheet;
  view: TapView;
  onTap?: (id: string, label: string) => void;
  showTotal: boolean;
  band: string;
}) {
  const cols = sheet.columns.length + (sheet.rows.some((r) => r.yen !== undefined) ? 1 : 0);
  const grid = { gridTemplateColumns: `repeat(${cols}, minmax(0, auto))` };
  // 行が 多い 紙は、少し つめる
  const rowCls = `col-span-full grid grid-cols-subgrid items-center gap-x-3 rounded-xl px-2.5 text-left leading-snug max-sm:gap-x-2 max-sm:px-1.5 ${sheet.rows.length > 6 ? "pt-1.5" : "pt-2 pb-0.5"}`;
  return (
    <div
      className="print-sheet px-4 pt-4 pb-3 max-sm:px-2.5"
      style={{ "--band": band } as CSSProperties}
      data-testid="seikatsu-sheet"
    >
      <div className="mb-1 flex flex-wrap items-end gap-x-4 px-1">
        <p className="text-2xl font-black" style={{ color: band }}>
          <RubyText text={sheet.title} />
        </p>
        {sheet.sub && (
          <p className="ml-auto text-sm font-bold text-[#6b5a4a]">
            <RubyText text={sheet.sub} />
          </p>
        )}
      </div>
      <div className="grid" style={grid}>
        <div className={`${rowCls} text-sm font-extrabold text-[#6b5a4a]`}>
          {sheet.columns.map((c, k) => (
            <span key={k}>
              <RubyText text={c} />
            </span>
          ))}
          {cols > sheet.columns.length && (
            <span className="text-right">
              <RubyText text={t("seikatsu.kingaku")} />
            </span>
          )}
        </div>
        {sheet.rows.map((r, n) => {
          const inner = (
            <>
              {r.cells.map((c, k) => (
                <span
                  key={k}
                  className={`text-lg ${k === 0 ? "flex items-center gap-2 font-black max-sm:gap-1 max-sm:text-base" : "font-bold max-sm:text-sm"}`}
                >
                  {k === 0 && r.icon && (
                    <span aria-hidden className="shrink-0 text-xl leading-none">
                      <EmojiText text={r.icon} />
                    </span>
                  )}
                  <span className="min-w-0">
                    <RubyText text={c} />
                  </span>
                </span>
              ))}
              {r.yen !== undefined && (
                <span className="text-right text-lg font-black whitespace-nowrap tabular-nums max-sm:text-base">
                  <RubyText text={yen(r.yen)} />
                </span>
              )}
            </>
          );
          const style = {
            background: markBg(view.marks[r.id]) ?? (n % 2 ? undefined : "#fbf3e0"),
          };
          return onTap ? (
            <button
              key={r.id}
              type="button"
              className={`${rowCls} cursor-pointer hover:outline-4 hover:-outline-offset-2 hover:outline-[#ffcf4a]`}
              style={style}
              onClick={() => onTap(r.id, r.cells.join(" "))}
              data-testid={`seikatsu-tap-${r.id}`}
              data-hint-target={`row-${r.id}`}
            >
              {inner}
            </button>
          ) : (
            <div key={r.id} className={rowCls} style={style} data-hint-target={`row-${r.id}`}>
              {inner}
            </div>
          );
        })}
      </div>
      {sheet.total && (
        <div
          className="mt-2 flex items-center justify-between rounded-2xl px-4 pt-2 pb-1 text-white"
          style={{ background: band }}
          data-hint-target="sheet-total"
        >
          <span className="text-lg font-extrabold">
            <RubyText text={sheet.total} />
          </span>
          <span
            className="text-3xl leading-tight font-black tabular-nums"
            data-testid="seikatsu-total"
          >
            <RubyText text={showTotal ? yen(sheetTotal(sheet)) : t("seikatsu.hidden")} />
          </span>
        </div>
      )}
      {sheet.notes?.map((n, k) => (
        <p
          key={k}
          className="mt-1.5 px-1 text-base leading-snug font-bold text-[#5c463a] max-sm:leading-[1.8]"
        >
          <GlossText text={n} />
        </p>
      ))}
    </div>
  );
}

// ── 手順 ──

type OnAnswer = (ok: boolean, text: string, answer: string) => void;

function Quiz({
  step,
  solved,
  onAnswer,
  wide,
}: {
  step: Extract<SeikatsuStep, { kind: "quiz" }>;
  solved: boolean;
  onAnswer: OnAnswer;
  wide: boolean;
}) {
  return (
    <>
      {(step.clock || step.icon) && (
        <div className="cream-box flex items-center justify-center gap-5 rounded-[1.4rem] py-2">
          {step.clock && <ClockFace time={step.clock} size={96} />}
          {step.icon && (
            <span aria-hidden className="text-6xl">
              <EmojiText text={step.icon} />
            </span>
          )}
        </div>
      )}
      <div className={wide ? "grid gap-3 sm:grid-cols-3" : "flex flex-col gap-3"}>
        {step.options.map((o, k) => (
          <button
            key={o.text}
            type="button"
            className="opt text-xl"
            disabled={solved}
            onClick={() => onAnswer(Boolean(o.correct), o.correct ? step.ok : step.ng, o.text)}
            data-testid={`seikatsu-opt-${k}`}
            data-correct={o.correct ? "1" : undefined}
          >
            <OptHand />
            <span className="min-w-0">
              <RubyText text={o.text} />
            </span>
          </button>
        ))}
      </div>
      <GlossChips texts={step.options.map((o) => o.text)} ask={step.ask} />
    </>
  );
}

function NumberStep({
  step,
  solved,
  onAnswer,
}: {
  step: Extract<SeikatsuStep, { kind: "number" }>;
  solved: boolean;
  onAnswer: OnAnswer;
}) {
  const [text, setText] = useState("");
  const check = () => {
    const r = checkNumber(step, text);
    onAnswer(
      r.ok,
      r.ok ? step.ok : r.fix === "number" ? t("seikatsu.numberOnly") : (r.fix ?? step.ng),
      text,
    );
  };
  return (
    <div className="flex items-center gap-2">
      <input
        inputMode="numeric"
        className="input min-h-12 min-w-0 flex-1 text-right text-2xl font-extrabold tabular-nums"
        value={text}
        disabled={solved}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing && text.trim() && !solved) check();
        }}
        aria-label={step.ask}
        data-testid="seikatsu-number"
      />
      <span className="text-xl font-extrabold">
        <RubyText text={step.unit} />
      </span>
      {!solved && (
        <button
          type="button"
          className="btn btn-primary min-h-12 px-6 text-lg"
          disabled={!text.trim()}
          onClick={check}
          data-testid="seikatsu-number-check"
        >
          <BtnIcon name="check" />
          <RubyText text={t("seikatsu.check")} />
        </button>
      )}
    </div>
  );
}

function FormStep({
  step,
  itemId,
  solved,
  onPass,
}: {
  step: Extract<SeikatsuStep, { kind: "form" }>;
  itemId: string;
  solved: boolean;
  onPass: () => void;
}) {
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(step.fields.map((f) => [f.id, step.values?.[f.id] ?? ""])),
  );
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<ShitsumonJudgeResult | null>(null);
  const [fails, setFails] = useState(0);
  const check = async () => {
    if (checking || solved) return;
    setChecking(true);
    const res = await judgeForm(useSettings.getState().geminiKey, step.context, step.fields, texts);
    setChecking(false);
    setResult(res);
    logAnswer({
      kind: "write",
      itemId,
      label: step.ask,
      answer: step.fields.map((f) => (texts[f.id] ?? "").trim()).join(" / "),
      result: res.passed ? "ok" : "ng",
      judge: res.source,
    });
    if (res.passed) onPass();
    else {
      setFails((n) => n + 1);
      playSfx("ng");
    }
  };
  return (
    <div className="cream-box flex flex-col gap-1 rounded-2xl p-3" data-testid="seikatsu-form">
      {step.fields.map((f) => (
        <RenrakuRow
          key={f.id}
          field={f}
          value={texts[f.id] ?? ""}
          disabled={solved}
          onChange={(v) => {
            setTexts((p) => ({ ...p, [f.id]: v }));
            if (result && !result.passed) setResult(null);
          }}
          onEnter={() => void check()}
          status={result?.items[f.id]?.status}
          testId="seikatsu"
        />
      ))}
      {!solved && fails >= TALK_STUCK_AFTER && (
        <StuckModel
          lines={step.fields.map((f) => step.model[f.id] ?? "")}
          onSkip={() => {
            setTexts((p) => ({ ...p, ...step.model }));
            onPass();
          }}
          testid="seikatsu"
        />
      )}
      {!solved && (
        <div className="flex flex-wrap items-center gap-3 pt-1">
          {checking && (
            <p className="flex-1 font-extrabold">
              <RubyText text={t("renraku.checking")} />
            </p>
          )}
          {!checking && result && (
            <RenrakuVerdict
              result={result}
              fields={step.fields}
              testId="seikatsu"
              failKey="seikatsu.formNg"
            />
          )}
          <button
            type="button"
            className="btn btn-primary ml-auto text-xl"
            disabled={checking || step.fields.some((f) => !(texts[f.id] ?? "").trim())}
            onClick={() => void check()}
            data-testid="seikatsu-send"
          >
            <BtnIcon name="check" />
            <RubyText text={t("seikatsu.check")} />
          </button>
        </div>
      )}
    </div>
  );
}
