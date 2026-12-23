import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { kindOf, stageLabelOf } from "@/app/listen-labels";
import { AdminLoading, Card, Picker } from "@/app/admin/parts";
import type { ProgressLoad } from "@/app/admin/use-class-data";
import { playSfx } from "@/lib/audio";
import {
  countSkit,
  DICTATIONS,
  drawPairs,
  localDay,
  partLabels,
  setSkitStatus,
  shiftWeek,
  SKIT_STATUSES,
  skitById,
  SKITS,
  skitsUpTo,
  SPEAKS,
  SUMMARIES,
  testCode,
  type SkitPair,
  type SkitRecords,
  type SkitStatus,
} from "@/lib/homework";
import { practiceWeeks } from "@/lib/listening/practice";
import { loadHoliday, loadSkitRecords, saveHoliday, saveSkitRecord } from "@/lib/homework-records";
import { fetchJikoRoster, type RosterPerson } from "@/lib/jiko/data";
import { groupStudents } from "@/lib/progress-rules";
import { speakJa } from "@/lib/speak";
import { t, type UiKey } from "@/lib/t";
import { WORD_SETS } from "@/lib/word-sets";
import { RubyText } from "@/ui/RubyText";

/**
 * 管理者の 画面の「宿題」タブ（docs/design/04_ことばと読む補助.md §13）。教室の 大きい 画面に 映して 使う。
 * 1. テストの 番号: 単語 テスト・まとめの テストを 教室で 開く（学生は この 4けたを 入れた 日だけ 受けられる）。
 * 2. 書き取り: 今日の 3文を 読み上げる（学生は 紙に 書く。文は 押すまで かくす）。
 * 3. スキットの 発表: くじで ペアと 役を 決める・学生ごとに「言えた／もう1回／まだ」を 付ける。声は 残さない。
 * 4. 声で 言う（1分）: 質問の セットを 選んで、先生の 端末の 画面（/admin/koe）を 開く（§14）。
 * 0. 休みの 週: 選んだ 週から あとの テストと 発表を 1週 ずらして 出す（§15。週の 番号を 決め打ちに しない）。
 */
export function HomeworkTab({
  university,
  cohort,
  progress,
}: {
  university: string;
  cohort: number;
  progress: ProgressLoad | null;
}) {
  const classKey = `${university}:${cohort}`;
  const [holidayOf, setHolidayOf] = useState<{ key: string; week: number | null } | null>(null);
  const holiday = holidayOf?.key === classKey ? holidayOf.week : loadHoliday(classKey);
  const changeHoliday = (week: number | null) => {
    saveHoliday(classKey, week);
    setHolidayOf({ key: classKey, week });
  };
  return (
    <>
      <HolidayCard holiday={holiday} onChange={changeHoliday} />
      <TestCodeCard />
      <DictationCard holiday={holiday} />
      <ListenCard holiday={holiday} />
      <SkitCard university={university} cohort={cohort} progress={progress} holiday={holiday} />
      <KoeCard university={university} cohort={cohort} holiday={holiday} />
    </>
  );
}

// ── 0. 休みの 週 ──

/** 選べる 週（授業の 24週）。 */
const WEEKS = Array.from({ length: 24 }, (_, i) => i + 1);

function HolidayCard({
  holiday,
  onChange,
}: {
  holiday: number | null;
  onChange: (week: number | null) => void;
}) {
  return (
    <Card title={t("hw.holidayTitle")} help={t("hw.holidayHelp")} testid="admin-hw-holiday">
      <div className="flex flex-wrap items-end gap-3">
        <Picker
          label={t("hw.holidayPick")}
          value={holiday === null ? "" : String(holiday)}
          onChange={(v) => onChange(v ? Number(v) : null)}
          options={[
            { value: "", label: t("hw.holidayNone") },
            ...WEEKS.map((w) => ({ value: String(w), label: t("hw.holidayWeek", { n: w }) })),
          ]}
          testid="admin-hw-holiday-pick"
        />
        {holiday !== null && (
          <span
            className="pb-2 text-base font-extrabold text-[#b45a0c]"
            data-testid="admin-hw-holiday-note"
          >
            <RubyText text={t("hw.holidayNote", { n: holiday })} />
          </span>
        )}
      </div>
    </Card>
  );
}

// ── 1. テストの 番号 ──

const TESTS = [
  ...WORD_SETS.map((s) => ({
    id: s.id,
    label: t("hw.testOption", { n: s.test, label: s.label }),
  })),
  ...SUMMARIES.map((m) => ({
    id: m.id,
    label: t("wset.summaryTest", { n: m.test }),
  })),
];

function TestCodeCard() {
  const [id, setId] = useState(TESTS[0]?.id ?? "w1");
  const [skit, setSkit] = useState<string | null>(null);
  const day = localDay(new Date());
  const code = testCode(id, day);
  const summary = SUMMARIES.find((m) => m.id === id);
  return (
    <Card title={t("hw.codeTitle")} help={t("hw.codeHelp")} testid="admin-hw-code-card">
      <div className="flex flex-wrap items-end gap-4">
        <Picker
          label={t("hw.codePick")}
          value={id}
          onChange={(v) => {
            setId(v);
            setSkit(null);
          }}
          options={TESTS.map((x) => ({ value: x.id, label: x.label }))}
          testid="admin-hw-test"
        />
        <div className="flex flex-col items-center gap-1">
          <span className="text-cocoa text-sm font-bold">
            <RubyText text={t("hw.codeToday", { day })} />
          </span>
          <span
            className="rounded-2xl border-4 border-white bg-[#235d6e] px-6 py-2 text-6xl font-black tracking-[0.2em] text-white tabular-nums shadow-[0_4px_0_#163c47]"
            data-testid="admin-hw-code"
            data-code={code}
          >
            {code}
          </span>
        </div>
      </div>
      {summary && (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn btn-gold px-5 py-2.5"
            onClick={() => {
              playSfx("click");
              const list = skitsUpTo(summary.week);
              const pick = list[Math.floor(Math.random() * list.length)];
              setSkit(pick?.id ?? null);
            }}
            data-testid="admin-hw-skit-draw"
          >
            🎲 <RubyText text={t("hw.skitDraw")} />
          </button>
          {skit && (
            <span
              className="text-lg font-extrabold"
              data-testid="admin-hw-skit-drawn"
              data-skit={skit}
            >
              <RubyText text={t("skit.name", { title: skitById(skit)?.title ?? skit })} />
            </span>
          )}
        </div>
      )}
    </Card>
  );
}

// ── 2. 書き取り ──

function DictationCard({ holiday }: { holiday: number | null }) {
  const [id, setId] = useState(DICTATIONS[0]?.id ?? "");
  const [show, setShow] = useState(false);
  const d = DICTATIONS.find((x) => x.id === id);
  if (!d) return null;
  return (
    <Card title={t("hw.dictTitle")} help={t("hw.dictHelp")} testid="admin-hw-dict">
      <div className="flex flex-wrap items-end gap-3">
        <Picker
          label={t("hw.dictPick")}
          value={id}
          onChange={(v) => {
            setId(v);
            setShow(false);
          }}
          options={DICTATIONS.map((x) => ({
            value: x.id,
            label: t("hw.dictOption", { week: shiftWeek(x.week, holiday), from: x.from }),
          }))}
          testid="admin-hw-dict-pick"
        />
        <button
          type="button"
          className={`btn ${show ? "btn-sky" : "btn-sub"} px-4 py-2`}
          aria-pressed={show}
          onClick={() => setShow((v) => !v)}
          data-testid="admin-hw-dict-show"
        >
          <RubyText text={t(show ? "hw.dictHide" : "hw.dictShow")} />
        </button>
      </div>
      <ol className="flex flex-col gap-2">
        {d.lines.map((line, i) => (
          <li
            key={i}
            className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-[#e6d4b3] bg-white px-3 py-2"
            data-testid="admin-hw-dict-line"
          >
            <span className="text-2xl font-black tabular-nums">{i + 1}</span>
            <button
              type="button"
              className="btn btn-primary px-4 py-2"
              onClick={() => speakJa(line, { who: "nexmax" })}
              data-testid={`admin-hw-dict-speak-${i}`}
            >
              🔊 <RubyText text={t("hw.dictSpeak")} />
            </button>
            <button
              type="button"
              className="btn btn-sub px-4 py-2"
              onClick={() => speakJa(line, { who: "nexmax", rate: 0.7 })}
              data-testid={`admin-hw-dict-slow-${i}`}
            >
              🐢 <RubyText text={t("hw.dictSlow")} />
            </button>
            <span className="min-w-0 flex-1 text-xl leading-[2] font-extrabold">
              {show ? (
                <RubyText text={line} />
              ) : (
                <span className="text-cocoa" data-testid="admin-hw-dict-hidden">
                  <RubyText text={t("hw.dictHidden")} />
                </span>
              )}
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

// ── 2の つぎ. 聞く 練習（家で くり返す） ──

function ListenCard({ holiday }: { holiday: number | null }) {
  const weeks = practiceWeeks();
  const [week, setWeek] = useState(String(weeks[0]?.week ?? ""));
  const files = weeks.find((w) => String(w.week) === week)?.files ?? [];
  return (
    <Card title={t("hw.listenTitle")} help={t("hw.listenHelp")} testid="admin-hw-listen">
      <Picker
        label={t("hw.listenPick")}
        value={week}
        onChange={setWeek}
        options={weeks.map((w) => ({
          value: String(w.week),
          label: t("hw.holidayWeek", { n: shiftWeek(w.week, holiday) }),
        }))}
        testid="admin-hw-listen-pick"
      />
      <ul className="flex flex-col gap-2">
        {files.map((f) => (
          <li
            key={f.id}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border-2 border-[#e6d4b3] bg-white px-3 py-2"
            data-testid={`admin-hw-listen-${f.id}`}
          >
            <span className="text-lg leading-[2] font-extrabold">
              🎧 <RubyText text={f.title} />
            </span>
            <span className="rounded-full bg-[#6e5648] px-2.5 pt-2 pb-0.5 text-xs leading-tight font-extrabold text-white">
              <RubyText text={kindOf(f)} />
            </span>
            <span className="text-cocoa text-sm leading-[2] font-bold">
              <RubyText text={t("listenList.fromStage", { stage: stageLabelOf(f) })} />
            </span>
            <span className="text-cocoa w-full text-base leading-[2] font-bold">
              👂 <RubyText text={f.focus} />
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

// ── 3. スキットの 発表 ──

const STATUS_LABEL: Record<SkitStatus, UiKey> = {
  ok: "hw.stOk",
  again: "hw.stAgain",
  todo: "hw.stTodo",
};
/** 濃い 地に 白い 字（自己紹介の 状態の 色と そろえる）。 */
const STATUS_COLOR: Record<SkitStatus, string> = {
  ok: "#1f7a4d",
  again: "#c2720c",
  todo: "#8b6953",
};

function SkitCard({
  university,
  cohort,
  progress,
  holiday,
}: {
  university: string;
  cohort: number;
  progress: ProgressLoad | null;
  holiday: number | null;
}) {
  const classKey = `${university}:${cohort}`;
  const [skitId, setSkitId] = useState(SKITS[0]?.id ?? "");
  const [, navigate] = useLocation();
  const [roster, setRoster] = useState<RosterPerson[] | null>(null);
  const [load, setLoad] = useState<{ key: string; where: "db" | "local"; records: SkitRecords }>();
  const [pairs, setPairs] = useState<{ key: string; list: SkitPair[] } | null>(null);
  const skit = skitById(skitId);

  useEffect(() => {
    let gone = false;
    void fetchJikoRoster(university, cohort).then((r) => !gone && setRoster(r ?? []));
    return () => {
      gone = true;
    };
  }, [university, cohort]);

  const people = useMemo(() => {
    const list = [...(roster ?? [])];
    const have = new Set(list.map((p) => p.id));
    if (progress?.state === "ok")
      for (const s of groupStudents(progress.rows))
        if (!have.has(s.id)) {
          have.add(s.id);
          list.push({ id: s.id, name: s.name, avatar: null });
        }
    return list;
  }, [roster, progress]);
  const ids = useMemo(() => people.map((p) => p.id), [people]);
  const nameOf = (id: string | null) =>
    id === null ? t("hw.teacher") : (people.find((p) => p.id === id)?.name ?? "?");

  const loadKey = `${classKey}:${skitId}:${ids.join(",")}`;
  useEffect(() => {
    if (roster === null) return;
    let gone = false;
    void loadSkitRecords(classKey, skitId, ids).then((got) => {
      if (!gone) setLoad({ key: loadKey, ...got });
    });
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadKey, roster]);

  const records = load?.key === loadKey ? load.records : null;
  const counts = records ? countSkit(records, ids) : null;
  const drawn = pairs?.key === `${classKey}:${skitId}` ? pairs.list : null;

  const mark = (id: string, status: SkitStatus) => {
    if (!records || !load) return;
    playSfx("click");
    const next = setSkitStatus(records, id, status, new Date());
    setLoad({ ...load, records: next });
    void saveSkitRecord(classKey, skitId, next, id).then((where) =>
      setLoad((l) => (l && l.key === loadKey ? { ...l, where } : l)),
    );
  };

  return (
    <Card title={t("hw.skitTitle")} help={t("hw.skitHelp")} testid="admin-hw-skit">
      <div className="flex flex-wrap items-end gap-3">
        <Picker
          label={t("hw.skitPick")}
          value={skitId}
          onChange={setSkitId}
          options={SKITS.map((s) => ({
            value: s.id,
            label: t("hw.skitOption", {
              title: s.title,
              present: shiftWeek(s.present, holiday),
            }),
          }))}
          testid="admin-hw-skit-pick"
        />
        <button
          type="button"
          className="btn btn-gold px-5 py-2.5"
          disabled={ids.length === 0}
          onClick={() => {
            playSfx("click");
            setPairs({ key: `${classKey}:${skitId}`, list: drawPairs(ids) });
          }}
          data-testid="admin-hw-draw"
        >
          🎲 <RubyText text={t("hw.draw")} />
        </button>
        {/* 台本を 開く（印刷）。この クラスの 休みの 週で ずらした 週が 出る */}
        <button
          type="button"
          className="btn btn-ghost px-5 py-2.5"
          onClick={() => {
            playSfx("click");
            navigate(`/skits/${skitId}?class=${encodeURIComponent(classKey)}`);
          }}
          data-testid="admin-hw-skit-script"
        >
          🖨️ <RubyText text={t("hw.skitScript")} />
        </button>
        {counts && (
          <span className="text-cocoa pb-2 text-sm font-extrabold" data-testid="admin-hw-count">
            <RubyText text={t("hw.skitCount", counts)} />
          </span>
        )}
      </div>
      {skit?.teacherNote && (
        <p
          className="rounded-xl border-2 border-[#f2b632] bg-[#fffaf0] px-3 py-1.5 text-base font-extrabold"
          data-testid="admin-hw-skit-note"
        >
          <RubyText text={t("hw.skitNote", { note: skit.teacherNote })} />
        </p>
      )}
      {load?.where === "local" && (
        <p className="text-sm font-extrabold text-[#b45a0c]" data-testid="admin-hw-local">
          <RubyText text={t("hw.localNote")} />
        </p>
      )}

      {drawn && skit && (
        <ol className="grid grid-cols-1 gap-2 md:grid-cols-2" data-testid="admin-hw-pairs">
          {drawn.map((p, i) => (
            <li
              key={i}
              className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-[#f2b632] bg-[#fffaf0] px-3 py-2 text-base font-extrabold"
              data-testid="admin-hw-pair"
            >
              <span className="tabular-nums">{i + 1}.</span>
              {(["a", "b"] as const).map((part) => (
                <span key={part} className="flex items-center gap-1" data-part={part}>
                  <span>{nameOf(p[part])}</span>
                  <span
                    className={`rounded-full px-2 pt-2 pb-0.5 text-xs leading-tight text-white ${part === "a" ? "bg-[#2d6fb0]" : "bg-[#b0487a]"}`}
                  >
                    <RubyText text={partLabels(skit, part).join(t("skit.sep"))} />
                  </span>
                </span>
              ))}
            </li>
          ))}
        </ol>
      )}

      {records === null ? (
        <AdminLoading label="jiko.loading" />
      ) : people.length === 0 ? (
        <p className="text-cocoa font-bold">
          <RubyText text={t("jiko.rosterEmpty")} />
        </p>
      ) : (
        <ul className="flex flex-col gap-2" data-testid="admin-hw-records">
          {people.map((p) => {
            const st = records[p.id]?.status ?? "todo";
            return (
              <li
                key={p.id}
                className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-[#e6d4b3] bg-white px-3 py-2"
                data-testid="admin-hw-record"
                data-name={p.name}
                data-status={st}
              >
                <span className="min-w-28 text-lg font-extrabold">{p.name}</span>
                {SKIT_STATUSES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`rounded-full border-2 px-3 pt-2.5 pb-1 text-sm leading-tight font-extrabold ${st === s ? "text-white" : "bg-white text-[#4a3426]"}`}
                    style={
                      st === s
                        ? { background: STATUS_COLOR[s], borderColor: STATUS_COLOR[s] }
                        : { borderColor: STATUS_COLOR[s] }
                    }
                    aria-pressed={st === s}
                    onClick={() => mark(p.id, s)}
                    data-testid={`admin-hw-st-${s}`}
                  >
                    <RubyText text={t(STATUS_LABEL[s])} />
                  </button>
                ))}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

// ── 4. 声で 言う（1分） ──

function KoeCard({
  university,
  cohort,
  holiday,
}: {
  university: string;
  cohort: number;
  holiday: number | null;
}) {
  const [, navigate] = useLocation();
  const [id, setId] = useState(SPEAKS[0]?.id ?? "");
  const set = SPEAKS.find((k) => k.id === id);
  if (!set) return null;
  return (
    <Card title={t("koe.cardTitle")} help={t("koe.cardHelp")} testid="admin-hw-koe">
      <div className="flex flex-wrap items-end gap-3">
        <Picker
          label={t("koe.pick")}
          value={id}
          onChange={setId}
          options={SPEAKS.map((k) => ({
            value: k.id,
            label: t("koe.option", { week: shiftWeek(k.week, holiday), title: k.title }),
          }))}
          testid="admin-hw-koe-pick"
        />
        <button
          type="button"
          className="btn btn-primary px-5 py-2.5"
          onClick={() => {
            playSfx("click");
            navigate(
              `/admin/koe?set=${encodeURIComponent(id)}&u=${encodeURIComponent(university)}&c=${cohort}`,
            );
          }}
          data-testid="admin-hw-koe-open"
        >
          🗣️ <RubyText text={t("koe.open")} />
        </button>
      </div>
      <ol className="flex flex-col gap-1 text-lg font-bold" data-testid="admin-hw-koe-qs">
        {set.questions.map((q, i) => (
          <li key={q.id}>
            {i + 1}. <RubyText text={q.ask} />
          </li>
        ))}
      </ol>
    </Card>
  );
}
