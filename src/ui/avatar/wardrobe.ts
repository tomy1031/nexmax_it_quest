import { startTransition, useEffect, useRef, useState } from "react";
import type { AvatarLook } from "@/three/face-parts";

/** 中身が 変わっても 同じ 関数の まま わたす（カードを 描き直さない ため）。 */
export function useStable<A extends unknown[]>(fn: (...a: A) => void): (...a: A) => void {
  const now = useRef(fn);
  now.current = fn;
  const [same] = useState(
    () =>
      (...a: A) =>
        now.current(...a),
  );
  return same;
}

/** カードが 多い とき、開いた すぐは 画面に 見える 分（first まい）だけ。残りは 自分が 出た あとに 足す。 */
export function useFirstCards(first: number, total: number): number {
  const [all, setAll] = useState(total <= first);
  useEffect(() => {
    if (all) return;
    const id = window.setTimeout(() => startTransition(() => setAll(true)), 250);
    return () => window.clearTimeout(id);
  }, [all]);
  return all ? total : first;
}

/** 「服だけ」の とき、いまの 自分の まま 残す 物。 */
export const OWN_BODY: readonly (keyof AvatarLook)[] = [
  "figure",
  "height",
  "voiceGender",
  "skin",
  "faceShape",
  "hair",
  "hairStyle",
  "hairTip",
  "hair2",
  "eyes",
  "eyeColor",
  "eyebrow",
  "nose",
  "mouth",
  "cheek",
  "blush",
  "faceMark",
  "beard",
  "glasses",
  "glassesStyle",
  "glassesColor",
  "eyeMotif",
];

/**
 * おすすめ・おまかせを 着る ときに 変わる 所。カードの 絵の 通りに なる。
 * clothesOnly = 「服だけ 替える」（顔・髪・体を 残す）。self = 残す はだと 髪の 色（入社式の 朝の スーツと 着ぐるみ）。
 */
export function dressIn(
  patch: Partial<AvatarLook>,
  { clothesOnly = false, self }: { clothesOnly?: boolean; self?: Partial<AvatarLook> } = {},
): Partial<AvatarLook> {
  // 目を 選ぶ 物は、前の 目の もようを 残さない
  const look = { ...(patch.eyes && { eyeMotif: undefined }), ...patch };
  if (clothesOnly) for (const key of OWN_BODY) delete look[key];
  return { ...look, ...self };
}

/** はしで 切れて いる カードを 選んだら、全部 見える 所まで 流す。 */
export function showWhole(card: HTMLElement) {
  const still =
    card.closest('[data-quality="low"]') !== null ||
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
  card.scrollIntoView?.({ block: "nearest", behavior: still ? "auto" : "smooth" });
}
