import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import type { SkillFieldId, SkillLevel } from "@/content/schema";
import { judgePr, judgeTokui } from "@/lib/ai/skillsheet-decision";
import { logAnswer, logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import {
  addCustom,
  addGenba,
  availableKeiken,
  canAddCustom,
  CUSTOM_KIND,
  genbaLines,
  genbaNote,
  keikenOk,
  keikenTexts,
  SKILLSHEET,
  sheetForReading,
  skillCount,
  skillMapOf,
  skillRows,
  skillsOk,
  toggleCustom,
  toggleKeiken,
  toggleSkill,
  useSkillSheet,
  type GenbaLine,
  type PrMode,
  type SkillSheet,
} from "@/lib/skillsheet";
import { useGame, useSettings } from "@/lib/store";
import { TALK_STUCK_AFTER } from "@/lib/talk-feedback";
import { t } from "@/lib/t";
import { HEAD } from "@/three/chibi";
import { useWornAvatar } from "@/stages/wear";
import { Chibi } from "@/three/Chibi";
import { GlossChips } from "@/ui/GlossChips";
import { GlossText } from "@/ui/GlossText";
import { RubyText } from "@/ui/RubyText";
import { usePhotoUrl } from "@/ui/use-photo";

const FIELDS = SKILLSHEET.fields;
const FIELD_ORDER: SkillFieldId[] = ["skill", "keiken", "tokui", "pr"];
const fieldName = (id: SkillFieldId) => FIELDS.find((f) => f.id === id)!.name;

function stars(level: SkillLevel): string {
  return level === 3 ? "★★★" : "★";
}
function levelText(level: SkillLevel): string {
  return level === 3 ? SKILLSHEET.levels.can : SKILLSHEET.levels.study;
}

/** 奥田さんの 見本を、自分の シートと 同じ 形に する。 */
function exampleSheet(): SkillSheet {
  const ex = SKILLSHEET.example;
  return {
    skills: skillMapOf(ex.skills),
    custom: [],
    keiken: [],
    tokui: ex.tokui.join(""),
    prMode: ex.pr.length >= 3 ? "three" : "one",
    pr: [...ex.pr],
    done: true,
  };
}

const EXAMPLE = exampleSheet();

/**
 * 自分の アバターの 顔（スキルシートの 左上。V4）。小さい 3D で 頭だけを 写す。
 * 見本（奥田さん）の ときは 出さない。動かないので、描くのは 変わった ときだけ（frameloop demand）。
 */
function AvatarFace({ size = 96 }: { size?: number }) {
  // いま 着て いる 服で 写す（まだ 服を 選んで いない 人が 寝巻きで 写らない）
  const avatar = useWornAvatar();
  const k = avatar.height / 168;
  const y = (HEAD.y + 0.02) * k * 1.2;
  return (
    <div
      className="shrink-0 overflow-hidden rounded-2xl border-2 border-[#d9cbb3] bg-[#e6f4fb]"
      style={{ width: size, height: size }}
      data-testid="sheet-face"
    >
      <Canvas
        frameloop="demand"
        dpr={[1, 1.5]}
        gl={{ toneMapping: THREE.NoToneMapping, alpha: true }}
        camera={{ fov: 24, position: [0, y, 1.9] }}
        onCreated={({ camera }) => camera.lookAt(0, y - 0.02, 0)}
      >
        <hemisphereLight args={["#fffdf7", "#ffe4d4", 1.7]} />
        <directionalLight position={[1.5, 3, 3]} intensity={1.3} />
        <Suspense fallback={null}>
          <Chibi
            config={{ ...avatar, bag: false, bagStyle: "none" }}
            motion="idle"
            shadow={false}
          />
        </Suspense>
      </Canvas>
    </div>
  );
}

/**
 * スキルシートの 紙（白い 紙・上に 題・左上に 顔）。見本・書いて いる 途中・できた 紙・会話の 横で 使う。
 * light: 4つの 欄の どれが 光って いるか（見本を 読む とき。null なら 全部 ふつう、"none" なら 全部 うすい）。
 */
export function SkillSheetPaper({
  sheet,
  owner,
  face,
  light = null,
  compact = false,
  stamp = false,
  keikenLines,
  genba = [],
  fresh,
}: {
  sheet: SkillSheet;
  owner: string;
  face?: boolean;
  light?: SkillFieldId | "none" | null;
  compact?: boolean;
  stamp?: boolean;
  /** 経験の 文（見本は データの 文、自分は カードの 文）。 */
  keikenLines: string[];
  /** 現場の 仕事の 行（帰社日に 増える。経験の 欄の 下に 出す。docs/design/19_案件の構成.md §14）。 */
  genba?: GenbaLine[];
  /** 今 増えた 行の id（黄色の 地と「NEW」の 札で 光る）。 */
  fresh?: string;
}) {
  const photo = usePhotoUrl();
  const rows = skillRows(sheet);
  const pr = sheet.pr.filter((l) => l.trim());
  // 見本を 読む とき: 今の 欄は はっきり（うすく しない・オレンジの 太い 枠と 光）、ほかの 欄は うすく。
  // 写真や 画面で 途中の 色に ならない ように、色を 変える アニメーションは 付けない
  const cls = (id: SkillFieldId) =>
    light === null
      ? "border-2 border-[#e6dccb] bg-white"
      : light === id
        ? "border-[3px] border-[#e08a00] bg-[#fff3c4] opacity-100 shadow-[0_0_0_5px_rgba(245,170,30,0.45)]"
        : "border-2 border-[#ece6da] bg-white opacity-35";
  const text = compact ? "text-[13px] leading-[2]" : "text-lg leading-[2.2]";
  const box = compact ? "rounded-xl px-2.5 py-1" : "rounded-xl px-3 py-1.5";
  return (
    <div
      className={`text-ink relative flex flex-col gap-2 rounded-[18px] border-2 border-[#d9cbb3] bg-[#fffefa] shadow-[0_6px_18px_rgba(74,52,38,0.18)] ${compact ? "p-2.5" : "p-4"}`}
      data-testid="sheet-paper"
    >
      <div className="flex items-center gap-3">
        {face &&
          (photo ? (
            <img
              src={photo}
              alt=""
              className={`shrink-0 rounded-2xl border-2 border-[#d9cbb3] object-cover ${compact ? "h-14 w-14" : "h-24 w-24"}`}
            />
          ) : (
            <AvatarFace size={compact ? 56 : 96} />
          ))}
        <div className="flex min-w-0 flex-col">
          <p className={`font-black tracking-wider ${compact ? "text-lg" : "text-2xl"}`}>
            <RubyText text={t("sheet.title")} />
          </p>
          <p className="text-cocoa text-sm font-extrabold">
            <RubyText text={owner} />
          </p>
        </div>
        {stamp && (
          <span
            className="ml-auto grid h-16 w-16 shrink-0 rotate-[-12deg] place-items-center rounded-full border-4 border-[#d23b3b] text-xl font-black text-[#d23b3b]"
            data-testid="sheet-stamp"
          >
            OK
          </span>
        )}
      </div>

      <section
        className={`${box} ${cls("skill")}`}
        data-field="skill"
        data-light={light === "skill" ? "on" : undefined}
      >
        <p className="text-cocoa text-xs font-extrabold">
          <RubyText text={fieldName("skill")} />
        </p>
        {/* 種類ごとに 1行（「言語 Java ★★★ Python ★」）。選んで いない 種類は 出さない */}
        <ul className={`flex flex-col ${text} font-bold`}>
          {rows.map((r) => (
            <li key={r.kind} className="flex items-baseline gap-2" data-skill-row={r.kind}>
              <span
                className={`text-cocoa shrink-0 font-extrabold ${compact ? "w-[4.4rem]" : "w-[6rem]"}`}
              >
                <RubyText text={r.name} />
              </span>
              <span className="flex min-w-0 flex-1 flex-wrap gap-x-3">
                {r.items.map((it) => (
                  <span key={it.id} className="inline-flex max-w-full items-baseline gap-1">
                    <span className="min-w-0 break-words">
                      <RubyText text={it.name} />
                    </span>
                    {/* 星は 名前の すぐ 後ろ（行の 先頭に 星だけが 落ちない） */}
                    <span className="shrink-0 whitespace-nowrap text-[#d58a12]">
                      {stars(it.level)}
                    </span>
                  </span>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section
        className={`${box} ${cls("keiken")}`}
        data-field="keiken"
        data-light={light === "keiken" ? "on" : undefined}
      >
        <p className="text-cocoa text-xs font-extrabold">
          <RubyText text={fieldName("keiken")} />
        </p>
        {keikenLines.map((l) => (
          <p key={l} className={`${text} font-bold`}>
            <RubyText text={l} />
          </p>
        ))}
        {genba.map((g) => (
          <div
            key={g.id}
            className={`${text} rounded-lg font-bold ${g.id === fresh ? "-mx-1 bg-[#fff3c4] px-1 shadow-[0_0_0_3px_rgba(245,170,30,0.55)]" : ""}`}
            data-testid={`sheet-genba-${g.id}`}
            data-fresh={g.id === fresh ? "1" : undefined}
          >
            <p className="flex items-baseline gap-1.5">
              {g.id === fresh && (
                <span className="shrink-0 rounded-full bg-[#d23b3b] px-2 text-xs leading-[1.8] font-black text-white">
                  {SKILLSHEET.genba.badge}
                </span>
              )}
              <span aria-hidden className="shrink-0">
                {g.icon}
              </span>
              <span className="min-w-0">
                <RubyText text={g.text} />
              </span>
            </p>
            {g.note && (
              <p className="text-cocoa pl-6" data-testid={`sheet-genba-note-${g.id}`}>
                <RubyText text={`「${g.note}」`} />
              </p>
            )}
          </div>
        ))}
      </section>
      <section
        className={`${box} ${cls("tokui")}`}
        data-field="tokui"
        data-light={light === "tokui" ? "on" : undefined}
      >
        <p className="text-cocoa text-xs font-extrabold">
          <RubyText text={fieldName("tokui")} />
        </p>
        <p className={`${text} font-bold`}>
          <RubyText text={sheet.tokui || "—"} />
        </p>
      </section>
      <section
        className={`${box} ${cls("pr")}`}
        data-field="pr"
        data-light={light === "pr" ? "on" : undefined}
      >
        <p className="text-cocoa text-xs font-extrabold">
          <RubyText text={fieldName("pr")} />
        </p>
        {(pr.length ? pr : ["—"]).map((l, i) => (
          <p key={i} className={`${text} font-bold`}>
            <RubyText text={l} />
          </p>
        ))}
      </section>
    </div>
  );
}

/** スキルシートの 画面（台本の panel "skillsheet"）。作業の 画面なので 画面 いっぱいに 使う。 */
export function SkillSheetPanel({ mode, onDone }: { mode?: string; onDone: () => void }) {
  return (
    <div
      className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-[#3b2c23]/45 px-1 pt-[var(--hud-bar)] pb-1 sm:px-3 sm:pb-3"
      data-testid="skillsheet"
      data-mode={mode === "write" ? "write" : mode?.startsWith("genba:") ? "genba" : "example"}
    >
      <div className="pop flex h-full max-h-[100%] w-full max-w-6xl flex-col overflow-hidden rounded-[24px] border-[3px] border-[#d9cbb3] bg-[#f7f1e4] shadow-2xl">
        {mode === "write" ? (
          <WriteSheet onDone={onDone} />
        ) : mode?.startsWith("genba:") ? (
          <GenbaSheet id={mode.slice("genba:".length)} onDone={onDone} />
        ) : (
          <ExampleSheet onDone={onDone} />
        )}
      </div>
    </div>
  );
}

function Header({ title }: { title: string }) {
  return (
    <header className="work-head work-head-green flex items-center gap-3 px-4 py-2 text-white">
      <span aria-hidden className="text-2xl">
        📄
      </span>
      <span className="text-xl font-extrabold">
        <RubyText text={title} />
      </span>
    </header>
  );
}

/** 7-1. 奥田さんの 見本を 読む。「つぎへ」で 欄が 1つずつ 光り、下に 説明が 1文 出る。 */
function ExampleSheet({ onDone }: { onDone: () => void }) {
  const sheet = EXAMPLE;
  // -1 = まだ どれも 光って いない
  const [step, setStep] = useState(-1);
  const id = step >= 0 ? FIELD_ORDER[step] : undefined;
  const field = id ? FIELDS.find((f) => f.id === id) : undefined;
  const last = step >= FIELD_ORDER.length - 1;
  // 今の 欄が 画面の 外（下）に あるときは、見える 所まで 動かす
  const paperRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!id) return;
    paperRef.current
      ?.querySelector(`[data-field="${id}"]`)
      ?.scrollIntoView({ block: "nearest", behavior: "auto" });
  }, [id]);
  return (
    <>
      <Header title={t("sheet.exampleTitle")} />
      <div className="flex min-h-0 flex-1 flex-col items-center gap-3 overflow-y-auto p-3 sm:p-5">
        <div
          ref={paperRef}
          className="w-full max-w-2xl"
          data-testid="sheet-example"
          data-step={step}
        >
          <SkillSheetPaper
            sheet={sheet}
            owner={t("sheet.exampleOwner")}
            light={id ?? "none"}
            keikenLines={SKILLSHEET.example.keiken}
          />
        </div>
      </div>
      <footer className="flex flex-wrap items-center gap-3 border-t-2 border-[#efe2c6] bg-[#fff9ec] p-3">
        <p
          className="text-ink min-h-[2.4em] flex-1 text-xl font-extrabold"
          data-testid="sheet-explain"
        >
          {field ? (
            <>
              <span className="mr-2 inline-flex rounded-full bg-[#2f5d50] px-3 py-0.5 text-base text-white">
                <RubyText text={field.name} />
              </span>
              <GlossText text={field.explain} />
            </>
          ) : (
            <RubyText text={t("sheet.exampleLead")} />
          )}
        </p>
        <p className="text-cocoa text-sm font-bold">
          <RubyText text={t("sheet.starHelp")} />
        </p>
        {last ? (
          <button
            type="button"
            className="btn btn-primary min-h-12 px-8 text-lg"
            onClick={() => {
              playSfx("click");
              onDone();
            }}
            data-testid="sheet-example-done"
          >
            <RubyText text={t("sheet.exampleDone")} />
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary min-h-12 px-8 text-lg"
            onClick={() => {
              playSfx("click");
              setStep((s) => s + 1);
            }}
            data-testid="sheet-example-next"
          >
            <RubyText text={t("sheet.next")} /> ▶
          </button>
        )}
      </footer>
    </>
  );
}

type Verdict = { ok: boolean } | null;

/** 先生の 画面に 出す 問題の 名前（「スキルシート：自己PR」）。 */
const sheetLabel = (id: SkillFieldId) => `${t("sheet.title")}：${fieldName(id)}`;

/** 選んだ 札の 中身（先生の 画面に 出す。「言語: Java ★★★ / ツール: Git ★」）。 */
function chosenText(sheet: SkillSheet, id: "skill" | "keiken"): string {
  if (id === "keiken") return keikenTexts(sheet).join(" / ");
  return skillRows(sheet)
    .map((r) => `${r.name}: ${r.items.map((it) => `${it.name} ${stars(it.level)}`).join("、")}`)
    .join(" / ");
}

/** 7-2. 自分で 書く。1画面に 1つの 欄。上に 進み具合の 点。右に できて いく 自分の 紙。 */
function WriteSheet({ onDone }: { onDone: () => void }) {
  const saved = useSkillSheet((s) => s.sheet);
  const save = useSkillSheet((s) => s.save);
  const stages = useGame((s) => s.stages);
  const nickname = useGame((s) => s.profile.nickname);
  // 前に 書いた シートが あれば、それから 始める（書き直せる）
  const [sheet, setSheet] = useState<SkillSheet>(() => ({ ...saved, done: false }));
  /** 0〜3 = 欄・4 = できた 紙。 */
  const [step, setStep] = useState(0);
  const [verdict, setVerdict] = useState<Verdict>(null);
  const [checking, setChecking] = useState(false);
  /** 今の 欄で ✕に なった 回数（3回で お手本と「つぎへ 進む」。会話と 同じ 形）。 */
  const [fails, setFails] = useState(0);
  // 書いた 文が 合格した 欄（書き直したら もう一度 たしかめる）
  const [passed, setPassed] = useState<Record<string, boolean>>(() =>
    saved.done ? { tokui: true, pr: true } : ({} as Record<string, boolean>),
  );
  const cards = useMemo(
    () => availableKeiken(SKILLSHEET.keiken.cards, (id) => Boolean(stages[id]?.cleared)),
    [stages],
  );
  const owner = t("sheet.mineOwner", { name: nickname || t("talk.you") });
  const id = FIELD_ORDER[step];

  const change = (next: Partial<SkillSheet>, field?: string) => {
    setSheet((s) => ({ ...s, ...next }));
    setVerdict(null);
    if (field) setPassed((p) => ({ ...p, [field]: false }));
  };

  const canNext =
    id === "skill"
      ? skillsOk(sheet)
      : id === "keiken"
        ? keikenOk(sheet.keiken, SKILLSHEET.keiken.max)
        : id === "tokui"
          ? Boolean(passed.tokui)
          : id === "pr"
            ? Boolean(passed.pr)
            : true;

  const check = async () => {
    setChecking(true);
    const key = useSettings.getState().geminiKey;
    const res =
      id === "tokui"
        ? await judgeTokui(key, sheet.tokui)
        : await judgePr(key, sheet.pr, sheet.prMode);
    setChecking(false);
    setVerdict({ ok: res.ok });
    // 先生の 画面へ: 1回 たしかめる ごとに、書いた 文と 判定を 1行
    if (id === "tokui" || id === "pr")
      logAnswer({
        kind: "write",
        itemId: `sheet:${id}`,
        label: sheetLabel(id),
        answer: id === "tokui" ? sheet.tokui : sheet.pr.filter((l) => l?.trim()).join(" / "),
        result: res.ok ? "ok" : "ng",
        ...(res.source === "ai" ? { judge: "ai" as const } : {}),
      });
    if (res.ok && id) setPassed((p) => ({ ...p, [id]: true }));
    if (!res.ok) setFails((n) => n + 1);
    playSfx(res.ok ? "ok" : "ng");
  };

  // 前に 送った 中身（もどって また 進んだ だけなら、同じ 中身を 送らない）
  const sent = useRef<Partial<Record<SkillFieldId, string>>>({});

  const go = (to: number) => {
    // 先生の 画面へ: 選んだ 札は、次の 欄へ 進む ときに 1行（正解は ない）
    if (to > step && (id === "skill" || id === "keiken")) {
      const answer = chosenText(sheet, id);
      if (sent.current[id] !== answer)
        logInput({ kind: "write", itemId: `sheet:${id}`, label: sheetLabel(id), answer });
      sent.current[id] = answer;
    }
    playSfx("click");
    setVerdict(null);
    setFails(0);
    setStep(to);
  };

  const submit = () => {
    save({ ...sheet, pr: sheet.pr.slice(0, sheet.prMode === "one" ? 1 : 3), done: true });
    playSfx("ok");
    onDone();
  };

  const paper = (
    <SkillSheetPaper
      sheet={sheet}
      owner={owner}
      face
      compact={step < 4}
      light={step < 4 ? (id ?? null) : null}
      keikenLines={keikenTexts(sheet)}
      genba={genbaLines(sheet)}
    />
  );

  return (
    <>
      <Header title={t("sheet.writeTitle")} />
      {/* 4つの 欄の 名前（ことばを 押すと 助けが 出る） */}
      <p className="text-ink bg-[#fff9ec] px-4 pt-2 text-center text-lg font-extrabold">
        <GlossText text={t("sheet.writeLead")} />
      </p>
      {/* 進み具合の 点（数字ではなく 4つの 点） */}
      <div
        className="flex items-center justify-center gap-2 bg-[#fff9ec] py-2"
        data-testid="sheet-dots"
        data-step={step}
      >
        {FIELD_ORDER.map((f, i) => (
          <span key={f} className="flex items-center gap-2">
            {i > 0 && <span className="h-1 w-6 rounded-full bg-[#e2cfa9]" />}
            <span
              className={`h-4 w-4 rounded-full border-2 ${
                i < step
                  ? "border-[#188c5b] bg-[#22b073]"
                  : i === step
                    ? "border-[#e08a1e] bg-[#ffd166]"
                    : "border-[#d8c3a0] bg-white"
              }`}
            />
          </span>
        ))}
      </div>

      {step < 4 ? (
        <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto p-3 sm:p-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section className="flex flex-col gap-3" data-testid={`sheet-field-${id}`}>
            <h3 className="flex items-center gap-2 text-2xl font-black">
              <span className="rounded-full bg-[#2f5d50] px-3 py-0.5 text-lg text-white">
                <RubyText text={fieldName(id!)} />
              </span>
            </h3>
            {id === "skill" && (
              <SkillField
                sheet={sheet}
                onSkills={(skills) => change({ skills })}
                onCustom={(custom) => change({ custom })}
              />
            )}
            {id === "keiken" && (
              <KeikenField
                cards={cards}
                chosen={sheet.keiken}
                onChange={(keiken) => change({ keiken })}
              />
            )}
            {id === "tokui" && (
              <TokuiField text={sheet.tokui} onChange={(tokui) => change({ tokui }, "tokui")} />
            )}
            {id === "pr" && (
              <PrField
                mode={sheet.prMode}
                lines={sheet.pr}
                onMode={(prMode) => change({ prMode, pr: [] }, "pr")}
                onChange={(pr) => change({ pr }, "pr")}
              />
            )}
            {verdict && (
              <p
                className={`rounded-2xl px-4 py-2 text-xl font-extrabold text-white ${verdict.ok ? "bg-[#1f7a4d]" : "bg-[#b03a2e]"}`}
                data-testid="sheet-verdict"
                data-ok={verdict.ok ? "1" : "0"}
              >
                <RubyText
                  text={
                    verdict.ok
                      ? t("sheet.ok")
                      : id === "tokui"
                        ? SKILLSHEET.tokui.miss
                        : SKILLSHEET.pr.miss
                  }
                />
              </p>
            )}
            {(id === "tokui" || id === "pr") && !canNext && fails >= TALK_STUCK_AFTER && (
              <div
                className="flex flex-col gap-2 rounded-2xl border-2 border-[#e0a25a] bg-[#fff4e0] p-3.5"
                data-testid="sheet-stuck"
              >
                <p className="text-lg font-bold">
                  <RubyText
                    text={`${t("talk.stuck.model")} ${id === "tokui" ? SKILLSHEET.defaults.tokui : SKILLSHEET.defaults.pr[0]!}`}
                  />
                </p>
                <button
                  type="button"
                  className="btn btn-ghost self-start"
                  onClick={() => {
                    setPassed((p) => ({ ...p, [id]: true }));
                    go(step + 1);
                  }}
                  data-testid="sheet-stuck-skip"
                >
                  <RubyText text={t("talk.stuck.skip")} /> ▶
                </button>
              </div>
            )}
          </section>
          <aside className="flex flex-col gap-1">
            <p className="text-cocoa text-sm font-extrabold">
              <RubyText text={t("sheet.preview")} />
            </p>
            {paper}
          </aside>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col items-center gap-3 overflow-y-auto p-3 sm:p-5">
          <p className="text-xl font-extrabold">
            <RubyText text={t("sheet.finished")} />
          </p>
          <div className="w-full max-w-2xl" data-testid="sheet-final">
            {paper}
          </div>
        </div>
      )}

      <footer className="flex flex-wrap items-center gap-3 border-t-2 border-[#efe2c6] bg-[#fff9ec] p-3">
        {step > 0 && (
          <button
            type="button"
            className="btn btn-ghost min-h-12 px-5"
            onClick={() => go(step - 1)}
            data-testid="sheet-back"
          >
            ◀ <RubyText text={t("sheet.back")} />
          </button>
        )}
        {(id === "tokui" || id === "pr") && !canNext && (
          <button
            type="button"
            className="btn btn-primary ml-auto min-h-12 px-6 text-lg"
            onClick={() => void check()}
            disabled={
              checking ||
              (id === "tokui"
                ? !sheet.tokui.trim()
                : !sheet.pr.some((l) => l && l.trim().length > 0))
            }
            data-testid="sheet-check"
          >
            <RubyText text={checking ? t("sheet.checking") : t("sheet.check")} />
          </button>
        )}
        {step < 4 && canNext && (
          <button
            type="button"
            className="btn btn-primary ml-auto min-h-12 px-8 text-lg"
            onClick={() => go(step + 1)}
            data-testid="sheet-next"
          >
            <RubyText text={t("sheet.next")} /> ▶
          </button>
        )}
        {step === 4 && (
          <button
            type="button"
            className="btn btn-primary ml-auto min-h-12 px-8 text-lg"
            onClick={submit}
            data-testid="sheet-submit"
          >
            <RubyText text={t("sheet.submit")} />
          </button>
        )}
      </footer>
    </>
  );
}

/**
 * 帰社日: 自分の スキルシートの「経験」に 現場の 仕事が 1行 増える（docs/design/19_案件の構成.md §14）。
 * 増えた 行は 光る。下で 自分の 一言を 足せる（書かなくても 進める。書いた 一言は 先生の 画面にも 送る）。
 * 書きおわって いない 人（途中の 場面から 始めた 人）は、仮の 中身の 紙に 行が 増える。
 */
function GenbaSheet({ id, onDone }: { id: string; onDone: () => void }) {
  const saved = useSkillSheet((s) => s.sheet);
  const save = useSkillSheet((s) => s.save);
  const nickname = useGame((s) => s.profile.nickname);
  const data = SKILLSHEET.genba;
  const before = genbaLines(saved).find((g) => g.id === id)?.note ?? "";
  const [note, setNote] = useState(before);
  const base = sheetForReading(saved);
  const shown = addGenba(base, id, note);
  const owner = t("sheet.mineOwner", { name: nickname || t("talk.you") });

  const submit = () => {
    const clean = genbaNote(note, data.maxLength);
    // 保存は 自分の シートに 足す（仮の 中身を 自分の 物に しない）
    save(addGenba(saved, id, clean));
    if (clean)
      logInput({
        kind: "write",
        itemId: `sheet:genba-note:${id}`,
        label: `${t("sheet.title")}：${data.lines.find((l) => l.id === id)?.text ?? id}`,
        answer: clean,
      });
    playSfx("ok");
    onDone();
  };

  return (
    <>
      <Header title={t("sheet.genbaTitle")} />
      <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto p-3 sm:p-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="flex flex-col gap-2" data-testid="sheet-genba-paper">
          <p className="rounded-2xl bg-[#1f7a4d] px-4 pt-3 pb-2 text-lg font-extrabold text-white">
            <RubyText text={data.lead} />
          </p>
          <SkillSheetPaper
            sheet={shown}
            owner={owner}
            face
            compact
            light="keiken"
            keikenLines={keikenTexts(shown)}
            genba={genbaLines(shown)}
            fresh={id}
          />
        </div>
        <section className="flex flex-col gap-3" data-testid="sheet-genba-write">
          <Lead text={data.noteLead} />
          <Frames frames={data.frames} roomy />
          <input
            className="input text-lg"
            value={note}
            maxLength={data.maxLength}
            placeholder={data.placeholder}
            onChange={(e) => setNote(e.target.value)}
            data-testid="sheet-genba-input"
          />
          <p className="text-cocoa text-sm font-bold">
            {[...note].length} / {data.maxLength}
          </p>
        </section>
      </div>
      <footer className="flex flex-wrap items-center gap-3 border-t-2 border-[#efe2c6] bg-[#fff9ec] p-3">
        <button
          type="button"
          className="btn btn-primary ml-auto min-h-12 px-8 text-lg"
          onClick={submit}
          data-testid="sheet-genba-done"
        >
          <RubyText text={t("sheet.next")} /> ▶
        </button>
      </footer>
    </>
  );
}

function Lead({ text }: { text: string }) {
  return (
    <p className="cream-box rounded-2xl px-4 py-2 text-lg font-extrabold">
      <RubyText text={text} />
    </p>
  );
}

/** roomy: ふりがなの 上に 少し 余白を 足す（帰社日の 画面。ほかの 画面は 今の まま）。 */
function Frames({ frames, roomy = false }: { frames: string[]; roomy?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="sheet-frames">
      <span
        className={`rounded-full bg-[#5c463a] px-3 text-sm font-extrabold text-white ${roomy ? "pt-2 pb-0.5" : "py-0.5"}`}
      >
        <RubyText text={t("sheet.frame")} />
      </span>
      {frames.map((f) => (
        <span
          key={f}
          className={`rounded-xl border-2 border-dashed border-[#c9a36a] bg-[#fff9e8] px-3 text-lg font-bold ${roomy ? "pt-2.5 pb-1" : "py-1"}`}
        >
          <RubyText text={f} />
        </span>
      ))}
    </div>
  );
}

const SKILL_KINDS = SKILLSHEET.skills.kinds;
const CUSTOM = SKILLSHEET.skills.custom;

/** 札の 色（★★★ は 緑・★ は オレンジ・無しは こげ茶。どれも 白い 字）。 */
function chipClass(level: SkillLevel | undefined): string {
  return level === 3
    ? "border-[#136848] bg-[#1f9b6c]"
    : level === 1
      ? "border-[#8a5a10] bg-[#c47a14]"
      : "border-[#48362c] bg-[#6e5648]";
}

/** スキルの 札 1枚（押す たびに 無し → ★ → ★★★ → 無し）。 */
function SkillChip({
  name,
  level,
  onPress,
  testid,
}: {
  name: string;
  level: SkillLevel | undefined;
  onPress: () => void;
  testid: string;
}) {
  return (
    <button
      type="button"
      className={`flex min-h-[4.75rem] min-w-0 flex-col items-start justify-center rounded-2xl border-2 px-3 py-1 text-left font-extrabold text-white shadow-[0_3px_0_rgba(0,0,0,0.2)] transition ${chipClass(level)}`}
      onClick={() => {
        playSfx("click");
        onPress();
      }}
      data-testid={testid}
      data-level={level ?? 0}
    >
      <span className="max-w-full text-lg leading-[1.9] break-words">
        <RubyText text={name} />
      </span>
      <span className="text-sm leading-[1.9] whitespace-nowrap">
        {level ? (
          <>
            {stars(level)} <RubyText text={levelText(level)} />
          </>
        ) : (
          "—"
        )}
      </span>
    </button>
  );
}

/**
 * スキルの 欄（§7-2 の 1）。上の 絵つきの タブで 種類を 切りかえ、1画面に 出すのは 1つの 種類だけ。
 * タブには、その 種類で 選んだ 数を 出す。どれか 1つ 以上で 次へ 進める。
 */
function SkillField({
  sheet,
  onSkills,
  onCustom,
}: {
  sheet: SkillSheet;
  onSkills: (skills: SkillSheet["skills"]) => void;
  onCustom: (custom: SkillSheet["custom"]) => void;
}) {
  const [tab, setTab] = useState<string>(SKILL_KINDS[0]!.id);
  const tabs = [
    ...SKILL_KINDS.map((k) => ({ id: k.id, name: k.name, icon: k.icon })),
    { id: CUSTOM_KIND, name: CUSTOM.name, icon: CUSTOM.icon },
  ];
  const kind = SKILL_KINDS.find((k) => k.id === tab);
  return (
    <>
      <Lead text={SKILLSHEET.skills.lead} />
      <div className="flex flex-wrap gap-1.5" role="tablist" data-testid="sheet-skill-tabs">
        {tabs.map((tb) => {
          const on = tb.id === tab;
          const n = skillCount(sheet, tb.id);
          return (
            <button
              key={tb.id}
              type="button"
              role="tab"
              aria-selected={on}
              className={`flex min-h-12 items-center gap-1 rounded-2xl border-2 px-2.5 py-0.5 text-base leading-[2.2] font-extrabold whitespace-nowrap shadow-[0_2px_0_rgba(0,0,0,0.15)] ${
                on
                  ? "border-[#1f4a3e] bg-[#2f5d50] text-white"
                  : "text-ink border-[#d9cbb3] bg-white"
              }`}
              onClick={() => {
                playSfx("click");
                setTab(tb.id);
              }}
              data-testid={`sheet-tab-${tb.id}`}
              data-count={n}
            >
              <span aria-hidden className="text-lg">
                {tb.icon}
              </span>
              <RubyText text={tb.name} />
              {n > 0 && (
                <span
                  className={`grid h-5 min-w-5 place-items-center rounded-full px-1 text-xs leading-none ${on ? "bg-white text-[#2f5d50]" : "bg-[#2f5d50] text-white"}`}
                >
                  {n}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {/* 説明は いつも 1行だけ（「自分で 足す」では、足し方の 説明に かわる） */}
      <p className="text-cocoa text-base font-bold">
        <RubyText text={kind ? t("sheet.skillHelp") : CUSTOM.lead} />
      </p>
      {kind ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4" data-kind={kind.id}>
          {kind.items.map((it) => (
            <SkillChip
              key={it.id}
              name={it.name}
              level={sheet.skills[kind.id]?.[it.id]}
              onPress={() => onSkills(toggleSkill(sheet.skills, kind.id, it.id))}
              testid={`sheet-skill-${kind.id}-${it.id}`}
            />
          ))}
        </div>
      ) : (
        <CustomSkills custom={sheet.custom} onChange={onCustom} />
      )}
    </>
  );
}

/** 自分で 足す（名前を 書いて「足す」。max 個まで。足した 札も 押す たびに ★ → ★★★ → 消える）。 */
function CustomSkills({
  custom,
  onChange,
}: {
  custom: SkillSheet["custom"];
  onChange: (custom: SkillSheet["custom"]) => void;
}) {
  const [name, setName] = useState("");
  const ok = canAddCustom(custom, name);
  const add = () => {
    if (!ok) return;
    playSfx("click");
    onChange(addCustom(custom, name));
    setName("");
  };
  return (
    <div className="flex flex-col gap-2" data-kind={CUSTOM_KIND}>
      <div className="flex items-center gap-2">
        <input
          className="input min-w-0 flex-1 text-xl"
          value={name}
          placeholder={CUSTOM.placeholder}
          maxLength={CUSTOM.maxLength}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) add();
          }}
          disabled={custom.length >= CUSTOM.max}
          data-testid="sheet-custom-input"
        />
        <button
          type="button"
          className="btn btn-primary min-h-12 shrink-0 px-6 text-lg whitespace-nowrap"
          onClick={add}
          disabled={!ok}
          data-testid="sheet-custom-add"
        >
          <RubyText text={t("sheet.customAdd")} />
        </button>
      </div>
      {custom.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="sheet-custom-list">
          {custom.map((c, i) => (
            <SkillChip
              key={c.name}
              name={c.name}
              level={c.level}
              onPress={() => onChange(toggleCustom(custom, c.name))}
              testid={`sheet-custom-${i}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function KeikenField({
  cards,
  chosen,
  onChange,
}: {
  cards: (typeof SKILLSHEET.keiken.cards)[number][];
  chosen: string[];
  onChange: (c: string[]) => void;
}) {
  return (
    <>
      <Lead text={SKILLSHEET.keiken.lead} />
      <div className="grid gap-2 sm:grid-cols-2">
        {cards.map((c) => {
          const on = chosen.includes(c.id);
          return (
            <button
              key={c.id}
              type="button"
              className={`flex min-h-20 items-center gap-3 rounded-2xl border-2 px-3 py-2 text-left text-lg font-extrabold text-white shadow-[0_3px_0_rgba(0,0,0,0.2)] transition ${
                on ? "border-[#136848] bg-[#1f9b6c]" : "border-[#48362c] bg-[#6e5648]"
              }`}
              onClick={() => {
                playSfx("click");
                onChange(toggleKeiken(chosen, c.id, SKILLSHEET.keiken.max));
              }}
              data-testid={`sheet-card-${c.id}`}
              aria-pressed={on}
            >
              <span aria-hidden className="text-4xl">
                {c.icon}
              </span>
              <RubyText text={c.text} />
              {on && <span className="ml-auto text-2xl">✓</span>}
            </button>
          );
        })}
      </div>
      <GlossChips texts={cards.map((c) => c.text)} />
    </>
  );
}

function TokuiField({ text, onChange }: { text: string; onChange: (s: string) => void }) {
  const d = SKILLSHEET.tokui;
  return (
    <>
      <Lead text={d.lead} />
      <Frames frames={d.frames} />
      <div className="flex flex-wrap items-center gap-2" data-testid="sheet-hints">
        <span className="text-cocoa text-sm font-extrabold">
          <RubyText text={t("sheet.wordHints")} />
        </span>
        {d.hints.map((h) => (
          <span
            key={h.text}
            className="flex items-center gap-1 rounded-xl border-2 border-[#e6d4b3] bg-white px-3 py-1 text-base font-bold"
          >
            <span aria-hidden>{h.icon}</span>
            <RubyText text={h.text} />
          </span>
        ))}
      </div>
      <textarea
        className="input min-h-24 w-full text-xl"
        value={text}
        onChange={(e) => onChange(e.target.value)}
        data-testid="sheet-tokui"
      />
    </>
  );
}

function PrField({
  mode,
  lines,
  onMode,
  onChange,
}: {
  mode: PrMode;
  lines: string[];
  onMode: (m: PrMode) => void;
  onChange: (lines: string[]) => void;
}) {
  const d = SKILLSHEET.pr;
  const set = (i: number, v: string) => {
    const next = [...lines];
    while (next.length <= i) next.push("");
    next[i] = v;
    onChange(next);
  };
  return (
    <>
      <Lead text={d.lead} />
      <div className="flex flex-wrap gap-2">
        {(["one", "three"] as const).map((m) => (
          <button
            key={m}
            type="button"
            className={`btn min-h-12 px-5 text-lg ${mode === m ? "btn-primary" : "btn-sub"}`}
            onClick={() => {
              playSfx("click");
              if (mode !== m) onMode(m);
            }}
            aria-pressed={mode === m}
            data-testid={`sheet-pr-${m}`}
          >
            <RubyText text={m === "one" ? t("sheet.prOne") : t("sheet.prThree")} />
          </button>
        ))}
      </div>
      {mode === "one" ? (
        <>
          <Frames frames={[d.one.frame]} />
          <textarea
            className="input min-h-24 w-full text-xl"
            value={lines[0] ?? ""}
            onChange={(e) => set(0, e.target.value)}
            data-testid="sheet-pr-0"
          />
        </>
      ) : (
        d.three.map((item, i) => (
          <div key={item.name} className="flex flex-col gap-1">
            <p className="flex flex-wrap items-center gap-2 text-lg font-extrabold">
              <span className="rounded-full bg-[#2f5d50] px-3 py-0.5 text-sm text-white">
                <RubyText text={item.name} />
              </span>
              <span className="rounded-xl border-2 border-dashed border-[#c9a36a] bg-[#fff9e8] px-2 py-0.5 text-base">
                <RubyText text={item.frame} />
              </span>
            </p>
            <input
              className="input w-full text-xl"
              value={lines[i] ?? ""}
              onChange={(e) => set(i, e.target.value)}
              data-testid={`sheet-pr-${i}`}
            />
          </div>
        ))
      )}
    </>
  );
}
