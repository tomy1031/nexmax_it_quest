import { useEffect, useState, type ComponentType } from "react";
import { useLocation } from "wouter";
import { useGlossApi } from "@/lib/gloss-api";
import { playActions, usePlay } from "@/stages/play-store";

/**
 * ことばの カード（src/ui/hud/WordCard.tsx）を、どの 画面の 上にも 出す（App が 1つだけ 置く）。
 * ステージの 外（ライブラリ・ステージ選択・修了証 など）でも 開く。下の 画面は そのまま 残るので、
 * 閉じたら 入力の つづきから できる。カードは ことばの データが 届いた ときに 先に 読みこんで おく。
 */
export function WordCardHost() {
  const [Card, setCard] = useState<ComponentType | null>(null);
  const [path] = useLocation();
  const ready = useGlossApi() !== null;
  const open = usePlay((s) => s.wordCard !== null);

  useEffect(() => {
    if (Card || (!ready && !open)) return;
    import("@/ui/hud/WordCard").then(
      (m) => setCard(() => m.WordCard),
      // 通信が 切れて 読みこめない ときは、下の 画面を 使えるように もどす（次に 押すと もう 一度 取りに 行く）
      () => playActions.closeWord(),
    );
  }, [Card, ready, open]);

  // 画面が かわったら 閉じる（前の 画面の ことばを 残さない）
  useEffect(() => () => playActions.closeWord(), [path]);

  return Card ? <Card /> : null;
}
