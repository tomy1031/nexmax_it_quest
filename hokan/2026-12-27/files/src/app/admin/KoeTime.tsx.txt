import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { Empty, Ready, RosterList, Toggle } from "@/app/admin/jiko-parts";
import { JikoSession } from "@/app/admin/JikoSession";
import { AdminLoading, Picker } from "@/app/admin/parts";
import { useClassProgress } from "@/app/admin/use-class-data";
import { playSfx } from "@/lib/audio";
import { useAuth } from "@/lib/auth";
import { classmateLook } from "@/lib/classmates";
import { SKIT_STATUSES, speakById, SPEAKS } from "@/lib/homework";
import { fetchJikoRoster, useJikoSettings, type RosterPerson } from "@/lib/jiko/data";
import { hendySystem, KOE_SCENE, saveAnswerFn } from "@/lib/jiko/hendy";
import {
  countStatus,
  mergeRoster,
  nextSpeaker,
  setStatus,
  type JikoStatus,
  type JikoTurn,
} from "@/lib/jiko/rules";
import { countGrades, heardOf, setGrade, type KoeGrade, type KoeRecord } from "@/lib/koe";
import { loadKoeRecords, saveKoeRecord } from "@/lib/koe-records";
import { groupStudents } from "@/lib/progress-rules";
import { COHORTS, UNIVERSITIES } from "@/lib/school";
import { useSettings } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

type View = "ready" | "session" | "grade";

/** 評価の 名前と 色（スキットの 発表と 同じ。濃い 地に 白い 字）。 */
const GRADE_LABEL: Record<KoeGrade, UiKey> = {
  ok: "hw.stOk",
  again: "hw.stAgain",
  todo: "hw.stTodo",
};
const GRADE_COLOR: Record<KoeGrade, string> = { ok: "#1f7a4d", again: "#c2720c", todo: "#8b6953" };

/** 記録の 関数の 説明（英語。Gemini に わたす）。 */
const KOE_WHAT = "short speaking practice";

/**
 * 「声で 言う（1分）」（先生の 端末・管理者だけ。教室の 大きい 画面に 映す。docs/design/04_ことばと読む補助.md §14）。
 * 自己紹介タイムの 仕組みを 使い回す: 学生を 選ぶ（順番どおり・ランダム・名前を 押す）→ スタート →
 * ヘンディさんが 質問を 3つ 声で 聞く → 学生が マイクに 答える → 文字だけ 残す → 先生が「言えた／もう1回／まだ」を 付ける。
 * 中身は 学生 自身が した こと（決まった 答えを 覚えて 言う 形に しない）。文字起こしだけで 点を 付けない。声は 残さない。
 * Live が つながらない（キーが 無い・切れた）ときは、先生が 画面の 質問を 読む 形で 続ける（JikoSession の manual）。
 * 状態（まだ・終わった・スキップ・後日・欠席）は 自己紹介と 同じ。
 */
export function KoeTimeScreen() {
  const [, navigate] = useLocation();
  const isAdmin = useAuth((s) => s.isAdmin);
  const ready = useAuth((s) => s.ready && s.adminStatus !== "checking");
  return (
    <main
      className="bg-pastel-page flex h-full flex-col overflow-hidden"
      style={{
        backgroundImage: `url(${import.meta.env.BASE_URL}img/ui/bg-sky-clouds.webp)`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
      data-testid="koe-time"
    >
      {!ready ? (
        <div className="m-auto w-full max-w-sm p-5">
          <AdminLoading />
        </div>
      ) : isAdmin ? (
        <Koe onBack={() => navigate("/admin")} />
      ) : (
        <div className="grid h-full place-items-center p-6">
          <p
            className="glass-rainbow text-ink rounded-[26px] p-5 text-lg font-bold"
            data-testid="admin-denied"
          >
            <RubyText text={t("admin.notAdmin")} />
          </p>
        </div>
      )}
    </main>
  );
}

function Koe({ onBack }: { onBack: () => void }) {
  // 管理者の 画面の「宿題」から 開いた ときは、その クラスと 質問の セット（?u=AUPP&c=1&set=k9）
  const query = new URLSearchParams(window.location.search);
  const [university, setUniversity] = useState<string>(
    () => UNIVERSITIES.find((x) => x === query.get("u")) ?? UNIVERSITIES[0],
  );
  const [cohort, setCohort] = useState<number>(
    () => COHORTS.find((x) => x === Number(query.get("c"))) ?? COHORTS[0],
  );
  const [setId, setSetId] = useState<string>(
    () => speakById(query.get("set") ?? "")?.id ?? SPEAKS[0]?.id ?? "",
  );
  const speak = speakById(setId);
  const classKey = `${university}:${cohort}`;
  const progress = useClassProgress(university, cohort);
  const [rosterLoad, setRosterLoad] = useState<{ key: string; list: RosterPerson[] } | null>(null);
  const roster = rosterLoad?.key === classKey ? rosterLoad.list : null;
  const [records, setRecords] = useState<KoeRecord[]>([]);
  const [where, setWhere] = useState<"db" | "local">("db");
  const [loadedKey, setLoadedKey] = useState("");
  const loaded = loadedKey === `${classKey}:${setId}`;
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<View>("ready");
  const recordsRef = useRef<KoeRecord[]>([]);
  recordsRef.current = records;

  const settings = useJikoSettings();
  const apiKey = useSettings((s) => s.geminiKey);

  useEffect(() => {
    let gone = false;
    void fetchJikoRoster(university, cohort).then((r) => {
      if (!gone) setRosterLoad({ key: `${university}:${cohort}`, list: r ?? [] });
    });
    return () => {
      gone = true;
    };
  }, [university, cohort]);

  const people = useMemo<RosterPerson[]>(() => {
    const list = [...(roster ?? [])];
    const have = new Set(list.map((p) => p.id));
    if (progress.load?.state === "ok")
      for (const s of groupStudents(progress.load.rows))
        if (!have.has(s.id)) {
          have.add(s.id);
          list.push({ id: s.id, name: s.name, avatar: null });
        }
    return list;
  }, [roster, progress.load]);

  const peopleKey = people.map((p) => p.id).join(",");
  useEffect(() => {
    if (roster === null || !setId) return;
    let gone = false;
    void loadKoeRecords(
      classKey,
      setId,
      people.map((p) => p.id),
    ).then((got) => {
      if (gone) return;
      setWhere(got.where);
      setRecords(mergeRoster(people, got.records) as KoeRecord[]);
      setLoadedKey(`${classKey}:${setId}`);
    });
    return () => {
      gone = true;
    };
    // 名簿か セットが かわった ときだけ 読み直す
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classKey, setId, peopleKey, roster]);

  const update = useCallback(
    (id: string, fn: (r: KoeRecord) => KoeRecord) => {
      const cur = recordsRef.current;
      const old = cur.find((r) => r.id === id);
      if (!old) return;
      const rec = fn(old);
      if (rec === old) return;
      const all = cur.map((r) => (r.id === id ? rec : r));
      recordsRef.current = all;
      setRecords(all);
      void saveKoeRecord(classKey, setId, all, rec).then((w) => {
        if (w === "local") setWhere("local");
      });
    },
    [classKey, setId],
  );

  const select = (id: string | null) => {
    setSelected(id);
    // 話し 終わった 人は、答えと 評価の 画面（もう一度 話す ことも できる）
    const rec = recordsRef.current.find((r) => r.id === id);
    setView(rec?.status === "done" ? "grade" : "ready");
  };

  const pickNext = (how: "order" | "random") => {
    playSfx("card");
    select(nextSpeaker(records, how, Math.random, selected ?? undefined)?.id ?? null);
  };

  const onDone = (turns: JikoTurn[], live: boolean) => {
    playSfx("cheer");
    if (selected) update(selected, (r) => ({ ...setStatus(r, "done", new Date()), turns, live }));
    setView("grade");
  };

  const grade = (g: KoeGrade) => {
    if (!selected) return;
    playSfx("click");
    update(selected, (r) => setGrade(r, g, new Date()));
  };

  const current = records.find((r) => r.id === selected);
  const counts = countStatus(records);
  const grades = countGrades(records);
  const system = useMemo(
    () => hendySystem(settings.fixedReaction, KOE_SCENE),
    [settings.fixedReaction],
  );
  const saveFn = useMemo(() => saveAnswerFn(speak?.questions.length ?? 3, KOE_WHAT), [speak]);
  const hints = useMemo(
    () => Object.fromEntries((speak?.questions ?? []).map((q) => [q.id, q.hint])),
    [speak],
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-3">
      <header className="flex flex-wrap items-end gap-3">
        <h1 className="inline-flex items-center gap-2 rounded-full border-2 border-white bg-[linear-gradient(180deg,#4aa3c9,#2b7aa0)] px-5 py-2 text-2xl font-extrabold text-white shadow-[0_4px_0_#1d5874]">
          <span aria-hidden>🗣️</span>
          <RubyText text={t("koe.title")} />
        </h1>
        <Picker
          label={t("koe.pick")}
          value={setId}
          onChange={(v) => {
            setSetId(v);
            select(null);
          }}
          options={SPEAKS.map((k) => ({
            value: k.id,
            label: t("koe.option", { week: k.week, title: k.title }),
          }))}
          testid="koe-set"
        />
        <Picker
          label={t("settings.school")}
          value={university}
          onChange={(v) => {
            setUniversity(v);
            select(null);
          }}
          options={UNIVERSITIES.map((u) => ({ value: u, label: u }))}
          testid="koe-class-school"
        />
        <Picker
          label={t("settings.cohort")}
          value={String(cohort)}
          onChange={(v) => {
            setCohort(Number(v));
            select(null);
          }}
          options={COHORTS.map((c) => ({
            value: String(c),
            label: t("settings.cohortN", { n: c }),
          }))}
          testid="koe-class-cohort"
        />
        <Toggle
          on={settings.live}
          label="jiko.setLive"
          onClick={() => settings.set({ live: !settings.live })}
          testid="koe-set-live"
        />
        <span className="flex-1" />
        <button type="button" className="btn btn-ghost" onClick={onBack} data-testid="koe-back">
          <RubyText text={t("jiko.toAdmin")} />
        </button>
      </header>
      {(where === "local" || (settings.live && !apiKey.trim())) && (
        <div className="flex flex-wrap gap-2">
          {where === "local" && (
            <p
              className="rounded-xl bg-white/90 px-3 py-1 text-sm font-extrabold text-[#b45a0c]"
              data-testid="koe-local"
            >
              <RubyText text={t("hw.localNote")} />
            </p>
          )}
          {settings.live && !apiKey.trim() && (
            <p
              className="rounded-xl bg-white/90 px-3 py-1 text-sm font-extrabold text-[#b45a0c]"
              data-testid="koe-nokey"
            >
              <RubyText text={t("jiko.noKey")} />
            </p>
          )}
        </div>
      )}

      <div className="flex min-h-0 flex-1 gap-3">
        <aside className="glass-rainbow text-ink flex w-72 shrink-0 flex-col gap-2 rounded-[26px] p-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              className="btn btn-sky px-2 py-2"
              onClick={() => pickNext("order")}
              data-testid="koe-pick-order"
            >
              <RubyText text={t("jiko.pickOrder")} />
            </button>
            <button
              type="button"
              className="btn btn-coral px-2 py-2"
              onClick={() => pickNext("random")}
              data-testid="koe-pick-random"
            >
              <RubyText text={t("jiko.pickRandom")} />
            </button>
          </div>
          <p className="text-cocoa text-xs font-bold" data-testid="koe-counts">
            <RubyText
              text={t("jiko.counts", {
                done: counts.done,
                todo: counts.todo + counts.skip,
                later: counts.later + counts.absent,
              })}
            />
            <br />
            <RubyText text={t("hw.skitCount", grades)} />
          </p>
          <RosterList
            records={records}
            loaded={loaded}
            selected={selected}
            onSelect={select}
            extra={(r) =>
              r.grade ? (
                <span
                  className="shrink-0 rounded-full px-2 pt-1.5 pb-0.5 text-xs leading-tight font-extrabold text-white"
                  style={{ background: GRADE_COLOR[r.grade] }}
                  data-testid="koe-roster-grade"
                  data-grade={r.grade}
                >
                  <RubyText text={t(GRADE_LABEL[r.grade])} />
                </span>
              ) : null
            }
          />
        </aside>

        <section
          className="glass-rainbow text-ink flex min-h-0 min-w-0 flex-1 flex-col rounded-[26px] p-4"
          data-testid="koe-stage"
          data-view={view}
        >
          {!speak || !current ? (
            <Empty
              released="none"
              onOrder={() => pickNext("order")}
              onRandom={() => pickNext("random")}
            />
          ) : view === "session" ? (
            <JikoSession
              key={`${current.id}:${speak.id}`}
              name={current.name}
              hints={hints}
              apiKey={apiKey}
              useLive={settings.live}
              fixedReaction={settings.fixedReaction}
              questions={speak.questions}
              system={system}
              saveFn={saveFn}
              hintLabel="koe.hintLabel"
              hintNone="koe.hintNone"
              onDone={onDone}
              onCancel={() => setView("ready")}
            />
          ) : view === "grade" ? (
            <Grade
              rec={current}
              questions={speak.questions}
              onGrade={grade}
              onAgain={() => setView("session")}
              onNext={() => pickNext("order")}
            />
          ) : (
            <Ready
              key={current.id}
              name={current.name}
              avatar={classmateLook(
                {
                  id: current.id,
                  name: current.name,
                  gender: null,
                  avatar: people.find((p) => p.id === current.id)?.avatar ?? null,
                },
                { keepOutfit: true },
              )}
              status={current.status}
              hasPrep
              consent="koe.consent"
              startLabel="jiko.start"
              onStart={() => setView("session")}
              onStatus={(s: JikoStatus) => {
                playSfx("card");
                update(current.id, (r) => setStatus(r, s, new Date(), Date.now()));
              }}
            />
          )}
        </section>
      </div>
    </div>
  );
}

/** 話し 終わった あと: 質問ごとの 文字（点は 付けない）と、先生が 付ける「言えた／もう1回／まだ」。 */
function Grade({
  rec,
  questions,
  onGrade,
  onAgain,
  onNext,
}: {
  rec: KoeRecord;
  questions: readonly { id: string; ask: string }[];
  onGrade: (g: KoeGrade) => void;
  onAgain: () => void;
  onNext: () => void;
}) {
  const now = rec.grade ?? "todo";
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto" data-testid="koe-grade">
      <p className="text-3xl font-black">
        <RubyText text={t("koe.gradeTitle", { name: rec.name })} />
      </p>
      <p className="text-cocoa text-sm font-bold">
        <RubyText text={t("koe.gradeHelp")} />
      </p>
      <ol className="flex flex-col gap-2">
        {questions.map((q, i) => {
          const heard = heardOf(rec, q.id);
          return (
            <li
              key={q.id}
              className="flex flex-col gap-1 rounded-2xl border-2 border-[#e6d4b3] bg-white px-4 py-2"
              data-testid="koe-grade-q"
            >
              <span className="text-cocoa text-sm font-extrabold">
                {i + 1}. <RubyText text={q.ask} />
              </span>
              <span className="text-xl font-bold" data-testid="koe-grade-heard">
                {heard ? (
                  <RubyText text={heard} />
                ) : (
                  <span className="text-cocoa">
                    <RubyText text={t("koe.noTranscript")} />
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-2" data-testid="koe-grade-buttons">
        {SKIT_STATUSES.map((g) => (
          <button
            key={g}
            type="button"
            className={`rounded-full border-[3px] px-5 pt-3 pb-1.5 text-lg leading-tight font-extrabold ${now === g ? "text-white" : "bg-white text-[#4a3426]"}`}
            style={
              now === g
                ? { background: GRADE_COLOR[g], borderColor: GRADE_COLOR[g] }
                : { borderColor: GRADE_COLOR[g] }
            }
            aria-pressed={now === g}
            onClick={() => onGrade(g)}
            data-testid={`koe-grade-${g}`}
          >
            <RubyText text={t(GRADE_LABEL[g])} />
          </button>
        ))}
        <span className="flex-1" />
        <button
          type="button"
          className="btn btn-sky px-5 py-2.5"
          onClick={onAgain}
          data-testid="koe-again"
        >
          <RubyText text={t("koe.again")} />
        </button>
        <button
          type="button"
          className="btn btn-primary px-6 py-2.5 text-xl"
          onClick={onNext}
          data-testid="koe-next"
        >
          <RubyText text={t("jiko.clapNext")} />
        </button>
      </div>
    </div>
  );
}
