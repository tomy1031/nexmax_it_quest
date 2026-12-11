import ameJson from "@content/stages/ame.json";
import konbiniJson from "@content/stages/konbini.json";
import kaerimichiJson from "@content/stages/kaerimichi.json";
import lunchAdvJson from "@content/stages/lunch-adv.json";
import lunchJson from "@content/stages/lunch.json";
import lunch2Json from "@content/stages/lunch2.json";
import nomikaiAdvJson from "@content/stages/nomikai-adv.json";
import nomikaiJson from "@content/stages/nomikai.json";
import stage1Json from "@content/stages/stage1.json";
import stage2Json from "@content/stages/stage2.json";
import stage3Json from "@content/stages/stage3.json";
import supermarketJson from "@content/stages/supermarket.json";
import kusuriJson from "@content/stages/kusuri.json";
import shogaiJson from "@content/stages/shogai.json";
import nippoJson from "@content/stages/nippo.json";
import yakushoJson from "@content/stages/yakusho.json";
import ginkoJson from "@content/stages/ginko.json";
import gomiJson from "@content/stages/gomi.json";
import byoinJson from "@content/stages/byoin.json";
import bosaiJson from "@content/stages/bosai.json";
import yubinJson from "@content/stages/yubin.json";
import kyuryoJson from "@content/stages/kyuryo.json";
import kintaiJson from "@content/stages/kintai.json";
import reviewJson from "@content/stages/review.json";
import denwaJson from "@content/stages/denwa.json";
import shitsumonJson from "@content/stages/shitsumon.json";
import iraiJson from "@content/stages/irai.json";
import mailJson from "@content/stages/mail.json";
import securityJson from "@content/stages/security.json";
import denwaAdvJson from "@content/stages/denwa-adv.json";
import shitsumonAdvJson from "@content/stages/shitsumon-adv.json";
import type { StageFile } from "@/content/schema";
import { t } from "@/lib/t";

/** 先生の 画面で 使う ステージと 場面の 一覧（id と 題だけ）。 */
export interface StageInfo {
  no: number;
  id: string;
  title: string;
  /** 題の 前に 付ける 名前（仕事は「ステージ1」。生活は 題が「日本の 生活：…」なので 付けない）。 */
  label: string;
  sections: { id: string; title: string }[];
}

/** 仕事（ステージ1〜3）の あとに、生活の ステージ（ランチ・飲み会・コンビニ・スーパー・帰りの 電車・雨の 朝）を 並べる。
 * 進み具合を 送る 所（src/lib/progress.ts）と 止める 所（src/stages/lock-gate.ts）は、ステージの id を 問わない。 */
const WORK = [stage1Json, stage2Json, stage3Json];
/** 番号の ない 仕事の ステージ（1日目の 勤怠と 退勤・夕方の 日報・レビューの コメント・会社の 電話と 上級・日程の メール・セキュリティの 研修・チャットで 質問と 上級・本番で エラー）。 */
const MORE_WORK = [
  // 先輩の 依頼（1日目の 午後。ステージ2の あと。docs/design/12_1日目の流れ.md §5-3）
  iraiJson,
  kintaiJson,
  nippoJson,
  reviewJson,
  denwaJson,
  denwaAdvJson,
  mailJson,
  securityJson,
  shitsumonJson,
  shitsumonAdvJson,
  shogaiJson,
];
const LIFE = [
  lunchJson,
  lunchAdvJson,
  lunch2Json,
  nomikaiJson,
  nomikaiAdvJson,
  konbiniJson,
  supermarketJson,
  kusuriJson,
  byoinJson,
  yakushoJson,
  ginkoJson,
  gomiJson,
  bosaiJson,
  yubinJson,
  kyuryoJson,
  kaerimichiJson,
  ameJson,
];

export const ADMIN_STAGES: StageInfo[] = [...WORK, ...MORE_WORK, ...LIFE].map((j, i) => {
  const s = j as StageFile;
  return {
    no: i + 1,
    id: s.id,
    title: s.title,
    label: i < WORK.length ? t("admin.classStageN", { n: i + 1 }) : "",
    sections: s.sections.map((x) => ({ id: x.id, title: x.title })),
  };
});

/** 場面の 題（どの ステージでも さがす）。見つからなければ id。 */
export function sectionTitle(stageId: string, sectionId: string): string {
  const st = ADMIN_STAGES.find((s) => s.id === stageId);
  return st?.sections.find((x) => x.id === sectionId)?.title ?? sectionId;
}
