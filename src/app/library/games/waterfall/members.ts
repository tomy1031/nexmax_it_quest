import { useGame } from "@/lib/store";
import { t, type UiKey } from "@/lib/t";
import { PERSONALITY_TYPE_CODES, type QuestMember } from "@/lib/quest/state";

/**
 * だれと 遊ぶか（えらぶ 画面の 1人目と 名簿）。
 *
 * ## ★ ここが「みんなの アバターで プレイ」の つなぎ目（docs/design/11_ネクストメイクライブラリ.md §2-3）
 * academy は 名簿を `classmates()`（同じ 学校・同じ 期の 学生）から 引いて いた。
 * ライブラリでは まず **作りつけの 仲間**（16 の ネクマックス）で 遊べる ように して ある。
 * 優先度 最後の「みんなの アバターで プレイ」を 作る ときは、この ファイルの `loadQuestMembers` を
 * `src/lib/classmates.ts` の `fetchClassmates()` を 使う 形に 差しかえる（画面の 部品は 変えなくて よい）:
 *   - 名簿の 1人 = `{ id: classmate.id, name: classmate.name, type: null, gender: classmate.gender ?? "male" }`
 *   - 絵は いまは ネクマックスの ドット絵（`quest-art.ts` の `playerSprite`）。アバターの 顔で 出すなら
 *     `QuestMember` に 絵の 情報を 足し、`playerSprite` と `PlayerFace` を そこで 分ける。
 *   - 4人で 1つの セーブを 分けあう academy の しくみ（DB の quest_saves）は 入れて いない。セーブは 端末だけ。
 */
export interface QuestMembers {
  /** 1人目（いつも 自分）。 */
  readonly own: QuestMember;
  /** 2〜4人目に えらべる 人。空なら ひとりで 遊ぶ。 */
  readonly roster: readonly QuestMember[];
}

export type QuestMembersProvider = () => Promise<QuestMembers>;

/** 自分。名前は 設定の 呼び名（無ければ「あなた」）。性格タイプは 無いので、水色の 元の ネクマックスで 出る。 */
function ownMember(): QuestMember {
  const { profile, avatar } = useGame.getState();
  return {
    id: "own",
    name: profile.nickname.trim() || t("library.quest.you"),
    type: null,
    gender: avatar.figure === "f" ? "female" : "male",
  };
}

/** 作りつけの 仲間（16 の ネクマックス。academy の 性格タイプの 名前と 絵）。 */
export function builtInRoster(): QuestMember[] {
  return PERSONALITY_TYPE_CODES.map((type, i) => ({
    id: `nexmax-${type}`,
    name: t(`library.quest.nexmax.${type}` as UiKey),
    type,
    // 男女の 絵を 交互に 使う（どちらの 絵も academy に ある）
    gender: i % 2 === 0 ? "male" : "female",
  }));
}

/** いまの 名簿の 出どころ（あとで「みんなの アバター」に 差しかえる 所）。 */
export const loadQuestMembers: QuestMembersProvider = async () => ({
  own: ownMember(),
  roster: builtInRoster(),
});
