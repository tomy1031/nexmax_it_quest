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
import kaerimichi from "@content/stages/kaerimichi.json";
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
  "other",
] as const;
export type PlaceId = (typeof PLACES)[number];

/** 3D の 場面 → 場所。 */
const SCENE_PLACE: Record<SceneId, PlaceId> = {
  home: "town",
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
  restaurant: "shokudo",
  "sample-shop": "shokudo",
  izakaya: "izakaya",
  konbini: "konbini",
  supermarket: "supermarket",
  drugstore: "kusuri",
  "awaza-night": "station",
  "train-chuo-night": "station",
  "hommachi-night": "station",
  "hommachi-midosuji-night": "station",
  "train-midosuji-night": "station",
  "tennoji-night": "station",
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
  stage3,
  lunch,
  lunchAdv,
  lunch2,
  nomikai,
  nomikaiAdv,
  konbini,
  supermarket,
  kusuri,
  kaerimichi,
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
