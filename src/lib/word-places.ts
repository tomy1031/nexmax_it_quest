import stage1 from "@content/stages/stage1.json";
import stage2 from "@content/stages/stage2.json";
import stage3 from "@content/stages/stage3.json";
import lunch from "@content/stages/lunch.json";
import lunchAdv from "@content/stages/lunch-adv.json";
import lunch2 from "@content/stages/lunch2.json";
import nomikai from "@content/stages/nomikai.json";
import nomikaiAdv from "@content/stages/nomikai-adv.json";
import konbini from "@content/stages/konbini.json";
import supermarket from "@content/stages/supermarket.json";
import kusuri from "@content/stages/kusuri.json";
import byoin from "@content/stages/byoin.json";
import yakusho from "@content/stages/yakusho.json";
import ginko from "@content/stages/ginko.json";
import hyakkin from "@content/stages/hyakkin.json";
import hanko from "@content/stages/hanko.json";
import gomi from "@content/stages/gomi.json";
import bosai from "@content/stages/bosai.json";
import taifu from "@content/stages/taifu.json";
import shucho from "@content/stages/shucho.json";
import nenmatsu from "@content/stages/nenmatsu.json";
import yubin from "@content/stages/yubin.json";
import ems from "@content/stages/ems.json";
import kyuryo from "@content/stages/kyuryo.json";
import keihi from "@content/stages/keihi.json";
import kenshin from "@content/stages/kenshin.json";
import heya from "@content/stages/heya.json";
import kintai from "@content/stages/kintai.json";
import horenso from "@content/stages/horenso.json";
import yukyu from "@content/stages/yukyu.json";
import kobe from "@content/stages/kobe.json";
import kyoto from "@content/stages/kyoto.json";
import nara from "@content/stages/nara.json";
import hanami from "@content/stages/hanami.json";
import matsuri from "@content/stages/matsuri.json";
import bonenkai from "@content/stages/bonenkai.json";
import hatsumode from "@content/stages/hatsumode.json";
import toritsugi from "@content/stages/toritsugi.json";
import kaerimichi from "@content/stages/kaerimichi.json";
import ame from "@content/stages/ame.json";
import shogai from "@content/stages/shogai.json";
import nippo from "@content/stages/nippo.json";
import review from "@content/stages/review.json";
import denwa from "@content/stages/denwa.json";
import shitsumon from "@content/stages/shitsumon.json";
import irai from "@content/stages/irai.json";
import ticket from "@content/stages/ticket.json";
import mail from "@content/stages/mail.json";
import security from "@content/stages/security.json";
import security2 from "@content/stages/security2.json";
import denwaAdv from "@content/stages/denwa-adv.json";
import shitsumonAdv from "@content/stages/shitsumon-adv.json";
import skillsheet from "@content/stages/skillsheet.json";
import aobaSeiri from "@content/stages/aoba-seiri.json";
import aobaMiseru from "@content/stages/aoba-miseru.json";
import aobaUchiawase from "@content/stages/aoba-uchiawase.json";
import aobaKokai from "@content/stages/aoba-kokai.json";
import ticket2 from "@content/stages/ticket2.json";
import mittsu from "@content/stages/mittsu.json";
import hajimete from "@content/stages/hajimete.json";
import sekkei from "@content/stages/sekkei.json";
import shiyosho from "@content/stages/shiyosho.json";
import shokudo from "@content/stages/shokudo.json";
import card from "@content/stages/card.json";
import kisha from "@content/stages/kisha.json";
import testStage from "@content/stages/test.json";
import mitsumori from "@content/stages/mitsumori.json";
import youken from "@content/stages/youken.json";
import stage3Adv from "@content/stages/stage3-adv.json";
import idoShiru from "@content/stages/ido-shiru.json";
import idoChosa from "@content/stages/ido-chosa.json";
import idoKikaku from "@content/stages/ido-kikaku.json";
import idoCompe from "@content/stages/ido-compe.json";
import idoRelease from "@content/stages/ido-release.json";
import type { SceneId, WordEntry } from "@/content/schema";
import { usePlay } from "@/stages/play-store";

/**
 * ことばノートを 場所で 分ける（docs/design/04_ことばと読む補助.md §4-1）。
 * 「どこで 出会った ことばか」を 決める。画面に よらない 計算だけ。
 *
 * 決め方（上から 順に）:
 * 1. 出会った ときに 保存した 場所（WordNote.place。3D の 場面から 決める）
 * 2. 台本の 場面の 予告（section.words）に ある ことばは、その 場面の 3D の 場所
 * 3. 店の 中の 字（WordSpot）で だけ 出会う ことばは、その 店
 * 4. どれでも ない ときは、ことばの 分け方（kind）から（仕事・IT は 会社、生活は その ほか）
 */

export const PLACES = [
  "town",
  "station",
  "office",
  "shokudo",
  "izakaya",
  "konbini",
  "supermarket",
  "kusuri",
  "byoin",
  "fudosan",
  "kenshin",
  "yakusho",
  "ginko",
  "hyakkin",
  "hanko",
  "gomi",
  "bosai",
  "yubin",
  "yubinkyoku",
  "kyoto",
  "nara",
  "hanami",
  "matsuri",
  "jinja",
  "kobe",
  "other",
] as const;
export type PlaceId = (typeof PLACES)[number];

/** 3D の 場面 → 場所。 */
const SCENE_PLACE: Record<SceneId, PlaceId> = {
  home: "town",
  "home-night": "town",
  street: "town",
  "tennoji-concourse": "station",
  "tennoji-platform": "station",
  "train-midosuji": "station",
  hommachi: "station",
  "hommachi-chuo": "station",
  "train-chuo": "station",
  awaza: "station",
  "office-lobby": "office",
  "office-hall": "office",
  "office-floor": "office",
  "meeting-room": "office",
  "shanai-ev": "office",
  restaurant: "shokudo",
  "sample-shop": "shokudo",
  izakaya: "izakaya",
  konbini: "konbini",
  supermarket: "supermarket",
  drugstore: "kusuri",
  clinic: "byoin",
  fudosan: "fudosan",
  "heya-room": "fudosan",
  "kenshin-kaijo": "kenshin",
  kuyakusho: "yakusho",
  ginko: "ginko",
  hyakkin: "hyakkin",
  hankoya: "hanko",
  panya: "town",
  gomi: "gomi",
  "bosai-machi": "bosai",
  yubin: "yubin",
  "home-yubin": "yubin",
  yubinkyoku: "yubinkyoku",
  veranda: "town",
  "shin-kaisatsu": "station",
  "shin-home": "station",
  "shin-shanai": "station",
  "awaza-night": "station",
  "train-chuo-night": "station",
  "hommachi-night": "station",
  "hommachi-midosuji-night": "station",
  "hommachi-midosuji-last": "station",
  "train-midosuji-night": "station",
  "tennoji-night": "station",
  "home-rain": "town",
  "street-rain": "town",
  "tennoji-rain": "station",
  "awaza-gate": "station",
  // SES: お客さまの 会社（ネオンモール）も「会社」に 入れる（docs/design/12 §10）
  "neon-tower": "office",
  "neon-lobby": "office",
  "neon-meeting": "office",
  "neon-office": "office",
  // 社員食堂は「食堂」（さくら食堂と 同じ 場所の 分け方）
  "neon-shokudo": "shokudo",
  "kyoto-eki": "station",
  inari: "kyoto",
  "nara-eki": "station",
  "nara-koen": "nara",
  "hanami-koen": "hanami",
  "matsuri-hiroba": "matsuri",
  "hatsumode-jinja": "jinja",
  daibutsu: "nara",
  "kobe-eki": "station",
  kitano: "kobe",
  nankinmachi: "kobe",
  meriken: "kobe",
  // 自社開発 IDO の 大阪城（観光地。町に 入れる）
  "osaka-castle": "town",
  "mg-site": "office",
};

export function placeOfScene(scene: string | null | undefined): PlaceId | undefined {
  return scene ? SCENE_PLACE[scene as SceneId] : undefined;
}

/** いま 遊んで いる 3D の 場面の 場所（ステージの 外では 無し）。 */
export function currentPlace(): PlaceId | undefined {
  const p = usePlay.getState();
  return p.stageId ? placeOfScene(p.scene) : undefined;
}

type SectionLike = { scene?: string; words?: string[] };
const STAGES = [
  stage1,
  stage2,
  irai,
  ticket,
  kintai,
  horenso,
  yukyu,
  toritsugi,
  nippo,
  denwa,
  mail,
  security,
  security2,
  shitsumon,
  denwaAdv,
  shitsumonAdv,
  stage3,
  stage3Adv,
  aobaSeiri,
  aobaMiseru,
  aobaUchiawase,
  aobaKokai,
  mittsu,
  ticket2,
  sekkei,
  review,
  testStage,
  shogai,
  youken,
  mitsumori,
  lunch,
  lunchAdv,
  lunch2,
  nomikai,
  nomikaiAdv,
  konbini,
  supermarket,
  kusuri,
  byoin,
  yakusho,
  ginko,
  hyakkin,
  hanko,
  gomi,
  bosai,
  taifu,
  shucho,
  nenmatsu,
  yubin,
  ems,
  kyuryo,
  keihi,
  kenshin,
  heya,
  kaerimichi,
  ame,
  skillsheet,
  hajimete,
  shiyosho,
  shokudo,
  card,
  kisha,
  kyoto,
  nara,
  hanami,
  matsuri,
  bonenkai,
  hatsumode,
  kobe,
  idoShiru,
  idoChosa,
  idoKikaku,
  idoCompe,
  idoRelease,
] as {
  sections: SectionLike[];
}[];

/** 店の 中の 字（src/stages/life の WordSpot）で だけ 出会う ことば。 */
const SPOT_PLACE: Record<string, PlaceId> = {
  eigyochu: "shokudo",
  higawari: "shokudo",
  "shokuhin-sample": "shokudo",
  yakitori: "izakaya",
  karaage: "izakaya",
  edamame: "izakaya",
};

/** 台本の 場面で はじめて 予告される 場所（ステージの 順で 先の 方）。 */
const SCRIPT_PLACE: Map<string, PlaceId> = (() => {
  const map = new Map<string, PlaceId>();
  for (const stage of STAGES)
    for (const sec of stage.sections) {
      const place = placeOfScene(sec.scene);
      if (!place) continue;
      for (const id of sec.words ?? []) if (!map.has(id)) map.set(id, place);
    }
  for (const [id, place] of Object.entries(SPOT_PLACE)) if (!map.has(id)) map.set(id, place);
  return map;
})();

/** ことばノートの 1語の 場所。 */
export function placeOfWord(word: WordEntry, note?: { place?: string }): PlaceId {
  const saved = note?.place as PlaceId | undefined;
  if (saved && (PLACES as readonly string[]).includes(saved)) return saved;
  return SCRIPT_PLACE.get(word.id) ?? (word.kind === "life" ? "other" : "office");
}

/**
 * 店（ステージ選択の 町の 生活の 建物）ごとの ことば（07 の D5「言葉の 印を 見つけた 数」）。
 * その 店の 台本の 予告（上級も 入れる）と、店の 中の 字（WordSpot・はり紙）で 出会う ことば。
 * 「見つけた」は、ことばノートに 入って いる こと（予告で 見た ことばも 入る。店の 字は 押すと 入る）。
 * 新しい 店（薬局など）は、ここに 台本と 店の 中の 字を 足すと 数が 出る。
 */
const SHOP_STAGES: Record<string, { sections: SectionLike[] }[]> = {
  lunch: [lunch, lunchAdv],
  lunch2: [lunch2],
  nomikai: [nomikai, nomikaiAdv],
  konbini: [konbini],
  supermarket: [supermarket],
  kusuri: [kusuri],
  byoin: [byoin],
  yakusho: [yakusho],
  ginko: [ginko],
  hyakkin: [hyakkin],
  hanko: [hanko],
  gomi: [gomi],
  bosai: [bosai],
  taifu: [taifu],
  shucho: [shucho],
  nenmatsu: [nenmatsu],
  yubin: [yubin],
  ems: [ems],
  kyuryo: [kyuryo],
  keihi: [keihi],
  kenshin: [kenshin],
  heya: [heya],
  kyoto: [kyoto],
  nara: [nara],
  hanami: [hanami],
  matsuri: [matsuri],
  bonenkai: [bonenkai],
  hatsumode: [hatsumode],
  kobe: [kobe],
};

/** 店の 中の 字（src/stages/life の WordSpot と はり紙）。台本の 予告に ない ことばも ここで 数える。 */
const SHOP_SPOTS: Record<string, string[]> = {
  lunch: ["teishoku", "reji"],
  lunch2: ["shokuhin-sample", "reji", "higawari", "eigyochu"],
  nomikai: ["izakaya", "reji", "denpyo", "yakitori", "karaage", "edamame"],
  konbini: ["reji", "atatameru", "fukuro", "onigiri"],
  supermarket: ["supermarket", "tamago", "self-regi", "zeikomi", "hangaku"],
  kusuri: ["drugstore", "kazegusuri", "yakuzaishi", "shokugo"],
  byoin: ["naika", "uketsuke", "hokensho", "monshinhyo", "shinsatsu", "shohosen"],
  yakusho: ["kuyakusho", "madoguchi", "bangofuda", "zairyu-card"],
  ginko: ["furikomi", "koza", "bangofuda", "inkan", "ansho-bango", "tsucho"],
  hyakkin: ["hyakkin", "tsuro", "hanko"],
  hanko: ["inkan", "shuniku"],
  gomi: ["gomi", "yobi", "shigen", "bunbetsu"],
  bosai: ["hinan-basho", "hinanjo", "tsunami"],
  taifu: ["monohoshizao"],
  shucho: ["kaisatsu", "gosha", "madogawa"],
  yubin: ["fuzaihyo", "kakitome", "kigen", "saihaitatsu"],
  ems: ["kokusai-yubin", "omosa", "funabin"],
  heya: ["fudosanya", "daidokoro"],
  kenshin: ["uketsuke", "shincho", "kensa", "kenkoushindan", "ketsuatsu"],
  keihi: ["rireki"],
  kyuryo: ["meisai"],
  kyoto: ["temizu", "torii", "omiyage"],
  hanami: ["shiito", "mankai", "hanabira", "eda"],
  nara: ["tokkyuken", "senbei", "genkin", "takasa"],
  kobe: ["kanban", "minato", "iremono"],
};

/** 店の ことばの id（known = ことばの 助けに ある か）。店で ない ステージは 空。 */
export function shopWordIds(stageId: string, known: (id: string) => boolean): string[] {
  const stages = SHOP_STAGES[stageId];
  if (!stages) return [];
  const ids = new Set<string>();
  for (const st of stages)
    for (const sec of st.sections) for (const id of sec.words ?? []) ids.add(id);
  for (const id of SHOP_SPOTS[stageId] ?? []) ids.add(id);
  return [...ids].filter(known);
}

/** 店で 見つけた ことばの 数（found）と、その 店の ことばの 数（total）。 */
export function shopWordCount(
  stageId: string,
  notes: Record<string, unknown>,
  known: (id: string) => boolean,
): { found: number; total: number } {
  const ids = shopWordIds(stageId, known);
  return { found: ids.filter((id) => id in notes).length, total: ids.length };
}
