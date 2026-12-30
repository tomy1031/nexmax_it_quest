import { useState } from "react";
import shiryoJson from "@content/shiryo.json";
import type { ShiryoFile } from "@/content/schema";
import { logAnswer } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { useGame } from "@/lib/store";
import { fill, t } from "@/lib/t";
import { BtnIcon } from "@/ui/BtnIcon";
import { HintLadder } from "@/ui/hud/HintLadder";
import { GlossChips } from "@/ui/GlossChips";
import { EmojiPic, EmojiText, OptHand } from "@/ui/EmojiPic";
import { PanelHead } from "@/ui/hud/panel-parts";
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
      className="veil pointer-events-auto fixed inset-0 z-20 flex items-center justify-center px-1 pt-[var(--hud-bar)] pb-1 sm:px-3 sm:pb-3"
      data-testid="shiryo"
      data-step={done ? "done" : step.kind}
    >
      <div className="pop text-ink laptop flex max-h-full w-full max-w-6xl flex-col overflow-hidden">
        {/* 共有フォルダの 上の 帯（こい 色の 上は 白い 字） */}
        <PanelHead icon="📁" title={DATA.folder}>
          <ol className="ml-auto flex flex-wrap justify-end gap-1.5">
            {steps.map((s, k) => (
              <li
                key={`${s.kind}-${k}`}
                className={`rounded-full px-3.5 pt-1.5 pb-0.5 text-base font-extrabold ${k < si || done ? "bg-[#23875f] text-white" : k === si ? "text-ink bg-[#fff3c4]" : "bg-black/20 text-white"}`}
              >
                {k + 1} <RubyText text={t(STEP_LABEL[s.kind])} />
              </li>
            ))}
          </ol>
        </PanelHead>

        {/* いつも 出す メモ（今日 読む 所） */}
        <div className="lead-band flex shrink-0 flex-wrap items-center gap-2 px-5 pt-2 pb-1">
          <span className="text-base font-extrabold">
            <EmojiPic ch="📝" className="text-2xl" /> <RubyText text={DATA.memo.title} />
          </span>
          <span className="text-lg font-extrabold" data-testid="shiryo-memo">
            <RubyText text={DATA.memo.text} />
          </span>
        </div>

        {/* いま する こと と ヒント */}
        <div className="flex shrink-0 flex-wrap items-center gap-3 px-5 pt-3 pb-2">
          <p className="text-2xl leading-[1.9] font-black" data-testid="shiryo-ask">
            <RubyText text={ask} />
          </p>
          {ladder && !verdict?.ok && (
            <HintLadder key={`${si}-${qi}`} ladder={ladder} className="ml-auto" />
          )}
        </div>

        <div className="pretty-scroll min-h-0 flex-1 overflow-y-auto px-5 pb-4">
          {step?.kind === "pick" ? (
            <FileList files={files} onPick={pickFile} locked={verdict?.ok === true} />
          ) : (
            <div
              className={`grid gap-4 ${receipt ? "items-start md:grid-cols-[minmax(0,1fr)_auto]" : "md:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]"}`}
            >
              {/* レシートを 数える 間は、もう 見つけた 目次を しまって、決まりと レシートを 並べる */}
              {!receipt && (
                <Toc
                  latest={latest}
                  active={step?.kind === "find" || step?.kind === "none"}
                  found={shownNo}
                  onPick={pickRow}
                  locked={verdict?.ok === true}
                />
              )}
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
                {noneItem && (
                  <section
                    className="paper-card flex flex-col gap-2.5 px-4 pt-3 pb-4"
                    data-testid="shiryo-none"
                  >
                    <p className="text-xl leading-[2.1] font-extrabold">
                      <RubyText text={noneItem.q} />
                    </p>
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <button
                        type="button"
                        className="opt text-xl"
                        disabled={verdict?.ok === true}
                        onClick={() => answerNone(true)}
                        data-testid="shiryo-none-yes"
                      >
                        <OptHand />
                        <RubyText text={noneItem.yes} />
                      </button>
                      <button
                        type="button"
                        className="opt text-xl"
                        disabled={verdict?.ok === true}
                        onClick={() => answerNone(false)}
                        data-testid="shiryo-none-no"
                      >
                        <OptHand />
                        <RubyText text={noneItem.no} />
                      </button>
                    </div>
                    <GlossChips texts={[noneItem.yes, noneItem.no]} ask={noneItem.q} />
                  </section>
                )}
                {question && (
                  <section
                    className="paper-card flex flex-col gap-2.5 px-4 pt-3 pb-4"
                    data-testid="shiryo-q"
                    data-q={question.id}
                  >
                    <p className="text-sm font-extrabold text-[#6b5a4a]">
                      {qi + 1} / {questions.length}
                    </p>
                    <p className="text-xl leading-[2.1] font-extrabold">
                      <RubyText text={question.q} />
                    </p>
                    <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                      {question.options.map((o, k) => (
                        <button
                          key={o.text}
                          type="button"
                          className="opt text-xl"
                          disabled={verdict?.ok === true}
                          onClick={() => answer(k)}
                          data-testid={`shiryo-opt-${k}`}
                          data-correct={o.correct ? "1" : undefined}
                        >
                          <OptHand />
                          <RubyText text={o.text} />
                        </button>
                      ))}
                    </div>
                    <GlossChips texts={question.options.map((o) => o.text)} ask={question.q} />
                  </section>
                )}
              </div>
              {receipt && (
                <section
                  className="paper-card flex flex-col gap-2.5 px-4 pt-3 pb-4"
                  data-testid="shiryo-count"
                  data-receipt={receipt.id}
                >
                  <p className="text-sm font-extrabold text-[#6b5a4a]">
                    {qi + 1} / {receipts.length}
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <Receipt day={receipt.day} yen={receipt.yen} />
                    <div className="flex flex-col gap-2">
                      <label className="flex items-center gap-2 text-xl font-extrabold whitespace-nowrap">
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
                          className="input w-28! text-center text-3xl font-black tabular-nums"
                          data-testid="shiryo-count-input"
                        />
                        <RubyText text={t("shiryo.pointUnit")} />
                      </label>
                      <button
                        type="button"
                        className="btn btn-primary px-6 pt-3 pb-2 text-xl leading-snug"
                        disabled={verdict?.ok === true || typed.trim() === ""}
                        onClick={checkCount}
                        data-testid="shiryo-count-check"
                      >
                        <BtnIcon name="check" />
                        <RubyText text={t("shiryo.countCheck")} />
                      </button>
                    </div>
                  </div>
                </section>
              )}
            </div>
          )}
        </div>

        {/* 判定（ぼかさない）・次へ */}
        <footer className="flex shrink-0 flex-wrap items-center gap-3 px-5 pt-1 pb-3 empty:hidden">
          {verdict && (
            <p
              className={`text-lg leading-[1.9] ${verdict.ok ? "say-ok" : "say-ng"}`}
              role="status"
              data-testid="shiryo-verdict"
              data-ok={verdict.ok}
            >
              <RubyText text={verdict.text} />
            </p>
          )}
          {verdict?.okuda && (
            <p className="text-lg leading-[2] font-extrabold" data-testid="shiryo-okuda">
              <span className="tag tag-green mr-1.5">
                <RubyText text={t("speaker.okuda")} />
              </span>
              <RubyText text={verdict.okuda} />
            </p>
          )}
          {(((step?.kind === "read" || step?.kind === "count") && verdict?.ok) ||
            step?.kind === "see") && (
            <button
              type="button"
              className="btn btn-primary ml-auto min-h-13 px-8 pt-3 pb-2 text-xl leading-snug"
              onClick={step.kind === "see" ? next : afterOk}
              data-testid="shiryo-next"
            >
              <RubyText text={t("shiryo.next")} />
              <BtnIcon name="next" end />
            </button>
          )}
          {done && (
            <>
              <p className="text-2xl font-black" data-testid="shiryo-done">
                <EmojiPic ch="🎉" className="text-3xl" /> <RubyText text={DATA.read.done} />
              </p>
              <button
                type="button"
                className="btn btn-primary ml-auto min-h-13 px-8 pt-3 pb-2 text-xl leading-snug"
                onClick={onDone}
                data-testid="shiryo-close"
              >
                <BtnIcon name="close" />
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
    <ul className="mx-auto flex max-w-4xl flex-wrap justify-center gap-5 py-2">
      {files.map((f) => (
        <li key={f.id} className="flex min-w-56 flex-1">
          <button
            type="button"
            className="pick-card w-full flex-col items-center gap-2 px-4 pt-5 pb-4 text-center"
            data-on={locked && f.correct ? "true" : undefined}
            onClick={() => onPick(f.id)}
            disabled={locked}
            data-testid={`shiryo-file-${f.id}`}
            data-correct={f.correct ? "1" : undefined}
          >
            <EmojiPic ch="📄" className="text-[5.5rem] leading-none" />
            <span className="pt-1 text-2xl font-black">
              <RubyText text={f.name} /> <span className="tabular-nums">{f.version}</span>
            </span>
            <span
              className="rounded-full bg-[#f7f1e2] px-4 pt-1.5 pb-0.5 text-xl font-extrabold"
              data-hint-target="shiryo-date"
            >
              <EmojiPic ch="📅" /> <RubyText text={f.date} />
            </span>
            {locked && f.correct && (
              <span className="tag tag-green text-base">
                <RubyText text={t("shiryo.latest")} />
              </span>
            )}
          </button>
        </li>
      ))}
      <li className="basis-full">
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
      className="paper-card flex min-w-0 flex-col self-start overflow-hidden"
      data-hint-target="shiryo-toc"
    >
      <h3 className="flex items-center gap-2 bg-[#d6eef0] px-4 pt-2 pb-1 text-xl font-black">
        <EmojiPic ch="📖" className="-mt-1" />
        <RubyText text={t("shiryo.toc")} />
        <span className="ml-auto text-sm font-bold text-[#6b5a4a]">
          <RubyText text={latest.name} /> <span className="tabular-nums">{latest.version}</span>
        </span>
      </h3>
      <ol
        className="pretty-scroll flex max-h-[46vh] flex-col overflow-y-auto px-2 py-2"
        data-testid="shiryo-toc"
      >
        {DATA.toc.map((r) => (
          <li key={r.no}>
            <button
              type="button"
              className={`flex w-full items-baseline gap-2 rounded-[0.9rem] px-3 pt-1 text-left text-lg leading-[2] transition ${depth(r.no) === 0 ? "font-extrabold" : "font-bold"} ${found === r.no ? "bg-[#ffe9a8]" : active ? "cursor-pointer odd:bg-[#fbf7ec] hover:bg-[#fff3c4]" : ""}`}
              style={{ paddingLeft: `${0.75 + depth(r.no) * 1.5}rem` }}
              onClick={() => onPick(r.no)}
              disabled={!active || locked}
              data-testid={`shiryo-toc-${r.no}`}
            >
              <span className="w-10 shrink-0 text-[var(--c-teal)] tabular-nums">{r.no}</span>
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
      className="print-sheet flex min-w-0 flex-col gap-1.5 px-5 pt-5 pb-3"
      data-hint-target="shiryo-body"
      data-testid="shiryo-body"
    >
      <h3 className="text-base font-extrabold text-[#6b5a4a]">
        <RubyText text={t("shiryo.body")} />
      </h3>
      {no && section ? (
        <>
          <p className="text-2xl font-black">
            <span className="mr-2 text-[var(--c-teal)] tabular-nums">{no}</span>
            {title && <RubyText text={title} />}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <ul className="flex min-w-[min(100%,24rem)] flex-1 list-disc flex-col gap-1 pl-6">
              {section.lines.map((l) => (
                <li key={l} className="text-xl leading-[2.1] font-extrabold">
                  <RubyText text={l} />
                </li>
              ))}
              {added?.lines.map((l, i) => (
                <li
                  key={l}
                  className="rounded-lg bg-[#fff0a8] text-xl leading-[2.1] font-extrabold"
                  data-testid="shiryo-added"
                >
                  {i === 0 && (
                    <span className="tag tag-amber mr-2">
                      <RubyText text={t("shiryo.addedIn", { v: added.v })} />
                    </span>
                  )}
                  <RubyText text={l} />
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2 lg:flex-col">
              {section.pics.map((p) => (
                <div
                  key={p.text}
                  className="flex items-center gap-2.5 rounded-[1rem] bg-[#f7f1e2] px-3.5 py-1.5 text-lg font-extrabold"
                >
                  <span aria-hidden className="text-3xl">
                    <EmojiText text={p.icon} />
                  </span>
                  <RubyText text={p.text} />
                </div>
              ))}
            </div>
          </div>
        </>
      ) : (
        <p className="text-lg leading-[2] font-bold text-[#6b5a4a]">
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
    <div className="flex w-72 items-center gap-3 bg-[#fffdf7] px-3 py-3 shadow-[var(--lift-s)] [mask:conic-gradient(from_-45deg_at_50%_100%,#0000,#000_1deg_89deg,#0000_90deg)_0_100%/0.6rem_51%_repeat-x,conic-gradient(from_135deg_at_50%_0,#0000,#000_1deg_89deg,#0000_90deg)_0_0/0.6rem_51%_repeat-x]">
      <img
        src={`${import.meta.env.BASE_URL}img/words/reji.webp`}
        alt=""
        className="h-14 w-14 shrink-0 rounded-lg object-cover"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex flex-wrap items-center gap-2 text-base font-extrabold">
          <RubyText text={t("shiryo.receiptShop")} />
          <span
            className="inline-block rounded-full bg-[#ffe9a8] px-3 pt-4 pb-1.5 text-lg leading-none"
            data-hint-target="shiryo-receipt-day"
          >
            <RubyText text={day} />
          </span>
        </p>
        <p className="flex w-full justify-between border-t-2 border-dashed border-[#dccba6] pt-1 text-xl font-extrabold">
          <RubyText text={t("shiryo.receiptTotal")} />
          <span data-testid="shiryo-receipt-yen">
            <RubyText text={t("kumitate.yen", { n: yen.toLocaleString("ja-JP") })} />
          </span>
        </p>
      </div>
    </div>
  );
}
