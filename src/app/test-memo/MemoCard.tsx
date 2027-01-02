import { useEffect, useRef, useState } from "react";
import { priorityText } from "@/lib/test-memo/export";
import {
  memoShots,
  memoVoice,
  patchMemo,
  stateOf,
  whereShort,
  type Memo,
  type MemoState,
  type Priority,
} from "@/lib/test-memo/memo";
import { openSection, sectionUrl } from "@/lib/test-memo/skip";
import { t, type UiKey } from "@/lib/t";
import { RubyText } from "@/ui/RubyText";

const LEVELS: readonly Priority[] = ["high", "mid", "low"];

/** 取った メモ 1つ（絵・声・文・場所）。 */
export function MemoCard({ memo }: { memo: Memo }) {
  const [shots, setShots] = useState<string[]>([]);
  const [voice, setVoice] = useState<string | null>(null);
  const [big, setBig] = useState<string | null>(null);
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
  const state = stateOf(memo);
  const to = (next: MemoState) => void patchMemo(memo.id, { state: next });
  return (
    <li
      ref={card}
      className="flex flex-col gap-2 rounded-2xl border-2 border-[#d5deec] bg-white p-3"
      data-testid="memo-card"
      data-shots={shots.length}
      data-state={state}
    >
      <p className="font-extrabold">
        {memo.no}. <RubyText text={whereShort(memo.where)} />
        <span className="text-cocoa ml-2 text-sm font-bold">
          {new Date(memo.at).toLocaleString("ja-JP")}
        </span>
      </p>
      {memo.title !== undefined && (
        <div className="flex flex-col gap-2" data-testid="memo-point">
          <Editable
            key={`title-${memo.title}`}
            label="offline.point"
            value={memo.title}
            onSave={(title) => void patchMemo(memo.id, { title })}
            testid="memo-title"
          />
          <Editable
            key={`want-${memo.want}`}
            label="offline.want"
            value={memo.want ?? ""}
            onSave={(want) => void patchMemo(memo.id, { want })}
            testid="memo-want"
          />
        </div>
      )}
      {memo.where.url && (
        <a
          className="text-sm font-bold break-all underline"
          href={memo.where.url}
          target="_blank"
          rel="noreferrer"
          data-testid="memo-url"
        >
          {memo.where.url}
        </a>
      )}
      {shotCount > 0 && kind !== "none" && (
        <div className="flex min-h-40 gap-2 overflow-x-auto">
          {shots.map((u) => (
            <button
              key={u}
              type="button"
              className="shrink-0"
              aria-label={t("offline.bigger")}
              onClick={() => setBig(u)}
              data-testid="memo-shot"
            >
              <img src={u} alt="" className="h-40 rounded-lg border border-[#b9c7dc]" />
            </button>
          ))}
        </div>
      )}
      {big && shots.includes(big) && (
        <button
          type="button"
          className="fixed inset-0 z-[2002] grid place-items-center bg-[#14284b]/90 p-2"
          aria-label={t("tmemo.close")}
          onClick={() => setBig(null)}
          data-testid="memo-big"
        >
          <img src={big} alt="" className="max-h-[96dvh] max-w-full rounded-lg object-contain" />
        </button>
      )}
      {memo.reply && (
        <p
          className="rounded-xl bg-[#0b6b3a] px-3 py-2 font-bold text-white"
          data-testid="memo-reply"
        >
          <RubyText text={t("offline.reply")} /> {memo.reply}
        </p>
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
            onLoadedMetadata={(e) => {
              // つけっぱなしの 録音では、この 話の 少し 前から 鳴らす
              if (memo.tapeAt) e.currentTarget.currentTime = Math.max(0, memo.tapeAt / 1000 - 2);
            }}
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
            <RubyText text={t("offline.hear")} />
            {!memo.tape && ` (${Math.round(memo.ms / 1000)}s)`}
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
      {memo.heard ? (
        <Editable
          // 文字に した あと・ほかの 端末で 直した あと、新しい 文で 作り直す
          key={`heard-${memo.heard}`}
          label="offline.heard"
          value={memo.heard}
          onSave={(heard) => void patchMemo(memo.id, { heard })}
          testid="memo-heard"
        />
      ) : (
        memo.audioType &&
        !memo.tape && (
          <p className="text-cocoa text-sm font-bold" data-testid="memo-not-yet">
            <RubyText text={t(memo.unreadable ? "offline.trAudio" : "offline.notYet")} />
          </p>
        )
      )}
      {(memo.note || (!memo.heard && !memo.title)) && (
        <Editable
          key={`note-${memo.note}`}
          label="offline.note"
          value={memo.note}
          onSave={(note) => void patchMemo(memo.id, { note })}
          testid="memo-note"
        />
      )}
      <div className="flex flex-wrap gap-2">
        {state === "todo" ? (
          <>
            <button
              type="button"
              className="btn btn-primary min-h-11 text-sm"
              onClick={() => to("done")}
              data-testid="memo-done"
            >
              <RubyText text={t("offline.done")} />
            </button>
            <button
              type="button"
              className="btn btn-sub min-h-11 text-sm"
              onClick={() => to("gone")}
              data-testid="memo-drop"
            >
              <RubyText text={t("offline.drop")} />
            </button>
          </>
        ) : (
          <button
            type="button"
            className="btn btn-primary min-h-11 text-sm"
            onClick={() => to("todo")}
            data-testid="memo-back"
          >
            <RubyText text={t("offline.backToTodo")} />
          </button>
        )}
        {memo.heard && memo.audioType && !memo.tape && (
          <button
            type="button"
            className="btn btn-sub min-h-11 text-sm"
            onClick={() =>
              void patchMemo(memo.id, {
                heard: "",
                unreadable: false,
                heardTo: undefined,
                said: undefined,
              })
            }
            data-testid="memo-again"
          >
            <RubyText text={t("offline.hearAgain")} />
          </button>
        )}
        {stageId && sectionId && (
          <button
            type="button"
            className="btn btn-sub min-h-11 text-sm"
            onClick={() => {
              // 画面を 共有して いる 間は、ここを 閉じない
              if (window.location.pathname.includes("/admin/live-review"))
                window.open(sectionUrl(stageId, sectionId), "_blank");
              else openSection(stageId, sectionId);
            }}
            data-testid="memo-open"
          >
            <RubyText text={t("offline.openScene")} />
          </button>
        )}
      </div>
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
