import { useState } from "react";
import { playSfx } from "@/lib/audio";
import { t, type UiKey } from "@/lib/t";
import {
  checkForm,
  EMPTY_FORM,
  FORM_FIELDS,
  formPassed,
  HOME_ADDRESS,
  type FieldResult,
  type FormFieldId,
  type FormTexts,
  setWrittenName,
} from "@/lib/yakusho-form";
import { RubyText } from "@/ui/RubyText";

/** 欄の 見出しと 小さい 説明。 */
const LABEL: Record<FormFieldId, { label: UiKey; hint: UiKey; wide?: boolean }> = {
  name: { label: "yform.name", hint: "yform.nameHint" },
  kana: { label: "yform.kana", hint: "yform.kanaHint" },
  country: { label: "yform.country", hint: "yform.countryHint" },
  address: { label: "yform.address", hint: "yform.addressHint", wide: true },
};

/**
 * 区役所の 申請書（台本の panel "form"・mode "tennyu"。docs/design/08_ランチと飲み会.md §5-2）。
 * 名前（ローマ字）・フリガナ（カタカナ）・国籍・地域・新しい 住所を 自分で 書く（選択式に しない。必ず守るルール3）。
 * 左の 家の メモは 小さい 所から 書いて あり、住所は 日本の 順（大きい 所から）に 並べかえて 書く。
 * 「たしかめる」で 欄ごとに ○✕。✕の 欄には 直す こと 1つ（答えの 文は 出さない）。全部 ○ で 次へ。
 */
export function YakushoFormPanel({ onDone }: { onDone: () => void }) {
  const [texts, setTexts] = useState<FormTexts>(EMPTY_FORM);
  const [result, setResult] = useState<Record<FormFieldId, FieldResult> | null>(null);
  const passed = result ? formPassed(result) : false;

  const check = () => {
    const r = checkForm(texts);
    setResult(r);
    playSfx(formPassed(r) ? "ok" : "ng");
  };

  return (
    <div
      className="pop text-ink flex max-h-[96vh] w-full max-w-5xl flex-col overflow-hidden rounded-[24px] border-[3px] border-[#d9cbb3] bg-[#fffdf7] shadow-2xl"
      data-testid="yform"
      data-passed={passed ? "1" : "0"}
    >
      <header className="flex items-center gap-3 bg-[#2f5d8a] px-4 py-2 text-white sm:pr-36">
        <span aria-hidden className="text-2xl">
          📝
        </span>
        <span className="text-xl font-extrabold">
          <RubyText text={t("yform.title")} />
        </span>
        <span className="ml-auto font-bold">
          <RubyText text={t("yform.office")} />
        </span>
      </header>
      <p className="border-b border-[#e6d4b3] bg-[#fff4dc] px-4 py-1 text-lg font-extrabold">
        <RubyText text={t("yform.help")} />
      </p>

      <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto p-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,5fr)]">
        {/* 左: 家の 住所の メモ（小さい 所から 書いて ある） */}
        <aside
          className="self-start rounded-2xl border-2 border-dashed border-[#c9a36a] bg-[#fff9e8] p-3"
          data-testid="yform-memo"
        >
          <p className="mb-1 font-extrabold text-[#7a5418]">
            <RubyText text={t("yform.memo")} />
          </p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-lg font-bold">
            {HOME_ADDRESS.map((a) => (
              <div key={a.key} className="contents">
                <dt className="text-[#7a5418]">
                  <RubyText text={t(a.key)} />
                </dt>
                <dd>
                  <RubyText text={t(a.value)} />
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 rounded-xl bg-white px-2 py-1 text-sm font-extrabold text-[#2f5d8a]">
            <RubyText text={t("yform.order")} />
          </p>
        </aside>

        {/* 右: 申請書（紙の 形） */}
        <section className="rounded-2xl border-2 border-[#2f5d8a] bg-white">
          {FORM_FIELDS.map((id) => {
            const r = result?.[id];
            const l = LABEL[id];
            return (
              <div
                key={id}
                className="grid grid-cols-[8.5rem_1fr_2rem] items-center gap-2 border-b border-[#cfdcea] px-3 py-2 last:border-b-0"
              >
                <div className="flex flex-col">
                  <span className="font-extrabold">
                    <RubyText text={t(l.label)} />
                  </span>
                  <span className="text-sm font-bold text-[#57606a]">
                    <RubyText text={t(l.hint)} />
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <input
                    className="input w-full text-lg"
                    value={texts[id]}
                    onChange={(e) => {
                      const v = e.target.value;
                      setTexts((prev) => ({ ...prev, [id]: v }));
                      if (result) setResult(null);
                    }}
                    data-testid={`yform-${id}`}
                  />
                  {r && !r.ok && (
                    <span
                      className="text-base font-extrabold text-[#b03a2e]"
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

      <footer className="flex flex-wrap items-center gap-3 border-t-2 border-[#efe2c6] bg-[#fff9ec] p-3">
        {result && (
          <p
            className={`text-lg font-extrabold ${passed ? "text-[#1f7a4d]" : "text-[#b03a2e]"}`}
            data-testid="yform-verdict"
          >
            <RubyText text={t(passed ? "yform.ok" : "yform.ng")} />
          </p>
        )}
        {passed ? (
          <button
            type="button"
            className="btn btn-primary ml-auto min-h-12 px-6 text-lg"
            onClick={() => {
              setWrittenName(texts.name);
              onDone();
            }}
            data-testid="yform-done"
          >
            <RubyText text={t("yform.go")} />
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary ml-auto min-h-12 px-6 text-lg"
            onClick={check}
            disabled={FORM_FIELDS.every((id) => !texts[id].trim())}
            data-testid="yform-check"
          >
            <RubyText text={t("yform.submit")} />
          </button>
        )}
      </footer>
    </div>
  );
}
