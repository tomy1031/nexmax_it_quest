import { invalidate } from "@react-three/fiber";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { playSfx } from "@/lib/audio";
import { logAnswer } from "@/lib/answers";
import { outfitEvent, plazaLook } from "@/lib/outfit";
import { faceShapeOf, useGame, useSettings } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { questEvents } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import { changeClothes, wornNow } from "@/stages/wear";
import { bagStyleOf, shoeTypeOf } from "@/three/avatar-parts";
import { buildRandomAvatar, pickCoord, type AvatarPreset } from "@/three/avatar-presets";
import { PARTS, type PartKind, type PartsFor } from "@/three/avatar/catalog";
import type { ChibiMotion } from "@/three/Chibi";
import type { Expression } from "@/three/chibi";
import type { AvatarLook as AvatarConfig } from "@/three/face-parts";
import { DRESS_SHOES, FRONT_BAGS, SUITS_LOUD, pickWho, type Owned } from "@/ui/avatar/choose";
import {
  IconBody,
  IconDice,
  IconFace,
  IconPicture,
  IconPose,
  IconRedo,
  IconTurn,
  IconUndo,
  PartPic,
} from "@/ui/avatar/icons";
import { BACKDROPS, newSpin, type BackdropId, type Show } from "@/ui/avatar/mirror";
import { MirrorStage } from "@/ui/avatar/MirrorStage";
import { KindTabs } from "@/ui/avatar/parts";
import { PresetPicker } from "@/ui/avatar/PresetPicker";
import { DYE } from "@/ui/avatar/pictures";
import { isFull, type ViewId } from "@/ui/avatar/stage-view";
import { homeOf, tabOf, tabsOf, type Category } from "@/ui/avatar/tabs";
import { TabPic, Wardrobe, type SetLook } from "@/ui/avatar/Wardrobe";
import { WHO, WhoPicker } from "@/ui/avatar/WhoPicker";
import { dressIn, useStable } from "@/ui/avatar/wardrobe";
import { EmojiPic } from "@/ui/EmojiPic";
import { IconClose } from "@/ui/icons";
import { LoadingMeter } from "@/ui/LoadingMeter";
import { RubyText } from "@/ui/RubyText";
import "@/ui/avatar/avatar.css";

/**
 * キャラクターメイキング（アバターづくり）。
 * 会社の 更衣室の 大きい 鏡の 前に 立って 着がえる。左が 鏡の 前の 自分（src/ui/avatar/MirrorStage）、
 * 右が 服だなの カード。選ぶと その場で 着がえて、くるっと 回って 見せる。
 *
 * mode="today": 入社式の 日の 着がえ（朝の 家と、会場の 鏡）。服は どれでも 選べる（tomy さん 2026-12-11「どんな服でも選べるようにする。
 * みんなが何を選ぶか（変な服も）を見るのも楽しい」）。案内の「スーツで 来て ください。」を 上に 出すだけで、止めない。
 * 選んだ 時点では 判定しない。会場で ヘンディさんが ツッコミ、スーツに 着がえて もらう（tomy さん 2026-12-15。
 * docs/design/12_1日目の流れ.md §1-1-2）。おまかせは 服だけを 変える（男女で コーデが ちがう）。
 */

const POSES: { id: ChibiMotion; label: UiKey; expr?: Expression }[] = [
  { id: "idle", label: "avatar.pose.idle" },
  { id: "wave", label: "avatar.pose.wave", expr: "happy" },
  { id: "cheer", label: "avatar.pose.cheer", expr: "happy" },
  { id: "walk", label: "avatar.pose.walk" },
  { id: "bow", label: "avatar.pose.bow" },
  { id: "twirl", label: "avatar.pose.twirl", expr: "happy" },
];

const CATEGORIES: { id: Category; label: UiKey }[] = [
  { id: "presets", label: "avatar.cat.presets" },
  { id: "face", label: "avatar.cat.face" },
  { id: "hair", label: "avatar.cat.hair" },
  { id: "outfit", label: "avatar.cat.outfit" },
  { id: "items", label: "avatar.cat.items" },
];

/** 後ろ（せなかの かばんは 後ろから 見せる）。 */
const BACK_VIEW = Math.PI;

/** 顔を 変えた ときは、選んだ 顔を そのまま 見せる（笑って かくさない）。 */
const FACE_KEYS: readonly (keyof AvatarConfig)[] = [
  "faceShape",
  "eyes",
  "eyeColor",
  "eyebrow",
  "nose",
  "mouth",
  "cheek",
  "faceMark",
  "beard",
];

/** 決定の ときの 1言。 */
const FIT_LINES: readonly UiKey[] = ["avatar.fit.a", "avatar.fit.b", "avatar.fit.c"];
const fitLine = () => FIT_LINES[Math.floor(Math.random() * FIT_LINES.length)]!;

/** カードで 選べる 項目の 名前（書いて いない 項目は「まだ 選んで いない」として もどす）。 */
const UNSET: Partial<AvatarConfig> = Object.fromEntries(
  [
    ...(Object.keys(PARTS) as PartKind[]),
    "eyeMotif",
    "eyeColor",
    "outfitBy",
    "bottom",
    "coat2",
    "hair2",
    "socksColor",
    "hatColor",
    "neckColor",
    "bagColor",
    "glassesColor",
    "pajama",
  ].map((k) => [k, undefined]),
);
/** もどす・やりなおす の 1つ分: その 時の 見た目と、色の 持ち主。 */
interface Moment {
  look: AvatarConfig;
  own: Owned;
}

/** その 種類で、いまの 服に そえる 注意（止めない。ほかの 種類に 移ったら 消える）。 */
function warnOf(id: ViewId, look: AvatarConfig): UiKey | null {
  if (look.outfit !== "suit") return null;
  if (id === "shoes" && !DRESS_SHOES.includes(shoeTypeOf(look))) return "avatar.shoeSuit";
  return id === "suitStyle" && SUITS_LOUD.includes(look.suit) ? "avatar.loudSuit" : null;
}

const wearsBackpack = (look: AvatarConfig) => !FRONT_BAGS.includes(bagStyleOf(look));

const reducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

export function AvatarEditor({
  mode,
  onDone,
  underToolbar = false,
}: {
  mode: "today" | "free";
  onDone: () => void;
  /** ステージの 中で 出す とき。右上の ボタンの 下の 帯（Panels が あける --hud-bar）に 入る 高さに する。 */
  underToolbar?: boolean;
}) {
  const low = useSettings((s) => s.quality === "low");
  const [reduced] = useState(reducedMotion);
  const still = low || reduced;
  const avatar: AvatarConfig = useGame((s) => s.avatar);
  const nickname = useGame((s) => s.profile.nickname);
  const setAvatar = useGame((s) => s.setAvatar);
  // はじめに 男性・女性・どちらもを 選ぶ（tomy さん 2026-12-31）。台本の 着がえ（入社式の 朝・会場の 鏡）では 聞かない
  const who = useSettings((s) => s.avatarParts);
  const setSettings = useSettings((s) => s.setSettings);
  const [asking, setAsking] = useState(
    () => mode === "free" && !who && !usePlay.getState().waitingFor?.startsWith("outfit:"),
  );

  // 広場では、まだ 服を 選んで いない 人は ふだんの 服で 立って いる（src/lib/outfit.ts）。着がえの 画面も 同じ 服から 始める
  const inStage = window.location.pathname.includes("/stage/");
  useEffect(() => {
    const saved = useGame.getState().avatar;
    if (mode === "free" && !inStage && plazaLook(saved) !== saved)
      setAvatar({ outfit: plazaLook(saved).outfit });
  }, [mode, inStage, setAvatar]);

  // どちらの 開き方でも「おすすめ」から（tomy さん 2026-12-22 の 画面共有レビュー）
  const [ready, setReady] = useState(false);
  const [cat, setCat] = useState<Category>("presets");
  const [sub, setSub] = useState<ViewId>("presets");
  const [backdrop, setBackdrop] = useState<BackdropId>("rainbow");
  const [pose, setPose] = useState<ChibiMotion>("idle");
  const [viewMode, setViewMode] = useState<"auto" | "face" | "full">("auto");
  const [facing, setFacing] = useState({ angle: 0 });
  const [tray, setTray] = useState<"pose" | "mirror" | null>(null);
  const [dragged, setDragged] = useState(false);
  const [show, setShow] = useState<{ tick: number; kind: Show }>({ tick: 0, kind: "hop" });
  const [smileFlash, setSmileFlash] = useState(false);
  const [past, setPast] = useState<Moment[]>([]);
  const [next, setNext] = useState<Moment[]>([]);
  /** 学生が 自分で 選んだ 色と、おすすめが 付けた 色（部品を かえた ときに、色を 残すかを 決める）。 */
  const [own, setOwn] = useState<Owned>(() => ({
    mine: new Set(),
    given: {},
    home: homeOf(avatar),
    self: { skin: avatar.skin, hair: avatar.hair },
  }));
  /** おまかせの とちゅうで ちらっと 見せる 服（保存しない）。 */
  const [flick, setFlick] = useState<Partial<AvatarConfig> | null>(null);
  /** 決定の あとの 1言。 */
  const [bye, setBye] = useState<UiKey | null>(null);
  // おすすめとおまかせで、気に入った顔や髪を残したまま服を試せる。
  const [clothesOnly, setClothesOnly] = useState(false);

  const root = useRef<HTMLDivElement>(null);
  const spin = useRef(newSpin());
  /** 色や 身長を つづけて 動かす 間は、もどす 所を 1つに まとめる。 */
  const quietKey = useRef("");
  const timers = useRef<Record<string, number>>({});
  const later = (name: string, ms: number, fn: () => void) => {
    window.clearTimeout(timers.current[name]);
    timers.current[name] = window.setTimeout(fn, ms);
  };
  useEffect(() => {
    const all = timers.current;
    return () => Object.values(all).forEach((id) => window.clearTimeout(id));
  }, []);

  const joy = (kind: Show, withSmile = true) => {
    setShow((s) => ({ tick: s.tick + 1, kind }));
    setSmileFlash(withSmile);
    later("smile", 1100, () => setSmileFlash(false));
  };

  // まだ 選んで いない 項目も 書いて おく（部分更新でも、選ぶ 前に 元どおり もどせる）
  const now = (): Moment => ({
    look: { ...UNSET, ...avatar, faceShape: faceShapeOf(avatar.faceShape) },
    own,
  });
  const rememberLook = () => {
    const m = now();
    setPast((h) => [...h.slice(-19), m]);
    setNext([]);
  };

  /** 服を 選んだら、台本の 服（wear）を やめて 選んだ 服で 歩く。式の ための 着がえは「自分の ふだんの 服」に しない。 */
  const wearOwn = (patch: Partial<AvatarConfig>): Partial<AvatarConfig> => {
    if (!("outfit" in patch) && !("casualStyle" in patch)) return patch;
    changeClothes();
    if (!("outfit" in patch)) return patch;
    const forCeremony =
      mode === "today" || usePlay.getState().waitingFor?.startsWith("outfit:") === true;
    return { ...patch, outfitBy: forCeremony ? undefined : "self" };
  };

  const tab = tabOf(sub);
  const set: SetLook = (patch, opts = {}) => {
    const keys = Object.keys(patch).join();
    const same = opts.quiet === true && quietKey.current === keys;
    if (!same) {
      playSfx("click");
      rememberLook();
    }
    quietKey.current = opts.quiet ? keys : "";
    setFlick(null);
    setAvatar(wearOwn(patch));
    const { mine } = opts;
    const { skin, hair } = patch;
    if (mine || skin || hair)
      setOwn({
        ...own,
        mine: mine ? new Set([...own.mine, mine]) : own.mine,
        self: { ...own.self, ...(skin && { skin }), ...(hair && { hair }) },
      });
    if (opts.back !== undefined && opts.back !== (facing.angle !== 0))
      setFacing({ angle: opts.back ? BACK_VIEW : 0 });
    if (!opts.quiet)
      joy(opts.show ?? (mine ? "hop" : tab.show) ?? "hop", !FACE_KEYS.some((k) => k in patch));
  };

  const travel = (back: boolean) => {
    const [from, to] = back ? [past, setNext] : [next, setPast];
    const goal = from.at(-1);
    if (!goal) return;
    playSfx("click");
    const m = now();
    (back ? setPast : setNext)((h) => h.slice(0, -1));
    to((h) => [...h.slice(-19), m]);
    quietKey.current = "";
    setFlick(null);
    setAvatar(goal.look);
    setOwn(goal.own);
    joy("hop", false);
  };

  const selectSub = (id: ViewId) => {
    setSub(id);
    setViewMode("auto");
    setFacing({ angle: id === "bag" && wearsBackpack(avatar) ? BACK_VIEW : 0 });
    // おじぎなどの まま 寄ると、顔が 見えない
    if (!isFull(id)) setPose("idle");
    quietKey.current = "";
  };
  const selectCategory = (id: Category) => {
    playSfx("click");
    setAsking(false);
    setCat(id);
    selectSub(tabsOf(id, avatar, who)[0]!.id);
    if (id === "face") setSmileFlash(false);
  };

  /** 男性・女性・どちらもを 選ぶ。体の 形と 髪だけ 合わせて、おすすめを 出す。 */
  const chooseWho = (id: PartsFor) => {
    const patch = pickWho(id, avatar);
    setSettings({ avatarParts: id });
    if (Object.keys(patch).length > 0) set(patch, { show: "turn" });
    else playSfx("click");
    setAsking(false);
    setCat("presets");
    selectSub("presets");
  };

  /** 着がえて 喜ぶ（回して いても、前を 向いて 全身を 見せる）。 */
  const cheer = () => {
    setFacing({ angle: 0 });
    setViewMode("full");
    joy("turn");
    if (still) return;
    setPose("cheer");
    later("pose", 1400, () => setPose((cur) => (cur === "cheer" ? "idle" : cur)));
  };

  /** おすすめ・おまかせを 着る（色の 持ち主も、その 服の 物に なる）。 */
  const putOn = (patch: Partial<AvatarConfig>) => {
    playSfx("ok");
    rememberLook();
    quietKey.current = "";
    setAvatar(wearOwn(patch));
    // 着ぐるみなどで 変わらない 色は、前の おすすめが 付けた 色の まま（自分で 選んだ 色と まちがえない）
    setOwn({ mine: new Set(), given: { ...own.given, ...patch }, home: patch, self: own.self });
  };
  const applyPreset = (p: AvatarPreset) => {
    setFlick(null);
    // 入社式の 朝の スーツと 着ぐるみは、自分の はだと 髪の 色の まま
    const keep = mode === "today" && ["suit", "kigurumi"].includes(p.patch.outfit!);
    putOn(dressIn(p.patch, { clothesOnly, self: keep ? own.self : undefined }));
    cheer();
  };

  // 朝の 着がえは 服だけ（体の 形と 髪に 合う コーデ）。アバターづくりは 全部
  const roll = (): Partial<AvatarConfig> =>
    dressIn(
      mode === "today"
        ? pickCoord(avatar.figure, avatar.hairStyle).patch
        : buildRandomAvatar("free", undefined, who),
      { clothesOnly },
    );

  const [rolls, setRolls] = useState(0);
  const random = () => {
    putOn(roll());
    setRolls((n) => n + 1);
    setTray(null);
    if (still) return cheer();
    // くるくる 変わって から 決まる（決まる 服は もう 保存して ある）
    setFlick(roll());
    setShow((s) => ({ tick: s.tick + 1, kind: "turn" }));
    later("flick", 170, () => {
      setFlick(roll());
      later("flick", 190, () => {
        setFlick(null);
        cheer();
      });
    });
  };

  const finish = (withBye = true) => {
    if (bye) return onDone();
    playSfx("ok");
    // 入社式の 日は、選んだ 服（変えなかった ときも）で 出かける
    if (mode === "today") changeClothes();
    // 入社式の 日の 服は、学生には ここで 判定を 見せない（会場で ヘンディさんが 言う。tomy さん 2026-12-15）。
    // 先生の 画面には、何を 着たかを 残す
    if (mode === "today")
      logAnswer({
        kind: "task",
        itemId: "task:outfit-today",
        label: t("avatar.todayNote"),
        answer: avatar.outfit,
        result: avatar.outfit === "suit" ? "ok" : "ng",
      });
    // 式の ための 着がえでは、服の 感想を 言わない（判定に 見える）ので すぐ 閉じる
    const ceremony =
      mode === "today" || usePlay.getState().waitingFor?.startsWith("outfit:") === true;
    // 台本が「スーツに 着がえる」を 待って いれば、この 合図で 進む（src/stages/runner.ts）
    questEvents.emit(outfitEvent(wornNow().outfit));
    if (!withBye || ceremony || still) return onDone();
    setFlick(null);
    setTray(null);
    setViewMode("full");
    setFacing({ angle: 0 });
    setPose("wave");
    joy("hop");
    window.clearTimeout(timers.current.smile);
    setBye(fitLine());
    later("bye", 1100, onDone);
  };
  // 1言の あと、どの キーでも すぐ 閉じる
  const leave = useStable(() => finish());
  useEffect(() => {
    if (!bye) return;
    window.addEventListener("keydown", leave);
    return () => window.removeEventListener("keydown", leave);
  }, [bye, leave]);

  // 着ぐるみは 髪が かくれるので、髪を 選ぶ 間だけ ふだんの 服で 見せる（保存した 服は そのまま）
  const hooded = cat === "hair" && avatar.outfit === "kigurumi";
  const look = useMemo<AvatarConfig>(
    () => ({ ...avatar, ...flick, ...(hooded && { outfit: "casual" as const }) }),
    [avatar, flick, hooded],
  );
  const view = viewMode === "auto" ? sub : viewMode;
  const full = isFull(view);
  const warn = warnOf(sub, avatar);
  const front = facing.angle === 0;

  // 自分を ドラッグで 回す（はなすと いきおいが 少し 残る）
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest("button, .av-dock, .av-tray") || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    Object.assign(spin.current, { on: true, x: e.clientX, at: e.timeStamp, speed: 0 });
    setTray(null);
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = spin.current;
    if (!s.on) return;
    const dx = (e.clientX - s.x) * 0.012;
    const dt = Math.max(8, e.timeStamp - s.at) / 1000;
    s.speed = still ? 0 : Math.max(-9, Math.min(9, s.speed * 0.5 + (dx / dt) * 0.5));
    Object.assign(s, { x: e.clientX, at: e.timeStamp, offset: s.offset + dx });
    if (dx !== 0 && !dragged) setDragged(true);
    if (still) invalidate();
  };
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const s = spin.current;
    // 止めてから はなした ときは 回さない
    if (s.on && e.timeStamp - s.at > 90) s.speed = 0;
    s.on = false;
  };

  // 後ろの 画面は 見えない ので 描かない（avatar.css の data-behind）。画面 全体に 出す ときは、
  // 開いたら ここへ・閉じたら もとの ボタンへ、キーボードの 印も うつす
  const here = useRef<HTMLElement>(null);
  useEffect(() => {
    const behind = (underToolbar ? root : here).current?.closest("main");
    const opener = document.activeElement;
    behind?.setAttribute("data-behind", underToolbar ? "canvas" : "all");
    if (!underToolbar) root.current?.focus({ preventScroll: true });
    return () => {
      behind?.removeAttribute("data-behind");
      if (!underToolbar && opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, [underToolbar]);
  const onReady = useCallback(() => setReady(true), []);

  const dockButton = (
    label: UiKey,
    icon: React.ReactNode,
    onClick: () => void,
    opts: { on?: boolean; open?: boolean } = {},
  ) => (
    <button
      type="button"
      className="av-foot"
      aria-pressed={opts.on}
      aria-expanded={opts.open}
      onClick={() => {
        playSfx("click");
        onClick();
      }}
    >
      {icon}
      <RubyText text={t(label)} />
    </button>
  );

  const editor = (
    <div
      ref={root}
      className="av-root"
      style={
        {
          top: underToolbar ? "var(--hud-bar, 0px)" : 0,
          maxHeight: "none",
          "--av-up": underToolbar ? "var(--hud-bar, 0px)" : "0px",
          zIndex: underToolbar ? undefined : 70,
          [DYE.hair]: avatar.hair,
          [DYE.suit]: avatar.suit,
          [DYE.coat]: avatar.coat,
          [DYE.pajama]: avatar.pajama ?? "#a9cdeb",
        } as CSSProperties
      }
      data-bye={bye ? "" : undefined}
      data-free={mode === "free" ? "" : undefined}
      role="dialog"
      aria-modal={!underToolbar}
      aria-label={t("avatar.title")}
      tabIndex={-1}
      onKeyDown={(e) => e.key === "Escape" && setTray(null)}
      onClick={(e) => e.stopPropagation()}
      data-testid="avatar-editor"
    >
      {/* 左: 鏡の 前の 自分 */}
      <div
        className="av-stage"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onLostPointerCapture={onUp}
        aria-label={t("avatar.mirror")}
        role="group"
      >
        <MirrorStage
          look={look}
          view={view}
          facing={facing}
          spin={spin}
          pose={pose}
          expression={
            smileFlash || bye ? "happy" : (POSES.find((p) => p.id === pose)?.expr ?? "normal")
          }
          backdrop={backdrop}
          show={show}
          still={still}
          low={low}
          ready={ready}
          onReady={onReady}
        />
        {!ready && (
          <div className="av-loading">
            <LoadingMeter />
          </div>
        )}
        <div className="av-me">
          {nickname && <b>{nickname}</b>}
          <span>{avatar.height} cm</span>
        </div>
        {who && mode === "free" && (
          <button
            type="button"
            className="av-who-chip"
            aria-expanded={asking}
            onClick={() => {
              playSfx("click");
              setAsking(!asking);
            }}
            data-testid="avatar-who"
          >
            <RubyText text={t(WHO.find((w) => w.id === who)!.label)} />
            <IconRedo />
          </button>
        )}
        {!dragged && ready && !bye && (
          <p className="av-drag">
            <RubyText text={t("avatar.dragHint")} />
          </p>
        )}
        {tray && (
          <div
            className="av-tray"
            role="group"
            aria-label={t(tray === "pose" ? "avatar.pose" : "avatar.mirrorColor")}
          >
            {tray === "pose"
              ? POSES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="av-pill"
                    aria-pressed={pose === p.id}
                    onClick={() => {
                      playSfx("click");
                      window.clearTimeout(timers.current.pose);
                      setPose(p.id);
                    }}
                  >
                    <RubyText text={t(p.label)} />
                  </button>
                ))
              : (Object.keys(BACKDROPS) as BackdropId[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    className="av-dot"
                    aria-pressed={backdrop === id}
                    style={{ background: BACKDROPS[id].dot }}
                    onClick={() => {
                      playSfx("click");
                      setBackdrop(id);
                    }}
                    title={t(BACKDROPS[id].label)}
                    aria-label={t(BACKDROPS[id].label)}
                  />
                ))}
          </div>
        )}
        <div className="av-dock">
          {dockButton(front ? "avatar.viewBack" : "avatar.viewFront", <IconTurn />, () =>
            setFacing({ angle: front ? BACK_VIEW : 0 }),
          )}
          {dockButton(
            full ? "avatar.viewFace" : "avatar.viewFull",
            full ? <IconFace /> : <IconBody />,
            () => setViewMode(full ? "face" : "full"),
          )}
          {dockButton("avatar.pose", <IconPose />, () => setTray(tray === "pose" ? null : "pose"), {
            open: tray === "pose",
          })}
          {dockButton(
            "avatar.mirrorColor",
            <IconPicture />,
            () => setTray(tray === "mirror" ? null : "mirror"),
            { open: tray === "mirror" },
          )}
        </div>
        {bye && (
          <p className="av-bye bubble" role="status">
            <RubyText text={t(bye)} />
          </p>
        )}
      </div>

      {/* 右: 服だな */}
      <section className="av-ward" aria-label={t("avatar.title")}>
        <h2 className="sr-only">
          <RubyText text={t("avatar.title")} />
        </h2>

        {/* 種類（絵の しるしの 丸い タブ）。はじめて 選ぶ 間は 出さない */}
        <nav className="av-cats" hidden={asking && !who} aria-label={t("avatar.title")}>
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={!asking && cat === c.id}
              onClick={() => selectCategory(c.id)}
              data-testid={`avatar-cat-${c.id}`}
            >
              <PartPic id={c.id} />
              <RubyText text={t(c.label)} />
            </button>
          ))}
        </nav>

        <div className="av-body">
          {asking ? (
            <WhoPicker value={who} pick={chooseWho} />
          ) : sub === "presets" ? (
            <PresetPicker
              look={avatar}
              today={mode === "today"}
              who={who}
              clothesOnly={clothesOnly}
              onClothesOnly={setClothesOnly}
              onPick={applyPreset}
            />
          ) : (
            <>
              <KindTabs
                items={tabsOf(cat, avatar, who).map((x) => ({
                  id: x.id,
                  label: x.label,
                  pic: <TabPic tab={x} look={avatar} />,
                }))}
                value={sub}
                pick={selectSub}
                label={t(CATEGORIES.find((c) => c.id === cat)!.label)}
              />
              <Wardrobe key={sub} tab={tab} look={avatar} own={own} who={who} set={set} />
            </>
          )}
        </div>

        <div className="av-notes">
          {/* 入社式の 日の 着がえ: NMChat の 案内（スーツで 来て ください）。選ぶのは 自由（スーツ以外は 会場で ツッコミ） */}
          {mode === "today" && (
            <p className="av-today" data-testid="avatar-today-note">
              <EmojiPic ch="📩" />
              <RubyText text={t("avatar.todayNote")} />
            </p>
          )}
          {warn && (
            <p className="av-warn pop" data-testid="avatar-warn">
              <RubyText text={t(warn)} />
            </p>
          )}
        </div>
        <footer className="av-end" hidden={asking && !who}>
          <div className="av-tools">
            <button
              type="button"
              className="av-round"
              onClick={() => travel(true)}
              disabled={past.length === 0}
              data-testid="avatar-undo"
            >
              <IconUndo />
              <RubyText text={t("avatar.undo")} />
            </button>
            <button
              type="button"
              className="av-round"
              onClick={() => travel(false)}
              disabled={next.length === 0}
              data-testid="avatar-redo"
            >
              <IconRedo />
              <RubyText text={t("avatar.redo")} />
            </button>
            <button
              type="button"
              className="av-round av-dice"
              onClick={random}
              data-testid="avatar-random"
            >
              <span key={rolls} className={rolls > 0 ? "av-roll" : undefined}>
                <IconDice />
              </span>
              <RubyText text={t("avatar.random")} />
            </button>
          </div>
          <button
            type="button"
            className="btn btn-primary av-done"
            onClick={() => finish()}
            data-testid="avatar-done"
          >
            <RubyText text={t("avatar.done")} />
          </button>
        </footer>
      </section>

      {/* 1言の 間は、どこを 押しても すぐ 閉じる */}
      {bye && (
        <button type="button" className="av-leave" onClick={leave} aria-label={t("hud.close")} />
      )}
      {mode === "free" && (
        <button
          type="button"
          className="close-round av-close"
          onClick={() => finish(false)}
          aria-label={t("hud.close")}
          data-testid="avatar-close"
        >
          <IconClose className="h-6 w-6" />
        </button>
      )}
    </div>
  );
  if (underToolbar) return editor;
  return (
    <>
      {/* 開いた 所の 印（後ろの 画面を さがす） */}
      <i ref={here} hidden />
      {createPortal(editor, document.body)}
    </>
  );
}
