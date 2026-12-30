import { type CSSProperties, useState } from "react";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { formOf } from "@/lib/forms";
import { allPassed, checkFields, type FieldResult } from "@/lib/paper-form";
import { BtnIcon } from "@/ui/BtnIcon";
import { IconLabel } from "@/ui/IconLabel";
import { PanelHead } from "@/ui/hud/panel-parts";
import { RubyText } from "@/ui/RubyText";

/** 本人の ことを 書く 欄。先生の 画面へ 文字を 送らない。 */
const PRIVATE_FIELDS = new Set(["name", "kana", "birth"]);

/**
 * 自分で 書く 申込書（台本の panel "form"。mode が どの 申込書かを 決める。src/lib/forms.ts）。
 * - tennyu: 区役所の 転入届（docs/design/08_ランチと飲み会.md §5-2）。家の メモは 小さい 所から 書いて あり、
 *   住所は 日本の 順（大きい 所から）に 並べかえて 書く。
 * - koza: 銀行の 口座開設（§5-3）。メモ（住所・電話番号・会社・会社からの お知らせ）を 見て、勤務先と 取引の 目的まで 書く。
 * 選択式に しない（必ず守るルール3）。「たしかめる」で 欄ごとに ○✕。✕の 欄には 直す こと 1つ（答えの 文は 出さない）。全部 ○ で 次へ。
 */
export function PaperFormPanel({ mode, onDone }: { mode?: string; onDone: () => void }) {
  const spec = formOf(mode);
  // 前の 申込書で 書いた 文字を 先に 入れて おく 欄（銀行の 住所: 部屋の 番号だけ 自分で 足す）
  const [initial] = useState<Record<string, string>>(() =>
    Object.fromEntries(spec.fields.flatMap((f) => (f.initial ? [[f.id, t(f.initial)]] : []))),
  );
  const [texts, setTexts] = useState<Record<string, string>>(initial);
  const [result, setResult] = useState<Record<string, FieldResult> | null>(null);
  const passed = result ? allPassed(result) : false;

  const check = () => {
    const r = checkFields(spec, texts);
    setResult(r);
    // 先生の 画面へ: 欄ごとに 1行。本人の 名前・ふりがな・生年月日は 文字を 送らない（○✕だけ）
    for (const f of spec.fields)
      logAnswer({
        kind: "write",
        itemId: `form:${mode ?? "tennyu"}:${f.id}`,
        label: t(f.label),
        answer: PRIVATE_FIELDS.has(f.id) ? "" : (texts[f.id] ?? ""),
        result: r[f.id]?.ok ? "ok" : "ng",
      });
    playSfx(allPassed(r) ? "ok" : "ng");
  };

  return (
    <div
      className="pop text-ink clip-board flex max-h-[min(96vh,var(--panel-h))] w-full max-w-5xl flex-col overflow-hidden"
      data-testid="yform"
      data-mode={mode ?? "tennyu"}
      data-passed={passed ? "1" : "0"}
    >
      <PanelHead icon={spec.icon} title={t(spec.title)} paper band={spec.color}>
        <span className="tag ml-auto" style={{ background: spec.color }}>
          <RubyText text={t(spec.office)} />
        </span>
      </PanelHead>
      <p className="lead-band mx-4 rounded-2xl px-5 pt-3.5 pb-1.5 text-lg leading-snug font-extrabold">
        <RubyText text={t(spec.help)} />
      </p>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto px-4 pt-4 pb-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,5fr)]">
        {/* 左: 見て 書く メモ（転入届は 家の 住所を 小さい 所から 書いて ある） */}
        <aside className="sticky-note self-start px-4 pt-5 pb-4" data-testid="yform-memo">
          <p className="mb-1 font-extrabold text-[#7a5418]">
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
                <dt className={spec.memoStack ? "text-sm text-[#7a5418]" : "text-[#7a5418]"}>
                  <RubyText text={t(a.key)} />
                </dt>
                <dd>
                  <RubyText text={typeof a.value === "function" ? a.value() : t(a.value)} />
                </dd>
              </div>
            ))}
          </dl>
          {spec.memoNote && (
            <p className="mt-2 rounded-xl bg-white/80 px-3 pt-2.5 pb-1 text-sm leading-snug font-extrabold text-[#17697a]">
              <RubyText text={t(spec.memoNote)} />
            </p>
          )}
        </aside>

        {/* 右: 申込書（紙の 形） */}
        <section
          className="print-sheet px-2 pt-3 pb-4"
          style={{ "--band": spec.color } as CSSProperties}
        >
          {spec.fields.map((l) => {
            const id = l.id;
            const r = result?.[id];
            return (
              <div
                key={id}
                className="grid grid-cols-[8.5rem_1fr_2rem] items-center gap-2 rounded-xl px-3 py-2 odd:bg-[#fbf3e0]"
              >
                <div className="flex flex-col">
                  <span className="font-extrabold">
                    <RubyText text={t(l.label)} />
                  </span>
                  <span className="text-sm font-bold text-[#6b5a4a]">
                    <RubyText text={t(l.hint)} />
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <input
                    className="input w-full text-lg"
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
                      className="text-base leading-snug font-extrabold text-[#a33c29]"
                      data-testid={`yform-fix-${id}`}
                    >
                      <RubyText text={t(r.fix)} />
                    </span>
                  )}
                </div>
                <span
                  className={`text-center text-2xl font-extrabold ${
                    r ? (r.ok ? "text-[#1f7a4d]" : "text-[#b03a2e]") : "text-transparent"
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

      <footer className="flex flex-wrap items-center gap-3 px-5 pt-2 pb-4">
        {result && (
          <p className={`text-lg ${passed ? "say-ok" : "say-ng"}`} data-testid="yform-verdict">
            <RubyText text={t(passed ? spec.ok : "yform.ng")} />
          </p>
        )}
        {passed ? (
          <button
            type="button"
            className="btn btn-primary ml-auto min-h-14 px-8 text-xl"
            onClick={() => {
              spec.onPass?.(texts);
              onDone();
            }}
            data-testid="yform-done"
          >
            <IconLabel label={spec.go} />
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary ml-auto min-h-14 px-8 text-xl"
            onClick={check}
            disabled={spec.fields.every(
              (f) => !(texts[f.id] ?? "").trim() || (texts[f.id] ?? "") === (initial[f.id] ?? ""),
            )}
            data-testid="yform-check"
          >
            <BtnIcon name="check" /> <RubyText text={t(spec.submit ?? "yform.submit")} />
          </button>
        )}
      </footer>
    </div>
  );
}
