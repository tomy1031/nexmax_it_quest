import { useState } from "react";
import { OpenUntil } from "@/app/admin/OpenUntil";
import {
  saveAppSettings,
  saveListenUnlock,
  useAppSettings,
  validateAppSettings,
  type SaveResult,
} from "@/lib/app-settings";
import { t, type UiKey } from "@/lib/t";
import { validUnlockWord } from "@/lib/unlock-word";
import { BtnIcon } from "@/ui/BtnIcon";
import { RubyText } from "@/ui/RubyText";

/** 設定の タブ: 今日は ここまで（§4）と 先生の 名前と 聞く 練習の パスワード。 */
export function SettingsTab() {
  // DB の 値が あとから 届いたら、入れる 所を 作りなおす（はじめの 値のまま 上書きしないように）
  const loaded = useAppSettings((s) => s.loaded);
  return (
    <>
      <OpenUntil />
      <TeacherSection key={String(loaded)} />
      <UnlockSection />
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
          <BtnIcon name="save" />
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

/**
 * 聞く 練習（社長の 話）の パスワード（docs/design/16_社長の話.md §4）。
 * 50%に とどかない 学生も、先生が 伝えた パスワードを 入れると 絵を 選べる。DB には ハッシュだけ 置く。
 */
function UnlockSection() {
  const has = useAppSettings((s) => s.listenUnlock !== "");
  const [word, setWord] = useState("");
  const [state, setState] = useState<"idle" | "saving" | SaveResult>("idle");
  const ok = validUnlockWord(word);

  const save = async (value: string) => {
    setState("saving");
    const res = await saveListenUnlock(value);
    setState(res);
    if (res.ok) setWord("");
  };

  const message: UiKey | null =
    state === "idle" || state === "saving"
      ? null
      : state.ok
        ? "admin.saved"
        : state.reason === "invalid"
          ? "admin.unlockInvalid"
          : state.reason === "denied"
            ? "admin.errDenied"
            : state.reason === "missing"
              ? "admin.errMissing"
              : "admin.errNetwork";

  return (
    <section
      className="glass-rainbow text-ink flex flex-col gap-4 rounded-[26px] p-5"
      data-testid="admin-unlock"
    >
      <h2 className="text-xl font-extrabold">
        <RubyText text={t("admin.unlockTitle")} />
      </h2>
      <p className="text-cocoa font-bold">
        <RubyText text={t("admin.unlockHelp")} />
      </p>
      <p className="font-extrabold" data-testid="admin-unlock-status" data-has={has}>
        <RubyText text={has ? t("admin.unlockNow") : t("admin.unlockNone")} />
      </p>
      <label className="flex flex-col gap-1">
        <span className="font-bold">
          <RubyText text={t("admin.unlockInput")} />
        </span>
        <input
          className="input"
          value={word}
          onChange={(e) => setWord(e.target.value)}
          maxLength={20}
          data-testid="admin-unlock-input"
          autoComplete="off"
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn btn-primary"
          disabled={!ok || state === "saving"}
          onClick={() => void save(word)}
          data-testid="admin-unlock-save"
        >
          <BtnIcon name="save" />
          <RubyText text={state === "saving" ? t("admin.saving") : t("admin.unlockSave")} />
        </button>
        {has && (
          <button
            type="button"
            className="btn btn-sub"
            disabled={state === "saving"}
            onClick={() => void save("")}
            data-testid="admin-unlock-clear"
          >
            <BtnIcon name="trash" />
            <RubyText text={t("admin.unlockClear")} />
          </button>
        )}
        {message && (
          <span
            className={`font-extrabold ${message === "admin.saved" ? "text-[#157a4e]" : "text-[#c43a4b]"}`}
            data-testid="admin-unlock-message"
          >
            <RubyText text={t(message)} />
          </span>
        )}
      </div>
    </section>
  );
}
