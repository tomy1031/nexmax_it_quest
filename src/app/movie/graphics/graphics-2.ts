import { yesParts } from "@/app/movie/graphics/part2-again";
import { book } from "@/app/movie/graphics/part2-book";
import { globe } from "@/app/movie/graphics/part2-globe";
import { town } from "@/app/movie/graphics/part2-town";
import type { Part } from "@/app/movie/graphics/tools";

/** 組2（23.5〜53.5秒）。ノート → 町 → 地球儀 → もう 1回 → はじめての 明かり。 */
export default [...book, ...town, ...globe, ...yesParts] satisfies Part[];
