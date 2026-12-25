import { lostParts } from "@/app/movie/graphics/part1-lost";
import { osakaParts } from "@/app/movie/graphics/part1-osaka";
import { phoneParts } from "@/app/movie/graphics/part1-phone";
import type { Part } from "@/app/movie/graphics/tools";

/** 組1（0〜23.5秒）: 電話 → 2032 → 夜の 大阪 → 分からなかった ころ。 */
export default [...phoneParts, ...osakaParts, ...lostParts] satisfies Part[];
