import { TitleLoginLink } from "@/app/TitleLoginLink";
import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { ItemsTab } from "@/app/admin/ItemsTab";
import { HomeworkTab } from "@/app/admin/HomeworkTab";
import { JikoTab } from "@/app/admin/JikoTab";
import { AdminLoading, Picker } from "@/app/admin/parts";
import { NippoTab } from "@/app/admin/NippoTab";
import { ProgressTab } from "@/app/admin/ProgressTab";
import { SettingsTab } from "@/app/admin/SettingsTab";
import { StageLayoutTab } from "@/app/admin/StageLayoutTab";
import { StudentsTab } from "@/app/admin/StudentsTab";
import { SummaryTab } from "@/app/admin/SummaryTab";
import { TextsTab } from "@/app/admin/TextsTab";
import { useClassAnswers, useClassProgress, type AnswersLoad } from "@/app/admin/use-class-data";
import { useAuth } from "@/lib/auth";
import { playerCount, type Period } from "@/lib/class-answers";
import { COHORTS, UNIVERSITIES } from "@/lib/school";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

/**
 * 管理者の画面（DB で管理者になっている人だけ。academy と同じ印 = profiles.is_admin）。
 * tomy さん 2026-11-23「DBで管理者の場合は管理者画面の表示を可能としたい」
 * tomy さん 2026-12-11「管理画面をしっかり作って生徒の回答状況を管理して授業の方針を決める参考にしたい」
 * → 上の「クラスを 選ぶ 帯」と 10の タブ（docs/design/05_先生の画面.md §8）。
 *
 * 画面を出すかどうかは、ここで isAdmin を見る。保存できるかどうかは DB の行の権限が決める（画面を ごまかしても書けない）。
 */
export function AdminScreen() {
  const [, navigate] = useLocation();
  const isAdmin = useAuth((s) => s.isAdmin);
  const ready = useAuth((s) => s.ready && s.adminStatus !== "checking");

  return (
    <main
      className="bg-pastel-page h-full overflow-y-auto px-4 py-6"
      style={{
        backgroundImage: `url(${import.meta.env.BASE_URL}img/ui/bg-sky-clouds.webp)`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundAttachment: "fixed",
      }}
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-4">
        <header className="flex items-center justify-between gap-3">
          <h1 className="inline-flex items-center gap-2 rounded-full border-2 border-white bg-[linear-gradient(180deg,#3aa5f0,#1979c8)] px-5 py-2 text-2xl font-extrabold text-white shadow-[0_4px_0_#105187]">
            <RubyText text={t("admin.title")} />
          </h1>
          <div className="flex flex-wrap items-center gap-2">
            {ready && isAdmin && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => navigate("/admin/offline")}
                data-testid="admin-offline-link"
              >
                <RubyText text={t("offline.open")} />
              </button>
            )}
            {ready && isAdmin && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => navigate("/admin/live-review")}
                data-testid="admin-live-review-link"
              >
                <RubyText text={t("admin.liveReviewOpen")} />
              </button>
            )}
            <button
              type="button"
              className="btn btn-sub"
              onClick={() => navigate("/settings")}
              data-testid="admin-back"
            >
              <RubyText text={t("admin.back")} />
            </button>
          </div>
        </header>
        {!ready ? (
          <div className="glass-rainbow rounded-[26px] p-5">
            <AdminLoading />
          </div>
        ) : isAdmin ? (
          <Teacher />
        ) : (
          <div
            className="glass-rainbow text-ink flex flex-col gap-3 rounded-[26px] p-5 text-lg font-bold"
            data-testid="admin-denied"
          >
            <p>
              <RubyText text={t("admin.notAdmin")} />
            </p>
            <TitleLoginLink />
          </div>
        )}
      </div>
    </main>
  );
}

type Tab =
  | "summary"
  | "students"
  | "items"
  | "texts"
  | "nippo"
  | "progress"
  | "jiko"
  | "homework"
  | "layout"
  | "settings";

const TABS: { id: Tab; label: UiKey }[] = [
  { id: "summary", label: "admin.tabSummary" },
  { id: "students", label: "admin.tabStudents" },
  { id: "items", label: "admin.tabItems" },
  { id: "texts", label: "admin.tabTexts" },
  // 授業の おわりの 日報だけを 1枚で 見る（docs/design/05_先生の画面.md §14）
  { id: "nippo", label: "admin.tabNippo" },
  { id: "progress", label: "admin.tabProgress" },
  // 入社式の 自己紹介タイム（docs/design/17_自己紹介.md）
  { id: "jiko", label: "jiko.tabTitle" },
  // 宿題（テストの 番号・スキットの 発表。docs/design/04_ことばと読む補助.md §13）
  { id: "homework", label: "hw.tabTitle" },
  // ステージの 並べ替えと 表示・非表示（05 §16。tomy さん 2026-12-27）
  { id: "layout", label: "admin.tabLayout" },
  { id: "settings", label: "admin.tabSettings" },
];

const ANSWER_TABS = new Set<Tab>(["summary", "students", "items", "texts", "nippo"]);

/** 答えを 読み直した ほうが よいか（読めなかった・1分より 前に 読んだ）。 */
function isStale(a: AnswersLoad): boolean {
  return a.state === "error" || Date.now() - a.at.getTime() > 60_000;
}

const PERIODS: { id: Period; label: UiKey }[] = [
  { id: "today", label: "admin.periodToday" },
  { id: "week", label: "admin.periodWeek" },
  { id: "all", label: "admin.periodAll" },
];

function Teacher() {
  const [university, setUniversity] = useState<string>(UNIVERSITIES[0]);
  const [cohort, setCohort] = useState<number>(COHORTS[0]);
  const [period, setPeriod] = useState<Period>("week");
  const [tab, setTab] = useState<Tab>("summary");
  const [itemStage, setItemStage] = useState<string | null>(null);
  const [itemOpen, setItemOpen] = useState<string | null>(null);

  const progress = useClassProgress(university, cohort);
  const answers = useClassAnswers(university, cohort, period);
  const players = useMemo(
    () =>
      playerCount(
        answers.load?.state === "ok" ? answers.load.rows : [],
        progress.load?.state === "ok" ? progress.load.rows : [],
      ),
    [answers.load, progress.load],
  );
  const readAt = answers.load?.state === "ok" ? answers.load.at : null;
  const full = answers.load?.state === "ok" && answers.load.full;

  // 答えの タブを 開いた ときに、少し 前（1分より 前）に 読んだ 分なら 読み直す（30秒ごとには 読まない）
  const openTab = (id: Tab) => {
    setTab(id);
    const a = answers.load;
    if (ANSWER_TABS.has(id) && a && isStale(a)) void answers.reload();
  };

  const reload = () => {
    void progress.reload();
    void answers.reload();
  };

  return (
    <>
      <section
        className="glass-rainbow text-ink flex flex-col gap-2 rounded-[26px] px-5 py-4"
        data-testid="admin-bar"
      >
        <div className="flex flex-wrap items-end gap-3">
          <Picker
            label={t("settings.school")}
            value={university}
            onChange={setUniversity}
            options={UNIVERSITIES.map((u) => ({ value: u, label: u }))}
            testid="admin-class-school"
          />
          <Picker
            label={t("settings.cohort")}
            value={String(cohort)}
            onChange={(v) => setCohort(Number(v))}
            options={COHORTS.map((c) => ({
              value: String(c),
              label: t("settings.cohortN", { n: c }),
            }))}
            testid="admin-class-cohort"
          />
          <div className="flex flex-col gap-1" role="radiogroup" aria-label={t("admin.period")}>
            <span className="text-sm font-bold">
              <RubyText text={t("admin.period")} />
            </span>
            <div className="seg">
              {PERIODS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={period === p.id}
                  onClick={() => setPeriod(p.id)}
                  data-testid={`admin-period-${p.id}`}
                >
                  <RubyText text={t(p.label)} />
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={reload}
            data-testid="admin-class-reload"
          >
            <RubyText text={t("admin.classReload")} />
          </button>
          {readAt && (
            <span className="text-cocoa pb-2 text-sm font-bold" data-testid="admin-class-updated">
              <RubyText
                text={t("admin.classUpdated", {
                  time: readAt.toLocaleTimeString("ja-JP", { hour12: false }),
                })}
              />
            </span>
          )}
        </div>
        <p className="text-cocoa text-xs font-bold">
          <RubyText text={t("admin.barHelp")} />
        </p>
        {full && (
          <p className="text-sm font-extrabold text-[#b45a0c]" data-testid="admin-answers-limit">
            <RubyText text={t("admin.answersLimit")} />
          </p>
        )}
      </section>

      <nav className="seg" role="tablist" aria-label={t("admin.title")} data-testid="admin-tabs">
        {TABS.map((x) => (
          <button
            key={x.id}
            type="button"
            role="tab"
            aria-selected={tab === x.id}
            onClick={() => openTab(x.id)}
            data-testid={`admin-tab-${x.id}`}
          >
            <RubyText text={t(x.label)} />
          </button>
        ))}
      </nav>

      <div role="tabpanel" data-testid={`admin-panel-${tab}`} className="flex flex-col gap-5">
        {tab === "summary" && (
          <SummaryTab
            answers={answers.load}
            progress={progress.load}
            now={progress.now}
            players={players}
            onOpenItem={(it) => {
              setItemStage(it.stageId);
              setItemOpen(it.key);
              setTab("items");
            }}
          />
        )}
        {tab === "students" && <StudentsTab answers={answers.load} progress={progress.load} />}
        {tab === "items" && (
          <ItemsTab
            answers={answers.load}
            stageId={itemStage}
            onStage={(id) => {
              setItemStage(id);
              setItemOpen(null);
            }}
            openKey={itemOpen}
            onOpen={setItemOpen}
          />
        )}
        {tab === "texts" && <TextsTab answers={answers.load} />}
        {tab === "nippo" && <NippoTab answers={answers.load} />}
        {tab === "progress" && (
          <ProgressTab
            load={progress.load}
            now={progress.now}
            university={university}
            cohort={cohort}
          />
        )}
        {tab === "jiko" && (
          <JikoTab
            key={`${university}:${cohort}`}
            university={university}
            cohort={cohort}
            progress={progress.load}
          />
        )}
        {tab === "homework" && (
          <HomeworkTab
            key={`${university}:${cohort}`}
            university={university}
            cohort={cohort}
            progress={progress.load}
          />
        )}
        {tab === "layout" && <StageLayoutTab />}
        {tab === "settings" && <SettingsTab />}
      </div>
    </>
  );
}
