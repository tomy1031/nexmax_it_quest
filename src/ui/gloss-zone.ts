import { createContext, useContext } from "react";

/** ことばを 押せるか。`skip` は 押せなく する ことば（言葉カードの 見出しの ことば 自身）。 */
export interface GlossZone {
  on: boolean;
  skip?: string;
}

/** 何も しなければ 押せる（これから 足す 画面も そのまま 押せる）。 */
export const GlossZoneContext = createContext<GlossZone>({ on: true });

export function useGlossZone(): GlossZone {
  return useContext(GlossZoneContext);
}
