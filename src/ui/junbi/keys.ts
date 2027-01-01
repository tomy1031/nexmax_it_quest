import { useEffect, useRef } from "react";
import { romajiKeyOf } from "@/lib/text/romaji-key";

export type PressKey = string;

/**
 * 画面の どこでも 打てる ように、窓の キーを 直接 聞く（入力欄を 使わないので、OS の 日本語入力や
 * スマホの キーボードが 出て こない）。a〜z・-・' と、enter・space・back・数字を 知らせる。
 */
export function useKeys(onKey: (k: PressKey) => void, on = true): void {
  const latest = useRef(onKey);
  useEffect(() => {
    latest.current = onKey;
  });
  useEffect(() => {
    if (!on) return;
    const down = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el?.closest?.("input, textarea, select, dialog")) return;
      const k =
        e.key === "Enter" || e.code === "Enter"
          ? "enter"
          : e.key === " " || e.code === "Space"
            ? "space"
            : e.key === "Backspace"
              ? "back"
              : /^[0-9]$/.test(e.key)
                ? e.key
                : romajiKeyOf(e);
      if (!k) return;
      // ボタンに 合わせて ある ときの Enter・スペースは、ボタンの もの
      if ((k === "enter" || k === "space") && el?.closest?.("button, a")) return;
      if (e.repeat && k !== "back") return;
      e.preventDefault();
      e.stopPropagation();
      latest.current(k);
    };
    window.addEventListener("keydown", down, true);
    return () => window.removeEventListener("keydown", down, true);
  }, [on]);
}
