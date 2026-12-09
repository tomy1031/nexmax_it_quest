import { useState } from "react";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { formOf } from "@/lib/forms";
import { allPassed, checkFields, type FieldResult } from "@/lib/paper-form";
import { RubyText } from "@/ui/RubyText";

/**
 * 自分で 書く 申込書（台本の panel "form"。mode が どの 申込書かを 決める。src/lib/forms.ts）。
 * - tennyu: 区役所の 転入届（docs/design/08_ランチと飲み会.md §5-2）。家の メモは 小さい 所から 書いて あり、
 *   住所は 日本の 順（大きい 所から）に 並べかえて 書く。
 * - koza: 銀行の 口座開設（§5-3）。メモ（住所・電話番号・会社・会社からの お知らせ）を 見て、勤務先と 取引の 目的まで 書く。
 * 選択式に しない（必ず守るルール3）。「たしかめる」で 欄ごとに ○✕。✕の 欄には 直す こと 1つ（答えの 文は 出さない）。全部 ○ で 次へ。
 */
export function PaperFormPanel({ mode, onDone }: { mode?: string; onDone: () => void }) {
  const spec = formOf(mode);
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [result, setResult] = useState<Record<string, FieldResult> | null>(null);
  const passed = result ? allPassed(result) : false;

  const check = () => {
    const r = checkFields(spec, texts);
    setResult(r);
    playSfx(allPassed(r) ? "ok" : "ng");
  };

  return (
    <div
      className="glass-light pop text-ink flex max-h-[96vh] w-full max-w-5xl flex-col overflow-hidden rounded-[28px]"
      data-testid="yform"
      data-mode={mode ?? "tennyu"}
      data-passed={passed ? "1" : "0"}
    >
      <header className="bg-teal-btn border-teal-deep flex items-center gap-3 border-b-2 px-5 py-3 text-white sm:pr-36">
        <span aria-hidden className="text-2xl">
          {spec.icon}
        </span>
        <span className="text-xl font-extrabold">
          <RubyText text={t(spec.title)} />
        </span>
        <span className="ml-auto text-base font-bold">
          <RubyText text={t(spec.office)} />
        </span>
      </header>
      <p className="bg-paper-2 border-line border-b px-5 py-2 text-lg leading-[1.9] font-extrabold">
        <RubyText text={t(spec.help)} />
      </p>

      <div className="soft-scroll grid min-h-0 flex-1 gap-4 overflow-y-auto p-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,5fr)]">
        {/* 左: 見て 書く メモ（転入届は 家の 住所を 小さい 所から 書いて ある） */}
        <aside
          className="bg-amber-soft border-line-2 self-start rounded-[20px] border-2 border-dashed p-4"
          data-testid="yform-memo"
        >
          <p className="pill pill-amber mb-2 text-sm">
            <RubyText text={t(spec.memoTitle)} />
          </p>
          <dl
            className={
              spec.memoStack
                ? "flex flex-col gap-2 text-base font-bold"
                : "grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-lg font-bold"
            }
          >
            {spec.memo.map((a) => (
              <div key={a.key} className={spec.memoStack ? "" : "contents"}>
                <dt className="text-amber-deep text-sm font-extrabold">
                  <RubyText text={t(a.key)} />
                </dt>
                <dd>
                  <RubyText text={t(a.value)} />
                </dd>
              </div>
            ))}
          </dl>
          {spec.memoNote && (
            <p className="bg-paper text-teal-deep border-line mt-3 rounded-2xl border px-3 py-2 text-sm leading-[1.9] font-extrabold">
              <RubyText text={t(spec.memoNote)} />
            </p>
          )}
        </aside>

        {/* 右: 申込書（紙の 形） */}
        <section className="bg-paper border-line rounded-[20px] border-2">
          {spec.fields.map((l, n) => {
            const id = l.id;
            const r = result?.[id];
            return (
              <div
                key={id}
                className="border-line grid grid-cols-[1.75rem_10rem_1fr_2.25rem] items-start gap-2.5 border-b px-4 py-2.5 last:border-b-0"
              >
                <span
                  aria-hidden
                  className="bg-teal-btn mt-3 grid h-7 w-7 place-items-center rounded-full text-sm font-extrabold text-white"
                >
                  {n + 1}
                </span>
                <div className="flex flex-col pt-1">
                  <span className="text-lg font-extrabold">
                    <RubyText text={t(l.label)} />
                  </span>
                  <span className="text-cocoa text-sm font-bold">
                    <RubyText text={t(l.hint)} />
                  </span>
                </div>
                <div className="flex flex-col gap-1.5">
                  <input
                    className={`input min-h-[52px] w-full text-lg ${r && !r.ok ? "!border-coral-btn" : ""}`}
                    value={texts[id] ?? ""}
                    onChange={(e) => {
                      const v = e.target.value;
                      setTexts((prev) => ({ ...prev, [id]: v }));
                      if (result) setResult(null);
                    }}
                    data-testid={`yform-${id}`}
                  />
                  {r && !r.ok && (
                    <span
                      className="fade-in text-coral-deep text-base leading-[1.9] font-extrabold"
                      data-testid={`yform-fix-${id}`}
                    >
                      <RubyText text={t(r.fix)} />
                    </span>
                  )}
                </div>
                <span
                  className={`mt-2.5 grid h-9 w-9 place-items-center rounded-full text-xl font-extrabold ${
                    r
                      ? r.ok
                        ? "bg-leaf-btn stamp text-white"
                        : "bg-coral-btn stamp text-white"
                      : "text-transparent"
                  }`}
                  data-testid={`yform-mark-${id}`}
                >
                  {r ? (r.ok ? "○" : "✕") : t("yform.blank")}
                </span>
              </div>
            );
          })}
        </section>
      </div>

      <footer className="bg-paper-2 border-line flex flex-wrap items-center gap-3 border-t-2 px-5 py-3">
        {result && (
          <p
            className={`fade-in flex items-center gap-2 text-lg leading-[1.9] font-extrabold ${passed ? "text-leaf-deep" : "text-coral-deep"}`}
            data-testid="yform-verdict"
          >
            <span className={`pill shrink-0 text-sm ${passed ? "pill-leaf" : "pill-amber"}`}>
              <RubyText text={t(passed ? "panel.pass" : "incident.notYet")} />
            </span>
            <RubyText text={t(passed ? spec.ok : "yform.ng")} />
          </p>
        )}
        {passed ? (
          <button
            type="button"
            className="btn btn-primary ml-auto min-h-14 px-7 text-lg"
            onClick={() => {
              spec.onPass?.(texts);
              onDone();
            }}
            data-testid="yform-done"
          >
            <RubyText text={t(spec.go)} />
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary ml-auto min-h-14 px-7 text-lg"
            onClick={check}
            disabled={spec.fields.every((f) => !(texts[f.id] ?? "").trim())}
            data-testid="yform-check"
          >
            <RubyText text={t("yform.submit")} />
          </button>
        )}
      </footer>
    </div>
  );
}
