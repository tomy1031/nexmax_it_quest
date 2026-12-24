import { useState, type ReactNode } from "react";
import type { IncidentDevice, TestFieldId } from "@/content/schema";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { sekkeiItems } from "@/lib/sekkei";
import { t, type UiKey } from "@/lib/t";
import {
  actualErrors,
  DEFAULT_VALUES,
  judgeKekka,
  judgeOwnRow,
  matchesRow,
  outcomeOf,
  passOf,
  rowInput,
  saveOwnRow,
  tally,
  TEST,
  useTestRun,
  type FormValues,
  type KekkaFix,
  type OwnInputs,
  type OwnRowJudge,
  type TestMode,
  type TestOutcome,
  type TestRow,
} from "@/lib/test-koumoku";
import { kangaeById } from "@/lib/yoyaku";
import { hitotsuSaved, kataSaved } from "@/lib/yoyaku-store";
import { usePlay } from "@/stages/play-store";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { HintLadder } from "@/ui/hud/HintLadder";
import { IssueForm } from "@/ui/hud/IncidentPanel";
import { RubyText } from "@/ui/RubyText";

const STEP: Record<TestMode, UiKey> = {
  koumoku: "test.stepKoumoku",
  yaru: "test.stepYaru",
  "test-issue": "test.stepIssue",
  kakunin: "test.stepKakunin",
  tometa: "test.stepTometa",
  kekka: "test.stepKekka",
};
const OUTCOME: Record<TestOutcome, UiKey> = { ok: "test.outcomeOk", error: "test.outcomeError" };
const LABEL = Object.fromEntries(TEST.form.fields.map((f) => [f.id, f.label])) as Record<
  TestFieldId,
  string
>;
/** 赤い わく（ほかの 人の 予約・止まった ページ）。 */
const RED = "outline outline-[4px] -outline-offset-[4px] outline-[#d1242f]";

/** 見本の 行の「入れる 物」の 文。 */
function inputText(row: TestRow, value: string): string {
  return value
    ? t("test.inputOf", { field: LABEL[row.field], value })
    : t("test.inputEmpty", { field: LABEL[row.field] });
}

/**
 * テスト：自分で 確かめる（台本の panel "incident" の mode「aoba-reserve:koumoku」など。docs/design/19_案件の構成.md §17）。
 * - koumoku:    左に 設計書 2.1 の 表、右に テスト項目の 表。4番・5番の「入れる 物」と「期待」を 自分で 書く。
 * - yaru:       左に 予約の フォーム（作り物）、右に 表。上から 順に 入れて 押し、合格／不合格を 付ける。
 *               幅が 決まって いる 行（スマホ）は、上の ボタンで 幅を 変えてから ためす。
 * - test-issue: 不合格の テストを イシューに 書く（IncidentPanel の イシューの 部品）。
 * - kakunin:    予約の 確認ページ。表の 7番（番号を 1023に）で ほかの 人の 予約が 見える → どう するか → 閉じて 不合格。
 * - tometa:     ヘンディさんが 止めた あと、同じ 番号で「見られません」を 確かめる。
 * - kekka:      テストの 結果を 1文で 書く（数は 表から）。
 * 判定は ぼかさない（正解・不正解・合格・不合格を 書き、次に する ことを 1つ 添える）。何回でも やり直せる。
 */
export function TestPanel({ mode, onDone }: { mode: TestMode; onDone: () => void }) {
  return (
    <div
      className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-[#3b2c23]/45 px-1 pt-[var(--hud-bar)] pb-1 sm:px-2 sm:pb-2"
      data-testid="test-panel"
      data-mode={mode}
    >
      <div className="glass pop text-ink flex h-full w-full flex-col overflow-hidden rounded-[20px] border-[3px] border-[#e6d4b3] bg-[#fffdf7] shadow-2xl">
        <header className="flex flex-wrap items-center gap-2.5 border-b-2 border-[#efe2c6] bg-[#235d6e] px-4 py-1.5 text-white">
          <span className="rounded-full bg-[#1f7a55] px-3 pt-2 pb-0.5 text-sm font-extrabold text-white">
            🧪 <RubyText text={t("test.app")} />
          </span>
          <span className="rounded-full bg-[#3b2c23]/55 px-3 pt-2 pb-0.5 text-sm font-extrabold text-white">
            <RubyText text={t(STEP[mode])} />
          </span>
        </header>
        {mode === "koumoku" && <Koumoku onDone={onDone} />}
        {mode === "yaru" && <Yaru onDone={onDone} />}
        {mode === "test-issue" && <TestIssue onDone={onDone} />}
        {(mode === "kakunin" || mode === "tometa") && (
          <Kakunin stopped={mode === "tometa"} onDone={onDone} />
        )}
        {mode === "kekka" && <Kekka onDone={onDone} />}
      </div>
    </div>
  );
}

// ── 共通の 部品 ──

function Lead({ text, done }: { text: string; done?: boolean }) {
  return (
    <p
      className={`px-4 py-1 text-lg leading-[2] font-extrabold text-white ${done ? "bg-[#1f7a55]" : "bg-[#8f6626]"}`}
      role="status"
      data-testid="test-lead"
    >
      {done ? "🎉" : "👉"} <RubyText text={text} />
    </p>
  );
}

function Verdict({
  ok,
  text,
  testId = "test-verdict",
}: {
  ok: boolean;
  text: string;
  testId?: string;
}) {
  return (
    <p
      className={`rounded-xl px-3 py-1 text-lg leading-[2] font-extrabold text-white ${ok ? "bg-[#1f7a55]" : "bg-[#a3352c]"}`}
      role="status"
      data-testid={testId}
      data-ok={String(ok)}
    >
      {ok ? "○ " : "✕ "}
      <GlossText text={text} />
    </p>
  );
}

function NextButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      className="btn btn-primary min-h-12 self-end px-8 text-xl"
      onClick={onClick}
      data-testid="test-next"
    >
      <RubyText text={t("hud.next")} />
    </button>
  );
}

function Body({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-x-hidden overflow-y-auto p-2 md:grid md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] md:overflow-hidden">
      {children}
    </div>
  );
}

function Side({ children }: { children: ReactNode }) {
  return (
    <section className="cream-box flex shrink-0 flex-col gap-2 rounded-2xl p-3 md:min-h-0 md:shrink md:overflow-y-auto">
      {children}
    </section>
  );
}

/** 作り物の ブラウザ（アドレスの らんと 中身）。 */
function Browser({ address, children }: { address: ReactNode; children: ReactNode }) {
  return (
    <section className="flex shrink-0 flex-col overflow-hidden rounded-2xl border-2 border-[#cdbb97] bg-white md:min-h-0 md:shrink">
      <div className="flex flex-wrap items-center gap-2 bg-[#efe3c8] px-3 py-1">
        <span aria-hidden className="flex gap-1">
          <i className="h-3 w-3 rounded-full bg-[#e8786e]" />
          <i className="h-3 w-3 rounded-full bg-[#f2c14e]" />
          <i className="h-3 w-3 rounded-full bg-[#7fc48a]" />
        </span>
        {address}
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[#f6fbf3] text-[#23412e]">
        <p className="bg-[#2f6b45] px-4 py-1.5 text-lg font-extrabold text-white">
          🍵 <RubyText text={t("test.siteName")} />
        </p>
        {children}
      </div>
    </section>
  );
}

function PlainAddress({ url }: { url: string }) {
  return (
    <span className="min-w-0 flex-1 basis-full truncate rounded-full bg-white px-3 py-0.5 text-sm font-bold text-[#5c463a] lg:basis-0">
      🔒 {url}
    </span>
  );
}

/** テスト項目の 表の 1行（番号・入れる 物・期待・結果・判定）。 */
function TableHead({ result }: { result?: boolean }) {
  return (
    <thead>
      <tr className="bg-[#235d6e] text-left text-sm text-white">
        <th className="w-10 px-2 py-1 font-extrabold">No.</th>
        <th className="px-2 py-1 font-extrabold">
          <RubyText text={t("test.colInput")} />
        </th>
        <th className="px-2 py-1 font-extrabold">
          <RubyText text={t("test.colExpect")} />
        </th>
        {result && (
          <th className="px-2 py-1 font-extrabold">
            <RubyText text={t("test.colResult")} />
          </th>
        )}
      </tr>
    </thead>
  );
}

function Mark({ pass }: { pass: boolean }) {
  return (
    <span
      className={`ml-1 inline-block rounded-full px-2 pt-0.5 text-sm leading-[1.9] font-extrabold text-white ${pass ? "bg-[#1f7a55]" : "bg-[#b3261e]"}`}
      data-testid="test-mark"
      data-pass={String(pass)}
    >
      <RubyText text={t(pass ? "test.pass" : "test.fail")} />
    </span>
  );
}

const expectOf = (row: TestRow, own: OwnInputs) =>
  row.own
    ? (own[row.no]?.expect ?? t("test.expectError"))
    : t(row.expect === "ok" ? "test.expectOk" : "test.expectError");

/** 幅が 決まって いる 行の 印（📱 スマホの 幅）。 */
function RowDevice({ row }: { row: TestRow }) {
  if (!row.device) return null;
  return (
    <span className="block text-sm text-[#235d6e]" data-testid={`test-row-device-${row.no}`}>
      {row.device === "sp" ? "📱 " : "💻 "}
      <RubyText text={t(row.device === "sp" ? "incident.sp" : "incident.pc")} />
    </span>
  );
}

/** 結果まで うまった 表（確認ページの 行も 入れる。結果の 1文と 確認ページの 画面で 使う）。 */
function ResultTable({
  own,
  kakunin,
  onlyKakunin,
}: {
  own: OwnInputs;
  kakunin: "none" | "open" | "fail";
  /** 確認ページの 行だけ 出す（確認ページの 画面。行動の 判断の 場所を あける）。 */
  onlyKakunin?: boolean;
}) {
  const k = TEST.kakunin;
  return (
    <table
      className="w-full overflow-hidden rounded-xl bg-white text-sm [overflow-wrap:anywhere] md:text-base"
      data-hint-target="test-table"
      data-testid="test-table"
    >
      <TableHead result />
      <tbody>
        {(onlyKakunin ? [] : TEST.rows).map((row) => {
          const input = rowInput(row, own);
          const outcome = outcomeOf({ ...DEFAULT_VALUES, [row.field]: input });
          return (
            <tr key={row.no} className="border-t border-[#efe2c6]">
              <td className="px-2 py-1 font-extrabold">{row.no}</td>
              <td className="px-2 py-1 leading-[2] font-bold">
                <RubyText text={inputText(row, input)} />
                <RowDevice row={row} />
              </td>
              <td className="px-2 py-1 leading-[2] font-bold">
                <RubyText text={expectOf(row, own)} />
              </td>
              <td className="px-2 py-1 leading-[2] font-bold">
                <RubyText text={t(OUTCOME[outcome])} />
                <Mark pass={passOf(row, outcome)} />
              </td>
            </tr>
          );
        })}
        {kakunin !== "none" && (
          <tr
            className={`border-t border-[#efe2c6] ${kakunin === "open" ? "bg-[#fff6d6]" : ""}`}
            data-testid={`test-row-${k.row.no}`}
          >
            <td className="px-2 py-1 font-extrabold">{k.row.no}</td>
            <td className="px-2 py-1 leading-[2] font-bold">
              <RubyText text={k.row.input} />
            </td>
            <td className="px-2 py-1 leading-[2] font-bold">
              <RubyText text={k.row.expect} />
            </td>
            <td className="px-2 py-1 leading-[2] font-bold">
              {kakunin === "fail" && (
                <>
                  <RubyText text={k.seen} />
                  <Mark pass={false} />
                </>
              )}
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

// ── koumoku: テスト項目を 書く ──

function Koumoku({ onDone }: { onDone: () => void }) {
  const k = TEST.koumoku;
  const saved = useTestRun((s) => s.own);
  const ownRows = TEST.rows.filter((r) => r.own);
  const [vals, setVals] = useState<OwnInputs>(
    () =>
      Object.fromEntries(
        ownRows.map((r) => [r.no, saved[r.no] ?? { input: "", expect: "" }]),
      ) as OwnInputs,
  );
  const [res, setRes] = useState<Record<number, OwnRowJudge> | null>(null);
  const [done, setDone] = useState(false);

  const edit = (no: number, key: "input" | "expect", v: string) => {
    setVals((p) => ({ ...p, [no]: { ...p[no]!, [key]: v } }));
    setRes(null);
  };
  const filled = ownRows.every((r) => vals[r.no]?.input.trim() && vals[r.no]?.expect.trim());

  const check = () => {
    const r = Object.fromEntries(
      ownRows.map((row) => [row.no, judgeOwnRow(row, vals[row.no]!.input, vals[row.no]!.expect)]),
    ) as Record<number, OwnRowJudge>;
    setRes(r);
    for (const row of ownRows)
      logAnswer({
        kind: "write",
        itemId: `test:koumoku:${row.no}`,
        label: row.own!.frame,
        answer: `${vals[row.no]!.input} → ${vals[row.no]!.expect}`,
        result: r[row.no]!.ok ? "ok" : "ng",
      });
    if (ownRows.every((row) => r[row.no]!.ok)) {
      playSfx("ok");
      for (const row of ownRows) saveOwnRow(row.no, vals[row.no]!.input, vals[row.no]!.expect);
      setDone(true);
    } else playSfx("ng");
  };

  // 直す ことは、上の 行から 1つだけ
  const miss = res ? ownRows.find((row) => !res[row.no]!.ok) : undefined;
  const missJ = miss && res ? res[miss.no]! : null;
  const fixText =
    !miss || !missJ
      ? ""
      : missJ.input === "empty"
        ? miss.own!.emptyFix
        : missJ.input === "valid"
          ? miss.own!.validFix
          : k.expectFix;

  return (
    <>
      <Lead text={done ? k.ok : k.ask} done={done} />
      <Body>
        {/* 左: 設計書 2.1 の 表（sekkei と 同じ データ） */}
        <section className="flex shrink-0 flex-col gap-2 rounded-2xl border-2 border-[#c9d6e3] bg-white p-3 md:min-h-0 md:shrink md:overflow-y-auto">
          <p className="text-lg font-extrabold text-[#1d3557]">
            📐 <RubyText text={t("test.docTitle")} />
          </p>
          <table className="w-full text-base" data-testid="test-doc">
            <thead>
              <tr className="bg-[#1d3557] text-left text-sm text-white">
                <th className="px-2 py-1 font-extrabold">
                  <RubyText text={t("test.docItem")} />
                </th>
                <th className="px-2 py-1 font-extrabold">
                  <RubyText text={t("test.docNeed")} />
                </th>
                <th className="px-2 py-1 font-extrabold">
                  <RubyText text={t("test.docLimit")} />
                </th>
              </tr>
            </thead>
            <tbody>
              {sekkeiItems().map((it) => (
                <tr
                  key={it.id}
                  className="border-t border-[#d8dee4]"
                  data-hint-target={`test-doc-${it.id}`}
                >
                  <td className="px-2 py-1 leading-[2] font-extrabold">
                    <RubyText text={it.label} />
                  </td>
                  <td className="px-2 py-1 leading-[2] font-bold">
                    <RubyText text={it.need ?? t(it.hissu ? "sekkei.hissu" : "sekkei.nini")} />
                  </td>
                  <td className="px-2 py-1 leading-[2] font-bold">
                    <RubyText text={it.limit} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* 右: テスト項目の 表 */}
        <Side>
          <p
            className="rounded-xl bg-[#8f6626] px-3 py-1 text-base leading-[2] font-extrabold text-white"
            data-testid="test-point"
          >
            🎯 <RubyText text={k.point} />
          </p>
          <table
            className="w-full overflow-hidden rounded-xl bg-white text-base"
            data-testid="test-table"
          >
            <TableHead />
            <tbody>
              {TEST.rows.map((row) =>
                row.own ? (
                  <tr
                    key={row.no}
                    className="border-t border-[#efe2c6] bg-[#fff8e6]"
                    data-testid={`test-row-${row.no}`}
                    data-ok={res ? String(res[row.no]!.ok) : ""}
                  >
                    <td className="px-2 py-1 font-extrabold">
                      {row.no}
                      {res && (
                        <span
                          className={`ml-1 font-extrabold ${res[row.no]!.ok ? "text-[#1f7a4d]" : "text-[#b03a2e]"}`}
                        >
                          {res[row.no]!.ok ? "○" : "✕"}
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-1">
                      <span className="text-sm leading-[2] font-extrabold">
                        <RubyText text={LABEL[row.field]} />
                      </span>
                      <input
                        type="text"
                        size={1}
                        value={vals[row.no]!.input}
                        maxLength={30}
                        disabled={done}
                        onChange={(e) => edit(row.no, "input", e.target.value)}
                        className="min-h-11 w-full rounded-lg border-2 border-[#d9c49d] bg-white px-2 py-0.5 text-base font-bold focus:border-[#1f9b6c] focus:outline-none"
                        data-testid={`test-input-${row.no}`}
                      />
                      <span className="text-cocoa text-xs leading-[2] font-bold">
                        <RubyText text={t("mail.frame")} />
                        {"："}
                        <RubyText text={row.own.frame} />
                      </span>
                    </td>
                    <td className="px-2 py-1 align-top">
                      <input
                        type="text"
                        size={1}
                        value={vals[row.no]!.expect}
                        maxLength={30}
                        disabled={done}
                        onChange={(e) => edit(row.no, "expect", e.target.value)}
                        className="mt-7 min-h-11 w-full rounded-lg border-2 border-[#d9c49d] bg-white px-2 py-0.5 text-base font-bold focus:border-[#1f9b6c] focus:outline-none"
                        data-testid={`test-expect-${row.no}`}
                      />
                    </td>
                  </tr>
                ) : (
                  <tr
                    key={row.no}
                    className="border-t border-[#efe2c6]"
                    data-testid={`test-row-${row.no}`}
                  >
                    <td className="px-2 py-1 font-extrabold">{row.no}</td>
                    <td className="px-2 py-1 leading-[2] font-bold">
                      <RubyText text={inputText(row, row.input ?? "")} />
                      <RowDevice row={row} />
                    </td>
                    <td className="px-2 py-1 leading-[2] font-bold">
                      <RubyText text={expectOf(row, {})} />
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
          {res && !done && miss && (
            <Verdict ok={false} text={`${t("test.koumokuNg", { no: miss.no })}${fixText}`} />
          )}
          <div className="mt-auto flex items-end gap-2">
            {!done && <HintLadder ladder={k.ladder} className="min-w-0 flex-1" />}
            {!done ? (
              <button
                type="button"
                className="btn btn-primary min-h-12 px-6 text-lg"
                disabled={!filled}
                onClick={check}
                data-testid="test-check"
              >
                <RubyText text={t("test.check")} />
              </button>
            ) : (
              <NextButton onClick={onDone} />
            )}
          </div>
        </Side>
      </Body>
    </>
  );
}

// ── yaru: テストする ──

/**
 * 作り物の 予約の フォーム。テストの 画面と、でき上がった ページを 見せる 画面で 使う。
 * メモの 欄は、学生が 打ち合わせで 決めた 形（公開の あとで 足す ときは 出さない）。
 */
export function ReserveForm({
  values,
  people,
  max,
  message,
  width = "pc",
  header,
  onChange,
  onSubmit,
  result = null,
  disabled,
}: {
  /** 欄の 値（書かない 欄は はじめの 値）。 */
  values?: Partial<FormValues>;
  /** 人数の 欄の 値（values.people より 先）。 */
  people?: string;
  /** 人数の 欄の 下に「%max%人まで」と 出す（テストの 画面では 出さない）。 */
  max?: number;
  /** 人数の 欄の 下の 言葉（学習者の 文。ふりがなは ここで 付ける）。 */
  message?: string;
  /** sp = スマホの 形の わく。 */
  width?: IncidentDevice;
  /** 店の 名前の 帯を 出す（作り物の ブラウザの 外で 使う とき）。 */
  header?: boolean;
  onChange?: (id: TestFieldId, v: string) => void;
  onSubmit?: () => void;
  result?: { outcome: TestOutcome; errors: TestFieldId[] } | null;
  disabled?: boolean;
}) {
  const f = TEST.form;
  const memo = kangaeById(kataSaved()).form;
  const all: FormValues = { ...DEFAULT_VALUES, ...values, ...(people ? { people } : {}) };
  const sp = width === "sp";
  return (
    <div
      className={
        sp
          ? "mx-auto my-1 w-full max-w-[300px] shrink-0 overflow-hidden rounded-[30px] border-[8px] border-[#2b2b2b] bg-white text-[#23412e] shadow-xl"
          : "w-full text-[#23412e]"
      }
      data-testid="test-form"
      data-width={width}
    >
      {header && (
        <p className="bg-[#2f6b45] px-4 py-1.5 text-lg font-extrabold text-white [&_rt]:text-white">
          🍵 <RubyText text={t("test.siteName")} />
        </p>
      )}
      <div className="flex flex-col gap-1.5 p-3">
        <p className="text-xl font-extrabold">
          📅 <RubyText text={f.title} />
        </p>
        {f.fields.map((field) => {
          const isMemo = field.id === "memo";
          if (isMemo && !memo) return null;
          const label = isMemo ? memo!.label.replace("%hitotsu%", hitotsuSaved()) : field.label;
          return (
            <div key={field.id} className="flex flex-col gap-1">
              <label className={isMemo || sp ? "flex flex-col gap-0.5" : "flex items-center gap-2"}>
                <span
                  className={`shrink-0 text-base leading-[2] font-extrabold ${isMemo || sp ? "" : "w-16"}`}
                >
                  <RubyText text={label} />
                </span>
                {field.fixed ? (
                  <span className="rounded-lg bg-[#e8efe4] px-2 py-0.5 text-base font-bold sm:flex-1">
                    <RubyText text={all[field.id]} />
                  </span>
                ) : (
                  <input
                    type="text"
                    size={1}
                    value={all[field.id]}
                    maxLength={isMemo ? 120 : 30}
                    disabled={disabled}
                    readOnly={!onChange}
                    onChange={(e) => onChange?.(field.id, e.target.value)}
                    className={`w-full min-w-0 rounded-lg border-2 bg-white px-2 py-0.5 text-base font-bold focus:border-[#1f9b6c] focus:outline-none sm:flex-1 ${onChange ? "min-h-11 md:min-h-0" : ""} ${result?.errors.includes(field.id) ? "border-[#d1242f]" : "border-[#b7cdb0]"}`}
                    data-testid={`test-form-${field.id}`}
                  />
                )}
              </label>
              {field.id === "people" && max !== undefined && (
                <p
                  className={`text-sm leading-[2] font-bold ${sp ? "" : "ml-[4.5rem]"}`}
                  data-testid="test-form-max"
                >
                  <RubyText text={t("test.peopleMax", { max })} />
                </p>
              )}
              {field.id === "people" && message && (
                <p
                  className="rounded-lg bg-[#8f6626] px-3 py-1 text-base leading-[2] font-extrabold text-white [&_rt]:text-white"
                  data-testid="test-form-message"
                >
                  <RubyText text={message} />
                </p>
              )}
            </div>
          );
        })}
        {(onSubmit || header) && (
          <button
            type="button"
            className="min-h-11 self-start rounded-full bg-[#2f6b45] px-8 pt-3 pb-1.5 text-lg font-extrabold text-white shadow-md hover:bg-[#245737] disabled:opacity-50 [&_rt]:text-white"
            disabled={disabled}
            onClick={onSubmit}
            data-testid="test-form-submit"
          >
            <RubyText text={f.button} />
          </button>
        )}
        {result && (
          <div
            className={`rounded-xl px-3 py-1 text-base leading-[2] font-extrabold text-white [&_rt]:text-white ${result.outcome === "ok" ? "bg-[#2f6b45]" : "bg-[#d1242f]"}`}
            role="status"
            data-testid="test-form-result"
            data-outcome={result.outcome}
          >
            {result.outcome === "ok" ? (
              <p>
                ✅ <RubyText text={f.done} />
              </p>
            ) : (
              result.errors.map((e) => (
                <p key={e}>
                  ⚠️ <RubyText text={f.errors[e]} />
                </p>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Yaru({ onDone }: { onDone: () => void }) {
  const y = TEST.yaru;
  const own = useTestRun((s) => s.own);
  const [values, setValues] = useState<FormValues>(DEFAULT_VALUES);
  const [shown, setShown] = useState<{ outcome: TestOutcome; errors: TestFieldId[] } | null>(null);
  /** 行ごとの 結果（押して 出た 物）と、付けた 判定。 */
  const [outcomes, setOutcomes] = useState<Record<number, TestOutcome>>({});
  const [marks, setMarks] = useState<Record<number, boolean>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [device, setDevice] = useState<IncidentDevice>("pc");
  const current = TEST.rows.find((r) => marks[r.no] === undefined);
  const done = !current;

  const change = (id: TestFieldId, v: string) => {
    setValues((p) => ({ ...p, [id]: v }));
    setShown(null);
  };
  const submit = () => {
    if (!current) return;
    playSfx("click");
    // 幅が 決まって いる 行は、その 幅で ためす
    if (current.device && current.device !== device && y.device) {
      setShown(null);
      setMsg({ ok: false, text: `${y.device.sp} ${y.device.swap}` });
      return;
    }
    const errors = actualErrors(values);
    const outcome = outcomeOf(values);
    setShown({ outcome, errors });
    if (!matchesRow(current, rowInput(current, own), values)) {
      setMsg({ ok: false, text: y.mismatch.replace("%no%", String(current.no)) });
      return;
    }
    setMsg(null);
    setOutcomes((p) => ({ ...p, [current.no]: outcome }));
  };
  const mark = (pass: boolean) => {
    if (!current) return;
    const outcome = outcomes[current.no];
    if (!outcome) return;
    const right = passOf(current, outcome) === pass;
    logAnswer({
      kind: "choice",
      itemId: `test:yaru:${current.no}`,
      label: inputText(current, rowInput(current, own)),
      answer: t(pass ? "test.pass" : "test.fail"),
      result: right ? "ok" : "ng",
    });
    if (!right) {
      playSfx("ng");
      setMsg({ ok: false, text: y.markNg });
      return;
    }
    playSfx("ok");
    setMarks((p) => ({ ...p, [current.no]: pass }));
    setMsg({ ok: true, text: y.markOk });
    // 次の 行の ために、フォームを はじめの 値に もどす（結果の 帯は 残す）
    setValues(DEFAULT_VALUES);
  };

  return (
    <>
      <Lead text={done ? y.done : y.ask} done={done} />
      <Body>
        <Browser
          address={
            <>
              <PlainAddress url={TEST.form.url} />
              {(["pc", "sp"] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={device === d}
                  className={`min-h-11 rounded-full px-3 text-sm font-extrabold text-white [&_rt]:text-white ${device === d ? "bg-[#235d6e] ring-2 ring-[#f2c14e]" : "bg-[#7a6a58] hover:bg-[#5c463a]"}`}
                  onClick={() => {
                    playSfx("click");
                    setDevice(d);
                    setShown(null);
                    setMsg(null);
                  }}
                  data-testid={`test-device-${d}`}
                >
                  {d === "pc" ? "💻 " : "📱 "}
                  <RubyText text={t(d === "pc" ? "incident.pc" : "incident.sp")} />
                </button>
              ))}
            </>
          }
        >
          <ReserveForm
            width={device}
            values={values}
            onChange={change}
            onSubmit={submit}
            result={shown}
            disabled={done}
          />
          {!done && (
            <button
              type="button"
              className="mx-3 mb-3 min-h-11 shrink-0 self-start rounded-full bg-[#7a6a58] px-4 py-1 text-sm font-extrabold text-white hover:bg-[#5c463a]"
              onClick={() => {
                playSfx("click");
                setValues(DEFAULT_VALUES);
                setShown(null);
              }}
              data-testid="test-form-reset"
            >
              ↩ <RubyText text={t("test.reset")} />
            </button>
          )}
        </Browser>
        <Side>
          <table
            className="w-full overflow-hidden rounded-xl bg-white text-sm [overflow-wrap:anywhere] md:text-base"
            data-testid="test-table"
          >
            <TableHead result />
            <tbody>
              {TEST.rows.map((row) => {
                const isCur = current?.no === row.no;
                const outcome = outcomes[row.no];
                return (
                  <tr
                    key={row.no}
                    className={`border-t border-[#efe2c6] ${isCur ? "bg-[#fff6d6] outline outline-2 -outline-offset-2 outline-[#e0a100]" : ""}`}
                    data-hint-target={isCur ? "test-row-current" : undefined}
                    data-testid={`test-row-${row.no}`}
                    data-current={String(isCur)}
                    data-marked={marks[row.no] === undefined ? "" : String(marks[row.no])}
                  >
                    <td className="px-2 py-1 font-extrabold">{row.no}</td>
                    <td className="px-2 py-1 leading-[2] font-bold">
                      <RubyText text={inputText(row, rowInput(row, own))} />
                      <RowDevice row={row} />
                    </td>
                    <td className="px-2 py-1 leading-[2] font-bold">
                      <RubyText text={expectOf(row, own)} />
                    </td>
                    <td className="px-2 py-1 leading-[2] font-bold">
                      {outcome && <RubyText text={t(OUTCOME[outcome])} />}
                      {marks[row.no] !== undefined && <Mark pass={marks[row.no]!} />}
                      {isCur && outcome && (
                        <span className="mt-1 flex flex-wrap gap-1">
                          {([true, false] as const).map((p) => (
                            <button
                              key={String(p)}
                              type="button"
                              className={`min-h-11 rounded-full px-3 py-0.5 text-sm font-extrabold text-white [&_rt]:text-white ${p ? "bg-[#1f7a55]" : "bg-[#b3261e]"}`}
                              onClick={() => mark(p)}
                              data-testid={`test-mark-${p ? "pass" : "fail"}`}
                            >
                              <RubyText text={t(p ? "test.pass" : "test.fail")} />
                            </button>
                          ))}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {msg && <Verdict ok={msg.ok} text={msg.text} />}
          <div className="mt-auto flex items-end gap-2">
            {!done && <HintLadder ladder={y.ladder} className="min-w-0 flex-1" />}
            {done && <NextButton onClick={onDone} />}
          </div>
        </Side>
      </Body>
    </>
  );
}

// ── test-issue: イシューを 書く ──

function TestIssue({ onDone }: { onDone: () => void }) {
  const own = useTestRun((s) => s.own);
  const bugRow = TEST.rows.find((r) => r.own && r.field === "phone") ?? TEST.rows.at(-1)!;
  const values = { ...DEFAULT_VALUES, [bugRow.field]: rowInput(bugRow, own) };
  const [made, setMade] = useState(false);
  return (
    <>
      <Lead text={TEST.issue.ask} done={made} />
      <Body>
        <Browser address={<PlainAddress url={TEST.form.url} />}>
          <ReserveForm
            values={values}
            result={{ outcome: outcomeOf(values), errors: [] }}
            disabled
          />
        </Browser>
        <Side>
          <IssueForm
            logId="test:issue"
            spec={TEST.issue}
            repo={TEST.issue.repo}
            no={TEST.issue.no}
            onMade={() => setMade(true)}
            onDone={onDone}
          />
        </Side>
      </Body>
    </>
  );
}

// ── kakunin・tometa: 確認ページ ──

type PageState = "mine" | "other" | "closed" | "stopped";

function Kakunin({ stopped, onDone }: { stopped: boolean; onDone: () => void }) {
  const k = TEST.kakunin;
  const own = useTestRun((s) => s.own);
  const [no, setNo] = useState(String(k.mine));
  const [page, setPage] = useState<PageState>("mine");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [marked, setMarked] = useState(false);
  const closedOk = picked !== null && k.choice.options[picked]?.ok === true;
  const finished = stopped ? page === "stopped" : marked;

  const openPage = () => {
    playSfx("click");
    const n = Number(no.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)));
    if (n === k.mine) {
      setPage("mine");
      setMsg(null);
      return;
    }
    if (n !== k.other) {
      setMsg({ ok: false, text: k.wrongNo });
      return;
    }
    setMsg(null);
    if (stopped) {
      playSfx("ok");
      setPage("stopped");
      return;
    }
    setPage("other");
  };

  const choose = (i: number) => {
    const o = k.choice.options[i]!;
    logAnswer({
      kind: "choice",
      itemId: "test:mieru",
      label: k.choice.ask,
      answer: o.text,
      result: o.ok ? "ok" : "ng",
    });
    playSfx(o.ok ? "ok" : "ng");
    setPicked(i);
    if (o.ok) {
      setPage("closed");
      usePlay.setState({ hintTarget: null });
    }
  };

  const mark = (pass: boolean) => {
    logAnswer({
      kind: "choice",
      itemId: `test:yaru:${k.row.no}`,
      label: k.row.input,
      answer: t(pass ? "test.pass" : "test.fail"),
      result: pass ? "ng" : "ok",
    });
    if (pass) {
      playSfx("ng");
      setMsg({ ok: false, text: TEST.yaru.markNg });
      return;
    }
    playSfx("ok");
    setMsg(null);
    setMarked(true);
  };

  const person = page === "other" ? k.otherPerson : k.me;
  const leadText = stopped
    ? page === "stopped"
      ? k.tometaDone
      : k.tometaAsk
    : closedOk
      ? marked
        ? k.markOk
        : k.markAsk
      : page === "other"
        ? k.choice.ask
        : k.ask;
  const canEdit = stopped ? page !== "stopped" : page === "mine";

  return (
    <>
      <Lead text={leadText} done={finished} />
      <Body>
        <Browser
          address={
            <span
              className="flex min-w-0 flex-1 flex-wrap items-center rounded-2xl bg-white px-3 py-0.5 text-sm font-bold text-[#5c463a]"
              data-hint-target="test-kakunin-address"
              data-testid="test-kakunin-address"
            >
              🔒 {k.url}
              <input
                type="text"
                inputMode="numeric"
                value={no}
                maxLength={6}
                disabled={!canEdit}
                onChange={(e) => setNo(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && canEdit) openPage();
                }}
                className="ml-0.5 min-h-11 w-16 rounded border-2 border-[#f2c14e] bg-[#fffbea] px-1 text-sm font-extrabold text-[#3b2c23] focus:outline-none disabled:border-transparent disabled:bg-transparent"
                data-testid="test-kakunin-no"
              />
              <button
                type="button"
                className="ml-auto min-h-11 rounded-full bg-[#235d6e] px-3 text-sm font-extrabold text-white disabled:opacity-50"
                disabled={!canEdit}
                onClick={openPage}
                data-testid="test-kakunin-open"
              >
                <RubyText text={k.open} />
              </button>
            </span>
          }
        >
          {page === "closed" ? (
            <p
              className="m-auto p-6 text-xl leading-[2] font-extrabold text-[#5c7a64]"
              data-testid="test-kakunin-page"
              data-page="closed"
            >
              🚪 <RubyText text={k.closed} />
            </p>
          ) : page === "stopped" ? (
            <p
              className={`m-4 rounded-2xl bg-white p-6 text-center text-xl leading-[2] font-extrabold text-[#a3352c] ${RED}`}
              data-testid="test-kakunin-page"
              data-page="stopped"
            >
              🚫 <RubyText text={k.stopped} />
            </p>
          ) : (
            <div
              className={`m-3 flex flex-col gap-1 rounded-2xl bg-white p-4 shadow-sm ${page === "other" ? RED : ""}`}
              data-testid="test-kakunin-page"
              data-page={page}
            >
              {page === "other" && (
                <p className="rounded-xl bg-[#d1242f] px-3 py-1 text-lg leading-[2] font-extrabold text-white">
                  ⚠️ <RubyText text={k.alert} />
                </p>
              )}
              <p className="text-xl font-extrabold">
                ✅ <RubyText text={k.title} />
              </p>
              {(["name", "date", "people", "phone"] as const).map((id) => (
                <p key={id} className="flex gap-3 text-lg leading-[2] font-bold">
                  <span className="w-16 shrink-0 font-extrabold">
                    <RubyText text={LABEL[id]} />
                  </span>
                  <RubyText text={person[id]} />
                </p>
              ))}
            </div>
          )}
        </Browser>
        <Side>
          <ResultTable own={own} kakunin={marked || stopped ? "fail" : "open"} onlyKakunin />
          {/* ほかの 人の 予約が 見えた: どう するか（行動の 判断） */}
          {!stopped && (page === "other" || picked !== null) && (
            <div className="flex flex-col gap-1.5" data-testid="test-choice">
              <p className="rounded-xl bg-[#8f6626] px-3 py-1 text-lg leading-[2] font-extrabold text-white">
                <RubyText text={k.choice.ask} />
              </p>
              {k.choice.options.map((o, i) => (
                <button
                  key={i}
                  type="button"
                  disabled={closedOk}
                  className={`rounded-xl border-2 px-3 py-1 text-left text-lg leading-[2] font-extrabold ${picked === i ? "border-[#235d6e] bg-[#e3f1f4]" : "border-[#d9c49d] bg-white hover:bg-[#fff8ea]"}`}
                  onClick={() => choose(i)}
                  data-testid={`test-choice-${i}`}
                >
                  <RubyText text={o.text} />
                </button>
              ))}
              <GlossChips texts={k.choice.options.map((o) => o.text)} ask={k.choice.ask} />
              {picked !== null && (
                <Verdict
                  ok={closedOk}
                  text={k.choice.options[picked]!.verdict}
                  testId="test-choice-verdict"
                />
              )}
            </div>
          )}
          {/* 閉じた あと: 7番に 合格／不合格を 付ける */}
          {!stopped && closedOk && !marked && (
            <span className="flex items-center gap-2" data-testid="test-kakunin-mark">
              {([true, false] as const).map((p) => (
                <button
                  key={String(p)}
                  type="button"
                  className={`min-h-11 rounded-full px-4 py-1 text-base font-extrabold text-white ${p ? "bg-[#1f7a55]" : "bg-[#b3261e]"}`}
                  onClick={() => mark(p)}
                  data-testid={`test-mark-${p ? "pass" : "fail"}`}
                >
                  <RubyText text={t(p ? "test.pass" : "test.fail")} />
                </button>
              ))}
            </span>
          )}
          {msg && <Verdict ok={msg.ok} text={msg.text} />}
          {stopped && page === "stopped" && <Verdict ok text={k.tometaDone} />}
          <div className="mt-auto flex items-end gap-2">
            {!finished && page !== "other" && !closedOk && (
              <HintLadder ladder={k.ladder} className="min-w-0 flex-1" />
            )}
            {finished && <NextButton onClick={onDone} />}
          </div>
        </Side>
      </Body>
    </>
  );
}

// ── kekka: 結果の 1文 ──

const KEKKA_FIX: Record<Exclude<KekkaFix, null>, "fixTotal" | "fixOk" | "fixNg" | "fixPolite"> = {
  total: "fixTotal",
  ok: "fixOk",
  ng: "fixNg",
  polite: "fixPolite",
};

function Kekka({ onDone }: { onDone: () => void }) {
  const k = TEST.kekka;
  const own = useTestRun((s) => s.own);
  const want = tally(own);
  const [text, setText] = useState("");
  const [res, setRes] = useState<{ ok: boolean; fix: KekkaFix } | null>(null);

  const check = () => {
    const r = judgeKekka(text, want);
    setRes(r);
    playSfx(r.ok ? "ok" : "ng");
    logAnswer({
      kind: "write",
      itemId: "test:kekka",
      label: k.ask,
      answer: text,
      result: r.ok ? "ok" : "ng",
    });
  };

  return (
    <>
      <Lead text={res?.ok ? k.ok : k.ask} done={res?.ok} />
      <Body>
        <section className="flex shrink-0 flex-col gap-2 rounded-2xl border-2 border-[#cdbb97] bg-[#fffaf0] p-3 md:min-h-0 md:shrink md:overflow-y-auto">
          <ResultTable own={own} kakunin="fail" />
        </section>
        <Side>
          <label className="flex flex-col gap-1">
            <span className="text-base font-extrabold">
              ✏️ <RubyText text={k.ask} />
            </span>
            <textarea
              value={text}
              maxLength={80}
              rows={3}
              disabled={res?.ok}
              onChange={(e) => {
                setText(e.target.value);
                setRes(null);
              }}
              className="rounded-xl border-2 border-[#d9c49d] bg-white px-3 py-2 text-lg font-bold focus:border-[#1f9b6c] focus:outline-none"
              data-testid="test-kekka-input"
            />
            <span className="text-cocoa text-sm leading-[2] font-bold">
              <RubyText text={t("mail.frame")} />
              {"："}
              <RubyText text={k.frame} />
            </span>
          </label>
          {res && <Verdict ok={res.ok} text={res.ok ? k.ok : k[KEKKA_FIX[res.fix!]]} />}
          <div className="mt-auto flex items-end gap-2">
            {!res?.ok && <HintLadder ladder={k.ladder} className="min-w-0 flex-1" />}
            {!res?.ok ? (
              <button
                type="button"
                className="btn btn-primary min-h-12 px-6 text-lg"
                disabled={text.trim().length < 3}
                onClick={check}
                data-testid="test-check"
              >
                <RubyText text={t("test.check")} />
              </button>
            ) : (
              <NextButton onClick={onDone} />
            )}
          </div>
        </Side>
      </Body>
    </>
  );
}
