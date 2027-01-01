import { useEffect, useState } from "react";
import { Ask } from "@/app/test-memo/Ask";
import { priorityText } from "@/lib/test-memo/export";
import {
  deleteMemo,
  memoShots,
  memoVoice,
  patchMemo,
  whereShort,
  type Memo,
  type Priority,
} from "@/lib/test-memo/memo";
import { openSection } from "@/lib/test-memo/skip";
import { t } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const LEVELS: readonly Priority[] = ["high", "mid", "low"];

/** 取った メモ 1つ（絵・声・文・場所）。 */
export function MemoCard({ memo }: { memo: Memo }) {
  const [shots, setShots] = useState<string[]>([]);
  const [voice, setVoice] = useState<string | null>(null);
  const [note, setNote] = useState(memo.note);
  const [asking, setAsking] = useState(false);
  const shotCount = memo.shots.length;

  useEffect(() => {
    let gone = false;
    let made: string[] = [];
    void memoShots(memo)
      .then((list) => {
        if (gone) return;
        made = list.map((b) => URL.createObjectURL(b));
        setShots(made);
      })
      .catch(() => undefined);
    return () => {
      gone = true;
      made.forEach((u) => URL.revokeObjectURL(u));
    };
    // 絵の 数が かわった ときだけ 読み直す
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memo.id, shotCount]);
  useEffect(
    () => () => {
      if (voice) URL.revokeObjectURL(voice);
    },
    [voice],
  );

  const kind = memo.shots[0]?.kind ?? "none";
  const { stageId, sectionId } = memo.where;
  return (
    <li
      className="flex flex-col gap-2 rounded-2xl border-2 border-[#d5deec] bg-white p-3"
      data-testid="memo-card"
      data-shots={shots.length}
    >
      <p className="font-extrabold">
        {memo.no}. <RubyText text={whereShort(memo.where)} />
        <span className="text-cocoa ml-2 text-sm font-bold">
          {new Date(memo.at).toLocaleString("ja-JP")}
        </span>
      </p>
      {shots.length > 0 && (
        <div className="flex gap-2 overflow-x-auto">
          {shots.map((u) => (
            <a key={u} href={u} target="_blank" rel="noreferrer" className="shrink-0">
              <img src={u} alt="" className="h-40 rounded-lg border border-[#b9c7dc]" />
            </a>
          ))}
        </div>
      )}
      {kind !== "full" && (
        <p className="text-cocoa text-sm font-bold">
          <RubyText text={t(kind === "3d" ? "offline.only3d" : "offline.noShot")} />
        </p>
      )}
      {memo.open && memo.audioType && (
        <p className="text-cocoa text-sm font-bold">
          <RubyText text={t("offline.cut")} />
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {voice ? (
          <audio
            src={voice}
            controls
            autoPlay
            className="h-11 max-w-full"
            data-testid="memo-audio"
          />
        ) : memo.audioType ? (
          <button
            type="button"
            className="btn btn-sub min-h-11 text-sm"
            onClick={() => void memoVoice(memo).then((b) => b && setVoice(URL.createObjectURL(b)))}
            data-testid="memo-hear"
          >
            <RubyText text={t("offline.hear")} /> ({Math.round(memo.ms / 1000)}s)
          </button>
        ) : (
          <span className="text-cocoa text-sm font-bold">
            <RubyText text={t("offline.noVoice")} />
          </span>
        )}
        <div className="seg" role="group" aria-label={t("offline.level")}>
          {LEVELS.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={memo.priority === p}
              className="min-h-11 min-w-11"
              onClick={() =>
                void patchMemo(memo.id, {
                  priority: p,
                  points: memo.points.map((x) => ({ ...x, priority: p })),
                })
              }
            >
              <RubyText text={priorityText(p)} />
            </button>
          ))}
        </div>
      </div>
      {memo.points.length > 0 && (
        <div data-testid="memo-points">
          <p className="text-sm font-extrabold">
            <RubyText text={t("offline.points")} />
          </p>
          <ul className="list-disc pl-5 font-bold">
            {memo.points.map((p, i) => (
              <li key={i}>
                [{priorityText(p.priority)}] {p.summary}
                {p.detail && <span className="text-cocoa block text-sm">{p.detail}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {memo.heard && (
        <p className="text-sm font-bold">
          <RubyText text={t("offline.heard")} />: {memo.heard}
        </p>
      )}
      <label className="flex flex-col gap-1 text-sm font-extrabold">
        <RubyText text={t("offline.note")} />
        <textarea
          className="min-h-16 rounded-xl border-2 border-[#b9c7dc] p-2 text-base font-bold"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => {
            if (note !== memo.note) void patchMemo(memo.id, { note });
          }}
          data-testid="memo-note"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        {stageId && sectionId && (
          <button
            type="button"
            className="btn btn-sub min-h-11 text-sm"
            onClick={() => openSection(stageId, sectionId)}
            data-testid="memo-open"
          >
            <RubyText text={t("offline.openScene")} />
          </button>
        )}
        <button
          type="button"
          className="btn btn-sub min-h-11 text-sm"
          onClick={() => setAsking(true)}
          data-testid="memo-delete"
        >
          <RubyText text={t("offline.delete")} />
        </button>
      </div>
      {asking && (
        <Ask
          text={t("offline.deleteAsk")}
          yes={t("offline.removeYes")}
          onYes={() => void deleteMemo(memo.id)}
          onNo={() => setAsking(false)}
          testid="memo-delete-ask"
        />
      )}
    </li>
  );
}
