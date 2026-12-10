import questJson from "@content/library/quests/waterfall_quest.json";
import { questFile, type Quest } from "@/content/schema";

/**
 * academy から 写した 教材（scripts/sync_quest.mjs が 写す。手で 直さない）。
 * 形は `npm run lint:content` が 確かめて いるので、ここで 落ちる ことは ない（落ちたら 写し方の まちがい）。
 */
export const WATERFALL_QUEST: Quest = questFile.parse(questJson);
