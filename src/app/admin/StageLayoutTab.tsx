import { useEffect, useMemo, useState } from "react";
import {
  AREA_DEFS,
  AREA_MAX,
  stageLayoutEntries,
  stageLayoutOf,
  stageListOf,
  STAGE_ORDER,
} from "@/app/stage-order";
import {
  fetchOpenUntil,
  patchOpenUntil,
  useAppSettings,
  type SaveResult,
} from "@/lib/app-settings";
import { t, type UiKey } from "@/lib/t";
import type { AreaTheme } from "@/three/town-layout";
import { AdminLoading } from "@/app/admin/parts";
import { BtnIcon } from "@/ui/BtnIcon";
import { RubyText } from "@/ui/RubyText";

/**
 * ステージの 並びと 表示（docs/design/05_先生の画面.md §16。tomy さん 2026-12-27）。
 * エリアごとに、上へ・下へ・ほかの エリアへ 動かす。1つずつ「見せる・隠す」を 決める。
 * 保存は「今日は ここまで」と 同じ 欄（DB の 列を 足さない。src/app/stage-order.ts の stageLayoutOf）。
 */
export function StageLayoutTab() {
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
  if (!initial)
    return (
      <section className="glass-rainbow rounded-[26px] p-5">
        <AdminLoading />
      </section>
    );
  return <LayoutForm initial={initial} />;
}

const NODES = new Map(STAGE_ORDER.map((n) => [n.save, n]));

interface Draft {
  hidden: ReadonlySet<string>;
  areas: Record<AreaTheme, string[]>;
}

const draftOf = (openUntil: Record<string, string>): Draft => {
  const layout = stageLayoutOf(openUntil);
  return { hidden: layout.hidden, areas: stageListOf(layout) };
};

function LayoutForm({ initial }: { initial: Record<string, string> }) {
  const [draft, setDraft] = useState<Draft>(() => draftOf(initial));
  const [state, setState] = useState<"idle" | "saving" | SaveResult>("idle");
  const change = (next: Draft) => {
    setState("idle");
    setDraft(next);
  };

  const move = (area: AreaTheme, i: number, by: -1 | 1) => {
    const list = [...draft.areas[area]];
    const [id] = list.splice(i, 1);
    list.splice(i + by, 0, id!);
    change({ ...draft, areas: { ...draft.areas, [area]: list } });
  };
  const moveTo = (from: AreaTheme, to: AreaTheme, id: string) => {
    if (from === to) return;
    change({
      ...draft,
      areas: {
        ...draft.areas,
        [from]: draft.areas[from].filter((x) => x !== id),
        [to]: [...draft.areas[to], id],
      },
    });
  };
  const toggle = (id: string) => {
    const hidden = new Set(draft.hidden);
    if (!hidden.delete(id)) hidden.add(id);
    change({ ...draft, hidden });
  };

  // 仕事が 1つも 見えないと、学生の 地図に 次に 遊ぶ 所が 無く なる
  const noWork = useMemo(
    () => !STAGE_ORDER.some((n) => n.road === "work" && !draft.hidden.has(n.save)),
    [draft.hidden],
  );

  const save = async () => {
    setState("saving");
    setState(await patchOpenUntil(stageLayoutEntries(draft)));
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
      data-testid="admin-layout"
    >
      <h2 className="text-xl font-extrabold">
        <RubyText text={t("admin.layoutTitle")} />
      </h2>
      <p className="text-cocoa font-bold">
        <RubyText text={t("admin.layoutHelp")} />
      </p>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {AREA_DEFS.map((a) => (
          <AreaCard
            key={a.id}
            area={a}
            draft={draft}
            onMove={move}
            onMoveTo={moveTo}
            onToggle={toggle}
          />
        ))}
      </div>
      <div className="sticky bottom-2 z-10 flex flex-wrap items-center gap-3 rounded-2xl bg-white/95 p-3 shadow-md">
        <button
          type="button"
          className="btn btn-primary"
          disabled={state === "saving" || noWork}
          onClick={() => void save()}
          data-testid="admin-layout-save"
        >
          <BtnIcon name="save" />
          <RubyText text={state === "saving" ? t("admin.saving") : t("admin.save")} />
        </button>
        <button
          type="button"
          className="btn btn-sub"
          onClick={() => change(draftOf({}))}
          data-testid="admin-layout-reset"
        >
          <BtnIcon name="again" />
          <RubyText text={t("admin.layoutReset")} />
        </button>
        {message && (
          <span
            className={`font-extrabold ${message === "admin.saved" ? "text-[#157a4e]" : "text-[#c43a4b]"}`}
            data-testid="admin-layout-message"
          >
            <RubyText text={t(message)} />
          </span>
        )}
        {noWork && (
          <span className="font-extrabold text-[#c43a4b]">
            <RubyText text={t("admin.layoutNoWork")} />
          </span>
        )}
      </div>
    </section>
  );
}

function AreaCard({
  area,
  draft,
  onMove,
  onMoveTo,
  onToggle,
}: {
  area: (typeof AREA_DEFS)[number];
  draft: Draft;
  onMove: (area: AreaTheme, i: number, by: -1 | 1) => void;
  onMoveTo: (from: AreaTheme, to: AreaTheme, id: string) => void;
  onToggle: (id: string) => void;
}) {
  const list = draft.areas[area.id];
  const others = AREA_DEFS.filter((a) => a.road === area.road);
  return (
    <fieldset
      className="flex min-w-0 flex-col gap-2 rounded-2xl bg-white/80 p-3"
      data-testid={`admin-layout-area-${area.id}`}
    >
      <legend className="float-left mb-1 w-full text-lg font-extrabold">
        <RubyText text={t(area.subKey)} />
      </legend>
      {list.length === 0 && (
        <p className="text-cocoa text-sm font-bold">
          <RubyText text={t("admin.layoutEmpty")} />
        </p>
      )}
      {list.map((id, i) => {
        const node = NODES.get(id);
        if (!node) return null;
        const hidden = draft.hidden.has(id);
        const name = t(node.labelKey);
        return (
          <div
            key={id}
            className={`flex flex-wrap items-center gap-2 rounded-xl border-2 px-2 py-1.5 ${hidden ? "border-dashed border-[#b9b2a6] bg-[#f1eee8]" : "border-transparent bg-white"}`}
            data-testid={`admin-layout-row-${id}`}
            data-hidden={hidden}
          >
            <button
              type="button"
              className="btn btn-sub px-3 py-1.5"
              disabled={i === 0}
              onClick={() => onMove(area.id, i, -1)}
              aria-label={t("admin.layoutUp", { name })}
              data-testid={`admin-layout-up-${id}`}
            >
              ↑
            </button>
            <button
              type="button"
              className="btn btn-sub px-3 py-1.5"
              disabled={i === list.length - 1}
              onClick={() => onMove(area.id, i, 1)}
              aria-label={t("admin.layoutDown", { name })}
              data-testid={`admin-layout-down-${id}`}
            >
              ↓
            </button>
            <span
              className={`min-w-0 flex-1 basis-32 font-extrabold ${hidden ? "text-cocoa" : ""}`}
            >
              <RubyText text={name} />
            </span>
            <select
              className="input w-auto max-w-40 px-2 py-1.5 text-sm"
              value={area.id}
              onChange={(e) => onMoveTo(area.id, e.target.value as AreaTheme, id)}
              aria-label={t("admin.layoutArea", { name })}
              data-testid={`admin-layout-to-${id}`}
            >
              {others.map((o) => (
                <option
                  key={o.id}
                  value={o.id}
                  disabled={o.id !== area.id && draft.areas[o.id].length >= AREA_MAX}
                >
                  {t(o.subKey)}
                </option>
              ))}
            </select>
            <button
              type="button"
              className={`btn px-3 py-1.5 ${hidden ? "btn-sub" : "btn-primary"}`}
              onClick={() => onToggle(id)}
              aria-pressed={!hidden}
              data-testid={`admin-layout-show-${id}`}
            >
              <BtnIcon name="eyes" />
              <RubyText text={t(hidden ? "admin.layoutHidden" : "admin.layoutShown")} />
            </button>
          </div>
        );
      })}
    </fieldset>
  );
}
