import { useEffect, useRef, useState } from "react";
import type { Incident, IncidentDevice } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import {
  allTried,
  EMPTY_ISSUE,
  judgeIssue,
  parseIncidentMode,
  PRIORITIES,
  stepResults,
  type IssueFieldId,
  type IssueJudge,
  type IssueTexts,
  type Press,
  type Priority,
} from "@/lib/incident";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { resetMyIssues, saveMyIssue, TICKET_BOARDS } from "@/lib/tickets";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { VerdictBox } from "@/ui/hud/GitHubParts";
import { GH_ASK, GH_BOX, GH_BTN, GH_FRAME, GH_LABEL } from "@/ui/hud/github-style";
import { PriorityChip } from "@/ui/hud/TicketsPanel";

const DEVICE_LABEL: Record<IncidentDevice, UiKey> = { pc: "incident.pc", sp: "incident.sp" };
const DEVICE_ICON: Record<IncidentDevice, string> = { pc: "💻", sp: "📱" };
const PRIORITY_LABEL: Record<Priority, UiKey> = {
  high: "incident.priorityHigh",
  middle: "incident.priorityMiddle",
  low: "incident.priorityLow",
};
/** 4つの 欄の 名前（テストの 報告書と 同じ）。 */
const FIELD_LABEL: Record<Exclude<IssueFieldId, "title">, UiKey> = {
  where: "tester.fieldWhere",
  action: "tester.fieldAction",
  actual: "tester.fieldActual",
  expected: "tester.fieldExpected",
};

/**
 * 本番の エラー（障害）の 画面（台本の panel "incident"。docs/design/09_チケットと朝礼.md §8）。
 * 画面 いっぱいの パソコンに、お客さまの 本番の サイト（作り物）を 出す。上の ボタンで PCの 幅と スマホの 幅を 切りかえる。
 * - repro: 両方の 幅で「席を 予約する」を 押し、どんな ときに 起きるかを 答える（読む 確認なので 選択式）。
 * - issue: 題・4つの 欄・重要度の 理由を 自分で 書く（選択式に しない）。重要度は 選ぶ（決める だけ）。
 * - verify: 直った サイトで、両方の 幅で 押せる ことを 確かめる（直した 所の ほかも 見る）。
 * 判定は ぼかさない（不正解・不合格と 書き、直す ことを 1つ 添える）。何回でも やり直せる。
 */
export function IncidentPanel({ mode: rawMode, onDone }: { mode: string; onDone: () => void }) {
  const { incident, mode } = parseIncidentMode(rawMode);
  const [device, setDevice] = useState<IncidentDevice>("pc");
  const [presses, setPresses] = useState<Press[]>([]);
  const [done, setDone] = useState(false);
  const fixed = mode === "verify";

  const press = (ok: boolean) => {
    playSfx("click");
    setPresses((p) => [...p, { device, ok }]);
  };

  const ask =
    mode === "repro"
      ? incident.repro.ask
      : mode === "issue"
        ? incident.issue.ask
        : incident.verify.ask;

  return (
    <div
      className="scrim fade-in pointer-events-auto fixed inset-0 z-20 flex items-center justify-center p-1 sm:p-2"
      data-testid="incident"
      data-mode={mode}
      data-done={done}
    >
      <div className={`${GH_FRAME} h-full w-full`}>
        {/* パソコンの 上バー（右上の メニュー ボタンと 重ならない ように 右を あける） */}
        <header className="panel-header flex-wrap gap-2.5 py-2 sm:pr-36">
          <span
            className={`pill border-2 border-white/70 px-3 py-0.5 text-base leading-[1.9] ${fixed ? "pill-leaf" : "pill-coral"}`}
          >
            {fixed ? "🟢" : "🚨"} <RubyText text={t("incident.app")} />
          </span>
          <span className="rounded-full bg-white/20 px-3 py-0.5 text-base leading-[1.9] font-extrabold text-white">
            <RubyText text={t(`incident.step.${mode}` as UiKey)} />
          </span>
        </header>
        <p
          className="border-amber-btn/35 bg-amber-soft text-ink border-b-2 px-4 py-1 text-lg leading-[2] font-extrabold"
          role="status"
          data-testid="incident-lead"
        >
          👉 <RubyText text={ask} />
        </p>

        <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] gap-2 p-2">
          {/* 左: 本番の サイト（幅を 切りかえる） */}
          <section className="border-line-2 bg-paper flex min-h-0 flex-col overflow-hidden rounded-2xl border-2">
            <div className="border-line bg-paper-3 flex items-center gap-2 border-b-2 px-3 py-1.5">
              <span aria-hidden className="flex gap-1">
                <i className="bg-coral-btn h-3 w-3 rounded-full" />
                <i className="bg-sun h-3 w-3 rounded-full" />
                <i className="bg-leaf-btn h-3 w-3 rounded-full" />
              </span>
              <span className="text-cocoa bg-paper min-w-0 flex-1 truncate rounded-full px-3 py-0.5 text-sm font-bold">
                🔒 {incident.site.url}
              </span>
              {(["pc", "sp"] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={device === d}
                  className={`btn min-h-11 px-3 py-0.5 text-sm ${device === d ? "btn-teal ring-sun ring-[3px]" : "btn-sub"}`}
                  onClick={() => {
                    playSfx("click");
                    setDevice(d);
                  }}
                  data-testid={`incident-device-${d}`}
                >
                  {DEVICE_ICON[d]} <RubyText text={t(DEVICE_LABEL[d])} />
                </button>
              ))}
            </div>
            <div
              className={`min-h-0 flex-1 overflow-hidden ${device === "sp" ? "bg-paper-3 grid place-items-center p-2" : ""}`}
            >
              <div
                className={
                  device === "sp"
                    ? "border-cocoa-deep bg-paper relative h-full max-h-[560px] w-[300px] overflow-hidden rounded-[30px] border-[8px] shadow-[0_12px_26px_rgb(var(--shadow-rgb)/0.28)]"
                    : "relative h-full w-full overflow-hidden"
                }
                data-testid="incident-viewport"
                data-device={device}
              >
                <ProdSite
                  incident={incident}
                  narrow={device === "sp"}
                  fixed={fixed}
                  onPress={press}
                  key={device}
                />
              </div>
            </div>
          </section>

          {/* 右: する こと */}
          <section className="cream-box soft-scroll flex min-h-0 flex-col gap-2 overflow-y-auto rounded-2xl p-3">
            {mode === "issue" ? (
              <IssueForm incident={incident} onMade={() => setDone(true)} onDone={onDone} />
            ) : (
              <CheckSteps
                incident={incident}
                mode={mode}
                presses={presses}
                onSolved={() => setDone(true)}
                onDone={onDone}
              />
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

/** 作り物の 本番の サイト。narrow（スマホの 幅）で 直す 前は、クーポンの 帯の すきとおった 所が ボタンに 重なる。 */
function ProdSite({
  incident,
  narrow,
  fixed,
  onPress,
}: {
  incident: Incident;
  narrow: boolean;
  fixed: boolean;
  onPress: (ok: boolean) => void;
}) {
  const site = incident.site;
  const [open, setOpen] = useState(false);
  const reserve = (
    <button
      type="button"
      className={`bg-leaf-deep rounded-full font-extrabold text-white shadow-[0_3px_0_rgb(var(--shadow-rgb)/0.25)] transition hover:brightness-110 ${narrow ? "w-full py-2.5 text-lg" : "px-8 py-3 text-xl"}`}
      onClick={() => {
        setOpen(true);
        onPress(true);
      }}
      data-testid="prod-reserve"
    >
      📅 <RubyText text={site.button} />
    </button>
  );
  return (
    <div
      className="bg-leaf-soft text-ink relative flex h-full flex-col overflow-hidden"
      data-testid="prod-site"
      data-fixed={fixed}
    >
      <div className="bg-leaf-deep flex items-center justify-between gap-2 px-4 py-2 text-white">
        <p className="text-lg font-extrabold">
          🍵 <RubyText text={site.name} />
        </p>
        {narrow ? (
          <span aria-hidden className="text-2xl">
            ☰
          </span>
        ) : (
          <nav className="flex gap-3 text-base font-bold">
            {site.nav.map((n, i) => (
              <span key={i} className={i === site.nav.length - 1 ? "underline" : ""}>
                <RubyText text={n} />
              </span>
            ))}
          </nav>
        )}
      </div>
      <div
        className={`flex min-h-0 flex-1 flex-col gap-3 overflow-hidden p-4 ${narrow ? "pb-28" : ""}`}
      >
        <div className="from-leaf-soft to-leaf-btn/30 rounded-2xl bg-gradient-to-br p-4 text-center">
          <p className="text-5xl" aria-hidden>
            🍵
          </p>
          <p className="mt-1 text-xl leading-[2] font-extrabold">
            <RubyText text={site.hero} />
          </p>
          <p className="text-base leading-[2] font-bold">
            <RubyText text={site.lead} />
          </p>
          {!narrow && <div className="mt-2">{reserve}</div>}
        </div>
        <div className="bg-paper flex items-center gap-3 rounded-2xl p-3 shadow-sm">
          <span className="text-3xl" aria-hidden>
            📍
          </span>
          <p className="text-base leading-[2] font-bold">
            <RubyText text={site.shop} />
            <br />
            <RubyText text={site.hours} />
          </p>
        </div>
        <p className="text-cocoa mt-auto text-right text-sm font-bold">
          © Aoba · {fixed ? site.version.after : site.version.before}
        </p>
      </div>

      {/* スマホの 幅: 下に はりつく 予約の 帯と、クーポンの 帯 */}
      {narrow && (
        <>
          <div className="absolute inset-x-0 bottom-0 z-10 bg-white/95 p-3 shadow-[0_-4px_12px_rgba(0,0,0,0.08)]">
            {reserve}
          </div>
          <div
            className={`absolute inset-x-0 z-20 flex h-28 flex-col items-center ${fixed ? "pointer-events-none bottom-[72px] h-auto" : "bottom-0"}`}
            onClick={(e) => {
              // すきとおった 所を 押した とき（ボタンを 押した つもり）だけ。クーポンの 字は 押しても 何も しない
              if (!fixed && e.target === e.currentTarget) onPress(false);
            }}
            data-testid="prod-coupon"
          >
            <span className="bg-coral-btn pointer-events-auto mt-1 rounded-full px-4 py-1 text-sm font-extrabold text-white shadow">
              🎟️ <RubyText text={site.coupon} />
            </span>
          </div>
        </>
      )}

      {open && (
        <div
          className="scrim absolute inset-0 z-30 grid place-items-center p-3"
          data-testid="prod-form"
        >
          <div className="glass-light pop w-full max-w-xs rounded-2xl p-4">
            <p className="text-xl font-extrabold">
              📅 <RubyText text={site.form.title} />
            </p>
            <ul className="mt-1 text-base leading-[2] font-bold">
              {site.form.lines.map((l, i) => (
                <li key={i}>
                  <RubyText text={l} />
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="bg-leaf-deep mt-2 w-full rounded-full py-2 font-extrabold text-white"
              onClick={() => setOpen(false)}
              data-testid="prod-form-close"
            >
              <RubyText text={site.form.close} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** 再現（repro）と 確認（verify）: 手順の チェック。再現は さいごに「どんな ときに 起きるか」を 答える。 */
function CheckSteps({
  incident,
  mode,
  presses,
  onSolved,
  onDone,
}: {
  incident: Incident;
  mode: "repro" | "verify";
  presses: Press[];
  onSolved: () => void;
  onDone: () => void;
}) {
  const spec = mode === "repro" ? incident.repro : incident.verify;
  const results = stepResults(spec.steps, presses);
  const tried = allTried(results);
  const [picked, setPicked] = useState<number | null>(null);
  const q = incident.repro.question;
  const answered = mode === "repro" && picked !== null && q.options[picked]?.correct === true;
  const solved = mode === "verify" ? tried && results.every((r) => r === true) : answered;

  const fired = useRef(false);
  useEffect(() => {
    if (!solved || fired.current) return;
    fired.current = true;
    playSfx("ok");
    onSolved();
  }, [solved, onSolved]);

  return (
    <>
      <h3 className="text-xl leading-[1.9] font-extrabold">
        🔁 <RubyText text={t(mode === "repro" ? "incident.reproTitle" : "incident.verifyTitle")} />
      </h3>
      <p className="text-cocoa text-base leading-[1.9] font-bold">
        <RubyText text={spec.hint} />
      </p>
      <ol className="flex flex-col gap-1.5" data-testid="incident-steps">
        {spec.steps.map((s, i) => {
          const r = results[i];
          return (
            <li
              key={i}
              className="border-line bg-paper flex items-center gap-2 rounded-2xl border-2 px-3 py-1.5"
              data-testid={`incident-step-${i}`}
              data-result={r === null ? "" : r ? "ok" : "ng"}
            >
              <span className="text-2xl" aria-hidden>
                {DEVICE_ICON[s.device]}
              </span>
              <span className="min-w-0 flex-1 text-base leading-[2] font-extrabold">
                <RubyText text={s.text} />
              </span>
              <span
                className={`pill shrink-0 px-2.5 py-0.5 text-sm leading-[1.9] ${r === null ? "pill-cocoa" : r ? "pill-leaf" : "pill-coral"}`}
              >
                {r !== null && <span aria-hidden>{r ? "○" : "✕"}</span>}
                <RubyText
                  text={t(
                    r === null ? "incident.notYet" : r ? "incident.opened" : "incident.nothing",
                  )}
                />
              </span>
            </li>
          );
        })}
      </ol>
      {mode === "verify" && (
        <p className="text-cocoa text-sm font-bold">
          <RubyText text={incident.verify.note} />
        </p>
      )}

      {/* 再現: どんな ときに 起きるか（読む 確認。選択式で よい） */}
      {mode === "repro" && tried && (
        <div className="flex flex-col gap-1.5" data-testid="incident-question">
          <p className={`${GH_ASK} py-1 text-lg leading-[2] font-extrabold`}>
            <RubyText text={q.ask} />
          </p>
          <div className="flex flex-col gap-1.5">
            {q.options.map((o, i) => (
              <button
                key={i}
                type="button"
                disabled={answered}
                className={`card-btn min-h-12 rounded-2xl px-3 py-1 text-left text-lg leading-[2] font-extrabold ${picked === i ? "border-teal-btn bg-teal-soft" : ""}`}
                onClick={() => {
                  playSfx(o.correct ? "ok" : "ng");
                  setPicked(i);
                }}
                data-testid={`incident-option-${i}`}
              >
                <RubyText text={o.text} />
              </button>
            ))}
          </div>
          {picked !== null && (
            <VerdictBox ok={answered} data-testid="incident-verdict" data-ok={answered}>
              <RubyText text={answered ? q.ok : q.miss} />
            </VerdictBox>
          )}
        </div>
      )}

      {mode === "verify" && solved && (
        <VerdictBox ok data-testid="incident-verdict" data-ok="true">
          <RubyText text={incident.verify.done} />
        </VerdictBox>
      )}
      {solved && (
        <button
          type="button"
          className="btn btn-primary mt-auto min-h-12 self-end px-8 text-lg"
          onClick={onDone}
          data-testid="incident-next"
        >
          <RubyText text={t("ticket.next")} />
        </button>
      )}
    </>
  );
}

/** イシューを 書く（GitHub の New issue の 形。ボタンの 字は 本物と 同じ 英語）。 */
function IssueForm({
  incident,
  onMade,
  onDone,
}: {
  incident: Incident;
  onMade: () => void;
  onDone: () => void;
}) {
  const spec = incident.issue;
  const board = TICKET_BOARDS.find((b) => b.id === incident.board);
  const nickname = useGame((s) => s.profile.nickname);
  const [texts, setTexts] = useState<IssueTexts>(EMPTY_ISSUE);
  const [priority, setPriority] = useState<Priority | null>(null);
  const [res, setRes] = useState<IssueJudge | null>(null);
  const [made, setMade] = useState<number | null>(null);

  const edit = (id: keyof IssueTexts, v: string) => {
    setTexts((p) => ({ ...p, [id]: v }));
    setRes(null);
  };
  const filled = Object.values(texts).every((v) => v.trim().length > 0) && priority !== null;

  const submit = () => {
    const r = judgeIssue(spec, texts, priority);
    setRes(r);
    if (!r.passed) {
      playSfx("ng");
      return;
    }
    playSfx("ok");
    // 学生が 作った イシュー（チケットと プルリクエストの 画面が 番号と 本文を 読む）
    resetMyIssues();
    saveMyIssue({
      task: incident.id,
      screen: incident.site.page,
      title: texts.title.trim(),
      priority: priority ?? undefined,
      draft: {
        where: texts.where,
        action: texts.action,
        actual: texts.actual,
        expected: texts.expected,
      },
    });
    // 作り直した ので、学生の イシューは 1つ目（goal の 番号）
    setMade(board?.goal ?? 1);
    onMade();
  };

  const fixText = !res?.fix
    ? ""
    : res.fix === "priority"
      ? spec.priority.miss
      : res.fix === "why"
        ? spec.priority.why.fix
        : spec[res.fix].fix;

  if (made !== null)
    return (
      <div className="flex flex-col gap-2" data-testid="incident-made" data-no={made}>
        <VerdictBox ok>
          <RubyText text={t("issue.made", { no: made })} />
        </VerdictBox>
        <div className={`${GH_BOX} text-ink`}>
          <p className="bg-teal-btn flex flex-wrap items-center gap-x-2 px-3 py-0.5 text-base leading-[2] font-extrabold text-white">
            <span aria-hidden>🐙</span>
            <span>{board?.repo}</span>
            <span>· Issues</span>
          </p>
          <p className="flex flex-wrap items-center gap-2 px-3 py-1 text-lg leading-[2.2] font-extrabold">
            <RubyText text={texts.title.trim()} />
            <span className="text-cocoa font-bold">#{made}</span>
            <span className={`${GH_LABEL} pill-coral`}>bug</span>
            {priority && <PriorityChip priority={priority} />}
          </p>
          <p className="text-cocoa px-3 pb-1 text-base font-bold">
            👤 <RubyText text={nickname || t("ticket.you")} />
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary min-h-12 self-end px-8 text-lg"
          onClick={onDone}
          data-testid="incident-next"
        >
          <RubyText text={t("ticket.next")} />
        </button>
      </div>
    );

  const mark = (ok: boolean | undefined) =>
    res && ok !== undefined ? (
      <span className={`${ok ? "mark-ok" : "mark-ng"} stamp text-sm`}>{ok ? "○" : "✕"}</span>
    ) : (
      <span className="block w-6 shrink-0" />
    );

  return (
    <div className="flex flex-col gap-1.5" data-testid="incident-issue">
      <p className="bg-teal-btn flex flex-wrap items-center gap-x-2 rounded-2xl px-3 py-0.5 text-base leading-[2] font-extrabold text-white">
        <span aria-hidden>🐙</span>
        <span>{board?.repo}</span>
        <span>· New issue</span>
      </p>
      <p
        className={`${GH_ASK} py-1 text-base leading-[2] font-extrabold`}
        data-testid="incident-point"
      >
        🎯 <RubyText text={spec.point} />
      </p>
      {(["title", "where", "action", "actual", "expected"] as const).map((id) => (
        <label key={id} className="flex flex-col">
          <span className="flex items-center gap-1 text-base leading-[1.9] font-extrabold">
            {id === "title" ? (
              <RubyText text={t("incident.issueTitle")} />
            ) : (
              <RubyText text={t(FIELD_LABEL[id])} />
            )}
          </span>
          <span className="flex items-center gap-1">
            <input
              type="text"
              value={texts[id]}
              maxLength={60}
              onChange={(e) => edit(id, e.target.value)}
              className="input min-w-0 flex-1 px-3 py-1.5 text-base"
              data-testid={`incident-input-${id}`}
            />
            <span data-testid={`incident-item-${id}`} data-ok={res ? res.items[id] : ""}>
              {mark(res?.items[id])}
            </span>
          </span>
          <span className="text-cocoa text-sm leading-[2] font-bold">
            <RubyText text={t("mail.frame")} />
            {"："}
            <RubyText text={spec[id].frame} />
          </span>
        </label>
      ))}

      {/* 重要度（選ぶ）と 理由（書く） */}
      <div className="border-line-2 bg-paper/70 flex flex-col gap-1 rounded-2xl border-2 border-dashed p-2">
        <p className="text-base leading-[1.9] font-extrabold">
          <RubyText text={spec.priority.ask} />
        </p>
        <div className="flex items-center gap-1.5">
          {PRIORITIES.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={priority === p}
              className={`btn min-h-11 px-4 py-0.5 text-base ${priority === p ? "btn-teal ring-sun ring-[3px]" : "btn-sub"}`}
              onClick={() => {
                playSfx("click");
                setPriority(p);
                setRes(null);
              }}
              data-testid={`incident-priority-${p}`}
            >
              <RubyText text={t(PRIORITY_LABEL[p])} />
            </button>
          ))}
          <span data-testid="incident-item-priority" data-ok={res ? res.priority : ""}>
            {mark(res?.priority)}
          </span>
        </div>
        <p className="text-base leading-[1.9] font-extrabold">
          <RubyText text={spec.priority.why.ask} />
        </p>
        <span className="flex items-center gap-1">
          <input
            type="text"
            value={texts.why}
            maxLength={60}
            onChange={(e) => edit("why", e.target.value)}
            className="input min-w-0 flex-1 px-3 py-1.5 text-base"
            data-testid="incident-input-why"
          />
          <span data-testid="incident-item-why" data-ok={res ? res.why : ""}>
            {mark(res?.why)}
          </span>
        </span>
        <span className="text-cocoa text-sm leading-[2] font-bold">
          <RubyText text={t("mail.frame")} />
          {"："}
          <RubyText text={spec.priority.why.frame} />
        </span>
      </div>

      <div className="border-line bg-paper-3 sticky -bottom-3 -mx-3 -mb-3 flex flex-col border-t-2 px-3 pt-2 pb-3">
        {/* 不合格の 知らせは、送る ボタンの すぐ 上（下に 固定した 所）に 出す。下の 方に 置くと 見えない */}
        {res && !res.passed && (
          <VerdictBox
            ok={false}
            className="mb-1.5 py-1 text-base"
            data-testid="incident-verdict"
            data-ok="false"
            data-fix={res.fix ?? ""}
          >
            <p>
              <RubyText text={t("incident.fail")} />
            </p>
            <p>
              <RubyText text={t("mail.fixLabel")} />
              {"："}
              <GlossText text={fixText} />
            </p>
          </VerdictBox>
        )}
        <button
          type="button"
          className={`${GH_BTN} w-full`}
          disabled={!filled}
          onClick={submit}
          data-testid="incident-submit"
        >
          Submit new issue
        </button>
        {!filled && (
          <p className="text-cocoa text-center text-sm font-bold">
            <RubyText text={t("incident.fillAll")} />
          </p>
        )}
      </div>
    </div>
  );
}
