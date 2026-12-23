/**
 * ページを 見せる（aoba-miseru）の 保存と、画面・3D が 分け合う 様子。
 * - useMiseru: 端末の 保存（ページ・聞けた 話・見せた 所）。途中で 閉じても 続きから できる。DB には 送らない。
 *   1台を 何人かで 使う ことが あるので、だれの 保存か（owner）を 見て、ちがう 人なら はじめから に する。
 * - useMiseruStage: いまの 山本社長の 顔・スクリーンに 出て いる 所（保存しない）。
 */
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { miseruPage } from "@/content/schema";
import type { TeamMeetingState } from "@/lib/meeting/types";
import {
  emptyPage,
  giveZairyo,
  MISERU,
  type MiseruFace,
  type MiseruPage,
  type MiseruSection,
} from "@/lib/miseru";
import { ensureTeam, meMember, teamKey } from "@/lib/team/store";
import { createTeamSync } from "@/lib/team/sync";

export const MISERU_STORAGE = "nexmax-it-quest:miseru";

/** stage3 の ミーティングの 保存（端末と DB）。上級（stage3-adv）しか 無ければ そちら。 */
export async function loadStage3(meeting: string): Promise<TeamMeetingState | null> {
  const team = ensureTeam();
  for (const [stage, id] of [
    ["stage3", meeting],
    ["stage3-adv", `${meeting}-adv`],
  ] as const) {
    try {
      const sync = createTeamSync<TeamMeetingState>(stage, team);
      const saved = await sync.load(`${teamKey(stage, team)}:${id}`);
      if (saved) return saved;
    } catch {
      // 読めなければ 保存 なし
    }
  }
  return null;
}

/** stage3 で 聞けた 材料と、整理の 日に 全員が 聞いた 色。 */
export function heardFrom(saved: Pick<TeamMeetingState, "opened"> | null): string[] {
  const opened = saved?.opened ?? {};
  return MISERU.zairyo
    .map((z) => z.id)
    .filter((id) => id === "design" || (id !== "mata" && id !== "photo" && Boolean(opened[id])));
}

interface MiseruSave {
  owner: string;
  page: MiseruPage;
  /** 学生が 聞けた 材料。 */
  heard: string[];
  /** 山本社長に 見せた 所。 */
  shown: MiseruSection[];
  /** スクリーンに 出して いた 所。 */
  view: MiseruSection;
  /** 「顔を 見て ください」を もう 見た。 */
  kao: boolean;
  /** 山本社長の OK を もらった。 */
  ok: boolean;
  /** でき上がった ページ（この後の ステージの 会社の かべに 出す）。 */
  wall: MiseruPage | null;
}

const fresh = (): Omit<MiseruSave, "owner" | "wall"> => ({
  page: emptyPage(),
  heard: [],
  shown: [],
  view: "top",
  kao: false,
  ok: false,
});

export const useMiseru = create<MiseruSave>()(
  persist((): MiseruSave => ({ owner: "", wall: null, ...fresh() }), {
    name: MISERU_STORAGE,
    version: 1,
    storage: createJSONStorage(() => localStorage),
    // 形が ちがう 保存（手で 直した・古い）は 使わない
    merge: (saved, now) => {
      const s = saved as Partial<MiseruSave> | undefined;
      if (!s || !miseruPage.safeParse(s.page).success) return now;
      const wall = miseruPage.safeParse(s.wall).success ? s.wall! : null;
      return { ...now, ...s, wall };
    },
  }),
);

/** はじめから（自分の メモを 読みなおす）。でき上がった ページ（wall）は 残す。 */
export async function startMiseru(): Promise<void> {
  const owner = meMember().id;
  const s = useMiseru.getState();
  if (s.owner !== owner) useMiseru.setState({ ...fresh(), owner, wall: null });
  // 最後まで 終えた 学生が もう一度 する ときは、新しい ページから
  else if (s.ok) useMiseru.setState(fresh());
  const got = heardFrom(await loadStage3(MISERU.meeting));
  useMiseru.setState((x) => ({ heard: [...new Set([...x.heard, ...got])] }));
}

/** 山本社長に 会う 場面から（第1章を とばして 始めた ときは、聞いた 話が 全部 入った ページに する）。 */
export async function resumeMiseru(): Promise<void> {
  const owner = meMember().id;
  const s = useMiseru.getState();
  if (s.owner === owner && s.heard.length > 0) return;
  await startMiseru();
  const { heard, page } = useMiseru.getState();
  useMiseru.setState({ page: heard.reduce(giveZairyo, page) });
}

/** ほかの 人の 保存は 出さない。 */
export const myWallPage = (s: Pick<MiseruSave, "owner" | "wall">): MiseruPage | null =>
  s.owner === meMember().id ? s.wall : null;

export const addHeard = (ids: readonly string[]) =>
  useMiseru.setState((s) => ({ heard: [...new Set([...s.heard, ...ids])] }));

/** 山本社長の いる 所（kaeru = 戸へ 歩く ／ soto = 外に いる ／ modoru = 席に もどる）。 */
export type ShachoPlace = "seki" | "kaeru" | "soto" | "modoru";

interface MiseruStage {
  /** スクリーンに 出て いる 所。 */
  view: MiseruSection;
  face: MiseruFace;
  /** 社長の 目が 行く 所（null なら 話す 人の 方）。 */
  gaze: MiseruSection | "screen" | null;
  talking: "yamamoto" | "hendy" | "okuda" | null;
  /** うなずき・おじぎ の 番号（増える たびに 1回 する）。 */
  nod: number;
  bow: number;
  place: ShachoPlace;
  /** カメラが 顔に 寄る。 */
  close: boolean;
  /** 止まった ときの 顔を スクリーンの 横に 出す（「ここで、少し 止まりましたね」）。 */
  stop: { section: MiseruSection; face: MiseruFace } | null;
  /** パネルが おおう 所（画面の 割合。カメラが 残りの 所に スクリーンと 顔を 入れる）。 */
  free: { left: number; right: number; top: number; bottom: number };
  /** 3D の スクリーンで 押した 所（押す たびに 新しい 物に なる）。 */
  pick: { section: MiseruSection } | null;
  /** 第3章: 2つの ページを ならべて 出す。picked は 奥田さんの ページで 押した 所。 */
  picked: MiseruSection;
  asked: MiseruSection | null;
}

export const initialStage: MiseruStage = {
  view: "top",
  face: "normal",
  gaze: null,
  talking: null,
  nod: 0,
  bow: 0,
  place: "seki",
  close: false,
  stop: null,
  pick: null,
  free: { left: 0, right: 1, top: 0.1, bottom: 0.6 },
  picked: "top",
  asked: null,
};
export const useMiseruStage = create<MiseruStage>(() => initialStage);
