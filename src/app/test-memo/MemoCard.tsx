import { useEffect, useRef, useState } from "react";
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
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const LEVELS: readonly Priority[] = ["high", "mid", "low"];

/** 取った メモ 1つ（絵・声・文・場所）。 */
export function MemoCard({ memo }: { memo: Memo }) {
  const [shots, setShots] = useState<string[]>([]);
  const [voice, setVoice] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const shotCount = memo.shots.length;
  // 絵は、見えて いる カードだけ 読む（何十こも あると、iPad では 絵だけで 重く なる）
  const card = useRef<HTMLLIElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver((list) => setNear(list.some((x) => x.isIntersecting)), {
      rootMargin: "600px",
    });
    if (card.current) watch.observe(card.current);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    if (!near) return;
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
      setShots([]);
    };
    // 絵の 数が かわった ときだけ 読み直す
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memo.id, memo.marked, shotCount, near]);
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
      ref={card}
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
      {shotCount > 0 && kind !== "none" && (
        <div className="flex min-h-40 gap-2 overflow-x-auto">
          {shots.map((u) => (
            <a key={u} href={u} target="_blank" rel="noreferrer" className="shrink-0">
              <img src={u} alt="" className="h-40 rounded-lg border border-[#b9c7dc]" />
            </a>
          ))}
        </div>
      )}
      {memo.lost && (
        <p className="text-cocoa text-sm font-bold" data-testid="memo-lost">
          <RubyText text={t("offline.memoLost")} />
        </p>
      )}
      {kind !== "full" && !memo.lost && (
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
              onClick={() => void patchMemo(memo.id, { priority: p })}
            >
              <RubyText text={priorityText(p)} />
            </button>
          ))}
        </div>
      </div>
      {memo.heard && (
        <Editable
          // 文字に した あと、新しい 文で 作り直す
          key={`heard-${memo.heard}`}
          label="offline.heard"
          value={memo.heard}
          onSave={(heard) => void patchMemo(memo.id, { heard })}
          testid="memo-heard"
        />
      )}
      <Editable
        label="offline.note"
        value={memo.note}
        onSave={(note) => void patchMemo(memo.id, { note })}
        testid="memo-note"
      />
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

/** 直せる 文。欄から 出た ときに 残す。 */
function Editable({
  label,
  value,
  onSave,
  testid,
}: {
  label: UiKey;
  value: string;
  onSave: (v: string) => void;
  testid: string;
}) {
  const [text, setText] = useState(value);
  return (
    <label className="flex flex-col gap-1 text-sm font-extrabold">
      <RubyText text={t(label)} />
      <textarea
        className="min-h-16 rounded-xl border-2 border-[#b9c7dc] p-2 text-base font-bold"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          if (text !== value) onSave(text);
        }}
        data-testid={testid}
      />
    </label>
  );
}
