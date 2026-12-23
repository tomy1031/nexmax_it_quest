import { useEffect, useMemo, useRef, useState } from "react";
import type { Quest, QuestPhase } from "@/content/schema";
import { useSettings } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { questLogLines, questLogOpening, type QuestLogTone } from "@/lib/quest/log";
import {
  currentPhase,
  currentPlayer,
  heroSpeakerIndex,
  isAlive,
  isGoodOption,
  optionOrder,
  reflectionPhase,
  type QuestAction,
  type QuestEvent,
  type QuestPlayer,
  type QuestState,
} from "@/lib/quest/state";
import { GlossChips } from "@/ui/GlossChips";
import { RubyParts, RubyText } from "@/ui/RubyText";
import { useRubySegments } from "@/ui/use-ruby-segments";
import {
  SPEAKER_NAME,
  SpriteFace,
  WATERFALL_MAP,
  chapterBackground,
  chapterOf,
  enemyFocus,
  enemySprite,
  isChapterStart,
  playerSprite,
  plainSpeakerSprite,
  questIcon,
  speakerFocus,
  speakerSprite,
  type QuestSpeaker,
} from "./quest-art";
import { QuestButton, QuestWindow } from "./quest-window";

/**
 * クエストの 遊ぶ 画面 — ドット絵の RPG（academy の quest-play.tsx の 写し。組み立て・動き・決まりは 同じ）。
 *
 * ヘッダ（しらべる・予算・たまったバグ・EXP）／PARTY／場面（背景＋相手＋仲間）／ログ／COMMAND。
 * 答える 番の 人は 場面の 中で 一歩 前に 出て、上に ▼ が 付く（1台を 囲んで 遊ぶ ため）。
 * 当たっても 外しても、次へ 進む 前に 解説の ウィンドウを はさむ（進める ボタンは その 中にしか 無い）。
 *
 * ## ふりがな（IT Quest に 合わせて 変えた 所）
 * - 教材の 字（場面・会話・選択肢・解説）… 教材の 読み方（`quest.furigana`）を 先に、無い 言葉は content/furigana.json
 * - 画面の 字（content/ui.json の `library.quest.*`）… content/furigana.json だけ
 * - 「ふりがな ON/OFF」は アプリの 設定（ほかの 画面と 同じ スイッチ）を 切りかえる
 */

/** ログの 色（分け方は `QuestLogTone` が 持つ）。 */
const LOG_TONE: Record<QuestLogTone, string> = {
  normal: "qx-tone-normal",
  critical: "qx-tone-critical",
  hit: "qx-tone-hit",
  miss: "qx-tone-miss",
  system: "qx-tone-system",
};

export interface LogLine {
  readonly id: number;
  readonly text: string;
  readonly tone: QuestLogTone;
  readonly source: "quest" | "ui";
}

/** 画面の 字（content/ui.json）。 */
function Ui({ k, vars }: { k: UiKey; vars?: Record<string, string | number> }) {
  return <RubyText text={t(k, vars)} />;
}

/** ログの 箱。教材の 字（解説の ひとこと）にだけ 教材の 読み方を 使う。 */
export function QuestLogBox({ quest, lines }: { quest: Quest; lines: readonly LogLine[] }) {
  if (lines.length === 0) {
    return (
      <p className="qx-tone-system">
        <RubyText text={questLogOpening(quest)} extra={quest.furigana} />
      </p>
    );
  }
  return (
    <>
      {lines.map((line) => (
        <p key={line.id} className={LOG_TONE[line.tone]}>
          <RubyText text={line.text} extra={line.source === "quest" ? quest.furigana : undefined} />
        </p>
      ))}
    </>
  );
}

/* ------------------------------------------------------------------ *
 * 動き（当たり・外れ・バグ）
 * ------------------------------------------------------------------ */

/** 1回の 出来事で 出す 動き。`key` を 変えて 動きを 頭から 流し直す。 */
interface Fx {
  readonly key: number;
  /** 光り（白＝いちばん いい 手・赤＝バグが 出た） */
  readonly flash: "white" | "red" | null;
  /** 相手が 点滅する（当たった） */
  readonly enemyHit: boolean;
  /** 相手の 上に 出る 数（+50 EXP） */
  readonly enemyText: string | null;
  /** 行動した 人（一歩 出る） */
  readonly actor: number | null;
  /** 体力が 減った 人と その 数 */
  readonly hurt: ReadonlyMap<number, number>;
  readonly bugs: number;
  readonly money: number;
  /** レベルが 上がった 人の 名前（帯を 出す） */
  readonly banner: string | null;
}

function fxOf(event: QuestEvent, players: readonly QuestPlayer[], key: number): Fx {
  if (event.kind === "revive") {
    return {
      key,
      flash: event.revived ? "white" : null,
      enemyHit: false,
      enemyText: null,
      actor: null,
      hurt: new Map(),
      bugs: 0,
      money: 0,
      banner: null,
    };
  }
  if (event.kind === "risk") {
    const hurt = new Map<number, number>();
    if (event.damage > 0) players.forEach((_, index) => hurt.set(index, event.damage));
    return {
      key,
      flash: event.damage > 0 ? "red" : null,
      enemyHit: false,
      enemyText: null,
      actor: null,
      hurt,
      bugs: 0,
      money: event.cost,
      banner: null,
    };
  }
  const player = players[event.playerIndex];
  return {
    key,
    flash: event.optionType === "critical" ? "white" : null,
    enemyHit: event.optionType !== "miss",
    enemyText: event.exp > 0 ? `+${event.exp} EXP` : null,
    actor: event.playerIndex,
    hurt: event.hpLost > 0 ? new Map([[event.playerIndex, event.hpLost]]) : new Map(),
    bugs: Math.max(0, event.riskDelta),
    money: Math.max(0, event.moneyLost),
    banner: event.leveledUp && player ? player.name : null,
  };
}

/* ------------------------------------------------------------------ *
 * 遊ぶ 画面
 * ------------------------------------------------------------------ */

/** 場面の 中の 仲間の 立ち位置（左・上 の %）。2列を ずらして 4人まで。 */
const TROOP_AT: readonly (readonly [number, number])[] = [
  [0, 0],
  [50, 18],
  [4, 42],
  [54, 60],
];

export function QuestPlay({
  quest,
  state,
  dispatch,
}: {
  quest: Quest;
  state: QuestState;
  dispatch: (action: QuestAction) => void;
}) {
  const phase = currentPhase(quest, state);
  const furiganaOn = useSettings((s) => s.furigana);
  const setSettings = useSettings((s) => s.setSettings);
  const [log, setLog] = useState<readonly LogLine[]>([]);
  /** 最後の 出来事の 動き。`live` の あいだだけ 数や 光りを 出す。 */
  const [fx, setFx] = useState<Fx | null>(null);
  const [live, setLive] = useState(false);
  const grid = useRef<HTMLDivElement | null>(null);
  const [modal, setModal] = useState<null | "story" | "history" | "process">(null);
  /*
   * 場面の 頭の 進み（章の 札 → 会話の 何行目）。場面が 変わったら 頭から。
   * 場面の 番号と 組で 持ち、ずれて いたら 初期値と みなす（効果で 戻すと 1こま 古い 画面が 出る）。
   */
  const [talk, setTalk] = useState({ phaseIndex: state.phaseIndex, line: 0, cardDone: false });
  const here =
    talk.phaseIndex === state.phaseIndex
      ? talk
      : { phaseIndex: state.phaseIndex, line: 0, cardDone: false };
  const logSeq = useRef(0);
  const fxSeq = useRef(0);
  const logBox = useRef<HTMLDivElement | null>(null);

  /*
   * ログは 画面が 持つ（セーブには 入れない。原典も 読み込み直しで ログは 消える）。
   */
  const event = state.event;
  useEffect(() => {
    if (!event) return;
    const lines = questLogLines(quest, state);
    if (lines.length > 0) {
      setLog((prev) => [...prev, ...lines.map((line) => ({ ...line, id: (logSeq.current += 1) }))]);
    }
    fxSeq.current += 1;
    setFx(fxOf(event, state.players, fxSeq.current));
    setLive(true);
    // ゆれは 外した ときと バグが 出た ときだけ。当たりは 光りで 見せる
    const rough =
      event.kind === "risk"
        ? event.damage > 0
        : event.kind === "turn" && event.optionType === "miss";
    if (rough && !prefersReducedMotion()) {
      grid.current?.animate(
        [
          { transform: "translateX(0)" },
          { transform: "translateX(-5px)" },
          { transform: "translateX(5px)" },
          { transform: "translateX(-5px)" },
          { transform: "translateX(5px)" },
          { transform: "translateX(0)" },
        ],
        { duration: 450, easing: "steps(6)" },
      );
    }
    const timer = setTimeout(() => setLive(false), 1600);
    return () => clearTimeout(timer);
    // 出来事が 変わった ときだけ 1回。state 全体を 見ると 同じ 行が 2度 積まれる
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event]);

  useEffect(() => {
    const box = logBox.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [log]);

  if (!phase) return null;

  const ruby = (text: string) => <RubyText text={text} extra={quest.furigana} />;
  const chapter = chapterOf(phase);

  const cardOpen =
    isChapterStart(phase) &&
    state.chosen.length === 0 &&
    event === null &&
    here.line === 0 &&
    !here.cardDone;
  const step: "risk" | "revive" | "result" | "card" | "talk" | "choose" =
    event?.kind === "risk"
      ? "risk"
      : event?.kind === "revive"
        ? "revive"
        : event?.kind === "turn"
          ? "result"
          : cardOpen
            ? "card"
            : state.chosen.length === 0 && here.line < phase.dialogue.length
              ? "talk"
              : "choose";
  const showTurn = step === "choose";
  const openCard = () => setTalk({ ...here, cardDone: true });

  const shown = live ? fx : null;
  const party = (
    <QuestWindow title="PARTY" className="qx-party">
      <div
        className="qx-plist"
        style={{ ["--qx-n" as string]: state.players.length } as React.CSSProperties}
      >
        {state.players.map((player, index) => (
          <PartyCard
            key={player.id}
            player={player}
            turn={showTurn && index === state.turn}
            hurt={shown?.hurt.get(index)}
          />
        ))}
      </div>
    </QuestWindow>
  );

  return (
    <div className="qx-play" data-quest="play">
      <div ref={grid} className="qx-grid">
        {/* ── ヘッダ: しらべる ボタンと メーター ── */}
        <QuestWindow className="qx-head">
          <div className="qx-row">
            <QuestButton data-quest="story" onClick={() => setModal("story")}>
              <Ui k="library.quest.story" />
            </QuestButton>
            <QuestButton data-quest="history" onClick={() => setModal("history")}>
              <Ui k="library.quest.history" />
            </QuestButton>
            <QuestButton data-quest="process" onClick={() => setModal("process")}>
              <Ui k="library.quest.process" />
            </QuestButton>
            <span className="qx-sp" />
            <QuestButton
              data-quest="furigana"
              onClick={() => setSettings({ furigana: !furiganaOn })}
              aria-pressed={furiganaOn}
              className={furiganaOn ? "qx-on" : ""}
            >
              {t("library.quest.furigana")} {furiganaOn ? "ON" : "OFF"}
            </QuestButton>
          </div>
          <div className="qx-row qx-meters">
            <span className="qx-meter qx-coin">
              <img className="qx-px" src={questIcon("coin")} alt="" />
              <span className="qx-lbl">
                <Ui k="library.quest.budget" />
              </span>
              <b data-quest="budget">{state.budget}</b>
              <Ui k="library.quest.man" />
              {shown && shown.money > 0 ? (
                <Float
                  key={`m${shown.key}`}
                  kind="money"
                  text={t("library.quest.minusMan", { n: shown.money })}
                />
              ) : null}
            </span>
            <span className={`qx-meter qx-bug ${shown && shown.bugs > 0 ? "qx-bump" : ""}`}>
              <img className="qx-px" src={questIcon("bug")} alt="" />
              <span className="qx-lbl">{t("library.quest.bugs")}</span>
              <b data-quest="bugs">{state.hiddenRisk}</b>
              {shown && shown.bugs > 0 ? (
                <Float key={`b${shown.key}`} kind="bugs" text={`+${shown.bugs}`} />
              ) : null}
            </span>
            <span className="qx-meter qx-star">
              <img className="qx-px" src={questIcon("star")} alt="" />
              <span className="qx-lbl">EXP</span>
              <b data-quest="exp">{state.teamExp}</b>
            </span>
          </div>
        </QuestWindow>

        {party}

        {/* ── 場面（背景・相手・仲間） ── */}
        <QuestWindow className="qx-scene">
          <img className="qx-bg qx-px" src={chapterBackground(chapter)} alt="" />
          <div className="qx-shade" />
          <div className="qx-hud">
            <span className="qx-ch">
              <em>
                <Ui k="library.quest.chapter" vars={{ n: chapter }} />
              </em>
              {ruby(phase.chapter)}
            </span>
            <div className="qx-blocks" aria-hidden>
              {Array.from({ length: 10 }, (_, k) => (
                <i
                  key={k}
                  className={k + 1 < chapter ? "qx-done" : k + 1 === chapter ? "qx-now" : ""}
                />
              ))}
              <span data-quest="phase-no">
                <Ui k="library.quest.phase" /> {phase.id}/{quest.phases.length}
              </span>
            </div>
          </div>
          <div
            key={`e${fx?.key ?? 0}`}
            data-quest="enemy"
            className={`qx-enemy ${fx?.enemyHit ? "qx-hit" : ""}`}
          >
            <img className="qx-px" src={enemySprite(phase.id)} alt="" />
            {shown?.enemyText ? <Float kind="exp" text={shown.enemyText} top="10%" /> : null}
          </div>
          <div className="qx-plate">{ruby(phase.enemy.name)}</div>
          <div className="qx-troop">
            {state.players.map((player, index) => {
              const at = TROOP_AT[index] ?? [0, 0];
              const hurt = shown?.hurt.get(index);
              return (
                <div
                  key={`${player.id}-${fx?.key ?? 0}`}
                  className={[
                    "qx-mem",
                    showTurn && index === state.turn ? "qx-turn" : "",
                    isAlive(player) ? "" : "qx-down",
                    fx?.actor === index ? "qx-act" : "",
                    fx?.hurt.has(index) ? "qx-hurt" : "",
                  ].join(" ")}
                  style={{ left: `${at[0]}%`, top: `${at[1]}%` }}
                >
                  <img className="qx-px" src={playerSprite(player)} alt="" />
                  {hurt ? <Float kind="dmg" text={`-${hurt}`} top="0" /> : null}
                </div>
              );
            })}
          </div>
          <div className="qx-fx">
            {shown?.flash ? (
              <div
                key={`f${shown.key}`}
                className={`qx-flash qx-go ${shown.flash === "red" ? "qx-red" : ""}`}
              />
            ) : null}
            {shown?.flash === "white" ? <Sparks key={`s${shown.key}`} /> : null}
            {shown?.banner ? (
              <div key={`l${shown.key}`} className="qx-banner">
                <Ui k="library.quest.levelUp" vars={{ name: shown.banner }} />
              </div>
            ) : null}
          </div>
          {step === "card" ? (
            <button type="button" className="qx-card" onClick={openCard}>
              <span className="qx-no">
                <Ui k="library.quest.chapter" vars={{ n: chapter }} />
              </span>
              <span className="qx-nm">{ruby(phase.chapter)}</span>
              <span className="qx-ds qx-t">{ruby(phase.desc)}</span>
              <span className="qx-go">▼ {t("library.quest.tapStart")}</span>
            </button>
          ) : null}
        </QuestWindow>

        {/* ── メッセージログ ── */}
        <QuestWindow className="qx-log">
          <div ref={logBox} data-quest="log" aria-live="polite" className="h-full overflow-y-auto">
            <QuestLogBox quest={quest} lines={log} />
          </div>
        </QuestWindow>

        {/* ── COMMAND ── */}
        <QuestWindow
          title={
            step === "risk" || step === "result" || step === "revive"
              ? "RESULT"
              : step === "choose"
                ? "COMMAND"
                : "STORY"
          }
          className="qx-cmd"
        >
          {step === "card" ? (
            <button type="button" data-quest="next" className="qx-talk" onClick={openCard}>
              <SpriteFace
                src={enemySprite(phase.id)}
                focus={enemyFocus(phase.enemy.art)}
                className="qx-portrait"
              />
              <span>
                <span className="qx-who">
                  <Ui k="library.quest.chapter" vars={{ n: chapter }} />
                </span>
                <span className="qx-say qx-t">
                  {ruby(t("library.quest.chapterStarts", { chapter: phase.chapter }))}
                </span>
              </span>
              <span className="qx-more">
                {t("library.quest.tapStart")} <i>▼</i>
              </span>
            </button>
          ) : step === "talk" ? (
            <>
              <Dialogue
                key={`${state.phaseIndex}-${here.line}`}
                quest={quest}
                state={state}
                phase={phase}
                line={here.line}
                onNext={() => setTalk({ ...here, line: here.line + 1 })}
              />
              <GlossChips className="px-3 pb-1" texts={[phase.dialogue[here.line]?.text]} />
            </>
          ) : step === "risk" && event?.kind === "risk" ? (
            <RiskBody event={event} onNext={() => dispatch({ type: "advance" })} />
          ) : step === "revive" && event?.kind === "revive" ? (
            <ReviveBody event={event} onNext={() => dispatch({ type: "advance" })} />
          ) : step === "result" && event?.kind === "turn" ? (
            <ResultBody
              phase={phase}
              optionIndex={event.optionIndex}
              ruby={ruby}
              onNext={() => dispatch({ type: "advance" })}
            />
          ) : (
            <ChooseBody state={state} phase={phase} ruby={ruby} dispatch={dispatch} />
          )}
        </QuestWindow>
      </div>

      {modal ? (
        <QuestModal
          title={modal === "story" ? "STORY" : modal === "history" ? "HISTORY" : "PROCESS CHART"}
          onClose={() => setModal(null)}
        >
          {modal === "story" ? (
            <StoryBody quest={quest} state={state} ruby={ruby} />
          ) : modal === "history" ? (
            log.length === 0 ? (
              <p className="qx-t">
                <Ui k="library.quest.none" />
              </p>
            ) : (
              <QuestLogBox quest={quest} lines={log} />
            )
          ) : (
            <ProcessChart quest={quest} state={state} ruby={ruby} />
          )}
        </QuestModal>
      ) : null}

      {state.reflection ? (
        <ReflectionModal quest={quest} state={state} ruby={ruby} dispatch={dispatch} />
      ) : null}
    </div>
  );
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
}

/* ------------------------------------------------------------------ *
 * 小さな 部品
 * ------------------------------------------------------------------ */

function Float({
  kind,
  text,
  top = "-6px",
}: {
  kind: "exp" | "dmg" | "bugs" | "money";
  text: string;
  top?: string;
}) {
  return (
    <span aria-hidden className={`qx-float qx-${kind}`} style={{ left: "50%", top }}>
      <RubyText text={text} />
    </span>
  );
}

/** いちばん いい 手の ときの 星。場所は 毎回 同じで よい（動きで 気づかせる）。 */
function Sparks() {
  const at: readonly (readonly [number, number])[] = [
    [18, 30],
    [30, 18],
    [40, 44],
    [22, 58],
    [34, 66],
    [12, 46],
  ];
  return (
    <>
      {at.map(([left, top], index) => (
        <i
          key={index}
          className="qx-spark"
          style={{ left: `${left}%`, top: `${top}%`, animationDelay: `${index * 60}ms` }}
        />
      ))}
    </>
  );
}

/** 仲間 1人の 札（名前・体力の ゲージ・Lv・HP）。 */
function PartyCard({ player, turn, hurt }: { player: QuestPlayer; turn: boolean; hurt?: number }) {
  const ratio = player.maxHp > 0 ? player.hp / player.maxHp : 0;
  const tone = ratio < 0.3 ? "qx-low" : ratio < 0.6 ? "qx-mid" : "";
  return (
    <div
      data-quest="party-card"
      className={`qx-pcard ${turn ? "qx-turn" : ""} ${isAlive(player) ? "" : "qx-down"}`}
    >
      <div className="qx-top">
        <SpriteFace src={playerSprite(player)} />
        <span className="qx-nm">{player.name}</span>
      </div>
      <div className="qx-hpbar">
        <i className={tone} style={{ width: `${Math.round(ratio * 100)}%` }} />
      </div>
      <div className="qx-nums">
        <span>Lv{player.level}</span>
        <span className="qx-hp" data-quest="hp">
          HP {player.hp}
        </span>
      </div>
      {hurt ? <Float kind="dmg" text={`-${hurt}`} top="0" /> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * COMMAND ウィンドウの 中身
 * ------------------------------------------------------------------ */

/**
 * 場面の 頭の 会話（1行ずつ・文字送り・hero は メンバーに 順番で 回る）。
 * 押すと その 行を 全部 出し、もう 一度 押すと 次の 行へ。
 * ふりがなの ついた 語は ひとかたまりで 出す（読みが 途中で 切れない）。<ruby> は RubyParts が 組み立てる。
 */
function Dialogue({
  quest,
  state,
  phase,
  line,
  onNext,
}: {
  quest: Quest;
  state: QuestState;
  phase: QuestPhase;
  line: number;
  onNext: () => void;
}) {
  const current = phase.dialogue[line];
  const segments = useRubySegments(current?.text ?? "", quest.furigana);
  const tokens = useMemo(
    () =>
      segments.flatMap((seg) =>
        seg.reading ? [seg] : [...seg.text].map((char) => ({ text: char })),
      ),
    [segments],
  );
  // 動きを 減らす 設定の 人には、はじめから 全部 出す
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? Number.MAX_SAFE_INTEGER : 0));
  const done = shown >= tokens.length;

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const timer = setInterval(() => {
      setShown((n) => {
        if (n + 1 >= tokens.length) clearInterval(timer);
        return n + 1;
      });
    }, 38);
    return () => clearInterval(timer);
  }, [tokens.length]);

  if (!current) return null;

  const heroOrdinal = phase.dialogue
    .slice(0, line)
    .filter((item) => item.speaker === "hero").length;
  const hero =
    current.speaker === "hero"
      ? state.players[heroSpeakerIndex(state.phaseIndex, heroOrdinal, state.players.length)]
      : undefined;
  const speaker: QuestSpeaker | null =
    current.speaker === "hero" || current.speaker === "system" ? null : current.speaker;

  return (
    <button
      type="button"
      data-quest="next"
      className="qx-talk"
      onClick={() => (done ? onNext() : setShown(tokens.length))}
    >
      {current.speaker === "hero" ? (
        hero ? (
          <SpriteFace src={playerSprite(hero)} className="qx-portrait" />
        ) : (
          <span />
        )
      ) : speaker ? (
        <SpriteFace
          src={speakerSprite(speaker, phase)}
          focus={speakerFocus(speaker)}
          className="qx-portrait"
        />
      ) : (
        <span />
      )}
      <span>
        {current.speaker === "hero" ? (
          <span className="qx-who">{hero?.name ?? t("library.quest.you")}</span>
        ) : speaker ? (
          <span className="qx-who">
            <RubyText text={t(SPEAKER_NAME[speaker])} />
          </span>
        ) : null}
        <span className={`qx-say qx-t ${current.speaker === "system" ? "qx-system" : ""}`}>
          <RubyParts parts={tokens.slice(0, shown)} />
        </span>
      </span>
      <span className="qx-more" style={{ visibility: done ? "visible" : "hidden" }}>
        <Ui k="library.quest.talkNext" /> <i>▼</i>
      </span>
    </button>
  );
}

/**
 * 4択。場面ごとに シャッフルして 出す（原典どおり。`optionOrder`）。
 * 押した 札は 消えるが、位置は ずらさない。`data-option-type` は e2e が 札の 質で 押し分ける ための 印。
 */
function ChooseBody({
  state,
  phase,
  ruby,
  dispatch,
}: {
  state: QuestState;
  phase: QuestPhase;
  ruby: (text: string) => React.ReactNode;
  dispatch: (action: QuestAction) => void;
}) {
  const player = currentPlayer(state);
  const order = optionOrder(state.seed, phase);
  return (
    <div className="grid">
      <div className="qx-ask">
        {player ? <SpriteFace src={playerSprite(player)} /> : null}
        <span className="min-w-0">
          <span className="qx-who">
            <Ui k="library.quest.turnOf" vars={{ name: player?.name ?? "" }} />
          </span>
          <span className="qx-q qx-t">{ruby(phase.question)}</span>
        </span>
      </div>
      <ul className="qx-opts">
        {order.map((index) => {
          const option = phase.options[index];
          if (!option) return null;
          if (state.chosen.includes(index)) {
            // 押した 札の 場所は 空けて おく（高さを 保つ ために 字は 見えない ように 置く）
            return (
              <li key={index} aria-hidden className="invisible">
                <span className="qx-opt">
                  <span />
                  <span className="qx-t min-w-0">{ruby(option.text)}</span>
                </span>
              </li>
            );
          }
          return (
            <li key={index}>
              <button
                type="button"
                data-quest="option"
                data-option-type={option.type}
                className="qx-opt"
                onClick={() => dispatch({ type: "choose", optionIndex: index })}
              >
                <span aria-hidden className="qx-cur">
                  ▶
                </span>
                <span className="qx-t min-w-0">{ruby(option.text)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <GlossChips
        className="px-3 py-1"
        texts={order.map((i) => phase.options[i]?.text)}
        ask={phase.question}
      />
    </div>
  );
}

/** えらんだ あとの 解説（当たっても 外しても 必ず 読ませる）。 */
function ResultBody({
  phase,
  optionIndex,
  ruby,
  onNext,
}: {
  phase: QuestPhase;
  optionIndex: number;
  ruby: (text: string) => React.ReactNode;
  onNext: () => void;
}) {
  const option = phase.options[optionIndex];
  if (!option) return null;
  return (
    <div className="qx-res" data-quest="explain" data-option-type={option.type}>
      <p className={`qx-rt qx-t ${LOG_TONE[option.type]}`}>{ruby(option.resultText)}</p>
      <p className="qx-ex qx-t">{ruby(option.explanation)}</p>
      <QuestButton tone="primary" data-quest="next" onClick={onNext}>
        <Ui k="library.quest.nextMove" /> ▶
      </QuestButton>
    </div>
  );
}

/** たまって いた バグが 出る（場面5の 入口・原典どおり）。 */
function RiskBody({
  event,
  onNext,
}: {
  event: Extract<QuestEvent, { kind: "risk" }>;
  onNext: () => void;
}) {
  return (
    <div data-quest="risk" className="qx-res">
      <p className="qx-rt qx-t qx-tone-miss">
        <Ui k="library.quest.risk.boom" />
      </p>
      {event.damage === 0 ? (
        <p className="qx-ex qx-t qx-tone-critical">
          <Ui k="library.quest.risk.none" />
        </p>
      ) : (
        <>
          <ul className="qx-chips">
            <li>
              <img className="qx-px" src={questIcon("bug")} alt="" />
              {event.risk}
            </li>
            <li>
              <img className="qx-px" src={questIcon("heart")} alt="" />-{event.damage}
            </li>
            <li>
              <img className="qx-px" src={questIcon("coin")} alt="" />
              <Ui k="library.quest.minusMan" vars={{ n: event.cost }} />
            </li>
          </ul>
          {event.survived ? (
            <p className="qx-ex qx-t">
              <Ui k="library.quest.risk.survived" />
            </p>
          ) : null}
        </>
      )}
      <QuestButton tone="primary" data-quest="next" onClick={onNext}>
        <Ui k="library.quest.next" /> ▶
      </QuestButton>
    </div>
  );
}

/** 反省クイズを 終えて 再開した ときの しらせ（文は ログと 同じ）。 */
function ReviveBody({
  event,
  onNext,
}: {
  event: Extract<QuestEvent, { kind: "revive" }>;
  onNext: () => void;
}) {
  return (
    <div data-quest="revive" className="qx-res">
      {event.revived ? (
        <p className="qx-rt qx-t qx-tone-critical">
          <Ui k="library.quest.revive.revived" />
        </p>
      ) : null}
      {event.relief > 0 ? (
        <p className="qx-rt qx-t qx-tone-hit">
          <Ui k="library.quest.revive.relief" vars={{ n: event.relief }} />
        </p>
      ) : null}
      <p className="qx-ex qx-t">
        <Ui k="library.quest.revive.restart" />
      </p>
      <QuestButton tone="primary" data-quest="next" onClick={onNext}>
        <Ui k="library.quest.next" /> ▶
      </QuestButton>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * STORY（登場人物の 紹介つき・原典 renderStoryModal）
 * ------------------------------------------------------------------ */

const CHARACTERS: readonly { speaker: QuestSpeaker; name: UiKey; text: UiKey }[] = [
  {
    speaker: "yamada",
    name: "library.quest.storyYamadaName",
    text: "library.quest.storyYamada",
  },
  { speaker: "god", name: "library.quest.storyGodName", text: "library.quest.storyGod" },
  {
    speaker: "engineer",
    name: "library.quest.storyEngineerName",
    text: "library.quest.storyEngineer",
  },
];

function StoryBody({
  quest,
  state,
  ruby,
}: {
  quest: Quest;
  state: QuestState;
  ruby: (text: string) => React.ReactNode;
}) {
  return (
    <div className="grid gap-3">
      <p className="qx-t">{ruby(quest.description)}</p>
      <p className="qx-t qx-tone-critical">{ruby(quest.focus)}</p>

      <div className="grid gap-2 border border-[#262d47] p-2">
        <p className="m-0 text-[#ffd84a]">
          <Ui k="library.quest.storyPlayers" />
        </p>
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
          {state.players.map((player) => (
            <li key={player.id} className="flex items-center gap-1">
              <SpriteFace src={playerSprite(player)} size={28} />
              <span className="text-xs">{player.name}</span>
            </li>
          ))}
        </ul>
        <p className="qx-t m-0 text-xs leading-relaxed">
          <Ui k="library.quest.storyLeader" />
        </p>
      </div>

      {CHARACTERS.map((character) => (
        <div
          key={character.speaker}
          className="grid grid-cols-[56px_minmax(0,1fr)] items-start gap-2 border border-[#262d47] p-2"
        >
          <img className="qx-px h-14 w-14" src={plainSpeakerSprite(character.speaker)} alt="" />
          <div className="min-w-0">
            <p className="m-0 text-[#ffd84a]">
              <Ui k={character.name} />
            </p>
            <p className="qx-t m-0 text-xs leading-relaxed">
              <Ui k={character.text} />
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * 反省クイズ（倒れた あとの「やり直す」・原典 renderReflectionModal）
 * ------------------------------------------------------------------ */

/** 直前の 札の 結果の ひとこと（原典の ログの 文）。 */
const REFLECT_SAY: Record<"one" | "all" | "requeue" | "wrong", { key: UiKey; tone: string }> = {
  one: { key: "library.quest.reflect.one", tone: "qx-tone-hit" },
  all: { key: "library.quest.reflect.all", tone: "qx-tone-hit" },
  requeue: { key: "library.quest.reflect.requeue", tone: "qx-tone-hit" },
  wrong: { key: "library.quest.reflect.wrong", tone: "qx-tone-miss" },
};

/**
 * 反省クイズ。その回に 外した 問題を 1問ずつ 出し、いい手を 全部 選べたら 次へ。
 * 札には 解説も 添える（ここは 試験では なく、外した 理由を 読み直す 場）。
 * 全部 終えたら「プロジェクト再開」で 倒れた 人が 全回復し、その 場面の 最初から。
 */
function ReflectionModal({
  quest,
  state,
  ruby,
  dispatch,
}: {
  quest: Quest;
  state: QuestState;
  ruby: (text: string) => React.ReactNode;
  dispatch: (action: QuestAction) => void;
}) {
  const reflection = state.reflection;
  if (!reflection) return null;
  const phase = reflectionPhase(quest, state);
  const say = reflection.last ? REFLECT_SAY[reflection.last] : null;

  return (
    <div data-quest="reflection" className="qx-modal">
      <QuestWindow>
        {phase ? (
          <>
            <h3>
              <span className="text-[#ff6464]">
                <Ui k="library.quest.reflect.title" /> {reflection.index + 1} /{" "}
                {reflection.queue.length}
              </span>
            </h3>
            <div className="qx-body grid gap-2">
              {say ? (
                <p className={`qx-t m-0 ${say.tone}`}>
                  <Ui k={say.key} />
                </p>
              ) : null}
              <p className="m-0 text-xs text-[#ffd84a]">{ruby(phase.name)}</p>
              <p className="qx-t m-0 border border-[#39436a] bg-[#070a18] p-2">
                Q: {ruby(phase.question)}
              </p>
              <p className="qx-t m-0 text-xs text-[#cfd5e6]">
                <Ui k="library.quest.reflect.ask" />
              </p>
              <ul className="m-0 grid list-none gap-2 p-0">
                {optionOrder(state.seed, phase, reflection.index + 1).map((index) => {
                  const option = phase.options[index];
                  if (!option) return null;
                  const picked = reflection.picked.includes(index);
                  const tone = !picked
                    ? "border-[#39436a]"
                    : isGoodOption(option)
                      ? "border-[#74e886] bg-[#13351c]"
                      : "border-[#ff6464] bg-[#3a1414]";
                  return (
                    <li key={index}>
                      <button
                        type="button"
                        data-quest="reflect"
                        data-option-type={option.type}
                        disabled={picked}
                        onClick={() => dispatch({ type: "reflect", optionIndex: index })}
                        className={`qx-t w-full cursor-pointer border-2 bg-transparent p-2 text-left disabled:cursor-default ${tone}`}
                      >
                        <span className="block">{ruby(option.text)}</span>
                        <span className="block text-xs font-normal text-[#8d96b4]">
                          {ruby(option.explanation)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </>
        ) : (
          <>
            <h3>
              <span className="text-[#ffd84a]">
                <Ui k="library.quest.reflect.done" />
              </span>
            </h3>
            <div className="qx-body grid gap-2">
              {say ? (
                <p className={`qx-t m-0 ${say.tone}`}>
                  <Ui k={say.key} />
                </p>
              ) : null}
              <p className="qx-t m-0">
                <Ui k="library.quest.reflect.allDone" />
              </p>
            </div>
            <QuestButton
              tone="primary"
              data-quest="resume"
              onClick={() => dispatch({ type: "resume" })}
            >
              <Ui k="library.quest.reflect.resume" />
            </QuestButton>
          </>
        )}
      </QuestWindow>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * しらべる 画面（原典の 3つの モーダル）
 * ------------------------------------------------------------------ */

function QuestModal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div data-quest="modal" className="qx-modal">
      <QuestWindow>
        <h3>
          <span>{title}</span>
          <button
            type="button"
            aria-label={t("library.quest.closeAria")}
            onClick={onClose}
            className="qx-x"
          >
            ×
          </button>
        </h3>
        <div className="qx-body">{children}</div>
        <QuestButton onClick={onClose} className="w-full">
          <Ui k="library.quest.close" />
        </QuestButton>
      </QuestWindow>
    </div>
  );
}

/**
 * 工程の 図 — 10段の 滝。いまの 段に 1人目の ネクマックスが 立ち、終わった 段には ✓ が 付く。
 * 章の 名前は データから 集める。
 */
function ProcessChart({
  quest,
  state,
  ruby,
}: {
  quest: Quest;
  state: QuestState;
  ruby: (text: string) => React.ReactNode;
}) {
  const chapters: { num: number; name: string }[] = [];
  for (const phase of quest.phases) {
    const num = chapterOf(phase);
    if (num > 0 && !chapters.some((item) => item.num === num)) {
      chapters.push({ num, name: phase.chapter });
    }
  }
  chapters.sort((a, b) => a.num - b.num);

  const now = quest.phases[state.phaseIndex];
  const nowNum = now ? chapterOf(now) : 1;
  const lead = state.players[0];

  return (
    <div className="qx-falls">
      <img className="qx-px" src={WATERFALL_MAP} alt="" />
      <ol>
        {chapters.map((chapter) => {
          const past = chapter.num < nowNum;
          const current = chapter.num === nowNum;
          return (
            <li key={chapter.num} className={past ? "qx-done" : current ? "qx-now" : ""}>
              <span className="qx-n">{past ? "✓" : chapter.num}</span>
              <span className="qx-l qx-t">
                {ruby(chapter.name)}
                {current && lead ? (
                  <img className="qx-me qx-px" src={playerSprite(lead)} alt="" />
                ) : null}
              </span>
            </li>
          );
        })}
      </ol>
      <p className="qx-note qx-t">
        <Ui k="library.quest.processNote" />
      </p>
    </div>
  );
}
