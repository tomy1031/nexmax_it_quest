import { TitleLoginLink } from "@/app/TitleLoginLink";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { STATUS_COLOR, STATUS_LABEL } from "@/app/admin/jiko-labels";
import { JikoSession } from "@/app/admin/JikoSession";
import { AdminLoading, Picker } from "@/app/admin/parts";
import { useClassProgress } from "@/app/admin/use-class-data";
import { useAppSettings } from "@/lib/app-settings";
import { playSfx } from "@/lib/audio";
import { useAuth } from "@/lib/auth";
import { classmateLook } from "@/lib/classmates";
import {
  fetchJikoLive,
  fetchJikoRoster,
  fetchPrepRows,
  JIKO,
  loadJikoRecords,
  prepFromAnswers,
  publishJikoLive,
  saveJikoRecord,
  useJikoSettings,
  type RosterPerson,
} from "@/lib/jiko/data";
import {
  allSettled,
  countStatus,
  emptyPrep,
  isReleased,
  mergeRoster,
  nextSpeaker,
  prepCards,
  questionLines,
  RELEASE_TTL_MS,
  releaseAll,
  setStatus,
  type JikoPrep,
  type JikoRecord,
  type JikoStatus,
  type JikoTurn,
} from "@/lib/jiko/rules";
import type { ClassAnswerRow } from "@/lib/answers-rules";
import { groupStudents } from "@/lib/progress-rules";
import { COHORTS, UNIVERSITIES } from "@/lib/school";
import { useGame, useSettings } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { avatarPortrait } from "@/three/portrait";
import { JikoPrepForm } from "@/ui/jiko/JikoPrepForm";
import { RubyText } from "@/ui/RubyText";

/** 見本（先生が 自分で）の id。記録には 残さない。 */
const SAMPLE = "sample";

type View = "ready" | "prep" | "session" | "clap";

/**
 * 自己紹介タイム（先生の 端末・管理者だけ。教室の 大きい 画面に 映す。docs/design/17_自己紹介.md §3）。
 * 名簿 → 次の 人（順番どおり・ランダム・名前を 押す）→ スタート → ヘンディさんが 5つ 聞く → はくしゅ → 終わった。
 * 状態（まだ・終わった・スキップ・後日・欠席）を 先生が 切りかえる。全員 済むと「次へ 進む」（途中でも 押せる。残りは 後日）。
 */
export function JikoTimeScreen() {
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
      data-testid="jiko-time"
    >
      {!ready ? (
        <div className="m-auto w-full max-w-sm p-5">
          <AdminLoading />
        </div>
      ) : isAdmin ? (
        <Time onBack={() => navigate("/admin")} />
      ) : (
        <div className="grid h-full place-items-center p-6">
          <div
            className="glass-rainbow text-ink flex flex-col gap-3 rounded-[26px] p-5 text-lg font-bold"
            data-testid="admin-denied"
          >
            <p>
              <RubyText text={t("admin.notAdmin")} />
            </p>
            <TitleLoginLink />
          </div>
        </div>
      )}
    </main>
  );
}

/**
 * ストーリーの 中の 自己紹介タイム（先生＝管理者の 端末で、入社式の「自己紹介を おねがいします」の あと。
 * tomy さん 2026-12-15「自己紹介はストーリーの中で行うことです」。docs/design/17_自己紹介.md §3-1）。
 * 「次へ 進む」を 押すと、学生の 画面と いっしょに 先生の ストーリーも 続きへ 進む（onReleased）。
 * 「聞く 画面へ」で 閉じても、聞く 画面の ボタンから もう一度 開ける（onClose）。
 */
export function JikoTimeInStory({
  onReleased,
  onClose,
}: {
  onReleased: () => void;
  onClose: () => void;
}) {
  const university = useGame((s) => s.profile.university);
  const cohort = useGame((s) => s.profile.cohort);
  return (
    <div
      className="bg-pastel-page pointer-events-auto absolute inset-0 z-30 flex flex-col overflow-hidden"
      style={{
        backgroundImage: `url(${import.meta.env.BASE_URL}img/ui/bg-sky-clouds.webp)`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
      data-testid="jiko-time"
      data-where="story"
    >
      <Time
        onBack={onClose}
        backLabel="jiko.toListen"
        onReleased={onReleased}
        initialClass={{ university: university ?? "", cohort: cohort ?? 0 }}
      />
    </div>
  );
}

function Time({
  onBack,
  backLabel = "jiko.toAdmin",
  onReleased,
  initialClass,
}: {
  onBack: () => void;
  backLabel?: UiKey;
  /** 「次へ 進む」の あと（ストーリーの 中では 続きへ 進む）。 */
  onReleased?: () => void;
  /** はじめに 出す クラス（無ければ URL の ?u=AUPP&c=1）。 */
  initialClass?: { university: string; cohort: number };
}) {
  // 管理者の 画面の「自己紹介」タブから 開いた ときは、その クラス（?u=AUPP&c=1）。
  // ストーリーの 中では、先生の 設定の 学校と 期（無ければ はじめの クラス）
  const [university, setUniversity] = useState<string>(() => {
    const u = initialClass?.university || new URLSearchParams(window.location.search).get("u");
    return UNIVERSITIES.find((x) => x === u) ?? UNIVERSITIES[0];
  });
  const [cohort, setCohort] = useState<number>(() => {
    const c = initialClass?.cohort || Number(new URLSearchParams(window.location.search).get("c"));
    return COHORTS.find((x) => x === c) ?? COHORTS[0];
  });
  const classKey = `${university}:${cohort}`;
  const progress = useClassProgress(university, cohort);
  const [rosterLoad, setRosterLoad] = useState<{ key: string; list: RosterPerson[] } | null>(null);
  const roster = rosterLoad?.key === classKey ? rosterLoad.list : null;
  const [records, setRecords] = useState<JikoRecord[]>([]);
  const [where, setWhere] = useState<"db" | "local">("db");
  const [prepRows, setPrepRows] = useState<ClassAnswerRow[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<View>("ready");
  const [released, setReleased] = useState<"none" | "confirm" | "done" | "local">("none");
  const [loadedKey, setLoadedKey] = useState("");
  const loaded = loadedKey === classKey;
  const recordsRef = useRef<JikoRecord[]>([]);
  recordsRef.current = records;

  const settings = useJikoSettings();
  const apiKey = useSettings((s) => s.geminiKey);
  const teacher = useAppSettings((s) => s.teacherName);
  const myAvatar = useGame((s) => s.avatar);

  // 名簿（DB の 関数。無ければ 進み具合の 表の 学生）
  useEffect(() => {
    let gone = false;
    void fetchJikoRoster(university, cohort).then((r) => {
      if (!gone) setRosterLoad({ key: `${university}:${cohort}`, list: r ?? [] });
    });
    void fetchPrepRows(university, cohort).then((rows) => {
      if (!gone) setPrepRows(rows ?? []);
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

  // 記録（DB。無ければ この 端末）
  const peopleKey = people.map((p) => p.id).join(",");
  useEffect(() => {
    if (roster === null) return;
    let gone = false;
    void loadJikoRecords(
      classKey,
      people.map((p) => p.id),
    ).then((got) => {
      if (gone) return;
      setWhere(got.where);
      setRecords(mergeRoster(people, got.records));
      setLoadedKey(classKey);
    });
    return () => {
      gone = true;
    };
    // 名簿が かわった ときだけ 読み直す
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classKey, peopleKey, roster]);

  // 開いた ときに 自己紹介タイムを 始める（前の「次へ 進む」の 合図を 消す）
  useEffect(() => {
    void fetchJikoLive().then((got) => {
      if (!got.ok) {
        if (got.reason === "missing") setWhere("local");
        return;
      }
      const l = got.live;
      const old = !l.startedAt || Date.now() - Date.parse(l.startedAt) > RELEASE_TTL_MS;
      if (old || isReleased(l, Date.now()))
        void publishJikoLive({
          startedAt: new Date().toISOString(),
          releasedAt: null,
          speakerId: null,
          speakerName: "",
        });
    });
  }, []);

  const prepOf = useCallback(
    (id: string): { lines: Record<string, string>; cards: Record<string, string> } | null => {
      const rec = recordsRef.current.find((r) => r.id === id);
      if (rec?.prep) {
        const lines = questionLines(JIKO, rec.prep);
        return {
          lines: Object.fromEntries(JIKO.questions.map((q, i) => [q.id, lines[i] ?? ""])),
          cards: Object.fromEntries(
            Object.entries(prepCards(rec.prep)).filter((x): x is [string, string] => Boolean(x[1])),
          ),
        };
      }
      return prepFromAnswers(prepRows, id);
    },
    [prepRows],
  );

  const update = useCallback(
    (id: string, fn: (r: JikoRecord) => JikoRecord) => {
      const cur = recordsRef.current;
      const old = cur.find((r) => r.id === id);
      if (!old) return;
      const rec = fn(old);
      if (rec === old) return;
      const all = cur.map((r) => (r.id === id ? rec : r));
      recordsRef.current = all;
      setRecords(all);
      void saveJikoRecord(classKey, all, rec).then((w) => {
        if (w === "local") setWhere("local");
      });
    },
    [classKey],
  );

  const select = (id: string | null) => {
    setSelected(id);
    setView("ready");
    setReleased((r) => (r === "confirm" ? "none" : r));
    if (!id) {
      void publishJikoLive({
        speakerId: null,
        speakerName: "",
        food: null,
        place: null,
        like: null,
      });
      return;
    }
    const name = id === SAMPLE ? t("jiko.sampleName", { teacher }) : nameOf(id);
    const cards = id === SAMPLE ? {} : (prepOf(id)?.cards ?? {});
    void publishJikoLive({
      speakerId: id === SAMPLE ? null : id,
      speakerName: name,
      food: cards.food ?? null,
      place: cards.place ?? null,
      like: cards.like ?? null,
    });
  };

  const nameOf = (id: string) => records.find((r) => r.id === id)?.name ?? "?";

  const pickNext = (how: "order" | "random") => {
    playSfx("card");
    const next = nextSpeaker(records, how, Math.random, selected ?? undefined);
    select(next?.id ?? null);
  };

  const changeStatus = (id: string, status: JikoStatus) => {
    playSfx("card");
    update(id, (r) => setStatus(r, status, new Date(), Date.now()));
  };

  const start = () => {
    if (!selected) return;
    const rec = records.find((r) => r.id === selected);
    // 欠席だった 学生（準備も まだ）は、準備から
    if (selected !== SAMPLE && rec && !prepOf(selected)) {
      setView("prep");
      return;
    }
    setView("session");
  };

  const onSessionDone = (turns: JikoTurn[], live: boolean) => {
    playSfx("cheer");
    setView("clap");
    if (!selected || selected === SAMPLE) return;
    update(selected, (r) => ({ ...setStatus(r, "done", new Date()), turns, live }));
    void publishJikoLive({ speakerId: null, speakerName: "", food: null, place: null, like: null });
  };

  const release = async () => {
    if (released === "none" && !allSettled(records)) {
      setReleased("confirm");
      return;
    }
    const now = new Date();
    const after = releaseAll(recordsRef.current, now);
    const changed = after.filter((r, i) => r !== recordsRef.current[i]);
    recordsRef.current = after;
    setRecords(after);
    for (const r of changed) void saveJikoRecord(classKey, after, r);
    const res = await publishJikoLive({
      releasedAt: now.toISOString(),
      speakerId: null,
      speakerName: "",
    });
    playSfx("ok");
    setSelected(null);
    setView("ready");
    setReleased(res.ok ? "done" : "local");
    // ストーリーの 中では、「進みます」を 少し 見せてから 先生の ストーリーも 続きへ
    if (onReleased) window.setTimeout(onReleased, 1600);
  };

  const counts = countStatus(records);
  const settled = allSettled(records);
  const current = selected === SAMPLE ? null : records.find((r) => r.id === selected);
  const currentName = selected === SAMPLE ? t("jiko.sampleName", { teacher }) : current?.name;
  const avatarOf = (id: string) => {
    if (id === SAMPLE) return myAvatar;
    const p = people.find((x) => x.id === id);
    return classmateLook(
      { id, name: p?.name ?? "", gender: null, avatar: p?.avatar ?? null },
      { keepOutfit: true },
    );
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-3">
      <header className="flex flex-wrap items-end gap-3">
        <h1 className="inline-flex items-center gap-2 rounded-full border-2 border-white bg-[linear-gradient(180deg,#f0a14a,#d9772b)] px-5 py-2 text-2xl font-extrabold text-white shadow-[0_4px_0_#9c5214]">
          <span aria-hidden>🎤</span>
          <RubyText text={t("jiko.timeTitle")} />
        </h1>
        <Picker
          label={t("settings.school")}
          value={university}
          onChange={(v) => {
            setUniversity(v);
            select(null);
          }}
          options={UNIVERSITIES.map((u) => ({ value: u, label: u }))}
          testid="jiko-class-school"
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
          testid="jiko-class-cohort"
        />
        <Toggle
          on={settings.live}
          label="jiko.setLive"
          onClick={() => settings.set({ live: !settings.live })}
          testid="jiko-set-live"
        />
        <Toggle
          on={settings.fixedReaction}
          label="jiko.setFixed"
          onClick={() => settings.set({ fixedReaction: !settings.fixedReaction })}
          testid="jiko-set-fixed"
        />
        <span className="flex-1" />
        <button type="button" className="btn btn-ghost" onClick={onBack} data-testid="jiko-back">
          <RubyText text={t(backLabel)} />
        </button>
      </header>
      {(where === "local" || (settings.live && !apiKey.trim())) && (
        <div className="flex flex-wrap gap-2">
          {where === "local" && (
            <p
              className="rounded-xl bg-white/90 px-3 py-1 text-sm font-extrabold text-[#b45a0c]"
              data-testid="jiko-local"
            >
              <RubyText text={t("jiko.localNote")} />
            </p>
          )}
          {settings.live && !apiKey.trim() && (
            <p
              className="rounded-xl bg-white/90 px-3 py-1 text-sm font-extrabold text-[#b45a0c]"
              data-testid="jiko-nokey"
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
              data-testid="jiko-pick-order"
            >
              <RubyText text={t("jiko.pickOrder")} />
            </button>
            <button
              type="button"
              className="btn btn-coral px-2 py-2"
              onClick={() => pickNext("random")}
              data-testid="jiko-pick-random"
            >
              <RubyText text={t("jiko.pickRandom")} />
            </button>
          </div>
          <button
            type="button"
            className={`btn px-2 py-2 ${selected === SAMPLE ? "btn-gold" : "btn-sub"}`}
            onClick={() => select(SAMPLE)}
            data-testid="jiko-pick-sample"
          >
            <RubyText text={t("jiko.pickSample")} />
          </button>
          <p className="text-cocoa text-xs font-bold" data-testid="jiko-counts">
            <RubyText
              text={t("jiko.counts", {
                done: counts.done,
                todo: counts.todo + counts.skip,
                later: counts.later + counts.absent,
              })}
            />
          </p>
          <ul
            className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-1"
            data-testid="jiko-roster"
          >
            {!loaded && (
              <li className="text-cocoa text-sm font-bold">
                <AdminLoading label="jiko.loading" />
              </li>
            )}
            {loaded && records.length === 0 && (
              <li className="text-cocoa text-sm font-bold" data-testid="jiko-roster-empty">
                <RubyText text={t("jiko.rosterEmpty")} />
              </li>
            )}
            {records.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  className={`flex w-full items-center gap-2 rounded-2xl border-[3px] bg-white px-3 py-1.5 text-left transition ${selected === r.id ? "border-[#d9772b] shadow-[0_3px_0_#b45a0c]" : "border-transparent hover:border-[#f0b77a]"}`}
                  onClick={() => select(r.id)}
                  data-testid="jiko-roster-row"
                  data-status={r.status}
                  data-name={r.name}
                >
                  <span className="min-w-0 flex-1 truncate text-lg font-extrabold">{r.name}</span>
                  <span
                    className="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-extrabold text-white"
                    style={{ background: STATUS_COLOR[r.status] }}
                  >
                    <RubyText text={t(STATUS_LABEL[r.status])} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section
          className="glass-rainbow text-ink flex min-h-0 min-w-0 flex-1 flex-col rounded-[26px] p-4"
          data-testid="jiko-stage"
          data-view={view}
        >
          {!selected || !currentName ? (
            <Empty
              released={released}
              onOrder={() => pickNext("order")}
              onRandom={() => pickNext("random")}
            />
          ) : view === "prep" ? (
            <div className="grid min-h-0 flex-1 place-items-center overflow-y-auto">
              <JikoPrepForm
                initial={((): JikoPrep => {
                  const p = emptyPrep();
                  p.answers = { name: { a: currentName } };
                  return p;
                })()}
                doneLabel={t("jiko.prepToStart")}
                onDone={(p) => {
                  if (selected !== SAMPLE) update(selected, (r) => ({ ...r, prep: p }));
                  setView("session");
                }}
              />
            </div>
          ) : view === "session" ? (
            <JikoSession
              key={selected}
              name={currentName}
              hints={selected === SAMPLE ? null : (prepOf(selected)?.lines ?? null)}
              apiKey={apiKey}
              useLive={settings.live}
              fixedReaction={settings.fixedReaction}
              onDone={onSessionDone}
              onCancel={() => setView("ready")}
            />
          ) : view === "clap" ? (
            <Clap name={currentName} onNext={() => pickNext("order")} />
          ) : (
            <Ready
              key={selected}
              name={currentName}
              avatar={avatarOf(selected)}
              status={current?.status ?? null}
              hasPrep={selected === SAMPLE || Boolean(prepOf(selected))}
              onStart={start}
              onStatus={(s) => current && changeStatus(current.id, s)}
            />
          )}
        </section>
      </div>

      <footer className="flex items-center gap-3">
        {released === "confirm" && (
          <p
            className="rounded-xl bg-white/90 px-3 py-1.5 text-base font-extrabold text-[#b45a0c]"
            data-testid="jiko-release-confirm"
          >
            <RubyText text={t("jiko.releaseConfirm")} />
          </p>
        )}
        {(released === "done" || released === "local") && (
          <p
            className="rounded-xl bg-white/90 px-3 py-1.5 text-base font-extrabold text-[#1f7a4d]"
            data-testid="jiko-released"
          >
            <RubyText text={t(released === "done" ? "jiko.releasedDone" : "jiko.releasedLocal")} />
          </p>
        )}
        <span className="flex-1" />
        <button
          type="button"
          className={`btn min-h-14 px-7 text-xl ${settled || released === "confirm" ? "btn-primary" : "btn-sub"}`}
          onClick={() => void release()}
          disabled={records.length === 0}
          data-testid="jiko-release"
          data-settled={settled ? "true" : "false"}
        >
          <RubyText
            text={t(
              settled
                ? "jiko.releaseAll"
                : released === "confirm"
                  ? "jiko.releaseYes"
                  : "jiko.releaseEarly",
            )}
          />
        </button>
      </footer>
    </div>
  );
}

function Toggle({
  on,
  label,
  onClick,
  testid,
}: {
  on: boolean;
  label: UiKey;
  onClick: () => void;
  testid: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      className={`btn px-3 py-2 text-sm ${on ? "btn-sky" : "btn-sub"}`}
      onClick={onClick}
      data-testid={testid}
    >
      <span aria-hidden className="mr-1">
        {on ? "✓" : "—"}
      </span>
      <RubyText text={t(label)} />
    </button>
  );
}

function Empty({
  released,
  onOrder,
  onRandom,
}: {
  released: string;
  onOrder: () => void;
  onRandom: () => void;
}) {
  return (
    <div
      className="flex flex-1 flex-col items-center justify-center gap-5 text-center"
      data-testid="jiko-empty"
    >
      <span className="bob text-7xl" aria-hidden>
        {released === "done" || released === "local" ? "🎉" : "🎤"}
      </span>
      <p className="text-3xl font-extrabold">
        <RubyText
          text={t(
            released === "done" || released === "local" ? "jiko.emptyReleased" : "jiko.emptyPick",
          )}
        />
      </p>
      <div className="flex gap-3">
        <button type="button" className="btn btn-sky min-h-14 px-8 text-xl" onClick={onOrder}>
          <RubyText text={t("jiko.pickOrder")} />
        </button>
        <button type="button" className="btn btn-coral min-h-14 px-8 text-xl" onClick={onRandom}>
          <RubyText text={t("jiko.pickRandom")} />
        </button>
      </div>
    </div>
  );
}

/** 選ばれた 人（名前と キャラクターを 大きく）・状態の ボタン・スタート。 */
function Ready({
  name,
  avatar,
  status,
  hasPrep,
  onStart,
  onStatus,
}: {
  name: string;
  avatar: Parameters<typeof avatarPortrait>[0];
  status: JikoStatus | null;
  hasPrep: boolean;
  onStart: () => void;
  onStatus: (s: JikoStatus) => void;
}) {
  const [face, setFace] = useState<string | null>(null);
  useEffect(() => {
    let gone = false;
    avatarPortrait(avatar)
      .then((url) => {
        if (!gone) setFace(url);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
    };
    // 人が かわった ときだけ（key で 作り直す）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div
      className="flex flex-1 flex-col items-center justify-center gap-3"
      data-testid="jiko-ready"
    >
      <div className="pop flex items-center gap-6">
        <div className="grid h-44 w-44 place-items-center overflow-hidden rounded-full border-[6px] border-white bg-[#fff1dc] shadow-xl">
          {face ? (
            <img
              src={face}
              alt=""
              className="h-full w-full object-cover"
              data-testid="jiko-ready-face"
            />
          ) : (
            <span className="text-7xl" aria-hidden>
              🙂
            </span>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-6xl font-black" data-testid="jiko-ready-name">
            {name}
          </p>
          <p className="text-2xl font-extrabold text-[#b45a0c]">
            <RubyText text={t("jiko.readyCall")} />
          </p>
        </div>
      </div>
      <p
        className="rounded-xl bg-white/90 px-4 py-1.5 text-lg font-extrabold"
        data-testid="jiko-consent"
      >
        <span aria-hidden className="mr-1">
          🔴
        </span>
        <RubyText text={t("jiko.consent")} />
      </p>
      <button
        type="button"
        className="btn btn-primary min-h-16 px-12 text-3xl"
        onClick={onStart}
        data-testid="jiko-start"
      >
        <RubyText text={t(hasPrep ? "jiko.start" : "jiko.startPrep")} />
      </button>
      {status && (
        <div
          className="flex flex-wrap items-center justify-center gap-2"
          data-testid="jiko-status-buttons"
        >
          <span className="text-cocoa text-sm font-extrabold">
            <RubyText text={t("jiko.statusNow", { status: t(STATUS_LABEL[status]) })} />
          </span>
          {(["skip", "later", "absent", "todo"] as const)
            .filter((s) => s !== status)
            .map((s) => (
              <button
                key={s}
                type="button"
                className="btn px-3 py-1.5 text-sm text-white"
                style={{ background: STATUS_COLOR[s] }}
                onClick={() => onStatus(s)}
                data-testid={`jiko-status-${s}`}
              >
                <RubyText text={t(`jiko.to_${s}` as UiKey)} />
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

/** 5つ 答えた あとの はくしゅの 画面。 */
function Clap({ name, onNext }: { name: string; onNext: () => void }) {
  return (
    <div
      className="relative flex flex-1 flex-col items-center justify-center gap-4 overflow-hidden text-center"
      data-testid="jiko-clap"
    >
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        {Array.from({ length: 18 }, (_, i) => (
          <span
            key={i}
            className="jiko-confetti absolute text-3xl"
            style={{ left: `${(i * 53) % 100}%`, animationDelay: `${(i % 6) * 0.25}s` }}
          >
            {["🎉", "👏", "🌸", "✨"][i % 4]}
          </span>
        ))}
      </div>
      <span className="pop text-8xl" aria-hidden>
        👏
      </span>
      <p className="pop text-6xl font-black text-[#d9772b]">
        <RubyText text={t("jiko.clap")} />
      </p>
      <p className="text-3xl font-extrabold">
        <RubyText text={t("jiko.clapThanks", { name })} />
      </p>
      <button
        type="button"
        className="btn btn-primary min-h-14 px-10 text-2xl"
        onClick={onNext}
        data-testid="jiko-clap-next"
      >
        <RubyText text={t("jiko.clapNext")} />
      </button>
    </div>
  );
}
