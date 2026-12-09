import { useEffect, useState } from "react";
import { AdminHeading } from "@/app/admin/parts";
import { ADMIN_STAGES } from "@/app/admin/stages";
import { fetchOpenUntil, saveOpenUntil, useAppSettings, type SaveResult } from "@/lib/app-settings";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

/**
 * 今日は ここまで（docs/design/05_先生の画面.md §4）。ステージごとに「ここまで」の 場面を 選ぶ。
 * 保存は itquest_settings.open_until（{ "stage1": "s08-platform" }。選んで いない ステージは キーを 入れない）。
 */
export function OpenUntil() {
  // 画面を 開いた ときに 新しい 値を 読んでから、選ぶ 所を 出す
  const [initial, setInitial] = useState<Record<string, string> | null>(null);
  useEffect(() => {
    let alive = true;
    void fetchOpenUntil(4000).then((v) => {
      if (alive) setInitial(v ?? useAppSettings.getState().openUntil ?? {});
    });
    return () => {
      alive = false;
    };
  }, []);
  if (!initial) return null;
  return <OpenUntilForm initial={initial} />;
}

function OpenUntilForm({ initial }: { initial: Record<string, string> }) {
  const [value, setValue] = useState<Record<string, string>>(initial);
  const [state, setState] = useState<"idle" | "saving" | SaveResult>("idle");

  const pick = (stageId: string, sectionId: string) => {
    setState("idle");
    setValue((v) => {
      const next = { ...v };
      if (sectionId) next[stageId] = sectionId;
      else delete next[stageId];
      return next;
    });
  };

  const save = async () => {
    setState("saving");
    setState(await saveOpenUntil(value));
  };

  const message: UiKey | null =
    state === "idle" || state === "saving"
      ? null
      : state.ok
        ? "admin.saved"
        : state.reason === "denied"
          ? "admin.errDenied"
          : "admin.errNetwork";

  return (
    <section
      className="glass text-ink flex flex-col gap-3.5 rounded-[28px] p-5 sm:p-6"
      data-testid="admin-lock"
    >
      <AdminHeading title={t("admin.lockTitle")} />
      <p className="text-cocoa leading-[1.9] font-bold">
        <RubyText text={t("admin.lockHelp")} />
      </p>
      <div className="grid gap-x-5 gap-y-3 lg:grid-cols-2">
        {ADMIN_STAGES.map((st) => {
          const on = Boolean(value[st.id]);
          return (
            <label
              key={st.id}
              className={`flex flex-col gap-1 rounded-[20px] border-[1.5px] px-3.5 pt-1.5 pb-3 ${on ? "bg-teal-soft border-teal-btn/45" : "cream-box"}`}
            >
              <span className="leading-[1.9] font-extrabold">
                <RubyText text={st.label ? `${st.label}  ${st.title}` : st.title} />
              </span>
              <select
                className="input h-12 py-0 text-lg"
                value={value[st.id] ?? ""}
                onChange={(e) => pick(st.id, e.target.value)}
                data-testid={`admin-lock-${st.id}`}
              >
                <option value="">{t("admin.lockNone")}</option>
                {st.sections.map((s, i) => (
                  <option key={s.id} value={s.id}>
                    {`${i + 1}. ${s.title}`}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn btn-primary min-h-12 px-6 text-lg"
          disabled={state === "saving"}
          onClick={() => void save()}
          data-testid="admin-lock-save"
        >
          <RubyText text={state === "saving" ? t("admin.saving") : t("admin.save")} />
        </button>
        {message && (
          <span
            className={`rounded-xl px-3 py-0.5 leading-[1.9] font-extrabold ${message === "admin.saved" ? "bg-leaf-soft text-leaf-deep" : "bg-coral-soft text-coral-deep"}`}
            data-testid="admin-lock-message"
          >
            <RubyText text={t(message)} />
          </span>
        )}
      </div>
    </section>
  );
}
