/**
 * もう 一度 テストする（台本の panel "incident" の mode「aoba-reserve:saitest」。content/genin.json の saitest）。
 * テストする 行を 学生が 選ぶ。直した 所だけでは 足りない。全部 選んで 流すと、表が 全部 緑に なる。
 */
import { useEffect, useState } from "react";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { saitestRows, useTestRun } from "@/lib/test-koumoku";
import { GENIN, judgeSaitest } from "@/lib/yoyaku";
import { BtnIcon } from "@/ui/BtnIcon";
import { HintLadder } from "@/ui/hud/HintLadder";
import { RubyText } from "@/ui/RubyText";
import { GeninFrame, GeninNext, Hitokoto } from "@/ui/yoyaku/GeninFrame";

function Mark({ pass }: { pass: boolean }) {
  return (
    <span
      className={`inline-block rounded-full px-2 pt-2 pb-0.5 text-sm leading-[1.6] font-extrabold text-white [&_rt]:text-white ${pass ? "bg-[#1f7a55]" : "bg-[#b3261e]"}`}
    >
      <RubyText text={t(pass ? "test.pass" : "test.fail")} />
    </span>
  );
}

export function Saitest({ onDone }: { onDone: () => void }) {
  const q = GENIN.saitest;
  const own = useTestRun((s) => s.own);
  const rows = saitestRows(own);
  const [picked, setPicked] = useState<number[]>([]);
  const [verdict, setVerdict] = useState<ReturnType<typeof judgeSaitest> | null>(null);
  const [misses, setMisses] = useState(0);
  /** 流し終わった 行の 数（null = まだ 流して いない）。 */
  const [ran, setRan] = useState<number | null>(null);
  const done = ran !== null && ran >= rows.length;

  useEffect(() => {
    if (ran === null || ran >= rows.length) return;
    const fast = new URLSearchParams(window.location.search).get("fast") === "1";
    const id = window.setTimeout(
      () => {
        playSfx(ran + 1 >= rows.length ? "ok" : "click");
        setRan(ran + 1);
      },
      fast ? 60 : 450,
    );
    return () => window.clearTimeout(id);
  }, [ran, rows.length]);

  const toggle = (no: number) => {
    playSfx("click");
    setPicked((p) => (p.includes(no) ? p.filter((n) => n !== no) : [...p, no]));
    setVerdict(null);
  };
  const check = () => {
    const v = judgeSaitest(picked);
    logAnswer({
      kind: "task",
      itemId: "genin:saitest",
      label: q.lead,
      answer: [...picked].sort((a, b) => a - b).join(","),
      result: v === "ok" ? "ok" : "ng",
    });
    setVerdict(v);
    playSfx(v === "ok" ? "ok" : "ng");
    if (v !== "ok") setMisses((n) => n + 1);
  };

  return (
    <GeninFrame
      testid="saitest"
      app={t("test.app")}
      step="test.stepSaitest"
      lead={done ? q.done : q.lead}
      done={done}
    >
      <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-2">
        <table
          className="w-full overflow-hidden rounded-xl bg-white text-sm [overflow-wrap:anywhere] md:text-base"
          data-hint-target="test-table"
          data-testid="saitest-table"
        >
          <thead>
            <tr className="bg-[#235d6e] text-left text-sm text-white [&_rt]:text-white">
              <th className="w-16 px-2 py-1 font-extrabold">No.</th>
              <th className="px-2 py-1 font-extrabold">
                <RubyText text={t("test.colInput")} />
              </th>
              <th className="w-[22%] px-1 py-1 font-extrabold">
                <RubyText text={t("saitest.colBefore")} />
              </th>
              <th className="w-[26%] px-1 py-1 font-extrabold">
                <RubyText text={t("saitest.colNow")} />
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => {
              const on = picked.includes(row.no);
              return (
                <tr
                  key={row.no}
                  className={`border-t border-[#efe2c6] ${on ? "bg-[#fff6d6]" : ""}`}
                  data-testid={`saitest-line-${row.no}`}
                >
                  <td className="px-1 py-1">
                    <button
                      type="button"
                      aria-pressed={on}
                      className={`min-h-11 w-full rounded-lg border-2 font-extrabold ${on ? "border-[#235d6e] bg-[#235d6e] text-white" : "border-[#d9c49d] bg-white"}`}
                      disabled={ran !== null}
                      onClick={() => toggle(row.no)}
                      data-testid={`saitest-row-${row.no}`}
                    >
                      {on ? "☑" : "☐"} {row.no}
                    </button>
                  </td>
                  <td className="px-2 py-1 leading-[2] font-bold">
                    <RubyText text={row.input} />
                    {row.device && (
                      <span className="block text-sm text-[#235d6e]">
                        {row.device === "sp" ? "📱 " : "💻 "}
                        <RubyText text={t(row.device === "sp" ? "incident.sp" : "incident.pc")} />
                      </span>
                    )}
                  </td>
                  <td className="px-1 py-1">
                    <Mark pass={row.beforePass} />
                  </td>
                  <td className="px-1 py-1 leading-[2] font-bold">
                    {ran !== null && i < ran && (
                      <span data-testid={`saitest-result-${row.no}`}>
                        <RubyText text={row.after} /> <Mark pass />
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <footer className="flex shrink-0 flex-col gap-2 border-t-2 border-[#efe2c6] px-3 py-2">
        {verdict && verdict !== "ok" && <Hitokoto say={q[verdict]} testid={`saitest-${verdict}`} />}
        {done && (
          <p
            className="rounded-xl bg-[#1f7a55] px-3 py-1 text-lg leading-[2] font-extrabold text-white [&_rt]:text-white"
            role="status"
            data-testid="saitest-count"
          >
            ○ <RubyText text={t("saitest.count", { total: rows.length, ok: rows.length, ng: 0 })} />
          </p>
        )}
        <div className="flex flex-wrap items-end gap-2">
          {ran === null && (
            <HintLadder ladder={q.ladder} className="min-w-0 basis-full sm:flex-1 sm:basis-0" />
          )}
          {ran === null && misses >= 2 && (
            <button
              type="button"
              className="btn btn-sub min-h-12"
              onClick={() => {
                setPicked(rows.map((r) => r.no));
                setVerdict(null);
              }}
              data-testid="saitest-all"
            >
              <BtnIcon name="list" />
              <RubyText text={t("saitest.all")} />
            </button>
          )}
          {ran === null && verdict !== "ok" && (
            <button
              type="button"
              className="btn btn-primary ml-auto min-h-12"
              disabled={picked.length === 0}
              onClick={check}
              data-testid="saitest-check"
            >
              <BtnIcon name="good" />
              <RubyText text={t("saitest.check")} />
            </button>
          )}
          {ran === null && verdict === "ok" && (
            <button
              type="button"
              className="btn btn-primary ml-auto min-h-12 px-8"
              onClick={() => setRan(0)}
              data-testid="saitest-run"
            >
              <BtnIcon name="play" /> <RubyText text={q.run} />
            </button>
          )}
          {done && (
            <div className="ml-auto">
              <GeninNext onClick={onDone} testid="saitest-next" />
            </div>
          )}
        </div>
      </footer>
    </GeninFrame>
  );
}
