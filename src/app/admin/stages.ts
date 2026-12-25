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
import hyakkinJson from "@content/stages/hyakkin.json";
import hankoJson from "@content/stages/hanko.json";
import gomiJson from "@content/stages/gomi.json";
import kobeJson from "@content/stages/kobe.json";
import kyotoJson from "@content/stages/kyoto.json";
import naraJson from "@content/stages/nara.json";
import hanamiJson from "@content/stages/hanami.json";
import matsuriJson from "@content/stages/matsuri.json";
import bonenkaiJson from "@content/stages/bonenkai.json";
import hatsumodeJson from "@content/stages/hatsumode.json";
import byoinJson from "@content/stages/byoin.json";
import bosaiJson from "@content/stages/bosai.json";
import taifuJson from "@content/stages/taifu.json";
import shuchoJson from "@content/stages/shucho.json";
import nenmatsuJson from "@content/stages/nenmatsu.json";
import yubinJson from "@content/stages/yubin.json";
import emsJson from "@content/stages/ems.json";
import kyuryoJson from "@content/stages/kyuryo.json";
import keihiJson from "@content/stages/keihi.json";
import kenshinJson from "@content/stages/kenshin.json";
import heyaJson from "@content/stages/heya.json";
import kintaiJson from "@content/stages/kintai.json";
import horensoJson from "@content/stages/horenso.json";
import yukyuJson from "@content/stages/yukyu.json";
import toritsugiJson from "@content/stages/toritsugi.json";
import reviewJson from "@content/stages/review.json";
import denwaJson from "@content/stages/denwa.json";
import shitsumonJson from "@content/stages/shitsumon.json";
import iraiJson from "@content/stages/irai.json";
import ticketJson from "@content/stages/ticket.json";
import mailJson from "@content/stages/mail.json";
import securityJson from "@content/stages/security.json";
import security2Json from "@content/stages/security2.json";
import denwaAdvJson from "@content/stages/denwa-adv.json";
import shitsumonAdvJson from "@content/stages/shitsumon-adv.json";
import stage3AdvJson from "@content/stages/stage3-adv.json";
import aobaSeiriJson from "@content/stages/aoba-seiri.json";
import aobaMiseruJson from "@content/stages/aoba-miseru.json";
import aobaUchiawaseJson from "@content/stages/aoba-uchiawase.json";
import aobaKokaiJson from "@content/stages/aoba-kokai.json";
import ticket2Json from "@content/stages/ticket2.json";
import mittsuJson from "@content/stages/mittsu.json";
import sekkeiJson from "@content/stages/sekkei.json";
import testJson from "@content/stages/test.json";
import mitsumoriJson from "@content/stages/mitsumori.json";
import youkenJson from "@content/stages/youken.json";
import skillsheetJson from "@content/stages/skillsheet.json";
import idoShiruJson from "@content/stages/ido-shiru.json";
import hajimeteJson from "@content/stages/hajimete.json";
import idoChosaJson from "@content/stages/ido-chosa.json";
import shiyoshoJson from "@content/stages/shiyosho.json";
import shokudoJson from "@content/stages/shokudo.json";
import cardJson from "@content/stages/card.json";
import kishaJson from "@content/stages/kisha.json";
import idoKikakuJson from "@content/stages/ido-kikaku.json";
import idoCompeJson from "@content/stages/ido-compe.json";
import idoReleaseJson from "@content/stages/ido-release.json";
import { STAGE_ORDER } from "@/app/stage-order";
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

/** 保存の id → 台本（上級も 入れる）。 */
const FILES: Record<string, unknown> = {
  stage1: stage1Json,
  stage2: stage2Json,
  stage3: stage3Json,
  "stage3-adv": stage3AdvJson,
  "aoba-seiri": aobaSeiriJson,
  "aoba-miseru": aobaMiseruJson,
  "aoba-uchiawase": aobaUchiawaseJson,
  "aoba-kokai": aobaKokaiJson,
  ticket2: ticket2Json,
  mittsu: mittsuJson,
  sekkei: sekkeiJson,
  test: testJson,
  youken: youkenJson,
  mitsumori: mitsumoriJson,
  security: securityJson,
  security2: security2Json,
  irai: iraiJson,
  ticket: ticketJson,
  kintai: kintaiJson,
  horenso: horensoJson,
  yukyu: yukyuJson,
  toritsugi: toritsugiJson,
  lunch: lunchJson,
  "lunch-adv": lunchAdvJson,
  lunch2: lunch2Json,
  nomikai: nomikaiJson,
  "nomikai-adv": nomikaiAdvJson,
  konbini: konbiniJson,
  supermarket: supermarketJson,
  kusuri: kusuriJson,
  byoin: byoinJson,
  yakusho: yakushoJson,
  ginko: ginkoJson,
  hyakkin: hyakkinJson,
  hanko: hankoJson,
  gomi: gomiJson,
  kyoto: kyotoJson,
  nara: naraJson,
  hanami: hanamiJson,
  matsuri: matsuriJson,
  bonenkai: bonenkaiJson,
  hatsumode: hatsumodeJson,
  kobe: kobeJson,
  bosai: bosaiJson,
  taifu: taifuJson,
  shucho: shuchoJson,
  nenmatsu: nenmatsuJson,
  yubin: yubinJson,
  ems: emsJson,
  kyuryo: kyuryoJson,
  keihi: keihiJson,
  kenshin: kenshinJson,
  heya: heyaJson,
  kaerimichi: kaerimichiJson,
  ame: ameJson,
  nippo: nippoJson,
  review: reviewJson,
  skillsheet: skillsheetJson,
  hajimete: hajimeteJson,
  shiyosho: shiyoshoJson,
  shokudo: shokudoJson,
  card: cardJson,
  kisha: kishaJson,
  denwa: denwaJson,
  "denwa-adv": denwaAdvJson,
  mail: mailJson,
  shitsumon: shitsumonJson,
  "shitsumon-adv": shitsumonAdvJson,
  shogai: shogaiJson,
  "ido-shiru": idoShiruJson,
  "ido-chosa": idoChosaJson,
  "ido-kikaku": idoKikakuJson,
  "ido-compe": idoCompeJson,
  "ido-release": idoReleaseJson,
};

/** 番号の ある 仕事の ステージ（題の 前に「ステージN」を 付ける）。 */
const WORK_NO: Record<string, number> = { stage1: 1, stage2: 2, stage3: 3 };

/**
 * ステージ選択と 同じ 順（src/app/stage-order.ts の STAGE_ORDER。上級は その ステージの すぐ あと）。
 * 進み具合を 送る 所（src/lib/progress.ts）と 止める 所（src/stages/lock-gate.ts）は、ステージの id を 問わない。
 */
const ORDER: string[] = STAGE_ORDER.flatMap((n) => (n.adv ? [n.save, n.adv] : [n.save]));

export const ADMIN_STAGES: StageInfo[] = ORDER.map((id, i) => {
  const s = FILES[id] as StageFile;
  const n = WORK_NO[id];
  return {
    no: i + 1,
    id: s.id,
    title: s.title,
    label: n ? t("admin.classStageN", { n }) : "",
    sections: s.sections.map((x) => ({ id: x.id, title: x.title })),
  };
});

/** 場面の 題（どの ステージでも さがす）。見つからなければ id。 */
export function sectionTitle(stageId: string, sectionId: string): string {
  const st = ADMIN_STAGES.find((s) => s.id === stageId);
  return st?.sections.find((x) => x.id === sectionId)?.title ?? sectionId;
}
