import { Fragment, useState } from "react";
import { Redirect, useLocation, useSearch } from "wouter";
import { ListenWeeks } from "@/app/ListenWeeks";
import { useSetupComplete } from "@/app/use-setup";
import type { Skit } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import { partLabels, shiftWeek, skitById, SKITS, skitText, type SkitPart } from "@/lib/homework";
import { loadHoliday } from "@/lib/homework-records";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { GlossChips } from "@/ui/GlossChips";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";

const BASE = import.meta.env.BASE_URL;

/**
 * スキット（宿題。docs/design/04_ことばと読む補助.md §13）。
 * - /skits … 配る スキットの 一覧。
 * - /skits/:id … 台本。学生は 家で 両方の 役を 声に 出して 覚える（片方の 役を かくして 練習できる）。
 *   先生は 印刷できる（新入社員の 名前の 所は、学生が 自分の 名前を 書く 線に なる）。
 * 確かめるのは 教室（ペアで 紙を 見ないで 言う。役は 当日 くじ）。アプリでは 答えさせない。
 * 休みの 週（§15）は 先生の 端末に だけ 残る。先生の 画面から 開いた とき（?class=学校:期）は、週の 番号を ずらして 出す。
 */
export default function SkitScreen({ skitId }: { skitId?: string }) {
  if (!skitId) return <SkitList />;
  const skit = skitById(skitId);
  if (!skit) return <Redirect to="/skits" />;
  return <SkitPage key={skit.id} skit={skit} />;
}

function Header({ onBack, title }: { onBack: () => void; title: string }) {
  return (
    <header className="relative flex min-h-[76px] flex-wrap items-center justify-between gap-3 print:hidden">
      <button
        type="button"
        className="btn btn-ghost z-10 shrink-0 self-start px-4 py-2 text-sm md:self-center"
        onClick={() => {
          playSfx("click");
          onBack();
        }}
        data-testid="skit-back"
      >
        ← <RubyText text={t("wset.back")} />
      </button>
      <div className="pointer-events-none order-last flex w-full justify-center md:absolute md:inset-x-0 md:top-0 md:order-none md:w-auto">
        <div className="relative flex h-[76px] min-w-[300px] items-start justify-center px-12 sm:px-[72px]">
          <img
            src={`${BASE}img/ui/ribbon-rainbow.webp`}
            alt=""
            className="absolute inset-0 h-full w-full drop-shadow-[0_4px_8px_rgba(74,52,38,0.16)]"
          />
          <h1 className="text-ink relative mt-[13px] text-[17px] leading-tight font-black whitespace-nowrap sm:text-[20px]">
            🎭 <RubyText text={title} />
          </h1>
        </div>
      </div>
      <span className="hidden w-24 md:block" aria-hidden />
    </header>
  );
}

function SkitList() {
  const [, navigate] = useLocation();
  const setupOk = useSetupComplete();
  const { query, weekOf } = useClassWeeks();
  return (
    <main className="bg-pastel-page pretty-scroll h-full overflow-y-auto" data-testid="skit-list">
      <div className="mx-auto flex w-full max-w-[980px] flex-col gap-4 px-4 pt-3 pb-10 md:px-6">
        <Header onBack={() => navigate(setupOk ? "/words" : "/")} title={t("skit.title")} />
        <div className="flex items-end gap-2">
          <img
            src={`${BASE}img/nexmax/book.webp`}
            alt=""
            className="bob h-20 w-20 shrink-0 drop-shadow-[0_6px_10px_rgba(74,52,38,0.2)]"
          />
          <p className="glass-rainbow text-ink mb-2 rounded-[22px] rounded-bl-md px-4 py-2.5 text-sm leading-relaxed font-extrabold sm:text-base">
            <RubyText text={t("skit.lead")} />
          </p>
        </div>
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {SKITS.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                className="glass flex h-full w-full flex-col items-start gap-1.5 rounded-[24px] border-[3px] border-[#e6d4b3] px-5 py-4 text-left transition hover:-translate-y-0.5"
                onClick={() => {
                  playSfx("click");
                  navigate(`/skits/${s.id}${query}`);
                }}
                data-testid={`skit-open-${s.id}`}
              >
                <span className="text-ink text-xl leading-snug font-black">
                  <RubyText text={t("skit.name", { title: s.title })} />
                </span>
                <span className="rounded-full bg-[#2d6fb0] px-3 pt-2.5 pb-0.5 text-xs leading-tight font-extrabold text-white">
                  <RubyText
                    text={t("skit.when", { week: weekOf(s.week), present: weekOf(s.present) })}
                  />
                </span>
                <span className="text-cocoa text-sm leading-relaxed font-bold">
                  <RubyText text={s.scene} />
                </span>
              </button>
            </li>
          ))}
        </ul>
        <GlossChips texts={SKITS.map((s) => s.scene)} />
        {/* 週ごとの 聞く 練習（docs/design/16_社長の話.md §11） */}
        <h2 className="text-ink mt-2 text-xl leading-relaxed font-black">
          🎧 <RubyText text={t("listenList.hwTitle")} />
        </h2>
        <ListenWeeks />
        {/* 第22週の 宿題: チームの 発表で 自分が 言う 文（§15） */}
        <button
          type="button"
          className="btn btn-ghost self-start px-5 py-2.5 text-base"
          onClick={() => {
            playSfx("click");
            navigate("/happyo");
          }}
          data-testid="skit-happyo"
        >
          <span aria-hidden>🎤</span>
          <RubyText text={t("happyo.open")} />
        </button>
      </div>
    </main>
  );
}

/** 先生の 画面の「休みの 週」で ずらした 週（学生が ふつうに 開いた ときは、台本の 週の まま）。 */
function useClassWeeks() {
  const search = useSearch();
  const classKey = new URLSearchParams(search).get("class");
  const holiday = classKey ? loadHoliday(classKey) : null;
  return {
    query: classKey ? `?class=${encodeURIComponent(classKey)}` : "",
    weekOf: (week: number) => shiftWeek(week, holiday),
  };
}

/** 台本の 文（%nickname% の 所は、画面では 自分の 名前、印刷では 名前を 書く 線）。 */
function SkitLineText({ text, name }: { text: string; name: string }) {
  const parts = text.split("%nickname%");
  return (
    <>
      {parts.map((p, i) => (
        <Fragment key={i}>
          {i > 0 && (
            <>
              <span className="print:hidden">{name}</span>
              <span className="hidden print:inline">＿＿＿＿</span>
            </>
          )}
          {p && <RubyText text={p} />}
        </Fragment>
      ))}
    </>
  );
}

function SkitPage({ skit }: { skit: Skit }) {
  const [, navigate] = useLocation();
  const nickname = useGame((s) => s.profile.nickname) || t("skit.you");
  const [hide, setHide] = useState<SkitPart | null>(null);
  const [shown, setShown] = useState<Record<number, true>>({});
  const { query, weekOf } = useClassWeeks();
  const present = weekOf(skit.present);
  const roleOf = (id: string) => skit.roles.find((r) => r.id === id);

  return (
    <main
      className="bg-pastel-page pretty-scroll h-full overflow-y-auto print:h-auto print:overflow-visible print:bg-white print:bg-none"
      data-testid="skit-page"
      data-skit={skit.id}
    >
      <div className="mx-auto flex w-full max-w-[980px] flex-col gap-4 px-4 pt-3 pb-10 md:px-6 print:max-w-none print:gap-2 print:p-0">
        <Header
          onBack={() => navigate(`/skits${query}`)}
          title={t("skit.name", { title: skit.title })}
        />

        {/* 印刷の ときだけ: 題と 名前の 欄 */}
        <div className="hidden items-end justify-between gap-4 border-b-2 border-[#4a3426] pb-1 print:flex">
          <p className="text-xl font-black">
            <RubyText text={t("skit.printTitle", { title: skit.title, present })} />
          </p>
          <p className="text-base font-bold">
            <RubyText text={t("wset.printName")} />
            <span className="inline-block w-48 border-b border-[#4a3426]" />
          </p>
        </div>

        <section className="glass-rainbow flex flex-col gap-2 rounded-[26px] px-5 py-4 print:border print:border-[#4a3426] print:bg-white print:shadow-none">
          <p className="text-ink text-base leading-relaxed font-extrabold">
            <RubyText text={skit.scene} />
          </p>
          <p className="text-cocoa text-sm leading-relaxed font-bold" data-testid="skit-how">
            <RubyText text={t("skit.how", { present })} />
          </p>
          <p className="flex flex-wrap gap-2 text-sm font-bold">
            {(["a", "b"] as const).map((p) => (
              <span
                key={p}
                className={`rounded-full px-3 pt-2.5 pb-0.5 leading-tight font-extrabold text-white ${p === "a" ? "bg-[#2d6fb0]" : "bg-[#b0487a]"} print:border print:border-[#4a3426] print:bg-white print:text-[#4a3426]`}
              >
                <RubyText
                  text={t(p === "a" ? "skit.partA" : "skit.partB", {
                    who: partLabels(skit, p).join(t("skit.sep")),
                  })}
                />
              </span>
            ))}
          </p>
        </section>

        {/* 練習の 道具: 片方の 役を かくす・印刷 */}
        <div className="glass flex flex-wrap items-center gap-3 rounded-[24px] px-4 py-3 print:hidden">
          {(["a", "b"] as const).map((p) => (
            <button
              key={p}
              type="button"
              className={`btn ${hide === p ? "btn-sky" : "btn-ghost"} px-4 py-2 text-base`}
              aria-pressed={hide === p}
              onClick={() => {
                playSfx("click");
                setHide((h) => (h === p ? null : p));
                setShown({});
              }}
              data-testid={`skit-hide-${p}`}
            >
              <span aria-hidden>🙈</span>
              <RubyText text={t(p === "a" ? "skit.hideA" : "skit.hideB")} />
            </button>
          ))}
          <button
            type="button"
            className="btn btn-ghost px-4 py-2 text-base"
            onClick={() => {
              playSfx("click");
              window.print();
            }}
            data-testid="skit-print"
          >
            <span aria-hidden>🖨️</span>
            <RubyText text={t("wset.print")} />
          </button>
        </div>
        {hide && (
          <p className="text-cocoa -mt-2 text-sm font-bold print:hidden">
            <RubyText text={t("skit.tapHidden")} />
          </p>
        )}

        <ol className="flex flex-col gap-2 print:gap-1" data-testid="skit-lines">
          {skit.lines.map((l, i) => {
            const role = roleOf(l.role);
            const part = role?.part ?? "a";
            const hidden = hide === part && !shown[i];
            const spoken = skitText(l.text, nickname);
            return (
              <li
                key={i}
                className={`flex items-start gap-3 rounded-2xl border-2 bg-white/85 px-3 py-2 print:break-inside-avoid print:border-[#4a3426] print:bg-white print:py-1 ${part === "a" ? "border-[#bcd6ef]" : "border-[#efc6da]"}`}
                data-testid="skit-line"
                data-part={part}
                data-hidden={hidden ? "1" : "0"}
              >
                <span className="text-cocoa w-6 shrink-0 pt-2 text-right text-sm font-black tabular-nums">
                  {i + 1}
                </span>
                <span
                  className={`w-28 shrink-0 pt-1.5 text-sm leading-snug font-extrabold ${part === "a" ? "text-[#1f5c96]" : "text-[#8f2f60]"} print:text-[#4a3426]`}
                >
                  {role && <SkitLineText text={role.name} name={nickname} />}
                </span>
                <span className="flex flex-1 flex-col gap-0.5">
                  {hidden ? (
                    <button
                      type="button"
                      className="w-full rounded-xl border-2 border-dashed border-[#d9c39d] bg-[#fffbf0] px-3 py-1.5 text-left text-lg font-extrabold text-[#8b6953]"
                      onClick={() => setShown((m) => ({ ...m, [i]: true }))}
                      data-testid="skit-reveal"
                    >
                      <RubyText text={t("skit.hidden")} />
                    </button>
                  ) : (
                    <span className="text-ink text-lg leading-[2] font-extrabold" lang="ja">
                      <SkitLineText text={l.text} name={nickname} />
                    </span>
                  )}
                  {l.note && (
                    <span className="text-cocoa text-xs font-bold">
                      <RubyText text={t("skit.note", { note: l.note })} />
                    </span>
                  )}
                </span>
                {!hidden && (
                  <span className="shrink-0 pt-1 print:hidden">
                    <SpeakButton text={spoken} who={l.role} variant="icon" />
                  </span>
                )}
              </li>
            );
          })}
        </ol>
        <p className="hidden text-sm font-bold print:block">
          <RubyText text={t("skit.printHow")} />
        </p>
      </div>
    </main>
  );
}
