import { BtnIcon } from "@/ui/BtnIcon";
import { LoadingStrip } from "@/ui/LoadingMeter";
import { useCallback, useEffect, useState } from "react";
import { useLocation } from "wouter";
import { fetchOpenUntil } from "@/lib/app-settings";
import { isLocked } from "@/lib/progress-rules";
import { t } from "@/lib/t";
import { lockExempt } from "@/stages/lock-gate";
import { playActions, usePlay, type PlayState } from "@/stages/play-store";
import { RubyText } from "@/ui/RubyText";
import { WordBook } from "@/ui/hud/WordBook";

const BASE = import.meta.env.BASE_URL;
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
      className="veil pointer-events-auto absolute inset-0 z-20 grid place-items-center px-4 pt-[var(--hud-bar)] pb-4"
      data-testid="lock"
    >
      {checking && <LoadingStrip />}
      {words ? (
        <div className="glass-rainbow pop text-ink flex max-h-full w-full max-w-4xl flex-col gap-4 overflow-hidden rounded-[30px] p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-extrabold">
              <RubyText text={t("lock.words")} />
            </h2>
            <button
              type="button"
              className="btn btn-coral px-3"
              onClick={() => setWords(false)}
              data-testid="lock-words-close"
            >
              <BtnIcon name="close" />
              <RubyText text={t("hud.close")} />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <WordBook />
          </div>
        </div>
      ) : (
        <div className="glass-rainbow pop text-ink flex w-full max-w-xl flex-col items-center gap-4 rounded-[30px] p-6 text-center">
          <img src={`${BASE}img/nexmax/guide.webp`} alt="" className="bob h-24 w-24" />
          <h2 className="text-3xl font-extrabold">
            <RubyText text={t("lock.title")} />
          </h2>
          <p className="text-lg leading-loose font-bold">
            <RubyText text={t("lock.text")} />
          </p>
          <div className="flex w-full flex-col gap-3">
            <button
              type="button"
              className="btn btn-primary py-3 text-xl"
              onClick={() => setWords(true)}
              data-testid="lock-words"
            >
              <BtnIcon name="book" />
              <RubyText text={t("lock.words")} />
            </button>
            <button
              type="button"
              className="btn btn-sub py-3 text-xl"
              disabled={checking}
              onClick={() => void recheck(true)}
              data-testid="lock-retry"
            >
              <BtnIcon name={checking ? "check" : "again"} />
              <RubyText text={checking ? t("lock.checking") : t("lock.retry")} />
            </button>
            <button
              type="button"
              className="btn btn-coral py-2 text-lg"
              onClick={() => navigate("/stages")}
              data-testid="lock-quit"
            >
              <BtnIcon name="leave" />
              <RubyText text={t("menu.quit")} />
            </button>
          </div>
          {still && !checking && (
            <p
              className="text-lg leading-loose font-extrabold text-[#9c2f3e]"
              data-testid="lock-still"
            >
              <RubyText text={t("lock.still")} />
            </p>
          )}
        </div>
      )}
    </div>
  );
}
