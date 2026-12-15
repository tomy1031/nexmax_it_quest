import { useCallback, useEffect, useState } from "react";
import { ANSWER_STAGE_IDS } from "@/app/admin/labels";
import {
  fetchClassAnswers,
  periodSince,
  type ClassAnswers,
  type Period,
} from "@/lib/class-answers";
import { fetchClassPhotos, SIGNED_SECONDS } from "@/lib/photo-sync";
import { fetchClassProgress } from "@/lib/progress";
import type { ClassRow } from "@/lib/progress-rules";

/** 進み具合を 読み直す 間かく（画面を 出して いる 間だけ。答えは 量が 多いので 自動では 読まない）。 */
const RELOAD_MS = 30_000;

export type ProgressLoad =
  { key: string; state: "error" } | { key: string; state: "ok"; rows: ClassRow[]; at: Date };

export type AnswersLoad =
  { key: string; state: "error" } | ({ key: string; state: "ok"; at: Date } & ClassAnswers);

/** クラスの 進み具合（30秒ごと）。学校・期生を かえた 直後は、前の クラスの 分を 出さない。 */
export function useClassProgress(university: string, cohort: number) {
  const key = `${university}:${cohort}`;
  const [loaded, setLoaded] = useState<ProgressLoad | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const reload = useCallback(
    () =>
      fetchClassProgress(university, cohort).then((res) => {
        setNow(Date.now());
        setLoaded(
          res.ok
            ? { key: `${university}:${cohort}`, state: "ok", rows: res.rows, at: new Date() }
            : { key: `${university}:${cohort}`, state: "error" },
        );
      }),
    [university, cohort],
  );

  useEffect(() => {
    const first = window.setTimeout(() => void reload(), 0);
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") void reload();
    }, RELOAD_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [reload]);

  return { load: loaded?.key === key ? loaded : null, now, reload };
}

/** クラスの 答え（全部の ステージ・選んだ 期間）。開いた ときと「読み直す」で 読む。 */
export function useClassAnswers(university: string, cohort: number, period: Period) {
  const key = `${university}:${cohort}:${period}`;
  const [loaded, setLoaded] = useState<AnswersLoad | null>(null);

  const reload = useCallback(() => {
    const k = `${university}:${cohort}:${period}`;
    return fetchClassAnswers(university, cohort, ANSWER_STAGE_IDS, periodSince(period)).then(
      (got) =>
        setLoaded(
          got ? { key: k, state: "ok", ...got, at: new Date() } : { key: k, state: "error" },
        ),
    );
  }, [university, cohort, period]);

  useEffect(() => {
    const first = window.setTimeout(() => void reload(), 0);
    return () => window.clearTimeout(first);
  }, [reload]);

  return { load: loaded?.key === key ? loaded : null, reload };
}

/**
 * クラスの 顔写真（学生の id → 署名付き URL。docs/design/05_先生の画面.md §13）。
 * 学生が かわった ときと、URL の 期限が 切れる 前に 読み直す（進み具合の 30秒ごとには 読まない）。
 */
export function useClassPhotos(ids: readonly string[]): Record<string, string> {
  const key = [...ids].sort().join(",");
  const [got, setGot] = useState<{ key: string; urls: Record<string, string> } | null>(null);

  useEffect(() => {
    const list = key ? key.split(",") : [];
    let alive = true;
    const load = () =>
      void fetchClassPhotos(list).then((urls) => {
        if (alive) setGot({ key, urls });
      });
    const first = window.setTimeout(load, 0);
    const id = window.setInterval(load, (SIGNED_SECONDS - 120) * 1000);
    return () => {
      alive = false;
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [key]);

  return got?.key === key ? got.urls : NO_PHOTOS;
}

const NO_PHOTOS: Record<string, string> = {};
