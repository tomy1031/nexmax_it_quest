import { ending } from "@/app/movie/graphics/part3-promise";
import talk from "@/app/movie/graphics/part3-talk";
import { town } from "@/app/movie/graphics/part3-town";
import { work } from "@/app/movie/graphics/part3-work";
import type { Part } from "@/app/movie/graphics/tools";

/** 組3（53.5〜90秒）。仕事 → 6つの 場面 → 町の 名前 → 約束 → 2人の 影。 */
export default [...work, talk, ...town, ...ending] satisfies Part[];
