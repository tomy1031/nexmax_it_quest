/**
 * 台本の wear。ステージの 間だけ 着る 服で、保存した アバターは 変えない（tomy さん 2026-12-22。
 * 前は 保存した 服を 書きかえて いたので、学生が 選んだ 服が 消えて いた）。
 * - suit・pajama など 服の 名前: その 服を 着る（入社式の 日・面接・お客さまに 会う 日は suit）。
 * - office: ふだんの 仕事の 日。自分の 服が 会社に 合えば そのまま、合わなければ オフィスカジュアル。
 * - own: 休みの 日。自分の 服（着ぐるみや アロハも そのまま）。
 */
export const WEAR_KINDS = [
  "suit",
  "casual",
  "kigurumi",
  "pajama",
  "aloha",
  "santa",
  "office",
  "own",
] as const;
export type WearKind = (typeof WEAR_KINDS)[number];
