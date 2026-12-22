import { useState } from "react";
import shiryoJson from "@content/shiryo.json";
import type { ShiryoFile } from "@/content/schema";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { t } from "@/lib/t";
import { HintLadder } from "@/ui/hud/HintLadder";
import { RubyText } from "@/ui/RubyText";

const DATA = shiryoJson as ShiryoFile;

/** 画面の 手順（台本の mode を「,」で 分けた 1つ）。 */
type ShiryoStep = { kind: "pick" } | { kind: "find"; no: string } | { kind: "read"; no: string };

/** 「pick,find:3-2,read:3-2」を 手順の ならびに する（知らない 物は 飛ばす）。 */
function parseShiryoMode(mode: string): ShiryoStep[] {
  const out: ShiryoStep[] = [];
  for (const part of mode.split(",")) {
    const [kind, no] = part.trim().split(":");
    if (kind === "pick") out.push({ kind: "pick" });
    else if ((kind === "find" || kind === "read") && no) out.push({ kind, no });
  }
  return out.length > 0 ? out : [{ kind: "pick" }];
}

const fillNo = (s: string, no: string) => s.replaceAll("%no%", no);
/** 目次の 番号の 深さ（「3」= 0・「3-2」= 1）。 */
const depth = (no: string) => no.split("-").length - 1;
const LATEST = DATA.pick.files.find((f) => f.correct) ?? DATA.pick.files[0]!;

type Verdict = { ok: boolean; text: string; okuda?: string };

/**
 * 資料の 画面（台本の panel "shiryo"。docs/design/13_はじめての日.md §7）。
 * お客さまの 会社の 共有フォルダ（作り物）。上に いつも「今日 読む 所」の メモ。
 *   pick       … 仕様書が 2つ（古い・最新）。日付と 札を 見て 最新を 開く（古い 方は 奥田さんが「日付を 見ましょう。」）
 *   find:<番号> … 左の 長い 目次から、番号で さがして 押す（「多い」は 目次の 長さで 見せる）
 *   read:<番号> … 右の 短い 本文を 読んで、問いに 答える（本文は 横に 出した まま）
 * 判定は ぼかさない。何回 まちがえても 先へ 進める。次の ステージ「仕様書の とおりに 作る」も この 画面を 使う。
 */
export function ShiryoPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  const steps = parseShiryoMode(mode);
  const [si, setSi] = useState(0);
  const [qi, setQi] = useState(0);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [found, setFound] = useState<string | null>(null);
  const step = steps[si];
  const done = !step;
  // 本文に 出す 番号（さがして 見つけた 所・読む 所）
  const shownNo =
    step?.kind === "read"
      ? step.no
      : step?.kind === "find"
        ? found
        : ([...steps].reverse().find((s) => s.kind !== "pick") as { no: string } | undefined)?.no;
  const section = shownNo ? DATA.sections.find((x) => x.no === shownNo) : undefined;
  const tocRow = shownNo ? DATA.toc.find((r) => r.no === shownNo) : undefined;
  const questions =
    step?.kind === "read" ? DATA.read.questions.filter((q) => q.section === step.no) : [];
  const question = questions[qi];

  const next = () => {
    setVerdict(null);
    setQi(0);
    setSi((n) => n + 1);
  };
  const judge = (ok: boolean, itemId: string, label: string, answer: string, v: Verdict) => {
    logAnswer({ kind: "choice", itemId, label, answer, result: ok ? "ok" : "ng" });
    playSfx(ok ? "ok" : "click");
    setVerdict(v);
  };

  const pickFile = (id: string) => {
    if (step?.kind !== "pick" || verdict?.ok) return;
    const f = DATA.pick.files.find((x) => x.id === id)!;
    const ok = Boolean(f.correct);
    judge(ok, "shiryo:pick", DATA.pick.ask, `${f.name} ${f.version} (${f.date})`, {
      ok,
      text: ok ? DATA.pick.ok : DATA.pick.ng,
      okuda: ok ? undefined : DATA.pick.ngOkuda,
    });
    if (ok) window.setTimeout(next, 1400);
  };

  const pickRow = (no: string) => {
    if (step?.kind !== "find" || verdict?.ok) return;
    const ok = no === step.no;
    const row = DATA.toc.find((r) => r.no === no);
    judge(
      ok,
      `shiryo:find:${step.no}`,
      fillNo(DATA.find.ask, step.no),
      `${no} ${row?.title ?? ""}`,
      {
        ok,
        text: fillNo(ok ? DATA.find.ok : DATA.find.ng, step.no),
      },
    );
    if (!ok) return;
    setFound(no);
    window.setTimeout(next, 1200);
  };

  const answer = (k: number) => {
    if (!question || verdict?.ok) return;
    const o = question.options[k]!;
    const ok = Boolean(o.correct);
    judge(ok, `shiryo:read:${question.id}`, question.q, o.text, {
      ok,
      text: ok ? question.ok : DATA.read.ng,
    });
  };
  const afterOk = () => {
    if (qi < questions.length - 1) {
      setVerdict(null);
      setQi(qi + 1);
    } else next();
  };

  const ask =
    step?.kind === "pick"
      ? DATA.pick.ask
      : step?.kind === "find"
        ? fillNo(DATA.find.ask, step.no)
        : step?.kind === "read"
          ? DATA.read.ask
          : DATA.read.done;
  const ladder =
    step?.kind === "pick"
      ? DATA.pick.ladder
      : step?.kind === "find"
        ? DATA.find.ladder
        : question?.ladder;

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-[#3b2c23]/45 px-1 pt-[var(--hud-bar)] pb-1 sm:px-3 sm:pb-3"
      data-testid="shiryo"
      data-step={done ? "done" : step.kind}
    >
      <div className="pop text-ink flex h-full max-h-full w-full max-w-6xl flex-col overflow-hidden rounded-[24px] border-[3px] border-[#c9d1d9] bg-[#f6f8fa] shadow-2xl">
        {/* 共有フォルダの 上の 帯（こい 色の 上は 白い 字） */}
        <header className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-[#24292f] px-4 py-2 text-white">
          <span aria-hidden className="text-2xl">
            📁
          </span>
          <span className="text-lg font-extrabold">
            <RubyText text={DATA.folder} />
          </span>
          <ol className="ml-auto flex gap-1.5">
            {steps.map((s, k) => (
              <li
                key={`${s.kind}-${k}`}
                className={`rounded-full px-3 py-0.5 text-sm font-extrabold ${k < si || done ? "bg-[#2da44e] text-white" : k === si ? "bg-white text-[#24292f]" : "bg-[#57606a] text-white"}`}
              >
                {k + 1}{" "}
                <RubyText
                  text={t(
                    s.kind === "pick"
                      ? "shiryo.stepPick"
                      : s.kind === "find"
                        ? "shiryo.stepFind"
                        : "shiryo.stepRead",
                  )}
                />
              </li>
            ))}
          </ol>
        </header>

        {/* いつも 出す メモ（今日 読む 所） */}
        <div className="flex flex-wrap items-center gap-2 border-b-2 border-[#e9d48a] bg-[#fff6c9] px-4 py-1.5">
          <span className="text-base font-extrabold text-[#7a5a00]">
            📝 <RubyText text={DATA.memo.title} />
          </span>
          <span className="text-lg font-extrabold" data-testid="shiryo-memo">
            <RubyText text={DATA.memo.text} />
          </span>
        </div>

        {/* いま する こと と ヒント */}
        <div className="flex flex-wrap items-center gap-3 px-4 py-2">
          <p className="text-xl leading-[2.1] font-extrabold" data-testid="shiryo-ask">
            <RubyText text={ask} />
          </p>
          {ladder && !verdict?.ok && (
            <HintLadder key={`${si}-${qi}`} ladder={ladder} className="ml-auto" />
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
          {step?.kind === "pick" ? (
            <FileList onPick={pickFile} locked={verdict?.ok === true} />
          ) : (
            <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
              <Toc
                active={step?.kind === "find"}
                found={shownNo}
                onPick={pickRow}
                locked={verdict?.ok === true}
              />
              <div className="flex min-w-0 flex-col gap-3">
                <Body no={shownNo} title={tocRow?.title} section={section} />
                {question && (
                  <section
                    className="flex flex-col gap-2 rounded-2xl border-2 border-[#d0d7de] bg-white p-3"
                    data-testid="shiryo-q"
                    data-q={question.id}
                  >
                    <p className="text-sm font-extrabold text-[#57606a]">
                      {qi + 1} / {questions.length}
                    </p>
                    <p className="text-xl leading-[2.1] font-extrabold">
                      <RubyText text={question.q} />
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {question.options.map((o, k) => (
                        <button
                          key={o.text}
                          type="button"
                          className="btn btn-ghost min-h-12 px-5 text-lg"
                          disabled={verdict?.ok === true}
                          onClick={() => answer(k)}
                          data-testid={`shiryo-opt-${k}`}
                          data-correct={o.correct ? "1" : undefined}
                        >
                          <RubyText text={o.text} />
                        </button>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 判定（ぼかさない）・次へ */}
        <footer className="flex flex-wrap items-center gap-3 border-t-2 border-[#d0d7de] bg-white px-4 py-2">
          {verdict && (
            <p
              className={`rounded-2xl px-3 py-1.5 text-lg leading-[2] font-extrabold text-white ${verdict.ok ? "bg-[#1f7a55]" : "bg-[#a3352c]"}`}
              role="status"
              data-testid="shiryo-verdict"
              data-ok={verdict.ok}
            >
              <RubyText text={verdict.text} />
            </p>
          )}
          {verdict?.okuda && (
            <p className="text-lg leading-[2] font-extrabold" data-testid="shiryo-okuda">
              <span className="mr-1 rounded-full bg-[#2f6b45] px-2 py-0.5 text-sm text-white">
                <RubyText text={t("speaker.okuda")} />
              </span>
              <RubyText text={verdict.okuda} />
            </p>
          )}
          {step?.kind === "read" && verdict?.ok && (
            <button
              type="button"
              className="btn btn-primary ml-auto min-h-12 px-6 text-lg"
              onClick={afterOk}
              data-testid="shiryo-next"
            >
              <RubyText text={t("shiryo.next")} />
            </button>
          )}
          {done && (
            <>
              <p className="text-xl font-extrabold" data-testid="shiryo-done">
                🎉 <RubyText text={DATA.read.done} />
              </p>
              <button
                type="button"
                className="btn btn-primary ml-auto min-h-14 px-6 text-xl"
                onClick={onDone}
                data-testid="shiryo-close"
              >
                <RubyText text={t("shiryo.close")} />
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}

/** 共有フォルダの ファイル（仕様書が 2つ。最新の 方に 札）。 */
function FileList({ onPick, locked }: { onPick: (id: string) => void; locked: boolean }) {
  return (
    <ul className="flex flex-col gap-2 rounded-2xl border-2 border-[#d0d7de] bg-white p-2">
      {DATA.pick.files.map((f) => (
        <li key={f.id}>
          <button
            type="button"
            className="flex w-full flex-wrap items-center gap-3 rounded-xl border-2 border-transparent px-3 py-3 text-left transition hover:border-[#0969da] hover:bg-[#f1f8ff] disabled:hover:border-transparent"
            onClick={() => onPick(f.id)}
            disabled={locked}
            data-testid={`shiryo-file-${f.id}`}
            data-correct={f.correct ? "1" : undefined}
          >
            <span aria-hidden className="text-4xl">
              📄
            </span>
            <span className="text-xl font-extrabold">
              <RubyText text={f.name} /> <span className="font-mono">{f.version}</span>
            </span>
            <span
              className="rounded-lg bg-[#eaeef2] px-2 py-0.5 text-lg font-extrabold text-[#24292f]"
              data-hint-target="shiryo-date"
            >
              📅 <RubyText text={f.date} />
            </span>
            {f.correct && (
              <span className="rounded-full bg-[#1f7a55] px-3 py-0.5 text-base font-extrabold text-white">
                <RubyText text={t("shiryo.latest")} />
              </span>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** 目次（長い。番号と 題）。find の 間だけ 押せる。見つけた 行は 青い わく。 */
function Toc({
  active,
  found,
  onPick,
  locked,
}: {
  active: boolean;
  found: string | null | undefined;
  onPick: (no: string) => void;
  locked: boolean;
}) {
  return (
    <section
      className="flex min-w-0 flex-col overflow-hidden rounded-2xl border-2 border-[#d0d7de] bg-white"
      data-hint-target="shiryo-toc"
    >
      <h3 className="flex items-center gap-2 border-b-2 border-[#d0d7de] bg-[#f6f8fa] px-3 py-1.5 text-lg font-extrabold">
        <span aria-hidden>📑</span>
        <RubyText text={t("shiryo.toc")} />
        <span className="ml-auto text-sm font-bold text-[#57606a]">
          <RubyText text={LATEST.name} /> <span className="font-mono">{LATEST.version}</span>
        </span>
      </h3>
      <ol className="flex max-h-[52vh] flex-col overflow-y-auto py-1" data-testid="shiryo-toc">
        {DATA.toc.map((r) => (
          <li key={r.no}>
            <button
              type="button"
              className={`flex w-full items-baseline gap-3 px-3 py-1 text-left text-lg leading-[2] transition ${depth(r.no) === 0 ? "font-extrabold" : "font-bold"} ${found === r.no ? "bg-[#ddf4ff] outline outline-[3px] -outline-offset-[3px] outline-[#0969da]" : active ? "hover:bg-[#f1f8ff]" : ""}`}
              style={{ paddingLeft: `${0.75 + depth(r.no) * 1.5}rem` }}
              onClick={() => onPick(r.no)}
              disabled={!active || locked}
              data-testid={`shiryo-toc-${r.no}`}
            >
              <span className="w-10 shrink-0 font-mono text-[#0969da]">{r.no}</span>
              <RubyText text={r.title} />
            </button>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** 本文（1つの 番号に、30字までの 文を 数行と 横の 絵）。 */
function Body({
  no,
  title,
  section,
}: {
  no: string | null | undefined;
  title: string | undefined;
  section: ShiryoFile["sections"][number] | undefined;
}) {
  return (
    <section
      className="flex min-w-0 flex-col gap-2 rounded-2xl border-2 border-[#d0d7de] bg-white p-3"
      data-hint-target="shiryo-body"
      data-testid="shiryo-body"
    >
      <h3 className="text-lg font-extrabold text-[#57606a]">
        <RubyText text={t("shiryo.body")} />
      </h3>
      {no && section ? (
        <>
          <p className="text-2xl font-extrabold">
            <span className="mr-2 font-mono text-[#0969da]">{no}</span>
            {title && <RubyText text={title} />}
          </p>
          <div className="flex flex-col gap-2">
            <ul className="flex min-w-[14rem] flex-1 list-disc flex-col gap-1 pl-6">
              {section.lines.map((l) => (
                <li key={l} className="text-xl leading-[2.1] font-extrabold">
                  <RubyText text={l} />
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              {section.pics.map((p) => (
                <div
                  key={p.text}
                  className="flex items-center gap-2 rounded-xl bg-[#f1f8ff] px-3 py-1.5 text-lg font-extrabold"
                >
                  <span aria-hidden className="text-3xl">
                    {p.icon}
                  </span>
                  <RubyText text={p.text} />
                </div>
              ))}
            </div>
          </div>
        </>
      ) : (
        <p className="text-lg leading-[2] font-bold text-[#57606a]">
          <RubyText text={t("shiryo.bodyEmpty")} />
        </p>
      )}
    </section>
  );
}
