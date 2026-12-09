import { useState } from "react";
import { useLocation } from "wouter";
import {
  saveAppSettings,
  useAppSettings,
  validateAppSettings,
  type SaveResult,
} from "@/lib/app-settings";
import { ClassProgress } from "@/app/admin/ClassProgress";
import { AdminHeading } from "@/app/admin/parts";
import { OpenUntil } from "@/app/admin/OpenUntil";
import { useAuth } from "@/lib/auth";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

/**
 * 管理者の画面（DB で管理者になっている人だけ。academy と同じ印 = profiles.is_admin）。
 * tomy さん 2026-11-23「DBで管理者の場合は管理者画面の表示を可能としたい」
 * 「今後のことについては○○先生から（現在は冨永先生、今後管理者の設定画面で設定可）」
 *
 * 画面を出すかどうかは、ここで isAdmin を見る。保存できるかどうかは DB の行の権限が決める（画面を ごまかしても書けない）。
 */
export function AdminScreen() {
  const [, navigate] = useLocation();
  const isAdmin = useAuth((s) => s.isAdmin);
  const ready = useAuth((s) => s.ready);
  // DB の値が あとから届いたら、入れる所を作りなおす（はじめの値のまま 上書きしないように）
  const loaded = useAppSettings((s) => s.loaded);

  return (
    <main className="bg-pastel-page soft-scroll h-full overflow-y-auto px-4 py-5 sm:px-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-5">
        <header className="flex items-center justify-between gap-3">
          <h1 className="text-ink text-[28px] leading-[1.7] font-extrabold drop-shadow-[0_2px_0_rgba(255,255,255,0.9)]">
            <RubyText text={t("admin.title")} />
          </h1>
          <button
            type="button"
            className="btn btn-ghost min-h-12 px-6 text-lg"
            onClick={() => navigate("/settings")}
            data-testid="admin-back"
          >
            <RubyText text={t("admin.back")} />
          </button>
        </header>
        {!ready ? null : isAdmin ? (
          <>
            <TeacherSection key={String(loaded)} />
            <ClassProgress />
            <OpenUntil />
          </>
        ) : (
          <div
            className="glass text-ink flex items-center gap-4 rounded-[28px] p-5 text-xl leading-[1.9] font-extrabold sm:p-6"
            data-testid="admin-denied"
          >
            <span
              aria-hidden
              className="bg-amber-btn grid h-10 w-10 shrink-0 place-items-center rounded-full text-xl leading-none font-black text-white"
            >
              !
            </span>
            <p>
              <RubyText text={t("admin.notAdmin")} />
            </p>
          </div>
        )}
      </div>
    </main>
  );
}

function TeacherSection() {
  const saved = useAppSettings();
  const [name, setName] = useState(saved.teacherName);
  const [reading, setReading] = useState(saved.teacherReading);
  const [state, setState] = useState<"idle" | "saving" | SaveResult>("idle");
  const bad = validateAppSettings({ teacherName: name, teacherReading: reading });

  const save = async () => {
    setState("saving");
    setState(await saveAppSettings({ teacherName: name, teacherReading: reading }));
  };

  const message: UiKey | null =
    state === "idle" || state === "saving"
      ? null
      : state.ok
        ? "admin.saved"
        : state.reason === "invalid"
          ? "admin.errInvalid"
          : state.reason === "denied"
            ? "admin.errDenied"
            : "admin.errNetwork";

  return (
    <section className="glass text-ink flex flex-col gap-3 rounded-[28px] p-5 sm:p-6">
      <AdminHeading title={t("admin.teacherTitle")} />
      <p className="text-cocoa leading-[1.9] font-bold">
        <RubyText text={t("admin.teacherHelp")} />
      </p>
      <div className="grid gap-x-5 gap-y-3 md:grid-cols-2">
        <label className="flex flex-col gap-1">
          <span className="text-lg leading-[1.9] font-extrabold">
            <RubyText text={t("admin.teacherName")} />
          </span>
          <input
            className="input h-13 text-lg"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={20}
            data-testid="admin-teacher-name"
            autoComplete="off"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-lg leading-[1.9] font-extrabold">
            <RubyText text={t("admin.teacherReading")} />
          </span>
          <input
            className="input h-13 text-lg"
            value={reading}
            onChange={(e) => setReading(e.target.value)}
            maxLength={30}
            data-testid="admin-teacher-reading"
            autoComplete="off"
          />
        </label>
      </div>
      {bad === null && (
        <div className="cream-box flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[20px] px-4 py-2.5">
          <span className="pill pill-amber px-3 py-0.5 text-sm leading-[1.75]">
            <RubyText text={t("admin.preview")} />
          </span>
          {/* 見本だけは、入れている途中の読みで ふりがなを出す（保存すると、アプリ全体の読みも かわる） */}
          <p className="text-ink text-xl leading-[2.2] font-bold">
            <RubyText
              text={t("admin.previewText", { teacher: name.trim() })}
              extra={[[name.trim(), reading.trim()]]}
            />
          </p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn btn-primary min-h-12 px-6 text-lg"
          disabled={bad !== null || state === "saving"}
          onClick={() => void save()}
          data-testid="admin-save"
        >
          <RubyText text={state === "saving" ? t("admin.saving") : t("admin.save")} />
        </button>
        {message && (
          <span
            className={`rounded-xl px-3 py-0.5 leading-[1.9] font-extrabold ${message === "admin.saved" ? "bg-leaf-soft text-leaf-deep" : "bg-coral-soft text-coral-deep"}`}
            data-testid="admin-message"
          >
            <RubyText text={t(message)} />
          </span>
        )}
        {bad !== null && (name || reading) && (
          <span className="bg-coral-soft text-coral-deep rounded-xl px-3 py-0.5 leading-[1.9] font-extrabold">
            <RubyText text={t("admin.errInvalid")} />
          </span>
        )}
      </div>
    </section>
  );
}
