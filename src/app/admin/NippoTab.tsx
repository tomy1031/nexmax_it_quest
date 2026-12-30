import { useMemo, useState } from "react";
import { whereName, stageName } from "@/app/admin/labels";
import { AnswersNotice, Card, Picker, StatTile, StudentText } from "@/app/admin/parts";
import type { AnswersLoad } from "@/app/admin/use-class-data";
import { nippoDays } from "@/lib/class-nippo-board";
import { NIPPO_ROWS } from "@/lib/class-nippo-rules";
import { saveCsv } from "@/lib/save-csv";
import { t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { RubyText } from "@/ui/RubyText";

/**
 * 日報の タブ（docs/design/05_先生の画面.md §14）: その 日の クラスの 日報を 1枚で 読む。
 * 学生ごとに 3行（したこと・わかったこと・次に すること）。まだ 出して いない 学生の 名前も 出す。
 */
export function NippoTab({ answers }: { answers: AnswersLoad | null }) {
  const days = useMemo(() => nippoDays(answers?.state === "ok" ? answers.rows : []), [answers]);
  const [picked, setPicked] = useState("");
  const day = days.find((d) => d.date === picked) ?? days[0];

  const download = () =>
    saveCsv("itquest-nippo", [
      [
        t("admin.csvDate"),
        t("admin.csvName"),
        t("admin.csvStage"),
        t("admin.csvSection"),
        t("admin.csvDid"),
        t("admin.csvLearned"),
        t("admin.csvNext"),
      ],
      ...days.flatMap((d) =>
        d.sheets.map((s) => [
          d.date,
          s.name,
          stageName(s.stageId),
          whereName(s.stageId, s.sectionId),
          ...NIPPO_ROWS.map((r) => s.lines[r]),
        ]),
      ),
    ]);

  return (
    <Card
      title={t("admin.tabNippo")}
      help={t("admin.nippoHelp")}
      testid="admin-nippo"
      right={
        day && (
          <button
            type="button"
            className="btn btn-sub"
            onClick={download}
            data-testid="admin-nippo-csv"
          >
            <BtnIcon name="save" />
            <RubyText text={t("admin.csv", { n: days.reduce((n, d) => n + d.sheets.length, 0) })} />
          </button>
        )
      }
    >
      {answers?.state !== "ok" && <AnswersNotice state={answers ? "error" : "loading"} />}
      {answers?.state === "ok" && !day && (
        <p
          className="cream-box text-cocoa rounded-2xl px-4 py-3 font-bold"
          data-testid="admin-nippo-none"
        >
          <RubyText text={t("admin.nippoNone")} />
        </p>
      )}
      {day && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Picker
              label={t("admin.nippoDay")}
              value={day.date}
              onChange={setPicked}
              options={days.map((d) => ({ value: d.date, label: d.date.replaceAll("-", "/") }))}
              testid="admin-nippo-day"
            />
            <StatTile
              label={t("admin.nippoSent")}
              value={String(day.sheets.length)}
              unit={t("admin.unitPeople")}
              testid="admin-nippo-sent"
            />
            <StatTile
              label={t("admin.nippoNot")}
              value={String(day.missing.length)}
              unit={t("admin.unitPeople")}
              testid="admin-nippo-not"
            />
          </div>
          {day.missing.length > 0 && (
            <div className="cream-box flex flex-col gap-2 rounded-2xl px-4 py-3">
              <p className="text-cocoa text-sm font-bold">
                <RubyText text={t("admin.nippoNotHelp")} />
              </p>
              <ul className="flex flex-wrap gap-2" data-testid="admin-nippo-missing">
                {day.missing.map((m) => (
                  <li
                    key={m.profileId}
                    className="text-ink rounded-full border-2 border-[#e6d4b3] bg-white px-3 py-0.5 text-sm font-extrabold"
                  >
                    {m.name}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2" data-testid="admin-nippo-list">
            {day.sheets.map((s) => (
              <li
                key={s.profileId}
                className="text-ink flex min-w-0 flex-col gap-2 rounded-2xl border-2 border-[#e6d4b3] bg-white px-4 py-3"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="text-lg font-extrabold [overflow-wrap:anywhere]">{s.name}</span>
                  <span className="text-cocoa text-xs font-bold">
                    <RubyText text={stageName(s.stageId)} />{" "}
                    {new Date(s.at).toLocaleTimeString("ja-JP", {
                      hour: "2-digit",
                      minute: "2-digit",
                      hour12: false,
                    })}
                  </span>
                </div>
                <dl className="flex flex-col gap-2">
                  {NIPPO_ROWS.map((r) => (
                    <div key={r} className="grid grid-cols-[7.5rem_1fr] items-baseline gap-2">
                      <dt className="text-cocoa text-sm font-extrabold">
                        <RubyText text={t(`nippoDay.row.${r}`)} />
                      </dt>
                      <dd className="min-w-0 font-bold">
                        {s.lines[r] ? (
                          <StudentText text={s.lines[r]} />
                        ) : (
                          <span className="text-cocoa text-sm">
                            <RubyText text={t("admin.nippoNoRow")} />
                          </span>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
