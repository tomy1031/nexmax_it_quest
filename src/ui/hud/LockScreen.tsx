import { useCallback, useEffect, useState } from "react";
import { useLocation } from "wouter";
import { fetchOpenUntil } from "@/lib/app-settings";
import { BASE_URL } from "@/lib/env";
import { isLocked } from "@/lib/progress-rules";
import { t } from "@/lib/t";
import { lockExempt } from "@/stages/lock-gate";
import { playActions, usePlay, type PlayState } from "@/stages/play-store";
import { RubyText } from "@/ui/RubyText";
import { IconBook, IconClose, IconExit } from "@/ui/icons";
import { WordBook } from "@/ui/hud/WordBook";

/** 止まって いる 間、自動で 確かめ直す 間かく。 */
const RECHECK_MS = 15_000;

/**
 * 「今日は ここまでです。」（docs/design/05_先生の画面.md §4）。先生が 開けるまで、次の 場面に 入らない。
 * 待って いる 間に ことばノートを 見直せる。15秒ごとに 自動で 確かめ、開いたら 自動で 進む。
 */
export function LockScreen() {
  const lock = usePlay((s) => s.lock);
  if (!lock) return null;
  return <LockCard key={`${lock.stageId}:${lock.sectionId}`} lock={lock} />;
}

function LockCard({ lock }: { lock: NonNullable<PlayState["lock"]> }) {
  const [, navigate] = useLocation();
  const [checking, setChecking] = useState(false);
  const [still, setStill] = useState(false);
  const [words, setWords] = useState(false);

  const recheck = useCallback(
    async (byHand: boolean) => {
      if (byHand) setChecking(true);
      const openUntil = await fetchOpenUntil(2000);
      // 画面が 閉じた・ちがう 場面に なった ときは 何も しない
      if (usePlay.getState().lock !== lock) return;
      const open =
        lockExempt() || !isLocked(lock.sectionIds, lock.stageId, lock.sectionId, openUntil);
      if (byHand) setChecking(false);
      if (open) {
        playActions.unlock();
        return;
      }
      if (byHand) setStill(true);
    },
    [lock],
  );

  useEffect(() => {
    const id = window.setInterval(() => void recheck(false), RECHECK_MS);
    return () => window.clearInterval(id);
  }, [recheck]);

  return (
    <div
      className="scrim fade-in pointer-events-auto absolute inset-0 z-20 grid place-items-center p-4"
      data-testid="lock"
    >
      {words ? (
        <div className="glass-light pop text-ink flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-[28px]">
          <div className="panel-header justify-between py-2">
            <h2 className="flex items-center gap-2.5 text-2xl leading-[1.9] font-extrabold">
              <IconBook className="h-6 w-6" />
              <RubyText text={t("lock.words")} />
            </h2>
            <button
              type="button"
              className="btn btn-sub min-h-11 px-4"
              onClick={() => setWords(false)}
              data-testid="lock-words-close"
            >
              <IconClose className="h-5 w-5" />
              <RubyText text={t("hud.close")} />
            </button>
          </div>
          <div className="soft-scroll min-h-0 flex-1 overflow-y-auto p-4">
            <WordBook />
          </div>
        </div>
      ) : (
        <div className="glass-light pop text-ink relative flex w-full max-w-xl flex-col items-center gap-3 rounded-[32px] px-7 pt-6 pb-7 text-center">
          {/* 夕方の おひさまの ような、あたたかい 丸の 上に ネクマックス（おつかれさまの 気持ち） */}
          <div className="relative grid h-36 w-36 place-items-center">
            <span
              aria-hidden
              className="bg-amber-soft border-sun/50 absolute inset-1 rounded-full border-4 shadow-[inset_0_-10px_0_rgb(var(--shadow-rgb)/0.06)]"
            />
            <span aria-hidden className="text-sun absolute top-0 right-1 text-2xl leading-none">
              ✦
            </span>
            <span
              aria-hidden
              className="text-sakura absolute bottom-3 -left-1 text-xl leading-none"
            >
              ✦
            </span>
            <img
              src={`${BASE_URL}img/nexmax/hello.webp`}
              alt=""
              className="bob relative h-32 w-32 object-contain"
            />
          </div>
          <h2 className="text-3xl leading-[1.9] font-extrabold">
            <RubyText text={t("lock.title")} />
          </h2>
          <p className="cream-box w-full rounded-2xl px-4 py-2 text-lg leading-[2.1] font-bold">
            <RubyText text={t("lock.text")} />
          </p>
          <div className="mt-1 flex w-full flex-col gap-3">
            <button
              type="button"
              className="btn btn-primary min-h-14 text-xl"
              onClick={() => setWords(true)}
              data-testid="lock-words"
            >
              <IconBook className="h-6 w-6" />
              <RubyText text={t("lock.words")} />
            </button>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                className="btn btn-sub min-h-[52px] px-3 text-lg"
                disabled={checking}
                onClick={() => void recheck(true)}
                data-testid="lock-retry"
              >
                <RubyText text={checking ? t("lock.checking") : t("lock.retry")} />
              </button>
              <button
                type="button"
                className="btn btn-sub min-h-[52px] px-3 text-lg"
                onClick={() => navigate("/stages")}
                data-testid="lock-quit"
              >
                <IconExit className="h-5 w-5" />
                <RubyText text={t("menu.quit")} />
              </button>
            </div>
          </div>
          {/* まだ 開いて いない ときの 知らせ（叱らない。やまぶきの やさしい 箱） */}
          {still && !checking && (
            <p
              className="border-amber-btn/50 bg-amber-soft text-amber-deep flex w-full items-center justify-center gap-2 rounded-2xl border-2 px-3 py-1.5 text-lg leading-[2] font-extrabold"
              role="status"
              data-testid="lock-still"
            >
              <span aria-hidden className="mark-partial text-sm">
                …
              </span>
              <span>
                <RubyText text={t("lock.still")} />
              </span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
