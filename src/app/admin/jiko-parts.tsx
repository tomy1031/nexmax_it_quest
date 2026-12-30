import { useEffect, useState } from "react";
import { STATUS_COLOR, STATUS_LABEL } from "@/app/admin/jiko-labels";
import { AdminLoading } from "@/app/admin/parts";
import type { JikoRecord, JikoStatus } from "@/lib/jiko/rules";
import { t, type UiKey } from "@/lib/t";
import { avatarPortrait } from "@/three/portrait";
import { BtnIcon } from "@/ui/BtnIcon";
import { RubyText } from "@/ui/RubyText";

/**
 * 自己紹介タイム（src/app/admin/JikoTime.tsx）の 部品（docs/design/17_自己紹介.md §3）。
 * 名簿・切りかえの ボタン・人を 選ぶ 前の 画面・選んだ 人の 画面（名前・同意の 文・スタート・状態の ボタン）。
 */

/** 名簿（状態の 札つき）。名前を 押すと その 人を 選ぶ。 */
export function RosterList<R extends JikoRecord>({
  records,
  loaded,
  selected,
  onSelect,
}: {
  records: readonly R[];
  loaded: boolean;
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  return (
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
            onClick={() => onSelect(r.id)}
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
  );
}

export function Toggle({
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
      data-on={on}
      className="btn btn-sub px-3 py-2 text-sm"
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

export function Empty({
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
        <button type="button" className="btn btn-primary min-h-14 px-8 text-xl" onClick={onOrder}>
          <BtnIcon name="list" />
          <RubyText text={t("jiko.pickOrder")} />
        </button>
        <button type="button" className="btn btn-coral min-h-14 px-8 text-xl" onClick={onRandom}>
          <BtnIcon name="dice" />
          <RubyText text={t("jiko.pickRandom")} />
        </button>
      </div>
    </div>
  );
}

/** 選ばれた 人（名前と キャラクターを 大きく）・状態の ボタン・スタート。 */
export function Ready({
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
        <BtnIcon name="play" />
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
                className="btn btn-sub px-3 py-1.5 text-sm"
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
