import { useState } from "react";
import shiryoJson from "@content/shiryo.json";
import type { ShiryoFile } from "@/content/schema";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { useGame } from "@/lib/store";
import { fill, t } from "@/lib/t";
import { HintLadder } from "@/ui/hud/HintLadder";
import { GlossChips } from "@/ui/GlossChips";
import { RubyText } from "@/ui/RubyText";

const DATA = shiryoJson as ShiryoFile;

/** 画面の 手順（台本の mode を「,」で 分けた 1つ）。 */
type ShiryoStep =
  | { kind: "pick" }
  | { kind: "find"; no: string }
  | { kind: "read"; no: string }
  | { kind: "count"; no: string }
  | { kind: "see"; no: string }
  | { kind: "none"; id: string };

/**
 * 「pick,find:3-2,read:3-2」を 手順の ならびに する（知らない 物は 飛ばす）。
 * 「ver:1.4」は 手順では なく、新しい 版（content/shiryo.json の update）を 出す しるし。
 */
function parseShiryoMode(mode: string): { steps: ShiryoStep[]; ver: string | null } {
  const out: ShiryoStep[] = [];
  let ver: string | null = null;
  for (const part of mode.split(",")) {
    const [kind, no] = part.trim().split(":");
    if (kind === "pick") out.push({ kind: "pick" });
    else if ((kind === "find" || kind === "read" || kind === "count" || kind === "see") && no)
      out.push({ kind, no });
    else if (kind === "none" && no) out.push({ kind: "none", id: no });
    else if (kind === "ver" && no) ver = no;
  }
  return { steps: out.length > 0 ? out : [{ kind: "pick" }], ver };
}

const fillNo = (s: string, no: string) => s.replaceAll("%no%", no);
/** 目次の 番号の 深さ（「3」= 0・「3-2」= 1）。 */
const depth = (no: string) => no.split("-").length - 1;
type ShiryoFileEntry = ShiryoFile["pick"]["files"][number];

/** 共有フォルダの ファイル（新しい 版が 出て いる ときは、それが 最新）。 */
function filesFor(ver: string | null): ShiryoFileEntry[] {
  const up = DATA.update;
  if (!ver || !up || up.file.version !== ver) return DATA.pick.files;
  return [...DATA.pick.files.map((f) => ({ ...f, correct: false })), { ...up.file, correct: true }];
}
const STEP_LABEL = {
  pick: "shiryo.stepPick",
  find: "shiryo.stepFind",
  read: "shiryo.stepRead",
  count: "shiryo.stepCount",
  none: "shiryo.stepNone",
  see: "shiryo.stepSee",
} as const;

type Verdict = { ok: boolean; text: string; okuda?: string };

/**
 * 資料の 画面（台本の panel "shiryo"。docs/design/13_はじめての日.md §7）。
 * お客さまの 会社の 共有フォルダ（作り物）。上に いつも「今日 読む 所」の メモ。
 *   pick       … 仕様書が 2つ（古い・最新）。日付と 番号を 見て 最新を 開く（古い 方は 奥田さんが「日付を 見ましょう。」）
 *   find:<番号> … 左の 長い 目次から、番号で さがして 押す（「多い」は 目次の 長さで 見せる）
 *   read:<番号> … 右の 短い 本文を 読んで、問いに 答える（本文は 横に 出した まま）
 *   see:<番号>  … 新しい 版の「変えた 所」を 見る（判定しない。質問した 学生の 名前が 出る）
 * 判定は ぼかさない。何回 まちがえても 先へ 進める。次の ステージ「仕様書の とおりに 作る」も この 画面を 使う。
 */
export function ShiryoPanel({ mode, onDone }: { mode: string; onDone: () => void }) {
  const { steps, ver } = parseShiryoMode(mode);
  const files = filesFor(ver);
  const latest = files.find((f) => f.correct) ?? files[0]!;
  // 新しい 版で 増えた 1行（その 版を 出して いる ときだけ）
  const added = ver && DATA.update?.file.version === ver ? DATA.update : undefined;
  const [si, setSi] = useState(0);
  const [qi, setQi] = useState(0);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [found, setFound] = useState<string | null>(null);
  // 書いて いない ことを たしかめる ときに 開いた 番号
  const [peek, setPeek] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const step = steps[si];
  const done = !step;
  const lastNo = ([...steps].reverse().find((s) => "no" in s) as { no: string } | undefined)?.no;
  // 本文に 出す 番号（さがして 見つけた 所・読む 所）
  const shownNo =
    step?.kind === "read" || step?.kind === "count" || step?.kind === "see"
      ? step.no
      : step?.kind === "find"
        ? found
        : step?.kind === "none"
          ? (peek ?? found ?? lastNo)
          : (found ?? lastNo);
  const section = shownNo ? DATA.sections.find((x) => x.no === shownNo) : undefined;
  const tocRow = shownNo ? DATA.toc.find((r) => r.no === shownNo) : undefined;
  const questions =
    step?.kind === "read"
      ? DATA.read.questions.filter(
          (q) => q.section === step.no && (q.ver ?? null) === (added ? added.file.version : null),
        )
      : [];
  const question = questions[qi];
  const receipts = step?.kind === "count" ? (DATA.count?.receipts ?? []) : [];
  const receipt = receipts[qi];
  const noneItem = step?.kind === "none" ? DATA.none?.find((x) => x.id === step.id) : undefined;

  const nickname = useGame((s) => s.profile.nickname.trim() || s.profile.name.trim());
  /** 本文に 増えた 行（決まりの 1行か、「変えた 所」の 行）。 */
  const addedLines =
    added && added.no === shownNo
      ? [added.line]
      : added && added.changed.no === shownNo
        ? added.changed.lines.map((l) => fill(l, { nickname }))
        : [];

  const next = () => {
    // 見た 所を、おわりの 画面でも 出して おく
    if (step?.kind === "see") setFound(step.no);
    setVerdict(null);
    setQi(0);
    setTyped("");
    setSi((n) => n + 1);
  };
  const judge = (ok: boolean, itemId: string, label: string, answer: string, v: Verdict) => {
    logAnswer({ kind: "choice", itemId, label, answer, result: ok ? "ok" : "ng" });
    playSfx(ok ? "ok" : "click");
    setVerdict(v);
  };

  const pickFile = (id: string) => {
    if (step?.kind !== "pick" || verdict?.ok) return;
    const f = files.find((x) => x.id === id)!;
    const ok = Boolean(f.correct);
    judge(ok, "shiryo:pick", DATA.pick.ask, `${f.name} ${f.version} (${f.date})`, {
      ok,
      text: ok ? DATA.pick.ok : DATA.pick.ng,
      okuda: ok ? undefined : DATA.pick.ngOkuda,
    });
    if (ok) window.setTimeout(next, 1400);
  };

  const pickRow = (no: string) => {
    if (step?.kind === "none") {
      // たしかめる ときは、どの 番号も 開いて 読める（判定しない）
      playSfx("page");
      setPeek(no);
      return;
    }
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
    const total = step?.kind === "count" ? receipts.length : questions.length;
    if (qi < total - 1) {
      setVerdict(null);
      setTyped("");
      setQi(qi + 1);
    } else next();
  };

  /** レシートの ポイントを 数字で 入れる（全角の 数字も 読む）。 */
  const checkCount = () => {
    if (!receipt || verdict?.ok || !DATA.count) return;
    const n = Number(typed.normalize("NFKC").replace(/[^\d]/g, ""));
    const ok = typed.trim() !== "" && n === receipt.points;
    judge(ok, `shiryo:count:${receipt.id}`, DATA.count.ask, typed.trim(), {
      ok,
      text: ok ? receipt.ok : DATA.count.ng,
    });
  };

  /** 書いて ある／いない（書いて いない が 正解）。 */
  const answerNone = (written: boolean) => {
    if (!noneItem || verdict?.ok) return;
    const ok = !written;
    judge(ok, `shiryo:none:${noneItem.id}`, noneItem.q, written ? noneItem.yes : noneItem.no, {
      ok,
      text: ok ? noneItem.ok : noneItem.ngYes,
    });
    if (ok) window.setTimeout(next, 1400);
  };

  const ask =
    step?.kind === "pick"
      ? DATA.pick.ask
      : step?.kind === "find"
        ? fillNo(DATA.find.ask, step.no)
        : step?.kind === "read"
          ? DATA.read.ask
          : step?.kind === "count"
            ? (DATA.count?.ask ?? "")
            : step?.kind === "none"
              ? (noneItem?.ask ?? "")
              : step?.kind === "see"
                ? DATA.see.ask
                : DATA.read.done;
  const ladder =
    step?.kind === "pick"
      ? DATA.pick.ladder
      : step?.kind === "find"
        ? DATA.find.ladder
        : step?.kind === "count"
          ? receipt?.ladder
          : step?.kind === "none"
            ? noneItem?.ladder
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
          <ol className="ml-auto flex flex-wrap justify-end gap-1.5">
            {steps.map((s, k) => (
              <li
                key={`${s.kind}-${k}`}
                className={`rounded-full px-3 py-0.5 text-sm font-extrabold ${k < si || done ? "bg-[#2da44e] text-white" : k === si ? "bg-white text-[#24292f]" : "bg-[#57606a] text-white"}`}
              >
                {k + 1} <RubyText text={t(STEP_LABEL[s.kind])} />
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
            <FileList files={files} onPick={pickFile} locked={verdict?.ok === true} />
          ) : (
            <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
              <Toc
                latest={latest}
                active={step?.kind === "find" || step?.kind === "none"}
                found={shownNo}
                onPick={pickRow}
                locked={verdict?.ok === true}
              />
              <div className="flex min-w-0 flex-col gap-3">
                <Body
                  no={shownNo}
                  title={tocRow?.title}
                  section={section}
                  added={
                    added && addedLines.length > 0
                      ? { v: added.file.version, lines: addedLines }
                      : undefined
                  }
                />
                {receipt && (
                  <section
                    className="flex flex-col gap-2 rounded-2xl border-2 border-[#d0d7de] bg-white p-3"
                    data-testid="shiryo-count"
                    data-receipt={receipt.id}
                  >
                    <p className="text-sm font-extrabold text-[#57606a]">
                      {qi + 1} / {receipts.length}
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                      <Receipt day={receipt.day} yen={receipt.yen} />
                      <div className="flex flex-col gap-2">
                        <label className="flex items-center gap-2 text-xl font-extrabold">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={3}
                            value={typed}
                            onChange={(e) => setTyped(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") checkCount();
                            }}
                            disabled={verdict?.ok === true}
                            aria-label={t("shiryo.countLabel")}
                            className="w-24 rounded-xl border-2 border-[#d0d7de] bg-white px-3 py-2 text-center font-mono text-2xl font-extrabold focus:border-[#0969da] focus:outline-none"
                            data-testid="shiryo-count-input"
                          />
                          <RubyText text={t("shiryo.pointUnit")} />
                        </label>
                        <button
                          type="button"
                          className="btn btn-primary min-h-12 px-5 text-lg"
                          disabled={verdict?.ok === true || typed.trim() === ""}
                          onClick={checkCount}
                          data-testid="shiryo-count-check"
                        >
                          <RubyText text={t("shiryo.countCheck")} />
                        </button>
                      </div>
                    </div>
                  </section>
                )}
                {noneItem && (
                  <section
                    className="flex flex-col gap-2 rounded-2xl border-2 border-[#d0d7de] bg-white p-3"
                    data-testid="shiryo-none"
                  >
                    <p className="text-xl leading-[2.1] font-extrabold">
                      <RubyText text={noneItem.q} />
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="btn btn-ghost min-h-12 px-5 text-lg"
                        disabled={verdict?.ok === true}
                        onClick={() => answerNone(true)}
                        data-testid="shiryo-none-yes"
                      >
                        <RubyText text={noneItem.yes} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost min-h-12 px-5 text-lg"
                        disabled={verdict?.ok === true}
                        onClick={() => answerNone(false)}
                        data-testid="shiryo-none-no"
                      >
                        <RubyText text={noneItem.no} />
                      </button>
                    </div>
                    <GlossChips texts={[noneItem.yes, noneItem.no]} ask={noneItem.q} />
                  </section>
                )}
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
                    <GlossChips texts={question.options.map((o) => o.text)} ask={question.q} />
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
          {(((step?.kind === "read" || step?.kind === "count") && verdict?.ok) ||
            step?.kind === "see") && (
            <button
              type="button"
              className="btn btn-primary ml-auto min-h-12 px-6 text-lg"
              onClick={step.kind === "see" ? next : afterOk}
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

/** 共有フォルダの ファイル（仕様書が 2つ。「最新」の 札は、日付で えらんだ あと＝正解の あとに 出す）。 */
function FileList({
  files,
  onPick,
  locked,
}: {
  files: ShiryoFileEntry[];
  onPick: (id: string) => void;
  locked: boolean;
}) {
  return (
    <ul className="flex flex-col gap-2 rounded-2xl border-2 border-[#d0d7de] bg-white p-2">
      {files.map((f) => (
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
            {locked && f.correct && (
              <span className="rounded-full bg-[#1f7a55] px-3 py-0.5 text-base font-extrabold text-white">
                <RubyText text={t("shiryo.latest")} />
              </span>
            )}
          </button>
        </li>
      ))}
      <li>
        <GlossChips texts={files.map((f) => f.name)} />
      </li>
    </ul>
  );
}

/** 目次（長い。番号と 題）。find の 間だけ 押せる。見つけた 行は 青い わく。 */
function Toc({
  latest,
  active,
  found,
  onPick,
  locked,
}: {
  latest: ShiryoFileEntry;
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
          <RubyText text={latest.name} /> <span className="font-mono">{latest.version}</span>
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
      <GlossChips className="px-3 py-1.5" texts={DATA.toc.map((r) => r.title)} />
    </section>
  );
}

/** 本文（1つの 番号に、30字までの 文を 数行と 横の 絵）。 */
function Body({
  no,
  title,
  section,
  added,
}: {
  no: string | null | undefined;
  title: string | undefined;
  section: ShiryoFile["sections"][number] | undefined;
  /** 新しい 版で 増えた 行。 */
  added?: { v: string; lines: string[] };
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
              {added?.lines.map((l, i) => (
                <li
                  key={l}
                  className="rounded-lg bg-[#fff8c5] text-xl leading-[2.1] font-extrabold"
                  data-testid="shiryo-added"
                >
                  {i === 0 && (
                    <span className="mr-2 rounded-full bg-[#9a6700] px-2 py-0.5 text-sm text-white">
                      <RubyText text={t("shiryo.addedIn", { v: added.v })} />
                    </span>
                  )}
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

/** レシート（「日曜日の スーパー」と 同じ レジの 絵。店の 名前・曜日・合計）。 */
function Receipt({ day, yen }: { day: string; yen: number }) {
  // 横に ならべて 低く する（金額が 画面の 下で 切れない ように）
  return (
    <div className="flex w-72 items-center gap-3 rounded-md border border-dashed border-[#afb8c1] bg-[#fffdf7] px-3 py-2 font-mono shadow">
      <img
        src={`${import.meta.env.BASE_URL}img/words/reji.webp`}
        alt=""
        className="h-14 w-14 shrink-0 rounded-lg object-cover"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex flex-wrap items-center gap-2 text-base font-extrabold">
          <RubyText text={t("shiryo.receiptShop")} />
          <span
            className="rounded-md bg-[#eaeef2] px-2 text-lg"
            data-hint-target="shiryo-receipt-day"
          >
            <RubyText text={day} />
          </span>
        </p>
        <p className="flex w-full justify-between border-t border-dashed border-[#afb8c1] pt-1 text-xl font-extrabold">
          <RubyText text={t("shiryo.receiptTotal")} />
          <span data-testid="shiryo-receipt-yen">
            <RubyText text={t("kumitate.yen", { n: yen.toLocaleString("ja-JP") })} />
          </span>
        </p>
      </div>
    </div>
  );
}
