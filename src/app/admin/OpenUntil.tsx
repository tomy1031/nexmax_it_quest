import { useEffect, useState } from "react";
import { ADMIN_STAGES } from "@/app/admin/stages";
import { AREA_OPEN_VALUE, AREAS, areaOpenKey } from "@/app/stage-order";
import {
  fetchOpenUntil,
  patchOpenUntil,
  useAppSettings,
  type SaveResult,
} from "@/lib/app-settings";
import { t, type UiKey } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { RubyText } from "@/ui/RubyText";

/**
 * 今日は ここまで（docs/design/05_先生の画面.md §4）。ステージごとに「ここまで」の 場面を 選ぶ。
 * 保存は itquest_settings.open_until（{ "stage1": "s08-platform" }。選んで いない ステージは キーを 入れない）。
 * 同じ 所で、授業で 使う エリアを 開ける（{ "area-protect": "open" }。05 §13。src/app/stage-order.ts の classOpenAreas）。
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
  const [touched, setTouched] = useState<Record<string, true>>({});
  const [state, setState] = useState<"idle" | "saving" | SaveResult>("idle");

  const pick = (stageId: string, sectionId: string) => {
    setState("idle");
    setTouched((v) => ({ ...v, [stageId]: true }));
    setValue((v) => {
      const next = { ...v };
      if (sectionId) next[stageId] = sectionId;
      else delete next[stageId];
      return next;
    });
  };

  const toggleArea = (key: string, on: boolean) => {
    setState("idle");
    setTouched((v) => ({ ...v, [key]: true }));
    setValue((v) => {
      const next = { ...v };
      if (on) next[key] = AREA_OPEN_VALUE;
      else delete next[key];
      return next;
    });
  };

  const save = async () => {
    setState("saving");
    // この 画面で 変えた キーだけを 書く（ステージの 並びの 設定を 前の 値に もどさない）
    const patch: Record<string, string | null> = {};
    for (const k of Object.keys(touched)) patch[k] = value[k] ?? null;
    setState(await patchOpenUntil(patch));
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
      className="glass-rainbow text-ink flex flex-col gap-4 rounded-[26px] p-5"
      data-testid="admin-lock"
    >
      <h2 className="text-xl font-extrabold">
        <RubyText text={t("admin.lockTitle")} />
      </h2>
      <p className="text-cocoa font-bold">
        <RubyText text={t("admin.lockHelp")} />
      </p>
      {/* 授業で エリアを 開く（前の エリアを 終えて いない 学生も 入れる） */}
      <fieldset className="flex flex-col gap-2" data-testid="admin-area-open">
        <legend className="mb-1 text-lg font-extrabold">
          <RubyText text={t("admin.areaOpenTitle")} />
        </legend>
        <p className="text-cocoa text-sm font-bold">
          <RubyText text={t("admin.areaOpenHelp")} />
        </p>
        <div className="flex flex-wrap gap-2">
          {AREAS.map((a) => {
            const key = areaOpenKey(a.id);
            const on = value[key] === AREA_OPEN_VALUE;
            return (
              <label
                key={a.id}
                className={`flex cursor-pointer items-center gap-2 rounded-2xl border-2 px-3 py-2 font-bold ${on ? "border-[#1f9b6c] bg-[#e6f7ef]" : "border-white/80 bg-white/70"}`}
              >
                <input
                  type="checkbox"
                  className="h-5 w-5 accent-[#1f9b6c]"
                  checked={on}
                  onChange={(e) => toggleArea(key, e.target.checked)}
                  data-testid={`admin-area-open-${a.id}`}
                />
                <RubyText text={`${t(a.badgeKey)}  ${t(a.subKey)}`} />
              </label>
            );
          })}
        </div>
      </fieldset>
      {/* ステージが 多いので 2列に 並べる（場面の 名前の 高さが ちがっても 選ぶ 所は 下で そろう） */}
      <div className="grid gap-x-5 gap-y-3 md:grid-cols-2">
        {ADMIN_STAGES.map((st) => (
          <label key={st.id} className="flex min-w-0 flex-col justify-end gap-1">
            <span className="font-bold">
              <RubyText text={st.label ? `${st.label}  ${st.title}` : st.title} />
            </span>
            <select
              className="input py-2"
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
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn btn-primary"
          disabled={state === "saving"}
          onClick={() => void save()}
          data-testid="admin-lock-save"
        >
          <BtnIcon name="save" />
          <RubyText text={state === "saving" ? t("admin.saving") : t("admin.save")} />
        </button>
        {message && (
          <span
            className={`font-extrabold ${message === "admin.saved" ? "text-[#157a4e]" : "text-[#c43a4b]"}`}
            data-testid="admin-lock-message"
          >
            <RubyText text={t(message)} />
          </span>
        )}
      </div>
    </section>
  );
}
