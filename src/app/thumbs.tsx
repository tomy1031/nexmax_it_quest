const BASE = import.meta.env.BASE_URL;

/** 一覧の 札の 小さい 絵（public/img/ui/thumb/*.webp。横 6ます）。ますの 順は tools/textures/art_u1-gamen.py と 同じ。 */
const SHEETS = {
  weeks: {
    rows: 4,
    ids: "w1 w2 w3 w4 w5 w6 w7 w8 w9 w10 w11 w12 w13 w14 w15 w16 w17 w18 w19 w20 w21 w22 w23 summary",
  },
  talks: {
    rows: 6,
    ids:
      "shiraseru nyukan kiku kisha toritsugi sekkei kekka kiku-genba mitsumori-setsumei " +
      "aoba-egao aoba-kibou chorei-houkoku chorei-kankyo chorei-neon chorei-review chorei-sekkei chorei-yotei " +
      "houkoku-tehon ido-shacho kisha-shacho mg-henji mg-shigoto mtg-furikaeri mtg-kikaku mtg-test mtg-uchiawase " +
      "nyukan-rule security-yakusoku ses-shigoto shacho-compe shacho-owari shacho-speech shogai-rusuden",
  },
} as const;
const COLS = 6;

/** あとから 足した 話の 絵（場面の 合う 絵を 借りる。2026-12-25 に 外した 話の ますも 使う）。 */
const BORROWED: Readonly<Record<string, string>> = {
  "horenso-point": "mtg-furikaeri",
  "chorei-test": "mtg-test",
  "aoba-yoyaku": "mtg-uchiawase",
  "panya-nayami": "kiku-genba",
};

/** 週・スキット・聞く 練習の 札の 絵。表に 無い id は 何も 出さない。大きさは className で 決める。 */
export function Thumb({
  of,
  id,
  className = "h-16 w-16",
}: {
  of: keyof typeof SHEETS;
  id: string;
  className?: string;
}) {
  const { rows, ids } = SHEETS[of];
  const at = ids.split(" ").indexOf(BORROWED[id] ?? id);
  if (at < 0) return null;
  return (
    <span
      aria-hidden
      className={`block shrink-0 rounded-[1.1rem] border-[3px] border-white bg-[#fff6e2] bg-no-repeat shadow-[var(--lift-s)] ${className}`}
      style={{
        backgroundImage: `url(${BASE}img/ui/thumb/${of}.webp)`,
        backgroundSize: `${COLS * 100}% ${rows * 100}%`,
        backgroundPosition: `${((at % COLS) / (COLS - 1)) * 100}% ${(Math.floor(at / COLS) / (rows - 1)) * 100}%`,
        backgroundOrigin: "padding-box",
        backgroundClip: "padding-box",
      }}
    />
  );
}
