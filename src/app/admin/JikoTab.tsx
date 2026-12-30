import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { STATUS_COLOR, STATUS_LABEL } from "@/app/admin/jiko-labels";
import { AdminLoading, Card } from "@/app/admin/parts";
import type { ProgressLoad } from "@/app/admin/use-class-data";
import type { ClassAnswerRow } from "@/lib/answers-rules";
import {
  fetchJikoRoster,
  fetchPrepRows,
  JIKO,
  loadJikoRecords,
  prepFromAnswers,
  type RosterPerson,
} from "@/lib/jiko/data";
import { mergeRoster, questionLines, type JikoRecord } from "@/lib/jiko/rules";
import { groupStudents } from "@/lib/progress-rules";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { RubyText } from "@/ui/RubyText";

const time = (iso: string) =>
  new Date(iso).toLocaleString("ja-JP", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

/**
 * 管理者の 画面の「自己紹介」タブ（docs/design/17_自己紹介.md §5）。
 * - 自己紹介タイムを 開く（いつでも。後日・欠席の 学生 1人だけでも 始められる）。
 * - 学生ごとの 記録: 状態・いつ 話したか・状態が かわった 日時、質問ごとに 準備の 文と 話した 文（文字起こし）を ならべる。
 *   文字起こしは 100％ 正しくは ないので、点は つけない。
 */
export function JikoTab({
  university,
  cohort,
  progress,
}: {
  university: string;
  cohort: number;
  progress: ProgressLoad | null;
}) {
  const [, navigate] = useLocation();
  const [roster, setRoster] = useState<RosterPerson[] | null>(null);
  const [records, setRecords] = useState<JikoRecord[] | null>(null);
  const [where, setWhere] = useState<"db" | "local">("db");
  const [prepRows, setPrepRows] = useState<ClassAnswerRow[]>([]);

  useEffect(() => {
    let gone = false;
    void fetchJikoRoster(university, cohort).then((r) => !gone && setRoster(r ?? []));
    void fetchPrepRows(university, cohort).then((r) => !gone && setPrepRows(r ?? []));
    return () => {
      gone = true;
    };
  }, [university, cohort]);

  const people = useMemo(() => {
    const list = [...(roster ?? [])];
    const have = new Set(list.map((p) => p.id));
    if (progress?.state === "ok")
      for (const s of groupStudents(progress.rows))
        if (!have.has(s.id)) {
          have.add(s.id);
          list.push({ id: s.id, name: s.name, avatar: null });
        }
    return list;
  }, [roster, progress]);

  const key = people.map((p) => p.id).join(",");
  useEffect(() => {
    if (roster === null) return;
    let gone = false;
    void loadJikoRecords(
      `${university}:${cohort}`,
      people.map((p) => p.id),
    ).then((got) => {
      if (gone) return;
      setWhere(got.where);
      setRecords(mergeRoster(people, got.records));
    });
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [university, cohort, key, roster]);

  return (
    <Card
      title={t("jiko.tabTitle")}
      help={t("jiko.tabHelp")}
      testid="admin-jiko"
      right={
        <button
          type="button"
          className="btn btn-sub px-5 py-2.5 text-lg"
          onClick={() => navigate(`/admin/jiko?u=${university}&c=${cohort}`)}
          data-testid="admin-jiko-open"
        >
          <BtnIcon name="smile" />
          <RubyText text={t("jiko.open")} />
        </button>
      }
    >
      {where === "local" && (
        <p className="text-sm font-extrabold text-[#b45a0c]" data-testid="admin-jiko-local">
          <RubyText text={t("jiko.localNote")} />
        </p>
      )}
      {records === null ? (
        <AdminLoading label="jiko.loading" />
      ) : records.length === 0 ? (
        <p className="text-cocoa font-bold">
          <RubyText text={t("jiko.rosterEmpty")} />
        </p>
      ) : (
        <ul className="flex flex-col gap-3" data-testid="admin-jiko-records">
          {records.map((r) => (
            <Record key={r.id} rec={r} prepRows={prepRows} />
          ))}
        </ul>
      )}
    </Card>
  );
}

function Record({ rec, prepRows }: { rec: JikoRecord; prepRows: readonly ClassAnswerRow[] }) {
  const fromAnswers = prepFromAnswers(prepRows, rec.id);
  const recLines = rec.prep ? questionLines(JIKO, rec.prep) : null;
  return (
    <li
      className="flex flex-col gap-2 rounded-2xl border-2 border-[#e6d4b3] bg-white p-3"
      data-testid="admin-jiko-record"
      data-name={rec.name}
      data-status={rec.status}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-lg font-extrabold">{rec.name}</span>
        <span
          className="rounded-full px-2.5 py-0.5 text-xs font-extrabold text-white"
          style={{ background: STATUS_COLOR[rec.status] }}
        >
          <RubyText text={t(STATUS_LABEL[rec.status])} />
        </span>
        {rec.spokeAt && (
          <span className="text-cocoa text-sm font-bold">
            <RubyText text={t("jiko.spokeAt", { time: time(rec.spokeAt) })} />
          </span>
        )}
        {rec.history.length > 0 && (
          <span className="text-cocoa text-xs font-bold" data-testid="admin-jiko-history">
            {rec.history.map((h) => `${time(h.at)} ${t(STATUS_LABEL[h.status])}`).join(" → ")}
          </span>
        )}
      </div>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="bg-[#235d6e] text-white">
            <th className="w-1/4 px-2 py-1 text-left">
              <RubyText text={t("jiko.colQ")} />
            </th>
            <th className="px-2 py-1 text-left">
              <RubyText text={t("jiko.colPrep")} />
            </th>
            <th className="px-2 py-1 text-left">
              <RubyText text={t("jiko.colSaid")} />
            </th>
          </tr>
        </thead>
        <tbody>
          {JIKO.questions.map((q, i) => {
            const prep = recLines?.[i] || fromAnswers?.lines[q.id] || "";
            const turn = rec.turns.find((x) => x.q === q.id);
            const said = turn?.heard || turn?.saved || "";
            return (
              <tr
                key={q.id}
                className="border-t border-[#efe3cc] align-top"
                data-testid="admin-jiko-row"
              >
                <td className="px-2 py-1 font-bold">
                  <RubyText text={q.ask} />
                </td>
                <td className="px-2 py-1" data-testid="admin-jiko-prep">
                  {prep ? <RubyText text={prep} /> : <span className="text-cocoa">—</span>}
                </td>
                <td className="px-2 py-1" data-testid="admin-jiko-said">
                  {said ? (
                    <RubyText text={said} />
                  ) : (
                    <span className="text-cocoa">
                      {rec.status === "done" && rec.live === false ? (
                        <RubyText text={t("jiko.noTranscript")} />
                      ) : (
                        "—"
                      )}
                    </span>
                  )}
                  {turn?.reply && (
                    <span className="text-cocoa block text-xs">
                      <RubyText text={t("jiko.hendyReply", { text: turn.reply })} />
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </li>
  );
}
