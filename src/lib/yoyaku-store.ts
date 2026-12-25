/**
 * 予約の ページの 保存（docs/design/28_予約のページ.md §3）。端末だけ。DB には 送らない。
 * 打ち合わせで 聞いた こと・決めた 形・自分で 書いた 理由が、7月 12日の 電話から 8月 6日の ビデオまで つながる。
 * 1台を 何人かで 使う ことが あるので、だれの 保存か（owner）を 見て、ちがう 人なら 無い ことに する。
 */
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { meMember } from "@/lib/team/store";
import { kangaeById, type KangaeId, type KataId, type Serifu } from "@/lib/yoyaku";

export const YOYAKU_STORAGE = "nexmax-it-quest:yoyaku";

export interface YoyakuSave {
  owner: string;
  /** 学生が 自分で 聞けた 話（質問の id と、答えで 分かった 印）。 */
  asked: string[];
  /** 相手から 言って くれた 話。 */
  given: string[];
  kangae: KangaeId | null;
  /** 希望の 欄の 形（jibun も nini か hitotsu に なる）。 */
  kata: KataId | null;
  /** 「1つだけ 聞く」の 欄の 名前。 */
  hitotsu: string;
  /** 決めた 理由（自分の 言葉）。 */
  riyu: string;
  /** 7月 12日の 電話で「9人の 時は」と 聞いた。 */
  kyunin: boolean;
  /** 設計書の「作る 理由」を 自分で 書いた 文（8月 6日）。 */
  naze: string;
  /** 公開の 前に 足した 言葉（9人の お客さま）。 */
  kotoba: string;
  /** チームの テストの 表に 足した 1行。 */
  rule: string;
}

const fresh: Omit<YoyakuSave, "owner"> = {
  asked: [],
  given: [],
  kangae: null,
  kata: null,
  hitotsu: "",
  riyu: "",
  kyunin: false,
  naze: "",
  kotoba: "",
  rule: "",
};

const list = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === "string");

export const useYoyaku = create<YoyakuSave>()(
  persist((): YoyakuSave => ({ owner: "", ...fresh }), {
    name: YOYAKU_STORAGE,
    version: 1,
    storage: createJSONStorage(() => localStorage),
    // 形が ちがう 保存は 使わない
    merge: (saved, now) => {
      const s = saved as Partial<YoyakuSave> | undefined;
      return s && list(s.asked) && list(s.given) ? { ...now, ...s } : now;
    },
  }),
);

/** 自分の 保存（ほかの 人の 物は 見せない）。 */
export const mine = (s: YoyakuSave): YoyakuSave =>
  s.owner === meMember().id ? s : { owner: "", ...fresh };
export const myYoyaku = (): YoyakuSave => mine(useYoyaku.getState());

export function saveYoyaku(
  patch: Partial<Omit<YoyakuSave, "owner">> | ((s: YoyakuSave) => Partial<YoyakuSave>),
): void {
  const now = myYoyaku();
  const add = typeof patch === "function" ? patch(now) : patch;
  useYoyaku.setState({ ...now, ...add, owner: meMember().id });
}

const merged = (a: readonly string[], b: readonly string[]) => [...new Set([...a, ...b])];
export const addAsked = (ids: readonly string[]) =>
  saveYoyaku((s) => ({ asked: merged(s.asked, ids) }));
export const addGiven = (ids: readonly string[]) =>
  saveYoyaku((s) => ({ given: merged(s.given, ids) }));
/** 打ち合わせを はじめから（あとの 場面の 言葉も、新しい 打ち合わせに 合わせる）。 */
export const restartYoyaku = () => saveYoyaku({ ...fresh });

/** 分かって いる こと（自分で 聞いた ＋ 相手から）。 */
export const knownOf = (s: Pick<YoyakuSave, "asked" | "given">) => merged(s.asked, s.given);
/** 決めた 形（打ち合わせを して いない ときは「書いても、書かなくても いい 欄」）。 */
export const kataSaved = (s: Pick<YoyakuSave, "kata"> = myYoyaku()): KataId => s.kata ?? "nini";
export const hitotsuSaved = (s: Pick<YoyakuSave, "hitotsu"> = myYoyaku()): string =>
  s.hitotsu || kangaeById("hitotsu").hitotsuLabel!.nashi;
/** 決めた 理由（書いて いない ときは、その 形の 例）。 */
export const riyuSaved = (s: Pick<YoyakuSave, "riyu" | "kata" | "kangae"> = myYoyaku()): string =>
  s.riyu || kangaeById(s.kangae ?? kataSaved(s)).riyu;

/** 台本の by-var が 読む 印（「kiita-table」「kyunin」）。無ければ 聞いて いない。 */
export function yoyakuVar(name: string): boolean {
  const s = myYoyaku();
  if (name === "kyunin") return s.kyunin;
  return name.startsWith("kiita-") && s.asked.includes(name.slice("kiita-".length));
}
/** 会話の 返事で 覚える 印（content/talks.json の replies の set）。 */
export function setYoyakuVar(name: string): void {
  if (name === "kyunin") saveYoyaku({ kyunin: true });
}

/** メールの 欄に はじめから 入れて おく 学生の 文（content/mails.json の prefill）。 */
export const savedText = (name: string): string => (name === "team-rule" ? myYoyaku().rule : "");

// ── Zoomの 画面（3D の スクリーンと パネルが 分け合う。保存しない） ──

/** Zoomの 画面を 使う ステージ（会議室の スクリーン）。 */
export const ZOOM_STAGES: readonly string[] = ["aoba-uchiawase", "aoba-kokai"];
export type ZoomWho = "yamamoto" | "ogawa";
export type ZoomFace = NonNullable<Serifu["face"]>;
interface ZoomStage {
  talking: ZoomWho | "hendy" | null;
  face: Record<ZoomWho, ZoomFace>;
  /** うなずきの 番号（増える たびに 1回）。 */
  nod: Record<ZoomWho, number>;
  /** 押せる 所（打ち合わせで 質問して いる 間だけ）。 */
  open: boolean;
  /** 3D の ページで 押した 所。 */
  pick: { spot: string } | null;
  /** でき上がった ページ（7月 30日）を 出す。 */
  done: boolean;
  /** 小川店長の スマホ（9人）に 出て いる 言葉。 */
  sumaho: string | null;
}
export const initialZoom: ZoomStage = {
  talking: null,
  face: { yamamoto: "normal", ogawa: "normal" },
  nod: { yamamoto: 0, ogawa: 0 },
  open: false,
  pick: null,
  done: false,
  sumaho: null,
};
export const useZoom = create<ZoomStage>(() => initialZoom);
