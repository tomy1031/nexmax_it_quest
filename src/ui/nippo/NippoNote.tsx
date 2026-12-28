import { useMemo, useRef, useState } from "react";
import { useLocation } from "wouter";
import { ADMIN_STAGES, sectionTitle } from "@/app/admin/stages";
import { playSfx } from "@/lib/audio";
import {
  closeNippo,
  openNippo,
  submitNippo,
  todayNippo,
  useNippo,
  useNippoOpen,
} from "@/lib/class-nippo";
import {
  checkNippo,
  emptyLines,
  fillBlank,
  NIPPO_ROWS,
  resumeOf,
  type NippoCheck,
  type NippoEntry,
  type NippoLines,
  type NippoRow,
} from "@/lib/class-nippo-rules";
import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { dateKey } from "@/lib/word-quiz";
import { wordById } from "@/lib/words";
import { usePlay } from "@/stages/play-store";
import { GlossChips } from "@/ui/GlossChips";
import { EmojiPic, EmojiText } from "@/ui/EmojiPic";
import { HeadIcon } from "@/ui/hud/panel-parts";
import { RubyText } from "@/ui/RubyText";
import { IconBulb, IconCheck, IconClose, IconExit, IconMemo, IconPlay } from "@/ui/icons";

const BASE = import.meta.env.BASE_URL;

/**
 * 授業の おわりの 日報（docs/design/05_先生の画面.md §12）。ステージの どの 場面からでも 開ける。
 * 「したこと・わかったこと・次に すること」を 1つずつ 書く。文の 形（「今日は ＿＿ を しました。」）を 先に 見せ、
 * 押すと 欄に 入る（＿＿ に 自分の 言葉を 入れる）。選ぶ だけでは 終わらない（AGENTS.md ルール3）。
 * 出したら「次は ここから」（いまの 場面）を 見せて、「つづける」で そのまま 続き、「今日は ここまで」で ステージ選択へ。
 * 次に 開いた ときは、ステージ選択の「前の 日報の つづき」から 同じ 場面に もどる（保存は 今までの 場面の 保存を 使う）。
 */

const ROW_ICON: Record<NippoRow, string> = { did: "✅", learned: "💡", next: "➡️" };
const ROW_FORMS: Record<NippoRow, UiKey[]> = {
  did: ["nippoDay.form.did", "nippoDay.form.did2"],
  learned: ["nippoDay.form.learned"],
  next: ["nippoDay.form.next"],
};
const ROW_TONE: Record<NippoRow, string> = {
  did: "bg-[#d9f1e4]",
  learned: "bg-[#fff0bd]",
  next: "bg-[#d8ebf7]",
};

const STATUS_KEY = {
  empty: "nippoDay.empty",
  blank: "nippoDay.blank",
  notJa: "nippoDay.notJa",
} as const satisfies Record<string, UiKey>;

/** HUD の「日報」ボタン（メニューの となり。問題・パネルが 出て いても 押せる）。 */
export function NippoButton() {
  return (
    <button
      type="button"
      className="btn btn-sub pointer-events-auto h-11 shrink-0 gap-1 px-2.5 py-0 text-[15px] max-[379px]:px-2 max-[379px]:text-sm"
      onClick={() => {
        playSfx("click");
        openNippo("hud");
      }}
      data-testid="hud-nippo"
    >
      <IconMemo className="hidden h-5 w-5 sm:block" />
      <RubyText text={t("nippoDay.button")} />
    </button>
  );
}

/** 開いて いる ときだけ 日報の 画面を 出す（Hud に 置く）。 */
export function NippoLayer() {
  const open = useNippoOpen((s) => s.open);
  const stageId = usePlay((s) => s.stageId);
  const sectionId = usePlay((s) => s.sectionId);
  if (!open || !stageId) return null;
  return (
    <NippoNote
      key={`${stageId}:${sectionId}`}
      byTeacher={open === "teacher"}
      where={{ stageId, sectionId }}
    />
  );
}

/** ステージの 場面の 題の 並び（いまの 場面の 前 2つ・いま・次）。 */
function sectionsAround(stageId: string, sectionId: string) {
  const st = ADMIN_STAGES.find((s) => s.id === stageId);
  const list = st?.sections ?? [];
  const i = list.findIndex((s) => s.id === sectionId);
  if (i < 0) return { before: [], here: null, next: null };
  return {
    before: list.slice(Math.max(0, i - 2), i).map((s) => s.title),
    here: list[i]!.title,
    next: list[i + 1]?.title ?? null,
  };
}

function NippoNote({
  where,
  byTeacher,
}: {
  where: { stageId: string; sectionId: string };
  byTeacher: boolean;
}) {
  const [, navigate] = useLocation();
  const entries = useNippo((s) => s.entries);
  const before = useMemo(() => todayNippo(entries), [entries]);
  const [lines, setLines] = useState<NippoLines>(() => before?.lines ?? emptyLines());
  const [check, setCheck] = useState<NippoCheck | null>(null);
  const [sent, setSent] = useState<NippoEntry | null>(null);
  const [hint, setHint] = useState<Record<NippoRow, boolean>>({
    did: false,
    learned: false,
    next: false,
  });
  const inputs = useRef<Partial<Record<NippoRow, HTMLInputElement | null>>>({});
  const notes = useGame((s) => s.words);

  const around = useMemo(() => sectionsAround(where.stageId, where.sectionId), [where]);
  const stageTitle = ADMIN_STAGES.find((s) => s.id === where.stageId)?.title ?? "";
  const hereTitle = sectionTitle(where.stageId, where.sectionId);
  // ヒントの 札（答えでは なく、自分の 文に 入れる 言葉の 候補）
  const chips = useMemo<Record<NippoRow, string[]>>(() => {
    const today = dateKey();
    const todayWords = Object.entries(notes)
      .filter(([, n]) => n.at && dateKey(new Date(n.at)) === today)
      .sort((a, b) => (b[1].at ?? "").localeCompare(a[1].at ?? ""))
      .map(([id]) => wordById(id)?.word)
      .filter((w): w is string => Boolean(w))
      .slice(0, 6);
    return {
      did: [...around.before, ...(around.here ? [around.here] : [])],
      learned: todayWords,
      next: [...(around.here ? [around.here] : []), ...(around.next ? [around.next] : [])],
    };
  }, [notes, around]);

  const set = (row: NippoRow, text: string) => {
    setLines((l) => ({ ...l, [row]: text }));
    setCheck(null);
  };

  /** 文の 形を 入れて、＿＿ を 選んだ 形に する（すぐ 自分の 言葉で 打ちかえられる）。 */
  const putForm = (row: NippoRow, key: UiKey) => {
    playSfx("card");
    const text = t(key);
    set(row, text);
    window.setTimeout(() => {
      const el = inputs.current[row];
      if (!el) return;
      el.focus();
      const at = text.indexOf("＿＿");
      if (at >= 0) el.setSelectionRange(at, at + 2);
    }, 0);
  };

  const send = () => {
    const c = checkNippo(lines);
    setCheck(c);
    if (!c.ok) {
      const bad = NIPPO_ROWS.find(
        (r) => c.status[r] !== "ok" && !(c.status[r] === "empty" && r !== "did"),
      );
      if (bad) inputs.current[bad]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      return;
    }
    playSfx("ok");
    const labels = {
      did: t("nippoDay.row.did"),
      learned: t("nippoDay.row.learned"),
      next: t("nippoDay.row.next"),
    };
    setSent(submitNippo(where, lines, labels));
  };

  /** 直す 行（「したこと」以外の 空の 行は 出せるので 直さなくて よい）。 */
  const needsFix = (row: NippoRow) => {
    const st = check?.status[row];
    return Boolean(check && !check.ok && st && st !== "ok" && !(st === "empty" && row !== "did"));
  };
  const firstNg = NIPPO_ROWS.find(needsFix);
  const ngStatus = firstNg && check ? check.status[firstNg] : undefined;

  return (
    <div
      className="veil pointer-events-auto absolute inset-0 z-[28] grid place-items-center overflow-y-auto p-3"
      data-testid="nippo-day"
      data-state={sent ? "sent" : "write"}
    >
      <div className="notebook pop text-ink phone:max-h-[calc(var(--app-h)-1rem)] low:overflow-y-auto! flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-[1rem_var(--r-card)_var(--r-card)_1rem]! shadow-[var(--lift)]!">
        <header className="flex shrink-0 items-center gap-3 px-6 pt-3.5 pb-1">
          <span className="[--band:#d9f1e4]">
            <HeadIcon icon="📝" />
          </span>
          <h2 className="flex-1 pt-1.5 text-3xl leading-snug font-black">
            <RubyText text={t("nippoDay.title")} />
          </h2>
          {!sent && (
            <button
              type="button"
              className="close-round"
              onClick={closeNippo}
              aria-label={t("nippoDay.later")}
              title={t("nippoDay.later")}
              data-testid="nippo-day-close"
            >
              <IconClose className="h-5 w-5" />
            </button>
          )}
        </header>

        <div className="pretty-scroll phone:px-3.5 low:flex-none low:overflow-visible flex-1 overflow-y-auto px-6 pt-1.5 pb-3">
          {/* 次は ここから（いまの 場面。次の 授業は この 場面の はじめから） */}
          <div
            className="cream-box mb-2 flex items-center gap-3 rounded-[var(--r-box)] px-4 py-1.5"
            data-testid="nippo-day-here"
          >
            <span aria-hidden className="text-4xl leading-none">
              <EmojiPic ch="🚩" />
            </span>
            <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
              <span className="text-cocoa text-xs font-extrabold">
                <RubyText text={t("nippoDay.here")} />
              </span>
              <span className="text-xl font-black">
                <RubyText text={hereTitle} />
              </span>
              <span className="text-cocoa text-xs font-bold">
                <RubyText text={`（${t("nippoDay.sectionStart")}）`} />
              </span>
              <span className="text-cocoa w-full truncate text-xs font-bold">
                <RubyText text={stageTitle} />
              </span>
            </div>
          </div>

          {sent ? (
            <Sent entry={sent} />
          ) : (
            <>
              {byTeacher && (
                <p
                  className="mb-2 rounded-[1.1rem] bg-[#c65a2b] px-4 pt-3 pb-2 font-extrabold text-white"
                  data-testid="nippo-day-teacher"
                >
                  <RubyText text={t("nippoDay.teacher")} />
                </p>
              )}
              <p className="mb-1.5 text-lg leading-relaxed font-bold">
                <RubyText text={before ? t("nippoDay.rewrite") : t("nippoDay.lead")} />
              </p>
              <div className="flex flex-col gap-3">
                {NIPPO_ROWS.map((row) => {
                  const st = check?.status[row];
                  const bad = needsFix(row);
                  return (
                    <section
                      key={row}
                      className={`paper-card overflow-hidden px-4 pt-1.5 pb-2.5 ${bad ? "outline-4 outline-[#f3a7a0]" : ""}`}
                      data-testid={`nippo-row-${row}`}
                      data-status={st ?? ""}
                    >
                      <div
                        className={`-mx-4 -mt-1.5 mb-1 flex flex-wrap items-center gap-2 px-4 pt-1.5 pb-1 ${ROW_TONE[row]}`}
                      >
                        <span aria-hidden className="text-3xl leading-none">
                          <EmojiText text={ROW_ICON[row]} />
                        </span>
                        <span className="text-xl font-black">
                          <RubyText text={t(`nippoDay.row.${row}`)} />
                        </span>
                        <span className={`tag ${row === "did" ? "tag-green" : ""}`}>
                          <RubyText
                            text={t(row === "did" ? "nippoDay.must" : "nippoDay.optional")}
                          />
                        </span>
                        {/* 文の 形（先に 見せる。押すと 欄に 入る） */}
                        <span className="text-cocoa ml-1 text-xs font-extrabold">
                          <RubyText text={t("nippoDay.formLabel")} />
                        </span>
                        {ROW_FORMS[row].map((key, i) => (
                          <button
                            key={key}
                            type="button"
                            className="pick-card min-h-0 rounded-[0.9rem] px-2.5 pt-2.5 pb-1 text-sm leading-snug"
                            onClick={() => putForm(row, key)}
                            title={t("nippoDay.formTap")}
                            data-testid={`nippo-form-${row}-${i}`}
                          >
                            <RubyText text={t(key)} />
                          </button>
                        ))}
                        <button
                          type="button"
                          className="btn btn-gold ml-auto min-h-9 gap-1 rounded-full px-3.5 py-1 text-sm"
                          onClick={() => setHint((h) => ({ ...h, [row]: !h[row] }))}
                          aria-expanded={hint[row]}
                          data-testid={`nippo-hint-${row}`}
                        >
                          <IconBulb className="h-4 w-4" />
                          <RubyText text={t("nippoDay.hint")} />
                        </button>
                      </div>
                      <input
                        ref={(el) => {
                          inputs.current[row] = el;
                        }}
                        className="paper-lined block h-[2.4rem] w-full border-0 px-2 text-xl font-bold outline-none focus:bg-[#fff9dc]"
                        value={lines[row]}
                        onChange={(e) => set(row, e.target.value)}
                        onKeyDown={(e) => e.stopPropagation()}
                        maxLength={120}
                        aria-label={t(`nippoDay.row.${row}`)}
                        data-testid={`nippo-input-${row}`}
                      />
                      {hint[row] && (
                        <div
                          className="mt-1.5 flex flex-wrap items-center gap-1.5"
                          data-testid={`nippo-chips-${row}`}
                        >
                          <span className="text-cocoa text-xs font-extrabold">
                            <RubyText text={t(`nippoDay.hint.${row}`)} />
                          </span>
                          {chips[row].length === 0 && (
                            <span className="text-cocoa text-sm font-bold">
                              <RubyText text={t("nippoDay.hintNone")} />
                            </span>
                          )}
                          {chips[row].map((w) => (
                            <button
                              key={w}
                              type="button"
                              className="pick-card min-h-0 rounded-full bg-[#fff0bd] px-3.5 pt-2.5 pb-1 text-sm leading-snug"
                              onClick={() => {
                                playSfx("click");
                                set(row, fillBlank(lines[row], w));
                              }}
                            >
                              <RubyText text={w} />
                            </button>
                          ))}
                          <GlossChips className="w-full" texts={chips[row]} />
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <footer className="phone:px-3.5 phone:pb-3 flex flex-wrap items-center justify-end gap-2 px-6 pt-1.5 pb-4">
          {sent ? (
            <>
              <button
                type="button"
                className="btn btn-sub"
                onClick={() => {
                  closeNippo();
                  navigate("/stages");
                }}
                data-testid="nippo-day-stop"
              >
                <IconExit className="h-5 w-5" />
                <RubyText text={t("nippoDay.stop")} />
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={closeNippo}
                data-testid="nippo-day-continue"
              >
                <IconPlay className="h-4 w-4" />
                <RubyText text={t("nippoDay.continue")} />
              </button>
            </>
          ) : (
            <>
              {ngStatus && ngStatus !== "ok" && (
                <div
                  className="mr-auto flex min-w-0 flex-col"
                  data-testid="nippo-day-ng"
                  role="alert"
                >
                  <p className="font-extrabold text-[#b03a2e]">
                    <RubyText text={t("nippoDay.ng")} />
                  </p>
                  <p className="text-sm font-extrabold">
                    {firstNg && (
                      <RubyText text={`${ROW_ICON[firstNg]} ${t(`nippoDay.row.${firstNg}`)}：`} />
                    )}
                    <RubyText text={t(STATUS_KEY[ngStatus])} />
                  </p>
                </div>
              )}
              <button
                type="button"
                className="btn btn-sub phone:px-4"
                onClick={closeNippo}
                data-testid="nippo-day-later"
              >
                <RubyText text={t("nippoDay.later")} />
              </button>
              <button
                type="button"
                className="btn btn-primary phone:px-4 phone:text-lg px-8 text-xl"
                onClick={send}
                data-testid="nippo-day-send"
              >
                <IconCheck className="h-5 w-5" />
                <RubyText text={t("nippoDay.send")} />
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}

/** 出した あと（はなまるの はんこ・書けた 数・出した 文）。 */
function Sent({ entry }: { entry: NippoEntry }) {
  const n = checkNippo(entry.lines).written;
  return (
    <div className="flex flex-col items-center gap-3 text-center" data-testid="nippo-day-sent">
      <div className="relative">
        <img src={`${BASE}img/nexmax/guide.webp`} alt="" className="bob h-32 w-32" />
        <span
          aria-hidden
          className="pop absolute -top-2 -right-8 grid h-14 w-14 rotate-12 place-items-center rounded-full border-4 border-[#e2574c] text-2xl font-black text-[#e2574c]"
        >
          ◎
        </span>
      </div>
      <p className="text-3xl leading-relaxed font-black text-[#1f7a4d]">
        <RubyText text={t("nippoDay.ok")} />
      </p>
      <p className="text-xl font-extrabold" data-testid="nippo-day-count">
        <RubyText text={n >= 3 ? t("nippoDay.written3") : t("nippoDay.written", { n })} />
      </p>
      <ul className="paper-lined flex w-full flex-col rounded-[1rem] px-4 text-left shadow-[var(--lift-s)]">
        {NIPPO_ROWS.filter((r) => entry.lines[r]).map((r) => (
          <li key={r} className="text-lg leading-[2.25rem] font-bold">
            <span aria-hidden>
              <EmojiText text={ROW_ICON[r]} />{" "}
            </span>
            <RubyText text={entry.lines[r]} />
          </li>
        ))}
      </ul>
      <p className="text-lg font-extrabold text-[#1a6b76]">
        <RubyText text={t("nippoDay.nextTime")} />
      </p>
    </div>
  );
}

/**
 * ステージ選択の「前の 日報の つづき」（次の 授業で 押すと、日報を 書いた ステージの 続きの 場面から 始まる）。
 * 日報を まだ 書いて いない・その ステージを もう 終えた ときは 出さない。
 */
export function NippoResume() {
  const [, navigate] = useLocation();
  const entries = useNippo((s) => s.entries);
  const saved = useGame((s) => s.stages);
  const r = resumeOf(entries, saved);
  if (!r) return null;
  const title = sectionTitle(r.stageId, r.sectionId);
  return (
    <button
      type="button"
      data-testid="nippo-resume"
      data-stage={r.stageId}
      data-section={r.sectionId}
      className="pick-card! pointer-events-auto flex items-center gap-2 gap-2.5 px-4 pt-2 pb-1.5 text-lg font-black"
      onClick={() => {
        playSfx("click");
        navigate(`/stage/${r.stageId}?from=${r.sectionId}`);
      }}
    >
      <EmojiPic ch="📝" className="text-3xl" />
      <span className="flex flex-col items-start gap-0.5">
        <span className="text-xs text-[#1f6a48]">
          <RubyText text={t("nippoDay.resumeTitle")} />
        </span>
        <RubyText text={title} />
      </span>
      <span aria-hidden="true">→</span>
    </button>
  );
}
