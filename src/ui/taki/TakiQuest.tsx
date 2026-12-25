import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { TakiTalk } from "@/content/schema";
import {
  chapterBackground,
  playerSprite,
  questIcon,
  SPEAKER_NAME,
  SpriteFace,
  WATERFALL_MAP,
} from "@/app/library/games/waterfall/quest-art";
import {
  FallsChart,
  QuestModal,
  TalkBox,
  TROOP_AT,
} from "@/app/library/games/waterfall/quest-parts";
import { QUEST_STYLES } from "@/app/library/games/waterfall/quest-styles";
import { QuestButton, QuestWindow } from "@/app/library/games/waterfall/quest-window";
import { logInput } from "@/lib/answers";
import { BASE_URL } from "@/lib/env";
import { t } from "@/lib/t";
import {
  isEnd,
  issuesOf,
  linesOf,
  optionsOf,
  planOf,
  recapOf,
  resultOf,
  sceneOf,
  speakerOf,
  TAKI,
  TAKI_CODE_ID,
  turnOf,
  type TakiGame,
} from "@/lib/taki";
import { useTaki } from "@/lib/taki-store";
import { ensureTeam } from "@/lib/team/store";
import { codeMatches, localDay, testCode } from "@/lib/test-code";
import { GlossChips } from "@/ui/GlossChips";
import { TeamPanel } from "@/ui/hud/TeamPanel";
import { TalkInput } from "@/ui/miseru/TalkInput";
import { useVoice } from "@/ui/miseru/use-voice";
import { RubyText } from "@/ui/RubyText";
import { TAKI_STYLES } from "@/ui/taki/taki-styles";

/**
 * ウォーターフォールの 時間の ゲーム（授業用の 10の 場面。docs/design/24_レクチャーの時間.md §3）。
 *
 * 見た目と 部品は ライブラリの「ウォーターフォール クエスト」と 同じ 物（quest-*.tsx）。中身は content/taki.json、
 * 計算は src/lib/taki.ts、記録は src/lib/taki-store.ts（端末だけ）。
 * - みんなで（2〜4人）: 番の 人だけが 選ぶ。その 前に、ほかの 人が「わたしは ＿＿ が いいと 思います。」と 言う。
 * - 1人で: 選んだ 理由を 一言、声か 打つ 形で 言う。
 * - 番号: 終わると 今日の 番号が 出る。ほかの 人は 自分の 端末で 番号を 入れて 先へ 進む（src/lib/test-code.ts）。
 */
const DIR = `${BASE_URL}library/quest`;
/** 滝の 広い 絵（パソコンの 題の 画面と、遊ぶ 画面の うしろの 夜の 景色）。 */
const WIDE = `${BASE_URL}img/ui/taki-wide.webp`;
const NIGHT = `linear-gradient(rgba(5, 9, 30, 0.72), rgba(4, 5, 16, 0.9)), url(${WIDE})`;
/** 終わりの 画面だけは、昼の 明るい 滝。 */
const DAY = `linear-gradient(rgba(5, 9, 30, 0.12), rgba(4, 5, 16, 0.5) 70%), url(${WIDE})`;
/** 遊ぶ 人の 絵（案内役の 水色の ネクマックスと まちがえない ように、色の ちがう 4人）。 */
const TROOP = (["ENFP", "ISTP", "INTP", "ESTJ"] as const).map((type) =>
  playerSprite({ type, gender: "male" }),
);
const artOf = (art: string) =>
  art === "base" ? `${DIR}/nexmax/base.png` : `${DIR}/enemy/${art}.png`;
const FACE = {
  guide: { src: artOf("base") },
  boss: { src: artOf("angel"), focus: "50% 40%" },
  engineer: { src: artOf("engineer"), focus: "50% 8%" },
} as const;
const NAME = {
  guide: "speaker.nexmax",
  boss: "taki.boss",
  engineer: SPEAKER_NAME.engineer,
} as const;

const ruby = (text: string) => <RubyText text={text} />;

/** ライブラリで 遊んで いるか（番号を 入れる 入口は 出さない。記録の 置き場も ちがう）。 */
const InLibrary = createContext(false);
const useWhere = () =>
  useContext(InLibrary) ? { stageId: "library", sectionId: "taki" } : undefined;
const useBackText = () => t(useContext(InLibrary) ? "taki.libraryEnd" : "taki.back");

export default function TakiQuest({
  onDone,
  library = false,
}: {
  onDone: () => void;
  library?: boolean;
}) {
  const game = useTaki((s) => s.game);
  const finish = useTaki((s) => s.finish);
  const start = useTaki((s) => s.start);
  const [team, setTeam] = useState(false);
  // 遊ぶ 人を 選ぶ 画面は、いつもの 部品を いつもの 見た目で 出す（ドットの 字・黒地の 中に 入れない）
  if (!game && team)
    return (
      <div className="grid h-full place-items-center overflow-y-auto bg-[#04050b] p-3">
        <TeamPanel
          lead="taki.teamLead"
          pick="taki.teamPick"
          order="taki.teamOrder"
          onDone={() => {
            start(ensureTeam().map((m) => m.name || t("team.noName")));
            setTeam(false);
          }}
        />
      </div>
    );
  return (
    <InLibrary.Provider value={library}>
      <div
        className="quest-shell quest-dot-font tk-shell"
        style={{ backgroundImage: game && isEnd(game) ? DAY : NIGHT }}
        data-testid="taki"
      >
        {/* ドットの 字（DotGothic16）は この ゲームの 画面だけが 読みこむ */}
        <link rel="stylesheet" href={`${DIR}/fonts/dot.css`} precedence="default" />
        <style>{QUEST_STYLES + TAKI_STYLES}</style>
        {!game ? (
          <Title onDone={onDone} onTeam={() => setTeam(true)} />
        ) : isEnd(game) ? (
          <Ending
            game={game}
            onDone={() => {
              finish();
              onDone();
            }}
          />
        ) : (
          <Play key={game.scene} game={game} />
        )}
      </div>
    </InLibrary.Provider>
  );
}

// ── はじめの 画面 ──

function Title({ onDone, onTeam }: { onDone: () => void; onTeam: () => void }) {
  const [step, setStep] = useState<"menu" | "code">("menu");
  const played = useTaki((s) => s.team.length > 0);
  const library = useContext(InLibrary);
  const back = useBackText();

  return (
    <div className="px-2 py-3">
      <section className="qx-title tk-title">
        <picture>
          <source media="(min-width: 900px)" srcSet={WIDE} />
          <img className="qx-px" src={WATERFALL_MAP} alt="" />
        </picture>
        <div className="qx-over">
          <div>
            <h1 className="qx-logo">
              WATER FALL
              <br />
              <span>QUEST</span>
            </h1>
            <p className="qx-logo-sub">{ruby(t("taki.subtitle"))}</p>
          </div>
          {step === "code" ? (
            <Code onOk={onDone} onAlone={onTeam} onBack={() => setStep("menu")} />
          ) : (
            <QuestWindow className="tk-menu">
              <QuestButton tone="blue" onClick={onTeam} data-testid="taki-start">
                {ruby(t("taki.start"))}
              </QuestButton>
              <p className="qx-t tk-small">{ruby(t("taki.startNote"))}</p>
              {!library && (
                <>
                  <QuestButton
                    className="w-full !py-2"
                    onClick={() => setStep("code")}
                    data-testid="taki-code"
                  >
                    {ruby(t("taki.code"))}
                  </QuestButton>
                  <p className="qx-t tk-small">{ruby(t("taki.codeNote"))}</p>
                </>
              )}
              {(played || library) && (
                <QuestButton
                  className="w-full !py-2"
                  onClick={onDone}
                  data-testid="taki-played-back"
                >
                  {ruby(back)}
                </QuestButton>
              )}
            </QuestWindow>
          )}
        </div>
      </section>
    </div>
  );
}

function Code({
  onOk,
  onAlone,
  onBack,
}: {
  onOk: () => void;
  onAlone: () => void;
  onBack: () => void;
}) {
  const [text, setText] = useState("");
  const [bad, setBad] = useState(false);
  const send = () => {
    if (codeMatches(text, TAKI_CODE_ID, localDay(new Date()))) onOk();
    else setBad(true);
  };
  return (
    <QuestWindow className="tk-menu" data-testid="taki-code-panel">
      <p className="qx-t">{ruby(t("taki.codeAsk"))}</p>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <input
          className="tk-input"
          inputMode="numeric"
          autoComplete="off"
          maxLength={8}
          value={text}
          aria-label={t("taki.codeLabel")}
          onChange={(e) => {
            setText(e.target.value);
            setBad(false);
          }}
          data-testid="taki-code-input"
        />
        <QuestButton
          tone="blue"
          className="!w-auto flex-none"
          disabled={!text.trim()}
          onClick={send}
          data-testid="taki-code-send"
        >
          {ruby(t("taki.codeSend"))}
        </QuestButton>
      </form>
      {bad && (
        <div className="tk-bad qx-t" role="alert" data-testid="taki-code-bad">
          <p>{ruby(t("taki.codeBad"))}</p>
          <p>{ruby(t("taki.codeBadNext"))}</p>
        </div>
      )}
      <QuestButton className="w-full !py-2" onClick={onAlone} data-testid="taki-code-alone">
        {ruby(t("taki.alone"))}
      </QuestButton>
      <QuestButton className="w-full !py-2" onClick={onBack}>
        {ruby(t("taki.menuBack"))}
      </QuestButton>
    </QuestWindow>
  );
}

// ── 遊ぶ 画面（1つの 場面） ──

function Play({ game }: { game: TakiGame }) {
  const act = useTaki((s) => s.act);
  const where = useWhere();
  const scene = sceneOf(game)!;
  const picked = game.picks[scene.id];
  const solo = game.names.length === 1;
  const [line, setLine] = useState(0);
  const [after, setAfter] = useState(0);
  const [mapSeen, setMapSeen] = useState(false);
  const [chart, setChart] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const turn = turnOf(game);
  const lines = useMemo(() => linesOf(game), [game]);
  const result = useMemo(() => resultOf(game), [game]);
  const issues = useMemo(() => (scene.id === "s8" ? issuesOf(game) : []), [scene.id, game]);
  /** 滝の 図を 出す 所（お客さまの 話が 全部 終わった あと。1回だけ）。 */
  const mapAt = lines.map((l) => l.who).lastIndexOf("guest") + 1;

  const needReason = solo && !!picked && !game.reasons[scene.id];
  const step: "talk" | "map" | "choose" | "reason" | "result" | "next" = picked
    ? needReason
      ? "reason"
      : after < result.length
        ? "result"
        : "next"
    : issues.length > 0 && line === mapAt && !mapSeen
      ? "map"
      : line < lines.length
        ? "talk"
        : "choose";
  useEffect(() => {
    top.current?.scrollIntoView({ block: "start" });
  }, []);

  const now = step === "talk" ? lines[line] : step === "result" ? result[after] : undefined;
  const nth = (list: readonly TakiTalk[], i: number) =>
    list.slice(0, i).filter((l) => l.who === "player").length;
  const speaker = now?.who === "player" ? speakerOf(game, nth(lines, line)) : null;
  const chapter = game.scene + 1;

  const next = () => {
    if (step === "talk") setLine((n) => n + 1);
    else setAfter((n) => n + 1);
  };
  const talk = (l: TakiTalk) => (
    <>
      <TalkBox
        key={`${step}-${line}-${after}`}
        text={l.text}
        face={
          l.who === "player"
            ? { src: TROOP[speaker ?? 0]! }
            : l.who === "system" || l.who === "guest"
              ? // お客さまの ドット絵は 無い（虫の 絵を 人の 顔に しない）
                null
              : FACE[l.who]
        }
        name={
          l.who === "player"
            ? game.names[speaker ?? 0]
            : l.who === "guest"
              ? ruby(t("taki.guest"))
              : l.who === "system"
                ? null
                : ruby(t(NAME[l.who]))
        }
        system={l.who === "system"}
        onNext={next}
      />
      <GlossChips className="px-3 pb-1" texts={[l.text]} />
    </>
  );

  return (
    <div className="qx-play tk-play" data-quest="play" data-scene={scene.id} data-step={step}>
      <div ref={top} className="qx-grid">
        <QuestWindow className="qx-head">
          <div className="qx-row">
            <QuestButton onClick={() => setChart(true)} data-testid="taki-chart">
              {ruby(t("taki.chart"))}
            </QuestButton>
            <span className="qx-sp" />
            <span className="qx-meter" data-testid="taki-scene-no">
              <span className="qx-lbl">{ruby(t("library.quest.phase"))}</span>
              <b>
                {chapter}/{TAKI.scenes.length}
              </b>
            </span>
          </div>
        </QuestWindow>

        <QuestWindow title={ruby(t("taki.party"))} className="qx-party">
          <div
            className="qx-plist"
            style={{ ["--qx-n" as string]: game.names.length } as React.CSSProperties}
          >
            {game.names.map((name, i) => (
              <div
                key={`${name}-${i}`}
                className={`qx-pcard ${step === "choose" && i === turn ? "qx-turn" : ""}`}
              >
                <div className="qx-top">
                  <SpriteFace src={TROOP[i]!} />
                  <span className="qx-nm">{name}</span>
                </div>
              </div>
            ))}
          </div>
        </QuestWindow>

        <QuestWindow className="qx-scene">
          <img className="qx-bg qx-px" src={chapterBackground(chapter)} alt="" />
          <div className="qx-shade" />
          <div className="qx-hud">
            <span className="qx-ch">
              <em>{ruby(t("library.quest.chapter", { n: chapter }))}</em>
              {ruby(scene.name)}
            </span>
            <div className="qx-blocks" aria-hidden>
              {TAKI.scenes.map((s, k) => (
                <i
                  key={s.id}
                  className={k + 1 < chapter ? "qx-done" : k + 1 === chapter ? "qx-now" : ""}
                />
              ))}
            </div>
          </div>
          <div className="qx-enemy">
            <img className="qx-px" src={artOf(scene.art)} alt="" />
          </div>
          <div className="qx-plate">{ruby(t(NAME[scene.cast]))}</div>
          <div className="qx-troop">
            {game.names.map((name, i) => (
              <div
                key={`${name}-${i}`}
                className={`qx-mem ${step === "choose" && i === turn ? "qx-turn" : ""}`}
                style={{ left: `${TROOP_AT[i]![0]}%`, top: `${TROOP_AT[i]![1]}%` }}
              >
                <img className="qx-px" src={TROOP[i]!} alt="" />
              </div>
            ))}
          </div>
          {line === 0 && step === "talk" && <ChapterName name={scene.name} desc={scene.desc} />}
        </QuestWindow>

        <QuestWindow className="qx-cmd">
          {now ? (
            talk(now)
          ) : step === "map" ? (
            <IssueMap game={game} onNext={() => setMapSeen(true)} />
          ) : step === "choose" ? (
            <Choose
              game={game}
              onPick={(id) => {
                const option = scene.options.find((o) => o.id === id)!;
                act({ type: "pick", option: id });
                logInput({
                  kind: "choice",
                  itemId: `taki:${scene.id}`,
                  label: scene.ask,
                  answer: option.text,
                  where,
                });
              }}
            />
          ) : step === "reason" ? (
            <Reason
              game={game}
              onSay={(text, kind) => {
                act({ type: "reason", text });
                logInput({
                  kind,
                  itemId: `taki:${scene.id}:why`,
                  label: t("taki.why"),
                  answer: text,
                  where,
                });
              }}
            />
          ) : (
            <div className="grid gap-3 p-2">
              <p className="qx-t qx-rt">{ruby(t("taki.sceneDone", { name: scene.name }))}</p>
              <QuestButton
                tone="blue"
                onClick={() => act({ type: "next" })}
                data-testid="taki-next-scene"
              >
                {ruby(t(chapter === TAKI.scenes.length ? "taki.toEnd" : "taki.nextScene"))} ▶
              </QuestButton>
            </div>
          )}
        </QuestWindow>
      </div>
      {chart && (
        <QuestModal title={ruby(t("taki.chart"))} onClose={() => setChart(false)}>
          <FallsChart
            steps={TAKI.scenes.map((s, i) => ({ num: i + 1, name: s.name }))}
            now={chapter}
            me={TROOP[0]}
            ruby={ruby}
          />
        </QuestModal>
      )}
    </div>
  );
}

/** 場面の 始めに 出る 章の 名前（見せるだけ。押さなくて よい）。 */
function ChapterName({ name, desc }: { name: string; desc: string }) {
  return (
    <div className="tk-chapter">
      <b>{ruby(name)}</b>
      <span className="qx-t">{ruby(desc)}</span>
    </div>
  );
}

/** テストの 章: 困った ことが、滝の どの 段に もどるか。 */
function IssueMap({ game, onNext }: { game: TakiGame; onNext: () => void }) {
  const issues = issuesOf(game);
  return (
    <div className="flex flex-col gap-2" data-testid="taki-issues" data-count={issues.length}>
      <p className="qx-t qx-rt">{ruby(t("taki.issueLead", { n: issues.length }))}</p>
      <FallsChart
        note={false}
        steps={TAKI.scenes.slice(0, 8).map((s, i) => ({ num: i + 1, name: s.name }))}
        now={8}
        me={TROOP[0]}
        ruby={ruby}
        marks={(num) =>
          issues
            .filter((i) => i.back === `s${num}`)
            .map((i) => (
              <img
                key={i.id}
                className="qx-px tk-bug"
                src={questIcon("bug")}
                alt={t("taki.bugAlt")}
              />
            ))
        }
      />
      <QuestButton tone="blue" onClick={onNext} data-testid="taki-map-next">
        {ruby(t("library.quest.next"))} ▶
      </QuestButton>
    </div>
  );
}

/** 選ぶ。みんなの ときは、ほかの 人が 言ってから、番の 人だけが 選べる。 */
function Choose({ game, onPick }: { game: TakiGame; onPick: (id: string) => void }) {
  const scene = sceneOf(game)!;
  const turn = turnOf(game);
  const options = optionsOf(game);
  const others = game.names.map((name, i) => ({ name, i })).filter((p) => p.i !== turn);
  const [said, setSaid] = useState<readonly number[]>([]);
  const open = others.every((p) => said.includes(p.i));
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="qx-ask">
        <SpriteFace src={TROOP[turn]!} />
        <span className="min-w-0">
          {others.length > 0 && (
            <span className="qx-who" data-testid="taki-turn">
              {ruby(t("library.quest.turnOf", { name: game.names[turn]! }))}
            </span>
          )}
          <span className="qx-q qx-t">{ruby(scene.ask)}</span>
        </span>
      </div>
      {others.length > 0 && (
        <div className="tk-say" data-testid="taki-say" data-open={open}>
          {open ? (
            <p className="qx-t">{ruby(t("taki.nowPick", { name: game.names[turn]! }))}</p>
          ) : (
            <>
              <p className="qx-t tk-first">
                {ruby(t("taki.sayFirst"))}
                <span className="tk-form">{ruby(t("taki.sayForm"))}</span>
              </p>
              <div className="tk-saids">
                {others.map((p) => (
                  <QuestButton
                    key={p.i}
                    className={`tk-said ${said.includes(p.i) ? "tk-done" : ""}`}
                    aria-pressed={said.includes(p.i)}
                    onClick={() =>
                      setSaid((s) => (s.includes(p.i) ? s.filter((x) => x !== p.i) : [...s, p.i]))
                    }
                    data-testid={`taki-said-${p.i}`}
                  >
                    <span aria-hidden>{said.includes(p.i) ? "✓" : "□"}</span> {p.name}
                    <span className="tk-small"> {ruby(t("taki.said"))}</span>
                  </QuestButton>
                ))}
              </div>
            </>
          )}
        </div>
      )}
      <ul className={`qx-opts tk-opts ${open ? "" : "tk-wait"}`}>
        {options.map((o, i) => (
          <li key={o.id}>
            <button
              type="button"
              className="qx-opt"
              disabled={!open}
              onClick={() => onPick(o.id)}
              data-testid={`taki-option-${o.id}`}
              data-quest="option"
            >
              <span aria-hidden className="tk-no">
                {i + 1}
              </span>
              <span className="qx-t min-w-0">{ruby(o.text)}</span>
            </button>
          </li>
        ))}
      </ul>
      <GlossChips className="px-3 py-1" texts={options.map((o) => o.text)} ask={scene.ask} />
    </div>
  );
}

/** 1人の とき: 選んだ 理由を 一言（声か 打つ）。判定は しない。 */
function Reason({
  game,
  onSay,
}: {
  game: TakiGame;
  onSay: (text: string, kind: "speak" | "write") => void;
}) {
  const scene = sceneOf(game)!;
  const option = scene.options.find((o) => o.id === game.picks[scene.id])!;
  const voice = useVoice({
    // 聞きとる だけの 相手（返事は 使わない）
    system: () =>
      "You are only listening to a Japanese learner's one-sentence reason. Always answer with just the word 'hai'.",
    voice: "Kore",
    onTurn: (heard) => {
      if (heard) onSay(heard, "speak");
    },
  });
  return (
    <div className="flex min-w-0 flex-col gap-2" data-testid="taki-reason">
      <div className="qx-ask">
        <SpriteFace src={TROOP[0]!} />
        <span className="min-w-0">
          <span className="qx-who">{ruby(option.text)}</span>
          <span className="qx-q qx-t">{ruby(t("taki.why"))}</span>
        </span>
      </div>
      <p className="qx-t tk-form">{ruby(t("taki.whyForm"))}</p>
      <div className="tk-paper text-ink">
        <TalkInput
          voice={voice}
          placeholder={t("taki.whyPlaceholder")}
          onSend={(text) => onSay(text, "write")}
          testid="taki-reason"
        />
      </div>
    </div>
  );
}

// ── 終わりの 画面 ──

function Ending({ game, onDone }: { game: TakiGame; onDone: () => void }) {
  const back = useBackText();
  const rows = recapOf(game);
  const plan = planOf(game);
  const code = testCode(TAKI_CODE_ID, localDay(new Date()));
  const solo = game.names.length === 1;
  return (
    <div className="qx-end" data-testid="taki-end">
      <div className="tk-cheer" aria-hidden>
        {game.names.map((name, i) => (
          <img key={`${name}-${i}`} className="qx-px" src={TROOP[i]!} alt="" />
        ))}
      </div>
      <h1 className="qx-end-title text-[#ffd84a]">{ruby(t("taki.endTitle"))}</h1>
      <p className="qx-t tk-band">
        {ruby(plan.late > 0 ? t("taki.endLate", { n: plan.late }) : t("taki.endOnTime"))}
      </p>
      {!solo && (
        <QuestWindow title={ruby(t("taki.codeTitle"))} className="tk-number">
          <p className="qx-t">{ruby(t("taki.endCode"))}</p>
          <b data-testid="taki-number">{code}</b>
          <p className="qx-t tk-small">{ruby(t("taki.endCodeNote"))}</p>
        </QuestWindow>
      )}
      <QuestWindow title={ruby(t("taki.recapTitle"))}>
        <ol className="tk-recap" data-testid="taki-recap">
          {rows.map((r, i) => (
            <li key={r.id}>
              <span className="qx-k">{i + 1}</span>
              <span className="qx-t min-w-0">
                <small>{ruby(r.name)}</small>
                {ruby(r.pick)}
                {r.issues.map((x) => (
                  <em key={x.id}>
                    <img className="qx-px tk-bug" src={questIcon("bug")} alt="" />
                    {ruby(x.text)}
                  </em>
                ))}
              </span>
            </li>
          ))}
        </ol>
      </QuestWindow>
      <QuestWindow className="tk-last">
        <p className="qx-t">{ruby(t("taki.endAsk"))}</p>
        <p className="qx-t">{ruby(t(solo ? "taki.endSaySolo" : "taki.endSay"))}</p>
        <p className="qx-t tk-form">{ruby(t("taki.endForm"))}</p>
      </QuestWindow>
      <QuestButton tone="blue" onClick={onDone} data-testid="taki-done">
        {ruby(back)} ▶
      </QuestButton>
    </div>
  );
}
