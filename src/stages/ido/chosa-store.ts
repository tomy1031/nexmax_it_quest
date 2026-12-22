import { create } from "zustand";
import idoJson from "@content/ido.json";
import type { IdoChosaSpot, IdoData } from "@/content/schema";
import { logAnswer, logInput } from "@/lib/answers";
import { playSfx } from "@/lib/audio";
import { CHOSA_SEEN_MIN, idoBlocked, idoPassers, type IdoBlock, type IdoGround } from "@/lib/ido";
import { firstUnplaced, IDO_SPOT_MAX, useIdoPlan, withPicked, withQr } from "@/lib/ido-plan";
import { t, type UiKey } from "@/lib/t";
import { questEvents } from "@/stages/events";
import { usePlay } from "@/stages/play-store";
import {
  ROADS,
  SOLIDS,
  spotLayout,
  STAIRS,
  TREES,
  WATER,
  type XZ,
} from "@/stages/ido/castle-layout";

/**
 * 現地調査（ido-chosa）の 3D と 画面（src/ui/hud/IdoChosaHud.tsx）が 分け合う 状態（保存しない。企画シートは src/lib/ido-plan.ts）。
 * 台本が 待つ 合図（CHOSA_WAIT）の 間だけ 動く。docs/design/19_案件の構成.md §24-2。
 */

export const CHOSA_WAIT = {
  walk: "ido:seen-all",
  pick: "ido:picked",
  place: "ido:placed",
} as const;
export type ChosaPhase = keyof typeof CHOSA_WAIT;

/** 立て札を 置く 地面（Interactable の id。click:chosa-zone の payload が { point: [x, y, z] }）。 */
export const GROUND_ID = "chosa-zone";
/** スポットの 印の id の 頭（click:chosa-<スポット>）。 */
export const SPOT_PREFIX = "chosa-";

export const GROUND: IdoGround = {
  roads: ROADS,
  stairs: STAIRS,
  water: WATER,
  solids: SOLIDS,
  trees: TREES,
};

const PLACE = (idoJson as IdoData).places.find((p) => p.id === "osaka-castle")!;
export const CHOSA_SPOTS: readonly IdoChosaSpot[] = PLACE.spots ?? [];

export function chosaSpot(id: string): IdoChosaSpot | undefined {
  return CHOSA_SPOTS.find((s) => s.id === id);
}

export const BLOCK_KEY: Record<IdoBlock, UiKey> = {
  kaidan: "idoChosa.block.kaidan",
  michi: "idoChosa.block.michi",
  hori: "idoChosa.block.hori",
  mono: "idoChosa.block.mono",
  far: "idoChosa.block.far",
};

interface ChosaState {
  phase: ChosaPhase | null;
  /** 紹介を 見た スポット（歩く 場面）。 */
  seen: string[];
  /** 開いて いる 紹介の カード。 */
  card: string | null;
  /** 選んだ スポット（選んだ 順）。 */
  picked: string[];
  /** 6つ目を 押した。 */
  pickWarn: boolean;
  /** いま 立て札を 置く スポット（企画シートの spots の 番号）。 */
  cur: number;
  warn: IdoBlock | null;
  warnAt: XZ | null;
  /** 5つの 数を ならべて 見て いる（置き直すか、決める）。 */
  review: boolean;
  /** 1回 ならべて 見た（どの スポットからでも、また 数を 見られる）。 */
  reviewed: boolean;
  /** 観光客が QR を 読む（5つ 置いた あと）。 */
  reader: boolean;
}

const initial: ChosaState = {
  phase: null,
  seen: [],
  card: null,
  picked: [],
  pickWarn: false,
  cur: 0,
  warn: null,
  warnAt: null,
  review: false,
  reviewed: false,
  reader: false,
};

export const useChosa = create<ChosaState>(() => initial);

function phaseOf(waiting: string | null): ChosaPhase | null | undefined {
  if (!waiting) return undefined;
  const hit = (Object.keys(CHOSA_WAIT) as ChosaPhase[]).find((k) => CHOSA_WAIT[k] === waiting);
  return hit ?? null;
}

function done(phase: ChosaPhase): void {
  useChosa.setState({
    phase: null,
    card: null,
    warn: null,
    warnAt: null,
    pickWarn: false,
    review: false,
  });
  clearZoneFocus();
  questEvents.emit(CHOSA_WAIT[phase]);
}

/** 置く 間の カメラ（focus "zone-<スポット>"）を もどす。 */
function clearZoneFocus(): void {
  if (usePlay.getState().focus?.startsWith("zone-")) usePlay.setState({ focus: null });
}

/** 置く 場面で いま 置いて いる スポット。 */
export function currentPlanSpot() {
  const { plan } = useIdoPlan.getState();
  return plan.spots[useChosa.getState().cur];
}

export const chosaActions = {
  /** 場面を 作った とき（企画シートから 選んだ 物・置いた 所を 読み直す。途中から 始めても 続きから）。 */
  reset(): void {
    const { plan } = useIdoPlan.getState();
    const k = firstUnplaced(plan);
    useChosa.setState({
      ...initial,
      picked: plan.spots.map((s) => s.id),
      cur: k < 0 ? 0 : k,
    });
  },

  spot(id: string): void {
    const s = useChosa.getState();
    if (s.phase === "walk") {
      playSfx("card");
      useChosa.setState({ card: id, seen: s.seen.includes(id) ? s.seen : [...s.seen, id] });
      return;
    }
    if (s.phase === "pick") {
      if (s.picked.includes(id)) {
        useChosa.setState({ picked: s.picked.filter((x) => x !== id), pickWarn: false });
      } else if (s.picked.length >= IDO_SPOT_MAX) {
        useChosa.setState({ pickWarn: true });
      } else {
        useChosa.setState({ picked: [...s.picked, id], pickWarn: false });
      }
    }
  },

  closeCard(): void {
    useChosa.setState({ card: null });
    if (useChosa.getState().seen.length >= CHOSA_SPOTS.length) done("walk");
  },

  /** 5つ 見たら 先へ 進める（残りは 見たい 人だけ）。 */
  leaveWalk(): void {
    const s = useChosa.getState();
    if (s.phase !== "walk" || s.card || s.seen.length < CHOSA_SEEN_MIN) return;
    playSfx("ok");
    done("walk");
  },

  decidePick(): void {
    const s = useChosa.getState();
    if (s.phase !== "pick" || s.picked.length !== IDO_SPOT_MAX) return;
    const picked = s.picked.map((id) => ({ id, name: chosaSpot(id)?.name ?? id }));
    const store = useIdoPlan.getState();
    store.save(withPicked(store.plan, picked));
    const names = picked.map((p) => p.name).join(t("idoChosa.sep"));
    usePlay.setState((p) => ({ vars: { ...p.vars, idoPicked: names } }));
    logInput({
      kind: "choice",
      itemId: "ido:chosa:pick",
      label: t("idoChosa.pickTitle"),
      answer: names,
    });
    playSfx("ok");
    useChosa.setState({ cur: 0 });
    done("pick");
  },

  ground(x: number, z: number): void {
    const s = useChosa.getState();
    if (s.phase !== "place" || s.card || s.review) return;
    const spot = currentPlanSpot();
    const lay = spot && spotLayout(spot.id);
    if (!spot || !lay) return;
    const b = idoBlocked(GROUND, lay.zone, x, z);
    if (b) {
      useChosa.setState({ warn: b, warnAt: [x, z] });
      if (b !== "far")
        logAnswer({
          kind: "task",
          itemId: `ido:chosa:block:${b}`,
          label: t("idoChosa.placeTitle"),
          answer: `${spot.name}: ${t(BLOCK_KEY[b])}`,
          result: "ng",
          judge: "rule",
        });
      return;
    }
    playSfx("click");
    const store = useIdoPlan.getState();
    const rx = Math.round(x * 10) / 10;
    const rz = Math.round(z * 10) / 10;
    store.save(withQr(store.plan, spot.id, { x: rx, z: rz }));
    useChosa.setState({ warn: null, warnAt: null });
  },

  /** 次の スポットへ（置いた 所を 記録に 残す）。 */
  next(): void {
    const spot = currentPlanSpot();
    if (!spot?.qr) return;
    logPlaced(spot.id);
    const { plan } = useIdoPlan.getState();
    const s = useChosa.getState();
    useChosa.setState({
      cur: Math.min(s.cur + 1, plan.spots.length - 1),
      warn: null,
      warnAt: null,
    });
  },

  prev(): void {
    const s = useChosa.getState();
    useChosa.setState({ cur: Math.max(0, s.cur - 1), warn: null, warnAt: null });
  },

  /** 5つ 置いたら、5つの 数を ならべて 見る。 */
  openReview(): void {
    if (useChosa.getState().phase !== "place" || !allPlaced()) return;
    const now = currentPlanSpot();
    if (now) logPlaced(now.id);
    playSfx("card");
    useChosa.setState({ review: true, reviewed: true, warn: null, warnAt: null });
  },

  /** k 番目の スポットの 立て札を 置き直す。 */
  redo(k: number): void {
    if (!useChosa.getState().review) return;
    playSfx("click");
    useChosa.setState({ review: false, cur: k });
  },

  /** 数を 見て 決める（観光客が 1人 QR を 読む）。 */
  finish(): void {
    const s = useChosa.getState();
    if (s.phase !== "place" || !s.review || !allPlaced()) return;
    const top = [...placedCounts()].sort((a, b) => b.n - a.n)[0];
    if (top) usePlay.setState((p) => ({ vars: { ...p.vars, idotop: top.name } }));
    playSfx("ok");
    useChosa.setState({ reader: true });
    done("place");
  },
};

const allPlaced = () => {
  const { plan } = useIdoPlan.getState();
  return plan.spots.length > 0 && firstUnplaced(plan) < 0;
};

/** 置いた 立て札の 前を 通る 人の 数（選んだ 順）。 */
export function placedCounts(plan = useIdoPlan.getState().plan) {
  return plan.spots.map((s) => ({
    id: s.id,
    name: s.name,
    n: s.qr ? idoPassers(GROUND, s.qr.x, s.qr.z) : 0,
  }));
}

function logPlaced(id: string): void {
  const spot = useIdoPlan.getState().plan.spots.find((s) => s.id === id);
  if (!spot?.qr) return;
  const n = idoPassers(GROUND, spot.qr.x, spot.qr.z);
  logInput({
    kind: "task",
    itemId: `ido:chosa:qr:${id}`,
    label: t("idoChosa.placeTitle"),
    answer: `${spot.name}: x=${spot.qr.x} z=${spot.qr.z} / ${t("idoChosa.passers", { n })}`,
  });
}

/**
 * 3D の 場面が 作られて いる 間だけ つなぐ（台本の 待つ 合図・スポットの クリック・地面の クリック）。
 * 台本が 待つ 合図を 1回 解くと、runner は 待ち直すので、その 間に 一瞬 waitingFor が 空に なっても 場面の 状態は 変えない。
 */
export function bindChosa(): () => void {
  chosaActions.reset();
  const sync = (waiting: string | null) => {
    const ph = phaseOf(waiting);
    if (ph === undefined) return;
    if (ph !== useChosa.getState().phase) useChosa.setState({ phase: ph });
  };
  sync(usePlay.getState().waitingFor);
  const offPlay = usePlay.subscribe((s, prev) => {
    if (s.waitingFor !== prev.waitingFor) sync(s.waitingFor);
  });
  const offEv = questEvents.on((name, payload) => {
    if (name === `click:${GROUND_ID}`) {
      const pt = (payload as { point?: unknown } | undefined)?.point;
      if (Array.isArray(pt) && typeof pt[0] === "number" && typeof pt[2] === "number")
        chosaActions.ground(pt[0], pt[2]);
    } else if (name.startsWith(`click:${SPOT_PREFIX}`))
      chosaActions.spot(name.slice(6 + SPOT_PREFIX.length));
  });
  return () => {
    offPlay();
    offEv();
    clearZoneFocus();
    useChosa.setState({ phase: null, card: null });
  };
}
