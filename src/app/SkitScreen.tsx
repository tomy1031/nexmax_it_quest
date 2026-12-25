import { Fragment, useState } from "react";
import { Redirect, useLocation, useSearch } from "wouter";
import { ListenWeeks } from "@/app/ListenWeeks";
import { GuideSay, ScreenHead } from "@/app/screen-parts";
import { Thumb } from "@/app/thumbs";
import { useSetupComplete } from "@/app/use-setup";
import type { Skit } from "@/content/schema";
import { playSfx } from "@/lib/audio";
import { partLabels, shiftWeek, skitById, SKITS, skitText, type SkitPart } from "@/lib/homework";
import { loadHoliday } from "@/lib/homework-records";
import { useGame } from "@/lib/store";
import { t } from "@/lib/t";
import { EmojiPic } from "@/ui/EmojiPic";
import { GlossChips } from "@/ui/GlossChips";
import { RubyText } from "@/ui/RubyText";
import { SpeakButton } from "@/ui/SpeakButton";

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
  return <ScreenHead onBack={onBack} testid="skit-back" icon="🎭" title={title} />;
}

function SkitList() {
  const [, navigate] = useLocation();
  const setupOk = useSetupComplete();
  const { query, weekOf } = useClassWeeks();
  return (
    <main className="bg-pastel-page pretty-scroll h-full overflow-y-auto" data-testid="skit-list">
      <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-4 px-4 pt-3 pb-12 md:px-6">
        <Header onBack={() => navigate(setupOk ? "/words" : "/")} title={t("skit.title")} />
        <GuideSay text={t("skit.lead")} />
        <ul className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {SKITS.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                className="pick-card h-full w-full items-center py-3 pr-4 pl-3 text-left"
                onClick={() => {
                  playSfx("click");
                  navigate(`/skits/${s.id}${query}`);
                }}
                data-testid={`skit-open-${s.id}`}
              >
                <Thumb of="talks" id={s.id} className="h-28 w-28" />
                <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                  <span className="text-ink text-xl leading-relaxed font-black">
                    <RubyText text={t("skit.name", { title: s.title })} />
                  </span>
                  <span className="tag tag-teal">
                    <RubyText
                      text={t("skit.when", { week: weekOf(s.week), present: weekOf(s.present) })}
                    />
                  </span>
                  <span className="text-cocoa text-sm leading-[1.9] font-bold">
                    <RubyText text={s.scene} />
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <GlossChips texts={SKITS.map((s) => s.scene)} />
        {/* 週ごとの 聞く 練習（docs/design/16_社長の話.md §11） */}
        <h2 className="text-ink mt-3 flex items-center gap-2 text-2xl leading-relaxed font-black">
          <EmojiPic ch="🎧" /> <RubyText text={t("listenList.hwTitle")} />
        </h2>
        <ListenWeeks />
        {/* 第22週の 宿題: チームの 発表で 自分が 言う 文（§15） */}
        <button
          type="button"
          className="btn btn-sub self-start px-6 pt-3 pb-2 text-lg"
          onClick={() => {
            playSfx("click");
            navigate("/happyo");
          }}
          data-testid="skit-happyo"
        >
          <EmojiPic ch="🎤" className="text-xl" />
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

        <section className="glass-rainbow flex items-center gap-4 rounded-[var(--r-card)] px-5 py-4 print:block print:border print:border-[#4a3426] print:bg-white print:shadow-none">
          <span className="max-sm:hidden print:hidden">
            <Thumb of="talks" id={skit.id} className="h-32 w-32" />
          </span>
          <div className="flex min-w-0 flex-col gap-1.5">
            <p className="text-ink text-lg leading-relaxed font-extrabold">
              <RubyText text={skit.scene} />
            </p>
            <p className="text-cocoa text-sm leading-relaxed font-bold" data-testid="skit-how">
              <RubyText text={t("skit.how", { present })} />
            </p>
            <p className="flex flex-wrap gap-2 text-sm font-bold">
              {(["a", "b"] as const).map((p) => (
                <span
                  key={p}
                  className={`tag text-sm ${p === "a" ? "tag-teal" : "tag-coral"} print:border print:border-[#4a3426] print:bg-white print:text-[#4a3426]`}
                >
                  <RubyText
                    text={t(p === "a" ? "skit.partA" : "skit.partB", {
                      who: partLabels(skit, p).join(t("skit.sep")),
                    })}
                  />
                </span>
              ))}
            </p>
          </div>
        </section>

        {/* 練習の 道具: 片方の 役を かくす・印刷 */}
        <div className="flex flex-wrap items-center gap-2.5 px-1 print:hidden">
          {(["a", "b"] as const).map((p) => (
            <button
              key={p}
              type="button"
              className={`btn ${hide === p ? "btn-gold" : "btn-sub"} px-4 pt-2.5 pb-1.5 text-base leading-snug`}
              aria-pressed={hide === p}
              onClick={() => {
                playSfx("click");
                setHide((h) => (h === p ? null : p));
                setShown({});
              }}
              data-testid={`skit-hide-${p}`}
            >
              <EmojiPic ch="🙈" className="text-xl" />
              <RubyText text={t(p === "a" ? "skit.hideA" : "skit.hideB")} />
            </button>
          ))}
          <button
            type="button"
            className="btn btn-sub px-4 pt-2.5 pb-1.5 text-base leading-snug sm:ml-auto"
            onClick={() => {
              playSfx("click");
              window.print();
            }}
            data-testid="skit-print"
          >
            <EmojiPic ch="🖨️" className="text-xl" />
            <RubyText text={t("wset.print")} />
          </button>
        </div>
        {hide && (
          <p className="text-cocoa -mt-2 text-sm font-bold print:hidden">
            <RubyText text={t("skit.tapHidden")} />
          </p>
        )}

        <ol className="flex flex-col gap-4 pt-1 print:gap-1" data-testid="skit-lines">
          {skit.lines.map((l, i) => {
            const role = roleOf(l.role);
            const part = role?.part ?? "a";
            const hidden = hide === part && !shown[i];
            const spoken = skitText(l.text, nickname);
            return (
              <li
                key={i}
                className={`relative flex w-full max-w-[46rem] items-end gap-2.5 rounded-[1.6rem] border-4 border-white px-5 pt-4 pb-2 shadow-[var(--lift-s)] print:max-w-none print:break-inside-avoid print:items-start print:rounded-2xl print:border-2 print:border-[#4a3426] print:bg-white print:py-1 print:shadow-none ${part === "a" ? "self-start rounded-bl-md bg-[#e6f5f3]" : "self-end rounded-br-md bg-[#ffece6]"}`}
                data-testid="skit-line"
                data-part={part}
                data-hidden={hidden ? "1" : "0"}
              >
                <span
                  className={`tag absolute -top-4 left-4 text-sm print:static print:w-32 print:shrink-0 print:justify-start print:bg-white print:px-0 print:text-[#4a3426] ${part === "a" ? "tag-teal" : "tag-coral"}`}
                >
                  <span className="mr-1.5 tabular-nums">{i + 1}</span>
                  {role && <SkitLineText text={role.name} name={nickname} />}
                </span>
                <span className="flex flex-1 flex-col gap-0.5">
                  {hidden ? (
                    <button
                      type="button"
                      className="slot-empty w-full rounded-2xl border-[3px] px-4 pt-2.5 pb-1.5 text-left text-lg font-extrabold hover:bg-white"
                      onClick={() => setShown((m) => ({ ...m, [i]: true }))}
                      data-testid="skit-reveal"
                    >
                      <RubyText text={t("skit.hidden")} />
                    </button>
                  ) : (
                    <span
                      className="text-ink text-xl leading-[1.95] font-extrabold print:text-lg"
                      lang="ja"
                    >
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
                  <span className="shrink-0 pb-1 print:hidden">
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
