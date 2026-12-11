import { useState } from "react";
import { OpenUntil } from "@/app/admin/OpenUntil";
import {
  saveAppSettings,
  useAppSettings,
  validateAppSettings,
  type SaveResult,
} from "@/lib/app-settings";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

/** 設定の タブ: 今日は ここまで（§4）と 先生の 名前。 */
export function SettingsTab() {
  // DB の 値が あとから 届いたら、入れる 所を 作りなおす（はじめの 値のまま 上書きしないように）
  const loaded = useAppSettings((s) => s.loaded);
  return (
    <>
      <OpenUntil />
      <TeacherSection key={String(loaded)} />
    </>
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
    <section className="glass-rainbow text-ink flex flex-col gap-4 rounded-[26px] p-5">
      <h2 className="text-xl font-extrabold">
        <RubyText text={t("admin.teacherTitle")} />
      </h2>
      <p className="text-cocoa font-bold">
        <RubyText text={t("admin.teacherHelp")} />
      </p>
      <label className="flex flex-col gap-1">
        <span className="font-bold">
          <RubyText text={t("admin.teacherName")} />
        </span>
        <input
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={20}
          data-testid="admin-teacher-name"
          autoComplete="off"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-bold">
          <RubyText text={t("admin.teacherReading")} />
        </span>
        <input
          className="input"
          value={reading}
          onChange={(e) => setReading(e.target.value)}
          maxLength={30}
          data-testid="admin-teacher-reading"
          autoComplete="off"
        />
      </label>
      {bad === null && (
        <div className="cream-box rounded-2xl p-3.5">
          <span className="text-cocoa text-sm font-extrabold">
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
          className="btn btn-primary"
          disabled={bad !== null || state === "saving"}
          onClick={() => void save()}
          data-testid="admin-save"
        >
          <RubyText text={state === "saving" ? t("admin.saving") : t("admin.save")} />
        </button>
        {message && (
          <span
            className={`font-extrabold ${message === "admin.saved" ? "text-[#157a4e]" : "text-[#c43a4b]"}`}
            data-testid="admin-message"
          >
            <RubyText text={t(message)} />
          </span>
        )}
        {bad !== null && (name || reading) && (
          <span className="font-extrabold text-[#c43a4b]">
            <RubyText text={t("admin.errInvalid")} />
          </span>
        )}
      </div>
    </section>
  );
}
