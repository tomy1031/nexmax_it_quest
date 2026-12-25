import type { HairStyle } from "@/lib/store";
import type { HairDef } from "@/three/avatar/hair/design";
import { LONG } from "@/three/avatar/hair/long";
import { MEDIUM } from "@/three/avatar/hair/medium";
import { SHORT } from "@/three/avatar/hair/short";
import { UPDO } from "@/three/avatar/hair/updo";

/** 髪型の 表（組は short・medium・long・updo に 足す）。 */
export const HAIRS: Partial<Record<HairStyle, HairDef>> = { ...SHORT, ...MEDIUM, ...LONG, ...UPDO };
